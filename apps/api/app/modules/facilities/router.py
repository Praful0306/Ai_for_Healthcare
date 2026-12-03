"""Master data endpoints: facilities and villages (A11, A12)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.authz.deps import Actor, get_actor
from app.contracts.schemas import Facility, Village
from app.db.session import get_db
from app.modules.facilities import service

router = APIRouter(tags=["master-data"])


@router.get("/facilities", response_model=list[Facility])
def get_facilities(
    district: str | None = Query(default=None),
    type: str | None = Query(default=None),
    ownership: str | None = Query(default=None),
    _actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> list[Facility]:
    """List health facilities."""
    return service.list_facilities(db, district=district, type_=type, ownership=ownership)


@router.get("/villages", response_model=list[Village])
def get_villages(
    district: str | None = Query(default=None),
    q: str | None = Query(default=None),
    _actor: Actor = Depends(get_actor),
    db: Session = Depends(get_db),
) -> list[Village]:
    """List villages."""
    return service.list_villages(db, district=district, q=q)
