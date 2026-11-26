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
      border: 'rgba(16, 185, 129, 0.4)',
    },
    error: {
      icon: AlertCircle,
      color: '#ef4444',
      border: 'rgba(239, 68, 68, 0.4)',
    },
    info: {
      icon: Info,
      color: '#38bdf8',
      border: 'rgba(56, 189, 248, 0.4)',
    },
  };

  const current = config[type] || config.info;
  const Icon = current.icon;

  return (
    <div
      className="toast"
      style={{
        borderLeft: `4px solid ${current.color}`,
        borderColor: current.border,
      }}
    >
      <Icon size={18} color={current.color} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1 }}>{message}</span>
      <button
        type="button"
        onClick={onClose}
        style={{
          background: 'none',
          border: 'none',
          color: '#94a3b8',
          cursor: 'pointer',
          padding: '2px',
        }}
      >
        <X size={14} />
      </button>
    </div>
  );
}
