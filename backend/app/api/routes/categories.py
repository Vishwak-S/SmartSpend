from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.category import Category
from app.models.transaction import Transaction

router = APIRouter(prefix="/api/categories", tags=["categories"])


class CategoryCreate(BaseModel):
    name: str
    icon: Optional[str] = "📦"
    color: Optional[str] = "#6366F1"


class CategoryUpdate(BaseModel):
    name: Optional[str] = None
    icon: Optional[str] = None
    color: Optional[str] = None
    is_active: Optional[bool] = None


def category_to_dict(c: Category, txn_count: int = 0) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "icon": c.icon,
        "color": c.color,
        "is_active": c.is_active,
        "is_default": c.is_default,
        "transaction_count": txn_count,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


@router.get("")
async def list_categories(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    categories = db.query(Category).filter(
        Category.user_id == current_user.id,
    ).order_by(Category.name).all()

    result = []
    for c in categories:
        count = db.query(Transaction).filter(
            Transaction.user_id == current_user.id,
            Transaction.category_id == c.id,
        ).count()
        result.append(category_to_dict(c, count))
    return result


@router.post("")
async def create_category(
    data: CategoryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    c = Category(user_id=current_user.id, **data.model_dump(), is_default=False)
    db.add(c)
    db.commit()
    db.refresh(c)
    return category_to_dict(c)


@router.put("/{category_id}")
async def update_category(
    category_id: int,
    data: CategoryUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    c = db.query(Category).filter(
        Category.id == category_id,
        Category.user_id == current_user.id,
    ).first()
    if not c:
        raise HTTPException(status_code=404, detail="Category not found")

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(c, field, value)

    db.commit()
    db.refresh(c)
    return category_to_dict(c)
