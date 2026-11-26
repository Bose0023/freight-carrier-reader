import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Upload,
} from 'lucide-react';
import ConfidenceBadge from '../components/ConfidenceBadge';
import { api } from '../api/client';
import { formatExtractedAt } from '../utils/formatters';

export default function AnalyticsPage({ setActiveTab, setSelectedDocId, onNotify }) {
  const [docs, setDocs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'schedules', direction: 'desc' });

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      const [analyticsRes, docsRes] = await Promise.all([
        api.getDashboardAnalytics().catch(() => null),
        api.listDocuments({ limit: 200, sort_by: 'newest' }).catch(() => []),
      ]);
      setAnalytics(analyticsRes);
      setDocs(Array.isArray(docsRes) ? docsRes : []);
    } catch (err) {
      onNotify?.(`Failed to load analytics: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getDashboardAnalytics().catch(() => null),
      api.listDocuments({ limit: 200, sort_by: 'newest' }).catch(() => []),
    ])
      .then(([analyticsRes, docsRes]) => {
        if (!active) return;
        setAnalytics(analyticsRes);
        setDocs(Array.isArray(docsRes) ? docsRes : []);
      })
      .catch((err) => {
        if (active) onNotify?.(`Failed to load analytics: ${err.message}`, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  // Aggregate carrier performance metrics from real documents
  const carrierRows = useMemo(() => {
    const map = {};
    docs.forEach((doc) => {
      const key = (doc.carrier_name || 'Unidentified Carrier').trim();
      if (!map[key]) {
        map[key] = {
          carrier: key,
          schedules: 0,
          totalTiers: 0,
          flaggedTiers: 0,
          verifiedCount: 0,
          confValues: [],
          formats: new Set(),
          latestAt: doc.updated_at || doc.created_at,
          latestDocId: doc.id,
        };
      }
      const entry = map[key];
      entry.schedules += 1;
      entry.totalTiers += doc.total_items || 0;
      entry.flaggedTiers += doc.low_confidence_items || 0;
      if ((doc.status || '').toLowerCase() === 'verified') entry.verifiedCount += 1;
      if (typeof doc.overall_confidence === 'number' && doc.overall_confidence > 0) {
        entry.confValues.push(doc.overall_confidence);
      }
      if (doc.file_type) entry.formats.add(doc.file_type.toUpperCase());
      if (new Date(doc.updated_at || doc.created_at) > new Date(entry.latestAt)) {
        entry.latestAt = doc.updated_at || doc.created_at;
        entry.latestDocId = doc.id;
      }
    });

    return Object.values(map).map((row) => ({
      ...row,
      formats: Array.from(row.formats),
      meanConfidence:
        row.confValues.length > 0
          ? Number((row.confValues.reduce((a, b) => a + b, 0) / row.confValues.length).toFixed(1))
          : 0,
      verifiedPct: row.schedules > 0 ? Math.round((row.verifiedCount / row.schedules) * 100) : 0,
    }));
  }, [docs]);

  const filteredAndSortedCarriers = useMemo(() => {
    let list = [...carrierRows];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (r) =>
          r.carrier.toLowerCase().includes(q) ||
          r.formats.some((f) => f.toLowerCase().includes(q))
      );
    }

    list.sort((a, b) => {
      const dir = sortConfig.direction === 'asc' ? 1 : -1;
      const k = sortConfig.key;
      if (k === 'carrier') return a.carrier.localeCompare(b.carrier) * dir;
      if (k === 'latestAt') return (new Date(a.latestAt) - new Date(b.latestAt)) * dir;
      return ((a[k] ?? 0) - (b[k] ?? 0)) * dir;
    });

    return list;
  }, [carrierRows, searchQuery, sortConfig]);

  const toggleSort = (key) => {
    setSortConfig((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'desc' ? 'asc' : 'desc' }
        : { key, direction: 'desc' }
    );
  };

  const renderSortIcon = (key) => {
    if (sortConfig.key !== key) return <ArrowUpDown size={11} style={{ opacity: 0.45 }} />;
    return sortConfig.direction === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />;
  };

  // Confidence Histogram Buckets (flat bar chart)
  const confidenceBuckets = useMemo(() => {
    const buckets = [
      { label: '90–100%', count: 0, color: '#10b981' },
      { label: '80–89%', count: 0, color: '#2563eb' },
      { label: '< 80%', count: 0, color: '#f59e0b' },
      { label: 'Unscored', count: 0, color: '#a1a1aa' },
    ];
    docs.forEach((d) => {
      const c = d.overall_confidence;
      if (!c || c <= 0) buckets[3].count += 1;
      else if (c >= 90) buckets[0].count += 1;
      else if (c >= 80) buckets[1].count += 1;
      else buckets[2].count += 1;
    });
    const max = Math.max(...buckets.map((b) => b.count), 1);
    return buckets.map((b) => ({ ...b, heightPct: Math.round((b.count / max) * 100) }));
  }, [docs]);

  // Format Mix
  const formatDistribution = useMemo(() => {
    const counts = {};
    docs.forEach((d) => {
      const label = (d.file_type || 'other').toUpperCase();
      counts[label] = (counts[label] || 0) + 1;
    });
    return Object.entries(counts)
      .map(([format, count]) => ({
        format,
        count,
        pct: docs.length > 0 ? Math.round((count / docs.length) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [docs]);

  const totalTiers = docs.reduce((acc, d) => acc + (d.total_items || 0), 0);
  const verifiedDocs = docs.filter((d) => (d.status || '').toLowerCase() === 'verified').length;
  const verifiedRate = docs.length > 0 ? Math.round((verifiedDocs / docs.length) * 100) : 0;

  return (
    <div className="page-content">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Carrier Analytics</h1>
          <p className="page-subtitle">
            Schedule throughput, parsing accuracy distribution, and carrier-level extraction audit metrics.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadAnalytics}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'spin-animation' : ''} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setActiveTab('upload')}
          >
            <Upload size={13} />
            <span>Ingest Rate Card</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="kpi-strip">
        <div className="kpi-cell">
          <div className="kpi-label">Active Carriers</div>
          <div className="kpi-value">{carrierRows.length}</div>
          <div className="kpi-meta">Distinct tariff providers</div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Extracted Rate Tiers</div>
          <div className="kpi-value">{analytics?.total_rates_extracted ?? totalTiers}</div>
          <div className="kpi-meta">Lane-weight pricing rows</div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Verification Rate</div>
          <div className="kpi-value">{verifiedRate}%</div>
          <div className="kpi-meta">{verifiedDocs} of {docs.length} schedules locked</div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Weighted Confidence</div>
          <div className="kpi-value">
            {analytics?.average_confidence ? `${analytics.average_confidence}%` : '—'}
          </div>
          <div className="kpi-meta">Mean extraction accuracy</div>
        </div>
      </div>

      {/* Clean Flat Minimal Charts */}
      <div className="analytics-charts-grid">
        {/* Chart 1: Carrier Schedule Volume (Flat Horizontal Bars) */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Schedule Volume by Carrier</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Rate card count and mean confidence score
              </p>
            </div>
          </div>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton-line" style={{ height: '24px', width: '100%' }} />
              ))}
            </div>
          ) : carrierRows.length === 0 ? (
            <div style={{ padding: '28px 0', textAlign: 'center', fontSize: '12.5px', color: 'var(--text-muted)' }}>
              No carrier schedule data available.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {carrierRows
                .slice()
                .sort((a, b) => b.schedules - a.schedules)
                .slice(0, 6)
                .map((row) => {
                  const maxSched = Math.max(...carrierRows.map((x) => x.schedules), 1);
                  const widthPct = Math.round((row.schedules / maxSched) * 100);
                  return (
                    <div key={row.carrier}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '12.5px',
                          marginBottom: '5px',
                        }}
                      >
                        <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{row.carrier}</span>
                        <span className="mono tabular-nums" style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {row.schedules} schedule{row.schedules !== 1 ? 's' : ''} · {row.totalTiers} tiers
                        </span>
                      </div>
                      <div
                        style={{
                          width: '100%',
                          height: '8px',
                          backgroundColor: 'var(--bg-subtle)',
                          borderRadius: 'var(--radius-xs)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${widthPct}%`,
                            height: '100%',
                            backgroundColor: 'var(--accent)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>

        {/* Chart 2: Confidence Histogram & Format Distribution (Flat Column Bars) */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Confidence Distribution & Formats</h3>
              <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                Document accuracy buckets and ingested file mix
              </p>
            </div>
          </div>

          {loading ? (
            <div className="skeleton-line" style={{ height: '160px', width: '100%' }} />
          ) : (
            <div>
              {/* Flat SVG / Flex Column Chart */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '12px',
                  alignItems: 'end',
                  height: '120px',
                  padding: '12px 12px 0',
                  backgroundColor: 'var(--bg-canvas)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  marginBottom: '14px',
                }}
              >
                {confidenceBuckets.map((bucket) => (
                  <div
                    key={bucket.label}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      height: '100%',
                      gap: '6px',
                    }}
                  >
                    <span className="mono tabular-nums" style={{ fontSize: '11.5px', fontWeight: 600 }}>
                      {bucket.count}
                    </span>
                    <div
                      style={{
                        width: '32px',
                        height: `${Math.max(4, bucket.heightPct * 0.68)}px`,
                        backgroundColor: bucket.color,
                        borderRadius: '3px 3px 0 0',
                      }}
                    />
                  </div>
                ))}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: '12px',
                  textAlign: 'center',
                  fontSize: '11.5px',
                  color: 'var(--text-secondary)',
                  marginBottom: '16px',
                }}
              >
                {confidenceBuckets.map((b) => (
                  <span key={b.label} className="mono">
                    {b.label}
                  </span>
                ))}
              </div>

              {/* Format Mix Strip */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '8px',
                  paddingTop: '12px',
                  borderTop: '1px solid var(--border-color)',
                }}
              >
                {formatDistribution.map((f) => (
                  <div
                    key={f.format}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '4px 8px',
                      borderRadius: 'var(--radius-sm)',
                      border: '1px solid var(--border-color)',
                      backgroundColor: 'var(--bg-canvas)',
                      fontSize: '11.5px',
                    }}
                  >
                    <span className="format-tag">{f.format}</span>
                    <span className="mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {f.count} ({f.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* High-Density Sortable Carrier Performance Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border-color)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div>
            <h3 className="card-title">Carrier Performance Ledger</h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Click column headers to sort · Click any carrier row to open its latest schedule
            </p>
          </div>

          <div style={{ position: 'relative', width: '240px' }}>
            <Search
              size={13}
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
              placeholder="Filter carrier or format..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '30px', fontSize: '12.5px' }}
            />
          </div>
        </div>

        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th className="sortable" onClick={() => toggleSort('carrier')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    Carrier {renderSortIcon('carrier')}
                  </span>
                </th>
                <th>Formats</th>
                <th className="sortable" style={{ textAlign: 'right' }} onClick={() => toggleSort('schedules')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    Schedules {renderSortIcon('schedules')}
                  </span>
                </th>
                <th className="sortable" style={{ textAlign: 'right' }} onClick={() => toggleSort('totalTiers')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    Total Tiers {renderSortIcon('totalTiers')}
                  </span>
                </th>
                <th className="sortable" style={{ textAlign: 'right' }} onClick={() => toggleSort('flaggedTiers')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    Flagged {renderSortIcon('flaggedTiers')}
                  </span>
                </th>
                <th className="sortable" style={{ textAlign: 'right' }} onClick={() => toggleSort('verifiedPct')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    Verified {renderSortIcon('verifiedPct')}
                  </span>
                </th>
                <th className="sortable" onClick={() => toggleSort('meanConfidence')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    Mean Conf. {renderSortIcon('meanConfidence')}
                  </span>
                </th>
                <th className="sortable" onClick={() => toggleSort('latestAt')}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    Latest Sync {renderSortIcon('latestAt')}
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [1, 2, 3].map((i) => (
                  <tr key={i}>
                    <td colSpan={8}>
                      <div className="skeleton-line" style={{ height: '18px', width: '100%' }} />
                    </td>
                  </tr>
                ))
              ) : filteredAndSortedCarriers.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)' }}>
                    No carrier metrics match the current filter.
                  </td>
                </tr>
              ) : (
                filteredAndSortedCarriers.map((row) => (
                  <tr
                    key={row.carrier}
                    style={{ cursor: 'pointer' }}
                    onClick={() => {
                      setSelectedDocId(row.latestDocId);
                      setActiveTab('details');
                    }}
                  >
                    <td style={{ fontWeight: 600 }}>{row.carrier}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {row.formats.map((f) => (
                          <span key={f} className="format-tag">
                            {f}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="mono tabular-nums" style={{ textAlign: 'right' }}>
                      {row.schedules}
                    </td>
                    <td className="mono tabular-nums" style={{ textAlign: 'right' }}>
                      {row.totalTiers}
                    </td>
                    <td
                      className="mono tabular-nums"
                      style={{
                        textAlign: 'right',
                        color: row.flaggedTiers > 0 ? 'var(--warning-text)' : 'var(--text-muted)',
                      }}
                    >
                      {row.flaggedTiers}
                    </td>
                    <td className="mono tabular-nums" style={{ textAlign: 'right' }}>
                      {row.verifiedPct}%
                    </td>
                    <td>
                      {row.meanConfidence > 0 ? (
                        <ConfidenceBadge score={row.meanConfidence} />
                      ) : (
                        <span style={{ color: 'var(--text-placeholder)' }}>—</span>
                      )}
                    </td>
                    <td className="mono tabular-nums" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                      {formatExtractedAt(row.latestAt)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
