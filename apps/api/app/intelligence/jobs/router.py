"""Internal cron jobs (B19), admin automation monitor (B18), and Web Push (B23)."""

from __future__ import annotations

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.authz.deps import Actor, get_actor, require_role
from app.contracts.schemas import MessageJob as MessageJobSchema
from app.contracts.schemas import Ok, PushSubscribeRequest
from app.core.config import settings
from app.core.errors import Conflict, Forbidden, NotFound
from app.core.security import verify_hmac
from app.core.time import utcnow
from app.db.b_models import JobRun, MessageJob, PushSubscription
from app.db.session import get_db, system_session
from app.intelligence.automation import dispatcher, workflows

router = APIRouter(tags=["automation"])


class JobRunResult(BaseModel):
    processed: int


class VapidKeyResponse(BaseModel):
    key: str


def _verify_job_hmac(job: str, signature: str, timestamp_str: str) -> None:
    if not settings.JOBS_SECRET:
        raise Forbidden("JOBS_SECRET is not configured.")
    if not signature or not timestamp_str:
        raise Forbidden("Missing job signature headers.")
    try:
        ts_val = int(timestamp_str)
    except ValueError as exc:
        raise Forbidden("Invalid job timestamp header.") from exc

    now_ts = int(utcnow().timestamp())
    if abs(now_ts - ts_val) > 300:
        raise Forbidden("Job signature timestamp expired.")

    if not verify_hmac(settings.JOBS_SECRET, f"{job}|{timestamp_str}", signature):
        raise Forbidden("Invalid job signature.")


def _execute_job(db: Session, job: str) -> int:
    if job == "process_events":
        return workflows.process_pending_events(db)
    if job == "dispatch_messages":
        return dispatcher.dispatch_due_messages(db)
    if job == "daily_plan":
        return dispatcher.run_daily_plan(db)
    if job == "morning_digest":
        return dispatcher.run_morning_digest(db)
    if job == "escalations":
        return dispatcher.run_escalations(db)
    if job == "outbreak_detection":
        return 0
    if job == "purge":
        return dispatcher.run_purge(db)
    raise NotFound(f"Unknown internal job '{job}'.")


@router.post("/internal/jobs/{job}", response_model=JobRunResult)
def run_internal_job(
    job: str,
    x_job_signature: str = Header(default="", alias="X-Job-Signature"),
    x_job_timestamp: str = Header(default="", alias="X-Job-Timestamp"),
) -> JobRunResult:
    """B19: Execute a cron-triggered internal automation job with HMAC + window idempotency."""
    _verify_job_hmac(job, x_job_signature, x_job_timestamp)

    ts_int = int(x_job_timestamp)
    window_sec = ts_int - (ts_int % 60)
    window_start = datetime.fromtimestamp(window_sec, tz=UTC)

    with system_session() as sdb:
        existing = sdb.scalar(
            select(JobRun).where(JobRun.job_name == job, JobRun.window_start == window_start)
        )
        if existing is not None and existing.status == "DONE":
            return JobRunResult(processed=0)

        run_row = existing
        if run_row is None:
            run_row = JobRun(job_name=job, window_start=window_start, status="RUNNING")
            try:
                with sdb.begin_nested():
                    sdb.add(run_row)
                    sdb.flush()
            except IntegrityError:
                return JobRunResult(processed=0)

        processed = _execute_job(sdb, job)
        run_row.processed = processed
        run_row.status = "DONE"
        run_row.finished_at = utcnow()
        sdb.flush()

    return JobRunResult(processed=processed)


@router.get("/admin/automation/jobs", response_model=list[MessageJobSchema])
def list_automation_jobs(
    status: str | None = Query(default=None),
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> list[MessageJobSchema]:
    """B18a: List planned, delivered, or failed automation message jobs."""
    stmt = select(MessageJob).order_by(MessageJob.created_at.desc()).limit(100)
    if status:
        stmt = stmt.where(MessageJob.status == status.strip().upper())
    rows = db.scalars(stmt).all()
    return [MessageJobSchema.model_validate(r) for r in rows]


@router.post("/admin/automation/jobs/{job_id}/retry", response_model=MessageJobSchema)
def retry_automation_job(
    job_id: UUID,
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> MessageJobSchema:
    """B18b: Re-queue a FAILED automation message job."""
    job = db.get(MessageJob, job_id)
    if job is None:
        raise NotFound("Automation job not found.")
    if job.status in ("ACKED", "CANCELLED"):
        raise Conflict(f"Cannot retry job in status {job.status}.")
    job.status = "PLANNED"
    job.not_before = utcnow()
    job.lease_until = None
    job.last_error = None
    db.flush()
    return MessageJobSchema.model_validate(job)


@router.post("/admin/automation/jobs/{job_id}/cancel", response_model=MessageJobSchema)
def cancel_automation_job(
    job_id: UUID,
    _actor: Actor = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> MessageJobSchema:
    """B18c: Cancel a pending automation message job."""
    job = db.get(MessageJob, job_id)
    if job is None:
        raise NotFound("Automation job not found.")
    if job.status in ("ACKED", "DELIVERED"):
        raise Conflict(f"Cannot cancel job in status {job.status}.")
    job.status = "CANCELLED"
    job.lease_until = None
    db.flush()
    return MessageJobSchema.model_validate(job)


@router.get("/push/vapid-public-key", response_model=VapidKeyResponse)
def get_vapid_public_key(
    _actor: Actor = Depends(get_actor),
) -> VapidKeyResponse:
    """B23a: Return configured VAPID public key for browser push subscription."""
    return VapidKeyResponse(key=settings.VAPID_PUBLIC_KEY)


@router.post("/push/subscribe", response_model=Ok)
def subscribe_push(
    body: PushSubscribeRequest,
    actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> Ok:
    """B23b: Register or reactivate a Web Push subscription for the current user."""
    if actor.user_id is None:
        raise Forbidden("Authenticated user required.")
    existing = db.scalar(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint))
    if existing is not None:
        existing.user_id = actor.user_id
        existing.p256dh = body.p256dh
        existing.auth = body.auth
        existing.revoked_at = None
    else:
        db.add(
            PushSubscription(
                user_id=actor.user_id,
                endpoint=body.endpoint,
                p256dh=body.p256dh,
                auth=body.auth,
            )
        )
    db.flush()
    return Ok(ok=True)
