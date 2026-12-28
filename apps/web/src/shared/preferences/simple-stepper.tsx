'use client';

import { useState, type ReactNode } from 'react';
import { useSimpleMode } from './complexity';

/**
 * Modo simples e estrutural: uma etapa/cartao por tela, com navegacao explicita.
 * No modo padrao renderiza todos os passos como antes (nenhuma informacao some).
 */
export function SimpleStepper({
  steps,
  labels,
  nextLabel = 'Proxima',
  backLabel = 'Anterior',
  className,
}: {
  readonly steps: readonly ReactNode[];
  readonly labels: readonly string[];
  readonly nextLabel?: string;
  readonly backLabel?: string;
  readonly className?: string;
}) {
  const simple = useSimpleMode();
  const [index, setIndex] = useState(0);
  if (!simple) return <>{steps}</>;

  const current = Math.min(Math.max(index, 0), Math.max(steps.length - 1, 0));
  return (
    <div className={className} data-simple-stepper="true">
      {steps.length > 0 ? (
        <>
          <p className="tf-simple-status" role="status" aria-live="polite">
            {current + 1} de {steps.length}: {labels[current]}
          </p>
          {steps[current]}
          <div className="tf-simple-nav">
            <button
              type="button"
              className="tf-simple-btn tf-simple-btn--soft"
              disabled={current === 0}
              onClick={() => setIndex(current - 1)}
            >
              {backLabel}
            </button>
            <button
              type="button"
              className="tf-simple-btn"
              disabled={current >= steps.length - 1}
              onClick={() => setIndex(current + 1)}
            >
              {nextLabel}
            </button>
          </div>
        </>
      ) : (
        <p role="status">Nada por aqui agora.</p>
      )}
    </div>
  );
}
