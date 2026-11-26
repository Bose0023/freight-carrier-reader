import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  ArrowRight,
  Eye,
  X,
  AlertCircle,
  Copy,
  Check,
  Calculator,
  Trash2,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { api } from '../api/client';
import { formatExtractedAt, formatCurrency, getCurrencySymbol } from '../utils/formatters';

export default function CalculationHistoryPage({ setActiveTab, onNotify }) {
  const [historyList, setHistoryList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [carrierFilter, setCarrierFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('');

  const [selectedCalc, setSelectedCalc] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearError, setClearError] = useState(null);

  const loadHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getCalculationHistory({ limit: 100 });
      setHistoryList(Array.isArray(data) ? data : []);
    } catch (err) {
      const msg = err.message || 'Failed to load quote ledger.';
      setError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api
      .getCalculationHistory({ limit: 100 })
      .then((data) => {
        if (!active) return;
        setError(null);
        setHistoryList(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err.message || 'Failed to load quote ledger.';
        setError(msg);
        onNotify?.(msg, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isClearModalOpen && !isClearing) setIsClearModalOpen(false);
        else if (selectedCalc) setSelectedCalc(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCalc, isClearModalOpen, isClearing]);

  const handleConfirmClearHistory = async () => {
    try {
      setIsClearing(true);
      setClearError(null);
      await api.clearCalculationHistory();
      setIsClearModalOpen(false);
      await loadHistory();
      onNotify?.('Quote ledger cleared', 'info');
    } catch (err) {
      const msg = err.message || 'Failed to clear quote ledger.';
      setClearError(msg);
      onNotify?.(msg, 'error');
    } finally {
      setIsClearing(false);
    }
  };

  const handleCopyId = (calcId, e) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(calcId);
    setCopiedId(calcId);
    onNotify?.(`Quote ID ${calcId} copied`, 'info');
    setTimeout(() => setCopiedId(null), 2000);
  };

  const carrierOptions = useMemo(() => {
    const set = new Set();
    historyList.forEach((item) => {
      if (item.carrier) set.add(item.carrier.trim());
    });
    return Array.from(set).sort();
  }, [historyList]);

  const currencyOptions = useMemo(() => {
    const set = new Set();
    historyList.forEach((item) => {
      if (item.currency) set.add(item.currency.trim().toUpperCase());
    });
    return Array.from(set).sort();
  }, [historyList]);

  const filteredList = useMemo(() => {
    return historyList.filter((item) => {
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesId = (item.calculation_id || '').toLowerCase().includes(q);
        const matchesCarrier = (item.carrier || '').toLowerCase().includes(q);
        const matchesOrigin = (item.origin || '').toLowerCase().includes(q);
        const matchesDestination = (item.destination || '').toLowerCase().includes(q);
        const matchesService = (item.service_level || item.service || '').toLowerCase().includes(q);
        if (!matchesId && !matchesCarrier && !matchesOrigin && !matchesDestination && !matchesService) {
          return false;
        }
      }
      if (carrierFilter && (item.carrier || '').toLowerCase() !== carrierFilter.toLowerCase()) {
        return false;
      }
      if (currencyFilter && (item.currency || '').toUpperCase() !== currencyFilter.toUpperCase()) {
        return false;
      }
      return true;
    });
  }, [historyList, searchQuery, carrierFilter, currencyFilter]);

  const hasActiveFilters = searchQuery.trim() !== '' || carrierFilter !== '' || currencyFilter !== '';

  const resetFilters = () => {
    setSearchQuery('');
    setCarrierFilter('');
    setCurrencyFilter('');
  };

  return (
    <div className="page-content">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Quote Ledger</h1>
          <p className="page-subtitle">
            Audit calculated freight quotes, chargeable weights, and carrier tariff provenance.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadHistory}
            disabled={loading || isClearing}
          >
            <RefreshCw size={13} className={loading ? 'spin-animation' : ''} />
            <span>Refresh</span>
          </button>

          {!loading && historyList.length > 0 && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => {
                setClearError(null);
                setIsClearModalOpen(true);
              }}
              disabled={loading || isClearing}
            >
              <Trash2 size={13} />
              <span>Clear Ledger</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setActiveTab('calculator')}
          >
            <Calculator size={13} />
            <span>New Lane Quote</span>
          </button>
        </div>
      </div>

      {/* Metrics Strip */}
      {!loading && historyList.length > 0 && (
        <div className="kpi-strip" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div className="kpi-cell">
            <div className="kpi-label">Total Quotes</div>
            <div className="kpi-value">{historyList.length}</div>
            <div className="kpi-meta">Persisted quote records</div>
          </div>
          <div className="kpi-cell">
            <div className="kpi-label">Carriers Quoted</div>
            <div className="kpi-value">{carrierOptions.length}</div>
            <div className="kpi-meta">Distinct carriers matched</div>
          </div>
          <div className="kpi-cell">
            <div className="kpi-label">Latest Quote Ref</div>
            <div className="kpi-value" style={{ fontSize: '18px' }}>
              {historyList[0]?.calculation_id || '—'}
            </div>
            <div className="kpi-meta">Most recent calculation</div>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      {(historyList.length > 0 || hasActiveFilters) && (
        <div className="card-compact" style={{ marginBottom: '16px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <div style={{ flex: '1 1 240px', position: 'relative' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="text"
                className="form-control"
                style={{ paddingLeft: '32px', fontSize: '12.5px' }}
                placeholder="Search by Quote ID, carrier, origin, or destination..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              value={carrierFilter}
              onChange={(e) => setCarrierFilter(e.target.value)}
              className="form-control"
              style={{ width: '170px', fontSize: '12.5px' }}
            >
              <option value="">All Carriers</option>
              {carrierOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value)}
              className="form-control"
              style={{ width: '135px', fontSize: '12.5px' }}
            >
              <option value="">All Currencies</option>
              {currencyOptions.map((curr) => (
                <option key={curr} value={curr}>
                  {curr}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
                <X size={12} />
                <span>Reset</span>
              </button>
            )}
          </div>

          <div
            style={{
              marginTop: '10px',
              paddingTop: '8px',
              borderTop: '1px solid var(--border-color)',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '11.5px',
              color: 'var(--text-muted)',
            }}
          >
            <span>
              Showing <strong className="mono tabular-nums" style={{ color: 'var(--text-primary)' }}>{filteredList.length}</strong> of{' '}
              <span className="mono tabular-nums">{historyList.length}</span> quotes
            </span>
            <span>Click any row to inspect cost breakdown</span>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          style={{
            backgroundColor: 'var(--danger-bg)',
            border: '1px solid var(--danger-border)',
            color: 'var(--danger-text)',
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '12.5px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={15} />
            <span>{error}</span>
          </div>
          <button type="button" className="btn btn-danger btn-xs" onClick={loadHistory}>
            Retry
          </button>
        </div>
      )}

      {/* Ledger Table */}
      <div className="table-container">
        <table className="data-table" style={{ width: 'max-content', minWidth: '100%' }}>
          <thead>
            <tr>
              <th>Quote ID</th>
              <th>Timestamp</th>
              <th>Carrier & Service</th>
              <th>Lane</th>
              <th style={{ textAlign: 'right' }}>Weight</th>
              <th style={{ textAlign: 'right' }}>Total Landed</th>
              <th style={{ textAlign: 'center' }}>Currency</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              [...Array(4)].map((_, i) => (
                <tr key={`skel-${i}`}>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '95px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '125px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '120px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '150px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '60px', marginLeft: 'auto' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '80px', marginLeft: 'auto' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '36px', margin: '0 auto' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '22px', width: '74px', marginLeft: 'auto' }} /></td>
                </tr>
              ))
            ) : filteredList.length > 0 ? (
              filteredList.map((item) => {
                const isCopied = copiedId === item.calculation_id;
                const currSym = getCurrencySymbol(item.currency);

                return (
                  <tr
                    key={item.id || item.calculation_id}
                    onClick={() => setSelectedCalc(item)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <span className="format-tag">{item.calculation_id}</span>
                        <button
                          type="button"
                          onClick={(e) => handleCopyId(item.calculation_id, e)}
                          title="Copy Quote ID"
                          className="btn btn-ghost btn-xs"
                          style={{ padding: '2px 4px', color: isCopied ? 'var(--success-text)' : 'var(--text-muted)' }}
                        >
                          {isCopied ? <Check size={12} /> : <Copy size={12} />}
                        </button>
                      </div>
                    </td>

                    <td className="mono tabular-nums" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                      {formatExtractedAt(item.created_at)}
                    </td>

                    <td>
                      <div style={{ fontWeight: 600 }}>{item.carrier}</div>
                      {(item.service_level || item.service) && (
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                          {item.service_level || item.service}
                        </div>
                      )}
                    </td>

                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 500 }}>{item.origin}</span>
                        <ArrowRight size={12} color="var(--text-muted)" />
                        <span style={{ fontWeight: 500 }}>{item.destination}</span>
                      </div>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div className="mono tabular-nums" style={{ fontWeight: 500 }}>
                        {item.entered_weight} {item.weight_unit || 'kg'}
                      </div>
                      {item.is_volumetric && (
                        <div className="mono tabular-nums" style={{ fontSize: '10.5px', color: 'var(--warning-text)' }}>
                          Vol: {item.chargeable_weight} {item.chargeable_weight_unit || 'kg'}
                        </div>
                      )}
                    </td>

                    <td className="mono tabular-nums" style={{ textAlign: 'right', fontWeight: 700 }}>
                      {currSym} {Number(item.final_freight).toFixed(2)}
                    </td>

                    <td style={{ textAlign: 'center' }}>
                      <span className="format-tag">{item.currency || 'USD'}</span>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCalc(item);
                        }}
                      >
                        <Eye size={12} />
                        <span>Inspect</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '44px 16px' }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>
                    {hasActiveFilters ? 'No matching quotes' : 'No quotes recorded yet'}
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '14px' }}>
                    {hasActiveFilters
                      ? 'Adjust your search query or filter selections.'
                      : 'Execute a lane calculation to populate your auditable quote ledger.'}
                  </p>
                  {hasActiveFilters ? (
                    <button type="button" className="btn btn-outline btn-xs" onClick={resetFilters}>
                      Reset Filters
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setActiveTab('calculator')}
                    >
                      <Calculator size={13} />
                      <span>Open Lane Calculator</span>
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Quote Details Modal */}
      {selectedCalc && (
        <div className="modal-overlay" onClick={() => setSelectedCalc(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '580px' }}>
            <div className="modal-header">
              <div>
                <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>
                  Quote Breakdown · <span className="mono">{selectedCalc.calculation_id}</span>
                </h3>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {selectedCalc.carrier} · {selectedCalc.service_level || selectedCalc.service || 'Standard'} ·{' '}
                  <span className="mono">{formatExtractedAt(selectedCalc.created_at)}</span>
                </p>
              </div>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setSelectedCalc(null)}>
                <X size={15} />
              </button>
            </div>

            <div className="modal-body">
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '8px',
                  marginBottom: '16px',
                }}
              >
                {[
                  { label: 'Origin', value: selectedCalc.origin },
                  { label: 'Destination', value: selectedCalc.destination },
                  {
                    label: 'Entered Weight',
                    value: `${selectedCalc.entered_weight} ${selectedCalc.weight_unit || 'kg'}`,
                    mono: true,
                  },
                  {
                    label: 'Chargeable Weight',
                    value: `${selectedCalc.chargeable_weight} ${selectedCalc.chargeable_weight_unit || 'kg'}${
                      selectedCalc.is_volumetric ? ' (Volumetric)' : ''
                    }`,
                    mono: true,
                  },
                  { label: 'Quantity', value: `${selectedCalc.quantity || 1} units`, mono: true },
                  {
                    label: 'Dimensions',
                    value:
                      selectedCalc.dimensions ||
                      (selectedCalc.length
                        ? `${selectedCalc.length} × ${selectedCalc.width} × ${selectedCalc.height} ${
                            selectedCalc.dimension_unit || 'cm'
                          }`
                        : 'Not provided'),
                    mono: Boolean(selectedCalc.dimensions || selectedCalc.length),
                  },
                ].map((spec) => (
                  <div
                    key={spec.label}
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-md)',
                      padding: '8px 10px',
                    }}
                  >
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{spec.label}</div>
                    <div
                      className={spec.mono ? 'mono tabular-nums' : ''}
                      style={{ fontSize: '12.5px', fontWeight: 600, marginTop: '2px' }}
                    >
                      {spec.value}
                    </div>
                  </div>
                ))}
              </div>

              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                  marginBottom: '14px',
                }}
              >
                {[
                  {
                    label: 'Base Freight',
                    value: formatCurrency(selectedCalc.base_freight, selectedCalc.currency),
                  },
                  {
                    label: `Fuel Surcharge${
                      selectedCalc.fuel_surcharge_percent ? ` (${selectedCalc.fuel_surcharge_percent}%)` : ''
                    }`,
                    value:
                      selectedCalc.fuel_surcharge !== null && selectedCalc.fuel_surcharge !== undefined
                        ? formatCurrency(selectedCalc.fuel_surcharge, selectedCalc.currency)
                        : 'Not specified',
                  },
                  {
                    label: 'Additional Charges',
                    value:
                      selectedCalc.additional_charges !== null && selectedCalc.additional_charges !== undefined
                        ? formatCurrency(selectedCalc.additional_charges, selectedCalc.currency)
                        : 'Not specified',
                  },
                  {
                    label: 'Taxable Subtotal',
                    value: formatCurrency(selectedCalc.taxable_amount, selectedCalc.currency),
                  },
                  {
                    label: `GST / Tax${selectedCalc.gst_percent ? ` (${selectedCalc.gst_percent}%)` : ''}`,
                    value:
                      selectedCalc.gst !== null && selectedCalc.gst !== undefined
                        ? formatCurrency(selectedCalc.gst, selectedCalc.currency)
                        : 'Not specified',
                  },
                ].map((row) => (
                  <div
                    key={row.label}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '8px 12px',
                      borderBottom: '1px solid var(--border-color)',
                      fontSize: '12.5px',
                    }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                    <span className="mono tabular-nums" style={{ fontWeight: 500 }}>
                      {row.value}
                    </span>
                  </div>
                ))}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 12px',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: '13px' }}>Total Landed Cost</span>
                  <span className="mono tabular-nums" style={{ fontWeight: 700, fontSize: '15px', color: 'var(--accent)' }}>
                    {formatCurrency(selectedCalc.final_freight, selectedCalc.currency)}
                  </span>
                </div>
              </div>

              <div
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 12px',
                  fontSize: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                }}
              >
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Source Document: </span>
                  <span className="mono">{selectedCalc.document_name || 'Standard Agreement'}</span>
                </div>
                <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
                  <span>
                    <span style={{ color: 'var(--text-muted)' }}>Weight Slab: </span>
                    <span className="mono tabular-nums">{selectedCalc.weight_slab || 'Standard'}</span>
                  </span>
                  <span>
                    <span style={{ color: 'var(--text-muted)' }}>Transit: </span>
                    <span className="mono">{selectedCalc.transit_time || 'Standard'}</span>
                  </span>
                </div>
                {selectedCalc.minimum_charge_applied && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--info-text)', marginTop: '4px' }}>
                    <Info size={12} />
                    <span>
                      Minimum baseline charge applied ({formatCurrency(selectedCalc.minimum_charge, selectedCalc.currency)})
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => setSelectedCalc(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setSelectedCalc(null);
                  setActiveTab('calculator');
                }}
              >
                <Calculator size={13} />
                <span>New Quote</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Ledger Modal */}
      {isClearModalOpen && (
        <div className="modal-overlay" onClick={() => !isClearing && setIsClearModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={16} color="#dc2626" />
                <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>Clear Quote Ledger</h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setIsClearModalOpen(false)}
                disabled={isClearing}
              >
                <X size={15} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                Permanently erase all {historyList.length} saved quote records? Ingested rate cards and schedules remain unaffected.
              </p>
              {clearError && (
                <div className="field-error-text" style={{ marginBottom: '10px' }}>
                  <AlertCircle size={13} />
                  <span>{clearError}</span>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIsClearModalOpen(false)}
                disabled={isClearing}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-solid btn-sm"
                onClick={handleConfirmClearHistory}
                disabled={isClearing}
              >
                <Trash2 size={13} />
                <span>{isClearing ? 'Clearing...' : 'Clear Ledger'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
