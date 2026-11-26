import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';

export default function ConfidenceBadge({ score = 100, fieldConfidences = null }) {
  const [isOpen, setIsOpen] = useState(false);
  const numScore = Number(score) || 0;

  let badgeClass = 'confidence-high';
  let Icon = CheckCircle2;

  if (numScore < 70) {
    badgeClass = 'confidence-low';
    Icon = ShieldAlert;
  } else if (numScore < 85) {
    badgeClass = 'confidence-medium';
    Icon = AlertTriangle;
  }

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={(e) => {
          if (fieldConfidences) {
            e.stopPropagation();
            setIsOpen(!isOpen);
          }
        }}
        className={`confidence-badge ${badgeClass}`}
        style={{ cursor: fieldConfidences ? 'pointer' : 'default' }}
        title={
          fieldConfidences
            ? 'Inspect field-level confidence scores'
            : `Confidence: ${numScore.toFixed(1)}%`
        }
      >
        <Icon size={11} />
        <span>{numScore.toFixed(0)}%</span>
      </button>

      {isOpen && fieldConfidences && Object.keys(fieldConfidences).length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            bottom: '100%',
            left: '50%',
            transform: 'translateX(-50%)',
            marginBottom: '6px',
            backgroundColor: 'var(--bg-surface)',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 12px',
            boxShadow: 'var(--shadow-popover)',
            zIndex: 50,
            minWidth: '210px',
            fontSize: '12px',
            color: 'var(--text-primary)',
          }}
        >
          <div
            style={{
              fontWeight: 600,
              fontSize: '11px',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: 'var(--text-secondary)',
              borderBottom: '1px solid var(--border-color)',
              paddingBottom: '6px',
              marginBottom: '6px',
            }}
          >
            Field Confidence
          </div>
          {Object.entries(fieldConfidences).map(([fKey, fVal]) => (
            <div
              key={fKey}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '3px 0',
                gap: '12px',
              }}
            >
              <span style={{ color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                {fKey.replace(/_/g, ' ')}
              </span>
              <span
                className="mono tabular-nums"
                style={{
                  fontWeight: 600,
                  color:
                    fVal >= 85
                      ? 'var(--success-text)'
                      : fVal >= 70
                      ? 'var(--warning-text)'
                      : 'var(--danger-text)',
                }}
              >
                {Number(fVal).toFixed(0)}%
              </span>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="btn btn-outline btn-xs"
            style={{ marginTop: '8px', width: '100%' }}
          >
            Close
          </button>
        </div>
      )}
    </div>
  );
}
