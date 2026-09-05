from sqlalchemy import (Column, Integer, String, Boolean, DateTime, Date, Time,
                        ForeignKey, Enum as SAEnum, Numeric, Text, Float, JSON)
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database.connection import Base
import enum


class TransactionType(str, enum.Enum):
    CREDIT = "CREDIT"
    DEBIT = "DEBIT"
    EXPENSE = "EXPENSE"
    CREDIT_CARD_PURCHASE = "CREDIT_CARD_PURCHASE"
    CREDIT_CARD_PAYMENT = "CREDIT_CARD_PAYMENT"
    INTERNAL_TRANSFER = "INTERNAL_TRANSFER"
    REFUND = "REFUND"
    ATM_WITHDRAWAL = "ATM_WITHDRAWAL"
    FEE = "FEE"
    OTHER = "OTHER"
    UNKNOWN = "UNKNOWN"


class PaymentChannel(str, enum.Enum):
    UPI = "UPI"
    DEBIT_CARD = "DEBIT_CARD"
    CREDIT_CARD = "CREDIT_CARD"
    NET_BANKING = "NET_BANKING"
    IMPS = "IMPS"
    NEFT = "NEFT"
    RTGS = "RTGS"
    ATM_WITHDRAWAL = "ATM_WITHDRAWAL"
    AUTO_DEBIT = "AUTO_DEBIT"
    OTHER = "OTHER"
    UNKNOWN = "UNKNOWN"


class ReviewStatus(str, enum.Enum):
    PENDING = "PENDING"
    REVIEWED = "REVIEWED"
    AUTO_ACCEPTED = "AUTO_ACCEPTED"


class SourceType(str, enum.Enum):
    SMS = "SMS"
    PDF = "PDF"
    CSV = "CSV"
    MANUAL = "MANUAL"


class Transaction(Base):
    __tablename__ = "transactions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    financial_instrument_id = Column(Integer, ForeignKey("financial_instruments.id"), nullable=True, index=True)
    external_transaction_id = Column(String(512), nullable=True, index=True)
    amount = Column(Numeric(15, 2), nullable=False)
    currency = Column(String(3), default="INR", nullable=False)
    transaction_date = Column(Date, nullable=False, index=True)
    transaction_time = Column(Time, nullable=True)
    transaction_type = Column(SAEnum(TransactionType), default=TransactionType.UNKNOWN, nullable=False)
    merchant = Column(String(512), nullable=True, index=True)
    merchant_normalized = Column(String(512), nullable=True, index=True)
    description = Column(Text, nullable=True)
    payment_channel = Column(SAEnum(PaymentChannel), default=PaymentChannel.UNKNOWN, nullable=False)
    payment_app_hint = Column(String(100), nullable=True)
    category_id = Column(Integer, ForeignKey("categories.id"), nullable=True, index=True)
    is_credit_card_payment = Column(Boolean, default=False)
    is_internal_transfer = Column(Boolean, default=False)
    is_expense = Column(Boolean, default=False)
    is_included_in_spending = Column(Boolean, default=False)
    is_family = Column(Boolean, default=False, nullable=False)
    family_label = Column(String(100), nullable=True)   # e.g. "Wife", "Son", "Brother"
    source = Column(String(255), nullable=True)
    source_type = Column(SAEnum(SourceType), nullable=True)
    source_file_name = Column(String(512), nullable=True)
    source_import_id = Column(Integer, ForeignKey("import_records.id"), nullable=True)
    source_reference_id = Column(String(512), nullable=True)
    parser_confidence = Column(Float, nullable=True)
    classification_confidence = Column(Float, nullable=True)
    review_status = Column(SAEnum(ReviewStatus), default=ReviewStatus.PENDING, nullable=False)
    raw_source_data = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    user = relationship("User", back_populates="transactions")
    financial_instrument = relationship("FinancialInstrument", back_populates="transactions")
    category = relationship("Category", back_populates="transactions")
    import_record = relationship("ImportRecord", back_populates="transactions")
