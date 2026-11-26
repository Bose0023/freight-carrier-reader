import sys
from pathlib import Path
from unittest.mock import patch

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from tests.test_helpers import IsolatedTestCase
from app.models import CalculationHistory

class TestCalculationHistory(IsolatedTestCase):
    def test_01_successful_calculation_creates_history(self):
        """Verify that a successful calculation saves record to calculation history."""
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
        calc_id = data.get('calculation_id')
        self.assertIsNotNone(calc_id)
        self.assertTrue(calc_id.startswith('CALC-'))

        # Fetch history list
        hist_res = client.get('/api/calculator/history')
        self.assertEqual(hist_res.status_code, 200)
        history = hist_res.json()
        self.assertIsInstance(history, list)
        self.assertEqual(len(history), 1)

        record = history[0]
        self.assertEqual(record['calculation_id'], calc_id)
        self.assertEqual(record['carrier'], "ExpressGo Logistics")
        self.assertEqual(record['origin'], "Bhubaneswar")
        self.assertEqual(record['destination'], "Delhi")
        self.assertEqual(record['service_level'], "Air Express")
        self.assertEqual(record['entered_weight'], 1.5)
        self.assertEqual(record['chargeable_weight'], 1.5)
        self.assertEqual(record['base_freight'], 690.0)
        self.assertEqual(record['final_freight'], 864.20)
        self.assertEqual(record['currency'], "INR")
        self.assertIn("sample_carrier_rate_card", record['document_name'])

    def test_02_invalid_calculation_does_not_create_history(self):
        """Verify that invalid calculation attempts (e.g. weight <= 0) do not create history."""
        client = self.client

        # History should be empty initially
        hist_before = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist_before), 0)

        # Invalid weight: 0
        payload_zero = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 0.0,
            "weight_unit": "kg"
        }
        res = client.post('/api/calculator/calculate', json=payload_zero)
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json()['success'])

        # Invalid weight: negative
        payload_neg = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": -2.5,
            "weight_unit": "kg"
        }
        res2 = client.post('/api/calculator/calculate', json=payload_neg)
        self.assertEqual(res2.status_code, 200)
        self.assertFalse(res2.json()['success'])

        # History must still be empty
        hist_after = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist_after), 0)

    def test_03_unsupported_route_does_not_create_history(self):
        """Verify that routes not supported by carrier do not create history."""
        client = self.client

        payload_unsupported = {
            "carrier": "ExpressGo Logistics",
            "origin": "Reykjavik",
            "destination": "Honolulu",
            "weight": 5.0,
            "weight_unit": "kg"
        }
        res = client.post('/api/calculator/calculate', json=payload_unsupported)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data['success'])
        self.assertEqual(data.get('error_type'), "NO_MATCHING_ROUTE")

        # History must remain empty
        hist = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist), 0)

    def test_04_weight_outside_tiers_does_not_create_history(self):
        """Verify that weights exceeding all available rate tiers do not create history."""
        client = self.client

        payload_heavy = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 99999.0,
            "weight_unit": "kg"
        }
        res = client.post('/api/calculator/calculate', json=payload_heavy)
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data['success'])
        self.assertEqual(data.get('error_type'), "WEIGHT_OUTSIDE_TIERS")

        hist = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist), 0)

    def test_05_history_list_endpoint(self):
        """Verify GET /api/calculator/history ordering, pagination, and fields."""
        client = self.client

        # Create 3 calculations
        weights = [0.4, 0.8, 1.5]
        for w in weights:
            payload = {
                "carrier": "ExpressGo Logistics",
                "origin": "Bhubaneswar",
                "destination": "Delhi",
                "weight": w,
                "weight_unit": "kg"
            }
            res = client.post('/api/calculator/calculate', json=payload)
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.json()['success'])

        # Fetch all
        all_hist = client.get('/api/calculator/history').json()
        self.assertEqual(len(all_hist), 3)

        # Newest calculation (weight 1.5) should be first
        self.assertEqual(all_hist[0]['entered_weight'], 1.5)
        self.assertEqual(all_hist[1]['entered_weight'], 0.8)
        self.assertEqual(all_hist[2]['entered_weight'], 0.4)

        # Test limit and offset
        page1 = client.get('/api/calculator/history?limit=2&offset=0').json()
        self.assertEqual(len(page1), 2)
        self.assertEqual(page1[0]['entered_weight'], 1.5)
        self.assertEqual(page1[1]['entered_weight'], 0.8)

        page2 = client.get('/api/calculator/history?limit=2&offset=2').json()
        self.assertEqual(len(page2), 1)
        self.assertEqual(page2[0]['entered_weight'], 0.4)

    def test_06_calculation_detail_endpoint(self):
        """Verify GET /api/calculator/history/{calculation_id} returns all details, 404 for invalid."""
        client = self.client

        payload = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "service": "Air Express",
            "weight": 0.3,
            "weight_unit": "kg",
            "length": 30.0,
            "width": 20.0,
            "height": 25.0,
            "dimension_unit": "cm",
            "quantity": 2
        }
        res = client.post('/api/calculator/calculate', json=payload)
        self.assertEqual(res.status_code, 200)
        calc_id = res.json()['calculation_id']

        # Get details by calculation_id
        detail_res = client.get(f'/api/calculator/history/{calc_id}')
        self.assertEqual(detail_res.status_code, 200)
        detail = detail_res.json()

        self.assertEqual(detail['calculation_id'], calc_id)
        self.assertEqual(detail['carrier'], "ExpressGo Logistics")
        self.assertEqual(detail['origin'], "Bhubaneswar")
        self.assertEqual(detail['destination'], "Delhi")
        self.assertEqual(detail['service_level'], "Air Express")
        self.assertEqual(detail['quantity'], 2)
        self.assertEqual(detail['entered_weight'], 0.3)
        self.assertEqual(detail['length'], 30.0)
        self.assertEqual(detail['width'], 20.0)
        self.assertEqual(detail['height'], 25.0)
        self.assertTrue(detail['is_volumetric'])
        self.assertEqual(detail['volumetric_weight'], 3.0)
        self.assertEqual(detail['chargeable_weight'], 3.0)
        self.assertIsNotNone(detail['dimensions'])
        self.assertIn("30", detail['dimensions'])
        self.assertIsNotNone(detail['base_freight'])
        self.assertIsNotNone(detail['fuel_surcharge'])
        self.assertIsNotNone(detail['taxable_amount'])
        self.assertIsNotNone(detail['final_freight'])
        self.assertEqual(detail['currency'], "INR")
        self.assertIsNotNone(detail['weight_slab'])
        self.assertIsNotNone(detail['document_name'])

        # Test 404 for non-existent ID
        not_found = client.get('/api/calculator/history/CALC-DOESNOTEXIST')
        self.assertEqual(not_found.status_code, 404)

    def test_07_multiple_calculations_and_unique_ids(self):
        """Verify that multiple calculations generate unique calculation IDs."""
        client = self.client

        created_ids = []
        for i in range(5):
            payload = {
                "carrier": "ExpressGo Logistics",
                "origin": "Bhubaneswar",
                "destination": "Delhi",
                "weight": 1.0 + (i * 0.2),
                "weight_unit": "kg"
            }
            res = client.post('/api/calculator/calculate', json=payload)
            self.assertEqual(res.status_code, 200)
            cid = res.json().get('calculation_id')
            self.assertIsNotNone(cid)
            created_ids.append(cid)

        # All 5 IDs must be unique
        self.assertEqual(len(created_ids), 5)
        self.assertEqual(len(set(created_ids)), 5)

        # All 5 should be present in history
        history = client.get('/api/calculator/history').json()
        self.assertEqual(len(history), 5)
        hist_ids = [h['calculation_id'] for h in history]
        for cid in created_ids:
            self.assertIn(cid, hist_ids)

    def test_08_history_save_failure_does_not_fail_calculation(self):
        """Verify that if saving to history raises an exception, the freight calculation still succeeds with warning."""
        client = self.client
        payload = {
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 1.5,
            "weight_unit": "kg"
        }

        # Mock db.add to simulate database save error during history creation
        with patch.object(CalculationHistory, '__init__', side_effect=RuntimeError("Simulated DB lock")):
            res = client.post('/api/calculator/calculate', json=payload)
            self.assertEqual(res.status_code, 200)
            data = res.json()
            # Calculation must STILL succeed
            self.assertTrue(data['success'])
            self.assertIsNotNone(data['breakdown'])
            self.assertEqual(data['breakdown']['base_freight'], 690.0)
            # Calculation ID should be None and non-blocking warning present
            self.assertIsNone(data.get('calculation_id'))
            self.assertFalse(data.get('history_saved'))
            self.assertIsNotNone(data.get('history_warning'))
            self.assertIn("Simulated DB lock", data['history_warning'])

    def test_09_clear_history_with_multiple_records(self):
        """Verify DELETE /api/calculator/history clears multiple records and returns correct count."""
        client = self.client

        # 1. Create multiple successful calculations
        weights = [0.5, 1.2, 2.5]
        for w in weights:
            res = client.post('/api/calculator/calculate', json={
                "carrier": "ExpressGo Logistics",
                "origin": "Bhubaneswar",
                "destination": "Delhi",
                "weight": w,
                "weight_unit": "kg"
            })
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.json()['success'])

        # 2. Confirm history contains them
        hist_before = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist_before), 3)

        # 3. Clear history
        del_res = client.delete('/api/calculator/history')
        self.assertEqual(del_res.status_code, 200)
        del_data = del_res.json()
        self.assertTrue(del_data.get('success'))
        self.assertEqual(del_data.get('deleted_count'), 3)

        # 4. Confirm history is now empty
        hist_after = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist_after), 0)

    def test_10_clear_history_when_already_empty(self):
        """Verify DELETE /api/calculator/history succeeds safely without error when already empty."""
        client = self.client

        # Ensure history is empty initially
        hist_before = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist_before), 0)

        # Call clear on empty history
        del_res = client.delete('/api/calculator/history')
        self.assertEqual(del_res.status_code, 200)
        del_data = del_res.json()
        self.assertTrue(del_data.get('success'))
        self.assertEqual(del_data.get('deleted_count'), 0)

        # Verify history remains empty
        hist_after = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist_after), 0)

    def test_11_clear_history_preserves_rate_cards_and_archive(self):
        """Verify that clearing calculation history preserves rate cards, archived items, and source metadata."""
        client = self.client

        # 1. Verify rate cards exist in archive
        docs_before = client.get('/api/documents').json()
        self.assertGreaterEqual(len(docs_before), 2)
        doc_count_before = len(docs_before)

        # Verify rate card items exist for SAMPLE_DOC_ID
        from tests.test_helpers import SAMPLE_DOC_ID
        doc_detail_before = client.get(f'/api/documents/{SAMPLE_DOC_ID}').json()
        items_count_before = len(doc_detail_before.get('items', []))
        self.assertGreater(items_count_before, 0)

        # 2. Perform a calculation to have history
        calc_res = client.post('/api/calculator/calculate', json={
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 1.5,
            "weight_unit": "kg"
        })
        self.assertEqual(calc_res.status_code, 200)
        self.assertEqual(len(client.get('/api/calculator/history').json()), 1)

        # 3. Clear history
        del_res = client.delete('/api/calculator/history')
        self.assertEqual(del_res.status_code, 200)

        # Confirm history is empty
        self.assertEqual(len(client.get('/api/calculator/history').json()), 0)

        # 4. Confirm rate cards still exist unchanged
        docs_after = client.get('/api/documents').json()
        self.assertEqual(len(docs_after), doc_count_before)

        # Confirm document detail and its extracted items are completely preserved
        doc_detail_after = client.get(f'/api/documents/{SAMPLE_DOC_ID}').json()
        self.assertEqual(len(doc_detail_after.get('items', [])), items_count_before)
        self.assertEqual(doc_detail_after['carrier_name'], doc_detail_before['carrier_name'])
        self.assertEqual(doc_detail_after['status'], doc_detail_before['status'])

        # Confirm metadata endpoint still serves active rate card data
        meta_res = client.get('/api/calculator/meta')
        self.assertEqual(meta_res.status_code, 200)
        carrier_names = [c['carrier_name'] for c in meta_res.json()['carriers']]
        self.assertIn("ExpressGo Logistics", carrier_names)

    def test_12_calculation_history_can_be_created_after_clearing(self):
        """Verify that after clearing history, new valid calculations are still successfully saved to history."""
        client = self.client

        # 1. Create a calculation and clear it
        client.post('/api/calculator/calculate', json={
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 1.0,
            "weight_unit": "kg"
        })
        del_res = client.delete('/api/calculator/history')
        self.assertEqual(del_res.status_code, 200)
        self.assertEqual(len(client.get('/api/calculator/history').json()), 0)

        # 2. Perform another valid calculation
        new_res = client.post('/api/calculator/calculate', json={
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Mumbai",
            "service": "Air Express",
            "weight": 3.0,
            "weight_unit": "kg"
        })
        self.assertEqual(new_res.status_code, 200)
        new_data = new_res.json()
        self.assertTrue(new_data['success'])
        new_calc_id = new_data.get('calculation_id')
        self.assertIsNotNone(new_calc_id)

        # 3. Confirm new calculation appears in history
        hist = client.get('/api/calculator/history').json()
        self.assertEqual(len(hist), 1)
        self.assertEqual(hist[0]['calculation_id'], new_calc_id)
        self.assertEqual(hist[0]['origin'], "Bhubaneswar")
        self.assertEqual(hist[0]['destination'], "Mumbai")
        self.assertEqual(hist[0]['entered_weight'], 3.0)

        # 4. Confirm new detail endpoint works
        detail_res = client.get(f'/api/calculator/history/{new_calc_id}')
        self.assertEqual(detail_res.status_code, 200)
        self.assertEqual(detail_res.json()['calculation_id'], new_calc_id)

    def test_13_cleared_calculation_detail_returns_404(self):
        """Verify that detail endpoint returns 404 for a calculation record that was cleared."""
        client = self.client

        # Create calculation
        res = client.post('/api/calculator/calculate', json={
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": 1.5,
            "weight_unit": "kg"
        })
        calc_id = res.json()['calculation_id']

        # Verify detail exists
        self.assertEqual(client.get(f'/api/calculator/history/{calc_id}').status_code, 200)

        # Clear history
        client.delete('/api/calculator/history')

        # Verify detail now returns 404
        self.assertEqual(client.get(f'/api/calculator/history/{calc_id}').status_code, 404)

    def test_14_invalid_calculations_still_not_saved_after_clearing(self):
        """Verify that invalid calculations do not create history after history was cleared."""
        client = self.client

        # Clear history
        client.delete('/api/calculator/history')

        # Invalid weight calculation
        res1 = client.post('/api/calculator/calculate', json={
            "carrier": "ExpressGo Logistics",
            "origin": "Bhubaneswar",
            "destination": "Delhi",
            "weight": -5.0,
            "weight_unit": "kg"
        })
        self.assertEqual(res1.status_code, 200)
        self.assertFalse(res1.json()['success'])

        # Unsupported route
        res2 = client.post('/api/calculator/calculate', json={
            "carrier": "ExpressGo Logistics",
            "origin": "NonExistentOrigin",
            "destination": "NonExistentDest",
            "weight": 2.0,
            "weight_unit": "kg"
        })
        self.assertEqual(res2.status_code, 200)
        self.assertFalse(res2.json()['success'])

        # History must still be empty
        self.assertEqual(len(client.get('/api/calculator/history').json()), 0)

