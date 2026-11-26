import React, { useState, useEffect } from 'react';
import { Upload, RefreshCw, Menu, ChevronRight } from 'lucide-react';

export default function Navbar({ activeTab, setActiveTab, onRefresh, onOpenMobileMenu }) {
  const [isBackendHealthy, setIsBackendHealthy] = useState(true);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => setIsBackendHealthy(r.ok))
      .catch(() => setIsBackendHealthy(false));
  }, []);

  const routeMeta = {
    dashboard: { section: 'Operations', title: 'Overview' },
    analytics: { section: 'Operations', title: 'Carrier Analytics' },
    calculator: { section: 'Operations', title: 'Lane Quote Calculator' },
    'calc-history': { section: 'Operations', title: 'Quote Ledger' },
    upload: { section: 'Tariff Schedules', title: 'Rate Card Ingestion' },
    history: { section: 'Tariff Schedules', title: 'Carrier Schedules' },
    details: {
      section: 'Carrier Schedules',
      parentTab: 'history',
      title: 'Extraction Audit',
    },
    settings: { section: 'System', title: 'Extraction Engine' },
    profile: { section: 'System', title: 'Organization' },
  };

  const current = routeMeta[activeTab] || { section: 'Operations', title: 'Overview' };

  return (
    <header className="top-navbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
        {onOpenMobileMenu && (
          <button
            type="button"
            className="btn btn-outline btn-xs mobile-menu-btn"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
            style={{ padding: '5px 7px' }}
          >
            <Menu size={16} />
          </button>
        )}

        <nav className="topbar-breadcrumb" aria-label="Breadcrumb">
          <button
            type="button"
            className="breadcrumb-root"
            onClick={() => setActiveTab(current.parentTab || 'dashboard')}
          >
            {current.section}
          </button>
          <ChevronRight size={13} className="breadcrumb-sep" />
          <span className="breadcrumb-current">{current.title}</span>
        </nav>
      </div>

      <div className="topbar-actions">
        <div
          className="status-indicator-pill"
          title={isBackendHealthy ? 'Backend API connected' : 'Backend API unreachable'}
        >
          <span className={`status-dot ${isBackendHealthy ? 'online' : 'offline'}`} />
          <span>{isBackendHealthy ? 'API Online' : 'API Offline'}</span>
        </div>

        {onRefresh && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onRefresh}
            title="Sync workspace metrics"
          >
            <RefreshCw size={13} />
            <span>Sync</span>
          </button>
        )}

        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setActiveTab('upload')}
        >
          <Upload size={13} />
          <span>Ingest Rate Card</span>
        </button>
      </div>
    </header>
  );
}
