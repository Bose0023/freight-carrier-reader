import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FileText,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Upload,
  FileSpreadsheet,
  ArrowRight,
  RefreshCw,
  Calculator,
  BarChart3,
  ChevronRight,
} from 'lucide-react';
import ConfidenceBadge from '../components/ConfidenceBadge';
import { api } from '../api/client';
import { formatExtractedAt } from '../utils/formatters';

export default function Dashboard({ setActiveTab, setSelectedDocId, onNotify }) {
  const [docs, setDocs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const loadData = useCallback(
    async (isManualRefresh = false) => {
      try {
        if (isManualRefresh) setRefreshing(true);

        const [analyticsData, docsData] = await Promise.all([
          api.getDashboardAnalytics().catch(() => null),
          api.listDocuments({ limit: 100, sort_by: 'newest' }).catch(() => []),
        ]);

        setError(null);
        setAnalytics(analyticsData);
        setDocs(Array.isArray(docsData) ? docsData : []);

        if (isManualRefresh) {
          onNotify?.('Workspace metrics synchronized', 'success');
        }
      } catch (err) {
        setError(err.message || 'Failed to load workspace metrics');
        onNotify?.(`Failed to load overview: ${err.message}`, 'error');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      api.getDashboardAnalytics().catch(() => null),
      api.listDocuments({ limit: 100, sort_by: 'newest' }).catch(() => []),
    ])
      .then(([analyticsData, docsData]) => {
        if (!active) return;
        setError(null);
        setAnalytics(analyticsData);
        setDocs(Array.isArray(docsData) ? docsData : []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load workspace metrics');
        onNotify?.(`Failed to load overview: ${err.message}`, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  const metrics = useMemo(() => {
    const total = docs.length;
    const verified = docs.filter((d) => (d.status || '').toLowerCase() === 'verified').length;
    const needsReview = docs.filter((d) => {
      const s = (d.status || '').toLowerCase();
      return d.low_confidence_items > 0 || s === 'uploaded' || s === 'processing';
    }).length;

    const validConfs = docs.filter(
      (d) => typeof d.overall_confidence === 'number' && d.overall_confidence > 0
    );
    const avgConfidence =
      validConfs.length > 0
        ? (validConfs.reduce((acc, d) => acc + d.overall_confidence, 0) / validConfs.length).toFixed(1)
        : analytics?.average_confidence
        ? Number(analytics.average_confidence).toFixed(1)
        : '—';

    const successful = docs.filter((d) => {
      const s = (d.status || '').toLowerCase();
      return s === 'extracted' || s === 'verified';
    }).length;

    const failed = docs.filter((d) => (d.status || '').toLowerCase() === 'failed').length;

    const successfulPercent = total > 0 ? Math.round((successful / total) * 100) : 0;
    const needsReviewPercent = total > 0 ? Math.round((needsReview / total) * 100) : 0;
    const failedPercent = total > 0 ? Math.round((failed / total) * 100) : 0;

    return {
      total,
      verified,
      needsReview,
      avgConfidence,
      successful,
      needsReviewCount: needsReview,
      failed,
      successfulPercent,
      needsReviewPercent,
      failedPercent,
      recentDocs: docs.slice(0, 6),
    };
  }, [docs, analytics]);

  const getFormatLabel = (fileType) => {
    const ft = (fileType || '').toLowerCase();
    if (ft === 'excel' || ft === 'xlsx' || ft === 'xls') return 'XLSX';
    if (ft === 'pdf') return 'PDF';
    if (ft === 'csv') return 'CSV';
    if (ft === 'json') return 'JSON';
    return 'OCR';
  };

  const getStatusPill = (doc) => {
    const s = (doc.status || '').toLowerCase();
    const isNeedsReview = doc.low_confidence_items > 0 || s === 'uploaded' || s === 'processing';
    if (s === 'verified') return <span className="pill pill-verified">Verified</span>;
    if (s === 'failed') return <span className="pill pill-failed">Failed</span>;
    if (isNeedsReview) return <span className="pill pill-review">Needs Review</span>;
    return <span className="pill pill-extracted">Parsed</span>;
  };

  if (loading) {
    return (
      <div className="page-content">
        <div className="page-header">
          <div>
            <div className="skeleton-line" style={{ width: '200px', height: '24px', marginBottom: '6px' }} />
            <div className="skeleton-line" style={{ width: '320px', height: '14px' }} />
          </div>
          <div className="skeleton-line" style={{ width: '90px', height: '30px' }} />
        </div>
        <div className="kpi-strip" style={{ height: '92px' }}>
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="kpi-cell">
              <div className="skeleton-line" style={{ width: '90px', height: '12px' }} />
              <div className="skeleton-line" style={{ width: '60px', height: '24px' }} />
              <div className="skeleton-line" style={{ width: '110px', height: '10px' }} />
            </div>
          ))}
        </div>
        <div className="dashboard-layout-grid">
          <div className="card" style={{ height: '300px' }}>
            {[1, 2, 3, 4].map((r) => (
              <div key={r} className="skeleton-line" style={{ height: '42px', width: '100%', marginBottom: '10px' }} />
            ))}
          </div>
          <div className="card" style={{ height: '300px' }}>
            <div className="skeleton-line" style={{ height: '10px', width: '100%', marginBottom: '18px' }} />
            {[1, 2, 3].map((r) => (
              <div key={r} className="skeleton-line" style={{ height: '38px', width: '100%', marginBottom: '10px' }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error && docs.length === 0 && !analytics) {
    return (
      <div className="page-content">
        <div className="card" style={{ maxWidth: '460px', margin: '48px auto', textAlign: 'center', padding: '36px 24px' }}>
          <AlertTriangle size={24} color="#dc2626" style={{ margin: '0 auto 12px', display: 'block' }} />
          <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '6px' }}>Unable to Load Overview</h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '18px' }}>{error}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => loadData()}>
            <RefreshCw size={13} />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-content">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Freight Rate Operations</h1>
          <p className="page-subtitle">
            Monitor carrier schedule ingestion, extraction confidence, and pending audit queues.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => loadData(true)}
            disabled={refreshing}
          >
            <RefreshCw size={13} className={refreshing ? 'spin-animation' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActiveTab('calculator')}
          >
            <Calculator size={13} />
            <span>Lane Quote</span>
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

      {/* Segmented KPI Strip */}
      <div className="kpi-strip">
        <div className="kpi-cell is-clickable" onClick={() => setActiveTab('history')}>
          <div className="kpi-label">
            <span>Carrier Schedules</span>
            <FileText size={14} color="var(--text-muted)" />
          </div>
          <div className="kpi-value">{metrics.total}</div>
          <div className="kpi-meta">Ingested rate agreements</div>
        </div>

        <div className="kpi-cell is-clickable" onClick={() => setActiveTab('history')}>
          <div className="kpi-label">
            <span>Verified Schedules</span>
            <ShieldCheck size={14} color="var(--success-dot)" />
          </div>
          <div className="kpi-value">{metrics.verified}</div>
          <div className="kpi-meta">
            {metrics.total > 0
              ? `${Math.round((metrics.verified / metrics.total) * 100)}% audited & locked`
              : 'Audited & locked'}
          </div>
        </div>

        <div className="kpi-cell is-clickable" onClick={() => setActiveTab('history')}>
          <div className="kpi-label">
            <span>Pending Review</span>
            <AlertTriangle size={14} color="var(--warning-dot)" />
          </div>
          <div
            className="kpi-value"
            style={{ color: metrics.needsReview > 0 ? 'var(--warning-text)' : 'var(--text-primary)' }}
          >
            {metrics.needsReview}
          </div>
          <div className="kpi-meta">
            {metrics.needsReview > 0 ? 'Requires manual verification' : 'Zero flagged schedules'}
          </div>
        </div>

        <div className="kpi-cell is-clickable" onClick={() => setActiveTab('analytics')}>
          <div className="kpi-label">
            <span>Mean Confidence</span>
            <CheckCircle2 size={14} color="var(--accent)" />
          </div>
          <div className="kpi-value">
            {metrics.avgConfidence !== '—' ? `${metrics.avgConfidence}%` : '—'}
          </div>
          <div className="kpi-meta">Weighted field recognition</div>
        </div>
      </div>

      {/* Main Content Grid */}
      {metrics.total === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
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
            <FileSpreadsheet size={18} />
          </div>
          <h3 style={{ fontSize: '15px', fontWeight: 600, marginBottom: '6px' }}>
            No carrier schedules ingested
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', maxWidth: '420px', margin: '0 auto 18px' }}>
            Upload a PDF, Excel, CSV, JSON, or scanned image rate card to build your carrier tariff repository.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setActiveTab('upload')}
          >
            <Upload size={13} />
            <span>Ingest First Rate Card</span>
          </button>
        </div>
      ) : (
        <div className="dashboard-layout-grid">
          {/* LEFT: Recent Carrier Schedules Table */}
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div
              style={{
                padding: '14px 18px',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div>
                <h3 className="card-title">Recent Carrier Schedules</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Latest ingested tariff documents and audit states
                </p>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-xs"
                onClick={() => setActiveTab('history')}
              >
                <span>View All</span>
                <ArrowRight size={12} />
              </button>
            </div>

            <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Carrier / File</th>
                    <th>Format</th>
                    <th style={{ textAlign: 'right' }}>Tiers</th>
                    <th>Confidence</th>
                    <th>Status</th>
                    <th>Updated</th>
                    <th style={{ width: '28px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.recentDocs.map((doc) => (
                    <tr
                      key={doc.id}
                      onClick={() => {
                        setSelectedDocId(doc.id);
                        setActiveTab('details');
                      }}
                      style={{ cursor: 'pointer' }}
                    >
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {doc.carrier_name || 'Unidentified Carrier'}
                        </div>
                        <div
                          style={{
                            fontSize: '11.5px',
                            color: 'var(--text-muted)',
                            maxWidth: '220px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                          title={doc.original_filename}
                        >
                          {doc.original_filename}
                        </div>
                      </td>
                      <td>
                        <span className="format-tag">{getFormatLabel(doc.file_type)}</span>
                      </td>
                      <td className="mono tabular-nums" style={{ textAlign: 'right', fontWeight: 500 }}>
                        {doc.total_items || 0}
                      </td>
                      <td>
                        {typeof doc.overall_confidence === 'number' && doc.overall_confidence > 0 ? (
                          <ConfidenceBadge score={doc.overall_confidence} />
                        ) : (
                          <span style={{ color: 'var(--text-placeholder)' }}>—</span>
                        )}
                      </td>
                      <td>{getStatusPill(doc)}</td>
                      <td className="mono tabular-nums" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                        {formatExtractedAt(doc.updated_at || doc.created_at)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <ChevronRight size={14} color="var(--text-muted)" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* RIGHT: Pipeline Breakdown & Carrier Volume */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Pipeline Distribution */}
            <div className="card" style={{ padding: '18px 20px' }}>
              <div className="card-header" style={{ marginBottom: '12px' }}>
                <div>
                  <h3 className="card-title">Extraction Audit Breakdown</h3>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Schedule validation mix across {metrics.total} documents
                  </p>
                </div>
              </div>

              {/* Flat Segmented Bar */}
              <div
                style={{
                  width: '100%',
                  height: '8px',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--bg-subtle)',
                  display: 'flex',
                  overflow: 'hidden',
                  marginBottom: '14px',
                }}
              >
                {metrics.total > 0 && (
                  <>
                    <div
                      style={{ width: `${metrics.successfulPercent}%`, backgroundColor: '#10b981' }}
                      title={`Parsed & Verified: ${metrics.successful}`}
                    />
                    <div
                      style={{ width: `${metrics.needsReviewPercent}%`, backgroundColor: '#f59e0b' }}
                      title={`Needs Review: ${metrics.needsReviewCount}`}
                    />
                    <div
                      style={{ width: `${metrics.failedPercent}%`, backgroundColor: '#ef4444' }}
                      title={`Failed: ${metrics.failed}`}
                    />
                  </>
                )}
              </div>

              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                }}
              >
                {[
                  {
                    label: 'Parsed / Verified',
                    count: metrics.successful,
                    pct: metrics.successfulPercent,
                    dot: '#10b981',
                  },
                  {
                    label: 'Needs Review',
                    count: metrics.needsReviewCount,
                    pct: metrics.needsReviewPercent,
                    dot: '#f59e0b',
                  },
                  {
                    label: 'Failed',
                    count: metrics.failed,
                    pct: metrics.failedPercent,
                    dot: '#ef4444',
                  },
                ].map((row, idx, arr) => (
                  <div
                    key={row.label}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      borderBottom: idx < arr.length - 1 ? '1px solid var(--border-color)' : 'none',
                      fontSize: '12.5px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: row.dot }} />
                      <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{row.label}</span>
                    </div>
                    <div className="mono tabular-nums" style={{ fontSize: '12.5px' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>{row.count}</strong>{' '}
                      <span style={{ color: 'var(--text-muted)' }}>({row.pct}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Carrier Distribution Minimal Bar List */}
            <div className="card" style={{ padding: '18px 20px' }}>
              <div className="card-header" style={{ marginBottom: '12px' }}>
                <h3 className="card-title">Carrier Coverage</h3>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => setActiveTab('analytics')}
                >
                  <BarChart3 size={12} />
                  <span>Full Analytics</span>
                </button>
              </div>

              {analytics?.carriers && analytics.carriers.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {analytics.carriers.slice(0, 5).map((c) => {
                    const maxCount = Math.max(...analytics.carriers.map((x) => x.count), 1);
                    const pct = Math.round((c.count / maxCount) * 100);
                    return (
                      <div key={c.carrier}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            fontSize: '12px',
                            marginBottom: '4px',
                          }}
                        >
                          <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{c.carrier}</span>
                          <span className="mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {c.count} doc{c.count !== 1 ? 's' : ''} · {c.avg_confidence}%
                          </span>
                        </div>
                        <div
                          style={{
                            width: '100%',
                            height: '5px',
                            backgroundColor: 'var(--bg-subtle)',
                            borderRadius: 'var(--radius-xs)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              backgroundColor: 'var(--slate-900)',
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
                  No extracted carrier metrics available yet.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
