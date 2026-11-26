import { useEffect } from 'react';
import type { ToastItem } from '../hooks/useAlertWatcher';

function Toast({ toast, onDismiss, onOpen }: { toast: ToastItem; onDismiss: (id: number) => void; onOpen: () => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), 12000);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div
      className={`toast ${toast.severity}`}
      role="alert"
      onClick={() => {
        onDismiss(toast.id);
        onOpen();
      }}
    >
      <button
        type="button"
        aria-label="Fechar"
        onClick={(event) => {
          event.stopPropagation();
          onDismiss(toast.id);
        }}
      >
        ×
      </button>
      <strong>{toast.title}</strong>
      <span>{toast.message}</span>
    </div>
  );
}

export default function ToastStack({
  toasts,
  onDismiss,
  onOpen
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
  onOpen: () => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack">
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} onOpen={onOpen} />
      ))}
    </div>
  );
}
