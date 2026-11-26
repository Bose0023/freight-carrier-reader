import React, { useState, useEffect } from 'react';
import { UploadCloud, Search, CheckCircle, RefreshCw } from 'lucide-react';

export default function Navbar({ activeTab, setActiveTab, onRefresh }) {
  const [isBackendHealthy, setIsBackendHealthy] = useState(true);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => setIsBackendHealthy(r.ok))
      .catch(() => setIsBackendHealthy(false));
  }, []);

  const titles = {
    dashboard: 'Executive Logistics Dashboard',
    calculator: 'Freight Rate Calculator',
    'calc-history': 'Calculation History & Quotes',
    upload: 'Rate Card Ingestion & Extraction',
    history: 'Rate Card Archive & Repository',
    settings: 'AI & Extraction Engine Settings',
    profile: 'Organization Logistics Profile',
    details: 'Rate Card Review & Editor',
  };

  return (
    <header className="top-navbar">
      <div>
        <h1 style={{ fontSize: '1.2rem', fontWeight: 700 }}>{titles[activeTab] || 'Rate Card Extraction SaaS'}</h1>
        <p style={{ fontSize: '0.78rem', color: '#64748b' }}>
          Automated multi-carrier rate card parsing, review & exports
        </p>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {/* System Health Status Indicator */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 12px',
            background: 'rgba(255, 255, 255, 0.03)',
            borderRadius: '20px',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            fontSize: '0.8rem',
          }}
        >
          <span
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              backgroundColor: isBackendHealthy ? '#10b981' : '#ef4444',
              boxShadow: isBackendHealthy ? '0 0 8px #10b981' : '0 0 8px #ef4444',
            }}
          />
          <span style={{ color: '#94a3b8' }}>
            {isBackendHealthy ? 'Engine Connected' : 'API Offline'}
          </span>
        </div>

        {onRefresh && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onRefresh}
            title="Refresh dashboard data"
          >
            <RefreshCw size={14} />
          </button>
        )}

        {/* Quick Upload Action */}
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setActiveTab('upload')}
        >
          <UploadCloud size={16} />
          <span>Upload Rate Card</span>
        </button>
      </div>
    </header>
  );
}
