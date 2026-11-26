# RatePilot AI — Carrier Rate Card Extraction SaaS

A modern, production-ready, AI-powered Freight Carrier Rate Card Extraction SaaS built with **Python FastAPI** and **React + Vite**.

RatePilot AI automatically extracts carrier names, service levels, origin-destination matrices, weight break slabs, base rates, currencies, fuel surcharges (FSC), handling fees, minimum charges, effective dates, and dimensional factors from complex PDF, Excel, CSV, and image documents. Extracted rates are displayed in a clean, interactive editable table with per-field confidence scoring, manual review flagging, and instant export to Excel (.xlsx) and CSV.

---

## 🌟 Key Features

- **Multi-Format Ingestion**: Supports PDF (`.pdf`), Excel (`.xlsx`, `.xls`), CSV (`.csv`), and Scanned Images (`.png`, `.jpg`).
- **Multi-Modal Modular Extraction**:
  - **Built-in Intelligent Parser**: Domain-trained rule engine parsing tabular grids and weight matrix breaks with zero external API key requirements.
  - **Google Gemini & OpenAI Integration**: Configurable LLM extractor for unstructured contracts.
  - **Graceful Fallback**: Auto-falls back to heuristic parsing if external APIs are unavailable.
- **Confidence Scoring & Flagging**:
  - Mathematical confidence scoring per field and row (0–100%).
  - Configurable threshold (default 80%) highlighting low-confidence values in amber/red for manual verification.
- **Interactive Editable Table**:
  - Click-to-edit inline cell editing with auto-save.
  - Add new rate tier rows and delete rows.
  - Filter by *"Needs Review (< 80%)"*, *"High Confidence"*, or search lanes.
  - Document Inspector tab to cross-examine extracted rates with source OCR text.
- **One-Click Exports**:
  - Export to professionally styled **Excel (.xlsx)** with highlighted metadata cards and color-coded review flags.
  - Export to standard **CSV (.csv)**.
  - Export to structured **JSON (.json)**.
- **Modern Logistics Dashboard**:
  - Real-time KPIs: Processed Rate Cards, Extracted Tiers, Average Confidence %, Pending Reviews.
  - Carrier volume distribution breakdown.
  - Instant 1-Click sample rate card loaders (FedEx, DHL, Maersk, UPS).
- **Rate Card Archive**:
  - Full document history with search, status filtering, and batch management.
- **Settings & Profile**:
  - Manage AI providers, enter API keys, tweak review thresholds, set default currencies, and configure procurement policies.

---

## 🏗️ Architecture

```
freight carrier reader/
├── backend/
│   ├── app/
│   │   ├── config.py                 # Paths, DB URL, CORS, thresholds
│   │   ├── database.py               # SQLite / PostgreSQL SQLAlchemy engine
│   │   ├── models.py                 # RateCardDocument, RateCardItem, AppSetting
│   │   ├── schemas.py                # Pydantic v2 schemas
│   │   ├── main.py                   # FastAPI app with CORS & lifespan
│   │   ├── run.py                    # Server launcher
│   │   ├── routers/
│   │   │   ├── documents.py          # Ingest, samples, CRUD, inline items
│   │   │   ├── extraction.py         # AI extraction pipeline trigger
│   │   │   ├── export.py             # Excel, CSV, JSON formatters
│   │   │   ├── analytics.py          # Dashboard KPIs & carrier metrics
│   │   │   └── settings.py           # Provider config & connection test
│   │   └── services/
│   │       ├── parsers/              # PDF, Excel, and Image OCR parsers
│   │       ├── extractors/           # Heuristic and LLM extraction engines
│   │       ├── export_service.py     # Openpyxl & CSV formatters
│   │       └── sample_generator.py   # Realistic test generator
│   ├── samples/                      # Generated test documents
│   └── uploads/                      # Uploaded files
├── frontend/
│   ├── src/
│   │   ├── api/client.js             # Backend REST API client
│   │   ├── components/               # Table, Badge, Modal, StatCard, Navbar, Sidebar
│   │   ├── pages/                    # Dashboard, Upload, Details, History, Settings, Profile
│   │   ├── index.css                 # Logistics SaaS design system
│   │   └── App.jsx                   # Main layout and view router
│   └── vite.config.js                # Vite with API proxy
└── README.md
```

---

## 🚀 Quickstart Guide

### Prerequisites
- **Python 3.10+**
- **Node.js 18+** and npm

### 1. Start Backend

```bash
# Navigate to backend
cd backend

# Install dependencies
python -m pip install -r requirements.txt

# Run backend server (runs on http://127.0.0.1:8000)
python run.py
```

API documentation will be accessible at: `http://127.0.0.1:8000/docs`.

### 2. Start Frontend

```bash
# Navigate to frontend in another terminal
cd frontend

# Install dependencies
npm install

# Start Vite dev server (runs on http://127.0.0.1:5173)
npm run dev
```

Open `http://127.0.0.1:5173/` in your browser.

---

## 🧪 Testing with Sample Rate Cards

The SaaS comes with 4 pre-built realistic rate cards that can be loaded with **1 click** from either the Dashboard or Upload page:

1. **FedEx Express (`sample_fedex_express.xlsx`)**: Domestic Priority Overnight with 5 weight break slabs ($24.50 to $790.00), Fuel Surcharge (14.5%), and Minimum Charge ($35.00).
2. **DHL Freight (`sample_dhl_freight.csv`)**: European road freight LTL corridor rates (EUR), transit times, and FSC (12.8%).
3. **Maersk Ocean (`sample_maersk_ocean.pdf`)**: Port-to-port container spot rate schedule (FCL Ocean Freight) with Terminal Handling Fees ($220.00) and Minimum Charge ($650.00).
4. **UPS Ground (`sample_ups_ground.png`)**: Regional freight rate card graphic for testing image OCR.

---

## 🔌 API Endpoints Summary

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/documents/upload` | Upload PDF, Excel, CSV, or Image file |
| `POST` | `/api/documents/load-sample/{name}` | 1-click test with FedEx, DHL, Maersk, UPS |
| `POST` | `/api/extraction/{doc_id}` | Run AI extraction & calculate confidence scores |
| `GET` | `/api/documents` | List documents with search & filter |
| `GET` | `/api/documents/{doc_id}` | Get rate card details, items, and OCR raw text |
| `PUT` | `/api/documents/{doc_id}` | Update document metadata |
| `POST` | `/api/documents/{doc_id}/verify` | Mark rate card as verified |
| `PUT` | `/api/documents/{doc_id}/items/{item_id}` | Inline edit an extracted rate tier |
| `POST` | `/api/documents/{doc_id}/items` | Add new rate tier row |
| `DELETE` | `/api/documents/{doc_id}/items/{item_id}` | Delete rate tier row |
| `GET` | `/api/documents/{doc_id}/export/excel` | Export rate card to styled Excel (.xlsx) |
| `GET` | `/api/documents/{doc_id}/export/csv` | Export rate card to CSV (.csv) |
| `GET` | `/api/documents/{doc_id}/export/json` | Export rate card to JSON (.json) |
| `GET` | `/api/analytics/dashboard` | KPI metrics, carrier breakdown, review count |
| `GET` | `/api/settings` | Get active AI provider & configuration |
| `POST` | `/api/settings` | Save AI settings & threshold |
| `GET` | `/api/health` | System health check |
