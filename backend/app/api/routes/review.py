from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from app.database.connection import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.models.import_record import ImportRecord, ReviewQueueItem, ImportStatus
from app.models.transaction import Transaction, ReviewStatus

router = APIRouter(prefix="/api", tags=["review"])

# ── Import History ─────────────────────────────────────────────────────────────
imports_router = APIRouter(prefix="/api/statements", tags=["imports"])


@imports_router.get("/imports")
async def list_imports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    records = db.query(ImportRecord).filter(
        ImportRecord.user_id == current_user.id
    ).order_by(ImportRecord.imported_at.desc()).all()

    return [
        {
            "id": r.id,
            "filename": r.filename,
            "source": r.source,
            "source_type": r.source_type,
            "status": r.status,
            "total_count": r.total_count,
            "new_count": r.new_count,
            "duplicate_count": r.duplicate_count,
            "enriched_count": r.enriched_count,
            "failed_count": r.failed_count,
            "review_count": r.review_count,
            "error_message": r.error_message,
            "imported_at": r.imported_at.isoformat() if r.imported_at else None,
            "completed_at": r.completed_at.isoformat() if r.completed_at else None,
        }
        for r in records
    ]


# ── Review Queue ────────────────────────────────────────────────────────────────
review_router = APIRouter(prefix="/api/review-queue", tags=["review"])


@review_router.get("")
async def get_review_queue(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    items = db.query(ReviewQueueItem).filter(
        ReviewQueueItem.user_id == current_user.id,
        ReviewQueueItem.is_resolved == False,
    ).order_by(ReviewQueueItem.created_at.desc()).all()

    result = []
    for item in items:
        txn = None
        if item.transaction_id:
            txn = db.query(Transaction).filter(Transaction.id == item.transaction_id).first()
        result.append({
            "id": item.id,
            "review_reason": item.review_reason,
            "review_detail": item.review_detail,
            "transaction": {
                "id": txn.id,
                "amount": float(txn.amount) if txn else None,
                "merchant": txn.merchant if txn else None,
                "transaction_date": txn.transaction_date.isoformat() if txn and txn.transaction_date else None,
                "transaction_type": txn.transaction_type if txn else None,
            } if txn else None,
            "created_at": item.created_at.isoformat() if item.created_at else None,
        })
    return result


class ReviewResolution(BaseModel):
    resolution: str
    transaction_updates: Optional[dict] = None


@review_router.post("/{item_id}/resolve")
async def resolve_review_item(
    item_id: int,
    data: ReviewResolution,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = db.query(ReviewQueueItem).filter(
        ReviewQueueItem.id == item_id,
        ReviewQueueItem.user_id == current_user.id,
    ).first()
    if not item:
        raise HTTPException(status_code=404, detail="Review item not found")

    item.is_resolved = True
    item.resolution = data.resolution

    # Apply any transaction updates
    if item.transaction_id and data.transaction_updates:
        txn = db.query(Transaction).filter(Transaction.id == item.transaction_id).first()
        if txn:
            for field, value in data.transaction_updates.items():
                if hasattr(txn, field):
                    setattr(txn, field, value)
            txn.review_status = ReviewStatus.REVIEWED
            from app.analytics.spending_engine import update_spending_inclusion
            update_spending_inclusion(db, txn)

    from datetime import datetime
    item.resolved_at = datetime.utcnow()
    db.commit()
    return {"success": True}
