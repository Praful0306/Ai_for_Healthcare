"""ASHA task endpoints (A53, A54)."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.authz.deps import Actor, require_role
from app.contracts.schemas import CreateTaskRequest, Task, TaskUpdate
from app.db.session import get_db
from app.modules.tasks import service

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("", response_model=list[Task])
def list_tasks(
    status: str | None = Query(default=None),
    actor: Actor = Depends(require_role("asha")),
    db: Session = Depends(get_db),
) -> list[Task]:
    """List tasks assigned to the current ASHA."""
    return service.list_for_asha(db, actor, status=status)


@router.patch("/{task_id}", response_model=Task)
def patch_task(
    task_id: UUID,
    body: TaskUpdate,
    actor: Actor = Depends(require_role("asha")),
    db: Session = Depends(get_db),
) -> Task:
    """Update status of an ASHA task."""
    return service.update_task_status(db, actor, task_id, body)


@router.post("", response_model=Task)
def post_task(
    body: CreateTaskRequest,
    actor: Actor = Depends(require_role("asha", "doctor", verified_doctor=True)),
    db: Session = Depends(get_db),
) -> Task:
    """Assign a task to the patient's ASHA."""
    return service.create_for_patient(db, actor, body)
