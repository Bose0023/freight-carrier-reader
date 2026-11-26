import React from 'react';
import { Loader2, CheckCircle2, AlertTriangle, FileText } from 'lucide-react';

export default function ExtractionProgressModal({
  isOpen,
  filename,
  currentStep = 1,
  error = null,
  onClose,
}) {
  if (!isOpen) return null;

  const steps = [
    { num: 1, code: '01', title: 'File Queued', desc: 'Validating file header, MIME type, and buffer integrity' },
    { num: 2, code: '02', title: 'Text / OCR Extraction', desc: 'Reading tabular cells, PDF text streams, or OCR blocks' },
    { num: 3, code: '03', title: 'Schema Mapping', desc: 'Normalizing lanes, weight break slabs, surcharges, and currency' },
    { num: 4, code: '04', title: 'Validation', desc: 'Computing field confidence scores and flagging review rows' },
  ];

  return (
    <div className="modal-overlay">
      <div className="modal-card" style={{ maxWidth: '480px' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '30px',
                height: '30px',
                borderRadius: 'var(--radius-md)',
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-primary)',
                flexShrink: 0,
              }}
            >
              <FileText size={15} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h3 style={{ fontSize: '14px', fontWeight: 600, margin: 0 }}>
                Rate Card Extraction Pipeline
              </h3>
              <p
                className="mono"
                style={{
                  fontSize: '11.5px',
                  color: 'var(--text-muted)',
                  marginTop: '2px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {filename}
              </p>
            </div>
          </div>
        </div>

        <div className="modal-body">
          {error ? (
            <div style={{ padding: '12px 0', textAlign: 'center' }}>
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: 'var(--radius-md)',
                  backgroundColor: 'var(--danger-bg)',
                  border: '1px solid var(--danger-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--danger-text)',
                  margin: '0 auto 12px',
                }}
              >
                <AlertTriangle size={20} />
              </div>
              <h4 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '6px' }}>
                Extraction Failed
              </h4>
              <p style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
                {error}
              </p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                Dismiss
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {steps.map((s) => {
                const isDone = currentStep > s.num;
                const isCurrent = currentStep === s.num;
                return (
                  <div
                    key={s.num}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '12px',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: `1px solid ${isCurrent ? 'var(--accent-border)' : 'var(--border-color)'}`,
                      backgroundColor: isCurrent ? 'var(--accent-bg)' : 'var(--bg-canvas)',
                      opacity: isDone || isCurrent ? 1 : 0.55,
                    }}
                  >
                    <div
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: 'var(--radius-sm)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        backgroundColor: isDone
                          ? 'var(--success-bg)'
                          : isCurrent
                          ? 'var(--accent)'
                          : 'var(--bg-surface)',
                        border: `1px solid ${
                          isDone
                            ? 'var(--success-border)'
                            : isCurrent
                            ? 'var(--accent)'
                            : 'var(--border-color)'
                        }`,
                        color: isDone
                          ? 'var(--success-text)'
                          : isCurrent
                          ? '#ffffff'
                          : 'var(--text-muted)',
                      }}
                    >
                      {isDone ? (
                        <CheckCircle2 size={14} />
                      ) : isCurrent ? (
                        <Loader2 size={14} className="spin-animation" />
                      ) : (
                        <span className="mono" style={{ fontSize: '10.5px', fontWeight: 600 }}>
                          {s.code}
                        </span>
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '13px',
                          fontWeight: 600,
                          color: isCurrent ? 'var(--accent)' : 'var(--text-primary)',
                        }}
                      >
                        {s.title}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {s.desc}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div
                style={{
                  marginTop: '4px',
                  backgroundColor: 'var(--bg-subtle)',
                  borderRadius: 'var(--radius-xs)',
                  height: '4px',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    backgroundColor: 'var(--accent)',
                    width: `${Math.min(100, (currentStep / 4) * 100)}%`,
                    transition: 'width 0.3s ease',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
