import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  Edit3,
  Save,
  Copy,
  Check,
  X,
  AlertTriangle,
  Info,
  ShieldCheck,
  FileDown,
  Clock,
} from 'lucide-react';
import EditableTable from '../components/EditableTable';
import { api } from '../api/client';
import { getCurrencySymbol, formatExtractedAt } from '../utils/formatters';

function formatValidityPeriod(start, end) {
  const formatSingleDate = (d) => {
    if (!d || d === 'N/A' || d === 'null' || d === 'None' || d === 'undefined') return null;
    const s = String(d).trim();
    if (!s) return null;
    const dateObj = new Date(s);
    if (!isNaN(dateObj.getTime()) && s.length >= 8) {
      return dateObj.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
    return s;
  };

  const startFormatted = formatSingleDate(start);
  const endFormatted = formatSingleDate(end);

  if (startFormatted && endFormatted) return `${startFormatted} – ${endFormatted}`;
  if (startFormatted) return `${startFormatted} – Open`;
  if (endFormatted) return `Open – ${endFormatted}`;
  return null;
}

export default function DocumentDetails({ docId, setActiveTab, onNotify }) {
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [leftPaneTab, setLeftPaneTab] = useState('metadata'); // 'metadata' | 'raw_text'
  const [copiedRaw, setCopiedRaw] = useState(false);

  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSavingMeta, setIsSavingMeta] = useState(false);
  const [metaForm, setMetaForm] = useState({});
  const [metaErrors, setMetaErrors] = useState({});
  const [isExtractionDetailsOpen, setIsExtractionDetailsOpen] = useState(false);

  const initializeMetaForm = (data) => {
    setMetaForm({
      carrier_name: data.carrier_name || '',
      service_type: data.service_type || '',
      currency: data.currency || 'INR',
      effective_date: data.effective_date || data.validity_start || '',
      expiry_date: data.expiry_date || data.validity_end || '',
      fuel_surcharge_percent:
        data.fuel_surcharge_percent !== null && data.fuel_surcharge_percent !== undefined
          ? String(data.fuel_surcharge_percent)
          : '',
      handling_fee:
        data.handling_fee !== null && data.handling_fee !== undefined
          ? String(data.handling_fee)
          : '',
      minimum_charge:
        data.minimum_charge !== null && data.minimum_charge !== undefined
          ? String(data.minimum_charge)
          : '',
      dimensional_factor: data.dimensional_factor || '',
    });
    setMetaErrors({});
  };

  const fetchDocument = async () => {
    try {
      setLoading(true);
      const data = await api.getDocument(docId);
      setDoc(data);
      initializeMetaForm(data);
    } catch (err) {
      if (onNotify) onNotify(`Failed to fetch rate card: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    if (!docId) {
      Promise.resolve().then(() => {
        if (active) setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    api
      .getDocument(docId)
      .then((data) => {
        if (!active) return;
        setDoc(data);
        initializeMetaForm(data);
      })
      .catch((err) => {
        if (active && onNotify) onNotify(`Failed to fetch rate card: ${err.message}`, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [docId, onNotify]);

  const openEditModal = () => {
    if (doc) {
      initializeMetaForm(doc);
      setIsEditModalOpen(true);
    }
  };

  const handleSaveMetadata = async (e) => {
    if (e) e.preventDefault();
    const errors = {};

    if (!metaForm.carrier_name.trim()) {
      errors.carrier_name = 'Carrier name is required';
    }
    if (metaForm.fuel_surcharge_percent !== '' && isNaN(Number(metaForm.fuel_surcharge_percent))) {
      errors.fuel_surcharge_percent = 'Must be a valid number';
    } else if (Number(metaForm.fuel_surcharge_percent) < 0) {
      errors.fuel_surcharge_percent = 'Cannot be negative';
    }
    if (metaForm.minimum_charge !== '' && isNaN(Number(metaForm.minimum_charge))) {
      errors.minimum_charge = 'Must be a valid number';
    } else if (Number(metaForm.minimum_charge) < 0) {
      errors.minimum_charge = 'Cannot be negative';
    }
    if (metaForm.handling_fee !== '' && isNaN(Number(metaForm.handling_fee))) {
      errors.handling_fee = 'Must be a valid number';
    } else if (Number(metaForm.handling_fee) < 0) {
      errors.handling_fee = 'Cannot be negative';
    }

    if (Object.keys(errors).length > 0) {
      setMetaErrors(errors);
      return;
    }

    try {
      setIsSavingMeta(true);
      const payload = {
        carrier_name: metaForm.carrier_name.trim() || null,
        service_type: metaForm.service_type.trim() || null,
        currency: metaForm.currency.trim() || 'INR',
        effective_date: metaForm.effective_date.trim() || null,
        expiry_date: metaForm.expiry_date.trim() || null,
        validity_start: metaForm.effective_date.trim() || null,
        validity_end: metaForm.expiry_date.trim() || null,
        fuel_surcharge_percent:
          metaForm.fuel_surcharge_percent !== '' ? parseFloat(metaForm.fuel_surcharge_percent) : null,
        handling_fee: metaForm.handling_fee !== '' ? parseFloat(metaForm.handling_fee) : null,
        minimum_charge: metaForm.minimum_charge !== '' ? parseFloat(metaForm.minimum_charge) : null,
        dimensional_factor: metaForm.dimensional_factor.trim() || null,
      };

      const updated = await api.updateDocument(docId, payload);
      setDoc(updated);
      setIsEditModalOpen(false);
      if (onNotify) onNotify('Schedule metadata updated', 'success');
    } catch (err) {
      if (onNotify) onNotify(`Update failed: ${err.message}`, 'error');
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleVerify = async () => {
    try {
      const verified = await api.verifyDocument(docId);
      setDoc(verified);
      if (onNotify) onNotify('Schedule verified and locked', 'success');
    } catch (err) {
      if (onNotify) onNotify(`Verification failed: ${err.message}`, 'error');
    }
  };

  const handleUpdateItem = async (itemId, updatedData) => {
    try {
      const updated = await api.updateItem(docId, itemId, updatedData);
      setDoc((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === itemId ? updated : it)),
      }));
      if (onNotify) onNotify('Rate tier saved', 'info');
    } catch (err) {
      if (onNotify) onNotify(`Save failed: ${err.message}`, 'error');
    }
  };

  const handleAddItem = async (itemData) => {
    try {
      const newItem = await api.addItem(docId, itemData);
      setDoc((prev) => ({
        ...prev,
        items: [...prev.items, newItem],
      }));
      if (onNotify) onNotify('Rate tier inserted', 'success');
    } catch (err) {
      if (onNotify) onNotify(`Failed to add item: ${err.message}`, 'error');
    }
  };

  const handleDeleteItem = async (itemId) => {
    if (!window.confirm('Delete this rate tier from the schedule?')) return;
    try {
      await api.deleteItem(docId, itemId);
      setDoc((prev) => ({
        ...prev,
        items: prev.items.filter((it) => it.id !== itemId),
      }));
      if (onNotify) onNotify('Rate tier deleted', 'info');
    } catch (err) {
      if (onNotify) onNotify(`Delete failed: ${err.message}`, 'error');
    }
  };

  const handleReextract = async () => {
    try {
      if (onNotify) onNotify('Re-running extraction pipeline...', 'info');
      await api.triggerExtraction(docId);
      await fetchDocument();
      if (onNotify) onNotify('Extraction completed', 'success');
    } catch (err) {
      if (onNotify) onNotify(`Re-extraction failed: ${err.message}`, 'error');
    }
  };

  const copyRawText = () => {
    if (doc?.raw_text) {
      navigator.clipboard.writeText(doc.raw_text);
      setCopiedRaw(true);
      setTimeout(() => setCopiedRaw(false), 2000);
      if (onNotify) onNotify('Source text copied to clipboard', 'info');
    }
  };

  const categorizedCharges = useMemo(() => {
    const rawSurcharges = doc?.field_confidences?.surcharges || {};
    const carrierSurcharges = [];
    const taxes = [];
    const otherCharges = [];

    Object.entries(rawSurcharges).forEach(([key, charge]) => {
      if (!charge || (charge.value === null && !charge.raw_rate)) return;
      const lowerKey = key.toLowerCase();
      const lowerName = (charge.charge_name || '').toLowerCase();

      if (
        lowerKey.includes('gst') ||
        lowerKey.includes('tax') ||
        lowerKey.includes('vat') ||
        lowerName.includes('gst') ||
        lowerName.includes('tax') ||
        lowerName.includes('vat')
      ) {
        taxes.push({ key, ...charge });
      } else if (
        lowerKey.includes('fuel') ||
        lowerKey.includes('remote') ||
        lowerKey.includes('oda') ||
        lowerKey.includes('extended') ||
        lowerKey.includes('residential') ||
        lowerKey.includes('peak') ||
        lowerKey.includes('bunker') ||
        lowerKey.includes('security') ||
        lowerName.includes('fuel') ||
        lowerName.includes('remote') ||
        lowerName.includes('oda') ||
        lowerName.includes('residential')
      ) {
        carrierSurcharges.push({ key, ...charge });
      } else {
        otherCharges.push({ key, ...charge });
      }
    });

    return {
      carrierSurcharges,
      taxes,
      otherCharges,
      totalCount: carrierSurcharges.length + taxes.length + otherCharges.length,
    };
  }, [doc]);

  const lowConfidenceCount =
    doc?.items?.filter((it) => it.needs_review || it.confidence_score < 80.0).length || 0;
  const totalTiers = doc?.items?.length || 0;

  const validatedTiers = useMemo(() => {
    if (!doc?.items) return 0;
    return doc.items.filter((it) => {
      if (doc.status === 'verified') return true;
      if (it.is_manually_edited) return true;
      return (
        !it.needs_review &&
        (it.confidence_score !== null && it.confidence_score !== undefined
          ? it.confidence_score >= 80.0
          : false)
      );
    }).length;
  }, [doc]);

  const extractionErrors = useMemo(() => {
    let count = 0;
    if (doc?.status === 'failed' || doc?.error_message) count += 1;
    if (doc?.items) {
      doc.items.forEach((it) => {
        if (
          !it.origin ||
          !it.destination ||
          it.base_rate === null ||
          it.base_rate === undefined ||
          isNaN(Number(it.base_rate))
        ) {
          count += 1;
        }
      });
    }
    return count;
  }, [doc]);

  const documentStatus = useMemo(() => {
    if (doc?.status === 'verified') return 'Verified';
    if (doc?.status === 'Extraction Failed' || doc?.status === 'failed') return 'Extraction Failed';
    if (doc?.status === 'No Rate Tiers Detected') return 'No Rate Tiers Detected';
    if (totalTiers === 0) return doc?.status || 'No Rate Tiers Detected';
    if (lowConfidenceCount > 0 || doc?.status === 'Needs Review') return 'Needs Review';
    if (doc?.items?.some((it) => it.is_manually_edited)) return 'Edited';
    return 'Extracted';
  }, [doc, lowConfidenceCount, totalTiers]);

  const getExtractorDisplayInfo = (extractor) => {
    const ext = (extractor || '').toLowerCase();
    if (ext === 'gemini') {
      return { label: 'Gemini LLM', type: 'Multimodal Parser' };
    }
    if (ext === 'openai') {
      return { label: 'OpenAI GPT', type: 'Structured JSON Parser' };
    }
    return { label: 'Deterministic Engine', type: 'Rule & Matrix Parser' };
  };

  if (loading) {
    return (
      <div className="page-content">
        <div className="skeleton-line" style={{ height: '28px', width: '260px', marginBottom: '16px' }} />
        <div className="kpi-strip" style={{ height: '84px', marginBottom: '20px' }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="kpi-cell">
              <div className="skeleton-line" style={{ height: '12px', width: '60%' }} />
              <div className="skeleton-line" style={{ height: '22px', width: '40%' }} />
            </div>
          ))}
        </div>
        <div className="audit-workbench-grid">
          <div className="card" style={{ height: '420px' }}>
            <div className="skeleton-line" style={{ height: '16px', width: '50%', marginBottom: '14px' }} />
            {[1, 2, 3, 4, 5].map((r) => (
              <div key={r} className="skeleton-line" style={{ height: '32px', width: '100%', marginBottom: '10px' }} />
            ))}
          </div>
          <div className="card" style={{ height: '420px' }}>
            <div className="skeleton-line" style={{ height: '16px', width: '40%', marginBottom: '14px' }} />
            {[1, 2, 3, 4, 5, 6].map((r) => (
              <div key={r} className="skeleton-line" style={{ height: '36px', width: '100%', marginBottom: '8px' }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="page-content">
        <div className="card" style={{ maxWidth: '460px', margin: '48px auto', textAlign: 'center', padding: '36px 24px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: 'var(--radius-md)',
              backgroundColor: 'var(--danger-bg)',
              border: '1px solid var(--danger-border)',
              color: 'var(--danger-text)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 12px',
            }}
          >
            <AlertTriangle size={20} />
          </div>
          <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '6px' }}>Rate schedule not found</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '18px' }}>
            Select a carrier schedule from the repository or ingest a new document.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setActiveTab('history')}
          >
            <ArrowLeft size={13} />
            <span>Back to Carrier Schedules</span>
          </button>
        </div>
      </div>
    );
  }

  const currSym = getCurrencySymbol(doc.currency);
  const formattedValidity = formatValidityPeriod(
    doc.validity_start || doc.effective_date,
    doc.validity_end || doc.expiry_date
  );
  const extractorInfo = getExtractorDisplayInfo(doc.extractor_used);

  const renderChargeCard = (sVal) => {
    let displayVal = sVal.raw_rate;
    if (!displayVal) {
      if (sVal.unit === '%') {
        displayVal = sVal.basis ? `${sVal.value}% of ${sVal.basis.toLowerCase()}` : `${sVal.value}%`;
      } else if (sVal.charge_type === 'monetary') {
        displayVal =
          sVal.basis && sVal.basis.toLowerCase().includes('shipment')
            ? `${currSym}${Number(sVal.value).toLocaleString()}/shipment`
            : `${currSym}${Number(sVal.value).toLocaleString()}`;
      } else {
        displayVal = `${sVal.value}`;
      }
    }

    return (
      <div key={sVal.key} className="charge-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '6px', marginBottom: '4px' }}>
          <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>
            {sVal.charge_name}
          </span>
          {sVal.unit && (
            <span className="format-tag" style={{ fontSize: '9.5px' }}>
              {sVal.unit === '%' ? 'PCT' : 'FLAT'}
            </span>
          )}
        </div>
        <div
          className="mono tabular-nums"
          style={{
            fontSize: '13px',
            fontWeight: 600,
            color: 'var(--text-primary)',
            overflowWrap: 'break-word',
          }}
        >
          {displayVal}
        </div>
        {(sVal.basis || sVal.minimum) && (
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {sVal.basis && <span>Basis: {sVal.basis}</span>}
            {sVal.minimum && (
              <span className="mono tabular-nums">Min: {currSym}{sVal.minimum}</span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="page-content">
      {/* Audit Workbench Header */}
      <div className="page-header" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActiveTab('history')}
            title="Return to Carrier Schedules"
          >
            <ArrowLeft size={13} />
            <span>Schedules</span>
          </button>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h1 className="page-title">{doc.carrier_name || 'Unidentified Carrier'}</h1>
              <span className={`status-badge status-${documentStatus.toLowerCase().replace(/\s+/g, '-')}`}>
                {documentStatus}
              </span>
              <span className="format-tag">{(doc.file_type || 'FILE').toUpperCase()}</span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                marginTop: '4px',
                fontSize: '12px',
                color: 'var(--text-muted)',
              }}
            >
              <span className="mono tabular-nums">ID: {String(doc.id).slice(0, 8)}</span>
              <span>·</span>
              <span>{doc.original_filename}</span>
              <span>·</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={11} />
                <span className="mono tabular-nums">{formatExtractedAt(doc.updated_at || doc.created_at)}</span>
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleReextract}
            title="Re-run extraction pipeline"
          >
            <RefreshCw size={13} />
            <span>Re-extract</span>
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={openEditModal}
          >
            <Edit3 size={13} />
            <span>Edit Metadata</span>
          </button>

          {doc.status !== 'verified' && (
            <button
              type="button"
              className="btn btn-success btn-sm"
              onClick={handleVerify}
            >
              <CheckCircle2 size={13} />
              <span>Verify Schedule</span>
            </button>
          )}

          <div style={{ display: 'inline-flex', gap: '4px', paddingLeft: '6px', borderLeft: '1px solid var(--border-color)' }}>
            <a
              href={api.getExportExcelUrl(docId)}
              className="btn btn-primary btn-sm"
              download
              title="Export formatted Excel workbook"
            >
              <FileSpreadsheet size={13} />
              <span>Export XLSX</span>
            </a>
            <a
              href={api.getExportCsvUrl(docId)}
              className="btn btn-outline btn-sm"
              download
              title="Export CSV"
            >
              <FileDown size={13} />
              <span>CSV</span>
            </a>
            <a
              href={api.getExportJsonUrl(docId)}
              className="btn btn-outline btn-sm"
              download
              title="Export JSON"
            >
              <FileDown size={13} />
              <span>JSON</span>
            </a>
          </div>
        </div>
      </div>

      {/* Audit Metrics Strip */}
      <div className="kpi-strip">
        <div className="kpi-cell">
          <div className="kpi-label">Extraction Confidence</div>
          <div
            className="kpi-value"
            style={{
              color: (doc.overall_confidence || 0) >= 85 ? 'var(--success-text)' : 'var(--warning-text)',
            }}
          >
            {doc.overall_confidence ? `${Math.round(doc.overall_confidence)}%` : '0%'}
          </div>
          <div className="kpi-meta">{extractorInfo.label}</div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-label">Parsed Schema</div>
          <div className="kpi-value" style={{ fontSize: '20px' }}>
            {totalTiers} <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-muted)' }}>tiers</span> ·{' '}
            {categorizedCharges.totalCount}{' '}
            <span style={{ fontSize: '12px', fontWeight: 500, color: 'var(--text-muted)' }}>rules</span>
          </div>
          <div className="kpi-meta">
            {categorizedCharges.carrierSurcharges.length} surcharges · {categorizedCharges.taxes.length} taxes
          </div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-label">Validation Status</div>
          <div
            className="kpi-value"
            style={{
              fontSize: '20px',
              color: validatedTiers === totalTiers && totalTiers > 0 ? 'var(--success-text)' : 'var(--warning-text)',
            }}
          >
            {validatedTiers}/{totalTiers}
          </div>
          <div className="kpi-meta">
            {extractionErrors > 0
              ? `${extractionErrors} structural error(s)`
              : totalTiers - validatedTiers > 0
              ? `${totalTiers - validatedTiers} tier(s) need review`
              : 'All rate tiers validated'}
          </div>
        </div>

        <div className="kpi-cell">
          <div className="kpi-label">
            <span>Source File</span>
            <button
              type="button"
              onClick={() => setIsExtractionDetailsOpen(true)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent)',
                fontSize: '11.5px',
                fontWeight: 500,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
            >
              <Info size={11} />
              <span>Audit Log</span>
            </button>
          </div>
          <div
            style={{
              fontSize: '13.5px',
              fontWeight: 600,
              color: 'var(--text-primary)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={doc.original_filename}
          >
            {doc.original_filename}
          </div>
          <div className="kpi-meta mono tabular-nums">
            {(doc.file_size_bytes / 1024).toFixed(1)} KB · {doc.currency || 'USD'}
          </div>
        </div>
      </div>

      {/* Split-Screen Audit Workbench */}
      <div className="audit-workbench-grid">
        {/* LEFT PANE: Source Document Preview & Agreement Rules */}
        <div className="audit-left-pane">
          <div className="card" style={{ padding: '16px' }}>
            {/* Pane Switcher */}
            <div
              style={{
                display: 'flex',
                gap: '4px',
                padding: '3px',
                backgroundColor: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-md)',
                marginBottom: '14px',
              }}
            >
              <button
                type="button"
                onClick={() => setLeftPaneTab('metadata')}
                style={{
                  flex: 1,
                  padding: '6px 10px',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 500,
                  backgroundColor: leftPaneTab === 'metadata' ? 'var(--bg-surface)' : 'transparent',
                  color: leftPaneTab === 'metadata' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                Agreement Rules
              </button>
              <button
                type="button"
                onClick={() => setLeftPaneTab('raw_text')}
                style={{
                  flex: 1,
                  padding: '6px 10px',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 500,
                  backgroundColor: leftPaneTab === 'raw_text' ? 'var(--bg-surface)' : 'transparent',
                  color: leftPaneTab === 'raw_text' ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                Source Text / OCR
              </button>
            </div>

            {leftPaneTab === 'metadata' ? (
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '10px',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Tariff Specifications
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={openEditModal}
                  >
                    <Edit3 size={11} />
                    <span>Edit</span>
                  </button>
                </div>

                {/* Key-Value Specification Rows */}
                <div
                  style={{
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-md)',
                    overflow: 'hidden',
                  }}
                >
                  {[
                    { label: 'Service Level', value: doc.service_type || 'Not specified', muted: !doc.service_type },
                    { label: 'Currency', value: `${doc.currency} (${currSym})`, mono: true },
                    { label: 'Validity Period', value: formattedValidity || 'Not specified', muted: !formattedValidity, mono: Boolean(formattedValidity) },
                    {
                      label: 'Fuel Surcharge',
                      value:
                        doc.fuel_surcharge_percent !== null && doc.fuel_surcharge_percent !== undefined
                          ? `${doc.fuel_surcharge_percent}%`
                          : 'Not specified',
                      muted: doc.fuel_surcharge_percent === null || doc.fuel_surcharge_percent === undefined,
                      mono: doc.fuel_surcharge_percent !== null && doc.fuel_surcharge_percent !== undefined,
                    },
                    {
                      label: 'Minimum Charge',
                      value:
                        doc.minimum_charge !== null && doc.minimum_charge !== undefined
                          ? `${currSym}${doc.minimum_charge.toFixed(2)}`
                          : 'Not applicable',
                      muted: doc.minimum_charge === null || doc.minimum_charge === undefined,
                      mono: doc.minimum_charge !== null && doc.minimum_charge !== undefined,
                    },
                    {
                      label: 'Handling Fee',
                      value:
                        doc.handling_fee !== null && doc.handling_fee !== undefined
                          ? `${currSym}${doc.handling_fee.toFixed(2)}`
                          : 'Not applicable',
                      muted: doc.handling_fee === null || doc.handling_fee === undefined,
                      mono: doc.handling_fee !== null && doc.handling_fee !== undefined,
                    },
                    {
                      label: 'Volumetric Divisor',
                      value: doc.dimensional_factor || 'Not specified',
                      muted: !doc.dimensional_factor,
                      mono: Boolean(doc.dimensional_factor),
                    },
                  ].map((row, idx, arr) => (
                    <div
                      key={row.label}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '8px 11px',
                        borderBottom: idx < arr.length - 1 ? '1px solid var(--border-color)' : 'none',
                        fontSize: '12px',
                      }}
                    >
                      <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                      <span
                        className={row.mono ? 'mono tabular-nums' : ''}
                        style={{
                          fontWeight: row.muted ? 400 : 500,
                          color: row.muted ? 'var(--text-placeholder)' : 'var(--text-primary)',
                          textAlign: 'right',
                        }}
                      >
                        {row.value}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Categorized Surcharges & Taxes */}
                {categorizedCharges.totalCount > 0 && (
                  <div style={{ marginTop: '16px' }}>
                    {categorizedCharges.carrierSurcharges.length > 0 && (
                      <div style={{ marginBottom: '12px' }}>
                        <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', marginBottom: '6px' }}>
                          Carrier Surcharges ({categorizedCharges.carrierSurcharges.length})
                        </div>
                        <div className="charges-grid">
                          {categorizedCharges.carrierSurcharges.map(renderChargeCard)}
                        </div>
                      </div>
                    )}

                    {categorizedCharges.taxes.length > 0 && (
                      <div style={{ marginBottom: '12px' }}>
                        <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', marginBottom: '6px' }}>
                          Statutory Taxes ({categorizedCharges.taxes.length})
                        </div>
                        <div className="charges-grid">
                          {categorizedCharges.taxes.map(renderChargeCard)}
                        </div>
                      </div>
                    )}

                    {categorizedCharges.otherCharges.length > 0 && (
                      <div>
                        <div style={{ fontSize: '11px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', marginBottom: '6px' }}>
                          Accessorial Fees ({categorizedCharges.otherCharges.length})
                        </div>
                        <div className="charges-grid">
                          {categorizedCharges.otherCharges.map(renderChargeCard)}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '10px',
                  }}
                >
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                    Ingested Source Stream
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-xs"
                    onClick={copyRawText}
                  >
                    {copiedRaw ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                    <span>{copiedRaw ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre
                  className="mono"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    padding: '12px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                    overflow: 'auto',
                    maxHeight: '520px',
                    fontSize: '11.5px',
                    color: 'var(--text-secondary)',
                    lineHeight: 1.55,
                    whiteSpace: 'pre-wrap',
                    wordBreak: 'break-word',
                  }}
                >
                  {doc.raw_text || 'No raw text stream extracted for this file format.'}
                </pre>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANE: Dense Inline-Editable Rate Matrix */}
        <div className="audit-right-pane">
          <EditableTable
            items={doc.items}
            currency={doc.currency}
            isDocumentVerified={doc.status === 'verified'}
            onUpdateItem={handleUpdateItem}
            onAddItem={handleAddItem}
            onDeleteItem={handleDeleteItem}
          />
        </div>
      </div>

      {/* Edit Metadata Modal */}
      {isEditModalOpen && (
        <div className="modal-backdrop" onClick={() => !isSavingMeta && setIsEditModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>Edit Schedule Metadata</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Update carrier identity, validity window, and default tariff rules
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => !isSavingMeta && setIsEditModalOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveMetadata}>
              <div className="modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
                  <div>
                    <label className="form-label">Carrier Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={metaForm.carrier_name}
                      onChange={(e) => setMetaForm({ ...metaForm, carrier_name: e.target.value })}
                    />
                    {metaErrors.carrier_name && (
                      <span className="field-error-text">{metaErrors.carrier_name}</span>
                    )}
                  </div>

                  <div>
                    <label className="form-label">Service Level</label>
                    <input
                      type="text"
                      className="form-control"
                      value={metaForm.service_type}
                      onChange={(e) => setMetaForm({ ...metaForm, service_type: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="form-label">Currency</label>
                    <select
                      className="form-control"
                      value={metaForm.currency}
                      onChange={(e) => setMetaForm({ ...metaForm, currency: e.target.value })}
                    >
                      <option value="INR">INR (₹)</option>
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                      <option value="AED">AED</option>
                      <option value="SGD">SGD (S$)</option>
                    </select>
                  </div>

                  <div>
                    <label className="form-label">Volumetric Divisor</label>
                    <input
                      type="text"
                      className="form-control mono"
                      value={metaForm.dimensional_factor}
                      onChange={(e) => setMetaForm({ ...metaForm, dimensional_factor: e.target.value })}
                      placeholder="5000 cc/kg"
                    />
                  </div>

                  <div>
                    <label className="form-label">Effective Date</label>
                    <input
                      type="text"
                      className="form-control mono"
                      value={metaForm.effective_date}
                      onChange={(e) => setMetaForm({ ...metaForm, effective_date: e.target.value })}
                      placeholder="YYYY-MM-DD"
                    />
                  </div>

                  <div>
                    <label className="form-label">Expiry Date</label>
                    <input
                      type="text"
                      className="form-control mono"
                      value={metaForm.expiry_date}
                      onChange={(e) => setMetaForm({ ...metaForm, expiry_date: e.target.value })}
                      placeholder="YYYY-MM-DD"
                    />
                  </div>

                  <div>
                    <label className="form-label">Fuel Surcharge (%)</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control mono tabular-nums"
                      value={metaForm.fuel_surcharge_percent}
                      onChange={(e) => setMetaForm({ ...metaForm, fuel_surcharge_percent: e.target.value })}
                    />
                    {metaErrors.fuel_surcharge_percent && (
                      <span className="field-error-text">{metaErrors.fuel_surcharge_percent}</span>
                    )}
                  </div>

                  <div>
                    <label className="form-label">Minimum Charge ({currSym})</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control mono tabular-nums"
                      value={metaForm.minimum_charge}
                      onChange={(e) => setMetaForm({ ...metaForm, minimum_charge: e.target.value })}
                    />
                    {metaErrors.minimum_charge && (
                      <span className="field-error-text">{metaErrors.minimum_charge}</span>
                    )}
                  </div>

                  <div>
                    <label className="form-label">Handling Fee ({currSym})</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control mono tabular-nums"
                      value={metaForm.handling_fee}
                      onChange={(e) => setMetaForm({ ...metaForm, handling_fee: e.target.value })}
                    />
                    {metaErrors.handling_fee && (
                      <span className="field-error-text">{metaErrors.handling_fee}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={isSavingMeta}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={isSavingMeta}>
                  <Save size={13} />
                  <span>{isSavingMeta ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Extraction Audit Provenance Modal */}
      {isExtractionDetailsOpen && (
        <div className="modal-backdrop" onClick={() => setIsExtractionDetailsOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={16} color="var(--text-primary)" />
                <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>
                  Extraction Provenance & Audit Trail
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setIsExtractionDetailsOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="modal-body">
              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                }}
              >
                {[
                  { label: 'Document ID', value: doc.id, mono: true },
                  { label: 'Parser Engine', value: `${extractorInfo.label} (${extractorInfo.type})` },
                  { label: 'Overall Confidence', value: `${doc.overall_confidence || 0}%`, mono: true },
                  { label: 'Parsed Rate Tiers', value: `${doc.items?.length || 0}`, mono: true },
                  { label: 'Accessorial Rules', value: `${categorizedCharges.totalCount}`, mono: true },
                  { label: 'Flagged Tiers', value: `${lowConfidenceCount}`, mono: true },
                  { label: 'Extracted At', value: formatExtractedAt(doc.updated_at || doc.created_at), mono: true },
                  { label: 'Source Filename', value: doc.original_filename },
                ].map((row, idx, arr) => (
                  <div
                    key={row.label}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '12px',
                      padding: '8px 12px',
                      borderBottom: idx < arr.length - 1 ? '1px solid var(--border-color)' : 'none',
                      fontSize: '12.5px',
                    }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                    <span
                      className={row.mono ? 'mono tabular-nums' : ''}
                      style={{
                        fontWeight: 500,
                        color: 'var(--text-primary)',
                        maxWidth: '260px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={String(row.value)}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setIsExtractionDetailsOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
