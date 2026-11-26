import React, { useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  AlertTriangle,
  FileSpreadsheet,
  FileText,
  Download,
  CheckCircle2,
  Edit2,
  Check,
  X,
} from 'lucide-react';
import ConfidenceBadge from './ConfidenceBadge';
import { getCurrencySymbol } from '../utils/formatters';

export default function EditableTable({
  currency = 'USD',
  isDocumentVerified = false,
  items = [],
  onUpdateItem,
  onAddItem,
  onDeleteItem,
  onExportExcel,
  onExportCsv,
  onExportJson,
  confidenceThreshold = 80.0,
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

  const filteredItems = items.filter((item) => {
    const isNeedsReview = item.needs_review || item.confidence_score < confidenceThreshold;
    if (filterMode === 'review' && !isNeedsReview) return false;
    if (filterMode === 'high' && isNeedsReview) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const lane = `${item.origin || ''} ${item.destination || ''} ${item.rate_type || ''} ${item.service || ''} ${item.base_rate ?? ''}`.toLowerCase();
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

    if (
      [
        'base_rate',
        'weight_min',
        'weight_max',
        'min_weight',
        'max_weight',
        'minimum_charge',
        'handling_fee',
        'fuel_surcharge',
      ].includes(field)
    ) {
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
        gst_percent: parseFloat(newRow.gst_percent) || 18.0,
      },
      currency: currency,
    });
    setIsAddingRow(false);
  };

  const hasExportCallbacks = Boolean(onExportExcel || onExportCsv || onExportJson);

  return (
    <div className="card" style={{ padding: '16px' }}>
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          marginBottom: '14px',
        }}
      >
        {/* Filter Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'all' ? 'btn-slate' : 'btn-outline'}`}
            onClick={() => setFilterMode('all')}
          >
            All Tiers (<span className="mono tabular-nums">{items.length}</span>)
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'review' ? 'btn-danger' : 'btn-outline'}`}
            onClick={() => setFilterMode('review')}
            style={
              filterMode !== 'review' && lowConfidenceCount > 0
                ? { borderColor: 'var(--warning-border)', color: 'var(--warning-text)', backgroundColor: 'var(--warning-bg)' }
                : {}
            }
          >
            <AlertTriangle size={12} />
            <span>
              Flagged (<span className="mono tabular-nums">{lowConfidenceCount}</span>)
            </span>
          </button>
          <button
            type="button"
            className={`btn btn-xs ${filterMode === 'high' ? 'btn-success' : 'btn-outline'}`}
            onClick={() => setFilterMode('high')}
          >
            <CheckCircle2 size={12} />
            <span>
              Validated (<span className="mono tabular-nums">{items.length - lowConfidenceCount}</span>)
            </span>
          </button>
        </div>

        {/* Search & Row Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', width: '210px' }}>
            <Search
              size={13}
              style={{
                position: 'absolute',
                left: '9px',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              placeholder="Filter lane, service, rate..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-control"
              style={{ padding: '5px 10px 5px 28px', fontSize: '12px' }}
            />
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-xs"
            onClick={() => setIsAddingRow(true)}
            style={{ padding: '5px 10px' }}
          >
            <Plus size={13} />
            <span>Add Tier</span>
          </button>

          {hasExportCallbacks && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                borderLeft: '1px solid var(--border-color)',
                paddingLeft: '8px',
              }}
            >
              {onExportExcel && (
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={onExportExcel}
                  title="Export Excel (.xlsx)"
                >
                  <FileSpreadsheet size={12} />
                  <span>XLSX</span>
                </button>
              )}
              {onExportCsv && (
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={onExportCsv}
                  title="Export CSV (.csv)"
                >
                  <FileText size={12} />
                  <span>CSV</span>
                </button>
              )}
              {onExportJson && (
                <button
                  type="button"
                  className="btn btn-outline btn-xs"
                  onClick={onExportJson}
                  title="Export JSON (.json)"
                >
                  <Download size={12} />
                  <span>JSON</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Inline Add Row Form */}
      {isAddingRow && (
        <form
          onSubmit={handleCreateRow}
          style={{
            backgroundColor: 'var(--bg-canvas)',
            padding: '14px',
            borderRadius: 'var(--radius-md)',
            marginBottom: '14px',
            border: '1px solid var(--border-strong)',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '10px',
            }}
          >
            <h4 style={{ fontSize: '12.5px', fontWeight: 600 }}>Insert Rate Tier</h4>
            <button
              type="button"
              onClick={() => setIsAddingRow(false)}
              className="btn btn-ghost btn-xs"
              style={{ padding: '2px' }}
              aria-label="Close add tier form"
            >
              <X size={14} />
            </button>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(115px, 1fr))',
              gap: '8px',
            }}
          >
            <div>
              <label className="form-label" style={{ fontSize: '11px' }}>Origin</label>
              <input
                type="text"
                required
                value={newRow.origin}
                onChange={(e) => setNewRow({ ...newRow, origin: e.target.value })}
                placeholder="Origin"
                className="form-control"
                style={{ padding: '5px 8px', fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '11px' }}>Destination</label>
              <input
                type="text"
                required
                value={newRow.destination}
                onChange={(e) => setNewRow({ ...newRow, destination: e.target.value })}
                placeholder="Destination"
                className="form-control"
                style={{ padding: '5px 8px', fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '11px' }}>Service</label>
              <input
                type="text"
                value={newRow.rate_type}
                onChange={(e) => setNewRow({ ...newRow, rate_type: e.target.value })}
                placeholder="Air Express"
                className="form-control"
                style={{ padding: '5px 8px', fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '11px' }}>Min Wt</label>
              <input
                type="number"
                step="any"
                value={newRow.weight_min}
                onChange={(e) => setNewRow({ ...newRow, weight_min: e.target.value })}
                className="form-control mono tabular-nums"
                style={{ padding: '5px 8px', fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '11px' }}>Max Wt</label>
              <input
                type="number"
                step="any"
                value={newRow.weight_max}
                onChange={(e) => setNewRow({ ...newRow, weight_max: e.target.value })}
                placeholder="Open"
                className="form-control mono tabular-nums"
                style={{ padding: '5px 8px', fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '11px' }}>
                Base Rate ({currencySymbol})
              </label>
              <input
                type="number"
                step="any"
                required
                value={newRow.base_rate}
                onChange={(e) => setNewRow({ ...newRow, base_rate: e.target.value })}
                className="form-control mono tabular-nums"
                style={{ padding: '5px 8px', fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '11px' }}>FSC (%)</label>
              <input
                type="number"
                step="any"
                value={newRow.fuel_surcharge}
                onChange={(e) => setNewRow({ ...newRow, fuel_surcharge: e.target.value })}
                className="form-control mono tabular-nums"
                style={{ padding: '5px 8px', fontSize: '12px' }}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: '11px' }}>GST (%)</label>
              <input
                type="number"
                step="any"
                value={newRow.gst_percent}
                onChange={(e) => setNewRow({ ...newRow, gst_percent: e.target.value })}
                className="form-control mono tabular-nums"
                style={{ padding: '5px 8px', fontSize: '12px' }}
              />
            </div>
          </div>
          <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => setIsAddingRow(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary btn-xs">
              Insert Row
            </button>
          </div>
        </form>
      )}

      {/* Structured Rate Table */}
      <div className="table-container">
        <table className="data-table" style={{ width: 'max-content', minWidth: '100%' }}>
          <thead>
            <tr>
              <th style={{ width: '36px' }}>#</th>
              <th style={{ minWidth: '120px' }}>Origin</th>
              <th style={{ minWidth: '120px' }}>Destination</th>
              <th style={{ minWidth: '115px' }}>Service</th>
              <th style={{ minWidth: '125px' }}>Weight Slab</th>
              <th style={{ minWidth: '115px', textAlign: 'right' }}>Base Rate ({currencySymbol})</th>
              <th style={{ minWidth: '90px', textAlign: 'right' }}>FSC %</th>
              <th style={{ minWidth: '75px', textAlign: 'right' }}>GST %</th>
              <th style={{ minWidth: '95px' }}>Confidence</th>
              <th style={{ minWidth: '115px' }}>Validation</th>
              <th style={{ width: '74px', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.length === 0 ? (
              <tr>
                <td
                  colSpan={11}
                  style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)' }}
                >
                  No rate tiers match the current filter.
                </td>
              </tr>
            ) : (
              filteredItems.map((item, idx) => {
                const isNeedsReview = item.needs_review || item.confidence_score < confidenceThreshold;
                const fc = item.field_confidence || {};
                const minVal =
                  item.min_weight !== undefined && item.min_weight !== null
                    ? item.min_weight
                    : item.weight_min ?? 0;
                const maxVal =
                  item.max_weight !== undefined && item.max_weight !== null
                    ? item.max_weight
                    : item.weight_max ?? 'Above';
                const gstVal =
                  item.gst ??
                  item.additional_fees?.gst?.value ??
                  item.additional_fees?.gst_percent ??
                  null;

                return (
                  <tr key={item.id} className={isNeedsReview ? 'row-needs-review' : ''}>
                    <td className="mono tabular-nums" style={{ color: 'var(--text-muted)', fontSize: '11.5px' }}>
                      {String(idx + 1).padStart(2, '0')}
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
                          title="Click to edit origin"
                        >
                          <span style={{ fontWeight: 500 }}>{item.origin || '—'}</span>
                          {fc.origin && fc.origin < confidenceThreshold && (
                            <AlertTriangle size={11} color="#d97706" />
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
                          title="Click to edit destination"
                        >
                          <span style={{ fontWeight: 500 }}>{item.destination || '—'}</span>
                          {fc.destination && fc.destination < confidenceThreshold && (
                            <AlertTriangle size={11} color="#d97706" />
                          )}
                        </div>
                      )}
                    </td>

                    {/* Service */}
                    <td>
                      {editingCell?.itemId === item.id &&
                        (editingCell?.field === 'service' || editingCell?.field === 'rate_type') ? (
                        <input
                          type="text"
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => saveEdit(item.id, 'rate_type')}
                          onKeyDown={(e) => handleKeyDown(e, item.id, 'rate_type')}
                          className="cell-input"
                          style={{ width: '115px' }}
                        />
                      ) : (
                        <div
                          className={`editable-cell ${fc.service && fc.service < confidenceThreshold ? 'cell-low-conf' : ''}`}
                          onClick={() =>
                            startEdit(item.id, 'rate_type', item.rate_type || item.service || 'Standard')
                          }
                          title="Click to edit service"
                        >
                          <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                            {item.rate_type || item.service || 'Standard'}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Weight Slab */}
                    <td>
                      {editingCell?.itemId === item.id && editingCell?.field === 'weight_slab' ? (
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            backgroundColor: 'var(--bg-surface)',
                            padding: '2px 4px',
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-focus)',
                          }}
                        >
                          <input
                            type="number"
                            step="any"
                            autoFocus
                            value={editMinWeight}
                            onChange={(e) => setEditMinWeight(e.target.value)}
                            onKeyDown={(e) => handleWeightKeyDown(e, item.id)}
                            className="cell-input mono tabular-nums"
                            style={{ width: '48px', padding: '2px 4px', textAlign: 'center' }}
                            placeholder="Min"
                          />
                          <span style={{ color: 'var(--text-muted)' }}>-</span>
                          <input
                            type="number"
                            step="any"
                            value={editMaxWeight}
                            onChange={(e) => setEditMaxWeight(e.target.value)}
                            onKeyDown={(e) => handleWeightKeyDown(e, item.id)}
                            className="cell-input mono tabular-nums"
                            style={{ width: '48px', padding: '2px 4px', textAlign: 'center' }}
                            placeholder="Max"
                          />
                          <button
                            type="button"
                            onClick={() => saveWeightSlab(item.id)}
                            className="btn btn-primary btn-xs"
                            style={{ padding: '2px 5px' }}
                            title="Save weight slab"
                          >
                            <Check size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            className="btn btn-outline btn-xs"
                            style={{ padding: '2px 5px' }}
                            title="Cancel"
                          >
                            <X size={11} />
                          </button>
                        </div>
                      ) : (
                        <div
                          className={`editable-cell ${fc.weight && fc.weight < confidenceThreshold ? 'cell-low-conf' : ''}`}
                          onClick={() => startEditWeightSlab(item.id, minVal, maxVal)}
                          title="Click to edit weight slab"
                        >
                          <span className="mono tabular-nums" style={{ fontSize: '12px' }}>
                            {minVal}–{maxVal} {item.weight_unit || 'kg'}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Base Rate */}
                    <td style={{ textAlign: 'right' }}>
                      {editingCell?.itemId === item.id && editingCell?.field === 'base_rate' ? (
                        <input
                          type="number"
                          step="any"
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => saveEdit(item.id, 'base_rate')}
                          onKeyDown={(e) => handleKeyDown(e, item.id, 'base_rate')}
                          className="cell-input mono tabular-nums"
                          style={{ width: '85px', textAlign: 'right' }}
                        />
                      ) : (
                        <div
                          className={`editable-cell ${fc.base_rate && fc.base_rate < confidenceThreshold ? 'cell-low-conf' : ''}`}
                          style={{ justifyContent: 'flex-end' }}
                          onClick={() => startEdit(item.id, 'base_rate', item.base_rate)}
                          title="Click to edit base rate"
                        >
                          <span className="mono tabular-nums" style={{ fontWeight: 600 }}>
                            {currencySymbol} {Number(item.base_rate).toFixed(2)}
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Fuel Surcharge */}
                    <td style={{ textAlign: 'right' }}>
                      {editingCell?.itemId === item.id && editingCell?.field === 'fuel_surcharge' ? (
                        <input
                          type="number"
                          step="any"
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onBlur={() => saveEdit(item.id, 'fuel_surcharge')}
                          onKeyDown={(e) => handleKeyDown(e, item.id, 'fuel_surcharge')}
                          className="cell-input mono tabular-nums"
                          style={{ width: '64px', textAlign: 'right' }}
                        />
                      ) : (
                        <div
                          className={`editable-cell ${item.fuel_surcharge === null ? 'cell-low-conf' : ''}`}
                          style={{ justifyContent: 'flex-end' }}
                          onClick={() => startEdit(item.id, 'fuel_surcharge', item.fuel_surcharge)}
                          title="Click to edit fuel surcharge"
                        >
                          {item.fuel_surcharge !== null && item.fuel_surcharge !== undefined ? (
                            <span className="mono tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              {Number(item.fuel_surcharge).toFixed(1)}%
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-placeholder)', fontSize: '11.5px' }}>—</span>
                          )}
                        </div>
                      )}
                    </td>

                    {/* GST */}
                    <td style={{ textAlign: 'right' }}>
                      {gstVal !== null && gstVal !== undefined ? (
                        <span className="mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {Number(gstVal).toFixed(1)}%
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-placeholder)', fontSize: '11.5px' }}>—</span>
                      )}
                    </td>

                    {/* Confidence */}
                    <td>
                      <ConfidenceBadge
                        score={item.confidence_score}
                        fieldConfidences={item.field_confidence}
                      />
                    </td>

                    {/* Validation Status */}
                    <td>
                      {item.is_manually_edited ? (
                        <span className="status-badge status-edited">
                          <Check size={11} /> Edited
                        </span>
                      ) : isNeedsReview ? (
                        <span className="status-badge status-needs-review">
                          <AlertTriangle size={11} /> Needs Review
                        </span>
                      ) : isDocumentVerified ? (
                        <span className="status-badge status-verified">
                          <CheckCircle2 size={11} /> Verified
                        </span>
                      ) : (
                        <span className="status-badge status-extracted">Parsed</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          style={{ padding: '4px' }}
                          onClick={() =>
                            startEdit(item.id, 'rate_type', item.rate_type || item.service || 'Standard')
                          }
                          title="Edit service"
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          style={{ padding: '4px', color: '#dc2626' }}
                          onClick={() => onDeleteItem(item.id)}
                          title="Delete tier"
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

      <div
        style={{
          marginTop: '10px',
          fontSize: '11.5px',
          color: 'var(--text-muted)',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <span>Click any lane, service, weight slab, base rate, or FSC cell to edit inline.</span>
        <span className="mono" style={{ fontSize: '11px' }}>
          Enter to save · Esc to cancel
        </span>
      </div>
    </div>
  );
}
