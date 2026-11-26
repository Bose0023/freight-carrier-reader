import sys
from pathlib import Path

# Ensure backend directory is in sys.path
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from tests.test_helpers import IsolatedTestCase, SAMPLE_DOC_ID

class TestServiceEditing(IsolatedTestCase):
    def test_service_editing_flow(self):
        doc_id = SAMPLE_DOC_ID
        client = self.client

        # 1. Fetch document and find a rate row
        doc = client.get(f'/api/documents/{doc_id}').json()
        items = doc.get('items', [])
        self.assertGreater(len(items), 0)
        target = items[0]
        item_id = target['id']
        orig_service = target.get('rate_type') or target.get('service') or 'Air Express'
        orig_base_rate = target['base_rate']
        orig_dest = target['destination']

        # 2. Test editing service to "Surface Priority" via 'service' key
        resp1 = client.put(f'/api/documents/{doc_id}/items/{item_id}', json={'service': 'Surface Priority'})
        self.assertEqual(resp1.status_code, 200)
        u1 = resp1.json()
        self.assertEqual(u1.get('rate_type'), 'Surface Priority')
        self.assertEqual(u1.get('service'), 'Surface Priority')
        self.assertEqual(u1.get('base_rate'), orig_base_rate)
        self.assertEqual(u1.get('destination'), orig_dest)
        self.assertTrue(u1.get('is_manually_edited'))

        # 3. Test retrieving document and confirming persistence
        doc_after = client.get(f'/api/documents/{doc_id}').json()
        persisted_item = next(it for it in doc_after['items'] if it['id'] == item_id)
        self.assertEqual(persisted_item.get('rate_type'), 'Surface Priority')
        self.assertEqual(persisted_item.get('service'), 'Surface Priority')

        # 4. Test editing service via 'rate_type' key
        resp2 = client.put(f'/api/documents/{doc_id}/items/{item_id}', json={'rate_type': 'Express Freight'})
        self.assertEqual(resp2.status_code, 200)
        u2 = resp2.json()
        self.assertEqual(u2.get('rate_type'), 'Express Freight')
        self.assertEqual(u2.get('service'), 'Express Freight')

        # 5. Restore back to original service
        resp3 = client.put(f'/api/documents/{doc_id}/items/{item_id}', json={'service': orig_service})
        self.assertEqual(resp3.status_code, 200)
        u3 = resp3.json()
        self.assertEqual(u3.get('rate_type'), orig_service)
        self.assertEqual(u3.get('service'), orig_service)
        self.assertEqual(u3.get('base_rate'), orig_base_rate)

if __name__ == '__main__':
    import unittest
    unittest.main()
