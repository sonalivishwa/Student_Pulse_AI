import os
import pytest
from app import app

@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv("INTERNAL_API_SECRET", "test-secret")
    app.config["TESTING"] = True
    with app.test_client() as client:
        yield client

def headers():
    return {"X-Internal-Secret": "test-secret"}

def test_health_is_public(client):
    assert client.get("/health").get_json()["status"] == "ok"

def test_internal_secret_required(client):
    response = client.post("/analyze/academic", json={"subjects": []})
    assert response.status_code == 401

def test_academic_calculation(client):
    response = client.post("/analyze/academic", json={"subjects": [
        {"name": "Python", "marksObtained": 80, "marksMax": 100},
        {"name": "DBMS", "marksObtained": 70, "marksMax": 100},
    ]}, headers=headers())
    assert response.status_code == 200
    assert response.get_json()["average"] == 75
    assert response.get_json()["strongest"] == "Python"

def test_academic_calculates_weighted_semester_averages_and_trend(client):
    response = client.post("/api/v1/analytics/academic", json={
        "subjects": [
            {"name": "Software Engineering", "marksObtained": 80, "marksMax": 100, "semester": 1},
            {"name": "Databases", "marksObtained": 40, "marksMax": 50, "semester": 1},
            {"name": "Networks", "marksObtained": 70, "marksMax": 100, "semester": 2},
        ],
        "assessments": [
            {"score": 80, "maxScore": 100},
            {"score": 70, "maxScore": 100},
        ],
    }, headers=headers())

    assert response.status_code == 200
    data = response.get_json()
    assert data["semesterAverages"] == [
        {"semester": 1, "percentage": 80.0},
        {"semester": 2, "percentage": 70.0},
    ]
    assert data["trend"] == -10.0
    assert data["assessmentCount"] == 2

def test_invalid_marks(client):
    response = client.post("/analyze/academic", json={"subjects": [
        {"name": "Python", "marksObtained": 101, "marksMax": 100},
    ]}, headers=headers())
    assert response.status_code == 400

def test_weights_must_sum_to_one(client):
    response = client.post("/analyze/readiness", json={"academic": 80, "weights": {"academic": .5}}, headers=headers())
    assert response.status_code == 400

def test_versioned_academic_endpoint(client):
    response = client.post("/api/v1/analytics/academic", json={"subjects": [
        {"name": "Python", "marksObtained": 80, "marksMax": 100},
    ]}, headers=headers())
    assert response.status_code == 200
    assert response.get_json()["average"] == 80

def test_readiness_excludes_missing_areas(client):
    response = client.post("/api/v1/analytics/readiness", json={
        "academic": 80,
        "technical": None,
        "projects": None,
        "interview": None,
        "careerAlignment": None,
    }, headers=headers())
    assert response.status_code == 200
    data = response.get_json()
    assert data["overall"] == 80
    assert data["coverage"] == 20
    assert data["confidence"] == "low"

def test_skill_gap_includes_role_requirements(client):
    response = client.post("/api/v1/analytics/skill-gaps", json={
        "skills": [{"name": "Node.js", "score": 40}],
        "roleRequirements": {"Node.js": 85, "MongoDB": 75},
    }, headers=headers())
    assert response.status_code == 200
    gaps = {row["name"]: row for row in response.get_json()["gaps"]}
    assert gaps["MongoDB"]["status"] == "missing"
