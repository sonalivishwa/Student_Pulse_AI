import hmac
import os
import time
import uuid
from threading import Lock
from typing import Optional

from fastapi import APIRouter, File, Header, HTTPException, UploadFile
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse

from document_extraction import (
    MAX_FILE_BYTES,
    DocumentExtractionError,
    extract_document,
)


router = APIRouter(prefix="/api/v1/documents", tags=["documents"])
_results: dict[str, tuple[float, dict]] = {}
_results_lock = Lock()
RESULT_TTL_SECONDS = 60 * 60
MAX_CACHED_RESULTS = 100


class UploadResponse(BaseModel):
    success: bool
    document_id: str
    status: str
    result: dict


class DocumentBodyLimitMiddleware:
    def __init__(self, app, maximum_bytes: int):
        self.app = app
        self.maximum_bytes = maximum_bytes

    async def __call__(self, scope, receive, send):
        if (
            scope["type"] != "http"
            or scope.get("method") != "POST"
            or scope.get("path") not in {"/api/v1/documents/upload", "/api/v1/documents/extract"}
        ):
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        content_length = headers.get(b"content-length")
        if content_length:
            try:
                too_large = int(content_length) > self.maximum_bytes
            except ValueError:
                too_large = True
            if too_large:
                await self._too_large(scope, receive, send)
                return

        received = 0
        too_large = False
        response_started = False

        async def limited_receive():
            nonlocal received, too_large
            if too_large:
                return {"type": "http.disconnect"}
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.maximum_bytes:
                    too_large = True
                    return {"type": "http.disconnect"}
            return message

        async def track_send(message):
            nonlocal response_started
            if too_large:
                return
            if message["type"] == "http.response.start":
                response_started = True
            await send(message)

        try:
            await self.app(scope, limited_receive, track_send)
        except Exception:
            if not too_large:
                raise
        if too_large and not response_started:
            await self._too_large(scope, receive, send)

    async def _too_large(self, scope, receive, send):
        response = JSONResponse(
            status_code=413,
            content={"detail": {"code": "FILE_TOO_LARGE", "message": "The maximum upload size is 10 MB."}},
        )
        await response(scope, receive, send)


def _require_secret(value: Optional[str]) -> None:
    secret = os.getenv("INTERNAL_API_SECRET", "")
    if not secret:
        raise HTTPException(status_code=503, detail={
            "code": "INTERNAL_SECRET_NOT_CONFIGURED",
            "message": "INTERNAL_API_SECRET must be configured for document processing.",
        })
    if not value or not hmac.compare_digest(value, secret):
        raise HTTPException(status_code=401, detail={
            "code": "UNAUTHORIZED",
            "message": "Valid internal API secret required.",
        })


def _cached(document_id: str) -> Optional[dict]:
    with _results_lock:
        entry = _results.get(document_id)
        if not entry:
            return None
        expires_at, result = entry
        if expires_at <= time.monotonic():
            del _results[document_id]
            return None
        return result


@router.post("/upload", response_model=UploadResponse, status_code=201)
@router.post("/extract", response_model=UploadResponse, status_code=201)
async def upload_document(
    file: UploadFile = File(...),
    x_internal_secret: Optional[str] = Header(default=None, alias="X-Internal-Secret"),
) -> UploadResponse:
    _require_secret(x_internal_secret)
    if not file.filename:
        raise HTTPException(status_code=400, detail={
            "code": "MISSING_FILENAME",
            "message": "A filename is required.",
        })
    data = await file.read(MAX_FILE_BYTES + 1)
    await file.close()
    try:
        extraction = await run_in_threadpool(extract_document, file.filename, data)
        result = extraction.model_dump(mode="json")
    except DocumentExtractionError as error:
        raise HTTPException(status_code=error.status_code, detail={
            "code": error.code,
            "message": str(error),
        }) from error

    document_id = str(uuid.uuid4())
    with _results_lock:
        now = time.monotonic()
        expired = [key for key, (expires_at, _) in _results.items() if expires_at <= now]
        for key in expired:
            del _results[key]
        while len(_results) >= MAX_CACHED_RESULTS:
            oldest = min(_results, key=lambda key: _results[key][0])
            del _results[oldest]
        _results[document_id] = (now + RESULT_TTL_SECONDS, result)

    return UploadResponse(
        success=True,
        document_id=document_id,
        status="completed",
        result=result,
    )


@router.get("/{document_id}/status")
def document_status(
    document_id: str,
    x_internal_secret: Optional[str] = Header(default=None, alias="X-Internal-Secret"),
) -> dict:
    _require_secret(x_internal_secret)
    if not _cached(document_id):
        raise HTTPException(status_code=404, detail={
            "code": "DOCUMENT_NOT_FOUND",
            "message": "Document result is unavailable or has expired.",
        })
    return {"success": True, "document_id": document_id, "status": "completed"}


@router.get("/{document_id}/result")
def document_result(
    document_id: str,
    x_internal_secret: Optional[str] = Header(default=None, alias="X-Internal-Secret"),
) -> dict:
    _require_secret(x_internal_secret)
    result = _cached(document_id)
    if result is None:
        raise HTTPException(status_code=404, detail={
            "code": "DOCUMENT_NOT_FOUND",
            "message": "Document result is unavailable or has expired.",
        })
    return {"success": True, "document_id": document_id, "result": result}
