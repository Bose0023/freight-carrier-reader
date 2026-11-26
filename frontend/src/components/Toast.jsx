import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function Toast({ message, type = 'info', onClose, duration = 4000 }) {
  useEffect(() => {
    if (!duration) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [duration, onClose]);

  const config = {
    success: {
      icon: CheckCircle2,
      color: '#10b981',
    },
    error: {
      icon: AlertCircle,
      color: '#ef4444',
    },
    warning: {
      icon: AlertCircle,
      color: '#f59e0b',
    },
    info: {
      icon: Info,
      color: '#2563eb',
    },
  };

  const current = config[type] || config.info;
  const Icon = current.icon;

  return (
    <div
      className="toast"
      style={{
        borderLeft: `3px solid ${current.color}`,
      }}
    >
      <Icon size={16} color={current.color} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, fontSize: '12.5px', lineHeight: 1.4 }}>{message}</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Dismiss notification"
        style={{
          background: 'none',
          border: 'none',
          color: 'var(--text-muted)',
          cursor: 'pointer',
          padding: '2px',
          display: 'inline-flex',
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}
