import React, { useState } from 'react';
import { 
  Search, 
  Plus, 
  Trash2, 
  AlertTriangle, 
  FileSpreadsheet, 
  FileText, 
  Download,
  CheckCircle,
  HelpCircle,
  Edit2,
  Check
} from 'lucide-react';
import ConfidenceBadge from './ConfidenceBadge';
import { getCurrencySymbol } from '../utils/formatters';

export default function EditableTable({
  documentId,
  currency = 'USD',
  isDocumentVerified = false,
  items = [],
  onUpdateItem,
  onAddItem,
  onDeleteItem,
  onExportExcel,
  onExportCsv,
  onExportJson,
  confidenceThreshold = 80.0
}) {
  const [filterMode, setFilterMode] = useState('all'); // 'all', 'review', 'high'
  const [searchQuery, setSearchQuery] = useState('');
  const [editingCell, setEditingCell] = useState(null); // { itemId, field }
  const [editValue, setEditValue] = useState('');
  const [editMinWeight, setEditMinWeight] = useState('');
  const [editMaxWeight, setEditMaxWeight] = useState('');
  const [isAddingRow, setIsAddingRow] = useState(false);

  const currencySymbol = getCurrencySymbol(currency);

  const [newRow, setNewRow] = useState({
    origin: '',
    destination: '',
    rate_type: 'Air Express',
    weight_min: 0,
    weight_max: 5,
    weight_unit: 'kg',
    base_rate: 0,
    fuel_surcharge: 18,
    gst_percent: 18,
    currency: currency,
    transit_time: '',
  });

  // Filter items
  const filteredItems = items.filter((item) => {
    const isNeedsReview = item.needs_review || item.confidence_score < confidenceThreshold;
    if (filterMode === 'review' && !isNeedsReview) {
      return false;
    }
    if (filterMode === 'high' && isNeedsReview) {
      return false;
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const lane = `${item.origin} ${item.destination} ${item.rate_type} ${item.base_rate}`.toLowerCase();
      return lane.includes(q);
    }
    return true;
  });

  const lowConfidenceCount = items.filter(
    (it) => it.needs_review || it.confidence_score < confidenceThreshold
  ).length;

  const startEdit = (itemId, field, currentValue) => {
    setEditingCell({ itemId, field });
    setEditValue(currentValue !== null && currentValue !== undefined ? String(currentValue) : '');
  };

  const startEditWeightSlab = (itemId, minVal, maxVal) => {
    setEditingCell({ itemId, field: 'weight_slab' });
    setEditMinWeight(minVal !== null && minVal !== undefined ? String(minVal) : '0');
    setEditMaxWeight(maxVal !== null && maxVal !== undefined && maxVal !== 'Above' ? String(maxVal) : '');
  };

  const cancelEdit = () => {
    setEditingCell(null);
    setEditValue('');
    setEditMinWeight('');
    setEditMaxWeight('');
  };

  const saveEdit = async (itemId, field) => {
    if (!editingCell) return;
    let val = editValue.trim();

    if (['base_rate', 'weight_min', 'weight_max', 'min_weight', 'max_weight', 'minimum_charge', 'handling_fee', 'fuel_surcharge'].includes(field)) {
      if (val === '') {
        val = null;
      } else {
        const parsed = parseFloat(val.replace(/[^0-9.-]+/g, ''));
        val = isNaN(parsed) ? 0 : parsed;
      }
    }

    const payload = { [field]: val };
    if (field === 'rate_type' || field === 'service') {
      payload.rate_type = val;
      payload.service = val;
    }

    await onUpdateItem(itemId, payload);
    setEditingCell(null);
    setEditValue('');
  };

  const saveWeightSlab = async (itemId) => {
    const minClean = editMinWeight.trim().replace(/[^0-9.-]+/g, '');
    const maxClean = editMaxWeight.trim().replace(/[^0-9.-]+/g, '');

    const minParsed = parseFloat(minClean);
    const maxParsed = maxClean === '' ? null : parseFloat(maxClean);

    const finalMin = isNaN(minParsed) ? 0.0 : minParsed;
    const finalMax = isNaN(maxParsed) ? null : maxParsed;

    await onUpdateItem(itemId, {
      min_weight: finalMin,
      max_weight: finalMax,
      weight_min: finalMin,
      weight_max: finalMax,
    });

    setEditingCell(null);
    setEditMinWeight('');
    setEditMaxWeight('');
  };

  const handleKeyDown = (e, itemId, field) => {
    if (e.key === 'Enter') {
      saveEdit(itemId, field);
    } else if (e.key === 'Escape') {
      cancelEdit();
    }
  };

  const handleWeightKeyDown = (e, itemId) => {
    if (e.key === 'Enter') {
      saveWeightSlab(itemId);
    } else if (e.key === 'Escape') {
      cancelEdit();
    }
  };

  const handleCreateRow = async (e) => {
    e.preventDefault();
    await onAddItem({
      ...newRow,
      base_rate: parseFloat(newRow.base_rate) || 0,
      weight_min: parseFloat(newRow.weight_min) || 0,
      weight_max: newRow.weight_max ? parseFloat(newRow.weight_max) : null,
      fuel_surcharge: newRow.fuel_surcharge ? parseFloat(newRow.fuel_surcharge) : null,
      additional_fees: {
        gst: { value: parseFloat(newRow.gst_percent) || 18.0, unit: '%', basis: 'Taxable value' },
        gst_percent: parseFloat(newRow.gst_percent) || 18.0
      },
      currency: currency,
    });
    setIsAddingRow(false);
  };

  return (
    <div className="card" style={{ marginTop: '20px' }}>
      {/* Table Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '16px', marginBottom: '20px' }}>
        {/* Filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'all' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setFilterMode('all')}
          >
            All Rates ({items.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'review' ? 'btn-danger' : 'btn-outline'}`}
            onClick={() => setFilterMode('review')}
            style={filterMode !== 'review' && lowConfidenceCount > 0 ? { borderColor: 'rgba(245, 158, 11, 0.5)', color: '#fbbf24' } : {}}
          >
            <AlertTriangle size={13} />
            Needs Review ({lowConfidenceCount})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${filterMode === 'high' ? 'btn-success' : 'btn-outline'}`}
            onClick={() => setFilterMode('high')}
          >
            <CheckCircle size={13} />
            High Confidence ({items.length - lowConfidenceCount})
          </button>
        </div>

        {/* Search & Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ position: 'relative', width: '220px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
            <input
              type="text"
              placeholder="Search lane or rate..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-control"
              style={{ paddingLeft: '32px', fontSize: '0.82rem', padding: '6px 12px 6px 32px' }}
            />
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setIsAddingRow(true)}
          >
            <Plus size={14} />
            <span>Add Row</span>
          </button>

          {/* Export Group */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', borderLeft: '1px solid rgba(255,255,255,0.1)', paddingLeft: '10px' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onExportExcel}
              title="Export to Excel (.xlsx)"
            >
              <FileSpreadsheet size={14} color="#10b981" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onExportCsv}
              title="Export to CSV (.csv)"
            >
              <FileText size={14} color="#38bdf8" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onExportJson}
              title="Export to JSON (.json)"
            >
              <Download size={14} color="#a855f7" />
              <span>JSON</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Add Row Form */}
      {isAddingRow && (
        <form onSubmit={handleCreateRow} style={{ background: '#0b1120', padding: '16px', borderRadius: '8px', marginBottom: '20px', border: '1px solid rgba(56, 189, 248, 0.3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ fontSize: '0.95rem', color: '#38bdf8' }}>Add New Rate Tier</h4>
            <button type="button" onClick={() => setIsAddingRow(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>✕</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Origin</label>
              <input
                type="text"
                required
                value={newRow.origin}
                onChange={(e) => setNewRow({ ...newRow, origin: e.target.value })}
                placeholder="e.g. Bhubaneswar"
                className="form-control"
                style={{ padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Destination</label>
              <input
                type="text"
                required
                value={newRow.destination}
                onChange={(e) => setNewRow({ ...newRow, destination: e.target.value })}
                placeholder="e.g. Delhi"
                className="form-control"
                style={{ padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Service</label>
              <input
                type="text"
                value={newRow.rate_type}
                onChange={(e) => setNewRow({ ...newRow, rate_type: e.target.value })}
                placeholder="Air Express"
                className="form-control"
                style={{ padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Weight Min</label>
              <input
                type="number"
                step="any"
                value={newRow.weight_min}
                onChange={(e) => setNewRow({ ...newRow, weight_min: e.target.value })}
                className="form-control"
                style={{ padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Weight Max</label>
              <input
                type="number"
                step="any"
                value={newRow.weight_max}
                onChange={(e) => setNewRow({ ...newRow, weight_max: e.target.value })}
                placeholder="Above"
                className="form-control"
                style={{ padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Base Rate ({currencySymbol})</label>
              <input
                type="number"
                step="any"
                required
                value={newRow.base_rate}
                onChange={(e) => setNewRow({ ...newRow, base_rate: e.target.value })}
                className="form-control"
                style={{ padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Fuel Surcharge (%)</label>
              <input
                type="number"
                step="any"
                value={newRow.fuel_surcharge}
                onChange={(e) => setNewRow({ ...newRow, fuel_surcharge: e.target.value })}
                placeholder="18"
                className="form-control"
                style={{ padding: '6px' }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>GST (%)</label>
              <input
                type="number"
                step="any"
                value={newRow.gst_percent}
                onChange={(e) => setNewRow({ ...newRow, gst_percent: e.target.value })}
                placeholder="18"
                className="form-control"
                style={{ padding: '6px' }}
              />
            </div>
          </div>
          <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setIsAddingRow(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary btn-sm">Save Row</button>
          </div>
        </form>
      )}

      {/* Main Table */}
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
              <th style={{ width: '40px', minWidth: '40px', whiteSpace: 'nowrap' }}>#</th>
              <th style={{ minWidth: '130px', whiteSpace: 'nowrap' }}>Origin</th>
              <th style={{ minWidth: '130px', whiteSpace: 'nowrap' }}>Destination</th>
              <th style={{ minWidth: '130px', whiteSpace: 'nowrap' }}>Service</th>
              <th style={{ minWidth: '120px', whiteSpace: 'nowrap' }}>Weight Slab</th>
              <th style={{ minWidth: '130px', whiteSpace: 'nowrap' }}>Base Rate ({currencySymbol})</th>
              <th style={{ minWidth: '120px', whiteSpace: 'nowrap' }}>Fuel Surcharge</th>
              <th style={{ minWidth: '95px', whiteSpace: 'nowrap' }}>GST</th>
              <th style={{ minWidth: '130px', whiteSpace: 'nowrap' }}>Confidence</th>
              <th style={{ minWidth: '130px', whiteSpace: 'nowrap' }}>Extraction Status</th>
              <th style={{ minWidth: '95px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.length === 0 ? (
              <tr>
                <td colSpan={11} style={{ textAlign: 'center', padding: '40px 16px', color: '#94a3b8' }}>
                  No rate tiers match your active filter.
                </td>
              </tr>
            ) : (
              filteredItems.map((item, idx) => {
                const isNeedsReview = item.needs_review || item.confidence_score < confidenceThreshold;
                const fc = item.field_confidence || {};

                return (
                  <tr
                    key={item.id}
                    className={isNeedsReview ? 'row-needs-review' : ''}
                  >
                    {/* Index */}
                    <td style={{ color: '#64748b', fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>
                      {idx + 1}
                    </td>

                    {/* Origin */}
                    <td>
                      {editingCell?.itemId === item.id && editingCell?.field === 'origin' ? (
                        <input
                          type="text"
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => saveEdit(item.id, 'origin')}
                          onKeyDown={(e) => handleKeyDown(e, item.id, 'origin')}
                          className="cell-input"
                        />
                      ) : (
                        <div
                          className={`editable-cell ${fc.origin && fc.origin < confidenceThreshold ? 'cell-low-conf' : ''}`}
                          onClick={() => startEdit(item.id, 'origin', item.origin)}
                          title="Click to edit Origin"
                        >
                          <span style={{ fontWeight: 600 }}>{item.origin || '—'}</span>
                          {fc.origin && fc.origin < confidenceThreshold && (
                            <AlertTriangle size={12} color="#f59e0b" style={{ marginLeft: '4px' }} />
                          )}
                        </div>
                      )}
                    </td>

                    {/* Destination */}
                    <td>
                      {editingCell?.itemId === item.id && editingCell?.field === 'destination' ? (
                        <input
                          type="text"
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => saveEdit(item.id, 'destination')}
                          onKeyDown={(e) => handleKeyDown(e, item.id, 'destination')}
                          className="cell-input"
                        />
                      ) : (
                        <div
                          className={`editable-cell ${fc.destination && fc.destination < confidenceThreshold ? 'cell-low-conf' : ''}`}
                          onClick={() => startEdit(item.id, 'destination', item.destination)}
                          title="Click to edit Destination"
                        >
                          <span style={{ fontWeight: 600 }}>{item.destination || '—'}</span>
                          {fc.destination && fc.destination < confidenceThreshold && (
                            <AlertTriangle size={12} color="#f59e0b" style={{ marginLeft: '4px' }} />
                          )}
                        </div>
                      )}
                    </td>

                    {/* Service */}
                    <td>
                      {editingCell?.itemId === item.id && (editingCell?.field === 'service' || editingCell?.field === 'rate_type') ? (
                        <input
                          type="text"
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => saveEdit(item.id, 'rate_type')}
                          onKeyDown={(e) => handleKeyDown(e, item.id, 'rate_type')}
                          className="cell-input"
                          style={{ width: '130px', minWidth: '100px' }}
                          title="Edit service name"
                        />
                      ) : (
                        <div
                          className={`editable-cell ${fc.service && fc.service < confidenceThreshold ? 'cell-low-conf' : ''}`}
                          onClick={() => startEdit(item.id, 'rate_type', item.rate_type || item.service || 'Air Express')}
                          title="Click to edit Service"
                          style={{ cursor: 'pointer' }}
                        >
                          <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#e2e8f0' }}>
                            {item.rate_type || item.service || 'Standard'}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Weight Slab */}
                    <td>
                      {editingCell?.itemId === item.id && editingCell?.field === 'weight_slab' ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: 'rgba(15, 23, 42, 0.95)', padding: '2px 6px', borderRadius: '5px', border: '1px solid #38bdf8' }}>
                          <input
                            type="number"
                            step="any"
                            autoFocus
                            value={editMinWeight}
                            onChange={(e) => setEditMinWeight(e.target.value)}
                            onKeyDown={(e) => handleWeightKeyDown(e, item.id)}
                            className="cell-input"
                            style={{ width: '52px', padding: '3px 4px', fontSize: '0.85rem', textAlign: 'center' }}
                            placeholder="Min"
                            title="Minimum weight (min_weight)"
                          />
                          <span style={{ color: '#94a3b8', fontWeight: 600 }}>-</span>
                          <input
                            type="number"
                            step="any"
                            value={editMaxWeight}
                            onChange={(e) => setEditMaxWeight(e.target.value)}
                            onKeyDown={(e) => handleWeightKeyDown(e, item.id)}
                            className="cell-input"
                            style={{ width: '52px', padding: '3px 4px', fontSize: '0.85rem', textAlign: 'center' }}
                            placeholder="Max"
                            title="Maximum weight (max_weight)"
                          />
                          <span style={{ color: '#64748b', fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
                            {item.weight_unit || 'kg'}
                          </span>
                          <button
                            type="button"
                            onClick={() => saveWeightSlab(item.id)}
                            style={{
                              background: '#0284c7',
                              color: '#fff',
                              border: 'none',
                              borderRadius: '3px',
                              width: '20px',
                              height: '20px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              fontSize: '11px',
                              fontWeight: 'bold',
                              marginLeft: '2px',
                            }}
                            title="Save Weight Slab (Enter)"
                          >
                            ✓
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            style={{
                              background: 'rgba(255,255,255,0.1)',
                              color: '#94a3b8',
                              border: 'none',
                              borderRadius: '3px',
                              width: '20px',
                              height: '20px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: 'pointer',
                              fontSize: '11px',
                            }}
                            title="Cancel (Esc)"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`editable-cell ${fc.weight && fc.weight < confidenceThreshold ? 'cell-low-conf' : ''}`}
                          onClick={() => {
                            const minVal = item.min_weight !== undefined && item.min_weight !== null ? item.min_weight : (item.weight_min ?? 0);
                            const maxVal = item.max_weight !== undefined && item.max_weight !== null ? item.max_weight : (item.weight_max ?? 'Above');
                            startEditWeightSlab(item.id, minVal, maxVal);
                          }}
                          title="Click to edit Weight Slab (both min & max)"
                          style={{ cursor: 'pointer' }}
                        >
                          {(() => {
                            const minVal = item.min_weight !== undefined && item.min_weight !== null ? item.min_weight : (item.weight_min ?? 0);
                            const maxVal = item.max_weight !== undefined && item.max_weight !== null ? item.max_weight : (item.weight_max ?? 'Above');
                            return (
                              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>
                                {minVal} - {maxVal} {item.weight_unit || 'kg'}
                              </span>
                            );
                          })()}
                        </div>
                      )}
                    </td>

                    {/* Base Rate */}
                    <td>
                      {editingCell?.itemId === item.id && editingCell?.field === 'base_rate' ? (
                        <input
                          type="number"
                          step="any"
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => saveEdit(item.id, 'base_rate')}
                          onKeyDown={(e) => handleKeyDown(e, item.id, 'base_rate')}
                          className="cell-input"
                          style={{ width: '85px' }}
                        />
                      ) : (
                        <div
                          className={`editable-cell ${fc.base_rate && fc.base_rate < confidenceThreshold ? 'cell-low-conf' : ''}`}
                          onClick={() => startEdit(item.id, 'base_rate', item.base_rate)}
                          title="Click to edit Base Rate"
                        >
                          <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', fontSize: '0.95rem', color: '#38bdf8' }}>
                            {currencySymbol} {Number(item.base_rate).toFixed(2)}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Fuel Surcharge (%) */}
                    <td>
                      {editingCell?.itemId === item.id && editingCell?.field === 'fuel_surcharge' ? (
                        <input
                          type="number"
                          step="any"
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => saveEdit(item.id, 'fuel_surcharge')}
                          onKeyDown={(e) => handleKeyDown(e, item.id, 'fuel_surcharge')}
                          className="cell-input"
                          style={{ width: '65px' }}
                        />
                      ) : (
                        <div
                          className={`editable-cell ${item.fuel_surcharge === null ? 'cell-low-conf' : ''}`}
                          onClick={() => startEdit(item.id, 'fuel_surcharge', item.fuel_surcharge)}
                          title="Click to edit Fuel Surcharge"
                        >
                          {item.fuel_surcharge !== null && item.fuel_surcharge !== undefined ? (
                            <span style={{ fontWeight: 600, color: '#fbbf24', fontFamily: 'var(--font-mono)' }}>
                              {item.fuel_surcharge}%
                            </span>
                          ) : (
                            <span style={{ color: '#64748b', fontStyle: 'italic', fontSize: '0.78rem' }}>Not specified</span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* GST (%) */}
                    <td>
                      {(() => {
                        const gstVal = item.gst ?? item.additional_fees?.gst?.value ?? item.additional_fees?.gst_percent ?? null;
                        return gstVal !== null && gstVal !== undefined ? (
                          <span style={{ fontWeight: 600, color: '#c084fc', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>
                            {gstVal}%
                          </span>
                        ) : (
                          <span style={{ color: '#64748b', fontStyle: 'italic', fontSize: '0.78rem' }}>Not specified</span>
                        );
                      })()}
                    </td>

                    {/* Confidence Score */}
                    <td>
                      <ConfidenceBadge
                        score={item.confidence_score}
                        fieldConfidences={item.field_confidence}
                      />
                    </td>

                    {/* Review / Verification Status */}
                    <td>
                      {item.is_manually_edited ? (
                        <span className="status-badge status-edited" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>
                          <Check size={11} /> Edited
                        </span>
                      ) : isNeedsReview ? (
                        <span className="status-badge status-needs-review" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>
                          <AlertTriangle size={11} /> Needs Review
                        </span>
                      ) : isDocumentVerified ? (
                        <span className="status-badge status-verified" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>
                          <CheckCircle size={11} /> Verified
                        </span>
                      ) : (
                        <span className="status-badge status-extracted" style={{ fontSize: '0.72rem', padding: '3px 8px' }}>
                          Extracted
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ padding: '4px 8px' }}
                          onClick={() => startEdit(item.id, 'rate_type', item.rate_type || item.service || 'Air Express')}
                          title="Edit Service"
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          style={{ padding: '4px 8px' }}
                          onClick={() => onDeleteItem(item.id)}
                          title="Delete rate tier"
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
      <div style={{ marginTop: '12px', fontSize: '0.75rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px' }}>
        <HelpCircle size={13} />
        <span>Tip: Click on Origin, Destination, Service, Weight Slab, Base Rate, FSC%, or GST to edit inline. Press Enter to save.</span>
      </div>
    </div>
  );
}
