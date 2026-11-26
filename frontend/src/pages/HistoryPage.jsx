import React, { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Trash2,
  FileSpreadsheet,
  RefreshCw,
  Eye,
  X,
  AlertTriangle,
  FileDown,
  AlertCircle,
  Upload,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import ConfidenceBadge from '../components/ConfidenceBadge';
import { api } from '../api/client';
import { formatExtractedAt } from '../utils/formatters';

export default function HistoryPage({
  setActiveTab,
  setSelectedDocId,
  onNotify,
  refreshReviewCount,
}) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);

  // Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [formatFilter, setFormatFilter] = useState('');
  const [carrierFilter, setCarrierFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [columnSort, setColumnSort] = useState(null); // { key, direction }

  // Delete Modals
  const [deleteModalDoc, setDeleteModalDoc] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isClearArchiveModalOpen, setIsClearArchiveModalOpen] = useState(false);
  const [isClearingArchive, setIsClearingArchive] = useState(false);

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
      setFetchError(err.message || 'Failed to load carrier schedules');
      onNotify?.(`Failed to load schedules: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api
      .listDocuments({ limit: 200, sort_by: 'newest' })
      .then((data) => {
        if (!active) return;
        setFetchError(null);
        setDocs(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (!active) return;
        setFetchError(err.message || 'Failed to load carrier schedules');
        onNotify?.(`Failed to load schedules: ${err.message}`, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  const docsWithVersions = useMemo(() => {
    const groups = {};
    const sortedChronological = [...docs].sort(
      (a, b) => new Date(a.created_at) - new Date(b.created_at)
    );

    sortedChronological.forEach((d) => {
      const carrierKey = (d.carrier_name || 'unidentified').trim().toLowerCase();
      const serviceKey = (d.service_type || 'standard').trim().toLowerCase();
      const groupKey = `${carrierKey}___${serviceKey}`;
      if (!groups[groupKey]) groups[groupKey] = [];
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
          label: `v${vNum}${isCurrent ? ' · Active' : ''}`,
        };
      });
    });

    return docs.map((d) => ({
      ...d,
      versionInfo: versionLookup[d.id] || { versionNum: 1, totalCount: 1, isCurrent: true, label: 'v1 · Active' },
    }));
  }, [docs]);

  const carrierOptions = useMemo(() => {
    const set = new Set();
    docs.forEach((d) => {
      if (d.carrier_name && d.carrier_name.trim()) set.add(d.carrier_name.trim());
    });
    return Array.from(set).sort();
  }, [docs]);

  const stats = useMemo(() => {
    const total = docs.length;
    const extractedCount = docs.filter((d) => d.status === 'extracted' || d.status === 'verified').length;
    const reviewCount = docs.filter(
      (d) => d.low_confidence_items > 0 || d.status === 'uploaded' || d.status === 'processing'
    ).length;
    const validConfDocs = docs.filter((d) => typeof d.overall_confidence === 'number' && d.overall_confidence > 0);
    const avgConfidence =
      validConfDocs.length > 0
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

  const filteredAndSortedDocs = useMemo(() => {
    let list = [...docsWithVersions];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((d) => {
        const carrier = (d.carrier_name || '').toLowerCase();
        const service = (d.service_type || '').toLowerCase();
        const filename = (d.original_filename || '').toLowerCase();
        return carrier.includes(q) || service.includes(q) || filename.includes(q);
      });
    }

    if (statusFilter) {
      list = list.filter((d) => {
        if (statusFilter === 'needs_review') {
          return d.status === 'uploaded' || d.status === 'processing' || d.low_confidence_items > 0;
        }
        return d.status === statusFilter;
      });
    }

    if (formatFilter) {
      list = list.filter((d) => (d.file_type || '').toLowerCase() === formatFilter.toLowerCase());
    }

    if (carrierFilter) {
      list = list.filter(
        (d) => (d.carrier_name || '').trim().toLowerCase() === carrierFilter.trim().toLowerCase()
      );
    }

    if (dateFilter !== 'all') {
      const now = new Date();
      list = list.filter((d) => {
        const created = new Date(d.created_at);
        if (dateFilter === 'today') return created.toDateString() === now.toDateString();
        if (dateFilter === '7days') return now - created <= 7 * 24 * 60 * 60 * 1000;
        if (dateFilter === '30days') return now - created <= 30 * 24 * 60 * 60 * 1000;
        return true;
      });
    }

    if (columnSort) {
      const dir = columnSort.direction === 'asc' ? 1 : -1;
      list.sort((a, b) => {
        switch (columnSort.key) {
          case 'carrier':
            return (a.carrier_name || '').localeCompare(b.carrier_name || '') * dir;
          case 'filename':
            return (a.original_filename || '').localeCompare(b.original_filename || '') * dir;
          case 'file_type':
            return (a.file_type || '').localeCompare(b.file_type || '') * dir;
          case 'total_items':
            return ((a.total_items || 0) - (b.total_items || 0)) * dir;
          case 'overall_confidence':
            return ((a.overall_confidence || 0) - (b.overall_confidence || 0)) * dir;
          case 'status':
            return (a.status || '').localeCompare(b.status || '') * dir;
          case 'created_at':
            return (new Date(a.updated_at || a.created_at) - new Date(b.updated_at || b.created_at)) * dir;
          default:
            return 0;
        }
      });
    } else {
      list.sort((a, b) => {
        if (sortBy === 'newest') return new Date(b.created_at) - new Date(a.created_at);
        if (sortBy === 'oldest') return new Date(a.created_at) - new Date(b.created_at);
        if (sortBy === 'confidence_high') return (b.overall_confidence || 0) - (a.overall_confidence || 0);
        if (sortBy === 'confidence_low') return (a.overall_confidence || 0) - (b.overall_confidence || 0);
        if (sortBy === 'tiers_high') return (b.total_items || 0) - (a.total_items || 0);
        return 0;
      });
    }

    return list;
  }, [docsWithVersions, searchQuery, statusFilter, formatFilter, carrierFilter, dateFilter, sortBy, columnSort]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      statusFilter ||
      formatFilter ||
      carrierFilter ||
      dateFilter !== 'all' ||
      sortBy !== 'newest' ||
      columnSort
  );

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('');
    setFormatFilter('');
    setCarrierFilter('');
    setDateFilter('all');
    setSortBy('newest');
    setColumnSort(null);
  };

  const toggleColumnSort = (key) => {
    setColumnSort((prev) =>
      prev?.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'desc' }
    );
  };

  const renderSortIcon = (key) => {
    if (columnSort?.key !== key) return <ArrowUpDown size={11} style={{ opacity: 0.45 }} />;
    return columnSort.direction === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />;
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalDoc) return;
    try {
      setIsDeleting(true);
      await api.deleteDocument(deleteModalDoc.id);
      setDocs((prev) => prev.filter((d) => d.id !== deleteModalDoc.id));
      onNotify?.(`Deleted '${deleteModalDoc.original_filename}'`, 'info');
      setDeleteModalDoc(null);
      refreshReviewCount?.();
    } catch (err) {
      onNotify?.(`Delete failed: ${err.message}`, 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleConfirmClearArchive = async () => {
    try {
      setIsClearingArchive(true);
      await api.clearArchive();
      setDocs([]);
      setIsClearArchiveModalOpen(false);
      onNotify?.('Carrier schedule archive cleared', 'info');
      refreshReviewCount?.();
    } catch (err) {
      onNotify?.(`Failed to clear archive: ${err.message}`, 'error');
    } finally {
      setIsClearingArchive(false);
    }
  };

  const getFormatLabel = (fileType) => {
    const ft = (fileType || '').toLowerCase();
    if (ft === 'excel' || ft === 'xlsx' || ft === 'xls') return 'XLSX';
    if (ft === 'pdf') return 'PDF';
    if (ft === 'csv') return 'CSV';
    if (ft === 'json') return 'JSON';
    return 'OCR';
  };

  const getStatusPill = (doc) => {
    const isNeedsReview = doc.low_confidence_items > 0 || doc.status === 'uploaded';
    if (doc.status === 'verified') return <span className="pill pill-verified">Verified</span>;
    if (doc.status === 'failed') return <span className="pill pill-failed">Failed</span>;
    if (isNeedsReview) return <span className="pill pill-review">Needs Review</span>;
    return <span className="pill pill-extracted">Parsed</span>;
  };

  return (
    <div className="page-content">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Carrier Schedules</h1>
          <p className="page-subtitle">
            Search, filter, audit, and export ingested carrier tariff agreements.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={loadDocuments}
            disabled={loading}
          >
            <RefreshCw size={13} className={loading ? 'spin-animation' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setIsClearArchiveModalOpen(true)}
            disabled={loading || docs.length === 0}
          >
            <Trash2 size={13} />
            <span>Clear Archive</span>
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
          <div className="kpi-label">Total Schedules</div>
          <div className="kpi-value">{stats.total}</div>
          <div className="kpi-meta">Stored carrier agreements</div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Parsed & Verified</div>
          <div className="kpi-value">{stats.extractedCount}</div>
          <div className="kpi-meta">{stats.extractedPercent}% ready for quoting</div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Needs Review</div>
          <div
            className="kpi-value"
            style={{ color: stats.reviewCount > 0 ? 'var(--warning-text)' : 'var(--text-primary)' }}
          >
            {stats.reviewCount}
          </div>
          <div className="kpi-meta">{stats.reviewPercent}% flagged for audit</div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Mean Confidence</div>
          <div className="kpi-value">{stats.avgConfidence}%</div>
          <div className="kpi-meta">Weighted extraction score</div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="card-compact" style={{ marginBottom: '16px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '180px' }}>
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
              placeholder="Search carrier, service, or filename..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-control"
              style={{ paddingLeft: '32px', paddingRight: searchQuery ? '28px' : '10px', fontSize: '12.5px' }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                style={{
                  position: 'absolute',
                  right: '8px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="form-control"
            style={{ width: '140px', fontSize: '12.5px' }}
          >
            <option value="">All Statuses</option>
            <option value="extracted">Parsed</option>
            <option value="verified">Verified</option>
            <option value="needs_review">Needs Review</option>
            <option value="failed">Failed</option>
          </select>

          <select
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
            className="form-control"
            style={{ width: '125px', fontSize: '12.5px' }}
          >
            <option value="">All Formats</option>
            <option value="pdf">PDF</option>
            <option value="excel">Excel</option>
            <option value="csv">CSV</option>
            <option value="json">JSON</option>
            <option value="image">Image OCR</option>
          </select>

          <select
            value={carrierFilter}
            onChange={(e) => setCarrierFilter(e.target.value)}
            className="form-control"
            style={{ width: '155px', fontSize: '12.5px' }}
          >
            <option value="">All Carriers</option>
            {carrierOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="form-control"
            style={{ width: '130px', fontSize: '12.5px' }}
          >
            <option value="all">All Time</option>
            <option value="today">Today</option>
            <option value="7days">Last 7 Days</option>
            <option value="30days">Last 30 Days</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value);
              setColumnSort(null);
            }}
            className="form-control"
            style={{ width: '160px', fontSize: '12.5px' }}
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="confidence_high">Highest Confidence</option>
            <option value="confidence_low">Lowest Confidence</option>
            <option value="tiers_high">Most Rate Tiers</option>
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
            Showing <strong className="mono tabular-nums" style={{ color: 'var(--text-primary)' }}>{filteredAndSortedDocs.length}</strong> of{' '}
            <span className="mono tabular-nums">{docs.length}</span> schedules
          </span>
          <span>Click any column header to sort · Click a row to audit</span>
        </div>
      </div>

      {/* Error Banner */}
      {fetchError && (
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
            <span>{fetchError}</span>
          </div>
          <button type="button" className="btn btn-danger btn-xs" onClick={loadDocuments}>
            Retry
          </button>
        </div>
      )}

      {/* High-Density Sortable Schedule Table */}
      <div className="table-container">
        <table className="data-table" style={{ width: 'max-content', minWidth: '100%' }}>
          <thead>
            <tr>
              <th className="sortable" style={{ minWidth: '210px' }} onClick={() => toggleColumnSort('carrier')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  Carrier & Service {renderSortIcon('carrier')}
                </span>
              </th>
              <th className="sortable" style={{ minWidth: '200px' }} onClick={() => toggleColumnSort('filename')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  Source File {renderSortIcon('filename')}
                </span>
              </th>
              <th className="sortable" onClick={() => toggleColumnSort('file_type')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  Format {renderSortIcon('file_type')}
                </span>
              </th>
              <th className="sortable" style={{ textAlign: 'right' }} onClick={() => toggleColumnSort('total_items')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  Tiers {renderSortIcon('total_items')}
                </span>
              </th>
              <th className="sortable" onClick={() => toggleColumnSort('overall_confidence')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  Confidence {renderSortIcon('overall_confidence')}
                </span>
              </th>
              <th className="sortable" onClick={() => toggleColumnSort('status')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  Status {renderSortIcon('status')}
                </span>
              </th>
              <th className="sortable" onClick={() => toggleColumnSort('created_at')}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  Extracted At {renderSortIcon('created_at')}
                </span>
              </th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              [...Array(5)].map((_, i) => (
                <tr key={`skel-${i}`}>
                  <td>
                    <div className="skeleton-line" style={{ height: '14px', width: '130px', marginBottom: '4px' }} />
                    <div className="skeleton-line" style={{ height: '10px', width: '90px' }} />
                  </td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '150px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '18px', width: '44px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '40px', marginLeft: 'auto' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '18px', width: '54px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '18px', width: '76px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '14px', width: '115px' }} /></td>
                  <td><div className="skeleton-line" style={{ height: '24px', width: '130px', marginLeft: 'auto' }} /></td>
                </tr>
              ))
            ) : docs.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '48px 16px' }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>
                    No carrier schedules in repository
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '14px' }}>
                    Ingest a carrier rate card to extract lanes, weight slabs, and surcharges.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setActiveTab('upload')}
                  >
                    <Upload size={13} />
                    <span>Ingest Rate Card</span>
                  </button>
                </td>
              </tr>
            ) : filteredAndSortedDocs.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: 'center', padding: '40px 16px' }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 600, marginBottom: '6px' }}>
                    No matching schedules
                  </div>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', marginBottom: '12px' }}>
                    Adjust or clear your active search filters.
                  </p>
                  <button type="button" className="btn btn-outline btn-xs" onClick={resetFilters}>
                    Reset Filters
                  </button>
                </td>
              </tr>
            ) : (
              filteredAndSortedDocs.map((d) => {
                const isCurrentVersion = d.versionInfo?.isCurrent;
                const vLabel = d.versionInfo?.label || 'v1 · Active';

                return (
                  <tr
                    key={d.id}
                    onClick={() => {
                      setSelectedDocId(d.id);
                      setActiveTab('details');
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {d.carrier_name || 'Unidentified Carrier'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                        <span>{d.service_type || 'General Freight'}</span>
                        <span>·</span>
                        <span
                          className="mono"
                          style={{
                            fontSize: '10.5px',
                            color: isCurrentVersion ? 'var(--success-text)' : 'var(--text-muted)',
                          }}
                        >
                          {vLabel}
                        </span>
                      </div>
                    </td>

                    <td>
                      <div
                        style={{
                          fontWeight: 500,
                          maxWidth: '210px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={d.original_filename}
                      >
                        {d.original_filename}
                      </div>
                      <div className="mono tabular-nums" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        {(d.file_size_bytes / 1024).toFixed(1)} KB
                        {d.extractor_used ? ` · ${d.extractor_used}` : ''}
                      </div>
                    </td>

                    <td>
                      <span className="format-tag">{getFormatLabel(d.file_type)}</span>
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div className="mono tabular-nums" style={{ fontWeight: 600 }}>
                        {d.total_items}
                      </div>
                      {d.low_confidence_items > 0 && (
                        <div className="mono tabular-nums" style={{ fontSize: '10.5px', color: 'var(--warning-text)' }}>
                          {d.low_confidence_items} review
                        </div>
                      )}
                    </td>

                    <td>
                      <ConfidenceBadge score={d.overall_confidence} />
                    </td>

                    <td>{getStatusPill(d)}</td>

                    <td className="mono tabular-nums" style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                      {formatExtractedAt(d.updated_at || d.created_at)}
                    </td>

                    <td style={{ textAlign: 'right' }}>
                      <div
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => {
                            setSelectedDocId(d.id);
                            setActiveTab('details');
                          }}
                          title="Open in Extraction Audit"
                        >
                          <Eye size={12} />
                          <span>Audit</span>
                        </button>

                        <a
                          href={api.getExportExcelUrl(d.id)}
                          className="btn btn-outline btn-xs"
                          title="Export Excel (.xlsx)"
                          download
                        >
                          <FileSpreadsheet size={12} />
                        </a>
                        <a
                          href={api.getExportCsvUrl(d.id)}
                          className="btn btn-outline btn-xs"
                          title="Export CSV"
                          download
                        >
                          <FileDown size={12} />
                        </a>
                        <a
                          href={api.getExportJsonUrl(d.id)}
                          className="btn btn-outline btn-xs"
                          title="Export JSON"
                          download
                        >
                          <span className="mono" style={{ fontSize: '10px' }}>JSON</span>
                        </a>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          style={{ color: '#dc2626', padding: '3px 6px' }}
                          onClick={() => setDeleteModalDoc(d)}
                          title="Delete schedule"
                        >
                          <Trash2 size={12} />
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

      {/* Delete Confirmation Modal */}
      {deleteModalDoc && (
        <div className="modal-backdrop" onClick={() => !isDeleting && setDeleteModalDoc(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={16} color="#dc2626" />
                <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>
                  Delete Carrier Schedule
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => !isDeleting && setDeleteModalDoc(null)}
              >
                <X size={15} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                Permanently remove this schedule and all extracted rate tiers and surcharges? This action cannot be undone.
              </p>
              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 12px',
                  backgroundColor: 'var(--bg-canvas)',
                  fontSize: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Carrier</span>
                  <span style={{ fontWeight: 600 }}>
                    {deleteModalDoc.carrier_name || 'Unidentified Carrier'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>File</span>
                  <span className="mono" style={{ maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {deleteModalDoc.original_filename}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Rate Tiers</span>
                  <span className="mono tabular-nums" style={{ fontWeight: 600 }}>
                    {deleteModalDoc.total_items}
                  </span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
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
                className="btn btn-danger-solid btn-sm"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
              >
                <Trash2 size={13} />
                <span>{isDeleting ? 'Deleting...' : 'Delete Schedule'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Archive Modal */}
      {isClearArchiveModalOpen && (
        <div className="modal-backdrop" onClick={() => !isClearingArchive && setIsClearArchiveModalOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={16} color="#dc2626" />
                <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>
                  Clear Schedule Archive
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => setIsClearArchiveModalOpen(false)}
                disabled={isClearingArchive}
              >
                <X size={15} />
              </button>
            </div>

            <div className="modal-body">
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '14px' }}>
                All archived rate cards and extracted rate tiers will be permanently deleted. System settings and reference samples remain intact.
              </p>
              <div
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '10px 12px',
                  backgroundColor: 'var(--bg-canvas)',
                  fontSize: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Schedules to Remove</span>
                  <span className="mono tabular-nums" style={{ fontWeight: 600 }}>{docs.length}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Total Rate Tiers</span>
                  <span className="mono tabular-nums" style={{ fontWeight: 600 }}>
                    {docs.reduce((acc, d) => acc + (d.total_items || 0), 0)}
                  </span>
                </div>
              </div>
            </div>

            <div className="modal-footer">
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
                className="btn btn-danger-solid btn-sm"
                onClick={handleConfirmClearArchive}
                disabled={isClearingArchive}
              >
                <Trash2 size={13} />
                <span>{isClearingArchive ? 'Clearing...' : 'Clear Archive'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
