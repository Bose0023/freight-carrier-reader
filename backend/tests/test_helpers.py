import sys
import unittest
from datetime import datetime
from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, get_db
from app.main import app
from app.models import RateCardDocument, RateCardItem, AppSetting
from app.config import settings

SAMPLE_DOC_ID = "161b0750-d070-49b7-9aef-aac2ff8a39d1"
SAMPLE_DOC2_ID = "2a9632db-9b55-4971-9b21-7446a8d1095b"

RAW_ITEMS = [
    ('49062762-c8b7-47b2-8ddb-650d2624c335', 'Bhubaneswar', 'Delhi', 0.0, 0.5, 'kg', 410.0, 'Air Express', 97.9, False, False, 0),
    ('e42c7340-4eb0-4885-ad7d-795b29ea528c', 'Bhubaneswar', 'Delhi', 0.5, 1.0, 'kg', 520.0, 'Air Express', 97.9, False, False, 1),
    ('786f78f3-f954-402e-8b13-8e4e87b77fe4', 'Bhubaneswar', 'Delhi', 1.0, 2.0, 'kg', 690.0, 'Air Express', 97.9, False, False, 2),
    ('0bd63066-eadf-4ef2-9fd3-83a767b87d3a', 'Bhubaneswar', 'Delhi', 2.0, 5.0, 'kg', 980.0, 'Air Express', 97.9, False, False, 3),
    ('acc0efb2-6743-402a-8bab-ae2b07cfe982', 'Bhubaneswar', 'Mumbai', 0.0, 0.5, 'kg', 430.0, 'Air Express', 97.9, False, False, 4),
    ('6d518d5a-d1c4-49e7-8a43-1056e570e04e', 'Bhubaneswar', 'Mumbai', 0.5, 1.0, 'kg', 550.0, 'Air Express', 97.9, False, False, 5),
    ('c1560af3-6c08-4d9c-b727-4732d2749c8d', 'Bhubaneswar', 'Mumbai', 1.0, 2.0, 'kg', 720.0, 'Air Express', 97.9, False, False, 6),
    ('c3f0fc4f-d042-4c43-ad0e-d494caaa699d', 'Bhubaneswar', 'Mumbai', 2.0, 5.0, 'kg', 1050.0, 'Air Express', 97.9, False, False, 7),
    ('847966a7-eda3-45df-8a4d-5fffefb6faff', 'Bhubaneswar', 'Kolkata', 0.0, 0.5, 'kg', 300.0, 'Air Express', 97.9, False, False, 8),
    ('2a1c7935-2d17-4a13-86a7-cd198f0734b2', 'Bhubaneswar', 'Kolkata', 0.5, 1.0, 'kg', 380.0, 'Air Express', 97.9, False, False, 9),
    ('f95f00bd-6811-45a9-b773-d1fddc9e947d', 'Bhubaneswar', 'Kolkata', 1.0, 2.0, 'kg', 500.0, 'Air Express', 97.9, False, False, 10),
    ('f7bfc69e-8c76-4fb4-b943-534ce00fd311', 'Bhubaneswar', 'Kolkata', 2.0, 5.0, 'kg', 720.0, 'Air Express', 97.9, False, False, 11),
    ('ed7658de-60ec-410a-a277-ba308c443bd0', 'Bhubaneswar', 'Hyderabad', 0.0, 0.5, 'kg', 450.0, 'Air Express', 97.9, False, False, 12),
    ('2b1982c8-a71a-45d3-a656-94d0c2e49785', 'Bhubaneswar', 'Hyderabad', 0.5, 1.0, 'kg', 610.0, 'Air Express', 97.9, False, False, 13),
    ('c1ba5e65-9de4-4e06-8d9f-d0b912ba5be7', 'Bhubaneswar', 'Hyderabad', 1.0, 2.0, 'kg', 800.0, 'Air Express', 97.9, False, False, 14),
    ('7e4ba947-d8a0-4edf-961c-d3b1ea928a8e', 'Bhubaneswar', 'Hyderabad', 2.0, 5.0, 'kg', 1150.0, 'Air Express', 97.9, False, False, 15),
]

def create_test_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool
    )

    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    return engine, TestingSessionLocal

def seed_test_data(session_factory):
    db = session_factory()
    try:
        # Document 1 (ExpressGo)
        doc1 = RateCardDocument(
            id=SAMPLE_DOC_ID,
            original_filename="sample_carrier_rate_card.xlsx",
            filename=f"{SAMPLE_DOC_ID}_sample_carrier_rate_card.xlsx",
            file_path=str(settings.UPLOAD_DIR / f"{SAMPLE_DOC_ID}_sample_carrier_rate_card.xlsx"),
            file_type="excel",
            file_size_bytes=6837,
            status="extracted",
            carrier_name="ExpressGo Logistics",
            service_type="Air Express",
            currency="INR",
            effective_date="2026-04-01",
            expiry_date="2027-03-31",
            fuel_surcharge_percent=18.0,
            minimum_charge=150.0,
            handling_fee=50.0,
            dimensional_factor="5000 cc/kg",
            overall_confidence=97.9,
            created_at=datetime(2026, 1, 1, 10, 0, 0),
            updated_at=datetime(2026, 1, 1, 10, 0, 0)
        )
        db.add(doc1)

        for it in RAW_ITEMS:
            db_item = RateCardItem(
                id=it[0],
                document_id=SAMPLE_DOC_ID,
                origin=it[1],
                destination=it[2],
                weight_min=it[3],
                weight_max=it[4],
                weight_unit=it[5],
                base_rate=it[6],
                rate_type=it[7],
                currency="INR",
                confidence_score=it[8],
                needs_review=it[9],
                is_manually_edited=it[10],
                order_index=it[11]
            )
            db.add(db_item)

        # Document 2 (FedEx - newer created_at)
        doc2 = RateCardDocument(
            id=SAMPLE_DOC2_ID,
            original_filename="sample_fedex_express.xlsx",
            filename=f"{SAMPLE_DOC2_ID}_sample_fedex_express.xlsx",
            file_path=str(settings.UPLOAD_DIR / f"{SAMPLE_DOC2_ID}_sample_fedex_express.xlsx"),
            file_type="excel",
            file_size_bytes=5994,
            status="extracted",
            carrier_name="FedEx",
            service_type="Priority Overnight",
            currency="USD",
            effective_date="2026-01-01",
            expiry_date="2026-12-31",
            fuel_surcharge_percent=14.5,
            overall_confidence=95.0,
            created_at=datetime(2026, 1, 2, 10, 0, 0),
            updated_at=datetime(2026, 1, 2, 10, 0, 0)
        )
        db.add(doc2)
        db.commit()
    finally:
        db.close()

def teardown_test_db(engine):
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)
    engine.dispose()

class IsolatedTestCase(unittest.TestCase):
    def setUp(self):
        self.engine, self.session_factory = create_test_db()
        seed_test_data(self.session_factory)
        self.client = TestClient(app)

    def tearDown(self):
        teardown_test_db(self.engine)
