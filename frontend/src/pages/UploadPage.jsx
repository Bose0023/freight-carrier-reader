import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload,
  Check,
  ArrowRight,
  Cpu,
  FileText,
  X,
  CheckCircle2,
  Loader2,
  AlertTriangle,
  Clock,
  Eye,
} from 'lucide-react';
import ExtractionProgressModal from '../components/ExtractionProgressModal';
import { api } from '../api/client';
import { formatExtractedAt } from '../utils/formatters';

const SUPPORTED_FORMATS = ['PDF', 'XLSX', 'XLS', 'CSV', 'JSON', 'PNG', 'JPG'];

const PIPELINE_STAGES = [
  { step: 1, code: '01', label: 'File Queued', detail: 'Header & schema validation' },
  { step: 2, code: '02', label: 'Text / OCR Extraction', detail: 'Grid, PDF stream & OCR pass' },
  { step: 3, code: '03', label: 'Schema Mapping', detail: 'Lanes, slabs & surcharges' },
  { step: 4, code: '04', label: 'Validation', detail: 'Confidence scoring & audit flags' },
];

export default function UploadPage({ setActiveTab, setSelectedDocId, onNotify }) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [provider, setProvider] = useState('heuristic');
  const [uploading, setUploading] = useState(false);
  const [extractionModalOpen, setExtractionModalOpen] = useState(false);
  const [extractionStep, setExtractionStep] = useState(0);
  const [extractionError, setExtractionError] = useState(null);
  const [recentUploads, setRecentUploads] = useState([]);
  const [loadingRecent, setLoadingRecent] = useState(true);
  const fileInputRef = useRef(null);

  const fetchRecentUploads = useCallback(async () => {
    try {
      setLoadingRecent(true);
      const data = await api.listDocuments({ limit: 5, sort_by: 'newest' });
      setRecentUploads(Array.isArray(data) ? data : []);
    } catch {
      // ignore non-critical recent feed failure
    } finally {
      setLoadingRecent(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    api
      .listDocuments({ limit: 5, sort_by: 'newest' })
      .then((data) => {
        if (active) setRecentUploads(Array.isArray(data) ? data : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingRecent(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      validateAndSetFile(e.target.files[0]);
    }
  };

  const validateAndSetFile = (file) => {
    const validExts = ['.pdf', '.xlsx', '.xls', '.csv', '.png', '.jpg', '.jpeg', '.json'];
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    const isJsonMime = file.type === 'application/json';
    if (!validExts.includes(ext) && !isJsonMime) {
      onNotify(
        `Unsupported file format '${ext}'. Supported formats: PDF, XLSX, XLS, CSV, JSON, PNG, JPG.`,
        'error'
      );
      return;
    }

    if (ext === '.json' || isJsonMime) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          JSON.parse(e.target.result);
          setSelectedFile(file);
        } catch {
          onNotify('Invalid JSON file: malformed JSON syntax.', 'error');
        }
      };
      reader.onerror = () => {
        onNotify(`Failed to read file '${file.name}'.`, 'error');
      };
      reader.readAsText(file);
      return;
    }

    setSelectedFile(file);
  };

  const handleUploadAndExtract = async () => {
    if (!selectedFile) return;

    setUploading(true);
    setExtractionError(null);
    setExtractionStep(1);
    setExtractionModalOpen(true);

    try {
      const uploadedDoc = await api.uploadDocument(selectedFile);
      setExtractionStep(2);

      setTimeout(() => setExtractionStep(3), 800);
      setTimeout(() => setExtractionStep(4), 1600);

      const result = await api.triggerExtraction(uploadedDoc.id, provider);

      setTimeout(() => {
        setExtractionModalOpen(false);
        setUploading(false);
        setExtractionStep(0);
        fetchRecentUploads();
        onNotify(`Extracted ${result.items_count} rate tiers from ${selectedFile.name}`, 'success');
        setSelectedDocId(uploadedDoc.id);
        setActiveTab('details');
      }, 2000);
    } catch (err) {
      setExtractionError(err.message || 'Extraction failed');
      setUploading(false);
      onNotify(`Extraction failed: ${err.message}`, 'error');
    }
  };

  const handleQuickLoadSample = async (sampleName) => {
    setUploading(true);
    setExtractionError(null);
    setExtractionStep(1);
    setExtractionModalOpen(true);

    try {
      const doc = await api.loadSample(sampleName);
      setExtractionStep(2);
      setTimeout(() => setExtractionStep(3), 600);
      setTimeout(() => setExtractionStep(4), 1200);

      const result = await api.triggerExtraction(doc.id, provider);

      setTimeout(() => {
        setExtractionModalOpen(false);
        setUploading(false);
        setExtractionStep(0);
        fetchRecentUploads();
        onNotify(`Sample extracted: ${result.items_count} rate tiers`, 'success');
        setSelectedDocId(doc.id);
        setActiveTab('details');
      }, 1800);
    } catch (err) {
      setExtractionError(err.message || 'Sample load failed');
      setUploading(false);
      onNotify(`Failed to load sample: ${err.message}`, 'error');
    }
  };

  const getStatusPill = (doc) => {
    const s = (doc.status || '').toLowerCase();
    if (s === 'verified') return <span className="pill pill-verified">Verified</span>;
    if (s === 'failed') return <span className="pill pill-failed">Failed</span>;
    if (doc.low_confidence_items > 0 || s === 'uploaded' || s === 'processing') {
      return <span className="pill pill-review">Needs Review</span>;
    }
    return <span className="pill pill-extracted">Parsed</span>;
  };

  const sampleCarriers = [
    { key: 'fedex', name: 'FedEx Express', format: 'XLSX', desc: 'Domestic priority overnight slabs' },
    { key: 'dhl', name: 'DHL Freight', format: 'CSV', desc: 'European road LTL corridors' },
    { key: 'maersk', name: 'Maersk Ocean', format: 'PDF', desc: 'Port-to-port FCL spot schedule' },
    { key: 'ups', name: 'UPS Ground', format: 'PNG', desc: 'Scanned regional tariff OCR' },
  ];

  return (
    <div className="page-content">
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Rate Card Ingestion</h1>
          <p className="page-subtitle">
            Upload carrier rate schedules for structured extraction, surcharge mapping, and confidence audit.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          {SUPPORTED_FORMATS.map((fmt) => (
            <span key={fmt} className="format-tag">
              {fmt}
            </span>
          ))}
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="ingestion-workspace-grid">
        {/* LEFT COLUMN: Dropzone, Engine Config, Sample Schedules */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Ingestion Dropzone Card */}
          <div className="card" style={{ padding: '20px' }}>
            <div
              className={`dropzone ${dragActive ? 'active' : ''}`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.xlsx,.xls,.csv,.png,.jpg,.jpeg,.json,application/json"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />

              {selectedFile ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    textAlign: 'left',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-md)',
                    padding: '12px 14px',
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: 'var(--radius-md)',
                        backgroundColor: 'var(--success-bg)',
                        border: '1px solid var(--success-border)',
                        color: 'var(--success-text)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Check size={16} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        className="mono"
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {selectedFile.name}
                      </div>
                      <div
                        className="mono tabular-nums"
                        style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}
                      >
                        {(selectedFile.size / 1024).toFixed(1)} KB · Queued for parsing
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setSelectedFile(null)}
                      aria-label="Remove selected file"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      margin: '0 auto 12px',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Upload size={18} />
                  </div>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Drop carrier rate card file here, or click to browse
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    Max file size <span className="mono tabular-nums">25 MB</span> · Tabular spreadsheets, contracts, or scanned tariffs
                  </p>
                </div>
              )}
            </div>

            {/* Parser Engine Selector & Run Action */}
            <div
              style={{
                marginTop: '16px',
                paddingTop: '16px',
                borderTop: '1px solid var(--border-color)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div>
                <div className="form-label" style={{ marginBottom: '6px' }}>
                  Extraction Engine
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className={`btn btn-xs ${provider === 'heuristic' ? 'btn-slate' : 'btn-outline'}`}
                    onClick={() => setProvider('heuristic')}
                  >
                    <Cpu size={12} />
                    <span>Rule Engine (Built-in)</span>
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${provider === 'gemini' ? 'btn-slate' : 'btn-outline'}`}
                    onClick={() => setProvider('gemini')}
                  >
                    <span>Google Gemini</span>
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${provider === 'openai' ? 'btn-slate' : 'btn-outline'}`}
                    onClick={() => setProvider('openai')}
                  >
                    <span>OpenAI GPT</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                disabled={!selectedFile || uploading}
                onClick={handleUploadAndExtract}
              >
                {uploading ? (
                  <>
                    <Loader2 size={14} className="spin-animation" />
                    <span>Extracting...</span>
                  </>
                ) : (
                  <>
                    <Upload size={14} />
                    <span>Extract Schedule</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Reference Sample Schedules */}
          <div className="card" style={{ padding: '18px 20px' }}>
            <div className="card-header" style={{ marginBottom: '12px' }}>
              <div>
                <h3 className="card-title">Reference Carrier Schedules</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Load sample tariff documents to verify ingestion and extraction pipeline
                </p>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: '10px',
              }}
            >
              {sampleCarriers.map((sample) => (
                <button
                  key={sample.key}
                  type="button"
                  disabled={uploading}
                  onClick={() => handleQuickLoadSample(sample.key)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '10px 12px',
                    backgroundColor: 'var(--bg-canvas)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-md)',
                    cursor: uploading ? 'not-allowed' : 'pointer',
                    textAlign: 'left',
                    transition: 'border-color var(--transition-fast), background-color var(--transition-fast)',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {sample.name}
                      </span>
                      <span className="format-tag">{sample.format}</span>
                    </div>
                    <div
                      style={{
                        fontSize: '11.5px',
                        color: 'var(--text-muted)',
                        marginTop: '3px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {sample.desc}
                    </div>
                  </div>
                  <ArrowRight size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Extraction Pipeline Indicator + Recent Uploads */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Step-by-Step Pipeline Indicator */}
          <div className="card" style={{ padding: '18px 20px' }}>
            <div className="card-header" style={{ marginBottom: '12px' }}>
              <h3 className="card-title">Extraction Pipeline</h3>
              <span className="mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {extractionError
                  ? 'ERROR'
                  : extractionStep > 0
                  ? `STAGE 0${extractionStep}/04`
                  : selectedFile
                  ? 'QUEUED'
                  : 'IDLE'}
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {PIPELINE_STAGES.map((stage) => {
                const isDone = extractionStep > stage.step;
                const isActive = extractionStep === stage.step;
                const isQueuedReady = extractionStep === 0 && Boolean(selectedFile) && stage.step === 1;

                return (
                  <div
                    key={stage.step}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${
                        isActive
                          ? 'var(--accent-border)'
                          : isDone
                          ? 'var(--success-border)'
                          : 'var(--border-color)'
                      }`,
                      backgroundColor: isActive
                        ? 'var(--accent-bg)'
                        : isDone
                        ? 'var(--success-bg)'
                        : 'var(--bg-canvas)',
                    }}
                  >
                    <span
                      className="mono tabular-nums"
                      style={{
                        width: '22px',
                        height: '22px',
                        borderRadius: 'var(--radius-sm)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '10.5px',
                        fontWeight: 600,
                        flexShrink: 0,
                        backgroundColor: isActive
                          ? 'var(--accent)'
                          : isDone
                          ? 'var(--success-dot)'
                          : isQueuedReady
                          ? 'var(--slate-900)'
                          : 'var(--bg-surface)',
                        color: isActive || isDone || isQueuedReady ? '#ffffff' : 'var(--text-muted)',
                        border:
                          isActive || isDone || isQueuedReady
                            ? 'none'
                            : '1px solid var(--border-color)',
                      }}
                    >
                      {isDone ? <CheckCircle2 size={12} /> : stage.code}
                    </span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {stage.label}
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        {stage.detail}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {extractionError && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--danger-bg)',
                  border: '1px solid var(--danger-border)',
                  color: 'var(--danger-text)',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <AlertTriangle size={13} />
                <span>{extractionError}</span>
              </div>
            )}
          </div>

          {/* Recent Uploads Status Rows */}
          <div className="card" style={{ padding: '18px 20px' }}>
            <div className="card-header" style={{ marginBottom: '12px' }}>
              <h3 className="card-title">Recent Ingestion Runs</h3>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setActiveTab('history')}
              >
                <span>View Archive</span>
                <ArrowRight size={12} />
              </button>
            </div>

            {loadingRecent ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '10px',
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    <div className="skeleton-line" style={{ height: '13px', width: '65%', marginBottom: '6px' }} />
                    <div className="skeleton-line" style={{ height: '10px', width: '40%' }} />
                  </div>
                ))}
              </div>
            ) : recentUploads.length === 0 ? (
              <div
                style={{
                  padding: '24px 12px',
                  textAlign: 'center',
                  border: '1px dashed var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  color: 'var(--text-muted)',
                  fontSize: '12.5px',
                }}
              >
                No rate cards ingested yet. Upload a document or run a reference schedule.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentUploads.map((doc) => (
                  <div
                    key={doc.id}
                    onClick={() => {
                      setSelectedDocId(doc.id);
                      setActiveTab('details');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                      padding: '9px 11px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                      backgroundColor: 'var(--bg-canvas)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0, flex: 1 }}>
                      <FileText size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div
                          style={{
                            fontSize: '12.5px',
                            fontWeight: 500,
                            color: 'var(--text-primary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                          title={doc.original_filename}
                        >
                          {doc.original_filename}
                        </div>
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '11px',
                            color: 'var(--text-muted)',
                            marginTop: '2px',
                          }}
                        >
                          <span className="format-tag" style={{ fontSize: '9.5px' }}>
                            {(doc.file_type || 'FILE').toUpperCase()}
                          </span>
                          <span className="mono tabular-nums">{doc.total_items || 0} tiers</span>
                          <span>·</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <Clock size={10} />
                            {formatExtractedAt(doc.updated_at || doc.created_at)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      {getStatusPill(doc)}
                      <Eye size={13} color="var(--text-muted)" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Pipeline Modal */}
      <ExtractionProgressModal
        isOpen={extractionModalOpen}
        filename={selectedFile?.name || 'Reference Carrier Schedule'}
        currentStep={extractionStep}
        error={extractionError}
        onClose={() => {
          setExtractionModalOpen(false);
          setExtractionStep(0);
        }}
      />
    </div>
  );
}
