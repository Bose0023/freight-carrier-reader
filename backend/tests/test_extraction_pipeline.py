import unittest
import os
import io
import openpyxl
from app.services.parsers.excel_parser import ExcelParser
from app.services.parsers.pdf_parser import PDFParser
from app.services.extractors.heuristic_extractor import HeuristicRateCardExtractor
from app.services.extractors.base import ExtractedRateItem

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class TestExtractionPipeline(unittest.TestCase):
    def setUp(self):
        self.extractor = HeuristicRateCardExtractor()

    def test_01_normal_xlsx_rate_table(self):
        """Scenario 1: Normal XLSX rate table with standard headers and rows."""
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["Carrier", "FastFreight Logistics"])
        ws.append(["Origin", "Destination", "Service", "Weight Slab", "Base Rate", "Fuel Surcharge", "GST"])
        ws.append(["Seattle", "Denver", "Ground Express", "0 - 10 kg", 45.50, "12%", "18%"])
        ws.append(["Seattle", "Portland", "Ground Express", "0 - 10 kg", 25.00, "12%", "18%"])
        ws.append(["Dallas", "Chicago", "Ground Express", "0 - 10 kg", 55.25, "12%", "18%"])

        buf = io.BytesIO()
        wb.save(buf)

        parsed = ExcelParser.parse(buf.getvalue())
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "excel")

        self.assertEqual(res.status, "Extracted")
        self.assertGreaterEqual(res.overall_confidence, 80.0)
        self.assertEqual(len(res.items), 3)

        first = res.items[0]
        self.assertEqual(first.origin, "Seattle")
        self.assertEqual(first.destination, "Denver")
        self.assertEqual(first.service, "Ground Express")
        self.assertEqual(first.base_rate, 45.50)
        self.assertEqual(first.fuel_surcharge, 12.0)
        self.assertEqual(first.gst, 18.0)
        self.assertEqual(first.extraction_status, "Extracted")

    def test_02_xlsx_with_metadata_above_rate_table_metroship(self):
        """Scenario 2: MetroShip rate card with metadata block above rate table."""
        sample_path = os.path.join(BASE_DIR, "uploads", "b7015b69-d5fe-4b87-a689-1e2b54e16c80_MetroShip_Logistics_Rate_Card.xlsx")
        self.assertTrue(os.path.exists(sample_path), f"Sample file not found: {sample_path}")

        parsed = ExcelParser.parse(sample_path)
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "excel")

        self.assertEqual(res.status, "Extracted")
        self.assertGreaterEqual(res.overall_confidence, 90.0)
        self.assertEqual(res.carrier_name, "MetroShip Logistics")
        self.assertEqual(res.service_type, "Surface Express")
        self.assertEqual(res.currency, "INR")
        self.assertEqual(res.fuel_surcharge_percent, 16.0)

        # MetroShip contains exactly 9 rate tiers
        self.assertEqual(len(res.items), 9)

        # Verify origins, destinations, slabs, rates
        origins = {it.origin for it in res.items}
        destinations = {it.destination for it in res.items}
        self.assertEqual(origins, {"Bhubaneswar"})
        self.assertEqual(destinations, {"Delhi", "Mumbai", "Kolkata"})

        # Check rates
        rates_map = {(it.destination, it.weight_slab): it.base_rate for it in res.items}
        self.assertEqual(rates_map[("Delhi", "0 - 0.5 kg")], 165.0)
        self.assertEqual(rates_map[("Delhi", "0.5 - 1 kg")], 195.0)
        self.assertEqual(rates_map[("Delhi", "1 - 2 kg")], 245.0)
        self.assertEqual(rates_map[("Mumbai", "0 - 0.5 kg")], 175.0)
        self.assertEqual(rates_map[("Kolkata", "0 - 0.5 kg")], 135.0)

        # Check accessorials preserved
        for it in res.items:
            self.assertIn("cod", it.additional_fees)
            self.assertIn("remote_area", it.additional_fees)
            self.assertIn("oda", it.additional_fees)
            self.assertEqual(it.service, "Surface Express")
            self.assertEqual(it.fuel_surcharge, 16.0)
            self.assertEqual(it.gst, 18.0)

    def test_03_xlsx_with_merged_and_repeated_cells(self):
        """Scenario 3: XLSX with blank/merged origin cells that require forward-filling."""
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["Carrier", "SpeedyHaul"])
        ws.append(["Origin", "Destination", "Service", "Weight Slab", "Base Rate"])
        # Row 1 has origin
        ws.append(["Atlanta", "Miami", "Road Fast", "0 - 5 kg", 32.0])
        # Rows 2 and 3 leave origin empty (simulating unmerged cells in repeated table)
        ws.append(["", "Orlando", "Road Fast", "0 - 5 kg", 28.0])
        ws.append(["", "Tampa", "Road Fast", "0 - 5 kg", 30.0])

        buf = io.BytesIO()
        wb.save(buf)

        parsed = ExcelParser.parse(buf.getvalue())
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "excel")

        self.assertEqual(len(res.items), 3)
        # All 3 must have "Atlanta" forward-filled
        for it in res.items:
            self.assertEqual(it.origin, "Atlanta")
            self.assertEqual(it.service, "Road Fast")
            self.assertEqual(it.extraction_status, "Extracted")

    def test_04_pdf_rate_card(self):
        """Scenario 4: PDF rate card extraction."""
        pdf_path = os.path.join(BASE_DIR, "samples", "sample_maersk_ocean.pdf")
        self.assertTrue(os.path.exists(pdf_path), f"PDF not found: {pdf_path}")

        parsed = PDFParser.parse(pdf_path)
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "pdf")

        self.assertEqual(res.status, "Extracted")
        self.assertGreaterEqual(len(res.items), 8)
        self.assertIn("Maersk", res.carrier_name)
        for it in res.items:
            self.assertTrue(len(it.origin) >= 3)
            self.assertTrue(len(it.destination) >= 3)
            self.assertGreater(it.base_rate, 0.0)

    def test_05_csv_rate_card_with_separate_weight_columns(self):
        """Scenario 5: CSV rate card with separate Weight Min and Weight Max columns."""
        csv_path = os.path.join(BASE_DIR, "samples", "sample_dhl_freight.csv")
        self.assertTrue(os.path.exists(csv_path), f"CSV not found: {csv_path}")

        parsed = ExcelParser.parse(csv_path)
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "csv")

        self.assertEqual(res.status, "Extracted")
        self.assertEqual(len(res.items), 10)
        self.assertIn("DHL", res.carrier_name)

        first = res.items[0]
        self.assertEqual(first.origin, "Frankfurt (DE)")
        self.assertEqual(first.destination, "Paris (FR)")
        self.assertEqual(first.weight_min, 0.0)
        self.assertEqual(first.weight_max, 100.0)
        self.assertEqual(first.weight_slab, "0 - 100 kg")
        self.assertEqual(first.base_rate, 85.50)

    def test_06_surcharge_rows_interspersed_inside_rate_table(self):
        """Scenario 6: Surcharge rows interspersed inside the rate table."""
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["Origin", "Destination", "Weight Slab", "Base Rate"])
        ws.append(["Boston", "New York", "0 - 5 kg", 25.0])
        # Surcharge rows placed inside table
        ws.append(["Fuel Surcharge", "15% of base freight", "", ""])
        ws.append(["GST", "18%", "", ""])
        ws.append(["Dimensional Divisor", "5000 cc/kg", "", ""])
        # Next rate rows
        ws.append(["Boston", "Philadelphia", "0 - 5 kg", 35.0])
        ws.append(["Boston", "Washington DC", "0 - 5 kg", 42.0])

        buf = io.BytesIO()
        wb.save(buf)

        parsed = ExcelParser.parse(buf.getvalue())
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "excel")

        # Must extract exactly 3 valid rate tiers, skipping the 3 metadata rows
        self.assertEqual(len(res.items), 3)
        destinations = [it.destination for it in res.items]
        self.assertEqual(destinations, ["New York", "Philadelphia", "Washington DC"])
        for it in res.items:
            self.assertNotIn("Fuel", it.origin)
            self.assertNotIn("GST", it.origin)

    def test_07_invalid_or_missing_rate_rows_skipped(self):
        """Scenario 7: Invalid or missing rate rows that must be skipped."""
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["Origin", "Destination", "Weight Slab", "Base Rate"])
        ws.append(["Houston", "Austin", "0 - 5 kg", 22.0])  # Valid
        ws.append(["Houston", "Dallas", "0 - 5 kg", "N/A"])  # Non-numeric rate
        ws.append(["Houston", "San Antonio", "0 - 5 kg", 0.0])  # Zero rate
        ws.append(["Houston", "El Paso", "0 - 5 kg", -15.0])  # Negative rate
        ws.append(["Houston", "unknown", "0 - 5 kg", 30.0])  # Invalid dest
        ws.append(["Houston", "Fort Worth", "0 - 5 kg", 28.0])  # Valid

        buf = io.BytesIO()
        wb.save(buf)

        parsed = ExcelParser.parse(buf.getvalue())
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "excel")

        # Only Houston -> Austin (22.0) and Houston -> Fort Worth (28.0) are valid
        self.assertEqual(len(res.items), 2)
        valid_destinations = [it.destination for it in res.items]
        self.assertEqual(valid_destinations, ["Austin", "Fort Worth"])

    def test_08_multiple_weight_slabs_matrix(self):
        """Scenario 8: Matrix table with multiple weight slab column headers (CargoLink)."""
        sample_path = os.path.join(BASE_DIR, "uploads", "10891676-8777-46c6-854d-a9c1080d0753_CargoLink_Surface_Tariff_2026.xlsx")
        self.assertTrue(os.path.exists(sample_path), f"Sample file not found: {sample_path}")

        parsed = ExcelParser.parse(sample_path)
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "excel")

        self.assertEqual(res.status, "Extracted")
        # 6 routes * 4 weight slabs = 24 tiers
        self.assertEqual(len(res.items), 24)
        for it in res.items:
            self.assertEqual(it.origin, "Odisha")
            self.assertIn(it.destination, ["Kolkata", "Delhi", "Mumbai", "Hyderabad", "Bengaluru", "Chennai"])
            self.assertIn(it.weight_slab, ["0 - 1 kg", "1 - 5 kg", "5 - 10 kg", "10 - 20 kg"])
            self.assertGreater(it.base_rate, 0.0)

    def test_09_multiple_origins_and_destinations(self):
        """Scenario 9: Multi-corridor rate table with multiple origins and destinations."""
        wb = openpyxl.Workbook()
        ws = wb.active
        ws.append(["Origin", "Destination", "Service", "Weight Slab", "Base Rate"])
        corridors = [
            ("Delhi", "Mumbai", "Express", "0 - 10 kg", 120.0),
            ("Delhi", "Chennai", "Express", "0 - 10 kg", 140.0),
            ("Mumbai", "Bengaluru", "Express", "0 - 10 kg", 110.0),
            ("Kolkata", "Hyderabad", "Express", "0 - 10 kg", 130.0),
            ("Pune", "Ahmedabad", "Express", "0 - 10 kg", 95.0),
        ]
        for orig, dest, srv, slab, rate in corridors:
            ws.append([orig, dest, srv, slab, rate])

        buf = io.BytesIO()
        wb.save(buf)

        parsed = ExcelParser.parse(buf.getvalue())
        res = self.extractor.extract(parsed["raw_text"], parsed["tables"], "excel")

        self.assertEqual(len(res.items), 5)
        self.assertEqual(res.status, "Extracted")
        extracted_pairs = [(it.origin, it.destination) for it in res.items]
        expected_pairs = [(c[0], c[1]) for c in corridors]
        self.assertEqual(extracted_pairs, expected_pairs)

    def test_10_no_rate_table_document(self):
        """Scenario 10: Document with no rate table. Must NOT invent rates, must report No Rate Tiers Detected with 0% confidence."""
        no_table_text = """
        GLOBAL LOGISTICS MASTER SERVICES AGREEMENT
        Carrier: Global Trans LLC
        Effective Date: 01-Jan-2026
        Expiry Date: 31-Dec-2026
        Currency: USD
        Terms and Conditions:
        1. All shipments are subject to individual spot booking quotations.
        2. No published rate schedule or tariff applies under this master contract.
        3. Payment terms net 30 days.
        """

        res = self.extractor.extract(no_table_text, [], "pdf")

        # Must NOT report "Extracted"
        self.assertEqual(res.status, "No Rate Tiers Detected")
        # Must NOT report false confidence
        self.assertEqual(res.overall_confidence, 0.0)
        # Must have 0 items
        self.assertEqual(len(res.items), 0)

if __name__ == "__main__":
    unittest.main()
