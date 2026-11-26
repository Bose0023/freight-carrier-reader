import React, { useState } from 'react';
import { 
  Building2, 
  ShieldCheck, 
  FileSpreadsheet, 
  Mail, 
  Globe, 
  Save,
  CheckCircle2,
  Ship,
  Truck
} from 'lucide-react';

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
    onNotify('Logistics organization profile updated!', 'success');
  };

  return (
    <div className="page-content" style={{ maxWidth: '850px' }}>
      <div style={{ marginBottom: '28px' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '6px' }}>Organization Logistics Profile</h2>
        <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
          Configure enterprise freight procurement preferences and rate management policies.
        </p>
      </div>

      <form onSubmit={handleSave}>
        {/* Enterprise Details */}
        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header">
            <h3 className="card-title">
              <Building2 size={18} color="#38bdf8" />
              <span>Shipper & Freight Forwarder Identity</span>
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label">Company Name</label>
              <input
                type="text"
                value={profile.company_name}
                onChange={(e) => setProfile({ ...profile, company_name: e.target.value })}
                className="form-control"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Logistics Division</label>
              <input
                type="text"
                value={profile.division}
                onChange={(e) => setProfile({ ...profile, division: e.target.value })}
                className="form-control"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Team Role</label>
              <input
                type="text"
                value={profile.role}
                onChange={(e) => setProfile({ ...profile, role: e.target.value })}
                className="form-control"
              />
            </div>

            <div className="form-group">
              <label className="form-label">Primary Notification Email</label>
              <input
                type="email"
                value={profile.contact_email}
                onChange={(e) => setProfile({ ...profile, contact_email: e.target.value })}
                className="form-control"
              />
            </div>
          </div>
        </div>

        {/* Verification & Compliance Card */}
        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header">
            <h3 className="card-title">
              <ShieldCheck size={18} color="#10b981" />
              <span>Procurement Governance & Compliance</span>
            </h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={profile.require_human_verification}
                onChange={(e) => setProfile({ ...profile, require_human_verification: e.target.checked })}
                style={{ width: '18px', height: '18px', accentColor: '#0284c7' }}
              />
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#f8fafc' }}>
                  Require Human Review for Low-Confidence Tiers (&lt; 80%)
                </div>
                <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                  Prevents locking rate cards until all flagged lines have been reviewed or approved by a specialist.
                </div>
              </div>
            </label>

            <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '14px' }}>
              <label className="form-label">Default Export Preset</label>
              <select
                value={profile.auto_export_format}
                onChange={(e) => setProfile({ ...profile, auto_export_format: e.target.value })}
                className="form-control"
                style={{ maxWidth: '300px' }}
              >
                <option value="excel">Styled Excel Workbook (.xlsx)</option>
                <option value="csv">Standard CSV (.csv)</option>
                <option value="json">Structured JSON Schema (.json)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary">
            <Save size={16} />
            <span>Save Profile Preferences</span>
          </button>
        </div>
      </form>
    </div>
  );
}
