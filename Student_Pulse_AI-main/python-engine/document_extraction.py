import io
import os
import re
import time
from typing import Optional

import cv2
import fitz
import numpy as np
import pytesseract
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, ConfigDict, Field
from pytesseract import TesseractError, TesseractNotFoundError


MAX_FILE_BYTES = 10 * 1024 * 1024
MAX_PDF_PAGES = 12
MAX_IMAGE_PIXELS = 25_000_000
PROCESSING_TIMEOUT_SECONDS = 30
OCR_PAGE_TIMEOUT_SECONDS = 6
SUPPORTED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}

if os.getenv("TESSERACT_CMD"):
    pytesseract.pytesseract.tesseract_cmd = os.environ["TESSERACT_CMD"]


class StudentInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = None
    roll_number: Optional[str] = None
    registration_number: Optional[str] = None
    college: Optional[str] = None


class AcademicInfo(BaseModel):
    model_config = ConfigDict(extra="forbid")

    course: Optional[str] = None
    semester: Optional[int] = Field(default=None, ge=1, le=12)
    academic_year: Optional[str] = None
    exam_name: Optional[str] = None
    examination_date: Optional[str] = None
    cgpa: Optional[float] = Field(default=None, ge=0, le=10)
    sgpa: Optional[float] = Field(default=None, ge=0, le=10)


class SubjectResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    subject_code: Optional[str] = None
    subject_name: str
    obtained_marks: Optional[float] = Field(default=None, ge=0)
    maximum_marks: Optional[float] = Field(default=None, gt=0)
    grade: Optional[str] = None
    credits: Optional[float] = Field(default=None, ge=0)
    pass_status: Optional[str] = None
    confidence: float = Field(ge=0, le=1)


class OverallResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    obtained_marks: Optional[float] = Field(default=None, ge=0)
    maximum_marks: Optional[float] = Field(default=None, gt=0)
    percentage: Optional[float] = Field(default=None, ge=0, le=100)


class DocumentExtraction(BaseModel):
    model_config = ConfigDict(extra="forbid")

    success: bool = True
    document_type: str
    student: StudentInfo
    academic: AcademicInfo
    subjects: list[SubjectResult]
    overall: OverallResult
    confidence: float = Field(ge=0, le=1)
    warnings: list[str]
    requires_review: bool = True


class DocumentExtractionError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 422):
        super().__init__(message)
        self.code = code
        self.status_code = status_code


def _clean(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip(" \t:;|,")


def _label_value(text: str, labels: str) -> Optional[str]:
    match = re.search(
        rf"(?im)^\s*(?:{labels})\s*(?:[:#-])\s*(.+?)\s*$",
        text,
    )
    return _clean(match.group(1)) if match else None


def _academic_fields(text: str) -> tuple[StudentInfo, AcademicInfo]:
    student = StudentInfo(
        name=_label_value(text, r"(?:student\s+name|name\s+of\s+student|candidate\s+name|name)"),
        roll_number=_label_value(text, r"(?:roll(?:\s+no\.?|\s+number)?|enrolment\s+no\.?)"),
        registration_number=_label_value(text, r"(?:registration\s+no\.?|registration\s+number|reg\.?\s+no\.?)"),
        college=_label_value(text, r"(?:college(?:\s+name)?|university(?:\s+name)?|institution(?:\s+name)?)"),
    )
    semester_value = _label_value(text, r"(?:semester|sem\.?)")
    semester_match = re.search(r"\d{1,2}", semester_value or "")
    semester = int(semester_match.group()) if semester_match else None
    if semester is None and semester_value:
        roman = re.search(r"\b(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\b", semester_value, re.I)
        if roman:
            roman_values = {
                "I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6,
                "VII": 7, "VIII": 8, "IX": 9, "X": 10, "XI": 11, "XII": 12,
            }
            semester = roman_values[roman.group().upper()]
    if semester is not None and not 1 <= semester <= 12:
        semester = None

    cgpa_value = _label_value(text, r"cgpa")
    sgpa_value = _label_value(text, r"sgpa")

    def parse_gpa(value: Optional[str]) -> Optional[float]:
        match = re.search(r"\d+(?:\.\d+)?", value or "")
        number = float(match.group()) if match else None
        return number if number is not None and number <= 10 else None

    academic = AcademicInfo(
        course=_label_value(text, r"(?:course|programme|program|degree)"),
        semester=semester,
        academic_year=_label_value(text, r"(?:academic\s+year|session|year\s+of\s+study)"),
        exam_name=_label_value(text, r"(?:examination\s+name|examination|exam\s+name|exam)"),
        examination_date=_label_value(text, r"(?:examination\s+date|exam\s+date|date\s+of\s+exam)"),
        cgpa=parse_gpa(cgpa_value),
        sgpa=parse_gpa(sgpa_value),
    )
    return student, academic


def _parse_subjects(text: str) -> list[SubjectResult]:
    subjects: list[SubjectResult] = []
    number_pattern = re.compile(r"(?<![A-Za-z0-9])\d+(?:\.\d+)?(?![A-Za-z0-9])")
    code_pattern = re.compile(
        r"(?<![A-Za-z0-9])("
        r"[A-Z]{1,8}[-/]?\d{2,}[A-Z0-9/-]*|"
        r"\d{2,}[A-Z]{1,8}[-/]?\d{1,}[A-Z0-9/-]*"
        r")(?![A-Za-z0-9])",
        re.I,
    )
    ignored = re.compile(
        r"^(?:grand\s+)?(?:total|aggregate|percentage|result|sgpa|cgpa|subject\s+name|"
        r"course\s+code|maximum\s+marks|marks\s+obtained|theory|practical|student\s+name|"
        r"name\s+of\s+student|candidate\s+name|roll(?:\s+no\.?|\s+number)?|registration|"
        r"reg\.?\s+no\.?|course|programme|program|semester|sem\.?|academic\s+year|session|"
        r"exam(?:ination)?(?:\s+name|\s+date)?|date|college|university|institution)\b",
        re.I,
    )

    for raw_line in text.splitlines():
        line = _clean(raw_line)
        if len(line) < 8 or ignored.search(line):
            continue

        slash_marks = re.search(
            r"(?P<obtained>\d+(?:\.\d+)?)\s*(?:/|out\s+of)\s*"
            r"(?P<maximum>\d+(?:\.\d+)?)",
            line,
            re.I,
        )
        if slash_marks:
            subject_text = line[: slash_marks.start()]
            obtained = float(slash_marks.group("obtained"))
            maximum = float(slash_marks.group("maximum"))
            tail = line[slash_marks.end() :]
        else:
            numbers = list(number_pattern.finditer(line))
            if len(numbers) < 2:
                continue
            mark_pair = next(
                (
                    (numbers[index], numbers[index + 1])
                    for index in range(len(numbers) - 2, -1, -1)
                    if float(numbers[index + 1].group()) > 0
                    and float(numbers[index + 1].group()) <= 1000
                    and float(numbers[index].group()) <= float(numbers[index + 1].group())
                ),
                None,
            )
            if not mark_pair:
                continue
            obtained_match, maximum_match = mark_pair
            subject_text = line[: obtained_match.start()]
            obtained = float(obtained_match.group())
            maximum = float(maximum_match.group())
            tail = line[maximum_match.end() :]

        subject_text = _clean(subject_text)
        if maximum <= 0 or maximum > 1000 or obtained < 0 or obtained > maximum:
            continue

        code_match = code_pattern.search(subject_text)
        code = code_match.group(1) if code_match else None
        if code_match:
            subject_text = _clean(
                f"{subject_text[:code_match.start()]} {subject_text[code_match.end():]}"
            )
        subject_name = _clean(re.sub(r"^[\W_]+|[\W_]+$", "", subject_text))
        if not subject_name or not re.search(r"[A-Za-z]", subject_name):
            continue

        grade_match = re.search(r"\b(?:O|A\+?|B\+?|C\+?|D|E|F|P|AB)\b", tail, re.I)
        credit_match = re.search(
            r"\b(?:credits?\s*[:=]?\s*(\d+(?:\.\d+)?)|"
            r"(\d+(?:\.\d+)?)\s*credits?)\b",
            line,
            re.I,
        )
        status_match = re.search(r"\b(pass|passed|fail|failed)\b", line, re.I)
        subjects.append(SubjectResult(
            subject_code=code,
            subject_name=subject_name,
            obtained_marks=obtained,
            maximum_marks=maximum,
            grade=grade_match.group().upper() if grade_match else None,
            credits=float(credit_match.group(1) or credit_match.group(2)) if credit_match else None,
            pass_status=status_match.group(1).lower() if status_match else None,
            confidence=0.91 if slash_marks else 0.82,
        ))

    unique: dict[tuple[Optional[str], str], SubjectResult] = {}
    for subject in subjects:
        key = (subject.subject_code.casefold() if subject.subject_code else None, subject.subject_name.casefold())
        unique.setdefault(key, subject)
    return list(unique.values())


def parse_academic_text(text: str) -> DocumentExtraction:
    normalized_text = text.replace("\x00", " ")
    student, academic = _academic_fields(normalized_text)
    subjects = _parse_subjects(normalized_text)
    obtained_values = [subject.obtained_marks for subject in subjects]
    maximum_values = [subject.maximum_marks for subject in subjects]
    obtained = sum(value for value in obtained_values if value is not None) if subjects and all(value is not None for value in obtained_values) else None
    maximum = sum(value for value in maximum_values if value is not None) if subjects and all(value is not None for value in maximum_values) else None
    percentage = round(obtained / maximum * 100, 2) if obtained is not None and maximum else None

    recognized = bool(subjects or student.name or student.roll_number or academic.exam_name)
    warnings = ["Review extracted values against the original marksheet before importing."]
    if not subjects:
        warnings.append("No subject marks could be confidently identified.")
    if not student.name:
        warnings.append("Student name was not identified.")
    if len(subjects) > 1 and any(subject.confidence < 0.85 for subject in subjects):
        warnings.append("Some subject rows were inferred from separated mark columns.")

    confidence = (
        round(sum(subject.confidence for subject in subjects) / len(subjects), 2)
        if subjects
        else 0.0
    )
    return DocumentExtraction(
        document_type="academic_marksheet" if recognized else "unknown",
        student=student,
        academic=academic,
        subjects=subjects,
        overall=OverallResult(
            obtained_marks=obtained,
            maximum_marks=maximum,
            percentage=percentage,
        ),
        confidence=confidence,
        warnings=warnings,
        requires_review=True,
    )


def _preprocess_image(image: Image.Image) -> np.ndarray:
    image = ImageOps.exif_transpose(image).convert("RGB")
    pixels = np.asarray(image)
    gray = cv2.cvtColor(pixels, cv2.COLOR_RGB2GRAY)
    gray = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
    denoised = cv2.bilateralFilter(gray, 9, 50, 50)
    return cv2.adaptiveThreshold(
        denoised,
        255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        31,
        11,
    )


def _ocr_image(image: Image.Image, deadline: float) -> str:
    remaining = deadline - time.monotonic()
    if remaining <= 0:
        raise DocumentExtractionError("PROCESSING_TIMEOUT", "Document processing timed out.", 408)

    try:
        orientation = pytesseract.image_to_osd(
            image.convert("RGB"),
            timeout=min(3, remaining),
        )
        rotation = re.search(r"Rotate:\s*(\d+)", orientation)
        if rotation and int(rotation.group(1)) % 360:
            image = image.rotate(-int(rotation.group(1)), expand=True)
    except TesseractNotFoundError as error:
        raise DocumentExtractionError(
            "OCR_NOT_CONFIGURED",
            "Tesseract OCR is not installed or TESSERACT_CMD is not configured.",
            503,
        ) from error
    except TesseractError:
        pass

    processed = _preprocess_image(image)
    try:
        return pytesseract.image_to_string(
            processed,
            config="--psm 6",
            timeout=min(OCR_PAGE_TIMEOUT_SECONDS, max(0.1, deadline - time.monotonic())),
        )
    except TesseractNotFoundError as error:
        raise DocumentExtractionError(
            "OCR_NOT_CONFIGURED",
            "Tesseract OCR is not installed or TESSERACT_CMD is not configured.",
            503,
        ) from error
    except RuntimeError as error:
        raise DocumentExtractionError(
            "OCR_TIMEOUT",
            "OCR could not finish within the page processing time limit.",
            408,
        ) from error
    except TesseractError as error:
        raise DocumentExtractionError("OCR_FAILED", "Tesseract could not read this page.", 422) from error


def _read_pdf(data: bytes, deadline: float) -> str:
    try:
        document = fitz.open(stream=data, filetype="pdf")
    except (fitz.FileDataError, RuntimeError) as error:
        raise DocumentExtractionError("INVALID_PDF", "The uploaded PDF is corrupt or invalid.") from error

    with document:
        if document.is_encrypted:
            raise DocumentExtractionError("ENCRYPTED_PDF", "Password-protected PDFs are not supported.")
        if document.page_count > MAX_PDF_PAGES:
            raise DocumentExtractionError(
                "PDF_PAGE_LIMIT",
                f"PDFs may contain at most {MAX_PDF_PAGES} pages.",
            )
        if document.page_count == 0:
            raise DocumentExtractionError("EMPTY_PDF", "The PDF contains no pages.")

        extracted: list[str] = []
        for page in document:
            if time.monotonic() > deadline:
                raise DocumentExtractionError("PROCESSING_TIMEOUT", "Document processing timed out.", 408)
            page_text = page.get_text("text").strip()
            has_digital_marks = bool(_parse_subjects(page_text))
            if len(re.sub(r"\s", "", page_text)) < 25 and not has_digital_marks:
                page_rect = page.rect
                if page_rect.width * 2 * page_rect.height * 2 > MAX_IMAGE_PIXELS:
                    raise DocumentExtractionError("PAGE_TOO_LARGE", "A rendered PDF page is too large.")
                pixmap = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
                if pixmap.width * pixmap.height > MAX_IMAGE_PIXELS:
                    raise DocumentExtractionError("PAGE_TOO_LARGE", "A rendered PDF page is too large.")
                image = Image.open(io.BytesIO(pixmap.tobytes("png")))
                page_text = _ocr_image(image, deadline).strip()
            extracted.append(page_text[:100_000])
        return "\n".join(extracted)[:1_000_000]


def _read_image(data: bytes, deadline: float) -> str:
    try:
        image = Image.open(io.BytesIO(data))
    except (UnidentifiedImageError, OSError) as error:
        raise DocumentExtractionError("INVALID_IMAGE", "The uploaded image is invalid or corrupt.") from error
    if image.width * image.height > MAX_IMAGE_PIXELS:
        raise DocumentExtractionError("IMAGE_TOO_LARGE", "The image dimensions exceed the processing limit.")
    try:
        image.load()
    except (OSError, Image.DecompressionBombError) as error:
        raise DocumentExtractionError("INVALID_IMAGE", "The uploaded image is invalid or corrupt.") from error
    return _ocr_image(image, deadline)


def extract_document(filename: str, data: bytes) -> DocumentExtraction:
    extension = os.path.splitext(filename)[1].lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise DocumentExtractionError("UNSUPPORTED_FILE_TYPE", "Upload a PDF, JPG, JPEG, or PNG file.", 415)
    if not data:
        raise DocumentExtractionError("EMPTY_FILE", "The uploaded file is empty.")
    if len(data) > MAX_FILE_BYTES:
        raise DocumentExtractionError("FILE_TOO_LARGE", "The maximum upload size is 10 MB.", 413)

    if extension == ".pdf":
        if b"%PDF-" not in data[:1024]:
            raise DocumentExtractionError("INVALID_PDF", "The file content is not a valid PDF.")
    elif extension in {".jpg", ".jpeg"}:
        if not data.startswith(b"\xff\xd8\xff"):
            raise DocumentExtractionError("INVALID_IMAGE", "The file content is not a valid JPEG image.")
    elif not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise DocumentExtractionError("INVALID_IMAGE", "The file content is not a valid PNG image.")

    deadline = time.monotonic() + PROCESSING_TIMEOUT_SECONDS
    text = _read_pdf(data, deadline) if extension == ".pdf" else _read_image(data, deadline)
    if time.monotonic() > deadline:
        raise DocumentExtractionError("PROCESSING_TIMEOUT", "Document processing timed out.", 408)
    return parse_academic_text(text)
