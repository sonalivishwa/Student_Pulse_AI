# StudentPulse AI

StudentPulse AI is a full-stack student success, skills, career readiness, and learning planning platform.

## Local structure

- `frontend/` - React + Vite user interface
- `backend/` - Express, MongoDB, authentication, and Gemini orchestration
- `python-engine/` - FastAPI document extraction and Flask-compatible deterministic analytics
- `docs/` - architecture and API documentation

## Environment setup

Copy each `.env.example` to `.env` and provide real credentials. Secrets must remain server-side.

## Run locally

Install Tesseract OCR on Windows (required for scanned PDFs and image uploads):

```powershell
winget install --id UB-Mannheim.TesseractOCR -e
$env:TESSERACT_CMD="C:\Program Files\Tesseract-OCR\tesseract.exe"
```

If Tesseract is on your `PATH`, setting `TESSERACT_CMD` is optional. Restart the terminal after installation if needed.
Set the same non-empty `INTERNAL_API_SECRET` in `backend/.env` and `python-engine/.env`. The Python service loads its own `.env` when started with `python app.py`; restart both services after changing either value.

```powershell
cd frontend
npm install
npm run dev
```

```powershell
cd backend
npm install
$env:PYTHON_ENGINE_URL="http://localhost:8000"
$env:INTERNAL_API_SECRET="use-the-same-long-random-value-in-python-engine"
npm start
```

```powershell
cd python-engine
python -m pip install -r requirements.txt
$env:INTERNAL_API_SECRET="use-the-same-long-random-value-in-backend"
$env:TESSERACT_CMD="C:\Program Files\Tesseract-OCR\tesseract.exe"
python app.py
```

The Node API keeps uploaded files in memory only, forwards them to the internal Python service, and stores an expiring review draft in MongoDB. Confirmed imports update the existing academic records; original files are never persisted. OCR results always require student review.

See [API contracts](docs/api-contracts.md) for upload, review, confirmation, history, deletion, and Python extraction endpoints.
