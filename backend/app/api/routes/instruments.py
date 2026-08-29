from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.financial_instrument import FinancialInstrument, InstrumentType

router = APIRouter(prefix="/api/instruments", tags=["instruments"])


class InstrumentCreate(BaseModel):
    provider_name: str
    instrument_type: InstrumentType = InstrumentType.UNKNOWN
    display_name: Optional[str] = None
    masked_identifier: Optional[str] = None
    last_four_digits: Optional[str] = None
    color_tag: Optional[str] = "#6366F1"
    icon_tag: Optional[str] = None


class InstrumentUpdate(BaseModel):
    provider_name: Optional[str] = None
    instrument_type: Optional[InstrumentType] = None
    display_name: Optional[str] = None
    color_tag: Optional[str] = None
    icon_tag: Optional[str] = None
    is_active: Optional[bool] = None


def instrument_to_dict(i: FinancialInstrument) -> dict:
    return {
        "id": i.id,
        "provider_name": i.provider_name,
        "instrument_type": i.instrument_type,
        "display_name": i.display_name or i.provider_name,
        "masked_identifier": i.masked_identifier,
        "last_four_digits": i.last_four_digits,
        "color_tag": i.color_tag,
        "icon_tag": i.icon_tag,
        "is_active": i.is_active,
        "created_at": i.created_at.isoformat() if i.created_at else None,
    }


@router.get("")
async def list_instruments(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    instruments = db.query(FinancialInstrument).filter(
        FinancialInstrument.user_id == current_user.id,
        FinancialInstrument.is_active == True,
    ).all()
    return [instrument_to_dict(i) for i in instruments]


@router.post("")
async def create_instrument(
    data: InstrumentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    instrument = FinancialInstrument(user_id=current_user.id, **data.model_dump())
    db.add(instrument)
    db.commit()
    db.refresh(instrument)
    return instrument_to_dict(instrument)


@router.put("/{instrument_id}")
async def update_instrument(
    instrument_id: int,
    data: InstrumentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    instrument = db.query(FinancialInstrument).filter(
        FinancialInstrument.id == instrument_id,
        FinancialInstrument.user_id == current_user.id,
    ).first()
    if not instrument:
        raise HTTPException(status_code=404, detail="Instrument not found")

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(instrument, field, value)

    # If now classified, update all its transactions' spending inclusion
    if data.instrument_type and data.instrument_type != InstrumentType.UNKNOWN:
        from app.models.transaction import Transaction
        from app.analytics.spending_engine import update_spending_inclusion
        transactions = db.query(Transaction).filter(
            Transaction.financial_instrument_id == instrument_id
        ).all()
        for t in transactions:
            update_spending_inclusion(db, t)

    db.commit()
    db.refresh(instrument)
    return instrument_to_dict(instrument)
