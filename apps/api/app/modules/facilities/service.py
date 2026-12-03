"""Master data query services for facilities and villages."""

from __future__ import annotations

from typing import cast

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.contracts.schemas import (
    Facility as FacilitySchema,
)
from app.contracts.schemas import (
    FacilityType,
    PracticeType,
)
from app.contracts.schemas import (
    Village as VillageSchema,
)
from app.modules.facilities.models import Facility, Village


def list_facilities(
    db: Session,
    *,
    district: str | None = None,
    type_: str | None = None,
    ownership: str | None = None,
) -> list[FacilitySchema]:
    """List facilities filtered by optional district, type, and ownership."""
    stmt = select(Facility).order_by(Facility.district, Facility.name)
    if district:
        stmt = stmt.where(Facility.district.ilike(district.strip()))
    if type_:
        stmt = stmt.where(Facility.type == type_.strip().upper())
    if ownership:
        stmt = stmt.where(Facility.ownership == ownership.strip().upper())
    rows = db.scalars(stmt).all()
    return [
        FacilitySchema(
            id=row.id,
            code=row.code,
            name=row.name,
            type=cast(FacilityType, row.type),
            ownership=cast(PracticeType, row.ownership),
            district=row.district,
            block=row.block,
            address=row.address,
            phone=row.phone,
        )
        for row in rows
    ]


def list_villages(
    db: Session,
    *,
    district: str | None = None,
    q: str | None = None,
) -> list[VillageSchema]:
    """List villages filtered by optional district and name query."""
    stmt = select(Village).order_by(Village.district, Village.name)
    if district:
        stmt = stmt.where(Village.district.ilike(district.strip()))
    if q:
        stmt = stmt.where(Village.name.ilike(f"%{q.strip()}%"))
    rows = db.scalars(stmt).all()
    return [
        VillageSchema(
            id=row.id,
            code=row.code,
            name=row.name,
            block=row.block,
            district=row.district,
            state=row.state,
        )
        for row in rows
    ]
