"""Object storage adapter (S3-compatible in prod, local directory fallback in dev/test)."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any

import boto3
from botocore.config import Config as BotoConfig
from botocore.exceptions import ClientError

from app.core.config import settings

_LOCAL_STORE_DIR = Path(__file__).resolve().parents[4] / ".local_storage"


@lru_cache(maxsize=1)
def _s3_client() -> Any:
    return boto3.client(
        "s3",
        endpoint_url=settings.S3_ENDPOINT,
        aws_access_key_id=settings.S3_ACCESS_KEY,
        aws_secret_access_key=settings.S3_SECRET_KEY,
        config=BotoConfig(
            s3={"addressing_style": "path" if settings.S3_FORCE_PATH_STYLE else "auto"}
        ),
    )


def put_bytes(key: str, data: bytes, *, content_type: str = "application/octet-stream") -> None:
    """Store binary bytes under `key` in S3 or local storage fallback."""
    if settings.S3_ENDPOINT:
        _s3_client().put_object(
            Bucket=settings.S3_BUCKET,
            Key=key,
            Body=data,
            ContentType=content_type,
        )
        return

    safe_rel = Path(*[part for part in Path(key).parts if part not in ("", ".", "..")])
    dest = _LOCAL_STORE_DIR / safe_rel
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)


def get_bytes(key: str) -> bytes | None:
    """Retrieve binary bytes for `key`, or None if missing."""
    if settings.S3_ENDPOINT:
        try:
            obj = _s3_client().get_object(Bucket=settings.S3_BUCKET, Key=key)
            return bytes(obj["Body"].read())
        except (ClientError, OSError):
            return None

    safe_rel = Path(*[part for part in Path(key).parts if part not in ("", ".", "..")])
    dest = _LOCAL_STORE_DIR / safe_rel
    if not dest.exists():
        return None
    return dest.read_bytes()
