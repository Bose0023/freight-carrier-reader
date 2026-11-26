import React from 'react';
import { 
  LayoutDashboard, 
  Calculator,
  UploadCloud, 
  FileSpreadsheet, 
  History, 
  Settings, 
  UserCheck,
  Ship,
  Sparkles,
  Clock
} from 'lucide-react';

export default function Sidebar({ activeTab, setActiveTab, pendingReviews = 0 }) {
  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'calculator', label: 'Rate Calculator', icon: Calculator },
    { id: 'calc-history', label: 'Calculation History', icon: Clock },
    { id: 'upload', label: 'Upload & Extract', icon: UploadCloud, badge: 'AI' },
    { id: 'history', label: 'Rate Card Archive', icon: History, count: pendingReviews },
    { id: 'settings', label: 'AI Settings', icon: Settings },
    { id: 'profile', label: 'Logistics Org', icon: UserCheck },
  ];

  return (
    <aside className="sidebar">
      {/* Brand Header */}
      <div className="sidebar-header">
        <div className="logo-badge">
          <Ship size={22} />
        </div>
        <div className="logo-text">
          <h2>RatePilot AI</h2>
          <span>Carrier Rate Card SaaS</span>
        </div>
      </div>

      {/* Navigation List */}
      <nav className="sidebar-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
              style={{ width: '100%', textAlign: 'left', background: 'none' }}
            >
              <Icon size={18} />
              <span style={{ flex: 1 }}>{item.label}</span>
              {item.badge && (
                <span
                  style={{
                    background: 'rgba(56, 189, 248, 0.15)',
                    color: '#38bdf8',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                  }}
                >
                  {item.badge}
                </span>
              )}
              {item.count > 0 && (
                <span
                  style={{
                    background: 'rgba(245, 158, 11, 0.2)',
                    color: '#fbbf24',
                    padding: '2px 7px',
                    borderRadius: '10px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                  }}
                  title={`${item.count} items need manual review`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Quick Status / AI Engine Active Card */}
      <div style={{ padding: '14px', margin: '0 12px 14px', background: 'rgba(2, 132, 199, 0.08)', borderRadius: '10px', border: '1px solid rgba(56, 189, 248, 0.15)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
          <Sparkles size={14} color="#38bdf8" />
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#38bdf8' }}>Multi-Modal Engine</span>
        </div>
        <p style={{ fontSize: '0.72rem', color: '#94a3b8', lineHeight: 1.4 }}>
          PDF, Excel, CSV & OCR with confidence flagging ready.
        </p>
      </div>

      {/* User Footer */}
      <div className="sidebar-footer">
        <div className="user-profile-badge" onClick={() => setActiveTab('profile')}>
          <div className="user-avatar">LP</div>
          <div className="user-info" style={{ overflow: 'hidden' }}>
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#f8fafc', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Logistics Admin
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Enterprise Tier</div>
          </div>
        </div>
      </div>
    </aside>
  );
}
