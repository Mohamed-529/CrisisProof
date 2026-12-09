from __future__ import annotations

import io
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Tuple

from PIL import Image, ImageDraw

from . import database as db
from .gemini_extractor import extract_claims_multimodal
from .models import ReportModality
from .verification_engine import (
    build_exif_deterministic_check,
    extract_exif_metadata,
    fetch_weather_cross_check,
)


def generate_demo_flood_photo_bytes() -> bytes:
    """
    Generate a clean synthetic demonstration photo depicting knee-deep water on an asphalt road
    with an EXIF DateTimeOriginal timestamp from 10 minutes ago and intentionally NO GPS EXIF
    and NO street sign (matching the Signature 3-Report Demo).
    """
    width, height = 800, 480
    img = Image.new("RGB", (width, height), (34, 46, 62))
    draw = ImageDraw.Draw(img)

    # Overcast monsoon sky gradient
    for y in range(0, 190):
        c = 42 + int((y / 190) * 35)
        draw.line([(0, y), (width, y)], fill=(c, c + 8, c + 16))

    # Distant muted urban silhouettes (no readable street signs)
    buildings = [
        (0, 110, 115, 205),
        (120, 85, 230, 205),
        (240, 125, 360, 205),
        (375, 95, 510, 205),
        (525, 115, 650, 205),
        (660, 88, 800, 205),
    ]
    for b in buildings:
        draw.rectangle(b, fill=(28, 35, 45))

    # Flooded asphalt road surface (knee-deep muddy rainwater)
    for y in range(205, height):
        ratio = (y - 205) / (height - 205)
        r = int(58 + ratio * 24)
        g = int(68 + ratio * 22)
        b_col = int(72 + ratio * 18)
        draw.line([(0, y), (width, y)], fill=(r, g, b_col))

    # Water ripples & reflections
    for i in range(18):
        y = 225 + i * 14
        draw.line([(40 + (i * 19) % 140, y), (260 + (i * 27) % 240, y)], fill=(122, 138, 148), width=2)
        draw.line([(420 + (i * 13) % 120, y + 4), (720 - (i * 11) % 90, y + 4)], fill=(108, 124, 134), width=1)

    # Partially submerged road divider curb (indicates ~knee-deep water)
    draw.polygon([(370, 220), (430, 220), (465, 470), (335, 470)], fill=(48, 56, 64))
    draw.rectangle([(392, 235), (408, 285)], fill=(195, 198, 192))
    draw.rectangle([(388, 320), (412, 390)], fill=(182, 186, 180))

    # Rain streaks
    for x in range(15, width, 28):
        for y in range(20, 440, 65):
            draw.line([(x, y), (x - 6, y + 18)], fill=(140, 158, 172), width=1)

    # Subtle bottom-left camera frame label (still no street sign!)
    draw.rectangle([(16, height - 42), (370, height - 14)], fill=(15, 20, 28))
    draw.text(
        (26, height - 34),
        "ASPHALT ROAD · KNEE-DEEP WATER · NO STREET SIGN",
        fill=(210, 220, 230),
    )

    # Embed EXIF DateTimeOriginal (10 minutes ago) and Camera Model, but NO GPS IFD
    ten_mins_ago = (datetime.now(timezone.utc) - timedelta(minutes=10)).strftime("%Y:%m:%d %H:%M:%S")
    exif = img.getexif()
    exif[0x0110] = "Android Field Camera (Demo)"  # Model
    exif[0x0132] = ten_mins_ago  # DateTime
    exif[0x9003] = ten_mins_ago  # DateTimeOriginal

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=88, exif=exif)
    return buf.getvalue()


async def seed_signature_demo_incident() -> str:
    """
    Create (or reset) the Signature 3-Report Demo Incident:
    - Report 1 (Voice Note): Panicked caller claiming chest-deep water, 10 houses submerged, road blocked.
    - Report 2 (Photo): Knee-deep water on asphalt, EXIF 10m ago, NO GPS EXIF, no street sign.
    - Report 3 (Text Message): Volunteer drove past Railway Road north end, traffic moving slowly, passable.
    """
    incident_id = "INC-DEMO-01"
    db.delete_incident(incident_id)

    now = datetime.now(timezone.utc)
    db.create_incident(
        incident_id=incident_id,
        title="Railway Road Monsoon Flooding (3-Report Signature Demo)",
        region="Chennai, Tamil Nadu",
        created_at=(now - timedelta(minutes=14)).isoformat(),
    )

    existing_claims_so_far: list[dict] = []

    # --- REPORT 1: Panicked Voice Note ---
    r1_id = "RPT-01"
    r1_text = (
        "Water is chest-deep near Railway Road, 10 houses are submerged, "
        "road is completely blocked!"
    )
    r1_res, r1_engine = await extract_claims_multimodal(
        modality=ReportModality.VOICE,
        raw_text=r1_text,
        location_hint="Railway Road",
        existing_claims=existing_claims_so_far,
    )
    db.insert_report(
        {
            "id": r1_id,
            "incident_id": incident_id,
            "modality": ReportModality.VOICE.value,
            "reporter_role": "Citizen Caller",
            "reporter_name": "Resident (Voice Note)",
            "language": "ta/en",
            "raw_text": r1_text,
            "transcript": r1_res.transcript or r1_text,
            "visual_observations": None,
            "location_hint": "Railway Road",
            "latitude": None,
            "longitude": None,
            "media_filename": None,
            "media_url": None,
            "exif": None,
            "extraction_engine": r1_engine,
            "submitted_at": (now - timedelta(minutes=12)).isoformat(),
        }
    )
    for clm in r1_res.claims:
        row = {
            "id": f"ec-{uuid.uuid4().hex[:8]}",
            "incident_id": incident_id,
            "report_id": r1_id,
            "canonical_key": clm.canonical_key,
            "claim_text": clm.claim_text,
            "category": clm.category.value,
            "stance": clm.stance,
            "evidence_scope": clm.evidence_scope,
            "visible_street_sign": False,
            "created_at": (now - timedelta(minutes=12)).isoformat(),
        }
        db.insert_extracted_claim(row)
        existing_claims_so_far.append(row)

    # --- REPORT 2: Photo with EXIF timestamp (10m ago), NO GPS, no street sign ---
    r2_id = "RPT-02"
    photo_bytes = generate_demo_flood_photo_bytes()
    db.ensure_dirs()
    photo_filename = f"{incident_id}_{r2_id}_road_flood.jpg"
    photo_path = db.UPLOAD_DIR / photo_filename
    photo_path.write_bytes(photo_bytes)

    exif_meta = extract_exif_metadata(photo_bytes)
    r2_caption = (
        "Uploaded road photo showing knee-deep standing water on an asphalt road. "
        "No street sign visible."
    )
    r2_res, r2_engine = await extract_claims_multimodal(
        modality=ReportModality.PHOTO,
        raw_text=r2_caption,
        location_hint="Railway Road",
        existing_claims=existing_claims_so_far,
        media_bytes=photo_bytes,
        media_mime_type="image/jpeg",
    )
    db.insert_report(
        {
            "id": r2_id,
            "incident_id": incident_id,
            "modality": ReportModality.PHOTO.value,
            "reporter_role": "Citizen",
            "reporter_name": "Bystander (Photo Upload)",
            "language": "en",
            "raw_text": r2_caption,
            "transcript": None,
            "visual_observations": r2_res.visual_observations or r2_caption,
            "location_hint": "Railway Road",
            "latitude": None,
            "longitude": None,
            "media_filename": photo_filename,
            "media_url": f"/uploads/{photo_filename}",
            "exif": exif_meta.model_dump(),
            "extraction_engine": r2_engine,
            "submitted_at": (now - timedelta(minutes=9)).isoformat(),
        }
    )
    for clm in r2_res.claims:
        row = {
            "id": f"ec-{uuid.uuid4().hex[:8]}",
            "incident_id": incident_id,
            "report_id": r2_id,
            "canonical_key": clm.canonical_key,
            "claim_text": clm.claim_text,
            "category": clm.category.value,
            "stance": clm.stance,
            "evidence_scope": clm.evidence_scope,
            "visible_street_sign": r2_res.visible_street_sign,
            "created_at": (now - timedelta(minutes=9)).isoformat(),
        }
        db.insert_extracted_claim(row)
        existing_claims_so_far.append(row)

    # Deterministic EXIF checks
    time_chk, gps_chk = build_exif_deterministic_check(exif_meta, r2_res.visible_street_sign)
    db.insert_deterministic_check(
        {
            **time_chk.model_dump(),
            "incident_id": incident_id,
            "report_id": r2_id,
            "claim_key": "road_water_accumulation",
        }
    )
    db.insert_deterministic_check(
        {
            **gps_chk.model_dump(),
            "incident_id": incident_id,
            "report_id": r2_id,
            "claim_key": "location_railway_road",
        }
    )

    # Deterministic Open-Meteo rainfall cross-check (Chennai coordinates)
    weather_chk = await fetch_weather_cross_check(13.0827, 80.2707, "Chennai (Regional)")
    db.insert_deterministic_check(
        {
            **weather_chk.model_dump(),
            "incident_id": incident_id,
            "report_id": None,
            "claim_key": "road_water_accumulation",
        }
    )

    # --- REPORT 3: Field Volunteer Text Message (Contradicts blockage) ---
    r3_id = "RPT-03"
    r3_text = (
        "Just drove past Railway Road north end, traffic is moving slowly, road is passable."
    )
    r3_res, r3_engine = await extract_claims_multimodal(
        modality=ReportModality.TEXT,
        raw_text=r3_text,
        location_hint="Railway Road",
        existing_claims=existing_claims_so_far,
    )
    db.insert_report(
        {
            "id": r3_id,
            "incident_id": incident_id,
            "modality": ReportModality.TEXT.value,
            "reporter_role": "Field Volunteer",
            "reporter_name": "Karthik M. (Volunteer)",
            "language": "en",
            "raw_text": r3_text,
            "transcript": None,
            "visual_observations": None,
            "location_hint": "Railway Road North End",
            "latitude": None,
            "longitude": None,
            "media_filename": None,
            "media_url": None,
            "exif": None,
            "extraction_engine": r3_engine,
            "submitted_at": (now - timedelta(minutes=4)).isoformat(),
        }
    )
    for clm in r3_res.claims:
        row = {
            "id": f"ec-{uuid.uuid4().hex[:8]}",
            "incident_id": incident_id,
            "report_id": r3_id,
            "canonical_key": clm.canonical_key,
            "claim_text": clm.claim_text,
            "category": clm.category.value,
            "stance": clm.stance,
            "evidence_scope": clm.evidence_scope,
            "visible_street_sign": False,
            "created_at": (now - timedelta(minutes=4)).isoformat(),
        }
        db.insert_extracted_claim(row)
        existing_claims_so_far.append(row)

    return incident_id
