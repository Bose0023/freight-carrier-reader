import React from 'react';

export default function StatCard({ title, value, subtitle, icon: Icon, color = '#0284c7', onClick }) {
  return (
    <div
      className="stat-card"
      onClick={onClick}
      style={{ cursor: onClick ? 'pointer' : 'default' }}
    >
      <div className="stat-info">
        <span>{title}</span>
        <h3>{value}</h3>
        {subtitle && (
          <p style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '6px' }}>
            {subtitle}
          </p>
        )}
      </div>
      <div
        className="stat-icon-box"
        style={{
          background: `${color}18`,
          color: color,
        }}
      >
        <Icon size={22} />
      </div>
    </div>
  );
}
