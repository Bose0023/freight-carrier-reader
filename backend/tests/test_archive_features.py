import io
import sys
from pathlib import Path

# Ensure backend directory is in sys.path
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from tests.test_helpers import IsolatedTestCase

class TestArchiveFeatures(IsolatedTestCase):
    def test_archive_listing_filtering_and_sorting(self):
        client = self.client

        # 1. Fetch all documents
        res_all = client.get('/api/documents?limit=100')
        self.assertEqual(res_all.status_code, 200)
        docs = res_all.json()
        self.assertIsInstance(docs, list)
        self.assertGreater(len(docs), 0)

        # 2. Test search filter (search for 'ExpressGo' or 'sample')
        res_search = client.get('/api/documents?search=ExpressGo')
        self.assertEqual(res_search.status_code, 200)
        search_results = res_search.json()
        self.assertGreater(len(search_results), 0)
        for d in search_results:
            match = (
                'expressgo' in (d.get('carrier_name') or '').lower() or
                'expressgo' in (d.get('original_filename') or '').lower() or
                'expressgo' in (d.get('service_type') or '').lower()
            )
            self.assertTrue(match)

        # 3. Test sorting (newest vs oldest)
        res_newest = client.get('/api/documents?sort_by=newest').json()
        res_oldest = client.get('/api/documents?sort_by=oldest').json()
        if len(res_newest) > 1 and len(res_oldest) > 1:
            self.assertNotEqual(res_newest[0]['id'], res_oldest[0]['id'])

        # 4. Test duplicate upload prevention
        # Create dummy CSV file content
        csv_content = b"Origin,Destination,Service,Weight Slab,Base Rate\nDEL,BOM,Air Express,0 - 5 kg,500\n"
        files = {'file': ('archive_dup_test.csv', io.BytesIO(csv_content), 'text/csv')}

        # First upload
        upload1 = client.post('/api/documents/upload', files=files)
        self.assertEqual(upload1.status_code, 201)
        doc1 = upload1.json()
        doc1_id = doc1['id']

        # Duplicate upload of exact same file content & filename
        files2 = {'file': ('archive_dup_test.csv', io.BytesIO(csv_content), 'text/csv')}
        upload2 = client.post('/api/documents/upload', files=files2)
        self.assertEqual(upload2.status_code, 201)
        doc2 = upload2.json()

        # Verify that duplicate prevention returned the existing record
        self.assertEqual(doc1_id, doc2['id'], "Duplicate upload should return existing document record")

        # Clean up test document
        del_res = client.delete(f'/api/documents/{doc1_id}')
        self.assertEqual(del_res.status_code, 204)

        # Verify it is deleted
        get_res = client.get(f'/api/documents/{doc1_id}')
        self.assertEqual(get_res.status_code, 404)

    def test_clear_archive_endpoint(self):
        client = self.client

        # 1. Ensure at least one document is present
        csv_content = b"Origin,Destination,Service,Weight Slab,Base Rate\nNYC,LAX,Ground,1 - 10 kg,120\n"
        upload = client.post('/api/documents/upload', files={'file': ('clear_test.csv', io.BytesIO(csv_content), 'text/csv')})
        self.assertEqual(upload.status_code, 201)

        # 2. Call clear archive endpoint
        res = client.delete('/api/documents/clear')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertIn("Archive cleared successfully", data.get("message", ""))
        self.assertGreaterEqual(data.get("deleted_count", 0), 1)

        # 3. Verify archive is now empty
        res_empty = client.get('/api/documents')
        self.assertEqual(res_empty.status_code, 200)
        docs = res_empty.json()
        self.assertEqual(len(docs), 0)

        # 4. Verify settings still exist and are untouched
        settings_res = client.get('/api/settings')
        self.assertEqual(settings_res.status_code, 200)

        # 5. Verify sample files still exist on disk
        from app.config import settings
        self.assertTrue(settings.SAMPLES_DIR.exists())

if __name__ == '__main__':
    import unittest
    unittest.main()
