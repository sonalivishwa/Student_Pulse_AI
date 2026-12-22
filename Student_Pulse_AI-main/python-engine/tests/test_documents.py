import io

import fitz
import pytest
from fastapi.testclient import TestClient
from PIL import Image

import document_extraction
from app import fastapi_app
from document_api import _results


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_SECRET", "test-secret")
    _results.clear()
    with TestClient(fastapi_app) as test_client:
        yield test_client


def headers():
    return {"X-Internal-Secret": "test-secret"}


def digital_pdf(text):
    document = fitz.open()
    page = document.new_page()
    page.insert_text((50, 60), text)
    data = document.tobytes()
    document.close()
    return data


def multipage_pdf(pages):
    document = fitz.open()
    for text in pages:
        page = document.new_page()
        page.insert_text((50, 60), text)
    data = document.tobytes()
    document.close()
    return data


def orientation_result(rotation):
    def detect_orientation(image, **options):
        assert isinstance(image, Image.Image)
        assert options.get("timeout", 0) > 0
        return f"Rotate: {rotation}"

    return detect_orientation


def recognized_marks(text):
    def image_to_text(image, **options):
        assert image.ndim == 2
        assert options.get("config") == "--psm 6"
        return text

    return image_to_text


def test_extract_digital_pdf_parses_marks_without_ocr(client, monkeypatch):
    def unexpected_ocr(*args, **kwargs):
        raise AssertionError(f"Selectable text must not be sent to OCR: {args!r} {kwargs!r}")

    monkeypatch.setattr(document_extraction.pytesseract, "image_to_osd", unexpected_ocr)
    monkeypatch.setattr(document_extraction.pytesseract, "image_to_string", unexpected_ocr)
    content = digital_pdf(
        "Student Name: Asha Rao\n"
        "Roll No: 26MCA001\n"
        "University: Example University\n"
        "Course: MCA\n"
        "Semester: 2\n"
        "Academic Year: 2025-2026\n"
        "Examination: End Semester Examination\n"
        "Examination Date: 01/01/2026\n"
        "26CA201 Software Engineering 75 100 A 4 credits\n"
        "Database Systems 82/100 B+"
    )

    response = client.post(
        "/api/v1/documents/extract",
        headers=headers(),
        files={"file": ("marks.pdf", content, "application/pdf")},
    )

    assert response.status_code == 201
    result = response.json()["result"]
    assert result["student"]["name"] == "Asha Rao"
    assert result["academic"]["semester"] == 2
    assert result["subjects"][0]["subject_code"] == "26CA201"
    assert result["subjects"][0]["subject_name"] == "Software Engineering"
    assert result["subjects"][0]["obtained_marks"] == 75
    assert result["subjects"][0]["maximum_marks"] == 100
    assert result["subjects"][0]["credits"] == 4
    assert result["academic"]["examination_date"] == "01/01/2026"
    assert result["subjects"][1]["obtained_marks"] == 82
    assert result["overall"]["percentage"] == pytest.approx(78.5)
    assert result["requires_review"] is True
    document_id = response.json()["document_id"]
    assert client.get(f"/api/v1/documents/{document_id}/status", headers=headers()).json()["status"] == "completed"
    assert client.get(f"/api/v1/documents/{document_id}/result", headers=headers()).json()["result"] == result


def test_scanned_pdf_uses_pymupdf_rendering_and_ocr(client, monkeypatch):
    monkeypatch.setattr(document_extraction.pytesseract, "image_to_osd", orientation_result(0))
    monkeypatch.setattr(document_extraction.pytesseract, "image_to_string", recognized_marks(
        "Student Name: Dev Kumar\nOperating Systems 68/100 A",
    ))

    response = client.post(
        "/api/v1/documents/upload",
        headers=headers(),
        files={"file": ("scan.pdf", digital_pdf(""), "application/pdf")},
    )

    assert response.status_code == 201
    assert response.json()["result"]["subjects"][0]["subject_name"] == "Operating Systems"


@pytest.mark.parametrize(
    ("image_format", "filename", "mime_type"),
    [("PNG", "result.png", "image/png"), ("JPEG", "result.jpg", "image/jpeg")],
)
def test_image_formats_are_preprocessed_and_ocr_text_is_parsed(client, monkeypatch, image_format, filename, mime_type):
    monkeypatch.setattr(document_extraction.pytesseract, "image_to_osd", orientation_result(90))
    monkeypatch.setattr(document_extraction.pytesseract, "image_to_string", recognized_marks(
        "Student Name: Mira Sen\nData Structures 91/100 A+",
    ))
    image = Image.new("RGB", (800, 600), "white")
    buffer = io.BytesIO()
    image.save(buffer, format=image_format)

    response = client.post(
        "/api/v1/documents/extract",
        headers=headers(),
        files={"file": (filename, buffer.getvalue(), mime_type)},
    )

    assert response.status_code == 201
    result = response.json()["result"]
    assert result["student"]["name"] == "Mira Sen"
    assert result["subjects"][0]["obtained_marks"] == 91


def test_multipage_digital_pdf_combines_page_text(client):
    content = multipage_pdf([
        "Student Name: Noor Ali\nCourse: MCA\nSemester: 1\nAcademic Year: 2025-2026",
        "Computer Networks 78/100 A",
    ])
    response = client.post(
        "/api/v1/documents/extract",
        headers=headers(),
        files={"file": ("multi.pdf", content, "application/pdf")},
    )

    assert response.status_code == 201
    result = response.json()["result"]
    assert result["student"]["name"] == "Noor Ali"
    assert result["academic"]["semester"] == 1
    assert result["subjects"][0]["subject_name"] == "Computer Networks"


def test_pdf_page_limit_is_enforced(client):
    response = client.post(
        "/api/v1/documents/extract",
        headers=headers(),
        files={"file": ("too-many-pages.pdf", multipage_pdf([""] * 13), "application/pdf")},
    )

    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "PDF_PAGE_LIMIT"


def test_oversized_pdf_is_rejected(client):
    content = b"%PDF-" + b"0" * (10 * 1024 * 1024)
    response = client.post(
        "/api/v1/documents/extract",
        headers=headers(),
        files={"file": ("large.pdf", content, "application/pdf")},
    )

    assert response.status_code == 413
    assert response.json()["detail"]["code"] == "FILE_TOO_LARGE"


def test_missing_marks_are_not_invented():
    result = document_extraction.parse_academic_text(
        "Student Name: Noor Ali\nCourse: MCA\nSemester: 3\nNo grade details available."
    )

    assert result.document_type == "academic_marksheet"
    assert result.subjects == []
    assert result.overall.obtained_marks is None
    assert result.overall.maximum_marks is None
    assert result.overall.percentage is None


def test_scanned_document_reports_missing_tesseract(client, monkeypatch):
    def missing_tesseract(image, **options):
        assert image is not None
        assert options.get("timeout", 0) > 0
        raise document_extraction.TesseractNotFoundError()

    monkeypatch.setattr(document_extraction.pytesseract, "image_to_osd", missing_tesseract)
    response = client.post(
        "/api/v1/documents/extract",
        headers=headers(),
        files={"file": ("scan.pdf", digital_pdf(""), "application/pdf")},
    )

    assert response.status_code == 503
    assert response.json()["detail"]["code"] == "OCR_NOT_CONFIGURED"


def test_fastapi_app_keeps_existing_flask_analytics_available(client):
    response = client.post(
        "/api/v1/analytics/academic",
        headers=headers(),
        json={"subjects": [{"name": "Databases", "marksObtained": 70, "marksMax": 100}]},
    )

    assert response.status_code == 200
    assert response.json()["average"] == 70


def test_document_api_requires_internal_secret(client):
    response = client.post(
        "/api/v1/documents/extract",
        files={"file": ("marks.pdf", digital_pdf(""), "application/pdf")},
    )

    assert response.status_code == 401


@pytest.mark.parametrize(
    ("filename", "content", "mime", "status"),
    [
        ("marks.txt", b"not a marksheet", "text/plain", 415),
        ("marks.pdf", b"not a pdf", "application/pdf", 422),
        ("marks.jpg", b"not a jpeg", "image/jpeg", 422),
    ],
)
def test_document_api_rejects_invalid_files(client, filename, content, mime, status):
    response = client.post(
        "/api/v1/documents/extract",
        headers=headers(),
        files={"file": (filename, content, mime)},
    )

    assert response.status_code == status
