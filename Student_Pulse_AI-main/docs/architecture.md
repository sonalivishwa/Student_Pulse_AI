# Architecture

The browser uses React/Vite to call the Express REST API. Express owns authentication, MongoDB persistence, and Gemini calls; the Python service owns deterministic analytics and academic document extraction. FastAPI serves document routes and mounts the existing Flask analytics app for backward compatibility. Every Python endpoint except `/health` requires `X-Internal-Secret`.

Academic result files are validated and held in memory while Express forwards them to Python. Python returns a structured extraction and keeps only the result in a bounded, one-hour in-memory cache for its status/result endpoints. Express stores a user-scoped, 24-hour review draft in MongoDB, not the source file. Confirmation validates the reviewed fields and imports assessments into the existing `AcademicRecord` collection. Confirmed imports retain source filename, MIME type, size, hash, and result metadata; deleting an import removes its imported assessments.

Python document processing uses PyMuPDF for selectable PDF text and rendering, pytesseract/Tesseract for scanned documents, OpenCV/Pillow for image preprocessing, and Pydantic for response validation. Image OCR needs the Tesseract executable installed separately.

The academic dashboard reloads the saved MongoDB records after confirmation and refreshes the Express dashboard analytics. Python calculates subject percentages, weighted semester averages, strongest/weakest subjects, and assessment trend (in chronological assessment order). Topic-level weaknesses are not inferred from subject marks.
