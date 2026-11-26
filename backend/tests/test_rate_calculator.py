import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from tests.test_helpers import IsolatedTestCase, SAMPLE_DOC_ID
from app.models import RateCardDocument, RateCardItem

class TestRateCalculator(IsolatedTestCase):
    def test_01_get_calculator_meta(self):
        """Verify GET /api/calculator/meta returns carriers and real extracted metadata."""
        client = self.client
        res = client.get('/api/calculator/meta')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn('carriers', data)
        self.assertIsInstance(data['carriers'], list)

        carrier_names = [c['carrier_name'] for c in data['carriers']]
        self.assertIn('ExpressGo Logistics', carrier_names)
        self.assertIn('FedEx', carrier_names)

        express_meta = next(c for c in data['carriers'] if c['carrier_name'] == 'ExpressGo Logistics')
        self.assertIn('Air Express', express_meta['services'])
        self.assertIn('Bhubaneswar', express_meta['origins'])
        self.assertIn('Delhi', express_meta['destinations'])
        self.assertIn('INR', express_meta['currencies'])

    def test_02_successful_flat_calculation(self):
        """Test calculation with flat rate tier, real fuel surcharge and handling fee."""
        client = self.client
        payload = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "service": "Air Express",
            "weight": 1.5,
            "weight_unit": "kg",
            "quantity": 1
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()

        self.assertTrue(data['success'])
        self.assertIsNone(data.get('error_type'))

        # Check breakdown
        breakdown = data['breakdown']
        # Tier 1.0 - 2.0 kg has base_rate = 690.0
        self.assertEqual(breakdown['base_freight'], 690.0)
        # Fuel surcharge = 18.0% of 690 = 124.20
        self.assertEqual(breakdown['fuel_surcharge'], 124.20)
        self.assertEqual(breakdown['fuel_surcharge_percent'], 18.0)
        # Handling fee = 50.0
        self.assertEqual(breakdown['additional_charges'], 50.0)
        # Taxable amount = 690 + 124.20 + 50.0 = 864.20
        self.assertEqual(breakdown['taxable_amount'], 864.20)
        # GST not specified in doc1
        self.assertIsNone(breakdown['gst'])
        self.assertEqual(breakdown['gst_display'], "Not specified")
        # Final freight = 864.20
        self.assertEqual(breakdown['final_freight'], 864.20)

        # Check source info
        source = data['source']
        self.assertEqual(source['carrier_name'], "ExpressGo Logistics")
        self.assertEqual(source['service'], "Air Express")
        self.assertEqual(source['chargeable_weight'], 1.5)
        self.assertFalse(source['is_volumetric'])
        self.assertFalse(source['minimum_charge_applied'])

    def test_03_volumetric_weight_calculation(self):
        """Test volumetric chargeable weight override when dimensional weight exceeds actual weight."""
        client = self.client
        # Actual weight is 0.3 kg (tier 0-0.5 kg rate is 410.0)
        # Dimensions: 30 x 20 x 25 cm = 15000 cc / 5000 = 3.0 kg (tier 2-5 kg rate is 980.0)
        payload = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 0.3,
            "weight_unit": "kg",
            "length": 30.0,
            "width": 20.0,
            "height": 25.0,
            "dimension_unit": "cm"
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()

        self.assertTrue(data['success'])
        source = data['source']
        self.assertTrue(source['is_volumetric'])
        self.assertEqual(source['volumetric_weight'], 3.0)
        self.assertEqual(source['chargeable_weight'], 3.0)

        # Matched tier should be 2.0 - 5.0 kg with base_rate = 980.0
        breakdown = data['breakdown']
        self.assertEqual(breakdown['base_freight'], 980.0)

    def test_04_minimum_charge_enforcement(self):
        """Test that minimum charge is applied if calculated freight is lower than minimum charge."""
        db = self.session_factory()
        try:
            # Add a doc with minimum_charge = 500.0, base rate = 200.0
            doc = RateCardDocument(
                id="min-charge-test-doc",
                filename="test_min_charge.csv",
                original_filename="test_min_charge.csv",
                file_path="uploads/test_min_charge.csv",
                file_type="csv",
                status="extracted",
                carrier_name="MinChargeCarrier",
                service_type="Standard",
                currency="USD",
                minimum_charge=500.0
            )
            item = RateCardItem(
                id="min-charge-test-item",
                document_id="min-charge-test-doc",
                origin="CityA",
                destination="CityB",
                weight_min=0.0,
                weight_max=10.0,
                weight_unit="kg",
                base_rate=200.0,
                rate_type="flat",
                currency="USD"
            )
            db.add(doc)
            db.add(item)
            db.commit()
        finally:
            db.close()

        client = self.client
        payload = {
            "carrier": "MinChargeCarrier",
            "origin": "CityA",
            "destination": "CityB",
            "weight": 5.0,
            "weight_unit": "kg"
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()

        self.assertTrue(data['success'])
        self.assertEqual(data['breakdown']['base_freight'], 500.0)
        self.assertTrue(data['source']['minimum_charge_applied'])
        self.assertEqual(data['source']['minimum_charge'], 500.0)

    def test_05_per_kg_rate_calculation(self):
        """Test calculation with per_kg rate type multiplied by chargeable weight and quantity."""
        db = self.session_factory()
        try:
            doc = RateCardDocument(
                id="per-kg-test-doc",
                filename="test_per_kg.csv",
                original_filename="test_per_kg.csv",
                file_path="uploads/test_per_kg.csv",
                file_type="csv",
                status="extracted",
                carrier_name="PerKgCarrier",
                service_type="Freight",
                currency="USD",
                fuel_surcharge_percent=10.0
            )
            item = RateCardItem(
                id="per-kg-test-item",
                document_id="per-kg-test-doc",
                origin="Chicago",
                destination="Dallas",
                weight_min=10.0,
                weight_max=100.0,
                weight_unit="kg",
                base_rate=3.50,
                rate_type="per_kg",
                currency="USD",
                gst=18.0
            )
            db.add(doc)
            db.add(item)
            db.commit()
        finally:
            db.close()

        client = self.client
        payload = {
            "carrier": "PerKgCarrier",
            "origin": "Chicago",
            "destination": "Dallas",
            "weight": 20.0,
            "weight_unit": "kg",
            "quantity": 2
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()

        self.assertTrue(data['success'])
        # base_freight = 3.50 * 20.0 * 2 = 140.0
        self.assertEqual(data['breakdown']['base_freight'], 140.0)
        # fuel = 10% of 140 = 14.0
        self.assertEqual(data['breakdown']['fuel_surcharge'], 14.0)
        # taxable = 140 + 14 = 154.0
        self.assertEqual(data['breakdown']['taxable_amount'], 154.0)
        # gst = 18% of 154.0 = 27.72
        self.assertEqual(data['breakdown']['gst'], 27.72)
        # final = 154.0 + 27.72 = 181.72
        self.assertEqual(data['breakdown']['final_freight'], 181.72)

    def test_06_carrier_not_found(self):
        """Test response when carrier does not exist in rate cards."""
        client = self.client
        payload = {
            "carrier": "Unknown Express 999",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 2.0
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data['success'])
        self.assertEqual(data['error_type'], "NO_RATE_CARD")
        self.assertIn("No rate card available", data['message'])

    def test_07_route_not_found(self):
        """Test response when origin or destination is unserved by carrier."""
        client = self.client
        payload = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Tokyo",
            "weight": 2.0
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data['success'])
        self.assertEqual(data['error_type'], "NO_MATCHING_ROUTE")
        self.assertIn("No matching origin/destination rule found", data['message'])

    def test_08_service_mismatch(self):
        """Test response when service does not match available carrier services."""
        client = self.client
        payload = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "service": "NonExistentService",
            "weight": 2.0
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data['success'])
        self.assertEqual(data['error_type'], "NO_MATCHING_SERVICE")
        self.assertIn("No matching service", data['message'])
        self.assertIn("Air Express", data['message'])

    def test_09_weight_outside_tiers(self):
        """Test response when weight exceeds max tier bound."""
        client = self.client
        payload = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 100.0,  # Max available tier is 5.0 kg
            "weight_unit": "kg"
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data['success'])
        self.assertEqual(data['error_type'], "WEIGHT_OUTSIDE_TIERS")
        self.assertIn("exceeds the available tiers", data['message'])

    def test_10_invalid_inputs(self):
        """Test response when weight is negative or zero."""
        client = self.client
        payload = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": -5.0
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data['success'])
        self.assertEqual(data['error_type'], "INVALID_INPUT")
        self.assertIn("greater than 0", data['message'])

    def test_11_zero_invented_surcharges(self):
        """Verify that when surcharges or GST are absent in the rate card, they are None, not invented."""
        db = self.session_factory()
        try:
            doc = RateCardDocument(
                id="no-surcharge-doc",
                filename="no_surcharges.csv",
                original_filename="no_surcharges.csv",
                file_path="uploads/no_surcharges.csv",
                file_type="csv",
                status="extracted",
                carrier_name="CleanRateCarrier",
                service_type="Basic",
                currency="EUR",
                fuel_surcharge_percent=None,
                handling_fee=None,
                minimum_charge=None
            )
            item = RateCardItem(
                id="no-surcharge-item",
                document_id="no-surcharge-doc",
                origin="Berlin",
                destination="Munich",
                weight_min=0.0,
                weight_max=50.0,
                weight_unit="kg",
                base_rate=75.0,
                rate_type="flat",
                currency="EUR",
                fuel_surcharge=None,
                gst=None,
                handling_fee=None,
                additional_fees=None
            )
            db.add(doc)
            db.add(item)
            db.commit()
        finally:
            db.close()

        client = self.client
        payload = {
            "carrier": "CleanRateCarrier",
            "origin": "Berlin",
            "destination": "Munich",
            "weight": 10.0
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.json()

        self.assertTrue(data['success'])
        bd = data['breakdown']
        self.assertEqual(bd['base_freight'], 75.0)
        self.assertIsNone(bd['fuel_surcharge'])
        self.assertEqual(bd['fuel_surcharge_display'], "Not specified")
        self.assertIsNone(bd['additional_charges'])
        self.assertEqual(bd['additional_charges_display'], "Not specified")
        self.assertEqual(bd['taxable_amount'], 75.0)
        self.assertIsNone(bd['gst'])
        self.assertEqual(bd['gst_display'], "Not specified")
        self.assertEqual(bd['final_freight'], 75.0)
