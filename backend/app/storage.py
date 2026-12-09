from __future__ import annotations

import logging
from pathlib import Path
from typing import Tuple

from .config import get_settings

logger = logging.getLogger("crisisproof.storage")


class EvidenceStorage:
    """
    Evidence media storage adapter.
    Uses Google Cloud Storage when GCS_BUCKET_NAME is configured in Cloud Run,
    and falls back cleanly to local disk storage for development and testing.
    """

    def __init__(self, local_dir: Path) -> None:
        self.local_dir = local_dir
        self.local_dir.mkdir(parents=True, exist_ok=True)
        self.gcs_bucket_name = get_settings().gcs_bucket_name

    def save_evidence(self, filename: str, data: bytes, content_type: str) -> Tuple[str, str]:
        """
        Save evidence bytes securely and return (storage_backend, public_or_signed_url).
        Enforces path-traversal protection on local paths.
        """
        safe_name = Path(filename).name
        dest = (self.local_dir / safe_name).resolve()
        if dest.parent != self.local_dir.resolve():
            raise ValueError("Invalid upload path")
        dest.write_bytes(data)

        if self.gcs_bucket_name:
            try:
                from google.cloud import storage  # type: ignore[import-untyped]

                client = storage.Client()
                bucket = client.bucket(self.gcs_bucket_name)
                blob = bucket.blob(f"evidence/{safe_name}")
                blob.upload_from_string(data, content_type=content_type)
                logger.info(
                    "Uploaded evidence to GCS",
                    extra={"event": "gcs_upload", "path": f"gs://{self.gcs_bucket_name}/evidence/{safe_name}"},
                )
                return "gcs", f"/uploads/{safe_name}"
            except Exception as exc:
                logger.warning(
                    f"GCS upload unavailable ({type(exc).__name__}); retained local copy.",
                    extra={"event": "gcs_fallback"},
                )

        return "local", f"/uploads/{safe_name}"
