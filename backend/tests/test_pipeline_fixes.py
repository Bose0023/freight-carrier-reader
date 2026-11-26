import io
import unittest
import openpyxl
from pathlib import Path
from app.config import settings
from app.models import RateCardDocument
from tests.test_helpers import IsolatedTestCase, SAMPLE_DOC_ID

class TestPipelineFixes(IsolatedTestCase):
    """
    Automated tests verifying fixes for:
    1. Comma CSV extraction
    2. Semicolon CSV extraction (including European decimal commas)
    3. Tab CSV extraction
    4. Quoted CSV field handling
    5. Valid XLSX extraction producing tiers
    6. Extraction failure state handling (transitions to 'failed', sets error_message, never stuck in 'processing')
    7. Oversized file upload rejection (HTTP 413, cleans up partial files)
    8. JSON export endpoint functionality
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

    def test_01_comma_csv_extraction(self):
        csv_content = (
            "Carrier,FastTrack Logistics\n"
            "Currency,USD\n"
            "Effective Date,2026-01-01\n"
            "Origin,Destination,Weight Min,Weight Max,Weight Unit,Base Rate\n"
            "New York,Chicago,0,50,kg,125.50\n"
            "New York,Miami,0,50,kg,145.00\n"
            "New York,Dallas,0,50,kg,160.75\n"
        )
        file_bytes = io.BytesIO(csv_content.encode("utf-8"))
        res = self.client.post(
            "/api/documents/upload",
            files={"file": ("ratecard.csv", file_bytes, "text/csv")}
        )
        self.assertEqual(res.status_code, 201)
        doc_id = res.json()["id"]

        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 200)
        extract_data = extract_res.json()

        self.assertEqual(extract_data["status"].lower(), "extracted")
        self.assertGreater(extract_data["items_count"], 0)
        self.assertGreater(extract_data["overall_confidence"], 0)

        # Verify DB document
        doc_res = self.client.get(f"/api/documents/{doc_id}")
        self.assertEqual(doc_res.status_code, 200)
        doc_data = doc_res.json()
        self.assertEqual(doc_data["status"].lower(), "extracted")
        self.assertEqual(len(doc_data["items"]), 3)
        self.assertEqual(doc_data["carrier_name"], "FastTrack Logistics")

    def test_02_semicolon_csv_extraction_with_european_decimals(self):
        csv_content = (
            "Carrier;EuroTrans Logistics\n"
            "Service;Road Economy\n"
            "Currency;EUR\n"
            "Origin;Destination;Weight Min;Weight Max;Weight Unit;Base Rate\n"
            "Frankfurt;Paris;0;100;kg;85,50\n"
            "Frankfurt;Milan;0;100;kg;110,00\n"
            "Frankfurt;Madrid;0;100;kg;165,25\n"
        )
        file_bytes = io.BytesIO(csv_content.encode("utf-8"))
        res = self.client.post(
            "/api/documents/upload",
            files={"file": ("euro_rates.csv", file_bytes, "text/csv")}
        )
        self.assertEqual(res.status_code, 201)
        doc_id = res.json()["id"]

        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 200)
        extract_data = extract_res.json()

        self.assertEqual(extract_data["status"].lower(), "extracted")
        self.assertGreater(extract_data["items_count"], 0)

        # Verify rate precision (85,50 parsed as 85.5)
        doc_res = self.client.get(f"/api/documents/{doc_id}")
        items = doc_res.json()["items"]
        self.assertEqual(len(items), 3)
        rates = [item["base_rate"] for item in items]
        self.assertIn(85.5, rates)
        self.assertIn(110.0, rates)
        self.assertIn(165.25, rates)

    def test_03_tab_delimited_csv_extraction(self):
        tsv_content = (
            "Carrier\tAsiaLink Express\n"
            "Currency\tUSD\n"
            "Origin\tDestination\tWeight Min\tWeight Max\tWeight Unit\tBase Rate\n"
            "Tokyo\tSeoul\t0\t30\tkg\t95.00\n"
            "Tokyo\tSingapore\t0\t30\tkg\t140.00\n"
        )
        file_bytes = io.BytesIO(tsv_content.encode("utf-8"))
        res = self.client.post(
            "/api/documents/upload",
            files={"file": ("asialink_tab.csv", file_bytes, "text/csv")}
        )
        self.assertEqual(res.status_code, 201)
        doc_id = res.json()["id"]

        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 200)
        extract_data = extract_res.json()

        self.assertEqual(extract_data["status"].lower(), "extracted")
        self.assertEqual(extract_data["items_count"], 2)

    def test_04_quoted_csv_fields(self):
        csv_content = (
            '"Origin","Destination","Weight Slab","Base Rate","Currency"\n'
            '"New York, NY","Los Angeles, CA","0 - 10 kg","250.00","USD"\n'
            '"Chicago, IL","Houston, TX","0 - 10 kg","175.50","USD"\n'
        )
        file_bytes = io.BytesIO(csv_content.encode("utf-8"))
        res = self.client.post(
            "/api/documents/upload",
            files={"file": ("quoted.csv", file_bytes, "text/csv")}
        )
        self.assertEqual(res.status_code, 201)
        doc_id = res.json()["id"]

        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 200)

        doc_res = self.client.get(f"/api/documents/{doc_id}")
        items = doc_res.json()["items"]
        self.assertEqual(len(items), 2)
        origins = [it["origin"] for it in items]
        self.assertIn("New York, NY", origins)
        self.assertIn("Chicago, IL", origins)

    def test_05_valid_xlsx_extraction(self):
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.title = "Rate Sheet"
        ws.append(["Carrier", "GlobalShip Air"])
        ws.append(["Currency", "USD"])
        ws.append(["Origin", "Destination", "Service", "Weight Slab", "Base Rate"])
        ws.append(["Atlanta", "Chicago", "Air Express", "0-5 kg", 45.00])
        ws.append(["Atlanta", "Dallas", "Air Express", "0-5 kg", 50.00])
        ws.append(["Atlanta", "Denver", "Air Express", "0-5 kg", 60.00])

        buf = io.BytesIO()
        wb.save(buf)
        buf.seek(0)

        res = self.client.post(
            "/api/documents/upload",
            files={"file": ("globalship.xlsx", buf, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        )
        self.assertEqual(res.status_code, 201)
        doc_id = res.json()["id"]

        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertEqual(extract_res.status_code, 200)
        extract_data = extract_res.json()

        self.assertEqual(extract_data["status"].lower(), "extracted")
        self.assertEqual(extract_data["items_count"], 3)
        self.assertGreater(extract_data["overall_confidence"], 0)

    def test_06_extraction_failure_updates_status_to_failed(self):
        # 1. Upload an unparseable file to create a document in the active DB session
        content = b"corrupted non-excel data that cannot be parsed by openpyxl"
        res = self.client.post(
            "/api/documents/upload",
            files={"file": ("corrupted.xlsx", io.BytesIO(content), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
        )
        self.assertEqual(res.status_code, 201)
        doc_id = res.json()["id"]

        # 2. Trigger extraction - openpyxl will fail on non-zip corrupted content
        extract_res = self.client.post(f"/api/extraction/{doc_id}")
        self.assertIn(extract_res.status_code, [422, 500])

        # 3. Verify document status changed to 'failed' and error_message is saved
        doc_res = self.client.get(f"/api/documents/{doc_id}")
        self.assertEqual(doc_res.status_code, 200)
        doc_data = doc_res.json()
        self.assertEqual(doc_data["status"], "failed")
        self.assertIsNotNone(doc_data.get("error_message"))
        self.assertNotEqual(doc_data.get("error_message"), "")

    def test_07_oversized_upload_rejected(self):
        original_limit = settings.MAX_FILE_SIZE_MB
        try:
            # Set a small limit of 1MB for testing rejection
            settings.MAX_FILE_SIZE_MB = 1
            oversized_data = b"X" * (1024 * 1024 + 1024)  # 1MB + 1KB
            res = self.client.post(
                "/api/documents/upload",
                files={"file": ("huge_file.csv", io.BytesIO(oversized_data), "text/csv")}
            )
            self.assertEqual(res.status_code, 413)
            self.assertIn("exceeds maximum allowed limit", res.json()["detail"])

            # Verify no partial files were saved in upload directory
            for f in settings.UPLOAD_DIR.glob("*huge_file.csv"):
                self.fail(f"Found orphaned partial upload file: {f}")
        finally:
            settings.MAX_FILE_SIZE_MB = original_limit

    def test_08_json_export_endpoint(self):
        res = self.client.get(f"/api/documents/{SAMPLE_DOC_ID}/export/json")
        self.assertEqual(res.status_code, 200)
        data = res.json()

        self.assertIn("document_id", data)
        self.assertEqual(data["document_id"], SAMPLE_DOC_ID)
        self.assertEqual(data["carrier_name"], "ExpressGo Logistics")
        self.assertEqual(data["service_type"], "Air Express")
        self.assertIn("items", data)
        self.assertEqual(len(data["items"]), 16)
        self.assertEqual(data["fuel_surcharge_percent"], 18.0)
