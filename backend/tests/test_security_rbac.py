from __future__ import annotations

import io
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.security import create_session_token, reset_security_state, sniff_magic_mime


@pytest.fixture()
def auth_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """TestClient with OPERATOR_AUTH_REQUIRED=true to strictly test RBAC & Auth."""
    monkeypatch.setenv("CRISISPROOF_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("OPERATOR_AUTH_REQUIRED", "true")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)

    from backend.app import database as db
    from backend.app import main as main_mod

    db.DATA_DIR = tmp_path / "data"
    db.UPLOAD_DIR = db.DATA_DIR / "uploads"
    db.DB_PATH = db.DATA_DIR / "crisisproof.db"
    db.ensure_dirs()
    db.init_db()
    main_mod._WRITE_RATE_BUCKETS.clear()
    reset_security_state()

    with TestClient(main_mod.app) as client:
        yield client


def _valid_png_bytes() -> bytes:
    img = Image.new("RGB", (16, 16), (10, 20, 30))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


# --- 1. Authentication & Role-Based Access Control (RBAC) ---


def test_operator_login_success_and_me_endpoint(auth_client: TestClient):
    res = auth_client.post(
        "/api/auth/login",
        json={"username": "Officer Kavya", "access_code": "EOC-2026", "role": "operator"},
    )
    assert res.status_code == 200
    token = res.json()["access_token"]
    assert res.json()["role"] == "operator"

    me = auth_client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json() == {"authenticated": True, "username": "Officer Kavya", "role": "operator"}


def test_operator_login_rejects_wrong_access_code(auth_client: TestClient):
    res = auth_client.post(
        "/api/auth/login",
        json={"username": "Intruder", "access_code": "WRONG-CODE", "role": "operator"},
    )
    assert res.status_code == 401
    assert res.json()["error_code"] == "HTTP_401"


def test_admin_login_rejects_operator_code_and_accepts_admin_code(auth_client: TestClient):
    bad = auth_client.post(
        "/api/auth/login",
        json={"username": "Admin", "access_code": "EOC-2026", "role": "admin"},
    )
    assert bad.status_code == 401

    good = auth_client.post(
        "/api/auth/login",
        json={"username": "Chief Admin", "access_code": "ADMIN-2026", "role": "admin"},
    )
    assert good.status_code == 200
    assert good.json()["role"] == "admin"


def test_unsupported_role_rejected(auth_client: TestClient):
    res = auth_client.post(
        "/api/auth/login",
        json={"username": "User", "access_code": "EOC-2026", "role": "superroot"},
    )
    assert res.status_code == 422


def test_unauthenticated_operator_endpoints_return_401(auth_client: TestClient):
    assert auth_client.post("/api/demo/reset").status_code == 401
    assert auth_client.post("/api/incidents", json={"title": "Test Flood", "region": "Chennai"}).status_code == 401
    assert auth_client.post(
        "/api/incidents/INC-DEMO-01/decisions",
        json={
            "operator_name": "Anon",
            "action_type": "HOLD_DISPATCH",
            "action_label": "Hold dispatch",
            "operator_notes": "Unauthorized attempt",
        },
    ).status_code == 401
    assert auth_client.post(
        "/api/incidents/INC-DEMO-01/prompts/send",
        json={"prompt_id": "prompt-1", "operator_name": "Anon"},
    ).status_code == 401
    assert auth_client.get("/api/incidents/INC-DEMO-01/audit/verify").status_code == 401


def test_citizen_cannot_escalate_to_operator_actions_403(auth_client: TestClient):
    citizen_token = create_session_token("Citizen Ravi", "citizen")
    headers = {"Authorization": f"Bearer {citizen_token}"}

    # Citizen MUST be blocked from operator decision approval (403 Forbidden)
    dec = auth_client.post(
        "/api/incidents/INC-DEMO-01/decisions",
        headers=headers,
        json={
            "operator_name": "Citizen Ravi",
            "action_type": "SCOUT_VERIFICATION",
            "action_label": "Citizen trying to approve dispatch",
            "operator_notes": "Role escalation attempt",
        },
    )
    assert dec.status_code == 403

    # Citizen MUST be blocked from sending operator verification prompts & creating incidents
    assert auth_client.post(
        "/api/incidents/INC-DEMO-01/prompts/send",
        headers=headers,
        json={"prompt_id": "prompt-1", "operator_name": "Citizen Ravi"},
    ).status_code == 403
    assert auth_client.post(
        "/api/incidents",
        headers=headers,
        json={"title": "Fake Incident", "region": "Chennai"},
    ).status_code == 403


def test_citizen_can_still_submit_emergency_report_when_auth_required(auth_client: TestClient):
    citizen_token = create_session_token("Citizen Meena", "citizen")
    res = auth_client.post(
        "/api/incidents/INC-DEMO-01/reports",
        headers={"Authorization": f"Bearer {citizen_token}"},
        data={
            "modality": "text",
            "raw_text": "Water rising near Railway Road south end.",
            "reporter_role": "Citizen",
            "reporter_name": "Meena",
            "language": "en",
        },
    )
    assert res.status_code == 200


def test_malformed_tampered_and_expired_tokens_rejected(auth_client: TestClient):
    # Malformed token
    r1 = auth_client.post("/api/demo/reset", headers={"Authorization": "Bearer not.a.jwt.token"})
    assert r1.status_code == 401

    # Tampered signature
    valid = create_session_token("Officer", "operator")
    tampered = valid[:-4] + "AAAA"
    r2 = auth_client.post("/api/demo/reset", headers={"Authorization": f"Bearer {tampered}"})
    assert r2.status_code == 401

    # Expired token
    expired = create_session_token("Officer", "operator", ttl_seconds=-10)
    r3 = auth_client.post("/api/demo/reset", headers={"Authorization": f"Bearer {expired}"})
    assert r3.status_code == 401


def test_operator_and_admin_tokens_succeed_on_protected_endpoints(auth_client: TestClient):
    op_token = create_session_token("Officer Priya", "operator")
    res = auth_client.post(
        "/api/incidents/INC-DEMO-01/decisions",
        headers={"Authorization": f"Bearer {op_token}"},
        json={
            "operator_name": "Officer Priya",
            "action_type": "SCOUT_VERIFICATION",
            "action_label": "Dispatch Local Scout",
            "operator_notes": "Authorized operator decision.",
        },
    )
    assert res.status_code == 200
    assert res.json()["audit_trail"][0]["operator_name"] == "Officer Priya"


# --- 2. Binary Magic-Byte MIME Spoofing Protection ---


@pytest.mark.parametrize(
    "payload,expected",
    [
        (b"MZ\x90\x00\x03\x00\x00\x00", "application/x-blocked"),
        (b"\x7fELF\x02\x01\x01\x00", "application/x-blocked"),
        (b"<!DOCTYPE html><html><script>alert(1)</script></html>", "application/x-blocked"),
        (b"<?php echo shell_exec($_GET['c']); ?>", "application/x-blocked"),
        (b"\xff\xd8\xff\xe0\x00\x10JFIF", "image/jpeg"),
        (b"\x89PNG\r\n\x1a\n\x00\x00", "image/png"),
        (b"RIFF\x00\x00\x00\x00WEBP", "image/webp"),
        (b"RIFF\x00\x00\x00\x00WAVE", "audio/wav"),
        (b"OggS\x00\x02\x00\x00", "audio/ogg"),
    ],
)
def test_sniff_magic_mime_detects_real_signatures(payload: bytes, expected: str):
    assert sniff_magic_mime(payload) == expected


def test_mime_spoofing_exe_disguised_as_jpeg_blocked_415(auth_client: TestClient):
    res = auth_client.post(
        "/api/incidents/INC-DEMO-01/reports",
        data={"modality": "photo", "raw_text": "Spoofed exe"},
        files={"file": ("flood.jpg", b"MZ\x90\x00fake-windows-binary", "image/jpeg")},
    )
    assert res.status_code == 415
    assert "magic-byte" in res.json()["detail"].lower()


def test_mime_spoofing_html_disguised_as_png_blocked_415(auth_client: TestClient):
    res = auth_client.post(
        "/api/incidents/INC-DEMO-01/reports",
        data={"modality": "photo", "raw_text": "Spoofed html"},
        files={"file": ("road.png", b"<html><script>alert(1)</script></html>", "image/png")},
    )
    assert res.status_code == 415


def test_valid_png_passes_magic_byte_inspection(auth_client: TestClient):
    res = auth_client.post(
        "/api/incidents/INC-DEMO-01/reports",
        data={"modality": "photo", "raw_text": "Valid road flood PNG"},
        files={"file": ("road.png", _valid_png_bytes(), "image/png")},
    )
    assert res.status_code == 200


# --- 3. Cryptographic Audit Hash-Chain Tamper Detection ---


def test_audit_hash_chain_detects_silent_database_tampering(auth_client: TestClient):
    from backend.app import database as db

    op_token = create_session_token("Officer Arun", "operator")
    headers = {"Authorization": f"Bearer {op_token}"}

    for idx in range(2):
        r = auth_client.post(
            "/api/incidents/INC-DEMO-01/decisions",
            headers=headers,
            json={
                "operator_name": "Officer Arun",
                "action_type": "HOLD_DISPATCH",
                "action_label": f"Hold Dispatch #{idx + 1}",
                "operator_notes": f"Verified rationale #{idx + 1}",
            },
        )
        assert r.status_code == 200

    # Clean chain must verify intact
    clean = auth_client.get("/api/incidents/INC-DEMO-01/audit/verify", headers=headers)
    assert clean.status_code == 200
    assert clean.json()["intact"] is True
    assert clean.json()["entries_checked"] == 2
    assert len(clean.json()["head_hash"]) == 64

    # Simulate an attacker silently modifying an older audit record in SQLite
    with db.get_conn() as conn:
        first_id = conn.execute(
            "SELECT id FROM audit_logs WHERE incident_id = 'INC-DEMO-01' ORDER BY rowid ASC LIMIT 1"
        ).fetchone()["id"]
        conn.execute(
            "UPDATE audit_logs SET operator_notes = 'SILENTLY EDITED NOTES' WHERE id = ?",
            (first_id,),
        )

    tampered = auth_client.get("/api/incidents/INC-DEMO-01/audit/verify", headers=headers)
    assert tampered.status_code == 200
    assert tampered.json()["intact"] is False
    assert first_id in tampered.json()["tampered_entry_ids"]


# --- 4. Request Tracing & Rate Limiting ---


def test_request_id_header_and_error_envelope(auth_client: TestClient):
    r = auth_client.get("/api/incidents/INC-DOES-NOT-EXIST", headers={"X-Request-ID": "trace-abc-123"})
    assert r.status_code == 404
    assert r.headers.get("x-request-id") == "trace-abc-123"
    body = r.json()
    assert body["request_id"] == "trace-abc-123"
    assert body["error_code"] == "HTTP_404"


def test_rate_limiter_enforces_429(auth_client: TestClient, monkeypatch: pytest.MonkeyPatch):
    from backend.app import main as main_mod

    monkeypatch.setattr(main_mod, "_RATE_LIMIT_MAX_WRITES", 2)
    main_mod._WRITE_RATE_BUCKETS.clear()

    payload = {"modality": "text", "raw_text": "Rate limit probe message"}
    assert auth_client.post("/api/incidents/INC-DEMO-01/reports", data=payload).status_code == 200
    assert auth_client.post("/api/incidents/INC-DEMO-01/reports", data=payload).status_code == 200
    blocked = auth_client.post("/api/incidents/INC-DEMO-01/reports", data=payload)
    assert blocked.status_code == 429
    assert blocked.json()["error_code"] == "RATE_LIMITED"


# --- 5. Token Revocation, Secret Rotation, Admin-Only RBAC & Brute-Force Lockout ---


def test_logout_revokes_token_immediately(auth_client: TestClient):
    login = auth_client.post(
        "/api/auth/login",
        json={"username": "Officer Revoke", "access_code": "EOC-2026", "role": "operator"},
    )
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    assert auth_client.get("/api/auth/me", headers=headers).status_code == 200
    assert auth_client.post("/api/auth/logout", headers=headers).status_code == 200
    # Reusing revoked token MUST fail with 401
    assert auth_client.get("/api/auth/me", headers=headers).status_code == 401


def test_admin_only_revoke_all_blocks_operator_and_invalidates_sessions(auth_client: TestClient):
    op_token = create_session_token("Officer Regular", "operator")
    admin_token = create_session_token("Chief Admin", "admin")

    # Operator CANNOT call admin-only endpoint -> 403
    denied = auth_client.post(
        "/api/auth/revoke-all",
        headers={"Authorization": f"Bearer {op_token}"},
    )
    assert denied.status_code == 403

    # Admin CAN call revoke-all -> 200 and prior operator token immediately fails with 401
    ok = auth_client.post(
        "/api/auth/revoke-all",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert ok.status_code == 200
    assert auth_client.get("/api/auth/me", headers={"Authorization": f"Bearer {op_token}"}).status_code == 401


def test_secret_rotation_accepts_previous_secret_and_rejects_after_cutover(
    auth_client: TestClient, monkeypatch: pytest.MonkeyPatch
):
    old_secret = "old-secret-v1"
    new_secret = "new-secret-v2"
    old_token = create_session_token("Officer Rotate", "operator", secret_override=old_secret)

    # During rotation: primary=new, previous=old -> old token still valid
    monkeypatch.setenv("OPERATOR_JWT_SECRET", new_secret)
    monkeypatch.setenv("OPERATOR_JWT_SECRET_PREVIOUS", old_secret)
    assert auth_client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 200

    # After cutover: previous removed -> old token immediately rejected with 401
    monkeypatch.delenv("OPERATOR_JWT_SECRET_PREVIOUS", raising=False)
    assert auth_client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code == 401


def test_brute_force_login_lockout_after_five_failures(auth_client: TestClient):
    for _ in range(5):
        r = auth_client.post(
            "/api/auth/login",
            json={"username": "TargetOfficer", "access_code": "BAD-GUESS", "role": "operator"},
        )
        assert r.status_code == 401

    # 6th attempt locked out with 429 even with correct code
    locked = auth_client.post(
        "/api/auth/login",
        json={"username": "TargetOfficer", "access_code": "EOC-2026", "role": "operator"},
    )
    assert locked.status_code == 429


# --- 6. Concurrent Audit Writes, Deletion, Reordering & DBA Rewrite Detection ---


def test_concurrent_audit_writes_preserve_strict_chain_ordering(auth_client: TestClient):
    op_token = create_session_token("Concurrent Officer", "operator")
    headers = {"Authorization": f"Bearer {op_token}"}

    def _write(idx: int) -> int:
        res = auth_client.post(
            "/api/incidents/INC-DEMO-01/decisions",
            headers=headers,
            json={
                "operator_name": f"Officer-{idx}",
                "action_type": "SCOUT_VERIFICATION",
                "action_label": f"Concurrent Decision #{idx}",
                "operator_notes": f"Parallel write check {idx}",
            },
        )
        return res.status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        codes = list(pool.map(_write, range(1, 7)))

    assert all(c == 200 for c in codes)
    verify = auth_client.get("/api/incidents/INC-DEMO-01/audit/verify", headers=headers).json()
    assert verify["intact"] is True
    assert verify["entries_checked"] == 6
    assert verify["tampered_entry_ids"] == []


def test_audit_chain_detects_deleted_entry_and_dba_plain_sha256_rewrite(auth_client: TestClient):
    from backend.app import database as db

    op_token = create_session_token("Officer Audit", "operator")
    headers = {"Authorization": f"Bearer {op_token}"}

    for idx in range(3):
        assert (
            auth_client.post(
                "/api/incidents/INC-DEMO-01/decisions",
                headers=headers,
                json={
                    "operator_name": "Officer Audit",
                    "action_type": "HOLD_DISPATCH",
                    "action_label": f"Decision {idx + 1}",
                    "operator_notes": f"Notes {idx + 1}",
                },
            ).status_code
            == 200
        )

    # 1. Delete the middle entry -> must detect seq_no gap & broken prev_entry_hash
    with db.get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM audit_logs WHERE incident_id = 'INC-DEMO-01' ORDER BY seq_no ASC"
        ).fetchall()
        middle_id = rows[1]["id"]
        conn.execute("DELETE FROM audit_logs WHERE id = ?", (middle_id,))

    after_delete = auth_client.get("/api/incidents/INC-DEMO-01/audit/verify", headers=headers).json()
    assert after_delete["intact"] is False

    # 2. Simulate a DBA rewriting seq_no, prev_entry_hash, and entry_hash WITHOUT the server AUDIT_HMAC_SECRET
    with db.get_conn() as conn:
        remaining = conn.execute(
            "SELECT * FROM audit_logs WHERE incident_id = 'INC-DEMO-01' ORDER BY rowid ASC"
        ).fetchall()
        prev = "GENESIS"
        for new_seq, row in enumerate(remaining, start=1):
            forged_hash = db._compute_audit_entry_hash(
                entry_id=row["id"],
                incident_id=row["incident_id"],
                seq_no=new_seq,
                operator_name=row["operator_name"],
                action_type=row["action_type"],
                action_label=row["action_label"],
                operator_notes="DBA FORGED NOTES",
                graph_hash=row["graph_hash"],
                claim_states_json=row["claim_states_json"],
                evidence_gaps_json=row["evidence_gaps_json"],
                prev_entry_hash=prev,
                created_at=row["created_at"],
            )
            conn.execute(
                "UPDATE audit_logs SET seq_no = ?, operator_notes = 'DBA FORGED NOTES', prev_entry_hash = ?, entry_hash = ?, chain_hmac = 'forged-hmac' WHERE id = ?",
                (new_seq, prev, forged_hash, row["id"]),
            )
            prev = forged_hash

    after_dba_rewrite = auth_client.get("/api/incidents/INC-DEMO-01/audit/verify", headers=headers).json()
    assert after_dba_rewrite["intact"] is False
    assert len(after_dba_rewrite["tampered_entry_ids"]) == 2


def test_revocation_and_lockout_persist_across_app_restart(auth_client: TestClient):
    """Verify revoked tokens and brute-force lockouts survive a fresh TestClient (simulated restart)."""
    from backend.app import main as main_mod

    login = auth_client.post(
        "/api/auth/login",
        json={"username": "Officer Persist", "access_code": "EOC-2026", "role": "operator"},
    )
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert auth_client.post("/api/auth/logout", headers=headers).status_code == 200

    # Trigger 5 failed logins for another account
    for _ in range(5):
        assert (
            auth_client.post(
                "/api/auth/login",
                json={"username": "LockedAfterRestart", "access_code": "WRONG", "role": "operator"},
            ).status_code
            == 401
        )

    # Simulate application restart with a brand new TestClient instance
    with TestClient(main_mod.app) as restarted_client:
        assert restarted_client.get("/api/auth/me", headers=headers).status_code == 401
        assert (
            restarted_client.post(
                "/api/auth/login",
                json={"username": "LockedAfterRestart", "access_code": "EOC-2026", "role": "operator"},
            ).status_code
            == 429
        )
