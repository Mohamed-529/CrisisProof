from __future__ import annotations

import io
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image


@pytest.fixture()
def client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("CRISISPROOF_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("OPERATOR_AUTH_REQUIRED", "false")

    from backend.app import database as db
    from backend.app import main as main_mod

    db.DATA_DIR = tmp_path / "data"
    db.UPLOAD_DIR = db.DATA_DIR / "uploads"
    db.DB_PATH = db.DATA_DIR / "crisisproof.db"
    db.ensure_dirs()
    db.init_db()
    main_mod._WRITE_RATE_BUCKETS.clear()

    with TestClient(main_mod.app) as c:
        yield c


def _make_jpeg(age_hours: int = 0) -> bytes:
    img = Image.new("RGB", (64, 64), (30, 50, 90))
    buf = io.BytesIO()
    exif = img.getexif()
    dt = (datetime.now(timezone.utc) - timedelta(hours=age_hours)).strftime("%Y:%m:%d %H:%M:%S")
    exif[0x9003] = dt
    img.save(buf, format="JPEG", exif=exif)
    return buf.getvalue()


def _create_inc(client: TestClient, title: str) -> str:
    res = client.post("/api/incidents", json={"title": title, "region": "Chennai, TN"})
    assert res.status_code == 200
    return res.json()["incident"]["id"]


# --- 10 Realistic End-to-End Disaster Scenarios ---


def test_scenario_01_incomplete_panicked_voice_note(client: TestClient):
    inc_id = _create_inc(client, "Scenario 01 - Panicked Voice")
    res = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={
            "modality": "voice",
            "raw_text": "Help! 12 houses are submerged right now!",
            "reporter_name": "Panicked Caller",
        },
    ).json()
    homes = next(c for c in res["claims"] if c["canonical_key"] == "nearby_homes_flooded")
    assert homes["evidence_state"] == "UNVERIFIED"
    assert homes["abstention_reason"] is not None


def test_scenario_02_stale_old_photograph_warns(client: TestClient):
    inc_id = _create_inc(client, "Scenario 02 - Stale Photo")
    res = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "photo", "raw_text": "Old flood photo forwarded"},
        files={"file": ("old.jpg", _make_jpeg(age_hours=72), "image/jpeg")},
    ).json()
    hazard = next(c for c in res["claims"] if c["canonical_key"] == "road_water_accumulation")
    time_chk = next(ch for ch in hazard["deterministic_checks"] if ch["check_type"] == "exif_timestamp")
    assert time_chk["status"] == "WARN"


def test_scenario_03_duplicate_whatsapp_forwards_excluded(client: TestClient):
    inc_id = _create_inc(client, "Scenario 03 - Duplicate Forwards")
    msg = "Emergency near Velachery Road! 8 houses are submerged and flooded badly."
    for name in ("User A", "User B", "User C"):
        res = client.post(
            f"/api/incidents/{inc_id}/reports",
            data={"modality": "text", "raw_text": msg, "reporter_name": name},
        ).json()
    homes = next(c for c in res["claims"] if c["canonical_key"] == "nearby_homes_flooded")
    assert homes["evidence_state"] == "UNVERIFIED"
    dup_edges = [e for e in res["graph"]["edges"] if e["relation"] == "DUPLICATE_OF"]
    assert len(dup_edges) == 2


def test_scenario_04_direct_contradiction_triggers_conflict_and_scout_action(client: TestClient):
    inc_id = _create_inc(client, "Scenario 04 - Contradiction")
    client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "voice", "raw_text": "Water is chest-deep near Mount Road, road is completely blocked!"},
    )
    res = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "text", "raw_text": "Just drove past Mount Road, traffic is moving slowly and road is passable."},
    ).json()
    blocked = next(c for c in res["claims"] if c["canonical_key"] == "road_passability_blocked")
    assert blocked["evidence_state"] == "CONFLICTING"
    actions = res["copilot"]["structured_actions"]
    assert any(a["action_type"] == "SCOUT_VERIFICATION" and a["requires_human_approval"] for a in actions)


def test_scenario_05_unclear_location_without_gps_or_sign(client: TestClient):
    inc_id = _create_inc(client, "Scenario 05 - Unclear Location")
    res = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "photo", "raw_text": "Water on asphalt near Gandhi Nagar"},
        files={"file": ("nogps.jpg", _make_jpeg(age_hours=0), "image/jpeg")},
    ).json()
    loc = next(c for c in res["claims"] if c["canonical_key"].startswith("location_"))
    assert loc["evidence_state"] == "LOCATION_UNCONFIRMED"


def test_scenario_06_tamil_english_mixed_language_report(client: TestClient):
    inc_id = _create_inc(client, "Scenario 06 - Tamil-English Mixed")
    res = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={
            "modality": "voice",
            "raw_text": "Anna Nagar road-la thanni romba adhigam, 4 veedu submerged, poga mudiyala!",
            "language": "ta/en",
            "location_hint": "Anna Nagar Road",
        },
    ).json()
    keys = {c["canonical_key"] for c in res["claims"]}
    assert "road_water_accumulation" in keys
    assert "road_passability_blocked" in keys
    assert "nearby_homes_flooded" in keys
    assert res["reports"][0]["language"] == "ta/en"


def test_scenario_07_gps_pinned_photo_confirms_location_and_hazard(client: TestClient):
    inc_id = _create_inc(client, "Scenario 07 - GPS Confirmed")
    res = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={
            "modality": "photo",
            "raw_text": "Standing water on T Nagar Road",
            "location_hint": "T Nagar Road",
            "latitude": "13.0418",
            "longitude": "80.2341",
        },
        files={"file": ("gps.jpg", _make_jpeg(age_hours=0), "image/jpeg")},
    ).json()
    claims_by_key = {c["canonical_key"]: c for c in res["claims"]}
    assert claims_by_key["road_water_accumulation"]["evidence_state"] == "SUPPORTED"
    loc = next(c for k, c in claims_by_key.items() if k.startswith("location_"))
    assert loc["evidence_state"] == "SUPPORTED"


def test_scenario_08_two_independent_witnesses_corroborate(client: TestClient):
    inc_id = _create_inc(client, "Scenario 08 - Multi-Witness")
    client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "text", "raw_text": "Standing water flooding near Guindy Junction.", "reporter_name": "Witness 1"},
    )
    res = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "voice", "raw_text": "Heavy knee-deep floodwater across Guindy Junction road.", "reporter_name": "Witness 2"},
    ).json()
    hazard = next(c for c in res["claims"] if c["canonical_key"] == "road_water_accumulation")
    assert hazard["evidence_state"] == "SUPPORTED"
    assert len(hazard["supporting_report_ids"]) == 2


def test_scenario_09_action_recommendation_engine_always_requires_human_approval(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    structured = demo["copilot"]["structured_actions"]
    assert len(structured) >= 3
    for act in structured:
        assert act["requires_human_approval"] is True
        assert len(act["grounded_in_claim_ids"]) >= 1
        assert len(act["uncertainty_caveat"]) > 10


def test_scenario_10_full_lifecycle_with_metrics_and_audit_verification(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]
    prompt_id = demo["copilot"]["verification_prompts"][0]["id"]

    # Send verification prompt
    p_res = client.post(
        f"/api/incidents/{inc_id}/prompts/send",
        json={"prompt_id": prompt_id, "operator_name": "Duty Officer Meera"},
    )
    assert p_res.status_code == 200

    # Record human operator decision
    d_res = client.post(
        f"/api/incidents/{inc_id}/decisions",
        json={
            "operator_name": "Duty Officer Meera",
            "action_type": "SCOUT_VERIFICATION",
            "action_label": "Dispatch Scout Drone for Visual Check",
            "operator_notes": "Holding heavy ambulance until contradiction resolved.",
        },
    )
    assert d_res.status_code == 200
    assert len(d_res.json()["audit_trail"]) == 2

    # Verify cryptographic audit chain
    verify = client.get(f"/api/incidents/{inc_id}/audit/verify").json()
    assert verify["intact"] is True
    assert verify["entries_checked"] == 2

    # Verify real-world evaluation metrics endpoint
    metrics = client.get("/api/metrics").json()
    assert metrics["incidents_total"] >= 1
    assert metrics["reports_processed"] >= 3
    assert metrics["claims_total"] >= 4
    assert metrics["audit_decisions_recorded"] >= 2
    assert 0.0 <= metrics["claims_supported_pct"] <= 100.0
    assert 0.0 <= metrics["claims_requiring_review_pct"] <= 100.0


# --- Efficiency & Concurrency Verification ---


def test_sqlite_query_plans_use_indexes(client: TestClient):
    from backend.app import database as db

    client.post("/api/demo/reset")
    with db.get_conn() as conn:
        for sql in (
            "EXPLAIN QUERY PLAN SELECT * FROM reports WHERE incident_id = 'INC-DEMO-01' ORDER BY submitted_at ASC",
            "EXPLAIN QUERY PLAN SELECT * FROM extracted_claims WHERE incident_id = 'INC-DEMO-01'",
            "EXPLAIN QUERY PLAN SELECT * FROM deterministic_checks WHERE incident_id = 'INC-DEMO-01'",
            "EXPLAIN QUERY PLAN SELECT * FROM audit_logs WHERE incident_id = 'INC-DEMO-01' ORDER BY created_at DESC",
        ):
            plan = " ".join(str(r["detail"]) for r in conn.execute(sql).fetchall())
            assert "USING INDEX" in plan or "USING PRIMARY KEY" in plan, f"Full table scan detected: {plan}"


def test_concurrent_report_submissions_remain_consistent(client: TestClient):
    inc_id = _create_inc(client, "Concurrency Test")

    def _submit(i: int) -> int:
        r = client.post(
            f"/api/incidents/{inc_id}/reports",
            data={
                "modality": "text",
                "raw_text": f"Distinct sector {i} reports water accumulation near bridge {i}.",
                "reporter_name": f"Volunteer-{i}",
            },
        )
        return r.status_code

    with ThreadPoolExecutor(max_workers=4) as pool:
        codes = list(pool.map(_submit, range(1, 5)))

    assert all(c == 200 for c in codes)
    detail = client.get(f"/api/incidents/{inc_id}").json()
    assert len(detail["reports"]) == 4
