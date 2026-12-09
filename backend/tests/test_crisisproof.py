from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("CRISISPROOF_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    from backend.app import database as db
    from backend.app import main as main_mod

    db.DATA_DIR = tmp_path / "data"
    db.UPLOAD_DIR = db.DATA_DIR / "uploads"
    db.DB_PATH = db.DATA_DIR / "crisisproof.db"
    db.ensure_dirs()
    db.init_db()
    main_mod._WRITE_RATE_BUCKETS.clear()

    with TestClient(main_mod.app) as test_client:
        yield test_client


def _make_jpeg_bytes(with_exif_time: bool = True) -> bytes:
    img = Image.new("RGB", (64, 64), (40, 60, 80))
    buf = io.BytesIO()
    if with_exif_time:
        exif = img.getexif()
        exif[0x9003] = "2026:12:08 10:00:00"
        img.save(buf, format="JPEG", exif=exif)
    else:
        img.save(buf, format="JPEG")
    return buf.getvalue()


def test_health_and_security_headers(client: TestClient):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["model"] == "gemini-2.5-flash"
    assert resp.headers.get("x-content-type-options") == "nosniff"
    assert resp.headers.get("x-frame-options") == "DENY"
    assert resp.headers.get("referrer-policy") == "strict-origin-when-cross-origin"


def test_signature_three_report_demo_evidence_states(client: TestClient):
    resp = client.post("/api/demo/reset")
    assert resp.status_code == 200
    data = resp.json()

    assert data["incident"]["id"] == "INC-DEMO-01"
    assert len(data["reports"]) == 3

    claims_by_key = {c["canonical_key"]: c for c in data["claims"]}

    # Claim A: Road water accumulation -> SUPPORTED (Voice + Photo)
    assert claims_by_key["road_water_accumulation"]["evidence_state"] == "SUPPORTED"

    # Claim B: Road blocked -> CONFLICTING (RPT-01 vs RPT-03)
    assert claims_by_key["road_passability_blocked"]["evidence_state"] == "CONFLICTING"
    assert "RPT-01" in claims_by_key["road_passability_blocked"]["supporting_report_ids"]
    assert "RPT-03" in claims_by_key["road_passability_blocked"]["contradicting_report_ids"]

    # Claim C: 10 homes submerged -> UNVERIFIED / ABSTAIN
    assert claims_by_key["nearby_homes_flooded"]["evidence_state"] == "UNVERIFIED"
    assert claims_by_key["nearby_homes_flooded"]["abstention_reason"] is not None

    # Claim D: Location Railway Road -> LOCATION_UNCONFIRMED (No GPS EXIF, no street sign)
    loc_claims = [c for k, c in claims_by_key.items() if k.startswith("location_")]
    assert len(loc_claims) == 1
    assert loc_claims[0]["evidence_state"] == "LOCATION_UNCONFIRMED"

    # Deduplicated location verification prompt appears only once
    loc_prompts = [
        p for p in data["copilot"]["verification_prompts"] if "Location" in p["title"]
    ]
    assert len(loc_prompts) == 1


def test_graph_hash_determinism(client: TestClient):
    r1 = client.post("/api/demo/reset").json()
    r2 = client.get("/api/incidents/INC-DEMO-01").json()
    assert r1["graph"]["graph_hash"] == r2["graph"]["graph_hash"]
    assert len(r1["graph"]["graph_hash"]) == 16


def test_verification_prompt_logs_to_audit_trail(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]
    prompt_id = demo["copilot"]["verification_prompts"][0]["id"]

    sent = client.post(
        f"/api/incidents/{inc_id}/prompts/send",
        json={"prompt_id": prompt_id, "operator_name": "Officer Arun"},
    )
    assert sent.status_code == 200
    updated = sent.json()
    matched = next(
        p for p in updated["copilot"]["verification_prompts"] if p["id"] == prompt_id
    )
    assert matched["sent"] is True
    assert updated["audit_trail"][0]["action_type"] == "VERIFICATION_PROMPT_SENT"


def test_operator_decision_creates_immutable_audit_trail(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    incident_id = demo["incident"]["id"]
    initial_hash = demo["graph"]["graph_hash"]

    decision_resp = client.post(
        f"/api/incidents/{incident_id}/decisions",
        json={
            "operator_name": "Duty Officer Priya",
            "action_type": "SCOUT_VERIFICATION",
            "action_label": "Dispatch Scout Drone / Local Volunteer for Visual Check",
            "operator_notes": "Holding ambulance dispatch until Railway Road passability is confirmed.",
        },
    )
    assert decision_resp.status_code == 200
    updated = decision_resp.json()
    assert len(updated["audit_trail"]) == 1
    audit = updated["audit_trail"][0]
    assert audit["operator_name"] == "Duty Officer Priya"
    assert audit["graph_hash"] == initial_hash
    assert len(audit["claim_states_snapshot"]) >= 4


def test_citizen_intake_and_duplicate_non_corroboration(client: TestClient):
    created = client.post(
        "/api/incidents",
        json={"title": "Adyar Bridge Waterlogging", "region": "Chennai"},
    ).json()
    inc_id = created["incident"]["id"]

    sub = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={
            "modality": "text",
            "raw_text": "Water is rising near Adyar Bridge and 5 houses are flooded.",
            "reporter_role": "Citizen",
            "reporter_name": "Arun",
            "language": "en",
            "location_hint": "Adyar Bridge",
        },
    )
    assert sub.status_code == 200
    detail = sub.json()
    homes = next(c for c in detail["claims"] if c["canonical_key"] == "nearby_homes_flooded")
    assert homes["evidence_state"] == "UNVERIFIED"

    # Forwarded duplicate report must create DUPLICATE_OF edge and NOT falsely corroborate
    dup = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={
            "modality": "text",
            "raw_text": "Water is rising near Adyar Bridge and 5 houses are flooded.",
            "reporter_role": "Citizen",
            "reporter_name": "Forwarded WhatsApp",
            "language": "en",
            "location_hint": "Adyar Bridge",
        },
    )
    assert dup.status_code == 200
    dup_detail = dup.json()
    assert any(e["relation"] == "DUPLICATE_OF" for e in dup_detail["graph"]["edges"])
    homes_after = next(c for c in dup_detail["claims"] if c["canonical_key"] == "nearby_homes_flooded")
    assert homes_after["evidence_state"] == "UNVERIFIED"


def test_photo_upload_exif_extraction_and_gps_confirmation(client: TestClient):
    created = client.post(
        "/api/incidents",
        json={"title": "Velachery Road Flood", "region": "Chennai"},
    ).json()
    inc_id = created["incident"]["id"]

    jpeg = _make_jpeg_bytes(with_exif_time=True)
    resp = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={
            "modality": "photo",
            "raw_text": "Knee-deep water near Velachery Road",
            "location_hint": "Velachery Road",
            "latitude": "12.9756",
            "longitude": "80.2207",
        },
        files={"file": ("flood.jpg", jpeg, "image/jpeg")},
    )
    assert resp.status_code == 200
    detail = resp.json()
    rpt = detail["reports"][0]
    assert rpt["exif"]["has_exif"] is True
    assert rpt["exif"]["timestamp"] == "2026:12:08 10:00:00"
    loc = next(c for c in detail["claims"] if c["canonical_key"].startswith("location_"))
    assert loc["evidence_state"] == "SUPPORTED"


def test_list_incidents_fast_aggregate_query(client: TestClient):
    client.post("/api/demo/reset")
    resp = client.get("/api/incidents")
    assert resp.status_code == 200
    items = resp.json()
    assert len(items) >= 1
    demo = next(i for i in items if i["id"] == "INC-DEMO-01")
    assert demo["report_count"] == 3
    assert demo["claim_count"] >= 4


def test_upload_coordinate_and_404_validation(client: TestClient):
    assert client.get("/api/incidents/DOES-NOT-EXIST").status_code == 404

    created = client.post(
        "/api/incidents",
        json={"title": "Validation Test", "region": "Chennai"},
    ).json()
    inc_id = created["incident"]["id"]

    bad_lat = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "text", "raw_text": "Flooding", "latitude": "999"},
    )
    assert bad_lat.status_code == 422

    bad_mime = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "photo", "raw_text": "Fake image"},
        files={"file": ("exploit.exe", b"MZ...", "application/x-msdownload")},
    )
    assert bad_mime.status_code == 415
