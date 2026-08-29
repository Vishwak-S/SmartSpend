from sqlalchemy import Column, Integer, String, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database.connection import Base


class Category(Base):
    __tablename__ = "categories"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(100), nullable=False)
    icon = Column(String(50), nullable=True)
    color = Column(String(20), nullable=True, default="#6366F1")
    is_active = Column(Boolean, default=True)
    is_default = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    user = relationship("User", back_populates="categories")
    transactions = relationship("Transaction", back_populates="category", lazy="dynamic")


DEFAULT_CATEGORIES = [
    {"name": "Food", "icon": "🍔", "color": "#F59E0B"},
    {"name": "Groceries", "icon": "🛒", "color": "#10B981"},
    {"name": "Shopping", "icon": "🛍️", "color": "#8B5CF6"},
    {"name": "Dress", "icon": "👗", "color": "#EC4899"},
    {"name": "Electronics", "icon": "📱", "color": "#3B82F6"},
    {"name": "Travel", "icon": "✈️", "color": "#06B6D4"},
    {"name": "Fuel", "icon": "⛽", "color": "#F97316"},
    {"name": "Transport", "icon": "🚗", "color": "#84CC16"},
    {"name": "Entertainment", "icon": "🎬", "color": "#A855F7"},
    {"name": "Bills", "icon": "📄", "color": "#EF4444"},
    {"name": "Utilities", "icon": "💡", "color": "#F59E0B"},
    {"name": "Rent", "icon": "🏠", "color": "#6366F1"},
    {"name": "Education", "icon": "📚", "color": "#0EA5E9"},
    {"name": "Healthcare", "icon": "🏥", "color": "#22C55E"},
    {"name": "Subscriptions", "icon": "📺", "color": "#7C3AED"},
    {"name": "Dining", "icon": "🍽️", "color": "#F43F5E"},
    {"name": "Personal Care", "icon": "💅", "color": "#D946EF"},
    {"name": "Insurance", "icon": "🛡️", "color": "#64748B"},
    {"name": "Investments", "icon": "📈", "color": "#059669"},
    {"name": "ATM/Cash", "icon": "💵", "color": "#78716C"},
    {"name": "Transfers", "icon": "↔️", "color": "#94A3B8"},
    {"name": "Other", "icon": "📦", "color": "#6B7280"},
]
