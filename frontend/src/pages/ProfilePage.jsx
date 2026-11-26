import React, { useState } from 'react';
import { Building2, ShieldCheck, Save } from 'lucide-react';

export default function ProfilePage({ onNotify }) {
  const [profile, setProfile] = useState({
    company_name: 'Apex Global Logistics & Freight',
    division: 'Supply Chain Operations',
    role: 'Freight Procurement & Rate Management',
    contact_email: 'procurement@apexlogistics.com',
    headquarters: 'Chicago, IL (USA)',
    auto_export_format: 'excel',
    require_human_verification: true,
  });

  const handleSave = (e) => {
    e.preventDefault();
    onNotify('Organization profile preferences saved', 'success');
  };

  return (
    <div className="page-content" style={{ maxWidth: '860px' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Organization Profile</h1>
          <p className="page-subtitle">
            Manage shipper entity metadata, export defaults, and rate verification governance.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave}>
        <div className="card" style={{ marginBottom: '16px' }}>
          <div className="card-header">
            <h3 className="card-title">
              <Building2 size={15} />
              <span>Entity & Operations Identity</span>
            </h3>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
              gap: '14px',
            }}
          >
            <div>
              <label className="form-label">Company Name</label>
              <input
                type="text"
                value={profile.company_name}
                onChange={(e) => setProfile({ ...profile, company_name: e.target.value })}
                className="form-control"
              />
            </div>

            <div>
              <label className="form-label">Logistics Division</label>
              <input
                type="text"
                value={profile.division}
                onChange={(e) => setProfile({ ...profile, division: e.target.value })}
                className="form-control"
              />
            </div>

            <div>
              <label className="form-label">Operating Role</label>
              <input
                type="text"
                value={profile.role}
                onChange={(e) => setProfile({ ...profile, role: e.target.value })}
                className="form-control"
              />
            </div>

            <div>
              <label className="form-label">Notification Email</label>
              <input
                type="email"
                value={profile.contact_email}
                onChange={(e) => setProfile({ ...profile, contact_email: e.target.value })}
                className="form-control mono"
              />
            </div>
          </div>
        </div>

        <div className="card" style={{ marginBottom: '18px' }}>
          <div className="card-header">
            <h3 className="card-title">
              <ShieldCheck size={15} />
              <span>Audit Governance & Export Policy</span>
            </h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={profile.require_human_verification}
                onChange={(e) =>
                  setProfile({ ...profile, require_human_verification: e.target.checked })
                }
                style={{ width: '16px', height: '16px', marginTop: '2px', accentColor: '#2563eb' }}
              />
              <div>
                <div style={{ fontWeight: 500, fontSize: '13px', color: 'var(--text-primary)' }}>
                  Require audit sign-off for flagged rate tiers (&lt; 80% confidence)
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Enforces manual verification of low-confidence extracted cells before locking carrier schedules.
                </div>
              </div>
            </label>

            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px' }}>
              <label className="form-label">Default Export Format</label>
              <select
                value={profile.auto_export_format}
                onChange={(e) => setProfile({ ...profile, auto_export_format: e.target.value })}
                className="form-control"
                style={{ maxWidth: '280px' }}
              >
                <option value="excel">Excel Workbook (.xlsx)</option>
                <option value="csv">Comma-Separated Values (.csv)</option>
                <option value="json">Structured JSON (.json)</option>
              </select>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary">
            <Save size={14} />
            <span>Save Profile</span>
          </button>
        </div>
      </form>
    </div>
  );
}
