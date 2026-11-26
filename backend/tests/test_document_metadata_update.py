import sys
from pathlib import Path

# Ensure backend directory is in sys.path
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from tests.test_helpers import IsolatedTestCase, SAMPLE_DOC_ID

class TestDocumentMetadataUpdate(IsolatedTestCase):
    def test_document_metadata_update_and_validity_dates(self):
        doc_id = SAMPLE_DOC_ID
        client = self.client

        # 1. Fetch current document
        resp = client.get(f'/api/documents/{doc_id}')
        self.assertEqual(resp.status_code, 200)
        orig = resp.json()

        # 2. Update with validity_start and validity_end
        update_payload = {
            'carrier_name': 'ExpressGo Logistics International',
            'service_type': 'Air Express Premium',
            'currency': 'INR',
            'validity_start': '2026-04-01',
            'validity_end': '2027-03-31',
            'fuel_surcharge_percent': 18.5,
            'minimum_charge': 250.0,
            'handling_fee': 50.0,
            'dimensional_factor': '5000 cc/kg'
        }
        put_resp = client.put(f'/api/documents/{doc_id}', json=update_payload)
        self.assertEqual(put_resp.status_code, 200)
        updated = put_resp.json()

        self.assertEqual(updated.get('carrier_name'), 'ExpressGo Logistics International')
        self.assertEqual(updated.get('service_type'), 'Air Express Premium')
        self.assertEqual(updated.get('effective_date'), '2026-04-01')
        self.assertEqual(updated.get('expiry_date'), '2027-03-31')
        self.assertEqual(updated.get('validity_start'), '2026-04-01')
        self.assertEqual(updated.get('validity_end'), '2027-03-31')
        self.assertEqual(updated.get('fuel_surcharge_percent'), 18.5)
        self.assertEqual(updated.get('minimum_charge'), 250.0)
        self.assertEqual(updated.get('handling_fee'), 50.0)

        # 3. Restore original metadata
        restore_payload = {
            'carrier_name': orig.get('carrier_name'),
            'service_type': orig.get('service_type'),
            'currency': orig.get('currency'),
            'effective_date': orig.get('effective_date'),
            'expiry_date': orig.get('expiry_date'),
            'fuel_surcharge_percent': orig.get('fuel_surcharge_percent'),
            'minimum_charge': orig.get('minimum_charge'),
            'handling_fee': orig.get('handling_fee'),
            'dimensional_factor': orig.get('dimensional_factor')
        }
        client.put(f'/api/documents/{doc_id}', json=restore_payload)

if __name__ == '__main__':
    import unittest
    unittest.main()
