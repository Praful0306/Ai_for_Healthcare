"""ASHA task management service."""

from __future__ import annotations

from datetime import date
from typing import cast
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.authz.deps import Actor
from app.authz.policies import assert_can_read_patient
from app.contracts.schemas import (
    CreateTaskRequest,
    TaskSource,
    TaskStatus,
    TaskType,
    TaskUpdate,
)
from app.contracts.schemas import (
    Task as TaskSchema,
)
from app.core.errors import Forbidden, NotFound
from app.modules.patients.models import Patient
from app.modules.referrals.models import Referral
from app.modules.tasks.models import Task


def create_task(
    db: Session,
    *,
    assignee_user_id: UUID,
    patient_id: UUID | None,
    type: TaskType,
    title: str,
    due_date: date,
    priority: int,
    source: str,
    source_ref: str | None = None,
) -> UUID:
    """Create an ASHA task, idempotent when source_ref is provided."""
    if source_ref is not None:
        existing_id = db.scalar(select(Task.id).where(Task.source_ref == source_ref))
        if existing_id is not None:
            return existing_id

    task = Task(
        assignee_user_id=assignee_user_id,
        patient_id=patient_id,
        type=type,
        title=title[:300],
        due_date=due_date,
        priority=priority,
        status="PENDING",
        source=source,
        source_ref=source_ref,
    )
    db.add(task)
    db.flush()
    return task.id


def _to_dto(db: Session, row: Task) -> TaskSchema:
    patient_name: str | None = None
    if row.patient_id is not None:
        patient_name = db.scalar(select(Patient.full_name).where(Patient.id == row.patient_id))
    return TaskSchema(
        id=row.id,
        assignee_user_id=row.assignee_user_id,
        patient_id=row.patient_id,
        patient_name=patient_name,
        type=cast(TaskType, row.type),
        title=row.title,
        due_date=row.due_date,
        priority=row.priority,
        status=cast(TaskStatus, row.status),
        source=cast(TaskSource, row.source),
        created_at=row.created_at,
    )


def list_for_asha(db: Session, actor: Actor, *, status: str | None = None) -> list[TaskSchema]:
    """List tasks assigned to the authenticated ASHA."""
    if actor.user_id is None:
        return []
    stmt = select(Task).where(
        Task.assignee_user_id == actor.user_id,
        Task.deleted_at.is_(None),
    )
    if status:
        stmt = stmt.where(Task.status == status.strip().upper())
    rows = db.scalars(stmt.order_by(Task.due_date.asc(), Task.priority.asc())).all()
    return [_to_dto(db, r) for r in rows]


def update_task_status(db: Session, actor: Actor, task_id: UUID, body: TaskUpdate) -> TaskSchema:
    """Update status of an ASHA's own task."""
    row = db.scalar(
        select(Task).where(
            Task.id == task_id,
            Task.assignee_user_id == actor.user_id,
            Task.deleted_at.is_(None),
        )
    )
    if row is None:
        raise NotFound("Task not found.")
    row.status = body.status
    row.version += 1
    db.flush()
    return _to_dto(db, row)


def create_for_patient(db: Session, actor: Actor, body: CreateTaskRequest) -> TaskSchema:
    """Create a task for a patient's assigned ASHA (by ASHA or doctor with grant)."""
    assert_can_read_patient(db, actor, body.patient_id)
    patient = db.get(Patient, body.patient_id)
    if patient is None:
        raise NotFound("Patient not found.")

    assignee_id = patient.assigned_asha_user_id or patient.registered_by
    if assignee_id is None and actor.role == "asha":
        assignee_id = actor.user_id
    if assignee_id is None:
        latest_ref_asha = db.scalar(
            select(Referral.from_user_id)
            .where(Referral.patient_id == body.patient_id)
            .order_by(Referral.created_at.desc())
        )
        assignee_id = latest_ref_asha
    if assignee_id is None:
        raise Forbidden("Patient has no assigned ASHA to receive this task.")

    source = "DOCTOR" if actor.role == "doctor" else "MANUAL"
    task_id = create_task(
        db,
        assignee_user_id=assignee_id,
        patient_id=body.patient_id,
        type=body.type,
        title=body.title,
        due_date=body.due_date,
        priority=body.priority,
        source=source,
    )
    row = db.get(Task, task_id)
    assert row is not None
    return _to_dto(db, row)
