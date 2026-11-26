import sys
from pathlib import Path

# Ensure backend directory is in sys.path
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from tests.test_helpers import IsolatedTestCase, SAMPLE_DOC_ID

class TestWeightSlabEditing(IsolatedTestCase):
    def test_weight_slab_editing_flow(self):
        doc_id = SAMPLE_DOC_ID
        client = self.client

        # 1. Fetch document and find a 2 - 5 kg row
        doc = client.get(f'/api/documents/{doc_id}').json()
        items = doc.get('items', [])
        target = None
        for it in items:
            if it.get('weight_min') == 2.0 and it.get('weight_max') == 5.0:
                target = it
                break
        if not target:
            target = items[3]

        item_id = target['id']
        orig_base_rate = target['base_rate']
        orig_dest = target['destination']

        # 2. Test editing lower bound (min_weight: 1.5)
        resp1 = client.put(f'/api/documents/{doc_id}/items/{item_id}', json={'min_weight': 1.5})
        self.assertEqual(resp1.status_code, 200)
        u1 = resp1.json()
        self.assertEqual(u1.get('min_weight'), 1.5)
        self.assertEqual(u1.get('weight_min'), 1.5)
        self.assertEqual(u1.get('weight_max'), target.get('weight_max'))
        self.assertEqual(u1.get('base_rate'), orig_base_rate)
        self.assertEqual(u1.get('destination'), orig_dest)
        self.assertTrue(u1.get('is_manually_edited'))

        # 3. Test editing upper bound (max_weight: 7.0)
        resp2 = client.put(f'/api/documents/{doc_id}/items/{item_id}', json={'max_weight': 7.0})
        self.assertEqual(resp2.status_code, 200)
        u2 = resp2.json()
        self.assertEqual(u2.get('min_weight'), 1.5)
        self.assertEqual(u2.get('weight_min'), 1.5)
        self.assertEqual(u2.get('max_weight'), 7.0)
        self.assertEqual(u2.get('weight_max'), 7.0)
        self.assertEqual(u2.get('base_rate'), orig_base_rate)

        # 4. Test restoring back to 2.0 - 5.0
        resp3 = client.put(f'/api/documents/{doc_id}/items/{item_id}', json={'min_weight': 2.0, 'max_weight': 5.0})
        self.assertEqual(resp3.status_code, 200)
        u3 = resp3.json()
        self.assertEqual(u3.get('weight_min'), 2.0)
        self.assertEqual(u3.get('weight_max'), 5.0)
        self.assertEqual(u3.get('min_weight'), 2.0)
        self.assertEqual(u3.get('max_weight'), 5.0)
        self.assertEqual(u3.get('base_rate'), orig_base_rate)

if __name__ == '__main__':
    import unittest
    unittest.main()
