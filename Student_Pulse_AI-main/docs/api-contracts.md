# StudentPulse AI API Contracts

All frontend-to-Node and Node-to-Python JSON responses use explicit shapes. Dates are ISO-8601 strings.

## Shared envelope

```json
{"success":true,"data":{},"error":null}
```

Errors:

```json
{"success":false,"data":null,"error":{"code":"VALIDATION_ERROR","message":"Human-readable message","fields":{}}}
```

## Node endpoints

| Method | Path | Purpose |
|---|---|---|
| POST | /api/auth/register | Register a student |
| POST | /api/auth/login | Login with email/password |
| POST | /api/auth/google | Verify a Google ID token and authenticate |
| GET | /api/profile | Get the authenticated student's profile |
| PUT | /api/profile | Update the authenticated student's profile |
| CRUD | /api/academics | Subject and assessment records |
| CRUD | /api/skills | Skill records |
| CRUD | /api/projects | Project portfolio |
| CRUD | /api/interviews | Interview sessions/results |
| GET | /api/roadmap | Get roadmap milestones with linked to-do completion |
| POST | /api/roadmap/generate | Generate and save roadmap milestones |
| GET/POST | /api/action-plans | List or create action-plan tasks |
| POST | /api/action-plans/generate | Build ordered to-dos from roadmap milestones or available evidence |
| PATCH/DELETE | /api/action-plans/{id} | Update task status or remove a task |
| GET/POST | /api/readiness | Read latest/history or calculate readiness |
| CRUD | /api/notifications | Notifications |
| POST | /api/v1/academic-results/upload | Upload and extract a PDF/JPG/JPEG/PNG result (10 MB max) |
| POST | /api/v1/academic-results/confirm | Validate reviewed fields and import marks |
| GET | /api/v1/academic-results/history | List the authenticated student's confirmed imports |
| DELETE | /api/v1/academic-results/{id} | Delete an import and its imported assessments |

When a saved roadmap exists, generating an action plan creates one ordered to-do per milestone, carries over priority and duration, and preserves task status when rebuilding. Marking a linked action task done updates that milestone's completion state in the roadmap response. Without a saved roadmap, action-plan generation continues to use the available evidence and existing rule/Gemini behavior.

Academic result routes require a verified bearer JWT. The student identity always comes from the JWT; request bodies cannot select a student. Upload uses multipart field `file`. Its response contains `data.importId`, `data.extraction`, and source metadata. Confirmation accepts `{ "importId": "...", "extraction": { ...reviewed fields... } }`; semester, exam name, subject names, non-negative obtained marks, positive maximum marks, and `obtained_marks <= maximum_marks` are validated. A draft expires after 24 hours unless confirmed. Uploading the same file for the same account twice returns HTTP 409.

## Python engine contracts

All requests include `X-Internal-Secret`.

`POST /analyze/academic` request:

```json
{"subjects":[{"name":"string","marksObtained":0,"marksMax":100,"semester":1}],"assessments":[{"name":"string","score":0,"maxScore":100}]}
```

Response:

```json
{"success":true,"average":75,"strongest":"string","weakest":"string","trend":0,"assessmentCount":2,"subjectAverages":[],"semesterAverages":[],"missing":[]}
```

`semesterAverages` contains mark-weighted percentages for semesters included with the subject rows. `trend` is the difference between the latest and earliest valid assessment percentages in the supplied chronological order.

The same service uses:

- `POST /analyze/skills`: `{ "skills": [], "targetRole": "string", "roleRequirements": {} }`
- `POST /analyze/projects`: `{ "projects": [] }`
- `POST /analyze/interview`: `{ "sessions": [] }`
- `POST /analyze/readiness`: `{ "academic": 0, "technical": 0, "projects": 0, "interview": 0, "careerAlignment": 0 }`
- `POST /recommendations/generate`: `{ "academic": {}, "skills": {}, "projects": [], "interview": {}, "careerGoal": "string" }`

Malformed input is rejected with HTTP 400 and the shared error envelope. `/health` is public and returns `{"status":"ok","service":"python-engine"}`.

## Document extraction service

The Python engine serves FastAPI document routes alongside the existing Flask-compatible analytics routes. All document routes require `X-Internal-Secret`.

### `POST /api/v1/documents/upload` and `POST /api/v1/documents/extract`

Multipart field: `file`. Accepted extensions and verified content: PDF, JPG/JPEG, PNG; maximum 10 MB; PDF maximum 12 pages. Extraction is synchronous and has a 30-second processing deadline. Selectable PDF text is preferred; pages with insufficient selectable text are rendered with PyMuPDF and OCRed. Images are orientation-corrected where possible, denoised, contrast-enhanced, and OCRed. Results are returned immediately:

```json
{
  "success": true,
  "document_id": "uuid",
  "status": "completed",
  "result": {
    "success": true,
    "document_type": "academic_marksheet",
    "student": { "name": null, "roll_number": null, "registration_number": null, "college": null },
    "academic": { "course": null, "semester": null, "academic_year": null, "exam_name": null, "examination_date": null, "cgpa": null, "sgpa": null },
    "subjects": [],
    "overall": { "obtained_marks": null, "maximum_marks": null, "percentage": null },
    "confidence": 0.0,
    "warnings": ["No subject marks could be confidently identified."],
    "requires_review": true
  }
}
```

Fields not supported by document evidence are `null`; confidence describes extraction reliability, not performance. All results require student review. The result is retained in a bounded in-memory cache for up to one hour; uploaded bytes are not retained.

### `GET /api/v1/documents/{document_id}/status` and `/result`

Both require the internal secret and address the in-memory result cache. Status returns `completed`; result returns the validated extraction. Cache misses/expiry return HTTP 404. Upload errors include explicit codes for invalid type/content, oversized files, encrypted/corrupt PDFs, page limits, missing Tesseract, OCR failure, and processing timeout.

## Academic MongoDB storage

`AcademicRecord` remains the dashboard's source of subject assessments. Imported assessment subdocuments include exam name, obtained/maximum marks, subject code, grade, credits, pass status, source import ID, and original filename/MIME type/size. Existing user/semester/subject uniqueness remains unchanged.

`AcademicResultImport` stores the authenticated `user`, SHA-256 document hash, filename, content type, size, Python document ID, extracted/reviewed result, `pending`/`confirming`/`confirmed` status, timestamps, and confirmation date. Pending drafts expire after 24 hours using a MongoDB TTL index. A unique `{ user, documentHash }` index blocks duplicate imports. The original document is not stored.
