"""Report files on Neon Object Storage, with a local folder if storage is not configured."""
import logging
import os

logger = logging.getLogger("sahayak.storage")

BUCKET = os.getenv("NEON_REPORTS_BUCKET", "uploads")
LOCAL_DIR = "static/reports"


def store_report(name: str, content: bytes, content_type: str) -> str:
    """Save a report. Returns the storage key, or the local relative path."""
    os.makedirs(LOCAL_DIR, exist_ok=True)
    local_path = os.path.join(LOCAL_DIR, name)
    with open(local_path, "wb") as handle:
        handle.write(content)

    endpoint = os.getenv("AWS_ENDPOINT_URL_S3", "").strip()
    access = os.getenv("AWS_ACCESS_KEY_ID", "").strip()
    secret = os.getenv("AWS_SECRET_ACCESS_KEY", "").strip()
    if not (endpoint and access and secret):
        return local_path.replace("\\", "/")

    key = f"reports/{name}"
    try:
        import boto3
        from botocore.config import Config

        client = boto3.client(
            "s3",
            endpoint_url=endpoint,
            aws_access_key_id=access,
            aws_secret_access_key=secret,
            region_name=os.getenv("AWS_REGION", "us-east-2"),
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
        )
        client.put_object(Bucket=BUCKET, Key=key, Body=content, ContentType=content_type or "application/octet-stream")
        logger.info("Stored report in object storage: %s", key)
        return key
    except Exception as exc:
        logger.warning("Object storage upload failed (%s) — local copy kept", exc)
        return local_path.replace("\\", "/")
