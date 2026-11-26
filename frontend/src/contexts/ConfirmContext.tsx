import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  /** 'danger' (padrão) pinta o botão de confirmar de vermelho; 'info' é só um aviso. */
  tone?: 'danger' | 'info';
  /** Esconde o botão de cancelar (usado para avisos com um único OK). */
  hideCancel?: boolean;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

// Sem o provider (ex.: em testes isolados) cai no diálogo do navegador, para nada quebrar.
const fallback: ConfirmFn = async ({ message }) => window.confirm(message);
const ConfirmContext = createContext<ConfirmFn>(fallback);

export function useConfirm(): ConfirmFn {
  return useContext(ConfirmContext);
}

interface Pending extends ConfirmOptions {
  resolve: (value: boolean) => void;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  const ask = useCallback<ConfirmFn>(
    (options) => new Promise<boolean>((resolve) => setPending({ ...options, resolve })),
    []
  );

  function close(result: boolean) {
    pending?.resolve(result);
    setPending(null);
  }

  useEffect(() => {
    if (!pending) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        pending.resolve(false);
        setPending(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pending]);

  const tone = pending?.tone ?? 'danger';

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {pending && (
        <div className="modal-overlay" onClick={() => close(false)}>
          <div
            className="modal-box confirm-box"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-title"
            aria-describedby="confirm-message"
            onClick={(e) => e.stopPropagation()}
          >
            <span className={`confirm-icon ${tone}`} aria-hidden="true">
              {tone === 'danger' ? <AlertTriangle size={22} /> : <CheckCircle2 size={22} />}
            </span>
            <h2 id="confirm-title">{pending.title ?? (tone === 'danger' ? 'Confirmar ação' : 'Aviso')}</h2>
            <p id="confirm-message">{pending.message}</p>
            <div className="confirm-actions">
              {!pending.hideCancel && (
                <button type="button" onClick={() => close(false)}>
                  {pending.cancelText ?? 'Cancelar'}
                </button>
              )}
              <button
                type="button"
                ref={confirmRef}
                className={tone === 'danger' ? 'danger-btn' : 'primary'}
                onClick={() => close(true)}
              >
                {pending.confirmText ?? (tone === 'danger' ? 'Excluir' : 'OK')}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}
