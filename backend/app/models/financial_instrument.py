from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey, Enum as SAEnum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database.connection import Base
import enum


class InstrumentType(str, enum.Enum):
    SAVINGS_ACCOUNT = "SAVINGS_ACCOUNT"
    CURRENT_ACCOUNT = "CURRENT_ACCOUNT"
    CREDIT_CARD = "CREDIT_CARD"
    UNKNOWN = "UNKNOWN"


class FinancialInstrument(Base):
    __tablename__ = "financial_instruments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    provider_name = Column(String(255), nullable=False)
    instrument_type = Column(SAEnum(InstrumentType), default=InstrumentType.UNKNOWN, nullable=False)
    display_name = Column(String(255), nullable=True)
    masked_identifier = Column(String(255), nullable=True)
    last_four_digits = Column(String(4), nullable=True)
    color_tag = Column(String(20), nullable=True, default="#6366F1")
    icon_tag = Column(String(50), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    user = relationship("User", back_populates="financial_instruments")
    transactions = relationship("Transaction", back_populates="financial_instrument", lazy="dynamic")
