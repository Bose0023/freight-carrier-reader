import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Sparkles, 
  Key, 
  Sliders, 
  ShieldCheck, 
  Save, 
  Check, 
  AlertCircle,
  RefreshCw,
  Cpu
} from 'lucide-react';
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
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setLoading(true);
      const data = await api.getSettings();
      setSettings(data);
    } catch (err) {
      onNotify(`Failed to load settings: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await api.updateSettings(settings);
      onNotify('Settings saved successfully!', 'success');
    } catch (err) {
      onNotify(`Failed to save settings: ${err.message}`, 'error');
    }
  };

  const handleTestConnection = async (providerName) => {
    const key = providerName === 'gemini' ? settings.gemini_api_key : settings.openai_api_key;
    if (providerName !== 'heuristic' && !key) {
      onNotify(`Please provide an API key for ${providerName.toUpperCase()} first`, 'error');
      return;
    }

    setTestingConnection(true);
    setTestResult(null);

    try {
      const res = await api.testConnection(providerName, key);
      setTestResult(res);
      if (res.success) {
        onNotify(res.message, 'success');
      } else {
        onNotify(res.message, 'error');
      }
    } catch (err) {
      setTestResult({ success: false, message: err.message });
      onNotify(err.message, 'error');
    } finally {
      setTestingConnection(false);
    }
  };

  if (loading) {
    return (
      <div className="page-content" style={{ textAlign: 'center', padding: '80px 0' }}>
        <RefreshCw size={32} className="animate-spin" style={{ color: '#38bdf8', animation: 'spin 1s linear infinite' }} />
        <p style={{ marginTop: '12px', color: '#94a3b8' }}>Loading settings...</p>
      </div>
    );
  }

  return (
    <div className="page-content" style={{ maxWidth: '850px' }}>
      <div style={{ marginBottom: '28px' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '6px' }}>AI & Extraction Settings</h2>
        <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>
          Configure document parsing providers, AI models, review thresholds, and logistics defaults.
        </p>
      </div>

      <form onSubmit={handleSave}>
        {/* Provider Selection Card */}
        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header">
            <h3 className="card-title">
              <Cpu size={18} color="#38bdf8" />
              <span>AI Provider & Extraction Architecture</span>
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', marginBottom: '20px' }}>
            <div
              onClick={() => setSettings({ ...settings, ai_provider: 'heuristic' })}
              style={{
                border: settings.ai_provider === 'heuristic' ? '2px solid #0284c7' : '1px solid rgba(255,255,255,0.08)',
                background: settings.ai_provider === 'heuristic' ? 'rgba(2,132,199,0.1)' : 'rgba(255,255,255,0.02)',
                borderRadius: '10px',
                padding: '16px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontWeight: 700, color: '#f8fafc' }}>Intelligent Parser</span>
                <span style={{ fontSize: '0.72rem', background: 'rgba(16,185,129,0.2)', color: '#34d399', padding: '2px 6px', borderRadius: '4px' }}>BUILT-IN</span>
              </div>
              <p style={{ fontSize: '0.78rem', color: '#94a3b8', lineHeight: 1.4 }}>
                Domain-trained table matrix parser. Fast, deterministic, and requires 0 external API keys.
              </p>
            </div>

            <div
              onClick={() => setSettings({ ...settings, ai_provider: 'gemini' })}
              style={{
                border: settings.ai_provider === 'gemini' ? '2px solid #0284c7' : '1px solid rgba(255,255,255,0.08)',
                background: settings.ai_provider === 'gemini' ? 'rgba(2,132,199,0.1)' : 'rgba(255,255,255,0.02)',
                borderRadius: '10px',
                padding: '16px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontWeight: 700, color: '#f8fafc' }}>Google Gemini</span>
                <span style={{ fontSize: '0.72rem', background: 'rgba(56,189,248,0.2)', color: '#38bdf8', padding: '2px 6px', borderRadius: '4px' }}>LLM</span>
              </div>
              <p style={{ fontSize: '0.78rem', color: '#94a3b8', lineHeight: 1.4 }}>
                Powered by Gemini 1.5 Flash for nuanced multi-modal reasoning on complex unstructured layouts.
              </p>
            </div>

            <div
              onClick={() => setSettings({ ...settings, ai_provider: 'openai' })}
              style={{
                border: settings.ai_provider === 'openai' ? '2px solid #0284c7' : '1px solid rgba(255,255,255,0.08)',
                background: settings.ai_provider === 'openai' ? 'rgba(2,132,199,0.1)' : 'rgba(255,255,255,0.02)',
                borderRadius: '10px',
                padding: '16px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontWeight: 700, color: '#f8fafc' }}>OpenAI GPT</span>
                <span style={{ fontSize: '0.72rem', background: 'rgba(168,85,247,0.2)', color: '#c084fc', padding: '2px 6px', borderRadius: '4px' }}>LLM</span>
              </div>
              <p style={{ fontSize: '0.78rem', color: '#94a3b8', lineHeight: 1.4 }}>
                Powered by GPT-4o-mini with structured JSON mode.
              </p>
            </div>
          </div>

          {/* API Key Inputs */}
          {settings.ai_provider === 'gemini' && (
            <div style={{ background: '#0b1120', padding: '16px', borderRadius: '8px', border: '1px solid rgba(56,189,248,0.2)', marginBottom: '14px' }}>
              <label className="form-label">Google Gemini API Key</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type={showKey ? 'text' : 'password'}
                  value={settings.gemini_api_key}
                  onChange={(e) => setSettings({ ...settings, gemini_api_key: e.target.value })}
                  placeholder="AIzaSy..."
                  className="form-control"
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
            <div style={{ background: '#0b1120', padding: '16px', borderRadius: '8px', border: '1px solid rgba(168,85,247,0.2)', marginBottom: '14px' }}>
              <label className="form-label">OpenAI API Key</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type={showKey ? 'text' : 'password'}
                  value={settings.openai_api_key}
                  onChange={(e) => setSettings({ ...settings, openai_api_key: e.target.value })}
                  placeholder="sk-..."
                  className="form-control"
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
                marginTop: '10px',
                padding: '10px 14px',
                borderRadius: '6px',
                fontSize: '0.82rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                background: testResult.success ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                color: testResult.success ? '#34d399' : '#f87171',
                border: `1px solid ${testResult.success ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
              }}
            >
              {testResult.success ? <Check size={14} /> : <AlertCircle size={14} />}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        {/* Confidence Threshold & Review Controls */}
        <div className="card" style={{ marginBottom: '24px' }}>
          <div className="card-header">
            <h3 className="card-title">
              <Sliders size={18} color="#f59e0b" />
              <span>Confidence Scoring & Review Flagging</span>
            </h3>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
              <label className="form-label" style={{ margin: 0 }}>Review Threshold Flag</label>
              <span style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', color: '#fbbf24', fontSize: '1rem' }}>
                {settings.confidence_threshold}%
              </span>
            </div>
            <input
              type="range"
              min="50"
              max="95"
              step="1"
              value={settings.confidence_threshold}
              onChange={(e) => setSettings({ ...settings, confidence_threshold: parseFloat(e.target.value) })}
              style={{ width: '100%', accentColor: '#0284c7', cursor: 'pointer' }}
            />
            <p style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '6px' }}>
              Extracted fields or rate tiers with confidence lower than <strong>{settings.confidence_threshold}%</strong> will be highlighted in amber/red and flagged for manual verification.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            <div>
              <label className="form-label">Default Rate Currency</label>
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

        {/* Save Button */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button type="submit" className="btn btn-primary" style={{ padding: '10px 24px' }}>
            <Save size={16} />
            <span>Save Configuration</span>
          </button>
        </div>
      </form>
    </div>
  );
}
