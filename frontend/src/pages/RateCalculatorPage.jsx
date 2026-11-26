import React, { useState, useEffect, useMemo } from 'react';
import {
  Calculator,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  SlidersHorizontal,
  ArrowRight,
  GitCompare,
  Loader2,
  Info,
} from 'lucide-react';
import { api } from '../api/client';
import { getCurrencySymbol } from '../utils/formatters';

export default function RateCalculatorPage({ setActiveTab, onNotify }) {
  const [carrierMetaList, setCarrierMetaList] = useState([]);
  const [carriers, setCarriers] = useState([]);
  const [loadingCarriers, setLoadingCarriers] = useState(true);
  const [showDimensions, setShowDimensions] = useState(false);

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

  const [errors, setErrors] = useState({});
  const [isCalculating, setIsCalculating] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [hasCalculated, setHasCalculated] = useState(false);
  const [calcResult, setCalcResult] = useState(null);
  const [calcError, setCalcError] = useState(null);
  const [comparisonRows, setComparisonRows] = useState([]);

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

  const { services, originSuggestions, destinationSuggestions } = useMemo(() => {
    if (!formData.carrier) {
      const allServices = new Set();
      const allOrigins = new Set();
      const allDestinations = new Set();
      carrierMetaList.forEach((c) => {
        (c.services || []).forEach((s) => allServices.add(s));
        (c.origins || []).forEach((o) => allOrigins.add(o));
        (c.destinations || []).forEach((d) => allDestinations.add(d));
      });
      return {
        services: Array.from(allServices).sort(),
        originSuggestions: Array.from(allOrigins).sort(),
        destinationSuggestions: Array.from(allDestinations).sort(),
      };
    }

    const matchedCarrier = carrierMetaList.find(
      (c) => c.carrier_name.toLowerCase() === formData.carrier.toLowerCase()
    );

    if (matchedCarrier) {
      return {
        services: matchedCarrier.services || [],
        originSuggestions: matchedCarrier.origins || [],
        destinationSuggestions: matchedCarrier.destinations || [],
      };
    }

    return {
      services: [],
      originSuggestions: [],
      destinationSuggestions: [],
    };
  }, [formData.carrier, carrierMetaList]);

  const handleChange = (field, value) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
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

  const validateForm = (requireCarrier = true) => {
    const nextErrors = {};

    if (requireCarrier && !formData.carrier.trim()) {
      nextErrors.carrier = 'Carrier required';
    }
    if (!formData.origin.trim()) {
      nextErrors.origin = 'Origin required';
    }
    if (!formData.destination.trim()) {
      nextErrors.destination = 'Destination required';
    }
    if (!formData.weight || String(formData.weight).trim() === '') {
      nextErrors.weight = 'Weight required';
    } else {
      const numWeight = Number(formData.weight);
      if (isNaN(numWeight) || numWeight <= 0) {
        nextErrors.weight = 'Must be > 0';
      }
    }

    if (formData.length && (isNaN(Number(formData.length)) || Number(formData.length) < 0)) {
      nextErrors.length = 'Invalid length';
    }
    if (formData.width && (isNaN(Number(formData.width)) || Number(formData.width) < 0)) {
      nextErrors.width = 'Invalid width';
    }
    if (formData.height && (isNaN(Number(formData.height)) || Number(formData.height) < 0)) {
      nextErrors.height = 'Invalid height';
    }
    if (formData.quantity && (isNaN(Number(formData.quantity)) || Number(formData.quantity) < 1)) {
      nextErrors.quantity = 'Min qty 1';
    }

    return nextErrors;
  };

  const buildPayload = (carrierOverride = null) => ({
    carrier: (carrierOverride || formData.carrier).trim(),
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
  });

  const handleCalculate = async (e) => {
    e.preventDefault();
    const validationErrors = validateForm(true);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setHasCalculated(false);
      setCalcResult(null);
      setCalcError(null);
      if (onNotify) onNotify('Please complete all required lane parameters.', 'error');
      return;
    }

    setErrors({});
    setIsCalculating(true);
    setCalcError(null);

    try {
      const res = await api.calculateRate(buildPayload());
      setHasCalculated(true);

      if (res && res.success) {
        setCalcResult(res);
        setCalcError(null);
        setComparisonRows((prev) => {
          const withoutCurrent = prev.filter(
            (r) => r.carrier.toLowerCase() !== res.source.carrier_name.toLowerCase()
          );
          return [{ carrier: res.source.carrier_name, result: res }, ...withoutCurrent].sort(
            (a, b) => (a.result.breakdown?.final_freight ?? 0) - (b.result.breakdown?.final_freight ?? 0)
          );
        });
        if (res.history_warning) {
          onNotify?.(res.history_warning, 'warning');
        } else {
          onNotify?.(
            `Quote calculated${res.calculation_id ? ` (${res.calculation_id})` : ''}`,
            'success'
          );
        }
      } else {
        setCalcResult(null);
        const errMsg = res?.message || 'No matching rate slab for the specified parameters.';
        setCalcError(errMsg);
        onNotify?.(errMsg, 'error');
      }
    } catch (err) {
      setHasCalculated(true);
      setCalcResult(null);
      const errMsg = err.message || 'Failed to execute rate calculation.';
      setCalcError(errMsg);
      onNotify?.(errMsg, 'error');
    } finally {
      setIsCalculating(false);
    }
  };

  const handleCompareAllCarriers = async () => {
    const validationErrors = validateForm(false);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      onNotify?.('Enter Origin, Destination, and Weight to compare carriers.', 'error');
      return;
    }

    if (carriers.length === 0) return;

    setErrors({});
    setIsComparing(true);

    try {
      const settled = await Promise.allSettled(
        carriers.map(async (carrierName) => {
          const res = await api.calculateRate(buildPayload(carrierName));
          return { carrier: carrierName, result: res };
        })
      );

      const matched = [];
      settled.forEach((entry) => {
        if (entry.status === 'fulfilled' && entry.value?.result?.success) {
          matched.push(entry.value);
        }
      });

      matched.sort(
        (a, b) =>
          (a.result.breakdown?.final_freight ?? Infinity) -
          (b.result.breakdown?.final_freight ?? Infinity)
      );

      setComparisonRows(matched);
      setHasCalculated(true);

      if (matched.length > 0) {
        if (!calcResult || !formData.carrier) {
          setCalcResult(matched[0].result);
          setFormData((prev) => ({ ...prev, carrier: matched[0].carrier }));
        }
        setCalcError(null);
        onNotify?.(`Compared ${matched.length} matching carrier schedule(s)`, 'success');
      } else {
        onNotify?.('No stored carrier schedules matched this lane and weight.', 'warning');
      }
    } catch (err) {
      onNotify?.(`Comparison failed: ${err.message}`, 'error');
    } finally {
      setIsComparing(false);
    }
  };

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
    setComparisonRows([]);
  };

  const lowestLandedCost = useMemo(() => {
    if (comparisonRows.length === 0) return null;
    return Math.min(...comparisonRows.map((r) => r.result.breakdown?.final_freight ?? Infinity));
  }, [comparisonRows]);

  return (
    <div className="page-content">
      {/* Page Header */}
      <div className="page-header" style={{ marginBottom: '16px' }}>
        <div>
          <h1 className="page-title">Lane Quote Calculator</h1>
          <p className="page-subtitle">
            Query stored carrier rate schedules for itemized freight breakdown and cross-carrier landed cost comparison.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowDimensions(!showDimensions)}
          >
            <SlidersHorizontal size={13} />
            <span>{showDimensions ? 'Hide Dims & Qty' : 'Dims & Qty'}</span>
          </button>

          {(hasCalculated || formData.carrier || formData.origin || formData.weight) && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleReset}
            >
              <RotateCcw size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Compact Top Query Bar */}
      <form onSubmit={handleCalculate} noValidate className="calc-query-bar">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '12px',
            alignItems: 'start',
          }}
        >
          {/* Carrier */}
          <div>
            <label className="form-label" htmlFor="calc-carrier">
              Carrier <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <select
              id="calc-carrier"
              className={`form-control ${errors.carrier ? 'input-error' : ''}`}
              value={formData.carrier}
              onChange={(e) => handleChange('carrier', e.target.value)}
              disabled={loadingCarriers || isCalculating || isComparing}
            >
              <option value="">
                {loadingCarriers
                  ? 'Loading carriers...'
                  : carriers.length > 0
                  ? 'Select carrier...'
                  : 'No schedules loaded'}
              </option>
              {carriers.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {errors.carrier && (
              <div className="field-error-text">
                <AlertCircle size={11} />
                <span>{errors.carrier}</span>
              </div>
            )}
          </div>

          {/* Origin */}
          <div>
            <label className="form-label" htmlFor="calc-origin">
              Origin <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="calc-origin"
              type="text"
              list="calc-origin-suggestions"
              className={`form-control ${errors.origin ? 'input-error' : ''}`}
              placeholder="City, port, or zone"
              value={formData.origin}
              onChange={(e) => handleChange('origin', e.target.value)}
              disabled={isCalculating || isComparing}
            />
            {originSuggestions.length > 0 && (
              <datalist id="calc-origin-suggestions">
                {originSuggestions.map((orig) => (
                  <option key={orig} value={orig} />
                ))}
              </datalist>
            )}
            {errors.origin && (
              <div className="field-error-text">
                <AlertCircle size={11} />
                <span>{errors.origin}</span>
              </div>
            )}
          </div>

          {/* Destination */}
          <div>
            <label className="form-label" htmlFor="calc-destination">
              Destination <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="calc-destination"
              type="text"
              list="calc-dest-suggestions"
              className={`form-control ${errors.destination ? 'input-error' : ''}`}
              placeholder="City, port, or zone"
              value={formData.destination}
              onChange={(e) => handleChange('destination', e.target.value)}
              disabled={isCalculating || isComparing}
            />
            {destinationSuggestions.length > 0 && (
              <datalist id="calc-dest-suggestions">
                {destinationSuggestions.map((dest) => (
                  <option key={dest} value={dest} />
                ))}
              </datalist>
            )}
            {errors.destination && (
              <div className="field-error-text">
                <AlertCircle size={11} />
                <span>{errors.destination}</span>
              </div>
            )}
          </div>

          {/* Weight + Unit */}
          <div>
            <label className="form-label" htmlFor="calc-weight">
              Weight <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                id="calc-weight"
                type="number"
                step="any"
                min="0.001"
                className={`form-control mono tabular-nums ${errors.weight ? 'input-error' : ''}`}
                placeholder="25.0"
                value={formData.weight}
                onChange={(e) => handleChange('weight', e.target.value)}
                disabled={isCalculating || isComparing}
                style={{ flex: 1 }}
              />
              <select
                className="form-control mono"
                style={{ width: '68px' }}
                value={formData.weightUnit}
                onChange={(e) => handleChange('weightUnit', e.target.value)}
                aria-label="Weight Unit"
                disabled={isCalculating || isComparing}
              >
                <option value="kg">kg</option>
                <option value="g">g</option>
                <option value="lbs">lbs</option>
              </select>
            </div>
            {errors.weight && (
              <div className="field-error-text">
                <AlertCircle size={11} />
                <span>{errors.weight}</span>
              </div>
            )}
          </div>

          {/* Equipment / Service Class */}
          <div>
            <label className="form-label" htmlFor="calc-service">
              Equipment / Service Class
            </label>
            <select
              id="calc-service"
              className="form-control"
              value={formData.service}
              onChange={(e) => handleChange('service', e.target.value)}
              disabled={isCalculating || isComparing}
            >
              <option value="">Any / Default Class</option>
              {services.map((srv) => (
                <option key={srv} value={srv}>
                  {srv}
                </option>
              ))}
            </select>
          </div>

          {/* Execute Actions */}
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
            <label className="form-label" style={{ visibility: 'hidden' }}>
              Execute
            </label>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={isCalculating || isComparing || loadingCarriers}
                style={{ flex: 1 }}
              >
                {isCalculating ? (
                  <>
                    <Loader2 size={14} className="spin-animation" />
                    <span>Rating...</span>
                  </>
                ) : (
                  <>
                    <Calculator size={14} />
                    <span>Calculate</span>
                  </>
                )}
              </button>

              {carriers.length > 1 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={isCalculating || isComparing || loadingCarriers}
                  onClick={handleCompareAllCarriers}
                  title="Compare all stored carriers on this lane"
                >
                  {isComparing ? (
                    <Loader2 size={14} className="spin-animation" />
                  ) : (
                    <GitCompare size={14} />
                  )}
                  <span>Compare</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Optional Quantity & Volumetric Dimensions Row */}
        {showDimensions && (
          <div
            style={{
              marginTop: '12px',
              paddingTop: '12px',
              borderTop: '1px solid var(--border-color)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '12px',
            }}
          >
            <div>
              <label className="form-label" htmlFor="calc-quantity">
                Pieces / Quantity
              </label>
              <input
                id="calc-quantity"
                type="number"
                min="1"
                step="1"
                className={`form-control mono tabular-nums ${errors.quantity ? 'input-error' : ''}`}
                placeholder="1"
                value={formData.quantity}
                onChange={(e) => handleChange('quantity', e.target.value)}
              />
              {errors.quantity && <span className="field-error-text">{errors.quantity}</span>}
            </div>
            <div>
              <label className="form-label">Length (cm)</label>
              <input
                type="number"
                min="0"
                step="any"
                className={`form-control mono tabular-nums ${errors.length ? 'input-error' : ''}`}
                placeholder="0"
                value={formData.length}
                onChange={(e) => handleChange('length', e.target.value)}
              />
              {errors.length && <span className="field-error-text">{errors.length}</span>}
            </div>
            <div>
              <label className="form-label">Width (cm)</label>
              <input
                type="number"
                min="0"
                step="any"
                className={`form-control mono tabular-nums ${errors.width ? 'input-error' : ''}`}
                placeholder="0"
                value={formData.width}
                onChange={(e) => handleChange('width', e.target.value)}
              />
              {errors.width && <span className="field-error-text">{errors.width}</span>}
            </div>
            <div>
              <label className="form-label">Height (cm)</label>
              <input
                type="number"
                min="0"
                step="any"
                className={`form-control mono tabular-nums ${errors.height ? 'input-error' : ''}`}
                placeholder="0"
                value={formData.height}
                onChange={(e) => handleChange('height', e.target.value)}
              />
              {errors.height && <span className="field-error-text">{errors.height}</span>}
            </div>
          </div>
        )}

        {carriers.length === 0 && !loadingCarriers && (
          <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--text-muted)' }}>
            No carrier schedules available.{' '}
            <button
              type="button"
              onClick={() => setActiveTab?.('upload')}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--accent)',
                cursor: 'pointer',
                textDecoration: 'underline',
                fontSize: '12px',
              }}
            >
              Ingest a rate card
            </button>{' '}
            to begin quoting.
          </div>
        )}
      </form>

      {/* Main Two-Column Quote Output: Itemized Cost Breakdown + Matched Schedule */}
      <div className="calc-results-grid">
        {/* Itemized Freight Quote Breakdown */}
        <div className="card">
          <div className="card-header" style={{ paddingBottom: '12px', borderBottom: '1px solid var(--border-color)' }}>
            <h3 className="card-title">Itemized Freight Quote Breakdown</h3>
            {calcResult?.calculation_id && (
              <span className="format-tag">{calcResult.calculation_id}</span>
            )}
          </div>

          {!hasCalculated && !isCalculating && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--bg-canvas)',
                border: '1px dashed var(--border-color)',
                color: 'var(--text-secondary)',
                fontSize: '12.5px',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <Info size={14} color="var(--text-muted)" />
              <span>Enter carrier, origin, destination, and weight above to compute landed freight cost.</span>
            </div>
          )}

          {hasCalculated && calcError && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--danger-bg)',
                border: '1px solid var(--danger-border)',
                color: 'var(--danger-text)',
                fontSize: '12.5px',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              <AlertCircle size={15} />
              <span>{calcError}</span>
            </div>
          )}

          {hasCalculated && calcResult?.success && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--success-bg)',
                border: '1px solid var(--success-border)',
                color: 'var(--success-text)',
                fontSize: '12.5px',
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <CheckCircle2 size={14} />
                <span>
                  Matched <strong>{calcResult.source.carrier_name}</strong>
                  {calcResult.source.transit_time ? ` · Transit ${calcResult.source.transit_time}` : ''}
                </span>
              </div>
              {calcResult.source.minimum_charge_applied && (
                <span className="pill pill-extracted" style={{ fontSize: '11px' }}>
                  Min Charge Applied
                </span>
              )}
            </div>
          )}

          <div>
            <div className="calc-row-item">
              <span className="calc-row-label">Base Rate</span>
              <span className="calc-row-value">
                {calcResult?.breakdown?.base_freight_display || '—'}
              </span>
            </div>
            <div className="calc-row-item">
              <span className="calc-row-label">
                Fuel Surcharge
                {calcResult?.breakdown?.fuel_surcharge_percent
                  ? ` (${calcResult.breakdown.fuel_surcharge_percent}%)`
                  : ''}
              </span>
              <span className="calc-row-value">
                {calcResult?.breakdown?.fuel_surcharge_display || '—'}
              </span>
            </div>
            <div className="calc-row-item">
              <span className="calc-row-label">Accessorials & Additional Fees</span>
              <span className="calc-row-value">
                {calcResult?.breakdown?.additional_charges_display || '—'}
              </span>
            </div>
            <div className="calc-row-item">
              <span className="calc-row-label">Taxable Subtotal</span>
              <span className="calc-row-value">
                {calcResult?.breakdown?.taxable_amount_display || '—'}
              </span>
            </div>
            <div className="calc-row-item">
              <span className="calc-row-label">
                GST / Statutory Tax
                {calcResult?.breakdown?.gst_percent ? ` (${calcResult.breakdown.gst_percent}%)` : ''}
              </span>
              <span className="calc-row-value">
                {calcResult?.breakdown?.gst_display || '—'}
              </span>
            </div>

            <div className="calc-row-total">
              <span className="calc-row-label">Total Landed Cost</span>
              <span className="calc-row-value">
                {calcResult?.breakdown?.final_freight_display || '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Matched Tariff Source Specifications */}
        <div className="card">
          <div className="card-header" style={{ paddingBottom: '12px', borderBottom: '1px solid var(--border-color)' }}>
            <h3 className="card-title">Matched Schedule Source</h3>
            {calcResult?.source?.service && (
              <span className="pill pill-neutral">{calcResult.source.service}</span>
            )}
          </div>

          {calcResult?.source ? (
            <div
              style={{
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                overflow: 'hidden',
              }}
            >
              {[
                { label: 'Carrier', value: calcResult.source.carrier_name },
                { label: 'Source Document', value: calcResult.source.document_name },
                { label: 'Service Level', value: calcResult.source.service || 'Standard' },
                { label: 'Weight Slab', value: calcResult.source.weight_slab || 'Standard', mono: true },
                {
                  label: 'Chargeable Weight',
                  value: `${calcResult.source.chargeable_weight} ${calcResult.source.chargeable_weight_unit}${
                    calcResult.source.is_volumetric
                      ? ` (Volumetric: ${calcResult.source.volumetric_weight} kg)`
                      : ''
                  }`,
                  mono: true,
                },
                { label: 'Transit Time', value: calcResult.source.transit_time || '—', mono: true },
                {
                  label: 'Validity Window',
                  value: calcResult.source.effective_date
                    ? `${calcResult.source.effective_date}${
                        calcResult.source.expiry_date ? ` – ${calcResult.source.expiry_date}` : ''
                      }`
                    : 'Not specified',
                  mono: Boolean(calcResult.source.effective_date),
                },
              ].map((row, idx, arr) => (
                <div
                  key={row.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '9px 12px',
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
                      textAlign: 'right',
                      maxWidth: '240px',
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
          ) : (
            <div
              style={{
                padding: '32px 16px',
                textAlign: 'center',
                border: '1px dashed var(--border-color)',
                borderRadius: 'var(--radius-md)',
                color: 'var(--text-muted)',
                fontSize: '12.5px',
              }}
            >
              {hasCalculated
                ? 'No tariff rule matched for the selected parameters.'
                : 'Tariff slab provenance, chargeable weight, and validity window will display here.'}
            </div>
          )}
        </div>
      </div>

      {/* Side-by-Side Carrier Comparison Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Side-by-Side Carrier Comparison</h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Compare landed freight costs across ingested carrier rate schedules for the queried lane
            </p>
          </div>
          {carriers.length > 1 && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              disabled={isComparing || isCalculating}
              onClick={handleCompareAllCarriers}
            >
              {isComparing ? (
                <>
                  <Loader2 size={13} className="spin-animation" />
                  <span>Comparing...</span>
                </>
              ) : (
                <>
                  <GitCompare size={13} />
                  <span>Compare All Carriers</span>
                </>
              )}
            </button>
          )}
        </div>

        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Carrier</th>
                <th>Service</th>
                <th>Weight Slab</th>
                <th>Transit</th>
                <th style={{ textAlign: 'right' }}>Base Rate</th>
                <th style={{ textAlign: 'right' }}>Fuel Surcharge</th>
                <th style={{ textAlign: 'right' }}>Tax / Accessorials</th>
                <th style={{ textAlign: 'right' }}>Total Landed Cost</th>
                <th style={{ textAlign: 'right' }}>Delta</th>
                <th style={{ textAlign: 'right' }}>Quote</th>
              </tr>
            </thead>
            <tbody>
              {comparisonRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={10}
                    style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)' }}
                  >
                    Run a calculation or click <strong>Compare All Carriers</strong> to inspect side-by-side carrier rates.
                  </td>
                </tr>
              ) : (
                comparisonRows.map((row) => {
                  const bd = row.result.breakdown || {};
                  const src = row.result.source || {};
                  const currSym = getCurrencySymbol(bd.currency);
                  const totalVal = bd.final_freight ?? 0;
                  const isLowest = lowestLandedCost !== null && totalVal === lowestLandedCost;
                  const delta = lowestLandedCost !== null ? totalVal - lowestLandedCost : 0;
                  const isSelected =
                    calcResult?.calculation_id &&
                    calcResult.calculation_id === row.result.calculation_id;
                  const taxAndAdd = (bd.additional_charges || 0) + (bd.gst || 0);

                  return (
                    <tr
                      key={row.carrier}
                      style={{
                        backgroundColor: isSelected ? 'var(--accent-bg)' : undefined,
                      }}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 600 }}>{row.carrier}</span>
                          {isLowest && comparisonRows.length > 1 && (
                            <span className="pill pill-verified" style={{ fontSize: '10.5px' }}>
                              Lowest
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ color: 'var(--text-secondary)' }}>{src.service || 'Standard'}</td>
                      <td className="mono tabular-nums">{src.weight_slab || '—'}</td>
                      <td className="mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {src.transit_time || '—'}
                      </td>
                      <td className="mono tabular-nums" style={{ textAlign: 'right' }}>
                        {bd.base_freight_display || '—'}
                      </td>
                      <td className="mono tabular-nums" style={{ textAlign: 'right' }}>
                        {bd.fuel_surcharge_display || '—'}
                      </td>
                      <td className="mono tabular-nums" style={{ textAlign: 'right' }}>
                        {taxAndAdd > 0 ? `${currSym}${taxAndAdd.toFixed(2)}` : '—'}
                      </td>
                      <td
                        className="mono tabular-nums"
                        style={{ textAlign: 'right', fontWeight: 700 }}
                      >
                        {bd.final_freight_display || '—'}
                      </td>
                      <td
                        className="mono tabular-nums"
                        style={{
                          textAlign: 'right',
                          color: delta === 0 ? 'var(--success-text)' : 'var(--text-muted)',
                        }}
                      >
                        {delta === 0 ? 'Baseline' : `+${currSym}${delta.toFixed(2)}`}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          type="button"
                          className={`btn btn-xs ${isSelected ? 'btn-primary' : 'btn-outline'}`}
                          onClick={() => {
                            setCalcResult(row.result);
                            setFormData((prev) => ({ ...prev, carrier: row.carrier }));
                          }}
                        >
                          <span>{isSelected ? 'Active' : 'Inspect'}</span>
                          {!isSelected && <ArrowRight size={11} />}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
