import React from 'react';
import {
  LayoutGrid,
  BarChart3,
  Calculator,
  Receipt,
  Upload,
  FileSpreadsheet,
  SlidersHorizontal,
  Building2,
  Layers,
  X,
} from 'lucide-react';

export default function Sidebar({
  activeTab,
  setActiveTab,
  pendingReviews = 0,
  mobileOpen = false,
  onCloseMobile,
}) {
  const navGroups = [
    {
      label: 'Operations',
      items: [
        { id: 'dashboard', label: 'Overview', icon: LayoutGrid },
        { id: 'analytics', label: 'Carrier Analytics', icon: BarChart3 },
        { id: 'calculator', label: 'Lane Quote Calculator', icon: Calculator },
        { id: 'calc-history', label: 'Quote Ledger', icon: Receipt },
      ],
    },
    {
      label: 'Tariff Schedules',
      items: [
        { id: 'upload', label: 'Rate Card Ingestion', icon: Upload },
        {
          id: 'history',
          label: 'Carrier Schedules',
          icon: FileSpreadsheet,
          count: pendingReviews,
        },
      ],
    },
    {
      label: 'System',
      items: [
        { id: 'settings', label: 'Extraction Engine', icon: SlidersHorizontal },
        { id: 'profile', label: 'Organization', icon: Building2 },
      ],
    },
  ];

  const handleNavClick = (tabId) => {
    setActiveTab(tabId);
    if (onCloseMobile) onCloseMobile();
  };

  return (
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      {/* Brand Header */}
      <div className="sidebar-header">
        <div className="sidebar-brand">
          <div className="logo-mark">
            <Layers size={15} strokeWidth={2} />
          </div>
          <div className="logo-text-group">
            <div className="logo-title">RatePilot</div>
            <div className="logo-subtitle">Freight Rate Operations</div>
          </div>
        </div>
        {mobileOpen && (
          <button
            type="button"
            className="btn btn-ghost btn-xs mobile-menu-btn"
            onClick={onCloseMobile}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        )}
      </div>

      {/* Navigation List */}
      <nav className="sidebar-nav" aria-label="Main navigation">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="nav-section-label">{group.label}</div>
            <div className="nav-group">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive =
                  activeTab === item.id ||
                  (item.id === 'history' && activeTab === 'details');
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleNavClick(item.id)}
                  >
                    <Icon size={16} strokeWidth={1.75} />
                    <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.label}
                    </span>
                    {item.count > 0 && (
                      <span
                        className="nav-count-pill"
                        title={`${item.count} rate tiers require review`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Organization Footer */}
      <div className="sidebar-footer">
        <button
          type="button"
          className="org-switcher-btn"
          onClick={() => handleNavClick('profile')}
        >
          <div className="org-avatar">AG</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div
              style={{
                fontSize: '12.5px',
                fontWeight: 600,
                color: 'var(--text-primary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              Apex Global Freight
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              Procurement Desk
            </div>
          </div>
        </button>
      </div>
    </aside>
  );
}
