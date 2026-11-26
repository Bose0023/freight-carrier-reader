import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  FileText, 
  ShieldCheck, 
  AlertTriangle, 
  CheckCircle2, 
  Upload, 
  Archive, 
  ArrowRight, 
  RefreshCw, 
  Clock, 
  ChevronRight, 
  Inbox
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

  // Load real application data from existing endpoints
  const loadData = useCallback(async (isManualRefresh = false) => {
    try {
      if (isManualRefresh) {
        setRefreshing(true);
      }

      const [analyticsData, docsData] = await Promise.all([
        api.getDashboardAnalytics().catch(() => null),
        api.listDocuments({ limit: 100, sort_by: 'newest' }).catch(() => [])
      ]);

      setError(null);
      setAnalytics(analyticsData);
      setDocs(Array.isArray(docsData) ? docsData : []);

      if (isManualRefresh) {
        onNotify?.('Dashboard metrics refreshed', 'success');
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
      setError(err.message || 'Failed to load dashboard metrics');
      onNotify?.(`Failed to load dashboard: ${err.message}`, 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Compute all metrics dynamically from actual application data — zero hardcoding
  const metrics = useMemo(() => {
    const total = docs.length;
    const verified = docs.filter((d) => (d.status || '').toLowerCase() === 'verified').length;
    
    // Needs review: low confidence items present, or status is uploaded/processing
    const needsReview = docs.filter((d) => {
      const s = (d.status || '').toLowerCase();
      return (d.low_confidence_items > 0) || s === 'uploaded' || s === 'processing';
    }).length;

    // Average confidence across extracted documents
    const validConfs = docs.filter(
      (d) => typeof d.overall_confidence === 'number' && d.overall_confidence > 0
    );
    const avgConfidence = validConfs.length > 0
      ? (validConfs.reduce((acc, d) => acc + d.overall_confidence, 0) / validConfs.length).toFixed(1)
      : (analytics?.average_confidence ? Number(analytics.average_confidence).toFixed(1) : '—');

    // Extraction Activity breakdown using real document statuses
    const successful = docs.filter((d) => {
      const s = (d.status || '').toLowerCase();
      return s === 'extracted' || s === 'verified';
    }).length;

    const failed = docs.filter((d) => (d.status || '').toLowerCase() === 'failed').length;

    const successfulPercent = total > 0 ? Math.round((successful / total) * 100) : 0;
    const needsReviewPercent = total > 0 ? Math.round((needsReview / total) * 100) : 0;
    const failedPercent = total > 0 ? Math.round((failed / total) * 100) : 0;

    // Latest 5 cards
    const recentDocs = docs.slice(0, 5);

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
      recentDocs
    };
  }, [docs, analytics]);

  // Format badge helper (consistent with HistoryPage)
  const getFormatBadge = (fileType) => {
    const ft = (fileType || '').toLowerCase();
    if (ft === 'pdf') {
      return {
        bg: 'rgba(56, 189, 248, 0.12)',
        color: '#38bdf8',
        border: 'rgba(56, 189, 248, 0.25)',
        label: 'PDF'
      };
    }
    if (ft === 'excel' || ft === 'xlsx' || ft === 'xls') {
      return {
        bg: 'rgba(16, 185, 129, 0.12)',
        color: '#34d399',
        border: 'rgba(16, 185, 129, 0.25)',
        label: 'EXCEL'
      };
    }
    if (ft === 'csv') {
      return {
        bg: 'rgba(245, 158, 11, 0.12)',
        color: '#fbbf24',
        border: 'rgba(245, 158, 11, 0.25)',
        label: 'CSV'
      };
    }
    if (ft === 'json') {
      return {
        bg: 'rgba(56, 189, 248, 0.12)',
        color: '#38bdf8',
        border: 'rgba(56, 189, 248, 0.25)',
        label: 'JSON'
      };
    }
    return {
      bg: 'rgba(192, 132, 252, 0.12)',
      color: '#c084fc',
      border: 'rgba(192, 132, 252, 0.25)',
      label: 'IMAGE OCR'
    };
  };

  // Status badge helper (consistent with HistoryPage)
  const getStatusBadge = (doc) => {
    const s = (doc.status || '').toLowerCase();
    const isNeedsReview = (doc.low_confidence_items > 0) || s === 'uploaded' || s === 'processing';

    if (s === 'verified') {
      return (
        <span
          style={{
            background: 'rgba(16, 185, 129, 0.15)',
            color: '#34d399',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            padding: '3px 8px',
            borderRadius: '4px',
            fontSize: '0.72rem',
            fontWeight: 600,
            textTransform: 'capitalize'
          }}
        >
          Verified
        </span>
      );
    }
    if (s === 'failed') {
      return (
        <span
          style={{
            background: 'rgba(239, 68, 68, 0.15)',
            color: '#f87171',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            padding: '3px 8px',
            borderRadius: '4px',
            fontSize: '0.72rem',
            fontWeight: 600,
            textTransform: 'capitalize'
          }}
        >
          Failed
        </span>
      );
    }
    if (isNeedsReview) {
      return (
        <span
          style={{
            background: 'rgba(245, 158, 11, 0.15)',
            color: '#fbbf24',
            border: '1px solid rgba(245, 158, 11, 0.3)',
            padding: '3px 8px',
            borderRadius: '4px',
            fontSize: '0.72rem',
            fontWeight: 600,
            textTransform: 'capitalize'
          }}
        >
          Needs Review
        </span>
      );
    }
    return (
      <span
        style={{
          background: 'rgba(56, 189, 248, 0.15)',
          color: '#38bdf8',
          border: '1px solid rgba(56, 189, 248, 0.3)',
          padding: '3px 8px',
          borderRadius: '4px',
          fontSize: '0.72rem',
          fontWeight: 600,
          textTransform: 'capitalize'
        }}
      >
        Extracted
      </span>
    );
  };

  // Loading skeleton state
  if (loading) {
    return (
      <div className="page-content" style={{ maxWidth: '1400px' }}>
        {/* Header Skeleton */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px', paddingBottom: '20px', borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
          <div>
            <div className="dashboard-skeleton-shimmer" style={{ width: '180px', height: '32px', marginBottom: '8px' }} />
            <div className="dashboard-skeleton-shimmer" style={{ width: '360px', height: '18px' }} />
          </div>
          <div className="dashboard-skeleton-shimmer" style={{ width: '100px', height: '36px', borderRadius: '8px' }} />
        </div>

        {/* KPI Skeleton Grid */}
        <div className="dashboard-kpi-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="dashboard-kpi-card" style={{ height: '118px' }}>
              <div style={{ flex: 1 }}>
                <div className="dashboard-skeleton-shimmer" style={{ width: '100px', height: '14px', marginBottom: '10px' }} />
                <div className="dashboard-skeleton-shimmer" style={{ width: '60px', height: '34px', marginBottom: '8px' }} />
                <div className="dashboard-skeleton-shimmer" style={{ width: '130px', height: '12px' }} />
              </div>
              <div className="dashboard-skeleton-shimmer" style={{ width: '44px', height: '44px', borderRadius: '10px' }} />
            </div>
          ))}
        </div>

        {/* Quick Actions Skeleton */}
        <div className="dashboard-quick-actions-bar" style={{ height: '76px' }}>
          <div>
            <div className="dashboard-skeleton-shimmer" style={{ width: '120px', height: '14px', marginBottom: '6px' }} />
            <div className="dashboard-skeleton-shimmer" style={{ width: '240px', height: '16px' }} />
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <div className="dashboard-skeleton-shimmer" style={{ width: '140px', height: '36px', borderRadius: '8px' }} />
            <div className="dashboard-skeleton-shimmer" style={{ width: '120px', height: '36px', borderRadius: '8px' }} />
          </div>
        </div>

        {/* Main Content Skeleton */}
        <div className="dashboard-layout-grid">
          <div className="card" style={{ height: '320px' }}>
            <div className="dashboard-skeleton-shimmer" style={{ width: '180px', height: '22px', marginBottom: '8px' }} />
            <div className="dashboard-skeleton-shimmer" style={{ width: '280px', height: '14px', marginBottom: '20px' }} />
            {[1, 2, 3].map((j) => (
              <div key={j} className="dashboard-skeleton-shimmer" style={{ width: '100%', height: '56px', marginBottom: '10px', borderRadius: '8px' }} />
            ))}
          </div>
          <div className="card" style={{ height: '320px' }}>
            <div className="dashboard-skeleton-shimmer" style={{ width: '160px', height: '22px', marginBottom: '8px' }} />
            <div className="dashboard-skeleton-shimmer" style={{ width: '220px', height: '14px', marginBottom: '24px' }} />
            <div className="dashboard-skeleton-shimmer" style={{ width: '100%', height: '10px', marginBottom: '20px', borderRadius: '6px' }} />
            {[1, 2, 3].map((k) => (
              <div key={k} className="dashboard-skeleton-shimmer" style={{ width: '100%', height: '44px', marginBottom: '12px', borderRadius: '8px' }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Error state
  if (error && docs.length === 0 && !analytics) {
    return (
      <div className="page-content" style={{ maxWidth: '1400px' }}>
        <div className="card" style={{ textAlign: 'center', padding: '60px 20px', maxWidth: '520px', margin: '60px auto' }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#f87171' }}>
            <AlertTriangle size={28} />
          </div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: '8px', color: '#f8fafc' }}>Unable to Load Dashboard</h3>
          <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginBottom: '24px', lineHeight: 1.5 }}>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => loadData()}>
            <RefreshCw size={15} />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-content" style={{ maxWidth: '1400px' }}>
      {/* ============================================================ */}
      {/* 1. HEADER                                                    */}
      {/* ============================================================ */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'flex-start', 
          flexWrap: 'wrap', 
          gap: '16px', 
          marginBottom: '28px',
          paddingBottom: '20px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.06)'
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: '#f8fafc', letterSpacing: '-0.02em', margin: 0 }}>
            Dashboard
          </h1>
          <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginTop: '4px', marginBottom: 0 }}>
            Monitor your rate cards, extraction activity, and verification status.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => loadData(true)}
            disabled={refreshing || loading}
            title="Refresh dashboard metrics"
            style={{ padding: '7px 14px' }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin-animation' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 2. KPI CARDS (Real Data, Zero Hardcoded Values)              */}
      {/* ============================================================ */}
      <div className="dashboard-kpi-grid">
        {/* KPI 1: Total Rate Cards */}
        <div 
          className="dashboard-kpi-card is-clickable"
          onClick={() => setActiveTab('history')}
          title="Click to view all rate cards in archive"
        >
          <div className="kpi-accent-bar kpi-accent-cyan" />
          <div className="stat-info">
            <span style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', fontWeight: 600 }}>
              Total Rate Cards
            </span>
            <h3 style={{ fontSize: '2rem', fontWeight: 800, color: '#f8fafc', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              {metrics.total}
            </h3>
            <p style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '4px', marginBottom: 0 }}>
              Ingested carrier agreements
            </p>
          </div>
          <div 
            className="stat-icon-box"
            style={{ background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8', border: '1px solid rgba(56, 189, 248, 0.25)' }}
          >
            <FileText size={20} />
          </div>
        </div>

        {/* KPI 2: Verified */}
        <div 
          className="dashboard-kpi-card is-clickable"
          onClick={() => setActiveTab('history')}
          title="Click to view verified rate cards in archive"
        >
          <div className="kpi-accent-bar kpi-accent-emerald" />
          <div className="stat-info">
            <span style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', fontWeight: 600 }}>
              Verified
            </span>
            <h3 style={{ fontSize: '2rem', fontWeight: 800, color: '#f8fafc', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              {metrics.verified}
            </h3>
            <p style={{ fontSize: '0.76rem', color: '#34d399', marginTop: '4px', marginBottom: 0 }}>
              {metrics.total > 0 ? `${Math.round((metrics.verified / metrics.total) * 100)}% audited & verified` : 'Audited & verified'}
            </p>
          </div>
          <div 
            className="stat-icon-box"
            style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.25)' }}
          >
            <ShieldCheck size={20} />
          </div>
        </div>

        {/* KPI 3: Needs Review */}
        <div 
          className="dashboard-kpi-card is-clickable"
          onClick={() => setActiveTab('history')}
          title="Click to view pending items in archive"
        >
          <div className="kpi-accent-bar kpi-accent-amber" />
          <div className="stat-info">
            <span style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', fontWeight: 600 }}>
              Needs Review
            </span>
            <h3 style={{ fontSize: '2rem', fontWeight: 800, color: metrics.needsReview > 0 ? '#fbbf24' : '#f8fafc', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              {metrics.needsReview}
            </h3>
            <p style={{ fontSize: '0.76rem', color: metrics.needsReview > 0 ? '#fbbf24' : '#64748b', marginTop: '4px', marginBottom: 0 }}>
              {metrics.needsReview > 0 ? 'Requires manual audit' : 'All agreements confirmed'}
            </p>
          </div>
          <div 
            className="stat-icon-box"
            style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.25)' }}
          >
            <AlertTriangle size={20} />
          </div>
        </div>

        {/* KPI 4: Average Extraction Confidence */}
        <div className="dashboard-kpi-card">
          <div className="kpi-accent-bar kpi-accent-indigo" />
          <div className="stat-info">
            <span style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', fontWeight: 600 }}>
              Average Extraction Confidence
            </span>
            <h3 style={{ fontSize: '2rem', fontWeight: 800, color: Number(metrics.avgConfidence) >= 85 ? '#34d399' : '#38bdf8', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              {metrics.avgConfidence !== '—' ? `${metrics.avgConfidence}%` : '—'}
            </h3>
            <p style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '4px', marginBottom: 0 }}>
              Weighted AI & OCR parsing score
            </p>
          </div>
          <div 
            className="stat-icon-box"
            style={{ background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1', border: '1px solid rgba(99, 102, 241, 0.25)' }}
          >
            <CheckCircle2 size={20} />
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. QUICK ACTIONS TOOLBAR                                     */}
      {/* ============================================================ */}
      <div className="dashboard-quick-actions-bar">
        <div>
          <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#64748b', fontWeight: 700 }}>
            Quick Actions
          </div>
          <div style={{ fontSize: '0.88rem', color: '#cbd5e1', marginTop: '2px', fontWeight: 500 }}>
            Frequent rate card workflows & repository management
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setActiveTab('upload')}
            style={{ padding: '8px 16px', fontSize: '0.86rem' }}
          >
            <Upload size={14} />
            <span>Upload Rate Card</span>
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setActiveTab('history')}
            style={{ padding: '8px 16px', fontSize: '0.86rem' }}
          >
            <Archive size={14} />
            <span>View Archive</span>
          </button>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 4 & 5. EMPTY STATE vs MAIN CONTENT GRID                       */}
      {/* ============================================================ */}
      {metrics.total === 0 ? (
        /* Empty State */
        <div 
          className="card" 
          style={{ 
            textAlign: 'center', 
            padding: '64px 24px',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-lg)'
          }}
        >
          <div 
            style={{ 
              width: '64px', 
              height: '64px', 
              borderRadius: '16px', 
              background: 'rgba(56, 189, 248, 0.1)', 
              border: '1px solid rgba(56, 189, 248, 0.25)', 
              display: 'flex', 
              alignItems: 'center', 
              justifyContent: 'center', 
              margin: '0 auto 18px', 
              color: '#38bdf8' 
            }}
          >
            <Inbox size={32} />
          </div>
          <h3 style={{ fontSize: '1.3rem', fontWeight: 700, color: '#f8fafc', marginBottom: '8px' }}>
            No rate cards yet
          </h3>
          <p style={{ fontSize: '0.9rem', color: '#94a3b8', maxWidth: '480px', margin: '0 auto 24px', lineHeight: 1.5 }}>
            Upload your first carrier rate card to start extracting and managing freight rates.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setActiveTab('upload')}
            style={{ padding: '10px 24px', fontSize: '0.92rem' }}
          >
            <Upload size={15} />
            <span>Upload Rate Card</span>
          </button>

          <div style={{ marginTop: '28px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', color: '#64748b', marginRight: '4px' }}>Supported Formats:</span>
            {['PDF', 'Excel', 'CSV', 'JSON', 'Scanned Images'].map((fmt) => (
              <span
                key={fmt}
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  padding: '2px 8px',
                  borderRadius: '4px',
                  background: 'rgba(255, 255, 255, 0.04)',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  color: '#94a3b8'
                }}
              >
                {fmt}
              </span>
            ))}
          </div>
        </div>
      ) : (
        /* Main Two-Column Dashboard Grid */
        <div className="dashboard-layout-grid">
          {/* ========================================================== */}
          {/* RECENT RATE CARDS (Latest ~5 documents)                    */}
          {/* ========================================================== */}
          <div className="card" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f8fafc', margin: 0 }}>
                  Recent Rate Cards
                </h3>
                <p style={{ fontSize: '0.78rem', color: '#94a3b8', margin: '2px 0 0' }}>
                  Recently ingested carrier agreements with extraction status
                </p>
              </div>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setActiveTab('history')}
                style={{ fontSize: '0.8rem', padding: '5px 12px', display: 'flex', alignItems: 'center', gap: '6px' }}
                title="Open Rate Card Archive"
              >
                <span>View All</span>
                <ArrowRight size={13} />
              </button>
            </div>

            {/* List of Recent Cards */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {metrics.recentDocs.map((doc) => {
                const fmt = getFormatBadge(doc.file_type);

                return (
                  <div
                    key={doc.id}
                    className="dashboard-recent-row"
                    onClick={() => {
                      setSelectedDocId(doc.id);
                      setActiveTab('details');
                    }}
                    title={`Click to open ${doc.original_filename} in Review & Details`}
                  >
                    {/* Carrier, Filename & Format Badge */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: '200px', flex: '1 1 240px' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '3px 7px',
                          borderRadius: '4px',
                          background: fmt.bg,
                          color: fmt.color,
                          border: `1px solid ${fmt.border}`,
                          letterSpacing: '0.04em',
                          flexShrink: 0
                        }}
                      >
                        {fmt.label}
                      </span>

                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#f8fafc' }}>
                            {doc.carrier_name || 'Unidentified Carrier'}
                          </span>
                          {doc.service_type && (
                            <span style={{ fontSize: '0.72rem', color: '#94a3b8', background: 'rgba(255,255,255,0.05)', padding: '1px 6px', borderRadius: '4px' }}>
                              {doc.service_type}
                            </span>
                          )}
                        </div>

                        <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={doc.original_filename}>
                          {doc.original_filename}
                        </div>
                      </div>
                    </div>

                    {/* Status, Confidence & Extracted At */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      {/* Status */}
                      <div>{getStatusBadge(doc)}</div>

                      {/* Confidence */}
                      {typeof doc.overall_confidence === 'number' && doc.overall_confidence > 0 && (
                        <ConfidenceBadge score={doc.overall_confidence} />
                      )}

                      {/* Extracted At */}
                      <div style={{ fontSize: '0.74rem', color: '#94a3b8', minWidth: '130px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '4px' }}>
                          <Clock size={11} color="#64748b" />
                          <span>{formatExtractedAt(doc.updated_at || doc.created_at)}</span>
                        </div>
                      </div>

                      <ChevronRight size={14} color="#64748b" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ========================================================== */}
          {/* EXTRACTION ACTIVITY (Real Data Breakdown)                  */}
          {/* ========================================================== */}
          <div className="card" style={{ background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#f8fafc', margin: 0 }}>
                Extraction Activity
              </h3>
              <p style={{ fontSize: '0.78rem', color: '#94a3b8', margin: '2px 0 0' }}>
                Pipeline processing breakdown
              </p>
            </div>

            {/* Segmented Distribution Bar */}
            <div className="dashboard-activity-bar">
              {metrics.total > 0 && (
                <>
                  <div 
                    style={{ 
                      width: `${metrics.successfulPercent}%`, 
                      background: '#10b981',
                      transition: 'width 0.4s ease'
                    }} 
                    title={`Successfully Extracted: ${metrics.successful} (${metrics.successfulPercent}%)`}
                  />
                  <div 
                    style={{ 
                      width: `${metrics.needsReviewPercent}%`, 
                      background: '#f59e0b',
                      transition: 'width 0.4s ease'
                    }} 
                    title={`Needs Review: ${metrics.needsReviewCount} (${metrics.needsReviewPercent}%)`}
                  />
                  <div 
                    style={{ 
                      width: `${metrics.failedPercent}%`, 
                      background: '#ef4444',
                      transition: 'width 0.4s ease'
                    }} 
                    title={`Failed: ${metrics.failed} (${metrics.failedPercent}%)`}
                  />
                </>
              )}
            </div>

            {/* Status Breakdown Rows */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {/* Successfully Extracted */}
              <div className="dashboard-breakdown-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981' }} />
                  <span style={{ fontSize: '0.84rem', color: '#e2e8f0', fontWeight: 500 }}>Successfully extracted</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.94rem', fontWeight: 700, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                    {metrics.successful}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    ({metrics.successfulPercent}%)
                  </span>
                </div>
              </div>

              {/* Needs Review */}
              <div className="dashboard-breakdown-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f59e0b' }} />
                  <span style={{ fontSize: '0.84rem', color: '#e2e8f0', fontWeight: 500 }}>Needs review</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.94rem', fontWeight: 700, color: metrics.needsReviewCount > 0 ? '#fbbf24' : '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                    {metrics.needsReviewCount}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    ({metrics.needsReviewPercent}%)
                  </span>
                </div>
              </div>

              {/* Failed */}
              <div className="dashboard-breakdown-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: metrics.failed > 0 ? '#ef4444' : '#64748b' }} />
                  <span style={{ fontSize: '0.84rem', color: '#e2e8f0', fontWeight: 500 }}>Failed</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '0.94rem', fontWeight: 700, color: metrics.failed > 0 ? '#f87171' : '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                    {metrics.failed}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#64748b' }}>
                    ({metrics.failedPercent}%)
                  </span>
                </div>
              </div>
            </div>

            {/* Total Footer Summary */}
            <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: '#64748b' }}>
              <span>Total processed agreements</span>
              <span style={{ color: '#cbd5e1', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{metrics.total}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
