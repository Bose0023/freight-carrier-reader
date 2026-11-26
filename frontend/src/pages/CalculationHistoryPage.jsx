import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  Clock,
  ArrowRight,
  Eye,
  X,
  FileText,
  AlertCircle,
  Copy,
  Check,
  Layers,
  Calculator,
  Tag,
  DollarSign,
  Package,
  Calendar,
  Sparkles,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../api/client';
import { formatExtractedAt, formatCurrency, getCurrencySymbol } from '../utils/formatters';

export default function CalculationHistoryPage({ setActiveTab, onNotify }) {
  const [historyList, setHistoryList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filter & Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [carrierFilter, setCarrierFilter] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('');

  // Selected Calculation for Details Modal
  const [selectedCalc, setSelectedCalc] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Clear Calculation History Modal State
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [clearError, setClearError] = useState(null);

  // Load calculations from backend API
  const loadHistory = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.getCalculationHistory({ limit: 100 });
      setHistoryList(Array.isArray(data) ? data : []);
    } catch (err) {
      const msg = err.message || 'Failed to load calculation history.';
      setError(msg);
      if (onNotify) {
        onNotify(msg, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  // Handle ESC key to close modals
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isClearModalOpen && !isClearing) {
          setIsClearModalOpen(false);
        } else if (selectedCalc) {
          setSelectedCalc(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCalc, isClearModalOpen, isClearing]);

  // Handle clearing all calculation history records
  const handleConfirmClearHistory = async () => {
    try {
      setIsClearing(true);
      setClearError(null);
      await api.clearCalculationHistory();
      setIsClearModalOpen(false);
      await loadHistory();
      if (onNotify) {
        onNotify('Calculation history cleared successfully.', 'info');
      }
    } catch (err) {
      const msg = err.message || 'Failed to clear calculation history.';
      setClearError(msg);
      if (onNotify) {
        onNotify(msg, 'error');
      }
    } finally {
      setIsClearing(false);
    }
  };

  // Copy Calculation ID to clipboard
  const handleCopyId = (calcId, e) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(calcId);
    setCopiedId(calcId);
    if (onNotify) {
      onNotify(`Calculation ID ${calcId} copied to clipboard.`, 'info');
    }
    setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  // Distinct Carrier Options
  const carrierOptions = useMemo(() => {
    const set = new Set();
    historyList.forEach((item) => {
      if (item.carrier) set.add(item.carrier.trim());
    });
    return Array.from(set).sort();
  }, [historyList]);

  // Distinct Currency Options
  const currencyOptions = useMemo(() => {
    const set = new Set();
    historyList.forEach((item) => {
      if (item.currency) set.add(item.currency.trim().toUpperCase());
    });
    return Array.from(set).sort();
  }, [historyList]);

  // Filtered List
  const filteredList = useMemo(() => {
    return historyList.filter((item) => {
      // Search query filter (matches calculation ID, carrier, origin, destination, service)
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

      // Carrier filter
      if (carrierFilter && (item.carrier || '').toLowerCase() !== carrierFilter.toLowerCase()) {
        return false;
      }

      // Currency filter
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
      {/* Top Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: '#38bdf8',
                background: 'rgba(56, 189, 248, 0.1)',
                padding: '2px 8px',
                borderRadius: '4px',
              }}
            >
              Auditable Quotes
            </span>
          </div>
          <h2 style={{ fontSize: '1.65rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#f8fafc', margin: 0 }}>
            Calculation History
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginTop: '4px', marginBottom: 0 }}>
            Inspect, audit, and review previously calculated carrier freight rates and quote breakdowns
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadHistory}
            disabled={loading || isClearing}
            title="Refresh calculation history"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          {!loading && historyList.length > 0 && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setClearError(null);
                setIsClearModalOpen(true);
              }}
              disabled={loading || isClearing}
              title="Clear all saved calculation history"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                color: '#94a3b8',
                borderColor: 'rgba(255, 255, 255, 0.12)',
              }}
            >
              <Trash2 size={14} />
              <span>Clear History</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setActiveTab('calculator')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Calculator size={14} />
            <span>New Calculation</span>
          </button>
        </div>
      </div>

      {/* Metrics Ribbon (When history exists) */}
      {!loading && historyList.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '14px',
            marginBottom: '20px',
          }}
        >
          <div
            style={{
              background: 'rgba(15, 23, 42, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '10px',
              padding: '14px 18px',
            }}
          >
            <span style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Total Calculations
            </span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#f8fafc', marginTop: '2px' }}>
              {historyList.length}
            </div>
          </div>

          <div
            style={{
              background: 'rgba(15, 23, 42, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '10px',
              padding: '14px 18px',
            }}
          >
            <span style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Carriers Quoted
            </span>
            <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#38bdf8', marginTop: '2px' }}>
              {carrierOptions.length}
            </div>
          </div>

          <div
            style={{
              background: 'rgba(15, 23, 42, 0.6)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
              borderRadius: '10px',
              padding: '14px 18px',
            }}
          >
            <span style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Latest Quote ID
            </span>
            <div
              style={{
                fontSize: '1rem',
                fontWeight: 700,
                color: '#34d399',
                marginTop: '6px',
                fontFamily: 'monospace',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {historyList[0]?.calculation_id || '—'}
            </div>
          </div>
        </div>
      )}

      {/* Search & Filter Bar (Only shown if history has items or active filter) */}
      {(historyList.length > 0 || hasActiveFilters) && (
        <div
          className="card"
          style={{
            padding: '14px 18px',
            marginBottom: '20px',
            background: 'rgba(15, 23, 42, 0.5)',
            border: '1px solid rgba(255, 255, 255, 0.06)',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
            {/* Search Input */}
            <div style={{ flex: 1, minWidth: '240px', position: 'relative' }}>
              <Search
                size={16}
                color="#64748b"
                style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                className="form-control"
                style={{ paddingLeft: '36px', fontSize: '0.85rem' }}
                placeholder="Search by Quote ID, carrier, origin, destination..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Carrier Filter */}
            <div style={{ width: '180px' }}>
              <select
                value={carrierFilter}
                onChange={(e) => setCarrierFilter(e.target.value)}
                className="form-control"
                style={{ fontSize: '0.85rem' }}
              >
                <option value="">All Carriers</option>
                {carrierOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            {/* Currency Filter */}
            <div style={{ width: '140px' }}>
              <select
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value)}
                className="form-control"
                style={{ fontSize: '0.85rem' }}
              >
                <option value="">All Currencies</option>
                {currencyOptions.map((curr) => (
                  <option key={curr} value={curr}>{curr}</option>
                ))}
              </select>
            </div>

            {/* Reset Filters CTA */}
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={resetFilters}
                style={{ padding: '8px 12px', fontSize: '0.82rem', borderColor: '#38bdf8', color: '#38bdf8' }}
                title="Reset search and filters"
              >
                <X size={13} />
                <span>Reset</span>
              </button>
            )}
          </div>

          {/* Active Filter Counter */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginTop: '10px',
              paddingTop: '8px',
              borderTop: '1px solid rgba(255, 255, 255, 0.04)',
              fontSize: '0.78rem',
              color: '#64748b',
            }}
          >
            <span>
              Showing <strong style={{ color: '#f8fafc' }}>{filteredList.length}</strong> of {historyList.length} calculations
              {hasActiveFilters && <span style={{ color: '#38bdf8', marginLeft: '6px' }}>(Filtered view)</span>}
            </span>
            <span>
              Live Stored Records • Real Calculation History
            </span>
          </div>
        </div>
      )}

      {/* Error Notice */}
      {error && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            padding: '14px 18px',
            borderRadius: '8px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            color: '#fca5a5',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertCircle size={18} color="#ef4444" />
            <span>{error}</span>
          </div>
          <button type="button" className="btn btn-danger btn-sm" onClick={loadHistory}>
            Retry
          </button>
        </div>
      )}

      {/* History Table Container */}
      <div
        className="table-container"
        style={{
          width: '100%',
          maxWidth: '100%',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
          background: 'var(--bg-card)',
          borderRadius: '10px',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <table
          className="data-table"
          style={{
            width: '100%',
            minWidth: '950px',
            borderCollapse: 'collapse',
          }}
        >
          <thead>
            <tr style={{ background: '#0b1120', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Calculation ID
              </th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Date & Time
              </th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Carrier
              </th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Origin → Destination
              </th>
              <th style={{ padding: '14px 16px', textAlign: 'left', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Weight
              </th>
              <th style={{ padding: '14px 16px', textAlign: 'right', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Final Freight
              </th>
              <th style={{ padding: '14px 16px', textAlign: 'center', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Currency
              </th>
              <th style={{ padding: '14px 16px', textAlign: 'center', fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              // Loading Skeleton Rows
              [...Array(4)].map((_, i) => (
                <tr key={`skeleton-${i}`} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                  <td style={{ padding: '16px' }}>
                    <div style={{ height: '14px', width: '110px', background: '#1e293b', borderRadius: '4px' }} />
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ height: '14px', width: '130px', background: '#1e293b', borderRadius: '4px' }} />
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ height: '14px', width: '120px', background: '#1e293b', borderRadius: '4px' }} />
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ height: '14px', width: '150px', background: '#1e293b', borderRadius: '4px' }} />
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ height: '14px', width: '70px', background: '#1e293b', borderRadius: '4px' }} />
                  </td>
                  <td style={{ padding: '16px', textAlign: 'right' }}>
                    <div style={{ height: '14px', width: '80px', background: '#1e293b', borderRadius: '4px', marginLeft: 'auto' }} />
                  </td>
                  <td style={{ padding: '16px', textAlign: 'center' }}>
                    <div style={{ height: '14px', width: '40px', background: '#1e293b', borderRadius: '4px', margin: '0 auto' }} />
                  </td>
                  <td style={{ padding: '16px', textAlign: 'center' }}>
                    <div style={{ height: '26px', width: '90px', background: '#1e293b', borderRadius: '4px', margin: '0 auto' }} />
                  </td>
                </tr>
              ))
            ) : filteredList.length > 0 ? (
              // Real Data Rows
              filteredList.map((item) => {
                const isCopied = copiedId === item.calculation_id;
                const currSym = getCurrencySymbol(item.currency);
                return (
                  <tr
                    key={item.id || item.calculation_id}
                    style={{
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                      transition: 'background 0.15s ease',
                      cursor: 'pointer',
                    }}
                    onClick={() => setSelectedCalc(item)}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.02)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    {/* Calculation ID */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontSize: '0.82rem',
                            fontWeight: 600,
                            color: '#38bdf8',
                            background: 'rgba(56, 189, 248, 0.1)',
                            border: '1px solid rgba(56, 189, 248, 0.25)',
                            padding: '2px 8px',
                            borderRadius: '4px',
                          }}
                        >
                          {item.calculation_id}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => handleCopyId(item.calculation_id, e)}
                          title="Copy Calculation ID"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: isCopied ? '#34d399' : '#64748b',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'inline-flex',
                            alignItems: 'center',
                          }}
                        >
                          {isCopied ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                      </div>
                    </td>

                    {/* Date & Time */}
                    <td style={{ padding: '14px 16px', fontSize: '0.82rem', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Clock size={13} color="#64748b" />
                        <span>{formatExtractedAt(item.created_at)}</span>
                      </div>
                    </td>

                    {/* Carrier & Service */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontWeight: 600, color: '#f1f5f9', fontSize: '0.86rem' }}>
                        {item.carrier}
                      </div>
                      {(item.service_level || item.service) && (
                        <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '2px' }}>
                          {item.service_level || item.service}
                        </div>
                      )}
                    </td>

                    {/* Route (Origin → Destination) */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', color: '#f1f5f9' }}>
                        <span style={{ fontWeight: 500 }}>{item.origin}</span>
                        <ArrowRight size={13} color="#38bdf8" />
                        <span style={{ fontWeight: 500 }}>{item.destination}</span>
                      </div>
                    </td>

                    {/* Weight */}
                    <td style={{ padding: '14px 16px', fontSize: '0.84rem', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                      <div>
                        <strong>{item.entered_weight}</strong> {item.weight_unit || 'kg'}
                      </div>
                      {item.is_volumetric && (
                        <div style={{ fontSize: '0.72rem', color: '#f59e0b', marginTop: '2px' }}>
                          Volumetric ({item.chargeable_weight} {item.chargeable_weight_unit || 'kg'})
                        </div>
                      )}
                    </td>

                    {/* Final Freight */}
                    <td style={{ padding: '14px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <span
                        style={{
                          fontSize: '0.94rem',
                          fontWeight: 700,
                          color: '#34d399',
                          fontFamily: 'monospace',
                        }}
                      >
                        {currSym} {Number(item.final_freight).toFixed(2)}
                      </span>
                    </td>

                    {/* Currency */}
                    <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '10px',
                          background: 'rgba(255, 255, 255, 0.05)',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                          color: '#e2e8f0',
                        }}
                      >
                        {item.currency || 'USD'}
                      </span>
                    </td>

                    {/* Actions */}
                    <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{
                          fontSize: '0.78rem',
                          padding: '4px 10px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCalc(item);
                        }}
                      >
                        <Eye size={13} />
                        <span>View Details</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              // Empty State
              <tr>
                <td colSpan={8} style={{ padding: '56px 20px', textAlign: 'center' }}>
                  <div style={{ maxWidth: '420px', margin: '0 auto' }}>
                    <div
                      style={{
                        width: '56px',
                        height: '56px',
                        borderRadius: '50%',
                        background: 'rgba(56, 189, 248, 0.1)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 16px',
                        color: '#38bdf8',
                      }}
                    >
                      <Calculator size={26} />
                    </div>

                    <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#f8fafc', marginBottom: '8px' }}>
                      {hasActiveFilters ? 'No matching calculations' : 'No calculations yet'}
                    </h3>

                    <p style={{ color: '#94a3b8', fontSize: '0.86rem', lineHeight: 1.5, marginBottom: '20px' }}>
                      {hasActiveFilters
                        ? 'No stored calculation records matched your search query or filter constraints.'
                        : 'Calculate freight rates with our rate cards to generate verified, auditable quote records.'}
                    </p>

                    {hasActiveFilters ? (
                      <button type="button" className="btn btn-outline btn-sm" onClick={resetFilters}>
                        Reset Filters
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setActiveTab('calculator')}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', margin: '0 auto' }}
                      >
                        <Calculator size={16} />
                        <span>Go to Rate Calculator</span>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* ==================================================== */}
      {/* CALCULATION DETAILS MODAL                            */}
      {/* ==================================================== */}
      {selectedCalc && (
        <div className="modal-overlay" onClick={() => setSelectedCalc(null)}>
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '640px', width: '100%' }}
          >
            {/* Modal Header */}
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    background: 'rgba(56, 189, 248, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#38bdf8',
                  }}
                >
                  <FileText size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: '#f8fafc' }}>
                    Calculation Details
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                    <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Quote Ref:</span>
                    <span style={{ fontSize: '0.78rem', fontFamily: 'monospace', color: '#38bdf8', fontWeight: 600 }}>
                      {selectedCalc.calculation_id}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ border: 'none', padding: '6px' }}
                onClick={() => setSelectedCalc(null)}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="modal-body" style={{ padding: '20px 24px' }}>
              {/* Carrier & Date Header Banner */}
              <div
                style={{
                  background: 'rgba(255, 255, 255, 0.03)',
                  border: '1px solid rgba(255, 255, 255, 0.06)',
                  borderRadius: '8px',
                  padding: '12px 16px',
                  marginBottom: '18px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b', textTransform: 'uppercase' }}>Carrier & Service</div>
                  <div style={{ fontWeight: 700, fontSize: '0.98rem', color: '#f8fafc' }}>
                    {selectedCalc.carrier}
                    <span style={{ fontWeight: 400, color: '#94a3b8', fontSize: '0.85rem', marginLeft: '6px' }}>
                      • {selectedCalc.service_level || selectedCalc.service || 'Standard'}
                    </span>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.74rem', color: '#64748b', textTransform: 'uppercase' }}>Quoted At</div>
                  <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
                    {formatExtractedAt(selectedCalc.created_at)}
                  </div>
                </div>
              </div>

              {/* SECTION 1: Shipment Specifications */}
              <div style={{ marginBottom: '18px' }}>
                <h4 style={{ fontSize: '0.82rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '10px' }}>
                  Shipment & Route Specifications
                </h4>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: '10px',
                    fontSize: '0.84rem',
                  }}
                >
                  <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: '6px' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Origin</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{selectedCalc.origin}</span>
                  </div>

                  <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: '6px' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Destination</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{selectedCalc.destination}</span>
                  </div>

                  <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: '6px' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Entered Weight</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>
                      {selectedCalc.entered_weight} {selectedCalc.weight_unit || 'kg'}
                    </span>
                  </div>

                  <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: '6px' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Chargeable Weight</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>
                      {selectedCalc.chargeable_weight} {selectedCalc.chargeable_weight_unit || 'kg'}
                      {selectedCalc.is_volumetric && (
                        <span style={{ color: '#f59e0b', fontSize: '0.72rem', marginLeft: '6px' }}>(Volumetric)</span>
                      )}
                    </span>
                  </div>

                  <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: '6px' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Quantity</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>{selectedCalc.quantity || 1} units</span>
                  </div>

                  <div style={{ background: '#0b1120', padding: '10px 12px', borderRadius: '6px' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Dimensions</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>
                      {selectedCalc.dimensions || (selectedCalc.length ? `${selectedCalc.length} × ${selectedCalc.width} × ${selectedCalc.height} ${selectedCalc.dimension_unit || 'cm'}` : 'Not provided')}
                    </span>
                  </div>
                </div>
              </div>

              {/* SECTION 2: Financial Breakdown */}
              <div style={{ marginBottom: '18px' }}>
                <h4 style={{ fontSize: '0.82rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '10px' }}>
                  Financial Breakdown
                </h4>
                <div
                  style={{
                    background: '#0b1120',
                    borderRadius: '8px',
                    border: '1px solid rgba(255,255,255,0.06)',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 14px', borderBottom: '1px solid rgba(255,255,255,0.04)', fontSize: '0.84rem' }}>
                    <span style={{ color: '#94a3b8' }}>Base Freight</span>
                    <span style={{ fontWeight: 600, color: '#f8fafc', fontFamily: 'monospace' }}>
                      {formatCurrency(selectedCalc.base_freight, selectedCalc.currency)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 14px', borderBottom: '1px solid rgba(255,255,255,0.04)', fontSize: '0.84rem' }}>
                    <span style={{ color: '#94a3b8' }}>
                      Fuel Surcharge {selectedCalc.fuel_surcharge_percent ? `(${selectedCalc.fuel_surcharge_percent}%)` : ''}
                    </span>
                    <span style={{ fontWeight: 500, color: selectedCalc.fuel_surcharge ? '#f8fafc' : '#64748b', fontFamily: 'monospace' }}>
                      {selectedCalc.fuel_surcharge !== null && selectedCalc.fuel_surcharge !== undefined
                        ? formatCurrency(selectedCalc.fuel_surcharge, selectedCalc.currency)
                        : 'Not specified'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 14px', borderBottom: '1px solid rgba(255,255,255,0.04)', fontSize: '0.84rem' }}>
                    <span style={{ color: '#94a3b8' }}>Additional Charges / Fees</span>
                    <span style={{ fontWeight: 500, color: selectedCalc.additional_charges ? '#f8fafc' : '#64748b', fontFamily: 'monospace' }}>
                      {selectedCalc.additional_charges !== null && selectedCalc.additional_charges !== undefined
                        ? formatCurrency(selectedCalc.additional_charges, selectedCalc.currency)
                        : 'Not specified'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 14px', borderBottom: '1px solid rgba(255,255,255,0.04)', fontSize: '0.84rem' }}>
                    <span style={{ color: '#94a3b8' }}>Taxable Amount</span>
                    <span style={{ fontWeight: 600, color: '#f8fafc', fontFamily: 'monospace' }}>
                      {formatCurrency(selectedCalc.taxable_amount, selectedCalc.currency)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 14px', borderBottom: '1px solid rgba(255,255,255,0.04)', fontSize: '0.84rem' }}>
                    <span style={{ color: '#94a3b8' }}>
                      GST / Tax {selectedCalc.gst_percent ? `(${selectedCalc.gst_percent}%)` : ''}
                    </span>
                    <span style={{ fontWeight: 500, color: selectedCalc.gst ? '#f8fafc' : '#64748b', fontFamily: 'monospace' }}>
                      {selectedCalc.gst !== null && selectedCalc.gst !== undefined
                        ? formatCurrency(selectedCalc.gst, selectedCalc.currency)
                        : 'Not specified'}
                    </span>
                  </div>

                  {/* Final Freight Highlight */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '12px 14px',
                      background: 'rgba(16, 185, 129, 0.1)',
                      borderTop: '1px solid rgba(16, 185, 129, 0.25)',
                    }}
                  >
                    <span style={{ fontWeight: 700, color: '#10b981', fontSize: '0.92rem' }}>Final Freight</span>
                    <span style={{ fontWeight: 800, color: '#10b981', fontSize: '1.2rem', fontFamily: 'monospace' }}>
                      {formatCurrency(selectedCalc.final_freight, selectedCalc.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* SECTION 3: Rate Card Source Reference */}
              <div>
                <h4 style={{ fontSize: '0.82rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '10px' }}>
                  Rate Card Source & Compliance
                </h4>
                <div
                  style={{
                    background: '#0b1120',
                    borderRadius: '8px',
                    padding: '12px 14px',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: '10px',
                    fontSize: '0.82rem',
                  }}
                >
                  <div style={{ gridColumn: 'span 2' }}>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Source Rate Card File</span>
                    <span style={{ fontWeight: 500, color: '#38bdf8', wordBreak: 'break-all' }}>
                      {selectedCalc.document_name || 'Standard Agreement'}
                    </span>
                  </div>

                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Applicable Weight Slab</span>
                    <span style={{ fontWeight: 600, color: '#f1f5f9' }}>
                      {selectedCalc.weight_slab || 'Standard Tier'}
                    </span>
                  </div>

                  <div>
                    <span style={{ color: '#64748b', display: 'block', fontSize: '0.72rem', marginBottom: '2px' }}>Transit Time</span>
                    <span style={{ fontWeight: 500, color: '#cbd5e1' }}>
                      {selectedCalc.transit_time || 'Standard Transit'}
                    </span>
                  </div>

                  {selectedCalc.minimum_charge_applied && (
                    <div style={{ gridColumn: 'span 2', color: '#38bdf8', fontSize: '0.78rem' }}>
                      ℹ️ Minimum baseline charge applied ({formatCurrency(selectedCalc.minimum_charge, selectedCalc.currency)})
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setSelectedCalc(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setSelectedCalc(null);
                  setActiveTab('calculator');
                }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Calculator size={14} />
                <span>Calculate Rate</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Calculation History Confirmation Modal */}
      {isClearModalOpen && (
        <div
          className="modal-overlay"
          onClick={() => !isClearing && setIsClearModalOpen(false)}
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '480px', width: '100%' }}
          >
            {/* Modal Header */}
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '8px',
                    background: 'rgba(239, 68, 68, 0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#f87171',
                  }}
                >
                  <AlertTriangle size={20} />
                </div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#f8fafc' }}>
                  Clear calculation history?
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ border: 'none', padding: '4px' }}
                onClick={() => setIsClearModalOpen(false)}
                disabled={isClearing}
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="modal-body" style={{ padding: '22px 24px' }}>
              <p style={{ color: '#e2e8f0', fontSize: '0.92rem', lineHeight: '1.5', marginTop: 0, marginBottom: '16px' }}>
                This will permanently remove all saved calculations. Rate cards and archived documents will not be affected.
              </p>

              {clearError && (
                <div
                  style={{
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    marginBottom: '14px',
                    color: '#f87171',
                    fontSize: '0.84rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <AlertCircle size={16} />
                  <span>{clearError}</span>
                </div>
              )}

              <div
                style={{
                  background: 'rgba(15, 23, 42, 0.8)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: '8px',
                  padding: '14px 16px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Saved Calculations to Remove</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#f8fafc', fontFamily: 'monospace' }}>
                    {historyList.length}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Rate Cards & Documents</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#34d399' }}>
                    Safe & Unchanged
                  </span>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div
              className="modal-footer"
              style={{
                background: '#0b1120',
                borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                padding: '16px 24px',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
              }}
            >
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
                className="btn btn-danger btn-sm"
                onClick={handleConfirmClearHistory}
                disabled={isClearing}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Trash2 size={13} />
                <span>{isClearing ? 'Clearing History...' : 'Clear History'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
