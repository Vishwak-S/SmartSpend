from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Enum as SAEnum, Text, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database.connection import Base
import enum


class ImportStatus(str, enum.Enum):
    PROCESSING = "PROCESSING"
    COMPLETED = "COMPLETED"
    PARTIAL = "PARTIAL"
    FAILED = "FAILED"


class ImportSourceType(str, enum.Enum):
    PDF = "PDF"
    CSV = "CSV"
    EXCEL = "EXCEL"
    SMS = "SMS"
    OTHER = "OTHER"


class ImportRecord(Base):
    __tablename__ = "import_records"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    filename = Column(String(512), nullable=False)
    source = Column(String(100), nullable=True)  # Google Pay, PhonePe, etc.
    source_type = Column(SAEnum(ImportSourceType), nullable=False)
    file_hash = Column(String(64), nullable=True, index=True)  # SHA-256
    status = Column(SAEnum(ImportStatus), default=ImportStatus.PROCESSING)
    total_count = Column(Integer, default=0)
    new_count = Column(Integer, default=0)
    duplicate_count = Column(Integer, default=0)
    enriched_count = Column(Integer, default=0)
    failed_count = Column(Integer, default=0)
    review_count = Column(Integer, default=0)
    error_message = Column(Text, nullable=True)
    imported_at = Column(DateTime(timezone=True), server_default=func.now())
    completed_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    user = relationship("User", back_populates="import_records")
    transactions = relationship("Transaction", back_populates="import_record", lazy="dynamic")


class ReviewQueueItem(Base):
    __tablename__ = "review_queue_items"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    transaction_id = Column(Integer, ForeignKey("transactions.id"), nullable=True)
    review_reason = Column(String(100), nullable=False)
    review_detail = Column(Text, nullable=True)
    is_resolved = Column(Boolean, default=False)
    resolution = Column(String(100), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    resolved_at = Column(DateTime(timezone=True), nullable=True)

    # Relationships
    user = relationship("User", back_populates="review_queue_items")
    transaction = relationship("Transaction")


