import sys
import os

# Add backend directory to path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from app.database.connection import engine, Base
from app.models.user import User
from app.models.financial_instrument import FinancialInstrument
from app.models.transaction import Transaction
from app.models.category import Category, DEFAULT_CATEGORIES
from app.models.category_rule import CategoryRule
from app.models.family_rule import FamilyRule
from app.models.import_record import ImportRecord

# Create all tables in the engine
Base.metadata.create_all(bind=engine)
print("Database tables created successfully!")
