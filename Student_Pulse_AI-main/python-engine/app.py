import os
from pathlib import Path
from flask import Flask, jsonify, request
from flask_cors import CORS
from a2wsgi import WSGIMiddleware
from fastapi import FastAPI
from dotenv import load_dotenv
import uvicorn

load_dotenv(Path(__file__).resolve().with_name(".env"))

from document_api import DocumentBodyLimitMiddleware, MAX_FILE_BYTES, router as document_router

app = Flask(__name__)
CORS(app)
fastapi_app = FastAPI(title="StudentPulse Python Engine", version="1.0.0")
fastapi_app.add_middleware(DocumentBodyLimitMiddleware, maximum_bytes=MAX_FILE_BYTES + 1024 * 1024)
fastapi_app.include_router(document_router)


@fastapi_app.get("/health")
def fastapi_health():
    return {"status": "ok", "service": "python-engine"}


fastapi_app.mount("/", WSGIMiddleware(app))

def envelope_error(code, message, status=400):
    return jsonify({"success": False, "data": None, "error": {"code": code, "message": message}}), status

@app.before_request
def require_internal_secret():
    if request.path == "/health":
        return None
    secret = os.getenv("INTERNAL_API_SECRET", "")
    if not secret or request.headers.get("X-Internal-Secret") != secret:
        return envelope_error("UNAUTHORIZED", "Valid internal API secret required", 401)
    return None

@app.get("/health")
def health():
    return jsonify({"status": "ok", "service": "python-engine"})

@app.post("/analyze/academic")
@app.post("/api/v1/analytics/academic")
def academic():
    data = request.get_json(silent=True)
    subjects = data.get("subjects", []) if isinstance(data, dict) else []
    valid = []
    semester_totals = {}
    for subject in subjects:
        if not isinstance(subject, dict):
            continue
        obtained = subject.get("marksObtained")
        maximum = subject.get("marksMax")
        if not isinstance(obtained, (int, float)) or not isinstance(maximum, (int, float)):
            continue
        if obtained < 0 or maximum <= 0 or obtained > maximum:
            return envelope_error("VALIDATION_ERROR", "Marks must be within 0 and marksMax")
        valid.append((str(subject.get("name", "Unknown")), round(obtained / maximum * 100, 2)))
        semester = subject.get("semester")
        if isinstance(semester, int) and not isinstance(semester, bool) and 1 <= semester <= 12:
            totals = semester_totals.setdefault(semester, [0, 0])
            totals[0] += obtained
            totals[1] += maximum
    semester_averages = [
        {"semester": semester, "percentage": round(obtained / maximum * 100, 2)}
        for semester, (obtained, maximum) in sorted(semester_totals.items())
        if maximum > 0
    ]
    if not valid:
        return jsonify({"success": True, "average": 0, "strongest": None, "weakest": None, "trend": 0, "assessmentCount": 0, "subjectAverages": [], "semesterAverages": semester_averages, "missing": ["No subject data"]})
    average = round(sum(score for _, score in valid) / len(valid), 2)
    strongest = max(valid, key=lambda row: row[1])[0]
    weakest = min(valid, key=lambda row: row[1])[0]
    assessments = data.get("assessments", []) if isinstance(data, dict) else []
    scores = []
    for assessment in assessments:
        if isinstance(assessment, dict):
            score, maximum = assessment.get("score"), assessment.get("maxScore")
            if isinstance(score, (int, float)) and isinstance(maximum, (int, float)) and maximum > 0:
                scores.append(score / maximum * 100)
    trend = round(scores[-1] - scores[0], 2) if len(scores) >= 2 else 0
    return jsonify({"success": True, "average": average, "strongest": strongest, "weakest": weakest, "trend": trend, "assessmentCount": len(scores), "subjectAverages": [{"name": name, "percentage": score} for name, score in valid], "semesterAverages": semester_averages, "missing": []})

@app.post("/analyze/skills")
@app.post("/api/v1/analytics/skills")
@app.post("/api/v1/analytics/skill-gaps")
def skills():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not isinstance(data.get("skills"), list):
        return envelope_error("VALIDATION_ERROR", "skills must be an array")
    requirements = data.get("roleRequirements", {})
    evidence_by_name = {
        str(skill.get("name", "")).lower(): skill
        for skill in data["skills"]
        if isinstance(skill, dict)
    }
    gaps = []
    names = set(evidence_by_name)
    if isinstance(requirements, dict):
        names.update(str(name).lower() for name in requirements)
    for normalized_name in names:
        skill = evidence_by_name.get(normalized_name)
        name = skill.get("name") if skill else next(
            (required_name for required_name in requirements if required_name.lower() == normalized_name),
            normalized_name,
        )
        current = skill.get("score", 0) if skill else 0
        required = requirements.get(name, 0) if isinstance(requirements, dict) else 0
        if not isinstance(current, (int, float)):
            continue
        gap = max(0, required - current)
        gaps.append({"name": name, "current": current, "required": required, "gap": gap, "status": "strong" if gap == 0 else "missing" if current == 0 else "weak"})
    return jsonify({"success": True, "gaps": sorted(gaps, key=lambda row: row["gap"], reverse=True), "missing": [row["name"] for row in gaps if row["status"] == "missing"]})

@app.post("/analyze/projects")
@app.post("/api/v1/analytics/projects")
def projects():
    data = request.get_json(silent=True)
    projects = data.get("projects", []) if isinstance(data, dict) else []
    if not isinstance(projects, list):
        return envelope_error("VALIDATION_ERROR", "projects must be an array")
    scored = []
    for project in projects:
        if not isinstance(project, dict):
            continue
        evidence = sum([
            bool(project.get("githubUrl")),
            bool(project.get("liveUrl")),
            bool(project.get("description")),
            bool(project.get("technologies")),
            bool(project.get("documentation")),
        ]) * 20
        scored.append({"title": project.get("title", "Untitled"), "score": min(100, evidence)})
    return jsonify({"success": True, "projectScores": scored, "average": round(sum(row["score"] for row in scored) / len(scored), 2) if scored else 0})

@app.post("/analyze/interview")
@app.post("/api/v1/analytics/interview")
def interview():
    data = request.get_json(silent=True)
    sessions = data.get("sessions", []) if isinstance(data, dict) else []
    if not isinstance(sessions, list):
        return envelope_error("VALIDATION_ERROR", "sessions must be an array")
    scores = [row["score"] for row in sessions if isinstance(row, dict) and isinstance(row.get("score"), (int, float))]
    return jsonify({"success": True, "average": round(sum(scores) / len(scores), 2) if scores else 0, "sessionCount": len(scores)})

@app.post("/analyze/readiness")
@app.post("/api/v1/analytics/readiness")
def readiness():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return envelope_error("VALIDATION_ERROR", "Request body required")
    weights = data.get("weights", {"academic": .25, "technical": .25, "projects": .20, "interview": .15, "careerAlignment": .15})
    if abs(sum(weights.values()) - 1) > 0.0001:
        return envelope_error("INVALID_WEIGHTS", "Readiness weights must sum to 1")
    areas = {}
    present = []
    for key in weights:
        value = data.get(key)
        if isinstance(value, (int, float)):
            areas[key] = min(100, max(0, float(value)))
            present.append(key)
        else:
            areas[key] = None
    if not present:
        return jsonify({"success": True, "overall": None, "areas": areas, "weights": weights, "coverage": 0, "confidence": "low"})
    present_weight = sum(weights[key] for key in present)
    overall = round(sum(areas[key] * weights[key] / present_weight for key in present), 2)
    coverage = round(len(present) / len(weights) * 100, 2)
    confidence = "high" if coverage >= 80 else "medium" if coverage >= 40 else "low"
    return jsonify({"success": True, "overall": overall, "areas": areas, "weights": weights, "coverage": coverage, "confidence": confidence})

@app.post("/recommendations/generate")
@app.post("/api/v1/analytics/recommendations")
def recommendations():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return envelope_error("VALIDATION_ERROR", "Request body required")
    gaps = data.get("skills", {}).get("gaps", []) if isinstance(data.get("skills"), dict) else []
    recommendations = [{"priority": "High" if row.get("gap", 0) >= 30 else "Medium", "skill": row.get("name"), "reason": f"{row.get('name')} is {row.get('gap', 0)} points below the target"} for row in gaps[:5]]
    return jsonify({"success": True, "recommendations": recommendations})

if __name__ == "__main__":
    uvicorn.run(fastapi_app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
