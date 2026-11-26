import React, { useState, useEffect, useMemo } from 'react';
import { 
  Search, 
  Filter, 
  Trash2, 
  FileSpreadsheet, 
  FileText, 
  Edit3, 
  AlertTriangle, 
  CheckCircle,
  RefreshCw,
  Clock,
  ArrowRight,
  Eye,
  Download,
  X,
  Layers,
  Check,
  ShieldCheck,
  ChevronDown,
  Calendar,
  Tag,
  HardDrive,
  FileDown,
  Sparkles,
  Inbox,
  AlertCircle
} from 'lucide-react';
import ConfidenceBadge from '../components/ConfidenceBadge';
import { api } from '../api/client';
import { formatExtractedAt } from '../utils/formatters';

export default function HistoryPage({ setActiveTab, setSelectedDocId, onNotify, refreshReviewCount }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  // Search, Filter, Sort States
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [carrierFilter, setCarrierFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');

  // Delete Confirmation Modal State
  const [deleteModalDoc, setDeleteModalDoc] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Clear Archive Confirmation Modal State
  const [isClearArchiveModalOpen, setIsClearArchiveModalOpen] = useState(false);
  const [isClearingArchive, setIsClearingArchive] = useState(false);

  // Load documents from backend
  const loadDocuments = async () => {
    try {
      setLoading(true);
      setFetchError(null);
      const data = await api.listDocuments({
        limit: 200,
        sort_by: sortBy,
      });
      setDocs(Array.isArray(data) ? data : []);
    } catch (err) {
      setFetchError(err.message || 'Failed to load rate card archive');
      if (onNotify) {
        onNotify(`Failed to load archive: ${err.message}`, 'error');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  // Compute version numbers and grouping for rate cards by carrier and service
  const docsWithVersions = useMemo(() => {
    const groups = {};
    // Sort oldest to newest to assign chronological version numbers (v1, v2...)
    const sortedChronological = [...docs].sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at)
    );

    sortedChronological.forEach((d) => {
      const carrierKey = (d.carrier_name || 'unidentified').trim().toLowerCase();
      const serviceKey = (d.service_type || 'standard').trim().toLowerCase();
      const groupKey = `${carrierKey}___${serviceKey}`;
      if (!groups[groupKey]) {
        groups[groupKey] = [];
      }
      groups[groupKey].push(d.id);
    });

    const versionLookup = {};
    Object.values(groups).forEach((idList) => {
      const totalCount = idList.length;
      idList.forEach((id, idx) => {
        const vNum = idx + 1;
        const isCurrent = idx === totalCount - 1;
        versionLookup[id] = {
          versionNum: vNum,
          totalCount,
          isCurrent,
          label: totalCount > 1 
            ? (isCurrent ? `Version ${vNum} — Current` : `Version ${vNum} — Previous`)
            : 'v1 — Current'
        };
      });
    });

    return docs.map((d) => ({
      ...d,
      versionInfo: versionLookup[d.id] || { versionNum: 1, totalCount: 1, isCurrent: true, label: 'v1 — Current' }
    }));
  }, [docs]);

  // Distinct Carrier List for filter dropdown
  const carrierOptions = useMemo(() => {
    const set = new Set();
    docs.forEach((d) => {
      if (d.carrier_name && d.carrier_name.trim()) {
        set.add(d.carrier_name.trim());
      }
    });
    return Array.from(set).sort();
  }, [docs]);

  // Summary Statistics
  const stats = useMemo(() => {
    const total = docs.length;
    const extractedCount = docs.filter((d) => d.status === 'extracted' || d.status === 'verified').length;
    const reviewCount = docs.filter((d) => d.low_confidence_items > 0 || d.status === 'uploaded' || d.status === 'processing').length;
    const validConfDocs = docs.filter((d) => typeof d.overall_confidence === 'number' && d.overall_confidence > 0);
    const avgConfidence = validConfDocs.length > 0
      ? Math.round(validConfDocs.reduce((acc, d) => acc + d.overall_confidence, 0) / validConfDocs.length)
      : 0;

    return {
      total,
      extractedCount,
      extractedPercent: total > 0 ? Math.round((extractedCount / total) * 100) : 0,
      reviewCount,
      reviewPercent: total > 0 ? Math.round((reviewCount / total) * 100) : 0,
      avgConfidence,
    };
  }, [docs]);

  // Client-side Instant Filter & Search & Sort
  const filteredAndSortedDocs = useMemo(() => {
    let list = [...docsWithVersions];

    // 1. Text Search across carrier, filename, and service
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((d) => {
        const carrier = (d.carrier_name || '').toLowerCase();
        const service = (d.service_type || '').toLowerCase();
        const filename = (d.original_filename || '').toLowerCase();
        return carrier.includes(q) || service.includes(q) || filename.includes(q);
      });
    }

    // 2. Status Filter
    if (statusFilter) {
      list = list.filter((d) => {
        if (statusFilter === 'needs_review') {
          return d.status === 'uploaded' || d.status === 'processing' || d.low_confidence_items > 0;
        }
        return d.status === statusFilter;
      });
    }

    // 3. Format Filter
    if (formatFilter) {
      list = list.filter((d) => (d.file_type || '').toLowerCase() === formatFilter.toLowerCase());
    }

    // 4. Carrier Filter
    if (carrierFilter) {
      list = list.filter((d) => (d.carrier_name || '').trim().toLowerCase() === carrierFilter.trim().toLowerCase());
    }

    // 5. Date Filter
    if (dateFilter !== 'all') {
      const now = new Date();
      list = list.filter((d) => {
        const created = new Date(d.created_at);
        if (dateFilter === 'today') {
          return created.toDateString() === now.toDateString();
        }
        if (dateFilter === '7days') {
          return (now - created) <= 7 * 24 * 60 * 60 * 1000;
        }
        if (dateFilter === '30days') {
          return (now - created) <= 30 * 24 * 60 * 60 * 1000;
        }
        return true;
      });
    }

    // 6. Sorting
    list.sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.created_at) - new Date(a.created_at);
      }
      if (sortBy === 'oldest') {
        return new Date(a.created_at) - new Date(b.created_at);
      }
      if (sortBy === 'confidence_high') {
        return (b.overall_confidence || 0) - (a.overall_confidence || 0);
      }
      if (sortBy === 'confidence_low') {
        return (a.overall_confidence || 0) - (b.overall_confidence || 0);
      }
      if (sortBy === 'tiers_high') {
        return (b.total_items || 0) - (a.total_items || 0);
      }
      return 0;
    });

    return list;
  }, [docsWithVersions, searchQuery, statusFilter, formatFilter, carrierFilter, dateFilter, sortBy]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || statusFilter || formatFilter || carrierFilter || dateFilter !== 'all' || sortBy !== 'newest'
  );

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('');
    setFormatFilter('');
    setCarrierFilter('');
    setDateFilter('all');
    setSortBy('newest');
  };

  // Perform confirmed deletion
  const handleConfirmDelete = async () => {
    if (!deleteModalDoc) return;
    try {
      setIsDeleting(true);
      await api.deleteDocument(deleteModalDoc.id);
      setDocs((prev) => prev.filter((d) => d.id !== deleteModalDoc.id));
      if (onNotify) {
        onNotify(`Rate card '${deleteModalDoc.original_filename}' deleted`, 'info');
      }
      setDeleteModalDoc(null);
    } catch (err) {
      if (onNotify) {
        onNotify(`Delete failed: ${err.message}`, 'error');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  // Perform confirmed clear archive
  const handleConfirmClearArchive = async () => {
    try {
      setIsClearingArchive(true);
      await api.clearArchive();
      setDocs([]);
      setIsClearArchiveModalOpen(false);
      if (onNotify) {
        onNotify('All archived rate cards have been cleared', 'info');
      }
      if (refreshReviewCount) {
        refreshReviewCount();
      }
    } catch (err) {
      if (onNotify) {
        onNotify(`Failed to clear archive: ${err.message}`, 'error');
      }
    } finally {
      setIsClearingArchive(false);
    }
  };

  const getFormatBadgeStyle = (fileType) => {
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

  const getStatusBadge = (doc) => {
    const isNeedsReview = doc.low_confidence_items > 0 || doc.status === 'uploaded';
    if (doc.status === 'verified') {
      return (
        <span
          style={{
            background: 'rgba(16, 185, 129, 0.15)',
            color: '#34d399',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            padding: '3px 8px',
            borderRadius: '4px',
            fontSize: '0.74rem',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <CheckCircle size={11} /> Verified
        </span>
      );
    }
    if (doc.status === 'failed') {
      return (
        <span
          style={{
            background: 'rgba(239, 68, 68, 0.15)',
            color: '#f87171',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            padding: '3px 8px',
            borderRadius: '4px',
            fontSize: '0.74rem',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <AlertCircle size={11} /> Failed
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
            fontSize: '0.74rem',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <AlertTriangle size={11} /> Needs Review
        </span>
      );
    }
    return (
      <span
        style={{
          background: 'rgba(56, 189, 248, 0.12)',
          color: '#38bdf8',
          border: '1px solid rgba(56, 189, 248, 0.25)',
          padding: '3px 8px',
          borderRadius: '4px',
          fontSize: '0.74rem',
          fontWeight: 600,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
        }}
      >
        <Sparkles size={11} /> Extracted
      </span>
    );
  };

  return (
    <div className="page-content">
      {/* Top Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '16px', marginBottom: '24px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#38bdf8', background: 'rgba(56, 189, 248, 0.1)', padding: '2px 8px', borderRadius: '4px' }}>
              Enterprise Repository
            </span>
          </div>
          <h2 style={{ fontSize: '1.65rem', fontWeight: 800, letterSpacing: '-0.02em', color: '#f8fafc', margin: 0 }}>
            Rate Card Archive
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginTop: '4px', marginBottom: 0 }}>
            Search, filter, inspect, version, and export all ingested carrier rate agreements
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadDocuments}
            disabled={loading}
            title="Refresh repository"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setIsClearArchiveModalOpen(true)}
            disabled={loading || docs.length === 0}
            title="Clear all archived rate cards"
          >
            <Trash2 size={14} />
            <span>Clear Archive</span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setActiveTab('upload')}
          >
            <HardDrive size={14} />
            <span>Upload Rate Card</span>
          </button>
        </div>
      </div>

      {/* Summary Statistics Cards */}
      <div className="stats-grid" style={{ marginBottom: '24px' }}>
        {/* Stat 1: Total Rate Cards */}
        <div className="stat-card">
          <div>
            <div style={{ color: '#94a3b8', fontSize: '0.82rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Total Rate Cards
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#f8fafc', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              {stats.total}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '4px' }}>
              Processed Carrier Agreements
            </div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(56, 189, 248, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8' }}>
            <Layers size={22} />
          </div>
        </div>

        {/* Stat 2: Successfully Extracted */}
        <div className="stat-card">
          <div>
            <div style={{ color: '#94a3b8', fontSize: '0.82rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Extracted & Verified
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#34d399', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              {stats.extractedCount}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#10b981', marginTop: '4px', fontWeight: 500 }}>
              {stats.extractedPercent}% Ready for Rating Engine
            </div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#34d399' }}>
            <CheckCircle size={22} />
          </div>
        </div>

        {/* Stat 3: Needs Review */}
        <div className="stat-card">
          <div>
            <div style={{ color: '#94a3b8', fontSize: '0.82rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Needs Review
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 800, color: stats.reviewCount > 0 ? '#fbbf24' : '#94a3b8', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              {stats.reviewCount}
            </div>
            <div style={{ fontSize: '0.78rem', color: stats.reviewCount > 0 ? '#f59e0b' : '#64748b', marginTop: '4px', fontWeight: 500 }}>
              {stats.reviewPercent}% Flagged Tiers or Surcharges
            </div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(245, 158, 11, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fbbf24' }}>
            <AlertTriangle size={22} />
          </div>
        </div>

        {/* Stat 4: Average AI Confidence */}
        <div className="stat-card">
          <div>
            <div style={{ color: '#94a3b8', fontSize: '0.82rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Avg AI Confidence
            </div>
            <div style={{ fontSize: '1.9rem', fontWeight: 800, color: '#38bdf8', marginTop: '6px', fontFamily: 'var(--font-mono)' }}>
              {stats.avgConfidence}%
            </div>
            <div style={{ fontSize: '0.78rem', color: '#38bdf8', marginTop: '4px', fontWeight: 500 }}>
              Weighted OCR & AI Accuracy
            </div>
          </div>
          <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: 'rgba(56, 189, 248, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8' }}>
            <ShieldCheck size={22} />
          </div>
        </div>
      </div>

      {/* Search, Filter & Sort Controls Card */}
      <div className="card" style={{ marginBottom: '20px', padding: '18px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
          {/* Text Search */}
          <div style={{ position: 'relative', flex: '1 1 260px', minWidth: '220px' }}>
            <Search size={16} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
            <input
              type="text"
              placeholder="Search by carrier, filename, or service..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-control"
              style={{ paddingLeft: '38px' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}
                title="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Status Filter */}
          <div style={{ width: '150px' }}>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="form-control"
              style={{ fontSize: '0.85rem' }}
            >
              <option value="">All Statuses</option>
              <option value="extracted">Extracted</option>
              <option value="verified">Verified</option>
              <option value="needs_review">Needs Review</option>
              <option value="failed">Failed</option>
            </select>
          </div>

          {/* Format Filter */}
          <div style={{ width: '135px' }}>
            <select
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="form-control"
              style={{ fontSize: '0.85rem' }}
            >
              <option value="">All Formats</option>
              <option value="pdf">PDF</option>
              <option value="excel">Excel</option>
              <option value="csv">CSV</option>
              <option value="image">Image OCR</option>
            </select>
          </div>

          {/* Carrier Filter */}
          <div style={{ width: '170px' }}>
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

          {/* Date Filter */}
          <div style={{ width: '140px' }}>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="form-control"
              style={{ fontSize: '0.85rem' }}
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
            </select>
          </div>

          {/* Sort By */}
          <div style={{ width: '180px' }}>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="form-control"
              style={{ fontSize: '0.85rem' }}
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="confidence_high">Highest Confidence</option>
              <option value="confidence_low">Lowest Confidence</option>
              <option value="tiers_high">Most Extracted Tiers</option>
            </select>
          </div>

          {/* Reset Filters CTA */}
          {hasActiveFilters && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={resetFilters}
              style={{ padding: '8px 12px', fontSize: '0.82rem', borderColor: '#38bdf8', color: '#38bdf8' }}
              title="Reset all active search and filter constraints"
            >
              <X size={13} />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Active Filter Badges Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.05)', fontSize: '0.78rem', color: '#64748b' }}>
          <div>
            Showing <strong style={{ color: '#f8fafc' }}>{filteredAndSortedDocs.length}</strong> of {docs.length} rate cards
            {hasActiveFilters && <span style={{ color: '#38bdf8', marginLeft: '6px' }}>(Filtered view)</span>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <span>Version Grouping: <strong style={{ color: '#34d399' }}>Active</strong></span>
            <span>Duplicate Guard: <strong style={{ color: '#34d399' }}>Protected</strong></span>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div style={{ background: 'rgba(239, 68, 68, 0.15)', border: '1px solid rgba(239, 68, 68, 0.3)', padding: '14px 18px', borderRadius: '8px', marginBottom: '20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#fca5a5' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertCircle size={18} color="#ef4444" />
            <span>{fetchError}</span>
          </div>
          <button type="button" className="btn btn-danger btn-sm" onClick={loadDocuments}>
            Retry
          </button>
        </div>
      )}

      {/* Rate Cards Archive Table Container */}
      <div
        className="table-container"
        style={{
          width: '100%',
          maxWidth: '100%',
          overflowX: 'auto',
          overflowY: 'visible',
          WebkitOverflowScrolling: 'touch',
          position: 'relative',
        }}
      >
        <table
          className="data-table"
          style={{
            width: 'max-content',
            minWidth: '100%',
            tableLayout: 'auto',
          }}
        >
          <thead>
            <tr>
              <th style={{ minWidth: '220px', whiteSpace: 'nowrap' }}>Carrier & Service</th>
              <th style={{ minWidth: '210px', whiteSpace: 'nowrap' }}>Source File</th>
              <th style={{ minWidth: '100px', whiteSpace: 'nowrap' }}>Format</th>
              <th style={{ minWidth: '135px', whiteSpace: 'nowrap' }}>Extracted Tiers</th>
              <th style={{ minWidth: '140px', whiteSpace: 'nowrap' }}>AI Confidence</th>
              <th style={{ minWidth: '125px', whiteSpace: 'nowrap' }}>Status</th>
              <th style={{ minWidth: '140px', whiteSpace: 'nowrap' }}>Extracted At</th>
              <th style={{ minWidth: '190px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              // Polished Shimmering Skeleton Loader
              [...Array(5)].map((_, i) => (
                <tr key={`skeleton-${i}`}>
                  <td style={{ padding: '18px 16px' }}>
                    <div style={{ height: '14px', width: '140px', background: '#1e293b', borderRadius: '4px', marginBottom: '6px' }} />
                    <div style={{ height: '10px', width: '90px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px' }} />
                  </td>
                  <td>
                    <div style={{ height: '14px', width: '160px', background: '#1e293b', borderRadius: '4px', marginBottom: '4px' }} />
                    <div style={{ height: '10px', width: '50px', background: 'rgba(255,255,255,0.05)', borderRadius: '4px' }} />
                  </td>
                  <td><div style={{ height: '20px', width: '55px', background: '#1e293b', borderRadius: '4px' }} /></td>
                  <td><div style={{ height: '16px', width: '70px', background: '#1e293b', borderRadius: '4px' }} /></td>
                  <td><div style={{ height: '22px', width: '80px', background: '#1e293b', borderRadius: '4px' }} /></td>
                  <td><div style={{ height: '20px', width: '85px', background: '#1e293b', borderRadius: '4px' }} /></td>
                  <td><div style={{ height: '14px', width: '75px', background: '#1e293b', borderRadius: '4px' }} /></td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ height: '28px', width: '130px', background: '#1e293b', borderRadius: '4px', marginLeft: 'auto' }} />
                  </td>
                </tr>
              ))
            ) : docs.length === 0 ? (
              // Empty State (Zero Rate Cards in Database)
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '70px 20px', color: '#94a3b8' }}>
                  <div style={{ width: '64px', height: '64px', borderRadius: '16px', background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px', color: '#38bdf8' }}>
                    <Inbox size={32} />
                  </div>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#f8fafc', marginBottom: '6px' }}>
                    No rate cards found in archive
                  </h3>
                  <p style={{ maxWidth: '420px', margin: '0 auto 20px', fontSize: '0.88rem', color: '#64748b' }}>
                    Upload carrier agreements in PDF, Excel, CSV, or Image format to automatically extract rate slabs, surcharges, and lanes.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setActiveTab('upload')}
                  >
                    <HardDrive size={15} />
                    <span>Upload First Rate Card</span>
                  </button>
                </td>
              </tr>
            ) : filteredAndSortedDocs.length === 0 ? (
              // Filter Empty State (Search/Filter returned 0 results)
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '60px 20px', color: '#94a3b8' }}>
                  <div style={{ width: '56px', height: '56px', borderRadius: '14px', background: 'rgba(245, 158, 11, 0.08)', border: '1px solid rgba(245, 158, 11, 0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', color: '#fbbf24' }}>
                    <Search size={28} />
                  </div>
                  <h4 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#f8fafc', marginBottom: '6px' }}>
                    No matching rate cards found
                  </h4>
                  <p style={{ fontSize: '0.86rem', color: '#64748b', marginBottom: '18px' }}>
                    No archived agreements match your active search keyword or filter combination.
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={resetFilters}
                  >
                    Reset All Filters
                  </button>
                </td>
              </tr>
            ) : (
              filteredAndSortedDocs.map((d) => {
                const fmt = getFormatBadgeStyle(d.file_type);
                const isCurrentVersion = d.versionInfo?.isCurrent;
                const vLabel = d.versionInfo?.label || 'v1 — Current';

                return (
                  <tr
                    key={d.id}
                    onClick={() => {
                      setSelectedDocId(d.id);
                      setActiveTab('details');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedDocId(d.id);
                        setActiveTab('details');
                      }
                    }}
                    tabIndex={0}
                    style={{ cursor: 'pointer' }}
                    title={`Click to open ${d.original_filename} in Review & Editor`}
                  >
                    {/* Carrier & Service */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.94rem', color: '#f8fafc' }}>
                          {d.carrier_name || 'Unidentified Carrier'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                        <span style={{ fontSize: '0.78rem', color: '#cbd5e1', fontWeight: 500 }}>
                          {d.service_type || 'General Freight'}
                        </span>
                        <span style={{ color: '#475569', fontSize: '0.7rem' }}>•</span>
                        <span
                          style={{
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            padding: '1px 6px',
                            borderRadius: '3px',
                            background: isCurrentVersion ? 'rgba(16, 185, 129, 0.12)' : 'rgba(148, 163, 184, 0.1)',
                            color: isCurrentVersion ? '#34d399' : '#94a3b8',
                            border: isCurrentVersion ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(148, 163, 184, 0.2)'
                          }}
                          title={`Version status: ${vLabel}`}
                        >
                          {vLabel}
                        </span>
                      </div>
                    </td>

                    {/* Source File */}
                    <td>
                      <div
                        style={{
                          fontSize: '0.84rem',
                          color: '#e2e8f0',
                          cursor: 'pointer',
                          maxWidth: '240px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                          fontWeight: 500,
                        }}
                        title={`Open rate card: ${d.original_filename}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedDocId(d.id);
                          setActiveTab('details');
                        }}
                      >
                        {d.original_filename}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span>{(d.file_size_bytes / 1024).toFixed(1)} KB</span>
                        {d.extractor_used && (
                          <>
                            <span>•</span>
                            <span style={{ textTransform: 'capitalize' }}>{d.extractor_used} Engine</span>
                          </>
                        )}
                      </div>
                    </td>

                    {/* Format */}
                    <td>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '4px',
                          background: fmt.bg,
                          color: fmt.color,
                          border: `1px solid ${fmt.border}`,
                          letterSpacing: '0.04em',
                        }}
                      >
                        {fmt.label}
                      </span>
                    </td>

                    {/* Extracted Tiers */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', fontSize: '0.92rem', color: '#f8fafc' }}>
                          {d.total_items}
                        </span>
                        <span style={{ fontSize: '0.76rem', color: '#64748b' }}>Tiers</span>
                      </div>
                      {d.low_confidence_items > 0 ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            marginTop: '2px',
                            background: 'rgba(245, 158, 11, 0.15)',
                            color: '#fbbf24',
                            padding: '1px 5px',
                            borderRadius: '3px',
                            fontSize: '0.68rem',
                            fontWeight: 600
                          }}
                          title={`${d.low_confidence_items} rate tiers need manual verification`}
                        >
                          <AlertTriangle size={10} /> {d.low_confidence_items} review
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.7rem', color: '#10b981', display: 'block', marginTop: '2px' }}>
                          All validated
                        </span>
                      )}
                    </td>

                    {/* Overall Confidence */}
                    <td>
                      <ConfidenceBadge score={d.overall_confidence} />
                    </td>

                    {/* Status */}
                    <td>
                      {getStatusBadge(d)}
                    </td>

                    {/* Extracted At */}
                    <td>
                      <div style={{ fontSize: '0.82rem', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                        {formatExtractedAt(d.updated_at || d.created_at)}
                      </div>
                    </td>

                    {/* Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div
                        style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {/* View Action */}
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ padding: '5px 8px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDocId(d.id);
                            setActiveTab('details');
                          }}
                          title="View rate card agreement details"
                          aria-label={`Open rate card ${d.original_filename}`}
                        >
                          <Eye size={13} color="#38bdf8" />
                        </button>

                        {/* Review / Edit Action */}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '5px 10px', fontSize: '0.8rem' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDocId(d.id);
                            setActiveTab('details');
                          }}
                          title="Review & edit extracted rate matrix"
                        >
                          <Edit3 size={13} />
                          <span>Review</span>
                        </button>

                        {/* Export Excel Action */}
                        <a
                          href={api.getExportExcelUrl(d.id)}
                          className="btn btn-outline btn-sm"
                          style={{ padding: '5px 8px' }}
                          title="Export to Excel (.xlsx)"
                          download
                          onClick={(e) => e.stopPropagation()}
                        >
                          <FileSpreadsheet size={13} color="#10b981" />
                        </a>

                        {/* Export CSV Action */}
                        <a
                          href={api.getExportCsvUrl(d.id)}
                          className="btn btn-outline btn-sm"
                          style={{ padding: '5px 8px' }}
                          title="Export to CSV (.csv)"
                          download
                          onClick={(e) => e.stopPropagation()}
                        >
                          <FileDown size={13} color="#fbbf24" />
                        </a>

                        {/* Export JSON Action */}
                        <a
                          href={api.getExportJsonUrl(d.id)}
                          className="btn btn-outline btn-sm"
                          style={{ padding: '5px 8px' }}
                          title="Export to JSON (.json)"
                          download
                          onClick={(e) => e.stopPropagation()}
                        >
                          <FileDown size={13} color="#38bdf8" />
                        </a>

                        {/* Delete Action (Opens Confirmation Modal) */}
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          style={{ padding: '5px 8px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteModalDoc(d);
                          }}
                          title="Delete agreement from archive"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Delete Confirmation Modal Dialog */}
      {deleteModalDoc && (
        <div className="modal-backdrop" onClick={() => !isDeleting && setDeleteModalDoc(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="modal-header" style={{ borderColor: 'rgba(239, 68, 68, 0.2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f87171' }}>
                  <AlertTriangle size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#f8fafc' }}>
                    Delete Rate Card Agreement
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                    Permanent repository action
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ border: 'none', padding: '4px' }}
                onClick={() => !isDeleting && setDeleteModalDoc(null)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '22px 24px' }}>
              <p style={{ color: '#e2e8f0', fontSize: '0.92rem', lineHeight: '1.5', marginTop: 0 }}>
                Are you sure you want to delete this rate card? All associated rate tiers, accessorial rules, and agreement history will be permanently erased.
              </p>

              {/* Target Document Details Card */}
              <div style={{ background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '8px', padding: '14px 16px', margin: '16px 0' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Carrier & Service</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#f8fafc' }}>
                    {deleteModalDoc.carrier_name || 'Unidentified Carrier'} ({deleteModalDoc.service_type || 'Standard'})
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Source File</span>
                  <span style={{ fontSize: '0.82rem', color: '#cbd5e1', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={deleteModalDoc.original_filename}>
                    {deleteModalDoc.original_filename}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Extracted Tiers</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#38bdf8', fontFamily: 'var(--font-mono)' }}>
                    {deleteModalDoc.total_items} Tiers
                  </span>
                </div>
              </div>

              <p style={{ fontSize: '0.78rem', color: '#f87171', margin: 0, fontWeight: 500 }}>
                ⚠️ Warning: This action cannot be undone.
              </p>
            </div>

            <div className="modal-footer" style={{ background: '#0b1120', borderTop: '1px solid rgba(255, 255, 255, 0.08)', padding: '16px 24px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setDeleteModalDoc(null)}
                disabled={isDeleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Trash2 size={13} />
                <span>{isDeleting ? 'Deleting Agreement...' : 'Delete Rate Card'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Archive Confirmation Modal */}
      {isClearArchiveModalOpen && (
        <div className="modal-backdrop" onClick={() => !isClearingArchive && setIsClearArchiveModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f87171' }}>
                  <AlertTriangle size={20} />
                </div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#f8fafc' }}>
                  Clear Archive?
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ border: 'none', padding: '4px' }}
                onClick={() => setIsClearArchiveModalOpen(false)}
                disabled={isClearingArchive}
              >
                <X size={16} />
              </button>
            </div>

            <div className="modal-body" style={{ padding: '22px 24px' }}>
              <p style={{ color: '#e2e8f0', fontSize: '0.92rem', lineHeight: '1.5', marginTop: 0, marginBottom: '16px' }}>
                This will permanently remove all archived rate cards and their extracted records. This action cannot be undone.
              </p>

              <div style={{ background: 'rgba(15, 23, 42, 0.8)', border: '1px solid rgba(255, 255, 255, 0.08)', borderRadius: '8px', padding: '14px 16px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Current Archived Documents</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                    {docs.length}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Total Extracted Tiers</span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#38bdf8', fontFamily: 'var(--font-mono)' }}>
                    {docs.reduce((acc, d) => acc + (d.total_items || 0), 0)}
                  </span>
                </div>
              </div>

              <p style={{ fontSize: '0.78rem', color: '#f87171', margin: 0, fontWeight: 500 }}>
                ⚠️ Demo sample files, application settings, and core system code will remain safe and unaffected.
              </p>
            </div>

            <div className="modal-footer" style={{ background: '#0b1120', borderTop: '1px solid rgba(255, 255, 255, 0.08)', padding: '16px 24px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIsClearArchiveModalOpen(false)}
                disabled={isClearingArchive}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleConfirmClearArchive}
                disabled={isClearingArchive}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <Trash2 size={13} />
                <span>{isClearingArchive ? 'Clearing Archive...' : 'Clear Archive'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
