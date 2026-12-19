import type { ReactNode } from 'react';
import { X } from 'lucide-react';

export type ToastTone = 'info' | 'success' | 'error';

export type ToastItem = {
  id: string;
  message: ReactNode;
  tone?: ToastTone;
};

export type ToastRegionProps = {
  items: ToastItem[];
  onDismiss?: (id: string) => void;
  label?: string;
};

export function ToastRegion({ items, onDismiss, label = 'Avisos' }: ToastRegionProps) {
  return (
    <div className="tf-toast-region" aria-live="polite" aria-relevant="additions" aria-label={label}>
      {items.map((item) => {
        const tone = item.tone ?? 'info';
        return (
          <div key={item.id} className={['tf-toast', `tf-toast--${tone}`].join(' ')} role="status">
            <p className="tf-toast__msg">{item.message}</p>
            {onDismiss ? (
              <button type="button" className="tf-toast__close" aria-label="Fechar aviso" onClick={() => onDismiss(item.id)}>
                <X size={18} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
