from __future__ import annotations

import hashlib
import hmac
import json
import os
import sqlite3
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

from .config import get_settings

_AUDIT_WRITE_LOCK = threading.Lock()


DATA_DIR = Path(os.getenv("CRISISPROOF_DATA_DIR", Path(__file__).resolve().parent.parent / "data"))
UPLOAD_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "crisisproof.db"


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    ensure_dirs()
    conn = sqlite3.connect(str(DB_PATH), timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS incidents (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                region TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS reports (
                id TEXT NOT NULL,
                incident_id TEXT NOT NULL,
                modality TEXT NOT NULL CHECK (modality IN ('voice', 'photo', 'text')),
                reporter_role TEXT NOT NULL,
                reporter_name TEXT NOT NULL,
                language TEXT NOT NULL,
                raw_text TEXT NOT NULL,
                transcript TEXT,
                visual_observations TEXT,
                location_hint TEXT,
                latitude REAL,
                longitude REAL,
                media_filename TEXT,
                media_url TEXT,
                exif_json TEXT,
                extraction_engine TEXT NOT NULL,
                submitted_at TEXT NOT NULL,
                PRIMARY KEY (incident_id, id),
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS extracted_claims (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL,
                report_id TEXT NOT NULL,
                canonical_key TEXT NOT NULL,
                claim_text TEXT NOT NULL,
                category TEXT NOT NULL,
                stance TEXT NOT NULL,
                evidence_scope TEXT NOT NULL,
                visible_street_sign INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
                FOREIGN KEY (incident_id, report_id) REFERENCES reports(incident_id, id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS deterministic_checks (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL,
                report_id TEXT,
                claim_key TEXT,
                check_type TEXT NOT NULL,
                status TEXT NOT NULL,
                summary TEXT NOT NULL,
                limitation TEXT NOT NULL,
                details_json TEXT NOT NULL,
                checked_at TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS sent_prompts (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL,
                prompt_id TEXT NOT NULL,
                operator_name TEXT NOT NULL,
                sent_at TEXT NOT NULL,
                UNIQUE (incident_id, prompt_id),
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                incident_id TEXT NOT NULL,
                seq_no INTEGER NOT NULL DEFAULT 1,
                operator_name TEXT NOT NULL,
                action_type TEXT NOT NULL,
                action_label TEXT NOT NULL,
                operator_notes TEXT NOT NULL,
                graph_hash TEXT NOT NULL,
                claim_states_json TEXT NOT NULL,
                evidence_gaps_json TEXT NOT NULL,
                prev_entry_hash TEXT NOT NULL DEFAULT 'GENESIS',
                entry_hash TEXT NOT NULL DEFAULT '',
                chain_hmac TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_reports_incident_time
                ON reports (incident_id, submitted_at);
            CREATE INDEX IF NOT EXISTS idx_claims_incident_key
                ON extracted_claims (incident_id, canonical_key);
            CREATE INDEX IF NOT EXISTS idx_checks_incident
                ON deterministic_checks (incident_id, claim_key);
            CREATE INDEX IF NOT EXISTS idx_audit_incident_time
                ON audit_logs (incident_id, created_at DESC);

            CREATE TABLE IF NOT EXISTS revoked_tokens (
                jti TEXT PRIMARY KEY,
                revoked_at REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS security_state (
                key TEXT PRIMARY KEY,
                int_value INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS login_failures (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                lockout_key TEXT NOT NULL,
                attempted_at REAL NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_login_failures_key_time
                ON login_failures (lockout_key, attempted_at);
            """
        )
        # Safe forward-migration for existing SQLite files
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(audit_logs)").fetchall()}
        if "seq_no" not in cols:
            conn.execute("ALTER TABLE audit_logs ADD COLUMN seq_no INTEGER NOT NULL DEFAULT 1")
        if "prev_entry_hash" not in cols:
            conn.execute("ALTER TABLE audit_logs ADD COLUMN prev_entry_hash TEXT NOT NULL DEFAULT 'GENESIS'")
        if "entry_hash" not in cols:
            conn.execute("ALTER TABLE audit_logs ADD COLUMN entry_hash TEXT NOT NULL DEFAULT ''")
        if "chain_hmac" not in cols:
            conn.execute("ALTER TABLE audit_logs ADD COLUMN chain_hmac TEXT NOT NULL DEFAULT ''")


def create_incident(incident_id: str, title: str, region: str, created_at: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO incidents (id, title, region, created_at) VALUES (?, ?, ?, ?)",
            (incident_id, title, region, created_at),
        )


def delete_incident(incident_id: str) -> None:
    with get_conn() as conn:
        media_rows = conn.execute(
            "SELECT media_filename FROM reports WHERE incident_id = ? AND media_filename IS NOT NULL",
            (incident_id,),
        ).fetchall()
        conn.execute("DELETE FROM incidents WHERE id = ?", (incident_id,))

    for row in media_rows:
        fname = row["media_filename"]
        if fname:
            path = (UPLOAD_DIR / Path(fname).name).resolve()
            if path.parent == UPLOAD_DIR.resolve() and path.is_file():
                path.unlink(missing_ok=True)


def list_incidents_with_counts() -> List[Dict[str, Any]]:
    """Single-query incident listing with report & claim counts (avoids N+1 hydration)."""
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT
                i.id,
                i.title,
                i.region,
                i.created_at,
                (SELECT COUNT(*) FROM reports r WHERE r.incident_id = i.id) AS report_count,
                (SELECT COUNT(DISTINCT ec.canonical_key) FROM extracted_claims ec WHERE ec.incident_id = i.id) AS claim_count
            FROM incidents i
            ORDER BY i.created_at DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


def list_incidents() -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM incidents ORDER BY created_at DESC"
        ).fetchall()
        return [dict(r) for r in rows]


def get_incident(incident_id: str) -> Optional[Dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM incidents WHERE id = ?", (incident_id,)
        ).fetchone()
        return dict(row) if row else None


def insert_report(report: Dict[str, Any]) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO reports (
                id, incident_id, modality, reporter_role, reporter_name, language,
                raw_text, transcript, visual_observations, location_hint,
                latitude, longitude, media_filename, media_url, exif_json,
                extraction_engine, submitted_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                report["id"],
                report["incident_id"],
                report["modality"],
                report["reporter_role"],
                report["reporter_name"],
                report["language"],
                report["raw_text"],
                report.get("transcript"),
                report.get("visual_observations"),
                report.get("location_hint"),
                report.get("latitude"),
                report.get("longitude"),
                report.get("media_filename"),
                report.get("media_url"),
                json.dumps(report["exif"]) if report.get("exif") else None,
                report["extraction_engine"],
                report["submitted_at"],
            ),
        )


def get_reports(incident_id: str) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM reports WHERE incident_id = ? ORDER BY submitted_at ASC",
            (incident_id,),
        ).fetchall()
        out = []
        for r in rows:
            item = dict(r)
            item["exif"] = json.loads(item["exif_json"]) if item.get("exif_json") else None
            out.append(item)
        return out


def insert_extracted_claim(row: Dict[str, Any]) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO extracted_claims (
                id, incident_id, report_id, canonical_key, claim_text,
                category, stance, evidence_scope, visible_street_sign, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                row["id"],
                row["incident_id"],
                row["report_id"],
                row["canonical_key"],
                row["claim_text"],
                row["category"],
                row["stance"],
                row["evidence_scope"],
                1 if row.get("visible_street_sign") else 0,
                row["created_at"],
            ),
        )


def get_extracted_claims(incident_id: str) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM extracted_claims WHERE incident_id = ? ORDER BY created_at ASC",
            (incident_id,),
        ).fetchall()
        return [dict(r) for r in rows]


def insert_deterministic_check(check: Dict[str, Any]) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO deterministic_checks (
                id, incident_id, report_id, claim_key, check_type,
                status, summary, limitation, details_json, checked_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                check["id"],
                check["incident_id"],
                check.get("report_id"),
                check.get("claim_key"),
                check["check_type"],
                check["status"],
                check["summary"],
                check["limitation"],
                json.dumps(check.get("details", {})),
                check["checked_at"],
            ),
        )


def get_deterministic_checks(incident_id: str) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM deterministic_checks WHERE incident_id = ? ORDER BY checked_at ASC",
            (incident_id,),
        ).fetchall()
        out = []
        for r in rows:
            item = dict(r)
            item["details"] = json.loads(item["details_json"]) if item.get("details_json") else {}
            out.append(item)
        return out


def mark_prompt_sent(record_id: str, incident_id: str, prompt_id: str, operator_name: str, sent_at: str) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO sent_prompts (id, incident_id, prompt_id, operator_name, sent_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (record_id, incident_id, prompt_id, operator_name, sent_at),
        )


def get_sent_prompt_ids(incident_id: str) -> set[str]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT prompt_id FROM sent_prompts WHERE incident_id = ?",
            (incident_id,),
        ).fetchall()
        return {r["prompt_id"] for r in rows}


def _audit_hmac_key() -> bytes:
    secret = os.getenv("AUDIT_HMAC_SECRET", "").strip() or get_settings().audit_hmac_secret
    return secret.encode("utf-8")


def _compute_audit_entry_hash(
    *,
    entry_id: str,
    incident_id: str,
    seq_no: int,
    operator_name: str,
    action_type: str,
    action_label: str,
    operator_notes: str,
    graph_hash: str,
    claim_states_json: str,
    evidence_gaps_json: str,
    prev_entry_hash: str,
    created_at: str,
) -> str:
    canonical = json.dumps(
        {
            "id": entry_id,
            "incident_id": incident_id,
            "seq_no": seq_no,
            "operator_name": operator_name,
            "action_type": action_type,
            "action_label": action_label,
            "operator_notes": operator_notes,
            "graph_hash": graph_hash,
            "claim_states_json": claim_states_json,
            "evidence_gaps_json": evidence_gaps_json,
            "prev_entry_hash": prev_entry_hash,
            "created_at": created_at,
        },
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _compute_chain_hmac(
    *,
    entry_id: str,
    incident_id: str,
    seq_no: int,
    operator_name: str,
    action_type: str,
    action_label: str,
    operator_notes: str,
    graph_hash: str,
    claim_states_json: str,
    evidence_gaps_json: str,
    prev_entry_hash: str,
    entry_hash: str,
    created_at: str,
) -> str:
    """Sign all security-relevant audit fields directly with server-side AUDIT_HMAC_SECRET."""
    canonical = json.dumps(
        {
            "id": entry_id,
            "incident_id": incident_id,
            "seq_no": seq_no,
            "operator_name": operator_name,
            "action_type": action_type,
            "action_label": action_label,
            "operator_notes": operator_notes,
            "graph_hash": graph_hash,
            "claim_states_json": claim_states_json,
            "evidence_gaps_json": evidence_gaps_json,
            "prev_entry_hash": prev_entry_hash,
            "entry_hash": entry_hash,
            "created_at": created_at,
        },
        sort_keys=True,
        separators=(",", ":"),
    ).encode("utf-8")
    return hmac.new(_audit_hmac_key(), canonical, hashlib.sha256).hexdigest()


def insert_audit_log(record: Dict[str, Any]) -> None:
    claim_states_json = json.dumps(record["claim_states_snapshot"], sort_keys=True)
    evidence_gaps_json = json.dumps(record["evidence_gaps_at_decision"])
    with _AUDIT_WRITE_LOCK:
        with get_conn() as conn:
            conn.execute("BEGIN IMMEDIATE")
            last_row = conn.execute(
                "SELECT seq_no, entry_hash FROM audit_logs WHERE incident_id = ? ORDER BY seq_no DESC, rowid DESC LIMIT 1",
                (record["incident_id"],),
            ).fetchone()
            next_seq = (int(last_row["seq_no"]) + 1) if last_row else 1
            prev_hash = last_row["entry_hash"] if (last_row and last_row["entry_hash"]) else "GENESIS"
            entry_hash = _compute_audit_entry_hash(
                entry_id=record["id"],
                incident_id=record["incident_id"],
                seq_no=next_seq,
                operator_name=record["operator_name"],
                action_type=record["action_type"],
                action_label=record["action_label"],
                operator_notes=record["operator_notes"],
                graph_hash=record["graph_hash"],
                claim_states_json=claim_states_json,
                evidence_gaps_json=evidence_gaps_json,
                prev_entry_hash=prev_hash,
                created_at=record["created_at"],
            )
            chain_hmac = _compute_chain_hmac(
                entry_id=record["id"],
                incident_id=record["incident_id"],
                seq_no=next_seq,
                operator_name=record["operator_name"],
                action_type=record["action_type"],
                action_label=record["action_label"],
                operator_notes=record["operator_notes"],
                graph_hash=record["graph_hash"],
                claim_states_json=claim_states_json,
                evidence_gaps_json=evidence_gaps_json,
                prev_entry_hash=prev_hash,
                entry_hash=entry_hash,
                created_at=record["created_at"],
            )
            conn.execute(
                """
                INSERT INTO audit_logs (
                    id, incident_id, seq_no, operator_name, action_type, action_label,
                    operator_notes, graph_hash, claim_states_json, evidence_gaps_json,
                    prev_entry_hash, entry_hash, chain_hmac, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["incident_id"],
                    next_seq,
                    record["operator_name"],
                    record["action_type"],
                    record["action_label"],
                    record["operator_notes"],
                    record["graph_hash"],
                    claim_states_json,
                    evidence_gaps_json,
                    prev_hash,
                    entry_hash,
                    chain_hmac,
                    record["created_at"],
                ),
            )


def get_audit_logs(incident_id: str) -> List[Dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM audit_logs WHERE incident_id = ? ORDER BY seq_no DESC, rowid DESC",
            (incident_id,),
        ).fetchall()
        out = []
        for r in rows:
            item = dict(r)
            item["claim_states_snapshot"] = json.loads(item["claim_states_json"])
            item["evidence_gaps_at_decision"] = json.loads(item["evidence_gaps_json"])
            out.append(item)
        return out


def verify_audit_chain(incident_id: str) -> Dict[str, Any]:
    """
    Recompute the entire SHA-256 + HMAC-SHA256 hash chain for an incident's audit trail.
    Detects:
      - Modified fields in any historical entry
      - Deleted entries (seq_no gap or broken prev_entry_hash)
      - Reordered entries (seq_no / prev_entry_hash mismatch)
      - Full-table DBA rewrite without the server AUDIT_HMAC_SECRET
    """
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM audit_logs WHERE incident_id = ? ORDER BY rowid ASC",
            (incident_id,),
        ).fetchall()

    expected_prev = "GENESIS"
    expected_seq = 1
    tampered_ids: List[str] = []
    for r in rows:
        row_seq = int(r["seq_no"])
        if row_seq != expected_seq:
            tampered_ids.append(r["id"])
        if r["prev_entry_hash"] != expected_prev:
            if r["id"] not in tampered_ids:
                tampered_ids.append(r["id"])
        recomputed = _compute_audit_entry_hash(
            entry_id=r["id"],
            incident_id=r["incident_id"],
            seq_no=row_seq,
            operator_name=r["operator_name"],
            action_type=r["action_type"],
            action_label=r["action_label"],
            operator_notes=r["operator_notes"],
            graph_hash=r["graph_hash"],
            claim_states_json=r["claim_states_json"],
            evidence_gaps_json=r["evidence_gaps_json"],
            prev_entry_hash=r["prev_entry_hash"],
            created_at=r["created_at"],
        )
        if r["entry_hash"] != recomputed:
            if r["id"] not in tampered_ids:
                tampered_ids.append(r["id"])
        expected_hmac = _compute_chain_hmac(
            entry_id=r["id"],
            incident_id=r["incident_id"],
            seq_no=row_seq,
            operator_name=r["operator_name"],
            action_type=r["action_type"],
            action_label=r["action_label"],
            operator_notes=r["operator_notes"],
            graph_hash=r["graph_hash"],
            claim_states_json=r["claim_states_json"],
            evidence_gaps_json=r["evidence_gaps_json"],
            prev_entry_hash=r["prev_entry_hash"],
            entry_hash=recomputed,
            created_at=r["created_at"],
        )
        if not hmac.compare_digest(r["chain_hmac"] or "", expected_hmac):
            if r["id"] not in tampered_ids:
                tampered_ids.append(r["id"])

        expected_prev = r["entry_hash"] or recomputed
        expected_seq += 1

    return {
        "incident_id": incident_id,
        "entries_checked": len(rows),
        "intact": len(tampered_ids) == 0,
        "tampered_entry_ids": tampered_ids,
        "head_hash": expected_prev,
    }


def get_system_metrics_raw() -> Dict[str, Any]:
    """Return real aggregate counts from SQLite for the evaluation metrics endpoint."""
    with get_conn() as conn:
        incident_count = conn.execute("SELECT COUNT(*) FROM incidents").fetchone()[0]
        report_count = conn.execute("SELECT COUNT(*) FROM reports").fetchone()[0]
        gemini_report_count = conn.execute(
            "SELECT COUNT(*) FROM reports WHERE extraction_engine = 'gemini-2.5-flash'"
        ).fetchone()[0]
        fallback_report_count = report_count - gemini_report_count
        audit_count = conn.execute("SELECT COUNT(*) FROM audit_logs").fetchone()[0]
        check_count = conn.execute("SELECT COUNT(*) FROM deterministic_checks").fetchone()[0]
    return {
        "incidents_total": int(incident_count),
        "reports_processed": int(report_count),
        "gemini_live_extractions": int(gemini_report_count),
        "fallback_extractions": int(fallback_report_count),
        "audit_decisions_recorded": int(audit_count),
        "deterministic_checks_run": int(check_count),
    }


# --- Persistent Security State (survives application restarts) ---


def persist_revoked_jti(jti: str, now_ts: float) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO revoked_tokens (jti, revoked_at) VALUES (?, ?)",
            (jti, now_ts),
        )


def is_jti_revoked(jti: str) -> bool:
    with get_conn() as conn:
        row = conn.execute("SELECT 1 FROM revoked_tokens WHERE jti = ?", (jti,)).fetchone()
        return row is not None


def get_min_token_version() -> int:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT int_value FROM security_state WHERE key = 'min_token_version'"
        ).fetchone()
        return int(row["int_value"]) if row else 1


def bump_min_token_version() -> int:
    with get_conn() as conn:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute(
            "SELECT int_value FROM security_state WHERE key = 'min_token_version'"
        ).fetchone()
        new_ver = (int(row["int_value"]) + 1) if row else 2
        conn.execute(
            "INSERT OR REPLACE INTO security_state (key, int_value) VALUES ('min_token_version', ?)",
            (new_ver,),
        )
        return new_ver


def record_login_failure_db(lockout_key: str, now_ts: float) -> None:
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO login_failures (lockout_key, attempted_at) VALUES (?, ?)",
            (lockout_key, now_ts),
        )


def count_recent_login_failures(lockout_key: str, cutoff_ts: float) -> int:
    with get_conn() as conn:
        conn.execute("DELETE FROM login_failures WHERE attempted_at < ?", (cutoff_ts,))
        row = conn.execute(
            "SELECT COUNT(*) FROM login_failures WHERE lockout_key = ? AND attempted_at >= ?",
            (lockout_key, cutoff_ts),
        ).fetchone()
        return int(row[0])


def clear_login_failures_db(lockout_key: str) -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM login_failures WHERE lockout_key = ?", (lockout_key,))


def clear_all_security_state_db() -> None:
    with get_conn() as conn:
        conn.execute("DELETE FROM revoked_tokens")
        conn.execute("DELETE FROM security_state")
        conn.execute("DELETE FROM login_failures")
