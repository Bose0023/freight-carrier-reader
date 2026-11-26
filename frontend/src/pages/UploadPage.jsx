import React, { useState, useRef } from 'react';
import { 
  UploadCloud, 
  FileSpreadsheet, 
  FileText, 
  Image as ImageIcon, 
  Check, 
  AlertCircle, 
  Sparkles,
  Layers,
  ArrowRight
} from 'lucide-react';
import ExtractionProgressModal from '../components/ExtractionProgressModal';
import { api } from '../api/client';

export default function UploadPage({ setActiveTab, setSelectedDocId, onNotify }) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [provider, setProvider] = useState('heuristic');
  const [uploading, setUploading] = useState(false);
  const [extractionModalOpen, setExtractionModalOpen] = useState(false);
  const [extractionStep, setExtractionStep] = useState(1);
  const [extractionError, setExtractionError] = useState(null);
  const fileInputRef = useRef(null);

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
      onNotify(`Invalid file format '${ext}'. Please upload PDF, Excel, CSV, JSON, or Image files.`, 'error');
      return;
    }

    if (ext === '.json' || isJsonMime) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          JSON.parse(e.target.result);
          setSelectedFile(file);
        } catch {
          onNotify('Invalid JSON file: File contains malformed JSON syntax.', 'error');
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
      // Step 1: Upload
      const uploadedDoc = await api.uploadDocument(selectedFile);
      setExtractionStep(2);

      // Step 2 & 3: Extraction
      setTimeout(() => setExtractionStep(3), 800);
      setTimeout(() => setExtractionStep(4), 1600);

      const result = await api.triggerExtraction(uploadedDoc.id, provider);

      // Done
      setTimeout(() => {
        setExtractionModalOpen(false);
        setUploading(false);
        onNotify(`Successfully extracted ${result.items_count} rate tiers!`, 'success');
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

  return (
    <div className="page-content" style={{ maxWidth: '960px' }}>
      <div style={{ marginBottom: '28px' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '6px' }}>Upload Carrier Rate Card</h2>
        <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
          Upload PDF, Excel/CSV spreadsheets, JSON, or scanned rate card images for automated AI extraction.
        </p>
      </div>

      {/* Main Upload Dropzone */}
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

        <div className="dropzone-icon">
          <UploadCloud size={32} />
        </div>

        {selectedFile ? (
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(16, 185, 129, 0.15)', color: '#34d399', padding: '4px 12px', borderRadius: '20px', fontSize: '0.85rem', fontWeight: 600, marginBottom: '10px' }}>
              <Check size={14} /> File Selected
            </span>
            <h4 style={{ fontSize: '1.1rem', color: '#f8fafc', marginBottom: '4px' }}>
              {selectedFile.name}
            </h4>
            <p style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
              {(selectedFile.size / 1024).toFixed(1)} KB • Click to choose a different file
            </p>
          </div>
        ) : (
          <div>
            <h4 style={{ fontSize: '1.15rem', color: '#f8fafc', marginBottom: '6px' }}>
              Drag & Drop your rate card document here
            </h4>
            <p style={{ fontSize: '0.85rem', color: '#94a3b8', marginBottom: '16px' }}>
              or click to browse your computer
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.05)', padding: '4px 10px', borderRadius: '6px', color: '#cbd5e1' }}>PDF (.pdf)</span>
              <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.05)', padding: '4px 10px', borderRadius: '6px', color: '#cbd5e1' }}>Excel (.xlsx, .xls)</span>
              <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.05)', padding: '4px 10px', borderRadius: '6px', color: '#cbd5e1' }}>CSV (.csv)</span>
              <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.05)', padding: '4px 10px', borderRadius: '6px', color: '#cbd5e1' }}>JSON (.json)</span>
              <span style={{ fontSize: '0.75rem', background: 'rgba(255,255,255,0.05)', padding: '4px 10px', borderRadius: '6px', color: '#cbd5e1' }}>Image OCR (.png, .jpg)</span>
            </div>
          </div>
        )}
      </div>

      {/* Extraction Configuration & Action */}
      <div className="card" style={{ marginTop: '24px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
          <div>
            <label className="form-label" style={{ marginBottom: '6px' }}>AI Extraction Provider</label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className={`btn btn-sm ${provider === 'heuristic' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setProvider('heuristic')}
              >
                <Sparkles size={14} />
                <span>Intelligent Parser (Built-in)</span>
              </button>
              <button
                type="button"
                className={`btn btn-sm ${provider === 'gemini' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setProvider('gemini')}
              >
                <span>Google Gemini</span>
              </button>
              <button
                type="button"
                className={`btn btn-sm ${provider === 'openai' ? 'btn-primary' : 'btn-outline'}`}
                onClick={() => setProvider('openai')}
              >
                <span>OpenAI GPT</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ padding: '12px 28px', fontSize: '1rem' }}
            disabled={!selectedFile || uploading}
            onClick={handleUploadAndExtract}
          >
            <Sparkles size={18} />
            <span>{uploading ? 'Processing...' : 'Extract Rate Card'}</span>
          </button>
        </div>
      </div>

      {/* Pre-built Sample Rate Cards Card */}
      <div className="card" style={{ marginTop: '24px' }}>
        <div className="card-header">
          <div>
            <h3 className="card-title">
              <Layers size={18} color="#38bdf8" />
              <span>Or Try With Pre-configured Sample Rate Cards</span>
            </h3>
            <p style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
              Click any sample below to immediately test the end-to-end extraction pipeline
            </p>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ justifyContent: 'space-between', padding: '12px 14px' }}
            onClick={() => handleQuickLoadSample('fedex')}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 600, color: '#f8fafc' }}>FedEx Express</div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>.xlsx Spreadsheet</div>
            </div>
            <ArrowRight size={14} color="#38bdf8" />
          </button>

          <button
            type="button"
            className="btn btn-outline"
            style={{ justifyContent: 'space-between', padding: '12px 14px' }}
            onClick={() => handleQuickLoadSample('dhl')}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 600, color: '#f8fafc' }}>DHL Freight</div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>.csv European Road</div>
            </div>
            <ArrowRight size={14} color="#38bdf8" />
          </button>

          <button
            type="button"
            className="btn btn-outline"
            style={{ justifyContent: 'space-between', padding: '12px 14px' }}
            onClick={() => handleQuickLoadSample('maersk')}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 600, color: '#f8fafc' }}>Maersk Ocean</div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>.pdf Spot Schedule</div>
            </div>
            <ArrowRight size={14} color="#38bdf8" />
          </button>

          <button
            type="button"
            className="btn btn-outline"
            style={{ justifyContent: 'space-between', padding: '12px 14px' }}
            onClick={() => handleQuickLoadSample('ups')}
          >
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 600, color: '#f8fafc' }}>UPS Ground</div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>.png Scanned OCR</div>
            </div>
            <ArrowRight size={14} color="#38bdf8" />
          </button>
        </div>
      </div>

      {/* Live Extraction Modal */}
      <ExtractionProgressModal
        isOpen={extractionModalOpen}
        filename={selectedFile?.name || 'Sample Rate Card'}
        currentStep={extractionStep}
        error={extractionError}
        onClose={() => setExtractionModalOpen(false)}
      />
    </div>
  );
}
