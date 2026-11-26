import React, { useState, useEffect } from 'react';
import { Save, Check, AlertCircle, Cpu, SlidersHorizontal } from 'lucide-react';
import { api } from '../api/client';

export default function SettingsPage({ onNotify }) {
  const [settings, setSettings] = useState({
    ai_provider: 'heuristic',
    gemini_api_key: '',
    openai_api_key: '',
    confidence_threshold: 80.0,
    default_currency: 'USD',
    default_weight_unit: 'kg',
    ocr_enabled: true,
  });

  const [loading, setLoading] = useState(true);
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getSettings()
      .then((data) => {
        if (active) setSettings(data);
      })
      .catch((err) => {
        if (active) onNotify(`Failed to load settings: ${err.message}`, 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await api.updateSettings(settings);
      onNotify('Extraction engine settings saved', 'success');
    } catch (err) {
      onNotify(`Failed to save settings: ${err.message}`, 'error');
    }
  };

  const handleTestConnection = async (providerName) => {
    const key = providerName === 'gemini' ? settings.gemini_api_key : settings.openai_api_key;
    if (providerName !== 'heuristic' && !key) {
      onNotify(`Enter an API key for ${providerName.toUpperCase()} first`, 'error');
      return;
    }

    setTestingConnection(true);
    setTestResult(null);

    try {
      const res = await api.testConnection(providerName, key);
      setTestResult(res);
      onNotify(res.message, res.success ? 'success' : 'error');
    } catch (err) {
      setTestResult({ success: false, message: err.message });
      onNotify(err.message, 'error');
    } finally {
      setTestingConnection(false);
    }
  };

  if (loading) {
    return (
      <div className="page-content" style={{ maxWidth: '860px' }}>
        <div className="skeleton-line" style={{ height: '24px', width: '220px', marginBottom: '18px' }} />
        <div className="card" style={{ height: '220px', marginBottom: '16px' }}>
          <div className="skeleton-line" style={{ height: '16px', width: '40%', marginBottom: '16px' }} />
          <div className="skeleton-line" style={{ height: '100px', width: '100%' }} />
        </div>
        <div className="card" style={{ height: '180px' }}>
          <div className="skeleton-line" style={{ height: '16px', width: '45%', marginBottom: '16px' }} />
          <div className="skeleton-line" style={{ height: '70px', width: '100%' }} />
        </div>
      </div>
    );
  }

  const providers = [
    {
      id: 'heuristic',
      name: 'Deterministic Rule Engine',
      tag: 'BUILT-IN',
      desc: 'Zero-dependency matrix parser for structured spreadsheets, CSVs, and tabular PDFs.',
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      tag: 'LLM',
      desc: 'Multimodal layout extraction for unstructured carrier tariff agreements.',
    },
    {
      id: 'openai',
      name: 'OpenAI GPT',
      tag: 'LLM',
      desc: 'Structured JSON schema extraction for irregular surcharge schedules.',
    },
  ];

  return (
    <div className="page-content" style={{ maxWidth: '860px' }}>
      <div className="page-header">
        <div>
          <h1 className="page-title">Extraction Engine Settings</h1>
          <p className="page-subtitle">
            Configure default parsing architecture, review thresholds, and unit standards.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave}>
        {/* Provider Selection */}
        <div className="card" style={{ marginBottom: '16px' }}>
          <div className="card-header">
            <h3 className="card-title">
              <Cpu size={15} />
              <span>Parser Provider</span>
            </h3>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '12px',
              marginBottom: '16px',
            }}
          >
            {providers.map((p) => {
              const selected = settings.ai_provider === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSettings({ ...settings, ai_provider: p.id })}
                  style={{
                    textAlign: 'left',
                    padding: '14px',
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${selected ? 'var(--accent)' : 'var(--border-color)'}`,
                    backgroundColor: selected ? 'var(--accent-bg)' : 'var(--bg-canvas)',
                    cursor: 'pointer',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: '6px',
                    }}
                  >
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      {p.name}
                    </span>
                    <span className="format-tag">{p.tag}</span>
                  </div>
                  <p style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    {p.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {settings.ai_provider === 'gemini' && (
            <div
              style={{
                backgroundColor: 'var(--bg-canvas)',
                padding: '14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
              }}
            >
              <label className="form-label">Google Gemini API Key</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type={showKey ? 'text' : 'password'}
                  value={settings.gemini_api_key}
                  onChange={(e) => setSettings({ ...settings, gemini_api_key: e.target.value })}
                  placeholder="AIzaSy..."
                  className="form-control mono"
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowKey(!showKey)}
                >
                  {showKey ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={testingConnection}
                  onClick={() => handleTestConnection('gemini')}
                >
                  Test
                </button>
              </div>
            </div>
          )}

          {settings.ai_provider === 'openai' && (
            <div
              style={{
                backgroundColor: 'var(--bg-canvas)',
                padding: '14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border-color)',
              }}
            >
              <label className="form-label">OpenAI API Key</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type={showKey ? 'text' : 'password'}
                  value={settings.openai_api_key}
                  onChange={(e) => setSettings({ ...settings, openai_api_key: e.target.value })}
                  placeholder="sk-..."
                  className="form-control mono"
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setShowKey(!showKey)}
                >
                  {showKey ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={testingConnection}
                  onClick={() => handleTestConnection('openai')}
                >
                  Test
                </button>
              </div>
            </div>
          )}

          {testResult && (
            <div
              style={{
                marginTop: '12px',
                padding: '9px 12px',
                borderRadius: 'var(--radius-md)',
                fontSize: '12.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                backgroundColor: testResult.success ? 'var(--success-bg)' : 'var(--danger-bg)',
                color: testResult.success ? 'var(--success-text)' : 'var(--danger-text)',
                border: `1px solid ${testResult.success ? 'var(--success-border)' : 'var(--danger-border)'}`,
              }}
            >
              {testResult.success ? <Check size={14} /> : <AlertCircle size={14} />}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        {/* Confidence Threshold & Unit Defaults */}
        <div className="card" style={{ marginBottom: '18px' }}>
          <div className="card-header">
            <h3 className="card-title">
              <SlidersHorizontal size={15} />
              <span>Audit Threshold & Rating Defaults</span>
            </h3>
          </div>

          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <label className="form-label" style={{ margin: 0 }}>
                Manual Review Threshold
              </label>
              <span className="mono tabular-nums" style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {settings.confidence_threshold}%
              </span>
            </div>
            <input
              type="range"
              min="50"
              max="95"
              step="1"
              value={settings.confidence_threshold}
              onChange={(e) =>
                setSettings({ ...settings, confidence_threshold: parseFloat(e.target.value) })
              }
              style={{ width: '100%', accentColor: '#2563eb', cursor: 'pointer' }}
            />
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '4px' }}>
              Rate tiers below <strong className="mono tabular-nums">{settings.confidence_threshold}%</strong> confidence are flagged for manual verification during audit.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
            <div>
              <label className="form-label">Default Currency</label>
              <select
                value={settings.default_currency}
                onChange={(e) => setSettings({ ...settings, default_currency: e.target.value })}
                className="form-control"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="INR">INR (₹)</option>
                <option value="CAD">CAD (C$)</option>
              </select>
            </div>

            <div>
              <label className="form-label">Default Weight Unit</label>
              <select
                value={settings.default_weight_unit}
                onChange={(e) => setSettings({ ...settings, default_weight_unit: e.target.value })}
                className="form-control"
              >
                <option value="kg">Kilograms (kg)</option>
                <option value="lbs">Pounds (lbs)</option>
                <option value="ton">Metric Tons (ton)</option>
                <option value="cbm">Cubic Meters (cbm)</option>
              </select>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary">
            <Save size={14} />
            <span>Save Configuration</span>
          </button>
        </div>
      </form>
    </div>
  );
}
