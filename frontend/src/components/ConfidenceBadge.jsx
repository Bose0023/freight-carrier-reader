import React, { useState } from 'react';
import { AlertTriangle, CheckCircle, ShieldAlert } from 'lucide-react';

export default function ConfidenceBadge({ score = 100, fieldConfidences = null, showDetails = false }) {
  const [isOpen, setIsOpen] = useState(false);
  const numScore = Number(score) || 0;

  let badgeClass = 'confidence-high';
  let Icon = CheckCircle;
  let label = 'High';

  if (numScore < 70) {
    badgeClass = 'confidence-low';
    Icon = ShieldAlert;
    label = 'Low';
  } else if (numScore < 85) {
    badgeClass = 'confidence-medium';
    Icon = AlertTriangle;
    label = 'Review';
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`confidence-badge ${badgeClass}`}
        style={{ cursor: fieldConfidences ? 'pointer' : 'default', border: 'none' }}
        title={fieldConfidences ? "Click to view confidence details" : `Extraction Confidence: ${numScore.toFixed(1)}%`}
      >
        <Icon size={12} />
        <span>{numScore.toFixed(0)}%</span>
      </button>

      {isOpen && fieldConfidences && Object.keys(fieldConfidences).length > 0 && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: '8px',
            background: '#0f172a',
            border: '1px solid rgba(255, 255, 255, 0.15)',
            borderRadius: '8px',
            padding: '10px 14px',
            boxShadow: '0 10px 25px rgba(0, 0, 0, 0.5)',
            zIndex: 50,
            minWidth: '200px',
            fontSize: '0.8rem',
            color: '#f8fafc',
          }}
        >
          <div style={{ fontWeight: 600, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '6px', marginBottom: '6px' }}>
            Field Confidence Breakdown
          </div>
          {Object.entries(fieldConfidences).map(([fKey, fVal]) => (
            <div key={fKey} style={{ display: 'flex', justifyContent: 'space-between', margin: '4px 0' }}>
              <span style={{ color: '#94a3b8', textTransform: 'capitalize' }}>{fKey.replace(/_/g, ' ')}:</span>
              <span style={{ fontWeight: 600, color: fVal >= 85 ? '#34d399' : fVal >= 70 ? '#fbbf24' : '#f87171' }}>
                {Number(fVal).toFixed(0)}%
              </span>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            style={{
              marginTop: '8px',
              width: '100%',
              background: '#1e293b',
              border: 'none',
              borderRadius: '4px',
              color: '#94a3b8',
              padding: '3px 0',
              cursor: 'pointer',
              fontSize: '0.75rem',
            }}
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
