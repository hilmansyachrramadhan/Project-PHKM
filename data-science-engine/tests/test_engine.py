from fastapi.testclient import TestClient
from app.main import app
from app.core.security import SERVICE_TOKEN

client = TestClient(app)
HEADERS = {"X-Service-Token": SERVICE_TOKEN}


def test_health_and_service_auth_enforcement():
    assert client.get("/health").status_code == 200
    assert client.get("/v1/models").status_code == 401
    assert client.get("/v1/models", headers={"X-Service-Token": "wrong"}).status_code == 401
    assert client.get("/v1/models", headers=HEADERS).status_code == 200


def test_workforce_and_payroll_forecasts():
    payload = {
        "tenant_id": 1,
        "horizon_months": 4,
        "branches": [
            {"branch_id": 1, "branch_name": "Jakarta HQ", "region": "Jabodetabek", "headcount": 10, "kpi_score": 94.2, "overtime_minutes": 30},
            {"branch_id": 2, "branch_name": "Pabrik Cikarang", "region": "Jabodetabek", "headcount": 20, "kpi_score": 79.2, "overtime_minutes": 240},
        ],
    }
    wf = client.post("/v1/forecast/workforce", json=payload, headers=HEADERS)
    assert wf.status_code == 200
    assert wf.json()["summary"]["current_staffing"] == 30
    assert len(wf.json()["series"]) == 10

    pr = client.post("/v1/forecast/payroll", json=payload, headers=HEADERS)
    assert pr.status_code == 200
    assert pr.json()["summary"]["projected_next_month_idr"] > 0


def test_anomaly_detection_and_kmeans_segmentation():
    anom = client.post(
        "/v1/anomaly-detection",
        json={
            "tenant_id": 1,
            "branches": [
                {"branch_id": 1, "branch_name": "Jakarta", "headcount": 10, "kpi_score": 94.0, "overtime_minutes": 0, "late_events": 0},
                {"branch_id": 2, "branch_name": "Surabaya", "headcount": 12, "kpi_score": 88.0, "overtime_minutes": 20, "late_events": 0},
                {"branch_id": 3, "branch_name": "Cikarang", "headcount": 15, "kpi_score": 76.0, "overtime_minutes": 320, "late_events": 3},
            ],
        },
        headers=HEADERS,
    )
    assert anom.status_code == 200
    assert len(anom.json()["anomalies"]) >= 1

    seg = client.post(
        "/v1/segmentation",
        json={
            "tenant_id": 1,
            "n_clusters": 3,
            "employees": [
                {"employee_id": 1, "full_name": "A", "branch_name": "JKT", "kpi_score": 95, "overtime_hours_month": 2, "tenure_months": 48},
                {"employee_id": 2, "full_name": "B", "branch_name": "CKR", "kpi_score": 78, "overtime_hours_month": 24, "tenure_months": 14},
                {"employee_id": 3, "full_name": "C", "branch_name": "BDG", "kpi_score": 88, "overtime_hours_month": 8, "tenure_months": 28},
                {"employee_id": 4, "full_name": "D", "branch_name": "SBY", "kpi_score": 82, "overtime_hours_month": 18, "tenure_months": 10},
            ],
        },
        headers=HEADERS,
    )
    assert seg.status_code == 200
    assert len(seg.json()["clusters"]) == 3
