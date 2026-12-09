from __future__ import annotations

import asyncio
import io
import json
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from PIL import Image

from backend.app import evidence_graph as eg
from backend.app import gemini_extractor as ge
from backend.app import verification_engine as ve
from backend.app.models import (
    ClaimCategory,
    EvidenceState,
    ExifMetadata,
    ReportModality,
    ReportRecord,
)


def _jpeg_with_exif(dt_str: str | None = None) -> bytes:
    img = Image.new("RGB", (64, 48), (20, 40, 80))
    buf = io.BytesIO()
    if dt_str is not None:
        exif = img.getexif()
        exif[0x9003] = dt_str
        exif[0x0110] = "Pixel 9 Pro"
        img.save(buf, format="JPEG", exif=exif)
    else:
        img.save(buf, format="JPEG")
    return buf.getvalue()


def _make_report(
    rid: str,
    modality: ReportModality = ReportModality.TEXT,
    raw_text: str = "Water on road",
    lat: float | None = None,
    lon: float | None = None,
    has_exif_gps: bool = False,
) -> ReportRecord:
    return ReportRecord(
        id=rid,
        incident_id="INC-UNIT-01",
        modality=modality,
        raw_text=raw_text,
        latitude=lat,
        longitude=lon,
        exif=ExifMetadata(has_exif=True, has_gps=has_exif_gps) if has_exif_gps else None,
        submitted_at=datetime.now(timezone.utc).isoformat(),
    )


# --- A. Gemini Extraction & Resilience Tests ---


def test_gemini_valid_structured_extraction(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    valid_payload = json.dumps(
        {
            "transcript": None,
            "visual_observations": None,
            "detected_location_text": "Velachery Main Road",
            "visible_street_sign": False,
            "claims": [
                {
                    "canonical_key": "road_water_accumulation",
                    "claim_text": "Velachery Main Road has standing floodwater.",
                    "category": "hazard",
                    "stance": "SUPPORTS",
                    "evidence_scope": "Direct citizen text observation.",
                }
            ],
        }
    )
    with patch.object(ge, "_invoke_gemini_sync", return_value=valid_payload):
        result, engine = asyncio.run(
            ge.extract_claims_multimodal(
                modality=ReportModality.TEXT,
                raw_text="Velachery Main Road is flooded.",
                location_hint="Velachery Main Road",
                existing_claims=[],
            )
        )
    assert engine == "gemini-2.5-flash"
    assert len(result.claims) == 1
    assert result.claims[0].canonical_key == "road_water_accumulation"


def test_gemini_malformed_json_falls_back_safely(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    with patch.object(ge, "_invoke_gemini_sync", return_value="{not valid json"):
        result, engine = asyncio.run(
            ge.extract_claims_multimodal(
                modality=ReportModality.TEXT,
                raw_text="Water is chest-deep near Railway Road.",
                location_hint="Railway Road",
                existing_claims=[],
            )
        )
    assert "deterministic-fallback" in engine
    assert len(result.claims) >= 1


def test_gemini_missing_api_key_uses_fallback(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result, engine = asyncio.run(
        ge.extract_claims_multimodal(
            modality=ReportModality.VOICE,
            raw_text="Water is chest-deep near Railway Road, 10 houses are submerged!",
            location_hint="Railway Road",
            existing_claims=[],
        )
    )
    assert "deterministic-fallback" in engine
    keys = {c.canonical_key for c in result.claims}
    assert "road_water_accumulation" in keys
    assert "nearby_homes_flooded" in keys


def test_gemini_timeout_retries_and_falls_back(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    calls = {"count": 0}

    def _hang(*_args, **_kwargs):
        calls["count"] += 1
        raise TimeoutError("Simulated Gemini timeout")

    with patch.object(ge, "_invoke_gemini_sync", side_effect=_hang):
        result, engine = asyncio.run(
            ge.extract_claims_multimodal(
                modality=ReportModality.TEXT,
                raw_text="Flooding near Adyar Bridge.",
                location_hint="Adyar Bridge",
                existing_claims=[],
            )
        )
    assert calls["count"] >= 2
    assert "TimeoutError" in engine
    assert len(result.claims) >= 1


def test_gemini_rate_limit_429_retries_and_falls_back(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    calls = {"count": 0}

    def _rate_limited(*_args, **_kwargs):
        calls["count"] += 1
        raise RuntimeError("429 Resource Exhausted: rate limit exceeded")

    with patch.object(ge, "_invoke_gemini_sync", side_effect=_rate_limited):
        result, engine = asyncio.run(
            ge.extract_claims_multimodal(
                modality=ReportModality.TEXT,
                raw_text="Road is blocked near Anna Salai.",
                location_hint="Anna Salai",
                existing_claims=[],
            )
        )
    assert calls["count"] >= 2
    assert "deterministic-fallback" in engine
    assert len(result.claims) >= 1


def test_gemini_unavailable_503_falls_back(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    with patch.object(ge, "_invoke_gemini_sync", side_effect=RuntimeError("503 Service Unavailable")):
        result, engine = asyncio.run(
            ge.extract_claims_multimodal(
                modality=ReportModality.PHOTO,
                raw_text="Knee-deep water on road",
                location_hint=None,
                existing_claims=[],
            )
        )
    assert "deterministic-fallback" in engine
    assert any(c.canonical_key == "road_water_accumulation" for c in result.claims)


def test_gemini_empty_claims_triggers_fallback(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-fake-key")
    empty_json = json.dumps({"claims": []})
    with patch.object(ge, "_invoke_gemini_sync", return_value=empty_json):
        result, engine = asyncio.run(
            ge.extract_claims_multimodal(
                modality=ReportModality.TEXT,
                raw_text="Traffic is moving slowly, road is passable.",
                location_hint="Railway Road",
                existing_claims=[],
            )
        )
    assert "deterministic-fallback" in engine
    assert any(c.stance == "CONTRADICTS" for c in result.claims)


def test_fallback_extracts_tamil_and_tanglish_flood_reports(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    result, _ = asyncio.run(
        ge.extract_claims_multimodal(
            modality=ReportModality.VOICE,
            raw_text="Railway Road-la thanni romba adhigam, 6 veedu submerged, poga mudiyala!",
            location_hint="Railway Road",
            existing_claims=[],
        )
    )
    keys = {c.canonical_key for c in result.claims}
    assert "road_water_accumulation" in keys
    assert "road_passability_blocked" in keys
    assert "nearby_homes_flooded" in keys


# --- B. Deterministic Verification (EXIF + Open-Meteo) Tests ---


def test_exif_recent_timestamp_passes_and_missing_gps_flags_missing():
    recent_dt = (datetime.now(timezone.utc) - timedelta(minutes=12)).strftime("%Y:%m:%d %H:%M:%S")
    meta = ve.extract_exif_metadata(_jpeg_with_exif(recent_dt))
    assert meta.has_exif is True
    assert meta.has_gps is False
    assert meta.camera_model == "Pixel 9 Pro"
    time_chk, gps_chk = ve.build_exif_deterministic_check(meta, visible_street_sign=False)
    assert time_chk.status == "PASS"
    assert gps_chk.status == "MISSING"


def test_exif_stale_photo_warns():
    stale_dt = (datetime.now(timezone.utc) - timedelta(days=3)).strftime("%Y:%m:%d %H:%M:%S")
    meta = ve.extract_exif_metadata(_jpeg_with_exif(stale_dt))
    time_chk, _ = ve.build_exif_deterministic_check(meta, visible_street_sign=False)
    assert time_chk.status == "WARN"


def test_exif_missing_metadata_flags_missing():
    meta = ve.extract_exif_metadata(_jpeg_with_exif(None))
    assert meta.has_exif is False
    time_chk, gps_chk = ve.build_exif_deterministic_check(meta, visible_street_sign=False)
    assert time_chk.status == "MISSING"
    assert gps_chk.status == "MISSING"


def test_exif_corrupted_bytes_handled_gracefully():
    meta = ve.extract_exif_metadata(b"not-a-valid-image-stream")
    assert meta.has_exif is False
    assert any("could not be parsed" in n for n in meta.notes)


def test_exif_gps_present_passes():
    meta = ExifMetadata(has_exif=True, has_gps=True, latitude=13.0067, longitude=80.2565)
    _, gps_chk = ve.build_exif_deterministic_check(meta, visible_street_sign=False)
    assert gps_chk.status == "PASS"


def test_exif_visible_street_sign_without_gps_warns():
    meta = ExifMetadata(has_exif=True, has_gps=False)
    _, gps_chk = ve.build_exif_deterministic_check(meta, visible_street_sign=True)
    assert gps_chk.status == "WARN"


def test_weather_cross_check_supports_heavy_rainfall():
    ve._WEATHER_CACHE.clear()
    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {
        "current": {"precipitation": 14.5},
        "hourly": {"precipitation": [4.0, 6.2, 12.1]},
    }
    mock_client = AsyncMock()
    mock_client.__aenter__.return_value.get = AsyncMock(return_value=mock_resp)
    with patch("httpx.AsyncClient", return_value=mock_client):
        chk = asyncio.run(ve.fetch_weather_cross_check(13.01, 80.25, "Railway Road"))
    assert chk.status == "PASS"
    assert "14.5 mm/h" in chk.summary


def test_weather_cross_check_dry_weather_warns():
    ve._WEATHER_CACHE.clear()
    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {
        "current": {"precipitation": 0.0},
        "hourly": {"precipitation": [0.0, 0.0, 0.0]},
    }
    mock_client = AsyncMock()
    mock_client.__aenter__.return_value.get = AsyncMock(return_value=mock_resp)
    with patch("httpx.AsyncClient", return_value=mock_client):
        chk = asyncio.run(ve.fetch_weather_cross_check(13.05, 80.29, "Dry Zone"))
    assert chk.status == "WARN"


def test_weather_cross_check_unavailable_abstains():
    ve._WEATHER_CACHE.clear()
    mock_client = AsyncMock()
    mock_client.__aenter__.return_value.get = AsyncMock(side_effect=ConnectionError("offline"))
    with patch("httpx.AsyncClient", return_value=mock_client):
        chk = asyncio.run(ve.fetch_weather_cross_check(13.09, 80.31, "Offline Sector"))
    assert chk.status == "UNAVAILABLE"
    assert "abstained" in chk.limitation.lower()


def test_weather_cross_check_uses_ttl_cache():
    ve._WEATHER_CACHE.clear()
    mock_resp = MagicMock()
    mock_resp.raise_for_status = MagicMock()
    mock_resp.json.return_value = {"current": {"precipitation": 5.0}, "hourly": {"precipitation": [5.0]}}
    mock_get = AsyncMock(return_value=mock_resp)
    mock_client = AsyncMock()
    mock_client.__aenter__.return_value.get = mock_get

    with patch("httpx.AsyncClient", return_value=mock_client):
        asyncio.run(ve.fetch_weather_cross_check(13.12, 80.22, "Cached Sector"))
        asyncio.run(ve.fetch_weather_cross_check(13.12, 80.22, "Cached Sector"))
    assert mock_get.await_count == 1


# --- C. Evidence Graph & State Evaluation Unit Tests ---


def test_duplicate_detection_flags_near_identical_forwards():
    r1 = _make_report("RPT-01", raw_text="Water is rising fast near Adyar Bridge and 5 houses are flooded now")
    r2 = _make_report("RPT-02", raw_text="Water is rising fast near Adyar Bridge and 5 houses are flooded")
    r3 = _make_report("RPT-03", raw_text="Traffic moving slowly along Velachery flyover with light rain")
    dups = eg._detect_duplicate_reports([r1, r2, r3])
    assert dups == {"RPT-02": "RPT-01"}


def test_evaluate_claim_state_contradiction_takes_precedence():
    r1 = _make_report("RPT-01")
    r2 = _make_report("RPT-02")
    state, _, abstention, _, _ = eg._evaluate_claim_state(
        canonical_key="road_passability_blocked",
        category=ClaimCategory.ACCESSIBILITY,
        supporting_ids=["RPT-01"],
        contradicting_ids=["RPT-02"],
        mentioning_ids=[],
        reports_by_id={"RPT-01": r1, "RPT-02": r2},
        checks_for_claim=[],
        has_visible_street_sign=False,
    )
    assert state == EvidenceState.CONFLICTING
    assert abstention is not None


def test_evaluate_claim_state_location_requires_gps():
    r_no_gps = _make_report("RPT-01")
    state_no_gps, *_ = eg._evaluate_claim_state(
        canonical_key="location_railway_road",
        category=ClaimCategory.LOCATION,
        supporting_ids=[],
        contradicting_ids=[],
        mentioning_ids=["RPT-01"],
        reports_by_id={"RPT-01": r_no_gps},
        checks_for_claim=[],
        has_visible_street_sign=False,
    )
    assert state_no_gps == EvidenceState.LOCATION_UNCONFIRMED

    r_with_gps = _make_report("RPT-02", lat=13.0067, lon=80.2565)
    state_gps, *_ = eg._evaluate_claim_state(
        canonical_key="location_railway_road",
        category=ClaimCategory.LOCATION,
        supporting_ids=[],
        contradicting_ids=[],
        mentioning_ids=["RPT-02"],
        reports_by_id={"RPT-02": r_with_gps},
        checks_for_claim=[],
        has_visible_street_sign=False,
    )
    assert state_gps == EvidenceState.SUPPORTED


def test_evaluate_claim_state_insufficient_evidence_when_empty():
    state, _, abstention, _, _ = eg._evaluate_claim_state(
        canonical_key="empty_claim",
        category=ClaimCategory.OTHER,
        supporting_ids=[],
        contradicting_ids=[],
        mentioning_ids=[],
        reports_by_id={},
        checks_for_claim=[],
        has_visible_street_sign=False,
    )
    assert state == EvidenceState.INSUFFICIENT_EVIDENCE
    assert abstention is not None


def test_evaluate_claim_state_two_independent_reports_supported():
    r1 = _make_report("RPT-01")
    r2 = _make_report("RPT-02")
    state, *_ = eg._evaluate_claim_state(
        canonical_key="road_water_accumulation",
        category=ClaimCategory.HAZARD,
        supporting_ids=["RPT-01", "RPT-02"],
        contradicting_ids=[],
        mentioning_ids=[],
        reports_by_id={"RPT-01": r1, "RPT-02": r2},
        checks_for_claim=[],
        has_visible_street_sign=False,
    )
    assert state == EvidenceState.SUPPORTED
