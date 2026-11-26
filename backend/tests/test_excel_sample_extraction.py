import sys
import unittest
from pathlib import Path

# Ensure UTF-8 stdout on Windows
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from app.services.parsers.excel_parser import ExcelParser
from app.services.extractors.heuristic_extractor import HeuristicRateCardExtractor
from app.models import RateCardDocument, RateCardItem
from app.services.export_service import ExportService

EXCEL_PATH = Path("uploads/161b0750-d070-49b7-9aef-aac2ff8a39d1_sample_carrier_rate_card.xlsx")

class TestExcelRateCardExtraction(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert EXCEL_PATH.exists(), f"Excel sample file not found at {EXCEL_PATH}"
        parsed = ExcelParser.parse(EXCEL_PATH)
        extractor = HeuristicRateCardExtractor(confidence_threshold=80.0)
        cls.out = extractor.extract(parsed["raw_text"], parsed["tables"], "excel")

    def test_01_carrier_metadata_and_currency(self):
        self.assertEqual(self.out.carrier_name, "ExpressGo Logistics")
        self.assertEqual(self.out.service_type, "Air Express")
        self.assertEqual(self.out.currency, "INR")
        self.assertEqual(self.out.fuel_surcharge_percent, 18.0)
        self.assertGreaterEqual(self.out.overall_confidence, 90.0)

    def test_02_additional_charges_section(self):
        surcharges = self.out.field_confidences.get("surcharges", {})
        self.assertTrue(bool(surcharges), "Surcharges dictionary should not be empty")

        # 1. COD ₹50/shipment
        cod = surcharges.get("cod_processing")
        self.assertIsNotNone(cod)
        self.assertEqual(cod["value"], 50.0)
        self.assertEqual(cod["raw_rate"], "₹50/shipment")
        self.assertIn("shipment", cod["basis"].lower())

        # 2. Residential Delivery ₹100/shipment
        res = surcharges.get("residential_delivery")
        self.assertIsNotNone(res)
        self.assertEqual(res["value"], 100.0)
        self.assertEqual(res["raw_rate"], "₹100/shipment")
        self.assertIn("shipment", res["basis"].lower())

        # 3. Remote Area ₹250/shipment
        rem = surcharges.get("remote_area")
        self.assertIsNotNone(rem)
        self.assertEqual(rem["value"], 250.0)
        self.assertEqual(rem["raw_rate"], "₹250/shipment")
        self.assertIn("shipment", rem["basis"].lower())

        # 4. ODA / Extended Area ₹150/shipment
        oda = surcharges.get("oda_extended_area")
        self.assertIsNotNone(oda)
        self.assertEqual(oda["value"], 150.0)
        self.assertEqual(oda["raw_rate"], "₹150/shipment")
        self.assertIn("shipment", oda["basis"].lower())

        # 5. Insurance 0.25% of declared value
        ins = surcharges.get("insurance")
        self.assertIsNotNone(ins)
        self.assertEqual(ins["value"], 0.25)
        self.assertEqual(ins["unit"], "%")
        self.assertEqual(ins["raw_rate"], "0.25% of declared value")
        self.assertEqual(ins["basis"], "Declared value")

        # 6. Minimum Insurance ₹100
        min_ins = surcharges.get("minimum_insurance")
        self.assertIsNotNone(min_ins)
        self.assertEqual(min_ins["value"], 100.0)
        self.assertEqual(min_ins["raw_rate"], "₹100")

    def test_03_rate_items_and_fields_matching(self):
        items = self.out.items
        self.assertEqual(len(items), 16, f"Expected 16 rate tiers, got {len(items)}")

        # Check lanes
        destinations = set(it.destination for it in items)
        self.assertEqual(destinations, {"Delhi", "Mumbai", "Kolkata", "Hyderabad"})

        for it in items:
            self.assertEqual(it.origin, "Bhubaneswar")
            self.assertEqual(it.rate_type, "Air Express")
            self.assertIn(it.weight_max, [0.5, 1.0, 2.0, 5.0])
            self.assertGreater(it.base_rate, 0)
            self.assertEqual(it.fuel_surcharge, 18.0)
            self.assertEqual(it.additional_fees.get("gst", {}).get("value"), 18.0)
            self.assertEqual(it.confidence_score, 97.9)
            self.assertFalse(it.needs_review)

    def test_04_exports_without_missing_columns(self):
        doc = RateCardDocument(
            id="test-excel-123",
            original_filename="sample_carrier_rate_card.xlsx",
            carrier_name=self.out.carrier_name,
            service_type=self.out.service_type,
            currency=self.out.currency,
            effective_date=self.out.effective_date,
            expiry_date=self.out.expiry_date,
            fuel_surcharge_percent=self.out.fuel_surcharge_percent,
            field_confidences=self.out.field_confidences,
            status="extracted"
        )

        db_items = [
            RateCardItem(
                document_id=doc.id,
                origin=it.origin,
                destination=it.destination,
                rate_type=it.rate_type,
                weight_min=it.weight_min,
                weight_max=it.weight_max,
                weight_unit=it.weight_unit,
                base_rate=it.base_rate,
                fuel_surcharge=it.fuel_surcharge,
                additional_fees=it.additional_fees,
                confidence_score=it.confidence_score,
                is_manually_edited=False,
                needs_review=it.needs_review
            )
            for it in self.out.items
        ]

        # CSV Export
        csv_str = ExportService.to_csv(doc, db_items)
        self.assertNotIn("Handling Fee", csv_str)
        self.assertNotIn("Min Charge", csv_str)
        self.assertIn("Base Rate (INR)", csv_str)
        self.assertIn("Fuel Surcharge (%)", csv_str)
        self.assertIn("GST (%)", csv_str)
        self.assertIn("=== ADDITIONAL CHARGES & ACCESSORIALS ===", csv_str)
        self.assertIn("COD Processing", csv_str)
        self.assertIn("₹50/shipment", csv_str)

        # Excel Export
        excel_bytes = ExportService.to_excel(doc, db_items)
        self.assertGreater(len(excel_bytes), 2000)

if __name__ == "__main__":
    unittest.main()
