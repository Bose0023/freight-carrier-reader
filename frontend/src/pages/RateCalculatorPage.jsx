import React, { useState, useEffect } from 'react';
import {
  Calculator,
  Scale,
  Box,
  Layers,
  Info,
  AlertCircle,
  CheckCircle,
  FileText,
  RotateCcw,
  Tag,
} from 'lucide-react';
import { api } from '../api/client';

export default function RateCalculatorPage({ setActiveTab, onNotify }) {
  // Carrier and metadata list from actual stored rate cards
  const [carrierMetaList, setCarrierMetaList] = useState([]);
  const [carriers, setCarriers] = useState([]);
  const [services, setServices] = useState([]);
  const [originSuggestions, setOriginSuggestions] = useState([]);
  const [destinationSuggestions, setDestinationSuggestions] = useState([]);
  const [loadingCarriers, setLoadingCarriers] = useState(true);

  // Form input state
  const [formData, setFormData] = useState({
    carrier: '',
    origin: '',
    destination: '',
    service: '',
    weight: '',
    weightUnit: 'kg',
    length: '',
    width: '',
    height: '',
    dimensionUnit: 'cm',
    quantity: '',
  });

  // Validation errors, calculation result & submission state
  const [errors, setErrors] = useState({});
  const [isCalculating, setIsCalculating] = useState(false);
  const [hasCalculated, setHasCalculated] = useState(false);
  const [calcResult, setCalcResult] = useState(null);
  const [calcError, setCalcError] = useState(null);

  // Load real carriers and metadata from stored rate card documents on mount
  useEffect(() => {
    async function loadCalculatorMetadata() {
      try {
        setLoadingCarriers(true);
        const metaRes = await api.getCalculatorMeta();
        
        if (metaRes && Array.isArray(metaRes.carriers) && metaRes.carriers.length > 0) {
          setCarrierMetaList(metaRes.carriers);
          const carrierNames = metaRes.carriers.map((c) => c.carrier_name).sort();
          setCarriers(carrierNames);
        } else {
          // Fallback: check documents directly if meta returned empty list
          const docs = await api.listDocuments();
          if (Array.isArray(docs) && docs.length > 0) {
            const uniqueCarriers = [
              ...new Set(docs.map((d) => d.carrier_name).filter(Boolean)),
            ].sort();
            setCarriers(uniqueCarriers);
          } else {
            setCarriers([]);
          }
        }
      } catch (err) {
        console.warn('Could not load calculator metadata:', err);
      } finally {
        setLoadingCarriers(false);
      }
    }

    loadCalculatorMetadata();
  }, []);

  // Update dynamic services and route suggestions when selected carrier changes
  useEffect(() => {
    if (!formData.carrier) {
      setServices([]);
      setOriginSuggestions([]);
      setDestinationSuggestions([]);
      return;
    }

    const matchedCarrier = carrierMetaList.find(
      (c) => c.carrier_name.toLowerCase() === formData.carrier.toLowerCase()
    );

    if (matchedCarrier) {
      setServices(matchedCarrier.services || []);
      setOriginSuggestions(matchedCarrier.origins || []);
      setDestinationSuggestions(matchedCarrier.destinations || []);
    } else {
      setServices([]);
      setOriginSuggestions([]);
      setDestinationSuggestions([]);
    }
  }, [formData.carrier, carrierMetaList]);

  // Field change handler with error clearance
  const handleChange = (field, value) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      // If carrier changed and previous service is not valid for new carrier, reset service
      if (field === 'carrier' && prev.service) {
        const nextCarrierMeta = carrierMetaList.find(
          (c) => c.carrier_name.toLowerCase() === value.toLowerCase()
        );
        if (nextCarrierMeta && !nextCarrierMeta.services.includes(prev.service)) {
          updated.service = '';
        }
      }
      return updated;
    });

    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  // Validation logic
  const validateForm = () => {
    const nextErrors = {};

    // Carrier validation
    if (!formData.carrier.trim()) {
      nextErrors.carrier = 'Carrier selection is required.';
    }

    // Origin validation
    if (!formData.origin.trim()) {
      nextErrors.origin = 'Origin location is required.';
    }

    // Destination validation
    if (!formData.destination.trim()) {
      nextErrors.destination = 'Destination location is required.';
    }

    // Weight validation
    if (!formData.weight || String(formData.weight).trim() === '') {
      nextErrors.weight = 'Weight is required.';
    } else {
      const numWeight = Number(formData.weight);
      if (isNaN(numWeight)) {
        nextErrors.weight = 'Weight must be a valid number.';
      } else if (numWeight <= 0) {
        nextErrors.weight = 'Weight must be greater than 0.';
      }
    }

    // Optional dimensional validations
    if (formData.length && (isNaN(Number(formData.length)) || Number(formData.length) < 0)) {
      nextErrors.length = 'Length cannot be negative.';
    }
    if (formData.width && (isNaN(Number(formData.width)) || Number(formData.width) < 0)) {
      nextErrors.width = 'Width cannot be negative.';
    }
    if (formData.height && (isNaN(Number(formData.height)) || Number(formData.height) < 0)) {
      nextErrors.height = 'Height cannot be negative.';
    }
    if (formData.quantity && (isNaN(Number(formData.quantity)) || Number(formData.quantity) < 1)) {
      nextErrors.quantity = 'Quantity must be 1 or more.';
    }

    return nextErrors;
  };

  // Calculate Rate click handler (Stage 2: Real API execution)
  const handleCalculate = async (e) => {
    e.preventDefault();
    const validationErrors = validateForm();

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setHasCalculated(false);
      setCalcResult(null);
      setCalcError(null);
      if (onNotify) {
        onNotify('Please complete all required fields correctly.', 'error');
      }
      return;
    }

    setErrors({});
    setIsCalculating(true);
    setCalcError(null);

    try {
      const payload = {
        carrier: formData.carrier.trim(),
        origin: formData.origin.trim(),
        destination: formData.destination.trim(),
        service: formData.service.trim() || undefined,
        weight: parseFloat(formData.weight),
        weight_unit: formData.weightUnit || 'kg',
        quantity: formData.quantity ? parseInt(formData.quantity, 10) : 1,
        length: formData.length ? parseFloat(formData.length) : undefined,
        width: formData.width ? parseFloat(formData.width) : undefined,
        height: formData.height ? parseFloat(formData.height) : undefined,
        dimension_unit: formData.dimensionUnit || 'cm',
      };

      const res = await api.calculateRate(payload);
      setHasCalculated(true);

      if (res && res.success) {
        setCalcResult(res);
        setCalcError(null);
        if (res.history_warning) {
          if (onNotify) {
            onNotify(res.history_warning, 'warning');
          }
        } else if (onNotify) {
          onNotify(`Freight calculated successfully${res.calculation_id ? ` (ID: ${res.calculation_id})` : ''}.`, 'success');
        }
      } else {
        setCalcResult(null);
        const errMsg = res?.message || 'Calculation could not be completed for the given shipment.';
        setCalcError(errMsg);
        if (onNotify) {
          onNotify(errMsg, 'error');
        }
      }
    } catch (err) {
      setHasCalculated(true);
      setCalcResult(null);
      const errMsg = err.message || 'Failed to connect to rate calculation engine.';
      setCalcError(errMsg);
      if (onNotify) {
        onNotify(errMsg, 'error');
      }
    } finally {
      setIsCalculating(false);
    }
  };

  // Reset form handler
  const handleReset = () => {
    setFormData({
      carrier: '',
      origin: '',
      destination: '',
      service: '',
      weight: '',
      weightUnit: 'kg',
      length: '',
      width: '',
      height: '',
      dimensionUnit: 'cm',
      quantity: '',
    });
    setErrors({});
    setHasCalculated(false);
    setCalcResult(null);
    setCalcError(null);
  };

  return (
    <div className="page-content" style={{ maxWidth: '1280px', margin: '0 auto' }}>
      {/* Page Header */}
      <div style={{ marginBottom: '28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '6px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '8px',
              background: 'linear-gradient(135deg, rgba(2,132,199,0.3), rgba(99,102,241,0.3))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#38bdf8',
              border: '1px solid rgba(56,189,248,0.3)'
            }}
          >
            <Calculator size={20} />
          </div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: 700, margin: 0 }}>Rate Calculator</h2>
          <span
            style={{
              background: 'rgba(34, 197, 94, 0.12)',
              color: '#4ade80',
              border: '1px solid rgba(34, 197, 94, 0.3)',
              padding: '2px 8px',
              borderRadius: '12px',
              fontSize: '0.72rem',
              fontWeight: 700,
              letterSpacing: '0.04em'
            }}
          >
            STAGE 2 ACTIVE
          </span>
        </div>
        <p style={{ color: '#94a3b8', fontSize: '0.92rem', marginLeft: '48px' }}>
          Calculate freight charges using your actual carrier rate cards.
        </p>
      </div>

      {/* Main Two-Column Layout */}
      <div className="calculator-layout-grid">
        {/* ==================================================== */}
        {/* LEFT COLUMN: CALCULATION INPUT FORM                  */}
        {/* ==================================================== */}
        <div className="card">
          <div className="card-header" style={{ paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
            <h3 className="card-title" style={{ fontSize: '1.1rem' }}>
              <Scale size={18} color="#38bdf8" />
              <span>Shipment Parameters</span>
            </h3>
            {(hasCalculated || formData.carrier) && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleReset}
                title="Reset calculator inputs"
              >
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>
            )}
          </div>

          <form onSubmit={handleCalculate} noValidate style={{ marginTop: '20px' }}>
            {/* Carrier Field */}
            <div style={{ marginBottom: '18px' }}>
              <label className="form-label" htmlFor="calc-carrier">
                Carrier <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <select
                  id="calc-carrier"
                  className={`form-control ${errors.carrier ? 'input-error' : ''}`}
                  value={formData.carrier}
                  onChange={(e) => handleChange('carrier', e.target.value)}
                  disabled={loadingCarriers || isCalculating}
                >
                  <option value="">
                    {loadingCarriers
                      ? 'Loading stored carriers...'
                      : carriers.length > 0
                      ? 'Select a carrier...'
                      : 'No stored carriers found (upload rate cards first)'}
                  </option>
                  {carriers.map((carrierName) => (
                    <option key={carrierName} value={carrierName}>
                      {carrierName}
                    </option>
                  ))}
                </select>
              </div>
              {errors.carrier && (
                <div className="field-error-text">
                  <AlertCircle size={13} />
                  <span>{errors.carrier}</span>
                </div>
              )}
              {carriers.length === 0 && !loadingCarriers && (
                <p style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '6px' }}>
                  No carrier rate cards loaded yet. You can upload rate cards in{' '}
                  <span
                    onClick={() => setActiveTab && setActiveTab('upload')}
                    style={{ color: '#38bdf8', cursor: 'pointer', textDecoration: 'underline' }}
                  >
                    Upload & Extract
                  </span>{' '}
                  to populate your carriers.
                </p>
              )}
            </div>

            {/* Origin & Destination Row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '18px' }}>
              {/* Origin */}
              <div>
                <label className="form-label" htmlFor="calc-origin">
                  Origin <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="calc-origin"
                    type="text"
                    list="calc-origin-suggestions"
                    className={`form-control ${errors.origin ? 'input-error' : ''}`}
                    placeholder="e.g. Zone 1 (Northeast) or Chicago"
                    value={formData.origin}
                    onChange={(e) => handleChange('origin', e.target.value)}
                    disabled={isCalculating}
                  />
                  {originSuggestions.length > 0 && (
                    <datalist id="calc-origin-suggestions">
                      {originSuggestions.map((orig) => (
                        <option key={orig} value={orig} />
                      ))}
                    </datalist>
                  )}
                </div>
                {errors.origin && (
                  <div className="field-error-text">
                    <AlertCircle size={13} />
                    <span>{errors.origin}</span>
                  </div>
                )}
              </div>

              {/* Destination */}
              <div>
                <label className="form-label" htmlFor="calc-destination">
                  Destination <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="calc-destination"
                    type="text"
                    list="calc-dest-suggestions"
                    className={`form-control ${errors.destination ? 'input-error' : ''}`}
                    placeholder="e.g. Zone 2 (Mid-Atlantic) or Frankfurt"
                    value={formData.destination}
                    onChange={(e) => handleChange('destination', e.target.value)}
                    disabled={isCalculating}
                  />
                  {destinationSuggestions.length > 0 && (
                    <datalist id="calc-dest-suggestions">
                      {destinationSuggestions.map((dest) => (
                        <option key={dest} value={dest} />
                      ))}
                    </datalist>
                  )}
                </div>
                {errors.destination && (
                  <div className="field-error-text">
                    <AlertCircle size={13} />
                    <span>{errors.destination}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Service & Quantity Row */}
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '16px', marginBottom: '18px' }}>
              {/* Service */}
              <div>
                <label className="form-label" htmlFor="calc-service">
                  Service Level <span style={{ color: '#64748b', fontWeight: 400 }}>(Optional)</span>
                </label>
                <select
                  id="calc-service"
                  className="form-control"
                  value={formData.service}
                  onChange={(e) => handleChange('service', e.target.value)}
                  disabled={isCalculating}
                >
                  <option value="">Any / Default Service</option>
                  {services.map((srv) => (
                    <option key={srv} value={srv}>
                      {srv}
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
                  {services.length > 0
                    ? `${services.length} carrier service(s) available`
                    : 'Select carrier to see specific services'}
                </span>
              </div>

              {/* Shipment Quantity (Optional) */}
              <div>
                <label className="form-label" htmlFor="calc-quantity">
                  Quantity <span style={{ color: '#64748b', fontWeight: 400 }}>(Optional)</span>
                </label>
                <input
                  id="calc-quantity"
                  type="number"
                  min="1"
                  step="1"
                  className={`form-control ${errors.quantity ? 'input-error' : ''}`}
                  placeholder="1"
                  value={formData.quantity}
                  onChange={(e) => handleChange('quantity', e.target.value)}
                  disabled={isCalculating}
                />
                {errors.quantity && (
                  <div className="field-error-text">
                    <AlertCircle size={13} />
                    <span>{errors.quantity}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Weight Row (Required) */}
            <div style={{ marginBottom: '18px' }}>
              <label className="form-label" htmlFor="calc-weight">
                Weight <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  id="calc-weight"
                  type="number"
                  step="any"
                  min="0.001"
                  className={`form-control ${errors.weight ? 'input-error' : ''}`}
                  placeholder="e.g. 25.5"
                  value={formData.weight}
                  onChange={(e) => handleChange('weight', e.target.value)}
                  style={{ flex: 1 }}
                  disabled={isCalculating}
                />
                <select
                  className="form-control"
                  style={{ width: '90px' }}
                  value={formData.weightUnit}
                  onChange={(e) => handleChange('weightUnit', e.target.value)}
                  aria-label="Weight Unit"
                  disabled={isCalculating}
                >
                  <option value="kg">kg</option>
                  <option value="g">g</option>
                  <option value="lbs">lbs</option>
                </select>
              </div>
              {errors.weight && (
                <div className="field-error-text">
                  <AlertCircle size={13} />
                  <span>{errors.weight}</span>
                </div>
              )}
            </div>

            {/* Optional Dimensions (L x W x H in cm) */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.02)',
                padding: '14px 16px',
                borderRadius: '8px',
                border: '1px solid rgba(255, 255, 255, 0.06)',
                marginBottom: '24px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                <label className="form-label" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Box size={14} color="#94a3b8" />
                  <span>Package Dimensions</span>
                  <span style={{ color: '#64748b', fontWeight: 400, fontSize: '0.75rem' }}>(Optional)</span>
                </label>
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: '#38bdf8',
                    background: 'rgba(56, 189, 248, 0.1)',
                    padding: '2px 8px',
                    borderRadius: '4px',
                    fontFamily: 'monospace'
                  }}
                >
                  Unit: cm
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={`form-control ${errors.length ? 'input-error' : ''}`}
                    placeholder="Length"
                    value={formData.length}
                    onChange={(e) => handleChange('length', e.target.value)}
                    disabled={isCalculating}
                  />
                  {errors.length && <span className="field-error-text">{errors.length}</span>}
                </div>
                <div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={`form-control ${errors.width ? 'input-error' : ''}`}
                    placeholder="Width"
                    value={formData.width}
                    onChange={(e) => handleChange('width', e.target.value)}
                    disabled={isCalculating}
                  />
                  {errors.width && <span className="field-error-text">{errors.width}</span>}
                </div>
                <div>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className={`form-control ${errors.height ? 'input-error' : ''}`}
                    placeholder="Height"
                    value={formData.height}
                    onChange={(e) => handleChange('height', e.target.value)}
                    disabled={isCalculating}
                  />
                  {errors.height && <span className="field-error-text">{errors.height}</span>}
                </div>
              </div>
            </div>

            {/* Prominent Calculate Button */}
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isCalculating || loadingCarriers}
              style={{
                width: '100%',
                padding: '12px 20px',
                fontSize: '0.98rem',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                boxShadow: '0 4px 14px rgba(2, 132, 199, 0.35)',
                opacity: (isCalculating || loadingCarriers) ? 0.7 : 1,
                cursor: (isCalculating || loadingCarriers) ? 'not-allowed' : 'pointer'
              }}
            >
              {isCalculating ? (
                <span>Calculating Freight...</span>
              ) : (
                <>
                  <Calculator size={18} />
                  <span>Calculate Rate</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* ==================================================== */}
        {/* RIGHT COLUMN: RESULTS PANEL & RATE CARD SOURCE       */}
        {/* ==================================================== */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Results Panel */}
          <div className="calc-breakdown-card">
            <div className="card-header" style={{ paddingBottom: '16px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
              <h3 className="card-title" style={{ fontSize: '1.1rem', margin: 0 }}>
                <FileText size={18} color="#38bdf8" />
                <span>Freight Rate Breakdown</span>
              </h3>
              {calcResult?.calculation_id && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: 'rgba(56, 189, 248, 0.1)',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                    padding: '3px 10px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontFamily: 'monospace',
                    color: '#38bdf8',
                    fontWeight: 600,
                  }}
                  title="Saved Calculation ID"
                >
                  <Tag size={12} />
                  <span>ID: {calcResult.calculation_id}</span>
                </div>
              )}
            </div>

            {/* Status Notice Area */}
            {!hasCalculated && !isCalculating && (
              /* Before Calculation State */
              <div className="calc-notice-banner empty-prompt">
                <Info size={18} color="#94a3b8" style={{ flexShrink: 0, marginTop: '2px' }} />
                <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8', lineHeight: 1.5 }}>
                  Enter shipment details to calculate the applicable freight rate.
                </p>
              </div>
            )}

            {isCalculating && (
              /* Calculating State */
              <div className="calc-notice-banner">
                <Calculator size={18} color="#38bdf8" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 700, color: '#38bdf8', fontSize: '0.88rem', marginBottom: '3px' }}>
                    Accessing Rate Card Rules...
                  </div>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                    Looking up zone slabs, dimensional factors, and active surcharges.
                  </p>
                </div>
              </div>
            )}

            {hasCalculated && calcError && (
              /* Calculation Error Notice */
              <div
                className="calc-notice-banner"
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  borderColor: 'rgba(239, 68, 68, 0.3)',
                }}
              >
                <AlertCircle size={18} color="#ef4444" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontWeight: 700, color: '#f87171', fontSize: '0.88rem', marginBottom: '3px' }}>
                    Rate Calculation Notice
                  </div>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                    {calcError}
                  </p>
                </div>
              </div>
            )}

            {hasCalculated && calcResult?.success && (
              /* Calculation Success Notice */
              <div
                className="calc-notice-banner"
                style={{
                  background: 'rgba(34, 197, 94, 0.08)',
                  borderColor: 'rgba(34, 197, 94, 0.25)',
                }}
              >
                <CheckCircle size={18} color="#4ade80" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', marginBottom: '3px' }}>
                    <div style={{ fontWeight: 700, color: '#4ade80', fontSize: '0.88rem' }}>
                      Freight Calculated from Rate Card
                    </div>
                    {calcResult.calculation_id && (
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontFamily: 'monospace',
                          color: '#38bdf8',
                          background: 'rgba(56, 189, 248, 0.12)',
                          padding: '1px 8px',
                          borderRadius: '4px',
                          fontWeight: 600,
                          border: '1px solid rgba(56, 189, 248, 0.25)',
                        }}
                      >
                        Ref: {calcResult.calculation_id}
                      </span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                    Matched carrier: <strong style={{ color: '#fff' }}>{calcResult.source.carrier_name}</strong>
                    {calcResult.source.transit_time ? ` • Transit: ${calcResult.source.transit_time}` : ''}
                  </p>
                </div>
              </div>
            )}

            {hasCalculated && calcResult?.history_warning && (
              <div
                style={{
                  marginTop: '10px',
                  padding: '8px 12px',
                  background: 'rgba(245, 158, 11, 0.1)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  borderRadius: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: '#fbbf24',
                  fontSize: '0.78rem',
                }}
              >
                <AlertCircle size={14} style={{ flexShrink: 0 }} />
                <span>{calcResult.history_warning}</span>
              </div>
            )}

            {/* Financial Breakdown Rows */}
            <div style={{ marginTop: '14px' }}>
              <div className="calc-row-item">
                <span className="calc-row-label">Base Freight</span>
                <span className="calc-row-value">
                  {calcResult?.breakdown?.base_freight_display || '—'}
                </span>
              </div>

              <div className="calc-row-item">
                <span className="calc-row-label">Fuel Surcharge</span>
                <span className="calc-row-value">
                  {calcResult?.breakdown?.fuel_surcharge_display || '—'}
                </span>
              </div>

              <div className="calc-row-item">
                <span className="calc-row-label">Additional Charges</span>
                <span className="calc-row-value">
                  {calcResult?.breakdown?.additional_charges_display || '—'}
                </span>
              </div>

              <div className="calc-row-item">
                <span className="calc-row-label">Taxable Amount</span>
                <span className="calc-row-value">
                  {calcResult?.breakdown?.taxable_amount_display || '—'}
                </span>
              </div>

              <div className="calc-row-item">
                <span className="calc-row-label">GST</span>
                <span className="calc-row-value">
                  {calcResult?.breakdown?.gst_display || '—'}
                </span>
              </div>

              {/* Final Freight Highlight */}
              <div className="calc-row-total">
                <span className="calc-row-label">Final Freight</span>
                <span className="calc-row-value">
                  {calcResult?.breakdown?.final_freight_display || '—'}
                </span>
              </div>
            </div>

            {hasCalculated && calcResult?.success && (
              <div style={{ marginTop: '16px', padding: '10px 14px', background: 'rgba(255,255,255,0.02)', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.05)' }}>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                  * Live freight figures calculated from stored rate card rules without artificial estimates or fictitious fees.
                </span>
              </div>
            )}
          </div>

          {/* Rate Card Source Card */}
          <div className="card">
            <div className="card-header" style={{ paddingBottom: '14px', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
              <h3 className="card-title" style={{ fontSize: '1rem' }}>
                <Layers size={16} color="#38bdf8" />
                <span>Rate Card Source</span>
              </h3>
            </div>

            <div style={{ padding: '8px 0' }}>
              {calcResult?.source ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '0.84rem' }}>
                  {calcResult.calculation_id && (
                    <div style={{ gridColumn: 'span 2', paddingBottom: '8px', borderBottom: '1px dashed rgba(255,255,255,0.06)' }}>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.74rem', marginBottom: '2px' }}>Calculation Quote ID</span>
                      <span style={{ fontWeight: 600, color: '#38bdf8', fontFamily: 'monospace', fontSize: '0.9rem' }}>{calcResult.calculation_id}</span>
                    </div>
                  )}
                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.74rem', marginBottom: '2px' }}>Carrier</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{calcResult.source.carrier_name}</span>
                  </div>

                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.74rem', marginBottom: '2px' }}>Document</span>
                    <span style={{ fontWeight: 500, color: '#38bdf8', wordBreak: 'break-all' }}>{calcResult.source.document_name}</span>
                  </div>

                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.74rem', marginBottom: '2px' }}>Service Level</span>
                    <span style={{ fontWeight: 500, color: '#e2e8f0' }}>{calcResult.source.service || 'Standard'}</span>
                  </div>

                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.74rem', marginBottom: '2px' }}>Weight Slab</span>
                    <span style={{ fontWeight: 500, color: '#e2e8f0' }}>{calcResult.source.weight_slab || 'Standard'}</span>
                  </div>

                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.74rem', marginBottom: '2px' }}>Chargeable Weight</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>
                      {calcResult.source.chargeable_weight} {calcResult.source.chargeable_weight_unit}
                      {calcResult.source.is_volumetric && (
                        <span
                          style={{
                            marginLeft: '6px',
                            fontSize: '0.68rem',
                            color: '#f59e0b',
                            background: 'rgba(245,158,11,0.15)',
                            padding: '1px 6px',
                            borderRadius: '4px',
                            border: '1px solid rgba(245,158,11,0.3)',
                          }}
                        >
                          Volumetric ({calcResult.source.volumetric_weight} kg)
                        </span>
                      )}
                    </span>
                  </div>

                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.74rem', marginBottom: '2px' }}>Transit Time</span>
                    <span style={{ fontWeight: 500, color: '#e2e8f0' }}>{calcResult.source.transit_time || '—'}</span>
                  </div>

                  {calcResult.source.effective_date && (
                    <div style={{ gridColumn: 'span 2' }}>
                      <span style={{ color: '#64748b', display: 'block', fontSize: '0.74rem', marginBottom: '2px' }}>Validity Window</span>
                      <span style={{ fontWeight: 500, color: '#cbd5e1' }}>
                        {calcResult.source.effective_date} {calcResult.source.expiry_date ? `to ${calcResult.source.expiry_date}` : ''}
                      </span>
                    </div>
                  )}

                  {calcResult.source.minimum_charge_applied && (
                    <div
                      style={{
                        gridColumn: 'span 2',
                        marginTop: '4px',
                        padding: '8px 12px',
                        background: 'rgba(56, 189, 248, 0.08)',
                        borderRadius: '6px',
                        border: '1px solid rgba(56, 189, 248, 0.25)',
                      }}
                    >
                      <span style={{ fontSize: '0.78rem', color: '#38bdf8' }}>
                        ℹ️ Minimum baseline charge applied (${calcResult.source.minimum_charge?.toFixed(2)})
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  style={{
                    padding: '20px 16px',
                    borderRadius: '8px',
                    background: 'rgba(255, 255, 255, 0.02)',
                    border: '1px dashed rgba(255, 255, 255, 0.08)',
                    textAlign: 'center',
                  }}
                >
                  <FileText size={24} color="#64748b" style={{ margin: '0 auto 8px', display: 'block', opacity: 0.6 }} />
                  <p style={{ fontSize: '0.82rem', color: '#94a3b8', margin: 0, lineHeight: 1.5 }}>
                    {hasCalculated
                      ? 'No rate card matched. Check route parameters or upload rate cards for this carrier.'
                      : 'Rate card metadata and matched tier will be displayed here once calculation is executed.'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

