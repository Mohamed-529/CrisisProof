from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient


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


def test_empty_and_whitespace_citizen_input(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]

    # Whitespace-only text with no file should be rejected cleanly (422), NOT stored as garbage
    resp = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "text", "raw_text": "     ", "location_hint": "   "},
    )
    assert resp.status_code == 422, f"Expected 422 for blank report, got {resp.status_code}"


def test_multilingual_tamil_tanglish_emoji_citizen_input(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]

    resp = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={
            "modality": "voice",
            "raw_text": "மழை தண்ணி இடுப்பளவு இருக்கு Railway Road பக்கத்துல, 15 வீடு மூழ்கிடுச்சு 🌊🆘",
            "language": "ta",
            "reporter_name": "கார்த்திக்",
            "location_hint": "Railway Road",
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    latest = data["reports"][-1]
    assert "மழை" in latest["raw_text"]
    assert latest["reporter_name"] == "கார்த்திக்"
    assert len(data["claims"]) >= 4


def test_xss_and_sql_injection_inputs_are_safely_stored_not_executed(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]

    xss_payload = "<script>alert('xss')</script> Water near Railway Road"
    sqli_payload = "'; DROP TABLE reports; --"

    r1 = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={
            "modality": "text",
            "raw_text": xss_payload,
            "reporter_name": sqli_payload,
            "location_hint": sqli_payload,
        },
    )
    assert r1.status_code == 200
    # Verify reports table still intact and parameterized safely
    check = client.get(f"/api/incidents/{inc_id}")
    assert check.status_code == 200
    assert len(check.json()["reports"]) == 4


def test_corrupted_jpeg_and_zero_byte_photo_uploads(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]

    # Corrupted random bytes claiming to be image/jpeg -> Pillow must NOT crash with 500
    corrupt = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "photo", "raw_text": "Blurry flood photo"},
        files={"file": ("broken.jpg", b"not-a-real-jpeg-bytes", "image/jpeg")},
    )
    assert corrupt.status_code == 200
    rpt = corrupt.json()["reports"][-1]
    assert rpt["exif"]["has_exif"] is False

    # 0-byte upload
    empty_file = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "photo", "raw_text": "Empty upload"},
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    assert empty_file.status_code in (200, 400, 422)


def test_oversized_upload_rejected_with_413(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]

    big_payload = b"0" * (15 * 1024 * 1024 + 10)
    resp = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "photo", "raw_text": "Huge image"},
        files={"file": ("huge.jpg", big_payload, "image/jpeg")},
    )
    assert resp.status_code == 413


def test_very_long_citizen_text_and_operator_decision_bounds(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]

    # 4000-char panicked text should not crash
    long_text = ("Water rising fast near Railway Road! " * 110).strip()
    r = client.post(
        f"/api/incidents/{inc_id}/reports",
        data={"modality": "text", "raw_text": long_text},
    )
    assert r.status_code == 200

    # Operator decision with 1-char name (min_length=2) -> 422
    bad_op = client.post(
        f"/api/incidents/{inc_id}/decisions",
        json={
            "operator_name": "A",
            "action_type": "HOLD",
            "action_label": "Hold dispatch",
            "operator_notes": "Checking",
        },
    )
    assert bad_op.status_code == 422

    # Invalid prompt ID -> 404
    bad_prompt = client.post(
        f"/api/incidents/{inc_id}/prompts/send",
        json={"prompt_id": "prompt-does-not-exist", "operator_name": "Officer"},
    )
    assert bad_prompt.status_code == 404


def test_nan_or_out_of_range_coordinates(client: TestClient):
    demo = client.post("/api/demo/reset").json()
    inc_id = demo["incident"]["id"]

    for lat, lon in [("91.0", "80.0"), ("13.0", "-181.0"), ("not-a-number", "80.0")]:
        resp = client.post(
            f"/api/incidents/{inc_id}/reports",
            data={"modality": "text", "raw_text": "Flood", "latitude": lat, "longitude": lon},
        )
        assert resp.status_code == 422, f"Expected 422 for ({lat}, {lon}), got {resp.status_code}"
