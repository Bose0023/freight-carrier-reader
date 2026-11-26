import React, { useState, useEffect, useMemo } from 'react';
import { 
  ArrowLeft, 
  CheckCircle, 
  FileSpreadsheet, 
  FileText, 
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
  Fuel, 
  Receipt, 
  PackageCheck,
  Archive,
  Clock
} from 'lucide-react';
import EditableTable from '../components/EditableTable';
import { api } from '../api/client';
import { getCurrencySymbol, formatExtractedAt } from '../utils/formatters';

// Professional Date Formatter for Validity Periods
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

  if (startFormatted && endFormatted) {
    return `${startFormatted} – ${endFormatted}`;
  }
  if (startFormatted) {
    return `${startFormatted} – Not specified`;
  }
  if (endFormatted) {
    return `Not specified – ${endFormatted}`;
  }
  return null;
}

export default function DocumentDetails({ docId, setActiveTab, onNotify }) {
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState('table'); // 'table' or 'raw_text'
  const [copiedRaw, setCopiedRaw] = useState(false);

  // Edit Metadata Modal State
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSavingMeta, setIsSavingMeta] = useState(false);
  const [metaForm, setMetaForm] = useState({});
  const [metaErrors, setMetaErrors] = useState({});

  // Extraction Details Modal State
  const [isExtractionDetailsOpen, setIsExtractionDetailsOpen] = useState(false);

  const fetchDocument = async () => {
    try {
      setLoading(true);
      const data = await api.getDocument(docId);
      setDoc(data);
      initializeMetaForm(data);
    } catch (err) {
      if (onNotify) {
        onNotify(`Failed to fetch rate card: ${err.message}`, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  const initializeMetaForm = (data) => {
    setMetaForm({
      carrier_name: data.carrier_name || '',
      service_type: data.service_type || '',
      currency: data.currency || 'INR',
      effective_date: data.effective_date || data.validity_start || '',
      expiry_date: data.expiry_date || data.validity_end || '',
      fuel_surcharge_percent: data.fuel_surcharge_percent !== null && data.fuel_surcharge_percent !== undefined ? String(data.fuel_surcharge_percent) : '',
      handling_fee: data.handling_fee !== null && data.handling_fee !== undefined ? String(data.handling_fee) : '',
      minimum_charge: data.minimum_charge !== null && data.minimum_charge !== undefined ? String(data.minimum_charge) : '',
      dimensional_factor: data.dimensional_factor || '',
    });
    setMetaErrors({});
  };

  useEffect(() => {
    if (docId) {
      fetchDocument();
    } else {
      setLoading(false);
    }
  }, [docId]);

  // Open Edit Metadata Modal
  const openEditModal = () => {
    if (doc) {
      initializeMetaForm(doc);
      setIsEditModalOpen(true);
    }
  };

  // Validate and Save Metadata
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
        fuel_surcharge_percent: metaForm.fuel_surcharge_percent !== '' ? parseFloat(metaForm.fuel_surcharge_percent) : null,
        handling_fee: metaForm.handling_fee !== '' ? parseFloat(metaForm.handling_fee) : null,
        minimum_charge: metaForm.minimum_charge !== '' ? parseFloat(metaForm.minimum_charge) : null,
        dimensional_factor: metaForm.dimensional_factor.trim() || null,
      };

      const updated = await api.updateDocument(docId, payload);
      setDoc(updated);
      setIsEditModalOpen(false);
      if (onNotify) {
        onNotify('Rate card metadata updated successfully', 'success');
      }
    } catch (err) {
      if (onNotify) {
        onNotify(`Update failed: ${err.message}`, 'error');
      }
    } finally {
      setIsSavingMeta(false);
    }
  };

  const handleVerify = async () => {
    try {
      const verified = await api.verifyDocument(docId);
      setDoc(verified);
      if (onNotify) {
        onNotify('Rate card verified and locked!', 'success');
      }
    } catch (err) {
      if (onNotify) {
        onNotify(`Verification failed: ${err.message}`, 'error');
      }
    }
  };

  const handleUpdateItem = async (itemId, updatedData) => {
    try {
      const updated = await api.updateItem(docId, itemId, updatedData);
      setDoc((prev) => ({
        ...prev,
        items: prev.items.map((it) => (it.id === itemId ? updated : it)),
      }));
      if (onNotify) {
        onNotify('Rate tier saved', 'info');
      }
    } catch (err) {
      if (onNotify) {
        onNotify(`Save failed: ${err.message}`, 'error');
      }
    }
  };

  const handleAddItem = async (itemData) => {
    try {
      const newItem = await api.addItem(docId, itemData);
      setDoc((prev) => ({
        ...prev,
        items: [...prev.items, newItem],
      }));
      if (onNotify) {
        onNotify('New rate tier added', 'success');
      }
    } catch (err) {
      if (onNotify) {
        onNotify(`Failed to add item: ${err.message}`, 'error');
      }
    }
  };

  const handleDeleteItem = async (itemId) => {
    if (!window.confirm('Are you sure you want to delete this rate tier?')) return;
    try {
      await api.deleteItem(docId, itemId);
      setDoc((prev) => ({
        ...prev,
        items: prev.items.filter((it) => it.id !== itemId),
      }));
      if (onNotify) {
        onNotify('Rate tier deleted', 'info');
      }
    } catch (err) {
      if (onNotify) {
        onNotify(`Delete failed: ${err.message}`, 'error');
      }
    }
  };

  const handleReextract = async () => {
    try {
      if (onNotify) onNotify('Re-extracting document...', 'info');
      await api.triggerExtraction(docId);
      await fetchDocument();
      if (onNotify) onNotify('Re-extraction complete!', 'success');
    } catch (err) {
      if (onNotify) onNotify(`Re-extraction failed: ${err.message}`, 'error');
    }
  };

  const copyRawText = () => {
    if (doc?.raw_text) {
      navigator.clipboard.writeText(doc.raw_text);
      setCopiedRaw(true);
      setTimeout(() => setCopiedRaw(false), 2000);
      if (onNotify) onNotify('Raw document text copied to clipboard', 'info');
    }
  };

  // Structured Categorization of Additional Charges & Taxes
  const categorizedCharges = useMemo(() => {
    const rawSurcharges = doc?.field_confidences?.surcharges || {};
    const carrierSurcharges = [];
    const taxes = [];
    const otherCharges = [];

    Object.entries(rawSurcharges).forEach(([key, charge]) => {
      if (!charge || (charge.value === null && !charge.raw_rate)) return;
      const lowerKey = key.toLowerCase();
      const lowerName = (charge.charge_name || '').toLowerCase();

      // Taxes (GST, VAT, Sales Tax, Service Tax)
      if (
        lowerKey.includes('gst') ||
        lowerKey.includes('tax') ||
        lowerKey.includes('vat') ||
        lowerName.includes('gst') ||
        lowerName.includes('tax') ||
        lowerName.includes('vat')
      ) {
        taxes.push({ key, ...charge });
      }
      // Carrier operational surcharges (Fuel, Remote area, ODA, Residential, Peak)
      else if (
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
      }
      // Accessorials / Value-Added Services (COD, Insurance, Handling, etc.)
      else {
        otherCharges.push({ key, ...charge });
      }
    });

    return {
      carrierSurcharges,
      taxes,
      otherCharges,
      totalCount: carrierSurcharges.length + taxes.length + otherCharges.length
    };
  }, [doc]);

  const lowConfidenceCount = doc?.items?.filter((it) => it.needs_review || it.confidence_score < 80.0).length || 0;
  const totalTiers = doc?.items?.length || 0;

  // Real backend validated tiers count: tier must strictly pass validation
  const validatedTiers = useMemo(() => {
    if (!doc?.items) return 0;
    return doc.items.filter((it) => {
      if (doc.status === 'verified') return true;
      if (it.is_manually_edited) return true;
      return !it.needs_review && (it.confidence_score !== null && it.confidence_score !== undefined ? it.confidence_score >= 80.0 : false);
    }).length;
  }, [doc]);

  // Real backend errors count: document errors plus any structural row errors
  const extractionErrors = useMemo(() => {
    let count = 0;
    if (doc?.status === 'failed' || doc?.error_message) count += 1;
    if (doc?.items) {
      doc.items.forEach((it) => {
        if (!it.origin || !it.destination || it.base_rate === null || it.base_rate === undefined || isNaN(Number(it.base_rate))) {
          count += 1;
        }
      });
    }
    return count;
  }, [doc]);

  // Consistent status terminology: Extracted, Needs Review, Verified, Edited, Extraction Failed, No Rate Tiers Detected
  const documentStatus = useMemo(() => {
    if (doc?.status === 'verified') return 'Verified';
    if (doc?.status === 'Extraction Failed' || doc?.status === 'failed') return 'Extraction Failed';
    if (doc?.status === 'No Rate Tiers Detected') return 'No Rate Tiers Detected';
    if (totalTiers === 0) return doc?.status || 'No Rate Tiers Detected';
    if (lowConfidenceCount > 0 || doc?.status === 'Needs Review') return 'Needs Review';
    if (doc?.items?.some((it) => it.is_manually_edited)) return 'Edited';
    return 'Extracted';
  }, [doc, lowConfidenceCount, totalTiers]);

  // Extraction Method Label
  const getExtractorDisplayInfo = (extractor) => {
    const ext = (extractor || '').toLowerCase();
    if (ext === 'gemini') {
      return { label: 'AI Extracted (Gemini Pro)', isAI: true, type: 'LLM Multimodal' };
    }
    if (ext === 'openai') {
      return { label: 'AI Extracted (GPT-4o)', isAI: true, type: 'LLM Document Parsing' };
    }
    return { label: 'Automated Heuristic Extraction', isAI: false, type: 'Deterministic Parsing Engine' };
  };

  if (loading) {
    return (
      <div className="page-content" style={{ textAlign: 'center', padding: '100px 0' }}>
        <RefreshCw size={36} className="animate-spin" style={{ color: '#38bdf8', animation: 'spin 1s linear infinite' }} />
        <p style={{ marginTop: '16px', color: '#94a3b8' }}>Loading rate card details...</p>
      </div>
    );
  }

  if (!doc) {
    return (
      <div className="page-content" style={{ textAlign: 'center', padding: '80px 0' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '14px', background: 'rgba(239, 68, 68, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#f87171' }}>
          <AlertTriangle size={28} />
        </div>
        <h3 style={{ color: '#f8fafc', fontWeight: 700 }}>Rate card not found</h3>
        <p style={{ color: '#94a3b8', marginBottom: '20px' }}>The requested document could not be loaded or was deleted.</p>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setActiveTab('history')}
        >
          <ArrowLeft size={14} />
          <span>Back to Archive</span>
        </button>
      </div>
    );
  }

  const currSym = getCurrencySymbol(doc.currency);
  const formattedValidity = formatValidityPeriod(
    doc.validity_start || doc.effective_date,
    doc.validity_end || doc.expiry_date
  );
  const extractorInfo = getExtractorDisplayInfo(doc.extractor_used);

  // Render a single surcharge / tax / accessorial card with natural, non-truncated wrapping
  const renderChargeCard = (sVal) => {
    let displayVal = sVal.raw_rate;
    if (!displayVal) {
      if (sVal.unit === '%') {
        displayVal = sVal.basis ? `${sVal.value}% of ${sVal.basis.toLowerCase()}` : `${sVal.value}%`;
      } else if (sVal.charge_type === 'monetary') {
        displayVal = sVal.basis && sVal.basis.toLowerCase().includes('shipment')
          ? `${currSym}${Number(sVal.value).toLocaleString()}/shipment`
          : `${currSym}${Number(sVal.value).toLocaleString()}`;
      } else {
        displayVal = `${sVal.value}`;
      }
    }

    const isPercent = sVal.unit === '%' || (typeof displayVal === 'string' && displayVal.includes('%'));
    const basisAlreadyInRate = sVal.basis && typeof displayVal === 'string' && displayVal.toLowerCase().includes(sVal.basis.toLowerCase());

    return (
      <div key={sVal.key} className="charge-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', marginBottom: '8px' }}>
          <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {sVal.charge_name}
          </span>
          {sVal.unit && (
            <span style={{ fontSize: '0.68rem', color: '#cbd5e1', background: 'rgba(255,255,255,0.06)', padding: '2px 6px', borderRadius: '4px', fontWeight: 500, whiteSpace: 'nowrap' }}>
              {sVal.unit === '%' ? 'Rate %' : 'Flat Fee'}
            </span>
          )}
        </div>

        <div
          style={{
            fontSize: '1.05rem',
            fontWeight: 700,
            fontFamily: 'var(--font-mono)',
            color: isPercent ? '#fbbf24' : '#34d399',
            lineHeight: 1.35,
            wordBreak: 'normal',
            overflowWrap: 'break-word',
            marginBottom: '6px'
          }}
        >
          {displayVal}
        </div>

        <div style={{ fontSize: '0.74rem', color: '#94a3b8', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          {sVal.basis && !basisAlreadyInRate && (
            <span>Basis: <strong style={{ color: '#cbd5e1', fontWeight: 500 }}>{sVal.basis}</strong></span>
          )}
          {sVal.minimum && (
            <span>Min: <strong style={{ color: '#cbd5e1', fontWeight: 500 }}>{currSym}{sVal.minimum}</strong></span>
          )}
        </div>

        {sVal.remarks && sVal.remarks !== displayVal && (
          <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '6px', overflowWrap: 'break-word' }} title={sVal.remarks}>
            {sVal.remarks}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="page-content">
      {/* Navigation & Header Actions Bar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setActiveTab('upload')}
              title="Return to Upload & Extract"
            >
              <ArrowLeft size={14} />
              <span>Upload & Extract</span>
            </button>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setActiveTab('history')}
              title="Return to Rate Card Archive"
            >
              <Archive size={14} />
              <span>Rate Card Archive</span>
            </button>
          </div>

          <div style={{ borderLeft: '1px solid rgba(255, 255, 255, 0.1)', paddingLeft: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.1)', padding: '2px 8px', borderRadius: '4px' }}>
                Rate Agreement Details
              </span>
              <span className={`status-badge status-${documentStatus.toLowerCase().replace(/\s+/g, '-')}`}>
                {documentStatus}
              </span>
            </div>
            <h2 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#f8fafc', margin: '4px 0 0' }}>
              {doc.carrier_name || 'Carrier Agreement'}
            </h2>
            <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={12} color="#38bdf8" />
              <span>Extracted At:</span>
              <span style={{ color: '#cbd5e1', fontWeight: 600 }}>{formatExtractedAt(doc.updated_at || doc.created_at)}</span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleReextract}
            title="Re-run extraction pipeline"
          >
            <RefreshCw size={13} />
            <span>Re-extract</span>
          </button>

          {doc.status !== 'verified' && (
            <button
              type="button"
              className="btn btn-success btn-sm"
              onClick={handleVerify}
            >
              <CheckCircle size={14} />
              <span>Mark as Verified</span>
            </button>
          )}

          <a
            href={api.getExportExcelUrl(docId)}
            className="btn btn-primary btn-sm"
            download
            title="Download formatted Excel workbook"
          >
            <FileSpreadsheet size={14} />
            <span>Export Excel</span>
          </a>

          <a
            href={api.getExportCsvUrl(docId)}
            className="btn btn-outline btn-sm"
            download
            title="Download CSV rate matrix"
          >
            <FileDown size={14} color="#fbbf24" />
            <span>Export CSV</span>
          </a>

          <a
            href={api.getExportJsonUrl(docId)}
            className="btn btn-outline btn-sm"
            download
            title="Download structured JSON"
          >
            <FileDown size={14} color="#38bdf8" />
            <span>Export JSON</span>
          </a>
        </div>
      </div>

      {/* Extraction Quality & Provenance Summary Strip (Top) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '20px' }}>
        {/* Metric 1: Extraction Confidence */}
        <div style={{ background: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '14px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
            Extraction Confidence
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 800, color: (doc.overall_confidence || 0) >= 90 ? '#34d399' : '#fbbf24', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
            {doc.overall_confidence ? `${Math.round(doc.overall_confidence)}%` : '0%'}{' '}
            <span style={{ fontSize: '1.05rem', fontWeight: 700, fontFamily: 'var(--font-sans)', color: '#f8fafc' }}>
              Confidence
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '4px' }}>
            Weighted tabular and field recognition score
          </div>
        </div>

        {/* Metric 2: Extraction Summary */}
        <div style={{ background: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '14px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
            Extraction Summary
          </div>
          <div style={{ fontSize: '1.18rem', fontWeight: 700, color: '#38bdf8', marginTop: '6px', whiteSpace: 'nowrap' }}>
            <span style={{ color: '#f8fafc', fontFamily: 'var(--font-mono)', fontWeight: 800 }}>{totalTiers}</span> tiers{' '}
            <span style={{ color: '#64748b' }}>·</span>{' '}
            <span style={{ color: '#f8fafc', fontFamily: 'var(--font-mono)', fontWeight: 800 }}>{categorizedCharges.totalCount}</span> charges{' '}
            <span style={{ color: '#64748b' }}>·</span>{' '}
            <span style={{ color: extractionErrors > 0 ? '#f87171' : '#34d399', fontFamily: 'var(--font-mono)', fontWeight: 800 }}>{extractionErrors}</span> errors
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '4px' }}>
            {categorizedCharges.carrierSurcharges.length} surcharges · {categorizedCharges.taxes.length} taxes · {categorizedCharges.otherCharges.length} accessorials
          </div>
        </div>

        {/* Metric 3: Validation Status */}
        <div style={{ background: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '14px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
            Validation Status
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
            {validatedTiers === totalTiers && totalTiers > 0 ? (
              <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#34d399', display: 'flex', alignItems: 'center', gap: '7px', fontFamily: 'var(--font-mono)' }}>
                <CheckCircle size={18} color="#34d399" />
                <span>{validatedTiers}/{totalTiers} <span style={{ fontFamily: 'var(--font-sans)', fontSize: '1.05rem', fontWeight: 700 }}>Tiers Validated</span></span>
              </span>
            ) : (
              <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#fbbf24', display: 'flex', alignItems: 'center', gap: '7px', fontFamily: 'var(--font-mono)' }}>
                <AlertTriangle size={18} color="#fbbf24" />
                <span>{validatedTiers}/{totalTiers} <span style={{ fontFamily: 'var(--font-sans)', fontSize: '1.05rem', fontWeight: 700 }}>Tiers Validated</span></span>
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.72rem', color: validatedTiers === totalTiers && totalTiers > 0 ? '#34d399' : '#fbbf24', marginTop: '4px' }}>
            {validatedTiers === totalTiers && totalTiers > 0
              ? 'All rate slabs pass quality criteria'
              : `${totalTiers - validatedTiers} tier(s) flagged for manual verification`}
          </div>
        </div>

        {/* Metric 4: Source Information */}
        <div style={{ background: 'rgba(15, 23, 42, 0.65)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '10px', padding: '14px 18px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', fontWeight: 600 }}>
              Source Information
            </div>
            <button
              type="button"
              onClick={() => setIsExtractionDetailsOpen(true)}
              style={{ background: 'transparent', border: 'none', color: '#38bdf8', fontSize: '0.72rem', cursor: 'pointer', padding: 0, fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}
              title="Inspect extraction methodology and pipeline metadata"
            >
              <Info size={12} /> Details
            </button>
          </div>
          <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '4px' }} title={doc.original_filename}>
            {doc.original_filename}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
            <span style={{ background: 'rgba(255,255,255,0.06)', padding: '1px 5px', borderRadius: '3px', color: '#cbd5e1', fontWeight: 600 }}>
              {(doc.file_type || 'XLSX').toUpperCase()}
            </span>
            <span>·</span>
            <span>{(doc.file_size_bytes / 1024).toFixed(1)} KB</span>
            <span>·</span>
            <span style={{ color: '#38bdf8' }}>{extractorInfo.label.replace('AI Extracted ', '').replace('Automated ', '')}</span>
            <span>·</span>
            <span style={{ color: (doc.overall_confidence || 0) >= 90 ? '#34d399' : '#fbbf24', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
              {Math.round(doc.overall_confidence || 0)}% Conf.
            </span>
          </div>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: '5px', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <Clock size={11} color="#38bdf8" />
            <span>Extracted:</span>
            <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{formatExtractedAt(doc.updated_at || doc.created_at)}</span>
          </div>
        </div>
      </div>

      {/* Rate Card Metadata Main Card */}
      <div className="card" style={{ marginBottom: '24px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '18px', paddingBottom: '14px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: '#f8fafc' }}>
              Agreement Parameters & Rules
            </h3>
            <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
              Base freight rating configuration extracted from tariff schedule
            </span>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={openEditModal}
          >
            <Edit3 size={13} />
            <span>Edit Metadata</span>
          </button>
        </div>

        {/* Metadata Tiles Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '12px' }}>
          {/* Tile 1: Service Level */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Service Level</span>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#f8fafc', marginTop: '4px' }}>
              {doc.service_type || <span style={{ color: '#64748b', fontStyle: 'italic', fontWeight: 400 }}>Not specified</span>}
            </div>
          </div>

          {/* Tile 2: Currency */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Currency</span>
            <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#38bdf8', marginTop: '4px' }}>
              {doc.currency} ({currSym})
            </div>
          </div>

          {/* Tile 3: Validity Period */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Validity Period</span>
            <div style={{ fontWeight: 600, fontSize: '0.86rem', color: '#f8fafc', marginTop: '4px' }}>
              {formattedValidity || <span style={{ color: '#64748b', fontStyle: 'italic', fontWeight: 400 }}>Not specified</span>}
            </div>
          </div>

          {/* Tile 4: Fuel Surcharge (Summary) */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Fuel Surcharge</span>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#f8fafc', marginTop: '4px' }}>
              {doc.fuel_surcharge_percent !== null && doc.fuel_surcharge_percent !== undefined ? (
                <span>{doc.fuel_surcharge_percent}% <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>(Base freight)</span></span>
              ) : (
                <span style={{ color: '#64748b', fontStyle: 'italic', fontWeight: 400 }}>Not specified</span>
              )}
            </div>
          </div>

          {/* Tile 5: Minimum Charge */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Minimum Charge</span>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#f8fafc', marginTop: '4px' }}>
              {doc.minimum_charge !== null && doc.minimum_charge !== undefined ? (
                `${currSym}${doc.minimum_charge.toFixed(2)}`
              ) : (
                <span style={{ color: '#64748b', fontStyle: 'italic', fontWeight: 400 }}>Not applicable</span>
              )}
            </div>
          </div>

          {/* Tile 6: Handling Fee */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Handling Fee</span>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#f8fafc', marginTop: '4px' }}>
              {doc.handling_fee !== null && doc.handling_fee !== undefined ? (
                `${currSym}${doc.handling_fee.toFixed(2)}`
              ) : (
                <span style={{ color: '#64748b', fontStyle: 'italic', fontWeight: 400 }}>Not applicable</span>
              )}
            </div>
          </div>

          {/* Tile 7: Dimensional Factor */}
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '12px 14px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ fontSize: '0.72rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600 }}>Volumetric Divisor</span>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#f8fafc', marginTop: '4px' }}>
              {doc.dimensional_factor || <span style={{ color: '#64748b', fontStyle: 'italic', fontWeight: 400 }}>Not specified</span>}
            </div>
          </div>
        </div>

        {/* Separated Sections: A. Carrier Surcharges, B. Taxes, C. Other Charges */}
        {categorizedCharges.totalCount > 0 && (
          <div style={{ marginTop: '24px', borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '20px' }}>
            {/* Section A: Carrier Surcharges */}
            {categorizedCharges.carrierSurcharges.length > 0 && (
              <div style={{ marginBottom: '22px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Fuel size={15} color="#38bdf8" />
                    <h4 style={{ fontSize: '0.92rem', color: '#f8fafc', fontWeight: 700, margin: 0 }}>
                      Carrier Operational Surcharges
                    </h4>
                    <span style={{ fontSize: '0.72rem', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.1)', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                      {categorizedCharges.carrierSurcharges.length} Defined
                    </span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    Applied dynamically to base freight rate
                  </span>
                </div>

                <div className="charges-grid">
                  {categorizedCharges.carrierSurcharges.map(renderChargeCard)}
                </div>
              </div>
            )}

            {/* Section B: Government Taxes & Statutory Levies */}
            {categorizedCharges.taxes.length > 0 && (
              <div style={{ marginBottom: '22px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Receipt size={15} color="#a78bfa" />
                    <h4 style={{ fontSize: '0.92rem', color: '#f8fafc', fontWeight: 700, margin: 0 }}>
                      Government Taxes & Statutory Levies
                    </h4>
                    <span style={{ fontSize: '0.72rem', color: '#a78bfa', background: 'rgba(167, 139, 250, 0.12)', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                      {categorizedCharges.taxes.length} Defined
                    </span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    Applicable statutory tax on net freight & accessorials
                  </span>
                </div>

                <div className="charges-grid">
                  {categorizedCharges.taxes.map(renderChargeCard)}
                </div>
              </div>
            )}

            {/* Section C: Value-Added & Accessorial Services */}
            {categorizedCharges.otherCharges.length > 0 && (
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <PackageCheck size={15} color="#34d399" />
                    <h4 style={{ fontSize: '0.92rem', color: '#f8fafc', fontWeight: 700, margin: 0 }}>
                      Value-Added & Accessorial Services
                    </h4>
                    <span style={{ fontSize: '0.72rem', color: '#34d399', background: 'rgba(16, 185, 129, 0.12)', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                      {categorizedCharges.otherCharges.length} Defined
                    </span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    Special handling, cash-on-delivery, and cargo protection fees
                  </span>
                </div>

                <div className="charges-grid">
                  {categorizedCharges.otherCharges.map(renderChargeCard)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* View Switcher: Table vs Raw Text Inspector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '20px', marginBottom: '16px' }}>
        <button
          type="button"
          className={`btn btn-sm ${activeView === 'table' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveView('table')}
        >
          <FileSpreadsheet size={14} />
          <span>Extracted Rate Matrix ({doc.items?.length || 0})</span>
        </button>

        <button
          type="button"
          className={`btn btn-sm ${activeView === 'raw_text' ? 'btn-primary' : 'btn-outline'}`}
          onClick={() => setActiveView('raw_text')}
        >
          <FileText size={14} />
          <span>Raw Document Inspector</span>
        </button>
      </div>

      {/* Main Content Area */}
      {activeView === 'table' ? (
        <EditableTable
          items={doc.items}
          currency={doc.currency}
          isDocumentVerified={doc.status === 'verified'}
          onUpdateItem={handleUpdateItem}
          onAddItem={handleAddItem}
          onDeleteItem={handleDeleteItem}
        />
      ) : (
        <div className="card" style={{ position: 'relative' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ margin: 0, fontSize: '0.95rem' }}>Raw OCR / Ingested Document Text</h4>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={copyRawText}
            >
              {copiedRaw ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
              <span>{copiedRaw ? 'Copied!' : 'Copy Text'}</span>
            </button>
          </div>
          <pre
            style={{
              background: '#090d16',
              padding: '16px',
              borderRadius: '8px',
              overflowX: 'auto',
              maxHeight: '500px',
              fontSize: '0.8rem',
              color: '#94a3b8',
              lineHeight: '1.6',
              fontFamily: 'var(--font-mono)',
              border: '1px solid rgba(255,255,255,0.05)',
            }}
          >
            {doc.raw_text || 'No raw text available for this document format.'}
          </pre>
        </div>
      )}

      {/* Edit Metadata Modal Dialog */}
      {isEditModalOpen && (
        <div className="modal-backdrop" onClick={() => !isSavingMeta && setIsEditModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(56, 189, 248, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8' }}>
                  <Edit3 size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#f8fafc' }}>
                    Edit Rate Card Metadata
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                    Update carrier, service mode, validity, and tariff rules
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ border: 'none', padding: '4px' }}
                onClick={() => !isSavingMeta && setIsEditModalOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveMetadata}>
              <div className="modal-body" style={{ padding: '20px 24px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                  {/* Carrier Name */}
                  <div>
                    <label className="form-label">Carrier Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={metaForm.carrier_name}
                      onChange={(e) => setMetaForm({ ...metaForm, carrier_name: e.target.value })}
                      placeholder="e.g. ExpressGo Logistics"
                    />
                    {metaErrors.carrier_name && (
                      <span style={{ fontSize: '0.72rem', color: '#f87171', marginTop: '2px', display: 'block' }}>
                        {metaErrors.carrier_name}
                      </span>
                    )}
                  </div>

                  {/* Service Mode */}
                  <div>
                    <label className="form-label">Service Level / Mode</label>
                    <input
                      type="text"
                      className="form-control"
                      value={metaForm.service_type}
                      onChange={(e) => setMetaForm({ ...metaForm, service_type: e.target.value })}
                      placeholder="e.g. Air Express, Ground Cargo"
                    />
                  </div>

                  {/* Currency */}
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
                      <option value="AED">AED (AED)</option>
                      <option value="SGD">SGD (S$)</option>
                    </select>
                  </div>

                  {/* Dimensional Factor */}
                  <div>
                    <label className="form-label">Dimensional Divisor</label>
                    <input
                      type="text"
                      className="form-control"
                      value={metaForm.dimensional_factor}
                      onChange={(e) => setMetaForm({ ...metaForm, dimensional_factor: e.target.value })}
                      placeholder="e.g. 5000 cc/kg"
                    />
                  </div>

                  {/* Validity Start */}
                  <div>
                    <label className="form-label">Validity Start Date</label>
                    <input
                      type="text"
                      className="form-control"
                      value={metaForm.effective_date}
                      onChange={(e) => setMetaForm({ ...metaForm, effective_date: e.target.value })}
                      placeholder="YYYY-MM-DD or 01 Apr 2026"
                    />
                  </div>

                  {/* Validity End */}
                  <div>
                    <label className="form-label">Validity Expiry Date</label>
                    <input
                      type="text"
                      className="form-control"
                      value={metaForm.expiry_date}
                      onChange={(e) => setMetaForm({ ...metaForm, expiry_date: e.target.value })}
                      placeholder="YYYY-MM-DD or 31 Mar 2027"
                    />
                  </div>

                  {/* Fuel Surcharge % */}
                  <div>
                    <label className="form-label">Fuel Surcharge (%)</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control"
                      value={metaForm.fuel_surcharge_percent}
                      onChange={(e) => setMetaForm({ ...metaForm, fuel_surcharge_percent: e.target.value })}
                      placeholder="e.g. 18.0"
                    />
                    {metaErrors.fuel_surcharge_percent && (
                      <span style={{ fontSize: '0.72rem', color: '#f87171', marginTop: '2px', display: 'block' }}>
                        {metaErrors.fuel_surcharge_percent}
                      </span>
                    )}
                  </div>

                  {/* Minimum Charge */}
                  <div>
                    <label className="form-label">Minimum Charge ({currSym})</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control"
                      value={metaForm.minimum_charge}
                      onChange={(e) => setMetaForm({ ...metaForm, minimum_charge: e.target.value })}
                      placeholder="e.g. 250.00"
                    />
                    {metaErrors.minimum_charge && (
                      <span style={{ fontSize: '0.72rem', color: '#f87171', marginTop: '2px', display: 'block' }}>
                        {metaErrors.minimum_charge}
                      </span>
                    )}
                  </div>

                  {/* Handling Fee */}
                  <div>
                    <label className="form-label">Handling Fee ({currSym})</label>
                    <input
                      type="number"
                      step="any"
                      className="form-control"
                      value={metaForm.handling_fee}
                      onChange={(e) => setMetaForm({ ...metaForm, handling_fee: e.target.value })}
                      placeholder="e.g. 50.00"
                    />
                    {metaErrors.handling_fee && (
                      <span style={{ fontSize: '0.72rem', color: '#f87171', marginTop: '2px', display: 'block' }}>
                        {metaErrors.handling_fee}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="modal-footer" style={{ background: '#0b1120', borderTop: '1px solid rgba(255, 255, 255, 0.08)', padding: '16px 24px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={isSavingMeta}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={isSavingMeta}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Save size={13} />
                  <span>{isSavingMeta ? 'Saving Changes...' : 'Save Metadata'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Extraction Details Interactive Modal */}
      {isExtractionDetailsOpen && (
        <div className="modal-backdrop" onClick={() => setIsExtractionDetailsOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(56, 189, 248, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8' }}>
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#f8fafc' }}>
                    Extraction Provenance & Metadata
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                    Automated parsing audit trail and pipeline diagnostics
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ border: 'none', padding: '4px' }}
                onClick={() => setIsExtractionDetailsOpen(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '20px 24px' }}>
              <div style={{ background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '8px', padding: '16px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Extraction Engine</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#38bdf8' }}>
                    {extractorInfo.label}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Engine Methodology</span>
                  <span style={{ fontSize: '0.82rem', color: '#f8fafc', fontWeight: 500 }}>
                    {extractorInfo.type}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Overall Confidence Score</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: doc.overall_confidence >= 90 ? '#34d399' : '#fbbf24', fontFamily: 'var(--font-mono)' }}>
                    {doc.overall_confidence ? `${doc.overall_confidence}%` : '0%'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Rate Tiers Parsed</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                    {doc.items?.length || 0} rows
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Surcharges & Taxes</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                    {categorizedCharges.totalCount} accessorial rules
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Tiers Requiring Review</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: lowConfidenceCount > 0 ? '#fbbf24' : '#34d399', fontFamily: 'var(--font-mono)' }}>
                    {lowConfidenceCount} flagged
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Extracted At</span>
                  <span style={{ fontSize: '0.82rem', color: '#f8fafc', fontWeight: 600 }}>
                    {formatExtractedAt(doc.updated_at || doc.created_at)}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Source Ingested File</span>
                  <span style={{ fontSize: '0.82rem', color: '#cbd5e1', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={doc.original_filename}>
                    {doc.original_filename}
                  </span>
                </div>
              </div>

              <p style={{ fontSize: '0.78rem', color: '#94a3b8', margin: 0, lineHeight: 1.5 }}>
                ℹ️ Extraction scores represent weighted field verification across rate slabs, zone mappings, currency preservation, and accessorial rule matching.
              </p>
            </div>

            <div className="modal-footer" style={{ background: '#0b1120', borderTop: '1px solid rgba(255, 255, 255, 0.08)', padding: '16px 24px', display: 'flex', justifyContent: 'flex-end' }}>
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
