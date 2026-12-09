from __future__ import annotations

import re
from typing import Optional

from fastapi import HTTPException

MAX_REPORT_TEXT_LENGTH = 10_000


def is_meaningless_gibberish(text: str) -> bool:
    """
    Reject random ASCII keyboard-mash gibberish (e.g. 'hjewnuwebfyhwb') while
    preserving valid English, Tamil, Hindi, and Tanglish emergency reports.
    """
    s = (text or "").strip()
    if not s:
        return True
    if any(ord(ch) > 127 for ch in s):
        return len(s) < 2

    letters = [c.lower() for c in s if c.isalpha()]
    if len(letters) < 3 or len(set(letters)) <= 1:
        return True

    tokens = [t for t in re.split(r"\s+", s) if t]
    if len(tokens) == 1:
        word = re.sub(r"[^a-zA-Z]", "", tokens[0]).lower()
        if len(word) >= 6:
            vowels = sum(1 for c in word if c in "aeiou")
            if vowels / len(word) < 0.22 or re.search(r"[bcdfghjklmnpqrstvwxyz]{5,}", word):
                return True

    alpha_words = [re.sub(r"[^a-zA-Z]", "", t).lower() for t in tokens]
    alpha_words = [w for w in alpha_words if len(w) >= 6]
    if alpha_words and len(tokens) <= 2:
        mash_count = sum(
            1
            for w in alpha_words
            if (sum(1 for c in w if c in "aeiou") / len(w) < 0.16)
            or bool(re.search(r"[bcdfghjklmnpqrstvwxyz]{6,}", w))
        )
        if mash_count == len(alpha_words):
            return True

    return False


def validate_report_submission(
    cleaned_text: str,
    has_upload: bool,
    latitude: Optional[float],
    longitude: Optional[float],
) -> None:
    """Validate citizen report text, gibberish quality, and WGS84 coordinate bounds."""
    if not cleaned_text and not has_upload:
        raise HTTPException(
            status_code=422,
            detail="Report must include non-empty text or an attached photo/audio file.",
        )
    if len(cleaned_text) > MAX_REPORT_TEXT_LENGTH:
        raise HTTPException(
            status_code=422,
            detail=f"Report text exceeds maximum length of {MAX_REPORT_TEXT_LENGTH:,} characters.",
        )
    if not has_upload and is_meaningless_gibberish(cleaned_text):
        raise HTTPException(
            status_code=422,
            detail="Please enter a meaningful description of the emergency (e.g., location and what happened) or attach a photo/voice note.",
        )
    if latitude is not None and not (-90.0 <= latitude <= 90.0):
        raise HTTPException(status_code=422, detail="Latitude must be between -90 and 90")
    if longitude is not None and not (-180.0 <= longitude <= 180.0):
        raise HTTPException(status_code=422, detail="Longitude must be between -180 and 180")
