import React, { useState, useEffect } from 'react';
import { Loader2, CheckCircle, Sparkles, AlertTriangle } from 'lucide-react';

export default function ExtractionProgressModal({ isOpen, filename, currentStep = 1, error = null, onClose }) {
  if (!isOpen) return null;

  const steps = [
    { num: 1, title: 'Document Ingestion & Parsing', desc: 'Extracting text and tables from file format' },
    { num: 2, title: 'Carrier & Surcharges Recognition', desc: 'Detecting carrier, service mode, currency, FSC, handling fees' },
    { num: 3, title: 'Rate Matrix Reconstruction', desc: 'Mapping origins, destinations, weight tiers & base rates' },
    { num: 4, title: 'AI Confidence & Flagging', desc: 'Calculating field confidence & flagging low-confidence values' },
  ];

  return (
    <div className="modal-overlay">
      <div className="modal-card" style={{ maxWidth: '520px' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'rgba(2,132,199,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#38bdf8' }}>
              <Sparkles size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Extracting Rate Card</h3>
              <p style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{filename}</p>
            </div>
          </div>
        </div>

        <div className="modal-body" style={{ padding: '24px' }}>
          {error ? (
            <div style={{ textAlign: 'center', padding: '20px 0' }}>
              <div style={{ width: '54px', height: '54px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', margin: '0 auto 16px' }}>
                <AlertTriangle size={28} />
              </div>
              <h4 style={{ color: '#f87171', marginBottom: '8px' }}>Extraction Failed</h4>
              <p style={{ fontSize: '0.85rem', color: '#94a3b8' }}>{error}</p>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ marginTop: '20px' }}
                onClick={onClose}
              >
                Close
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {steps.map((s) => {
                const isDone = currentStep > s.num;
                const isCurrent = currentStep === s.num;
                return (
                  <div
                    key={s.num}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '14px',
                      opacity: isDone || isCurrent ? 1 : 0.4,
                      transition: 'all 0.3s ease',
                    }}
                  >
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        background: isDone
                          ? '#10b981'
                          : isCurrent
                          ? '#0284c7'
                          : 'rgba(255,255,255,0.06)',
                        color: '#fff',
                      }}
                    >
                      {isDone ? (
                        <CheckCircle size={16} />
                      ) : isCurrent ? (
                        <Loader2 size={16} className="animate-spin" style={{ animation: 'spin 1s linear infinite' }} />
                      ) : (
                        <span style={{ fontSize: '0.78rem', fontWeight: 600 }}>{s.num}</span>
                      )}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: isCurrent ? '#38bdf8' : '#f8fafc' }}>
                        {s.title}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginTop: '2px' }}>
                        {s.desc}
                      </div>
                    </div>
                  </div>
                );
              })}

              <div style={{ marginTop: '12px', background: 'rgba(255,255,255,0.04)', borderRadius: '8px', height: '6px', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                    width: `${Math.min(100, (currentStep / 4) * 100)}%`,
                    transition: 'width 0.4s ease',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
