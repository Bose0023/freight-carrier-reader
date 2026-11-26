const API_BASE = '/api';

async function handleResponse(res) {
  if (!res.ok) {
    let errorDetail = 'An error occurred';
    try {
      const errJson = await res.json();
      errorDetail = errJson.detail || JSON.stringify(errJson);
    } catch {
      errorDetail = res.statusText;
    }
    throw new Error(errorDetail);
  }
  if (res.status === 204) {
    return null;
  }
  return res.json();
}

export const api = {
  // Document Operations
  async uploadDocument(file) {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/documents/upload`, {
      method: 'POST',
      body: formData,
    });
    return handleResponse(res);
  },

  async loadSample(sampleName) {
    const res = await fetch(`${API_BASE}/documents/load-sample/${sampleName}`, {
      method: 'POST',
    });
    return handleResponse(res);
  },

  async listDocuments(params = {}) {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.status) query.append('status', params.status);
    if (params.file_type) query.append('file_type', params.file_type);
    if (params.carrier) query.append('carrier', params.carrier);
    if (params.sort_by) query.append('sort_by', params.sort_by);
    if (params.limit) query.append('limit', params.limit);
    if (params.offset) query.append('offset', params.offset);

    const res = await fetch(`${API_BASE}/documents?${query.toString()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    return handleResponse(res);
  },

  async getDocument(docId) {
    const res = await fetch(`${API_BASE}/documents/${docId}`);
    return handleResponse(res);
  },

  async updateDocument(docId, updateData) {
    const res = await fetch(`${API_BASE}/documents/${docId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updateData),
    });
    return handleResponse(res);
  },

  async verifyDocument(docId) {
    const res = await fetch(`${API_BASE}/documents/${docId}/verify`, {
      method: 'POST',
    });
    return handleResponse(res);
  },

  async deleteDocument(docId) {
    const res = await fetch(`${API_BASE}/documents/${docId}`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  async clearArchive() {
    const res = await fetch(`${API_BASE}/documents/clear`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  // Extraction Operations
  async triggerExtraction(docId, provider = null, forceReextract = false) {
    const res = await fetch(`${API_BASE}/extraction/${docId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: provider,
        force_reextract: forceReextract,
      }),
    });
    return handleResponse(res);
  },

  // Rate Item Operations
  async addItem(docId, itemData) {
    const res = await fetch(`${API_BASE}/documents/${docId}/items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(itemData),
    });
    return handleResponse(res);
  },

  async updateItem(docId, itemId, itemData) {
    const res = await fetch(`${API_BASE}/documents/${docId}/items/${itemId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(itemData),
    });
    return handleResponse(res);
  },

  async deleteItem(docId, itemId) {
    const res = await fetch(`${API_BASE}/documents/${docId}/items/${itemId}`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  // Analytics & Dashboard
  async getDashboardAnalytics() {
    const res = await fetch(`${API_BASE}/analytics/dashboard`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    return handleResponse(res);
  },

  async getHealth() {
    const res = await fetch(`${API_BASE}/health`);
    return handleResponse(res);
  },

  // Settings
  async getSettings() {
    const res = await fetch(`${API_BASE}/settings`);
    return handleResponse(res);
  },

  async updateSettings(settingsData) {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settingsData),
    });
    return handleResponse(res);
  },

  async testConnection(provider, apiKey) {
    const res = await fetch(`${API_BASE}/settings/test-connection?provider=${encodeURIComponent(provider)}&api_key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
    });
    return handleResponse(res);
  },

  // Rate Calculator Operations
  async getCalculatorMeta() {
    const res = await fetch(`${API_BASE}/calculator/meta`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    return handleResponse(res);
  },

  async calculateRate(calculationData) {
    const res = await fetch(`${API_BASE}/calculator/calculate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(calculationData),
    });
    return handleResponse(res);
  },

  async getCalculationHistory(params = {}) {
    const query = new URLSearchParams();
    if (params.limit) query.append('limit', params.limit);
    if (params.offset) query.append('offset', params.offset);

    const res = await fetch(`${API_BASE}/calculator/history?${query.toString()}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    return handleResponse(res);
  },

  async getCalculationHistoryItem(calculationId) {
    const res = await fetch(`${API_BASE}/calculator/history/${encodeURIComponent(calculationId)}`, {
      cache: 'no-store',
      headers: { 'Cache-Control': 'no-cache' },
    });
    return handleResponse(res);
  },

  async clearCalculationHistory() {
    const res = await fetch(`${API_BASE}/calculator/history`, {
      method: 'DELETE',
    });
    return handleResponse(res);
  },

  // Export URLs
  getExportExcelUrl(docId) {
    return `${API_BASE}/documents/${docId}/export/excel`;
  },

  getExportCsvUrl(docId) {
    return `${API_BASE}/documents/${docId}/export/csv`;
  },

  getExportJsonUrl(docId) {
    return `${API_BASE}/documents/${docId}/export/json`;
  },
};
