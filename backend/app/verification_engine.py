from __future__ import annotations

import io
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import httpx
from PIL import ExifTags, Image

from .models import DeterministicCheck, ExifMetadata

_WEATHER_CACHE: Dict[Tuple[float, float], Tuple[float, Dict[str, Any]]] = {}
_WEATHER_CACHE_TTL_SECONDS = 300.0


def _convert_to_degrees(value: Any) -> Optional[float]:
    try:
        d = float(value[0])
        m = float(value[1])
        s = float(value[2])
        return d + (m / 60.0) + (s / 3600.0)
    except Exception:
        return None


def extract_exif_metadata(image_bytes: bytes) -> ExifMetadata:
    """Deterministically inspect image bytes via Pillow for EXIF timestamp, GPS, and camera info."""
    notes: List[str] = []
    try:
        img = Image.open(io.BytesIO(image_bytes))
        width, height = img.size
        exif_raw = img.getexif()
    except Exception as exc:
        return ExifMetadata(
            has_exif=False,
            notes=[f"Image metadata could not be parsed: {exc}"],
        )

    if not exif_raw:
        return ExifMetadata(
            has_exif=False,
            image_width=width,
            image_height=height,
            notes=[
                "No EXIF metadata block present (common for WhatsApp/messaging forwards).",
                "Cannot deterministically verify photo capture time or GPS coordinates.",
            ],
        )

    tag_map = {ExifTags.TAGS.get(k, str(k)): v for k, v in exif_raw.items()}
    timestamp_str: Optional[str] = None
    age_minutes: Optional[int] = None

    raw_dt = tag_map.get("DateTimeOriginal") or tag_map.get("DateTime")
    if isinstance(raw_dt, str) and raw_dt.strip():
        timestamp_str = raw_dt.strip()
        try:
            parsed = datetime.strptime(timestamp_str, "%Y:%m:%d %H:%M:%S").replace(
                tzinfo=timezone.utc
            )
            now = datetime.now(timezone.utc)
            age_minutes = max(0, int((now - parsed).total_seconds() // 60))
            notes.append(f"EXIF capture timestamp found: {timestamp_str} (~{age_minutes}m ago).")
        except ValueError:
            notes.append(f"EXIF timestamp string present ({timestamp_str}) but non-standard format.")
    else:
        notes.append("No EXIF capture timestamp found in image header.")

    camera_model = tag_map.get("Model")
    if camera_model:
        camera_model = str(camera_model).strip()

    has_gps = False
    lat: Optional[float] = None
    lon: Optional[float] = None
    gps_ifd = None
    try:
        gps_ifd = exif_raw.get_ifd(0x8825)
    except Exception:
        gps_ifd = None

    if gps_ifd:
        gps_tags = {ExifTags.GPSTAGS.get(k, str(k)): v for k, v in gps_ifd.items()}
        if "GPSLatitude" in gps_tags and "GPSLongitude" in gps_tags:
            lat = _convert_to_degrees(gps_tags["GPSLatitude"])
            lon = _convert_to_degrees(gps_tags["GPSLongitude"])
            if lat is not None and lon is not None:
                if gps_tags.get("GPSLatitudeRef") == "S":
                    lat = -lat
                if gps_tags.get("GPSLongitudeRef") == "W":
                    lon = -lon
                has_gps = True
                notes.append(f"EXIF GPS coordinates present: ({lat:.5f}, {lon:.5f}).")

    if not has_gps:
        notes.append("EXIF GPS coordinates are ABSENT; photo location cannot be proven by metadata alone.")

    return ExifMetadata(
        has_exif=True,
        timestamp=timestamp_str,
        timestamp_age_minutes=age_minutes,
        has_gps=has_gps,
        latitude=lat,
        longitude=lon,
        camera_model=camera_model,
        image_width=width,
        image_height=height,
        notes=notes,
    )


async def fetch_weather_cross_check(
    latitude: float, longitude: float, location_label: str
) -> DeterministicCheck:
    """Cross-check precipitation at the approximate region using Open-Meteo (free, no key, 5m cached)."""
    now_iso = datetime.now(timezone.utc).isoformat()
    cache_key = (round(latitude, 2), round(longitude, 2))
    cached = _WEATHER_CACHE.get(cache_key)
    data: Optional[Dict[str, Any]] = None

    if cached and (time.monotonic() - cached[0]) < _WEATHER_CACHE_TTL_SECONDS:
        data = cached[1]
    else:
        url = (
            "https://api.open-meteo.com/v1/forecast"
            f"?latitude={latitude}&longitude={longitude}"
            "&current=precipitation,rain,weather_code&hourly=precipitation&past_hours=6&forecast_hours=1"
        )
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                resp = await client.get(url)
                resp.raise_for_status()
                data = resp.json()
            _WEATHER_CACHE[cache_key] = (time.monotonic(), data)
        except Exception as exc:
            return DeterministicCheck(
                id=f"chk-{uuid.uuid4().hex[:8]}",
                check_type="weather_cross_check",
                status="UNAVAILABLE",
                summary=f"Open-Meteo telemetry unavailable offline ({type(exc).__name__}).",
                limitation="External weather API could not be reached; rainfall corroboration abstained.",
                details={"source": "Open-Meteo API", "error": str(exc)},
                checked_at=now_iso,
            )

    current = data.get("current", {})
    current_precip = float(current.get("precipitation", 0.0) or 0.0)
    hourly_precip = data.get("hourly", {}).get("precipitation", []) or []
    recent_6h_total = round(sum(float(x or 0.0) for x in hourly_precip), 2)

    status = "PASS" if (current_precip > 0.2 or recent_6h_total >= 2.0) else "WARN"
    summary = (
        f"Open-Meteo regional telemetry near {location_label}: "
        f"{current_precip:.1f} mm/h current precipitation, {recent_6h_total:.1f} mm over last 6h."
    )
    return DeterministicCheck(
        id=f"chk-{uuid.uuid4().hex[:8]}",
        check_type="weather_cross_check",
        status=status,
        summary=summary,
        limitation=(
            "Regional weather telemetry provides macro rainfall context only; "
            "it cannot prove street-level flooding depth, road passability, or home inundation."
        ),
        details={
            "source": "Open-Meteo API",
            "latitude": latitude,
            "longitude": longitude,
            "current_precipitation_mm": current_precip,
            "recent_6h_precipitation_mm": recent_6h_total,
        },
        checked_at=now_iso,
    )


def build_exif_deterministic_check(
    exif: ExifMetadata, visible_street_sign: bool
) -> Tuple[DeterministicCheck, DeterministicCheck]:
    """Create deterministic EXIF timestamp + GPS/location verification checks."""
    now_iso = datetime.now(timezone.utc).isoformat()

    if exif.timestamp:
        age_str = (
            f"~{exif.timestamp_age_minutes} min ago"
            if exif.timestamp_age_minutes is not None
            else exif.timestamp
        )
        time_status = "PASS" if (exif.timestamp_age_minutes is not None and exif.timestamp_age_minutes <= 180) else "WARN"
        time_summary = f"EXIF capture timestamp present ({exif.timestamp}, {age_str})."
    else:
        time_status = "MISSING"
        time_summary = "EXIF capture timestamp missing (possibly stripped by messaging app)."

    time_check = DeterministicCheck(
        id=f"chk-{uuid.uuid4().hex[:8]}",
        check_type="exif_timestamp",
        status=time_status,
        summary=time_summary,
        limitation=(
            "EXIF timestamps can be altered by device clock settings and only date the image capture, "
            "not ongoing road conditions."
        ),
        details={
            "has_exif": exif.has_exif,
            "timestamp": exif.timestamp,
            "timestamp_age_minutes": exif.timestamp_age_minutes,
            "camera_model": exif.camera_model,
        },
        checked_at=now_iso,
    )

    if exif.has_gps:
        gps_status = "PASS"
        gps_summary = f"EXIF GPS coordinates verified ({exif.latitude:.5f}, {exif.longitude:.5f})."
    elif visible_street_sign:
        gps_status = "WARN"
        gps_summary = "No EXIF GPS, but a visual street sign/landmark was noted for manual operator check."
    else:
        gps_status = "MISSING"
        gps_summary = "Photo lacks EXIF GPS coordinates and shows no readable street sign or landmark."

    gps_check = DeterministicCheck(
        id=f"chk-{uuid.uuid4().hex[:8]}",
        check_type="exif_location",
        status=gps_status,
        summary=gps_summary,
        limitation=(
            "A photograph without GPS EXIF or a recognizable landmark proves the depicted scene only—"
            "it cannot confirm the claimed street name."
        ),
        details={
            "has_gps": exif.has_gps,
            "latitude": exif.latitude,
            "longitude": exif.longitude,
            "visible_street_sign": visible_street_sign,
        },
        checked_at=now_iso,
    )
    return time_check, gps_check
