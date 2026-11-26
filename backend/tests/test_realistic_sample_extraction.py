import sys
import unittest
from pathlib import Path

# Ensure UTF-8 stdout on Windows
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from app.services.parsers.pdf_parser import PDFParser
from app.services.extractors.heuristic_extractor import HeuristicRateCardExtractor
from app.models import RateCardDocument, RateCardItem
from app.services.export_service import ExportService

SAMPLE_PATH = Path("uploads/835907f9-c316-4568-b4fe-afa3a32d0b37_realistic_sample_carrier_rate_card.pdf")

class TestRealisticSampleExtraction(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert SAMPLE_PATH.exists(), f"Sample file not found at {SAMPLE_PATH}"
        parsed = PDFParser.parse(SAMPLE_PATH)
        extractor = HeuristicRateCardExtractor(confidence_threshold=80.0)
        cls.out = extractor.extract(parsed["raw_text"], parsed["tables"], "pdf")

    def test_01_carrier_and_header_metadata(self):
        self.assertEqual(self.out.carrier_name, "Nexus Freight & Express")
        self.assertIn("Domestic Surface & Air Express", self.out.service_type)
        self.assertEqual(self.out.currency, "INR")
        self.assertEqual(self.out.effective_date, "01-Apr-2026")
        self.assertEqual(self.out.expiry_date, "31-Mar-2027")
        self.assertEqual(self.out.fuel_surcharge_percent, 18.0)
        self.assertEqual(self.out.handling_fee, 75.0)
        self.assertGreaterEqual(self.out.overall_confidence, 90.0)

    def test_02_surcharges_and_additional_charges_section(self):
        surcharges = self.out.field_confidences.get("surcharges", {})
        self.assertTrue(bool(surcharges), "Surcharges dictionary should not be empty")

        # 1. Fuel Surcharge
        fsc = surcharges.get("fuel_surcharge")
        self.assertIsNotNone(fsc)
        self.assertEqual(fsc["value"], 18.0)
        self.assertEqual(fsc["unit"], "%")
        self.assertIn("Base freight", fsc["basis"])

        # 2. GST
        gst = surcharges.get("gst")
        self.assertIsNotNone(gst)
        self.assertEqual(gst["value"], 18.0)
        self.assertEqual(gst["unit"], "%")
        self.assertIn("Taxable value", gst["basis"])

        # 3. Remote Area
        rem = surcharges.get("remote_area")
        self.assertIsNotNone(rem)
        self.assertEqual(rem["value"], 250.0)
        self.assertEqual(rem["unit"], "INR")

        # 4. Residential Delivery
        res = surcharges.get("residential_delivery")
        self.assertIsNotNone(res)
        self.assertEqual(res["value"], 100.0)
        self.assertEqual(res["unit"], "INR")

        # 5. ODA / Extended Area
        oda = surcharges.get("oda_extended_area")
        self.assertIsNotNone(oda)
        self.assertEqual(oda["value"], 150.0)
        self.assertEqual(oda["unit"], "INR")

        # 6. Additional Handling
        hnd = surcharges.get("additional_handling")
        self.assertIsNotNone(hnd)
        self.assertEqual(hnd["value"], 75.0)
        self.assertEqual(hnd["unit"], "INR")

        # 7. COD Processing
        cod = surcharges.get("cod_processing")
        self.assertIsNotNone(cod)
        self.assertEqual(cod["value"], 50.0)
        self.assertEqual(cod["unit"], "INR")

        # 8. Insurance / Risk Cover
        ins = surcharges.get("insurance")
        self.assertIsNotNone(ins)
        self.assertEqual(ins["value"], 0.25)
        self.assertEqual(ins["unit"], "%")
        self.assertEqual(ins["minimum"], 100.0)

    def test_03_rate_items_global_surcharge_association(self):
        items = self.out.items
        self.assertEqual(len(items), 42, f"Expected 42 matrix items, got {len(items)}")

        # 1. East -> North Air Express rows (all 6 slabs)
        en_air_items = [it for it in items if it.origin == "East" and it.destination == "North" and "Air" in it.rate_type]
        self.assertEqual(len(en_air_items), 6)
        for it in en_air_items:
            self.assertEqual(it.fuel_surcharge, 18.0, "East -> North FSC should be 18.0%, not None")
            self.assertEqual(it.additional_fees.get("gst", {}).get("value"), 18.0)
            self.assertEqual(it.additional_fees.get("gst_percent"), 18.0)
            self.assertGreater(it.confidence_score, 90.0)

        # 2. East -> West Air Express rows
        ew_air_items = [it for it in items if it.origin == "East" and it.destination == "West" and "Air" in it.rate_type]
        self.assertEqual(len(ew_air_items), 6)
        for it in ew_air_items:
            self.assertEqual(it.fuel_surcharge, 18.0)

        # 3. East -> South Air Express rows
        es_air_items = [it for it in items if it.origin == "East" and it.destination == "South" and "Air" in it.rate_type]
        self.assertEqual(len(es_air_items), 6)
        for it in es_air_items:
            self.assertEqual(it.fuel_surcharge, 18.0)

        # 4. Surface rows (East->East, East->North, East->West, East->South)
        surface_items = [it for it in items if it.rate_type == "Surface"]
        self.assertEqual(len(surface_items), 24)
        for it in surface_items:
            self.assertEqual(it.fuel_surcharge, 18.0)
            self.assertEqual(it.additional_fees.get("gst_percent"), 18.0)

    def test_04_dynamic_confidence_and_review_flags(self):
        for it in self.out.items:
            self.assertNotEqual(it.confidence_score, 92.0, "Confidence score should not be statically 92.0")
            self.assertGreaterEqual(it.confidence_score, 95.0)
            self.assertFalse(it.needs_review)

    def test_05_export_formats_contain_fsc_and_gst(self):
        doc = RateCardDocument(
            id="test-doc-123",
            original_filename="realistic_sample_carrier_rate_card.pdf",
            carrier_name=self.out.carrier_name,
            service_type=self.out.service_type,
            currency=self.out.currency,
            effective_date=self.out.effective_date,
            expiry_date=self.out.expiry_date,
            fuel_surcharge_percent=self.out.fuel_surcharge_percent,
            handling_fee=self.out.handling_fee,
            minimum_charge=self.out.minimum_charge,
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
                handling_fee=it.handling_fee,
                minimum_charge=it.minimum_charge,
                additional_fees=it.additional_fees,
                confidence_score=it.confidence_score,
                is_manually_edited=False,
                needs_review=it.needs_review
            )
            for it in self.out.items
        ]

        csv_str = ExportService.to_csv(doc, db_items)
        self.assertIn("Fuel Surcharge (%)", csv_str)
        self.assertIn("GST (%)", csv_str)
        self.assertIn("18.0%", csv_str)

        excel_bytes = ExportService.to_excel(doc, db_items)
        self.assertGreater(len(excel_bytes), 2000)

if __name__ == "__main__":
    unittest.main()
