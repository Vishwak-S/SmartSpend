from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.sql import func
from app.database.connection import Base


class FamilyRule(Base):
    """Learns which UPI VPAs / account numbers belong to family members."""
    __tablename__ = "family_rules"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    # The sender/receiver identifier — UPI VPA, account last-4, or normalized merchant
    account_pattern = Column(String(512), nullable=False, index=True)
    label = Column(String(255), nullable=True)   # optional name ("Mom", "Dad", …)
    is_family = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
