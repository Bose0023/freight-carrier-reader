import React from 'react';

export default function StatCard({ title, value, subtitle, icon: Icon, onClick }) {
  return (
    <div
      className={`kpi-cell ${onClick ? 'is-clickable' : ''}`}
      onClick={onClick}
      style={{
        backgroundColor: 'var(--bg-surface)',
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-lg)',
      }}
    >
      <div className="kpi-label">
        <span>{title}</span>
        {Icon && <Icon size={14} color="var(--text-muted)" />}
      </div>
      <div className="kpi-value">{value}</div>
      {subtitle && <div className="kpi-meta">{subtitle}</div>}
    </div>
  );
}
