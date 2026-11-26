import io
import json
import unittest
from pathlib import Path

from app.config import settings
from app.models import RateCardDocument, RateCardItem
from app.services.parsers.json_parser import JSONParser
from app.services.parsers.pdf_parser import PDFParser
from app.services.parsers.excel_parser import ExcelParser
from tests.test_helpers import IsolatedTestCase

CARGOLINK_JSON_DATA = {
    "carrier": "CargoLink Freight",
    "service": "Surface",
    "currency": "INR",
    "validity_period": {
        "from": "2026-07-01",
        "to": "2027-06-30"
    },
    "fuel_surcharge": {
        "type": "percentage",
        "value": 12.0,
        "basis": "base freight"
    },
    "minimum_charge": 75.0,
    "taxes": [
        {
            "name": "GST",
            "type": "percentage",
            "value": 18.0,
            "basis": "taxable value"
        }
    ],
    "rate_tiers": [
        {
            "origin": "Bhubaneswar",
            "destination": "Kolkata",
            "service": "Surface",
            "weight_slab": "0 - 1 kg",
            "base_rate": 140.0,
            "fuel_surcharge": 12.0,
            "gst": 18.0
        },
        {
            "origin": "Bhubaneswar",
            "destination": "Kolkata",
            "service": "Surface",
            "weight_slab": "1 - 5 kg",
            "base_rate": 280.0,
            "fuel_surcharge": 12.0,
            "gst": 18.0
        },
        {
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "service": "Surface",
            "weight_slab": "0 - 1 kg",
            "base_rate": 210.0,
            "fuel_surcharge": 12.0,
            "gst": 18.0
        },
        {
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "service": "Surface",
            "weight_slab": "1 - 5 kg",
            "base_rate": 410.0,
            "fuel_surcharge": 12.0,
            "gst": 18.0
        }
    ]
}

class TestJsonExtraction(IsolatedTestCase):
    """
    Automated backend tests for JSON Rate Card Extraction:
    1. Valid JSON rate card upload & extraction succeeds
    2. JSON rate tiers are stored correctly with all attributes in the database
    3. Invalid / corrupted JSON triggers a clean extraction error (HTTP 422),
       transitions status to 'failed', saves error_message, rolls back cleanly
    4. Malformed JSON upload is rejected cleanly (HTTP 400)
    5. Direct JSONParser unit tests (callable, schema compatibility, structure extraction)
    6. Existing PDF extraction verification
    7. Existing Excel extraction verification
    8. Existing CSV extraction verification
    """

    def setUp(self):
        super().setUp()
        self._initial_files = set(settings.UPLOAD_DIR.glob("*"))

    def tearDown(self):
        current_files = set(settings.UPLOAD_DIR.glob("*"))
        for f in current_files - self._initial_files:
            try:
                f.unlink(missing_ok=True)
            except Exception:
                pass
        super().tearDown()

    def test_01_valid_json_rate_card_extraction(self):
        """Test uploading and extracting a valid rate card JSON file."""
        json_bytes = io.BytesIO(json.dumps(CARGOLINK_JSON_DATA).encode("utf-8"))
        upload_res = self.client.post(
            "/api/documents/upload",
            files={"file": ("cargolink_rate_card.json", json_bytes, "application/json")}
        )
        self.assertEqual(upload_res.status_code, 201)
        doc_data = upload_res.json()
        doc_id = doc_data["id"]
        self.assertEqual(doc_data["file_type"], "json")

        # Trigger extraction
        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 200)
        extract_data = extract_res.json()

        self.assertEqual(extract_data["status"], "extracted")
        self.assertEqual(extract_data["carrier_name"], "CargoLink Freight")
        self.assertEqual(extract_data["service_type"], "Surface")
        self.assertEqual(extract_data["currency"], "INR")
        self.assertEqual(extract_data["effective_date"], "2026-07-01")
        self.assertEqual(extract_data["expiry_date"], "2027-06-30")
        self.assertEqual(extract_data["fuel_surcharge_percent"], 12.0)
        self.assertEqual(extract_data["minimum_charge"], 75.0)
        self.assertEqual(extract_data["items_count"], 4)
        self.assertGreater(extract_data["overall_confidence"], 80.0)

    def test_02_json_rate_tiers_stored_correctly_in_db(self):
        """Verify all extracted JSON rate tiers are persisted accurately in database."""
        json_bytes = io.BytesIO(json.dumps(CARGOLINK_JSON_DATA).encode("utf-8"))
        upload_res = self.client.post(
            "/api/documents/upload",
            files={"file": ("cargolink_stored_tiers.json", json_bytes, "application/json")}
        )
        doc_id = upload_res.json()["id"]

        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 200)

        # Query document details from API
        doc_res = self.client.get(f"/api/documents/{doc_id}")
        self.assertEqual(doc_res.status_code, 200)
        doc = doc_res.json()
        items = doc["items"]

        self.assertEqual(len(items), 4)

        # Verify rate tier items
        pairs = [(it["origin"], it["destination"], it["base_rate"], it["weight_slab"]) for it in items]
        expected_pairs = [
            ("Bhubaneswar", "Kolkata", 140.0, "0 - 1 kg"),
            ("Bhubaneswar", "Kolkata", 280.0, "1 - 5 kg"),
            ("Bhubaneswar", "Delhi", 210.0, "0 - 1 kg"),
            ("Bhubaneswar", "Delhi", 410.0, "1 - 5 kg"),
        ]
        for ep in expected_pairs:
            self.assertIn(ep, pairs)

        # Verify surcharges, taxes and currencies
        for it in items:
            self.assertEqual(it["fuel_surcharge"], 12.0)
            self.assertEqual(it["gst"], 18.0)
            self.assertEqual(it["currency"], "INR")
            self.assertEqual(it["weight_unit"], "kg")

    def test_03_invalid_json_clean_extraction_error_not_crash(self):
        """Verify unparseable / corrupted JSON file produces clean HTTP 422 and updates status to failed."""
        # 1. Upload valid json first
        json_bytes = io.BytesIO(b'{"valid": "start"}')
        upload_res = self.client.post(
            "/api/documents/upload",
            files={"file": ("corrupted_on_disk.json", json_bytes, "application/json")}
        )
        self.assertEqual(upload_res.status_code, 201)
        doc_id = upload_res.json()["id"]

        # 2. Corrupt file on disk before extraction to simulate corrupted/unparseable JSON
        db = self.session_factory()
        try:
            db_doc = db.query(RateCardDocument).filter(RateCardDocument.id == doc_id).first()
            file_on_disk = Path(db_doc.file_path)
            with open(file_on_disk, "w", encoding="utf-8") as f:
                f.write("{ this is corrupted invalid json content !!!")
        finally:
            db.close()

        # 3. Trigger extraction - must NOT crash or return unhandled 500
        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 422)
        err_detail = extract_res.json()["detail"]
        self.assertIn("Failed to parse document", err_detail)

        # 4. Verify document status transitioned to 'failed' with error_message saved
        doc_res = self.client.get(f"/api/documents/{doc_id}")
        self.assertEqual(doc_res.status_code, 200)
        doc_data = doc_res.json()
        self.assertEqual(doc_data["status"], "failed")
        self.assertIsNotNone(doc_data.get("error_message"))
        self.assertIn("Parsing error", doc_data["error_message"])

    def test_04_malformed_json_upload_rejected(self):
        """Malformed JSON file syntax is rejected at upload with HTTP 400."""
        malformed_bytes = io.BytesIO(b'{"bad_json": [ incomplete')
        res = self.client.post(
            "/api/documents/upload",
            files={"file": ("bad_syntax.json", malformed_bytes, "application/json")}
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("Invalid JSON file", res.json()["detail"])

    def test_05_json_parser_direct_parse_method(self):
        """Verify JSONParser.parse() is callable and returns expected dictionary structure."""
        self.assertTrue(hasattr(JSONParser, "parse"))
        self.assertTrue(callable(getattr(JSONParser, "parse")))

        # Test in-memory bytes parsing
        raw_bytes = json.dumps(CARGOLINK_JSON_DATA).encode("utf-8")
        parsed = JSONParser.parse(raw_bytes)

        self.assertIn("raw_text", parsed)
        self.assertIn("tables", parsed)
        self.assertIn("data", parsed)
        self.assertIn("extracted_output", parsed)

        ext = parsed["extracted_output"]
        self.assertEqual(ext.carrier_name, "CargoLink Freight")
        self.assertEqual(ext.service_type, "Surface")
        self.assertEqual(len(ext.items), 4)

    def test_06_existing_pdf_extraction_still_passes(self):
        """Verify PDF parser functionality remains intact and functional."""
        sample_pdf = Path(settings.SAMPLES_DIR) / "sample_maersk_ocean.pdf"
        if not sample_pdf.exists():
            from app.services.sample_generator import generate_all_samples
            generate_all_samples(settings.SAMPLES_DIR)

        self.assertTrue(sample_pdf.exists())
        parsed = PDFParser.parse(sample_pdf)
        self.assertIn("raw_text", parsed)
        self.assertIn("tables", parsed)
        self.assertGreater(len(parsed["raw_text"]), 0)

    def test_07_existing_excel_extraction_still_passes(self):
        """Verify Excel parser functionality remains intact and functional."""
        sample_excel = Path(settings.SAMPLES_DIR) / "sample_fedex_express.xlsx"
        if not sample_excel.exists():
            from app.services.sample_generator import generate_all_samples
            generate_all_samples(settings.SAMPLES_DIR)

        self.assertTrue(sample_excel.exists())
        parsed = ExcelParser.parse(sample_excel)
        self.assertIn("raw_text", parsed)
        self.assertIn("tables", parsed)
        self.assertGreater(len(parsed["tables"]), 0)

    def test_08_existing_csv_extraction_still_passes(self):
        """Verify CSV upload and extraction pipeline remains intact and functional."""
        csv_data = (
            "Carrier,Atlantic Logistics\n"
            "Currency,USD\n"
            "Origin,Destination,Service,Weight Slab,Base Rate\n"
            "Boston,Atlanta,Ground,0 - 10 kg,75.00\n"
        )
        csv_bytes = io.BytesIO(csv_data.encode("utf-8"))
        res = self.client.post(
            "/api/documents/upload",
            files={"file": ("atlantic_test.csv", csv_bytes, "text/csv")}
        )
        self.assertEqual(res.status_code, 201)
        doc_id = res.json()["id"]

        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 200)
        self.assertEqual(extract_res.json()["status"].lower(), "extracted")
        self.assertEqual(extract_res.json()["items_count"], 1)

if __name__ == "__main__":
    unittest.main()
