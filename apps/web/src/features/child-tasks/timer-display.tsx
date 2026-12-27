'use client';

import { useEffect, useRef, useState } from 'react';
import { formatCountdown, remainingMs, timerMilestone, type Instant } from '@tarefitas/core';
import type { ChildTimer } from './types';

type Props = {
  readonly timer: ChildTimer;
  /** Relogio injetavel para testes; por padrao Date.now(). */
  readonly now?: () => number;
  readonly onExpire?: () => void;
};

/**
 * Contagem calculada por horarios (startedAt + accumulatedMs), nunca por ticks.
 * Nao deriva quando a aba fica em segundo plano. So anuncia marcos ao leitor de tela.
 */
export function TimerDisplay({ timer, now = Date.now, onExpire }: Props) {
  const [clock, setClock] = useState(() => now());
  const previous = useRef<number | null>(null);
  const expireRef = useRef(onExpire);
  const [announcement, setAnnouncement] = useState<string>('');

  useEffect(() => {
    expireRef.current = onExpire;
  }, [onExpire]);

  useEffect(() => {
    const id = window.setInterval(() => setClock(now()), 1000);
    return () => window.clearInterval(id);
  }, [now]);

  const timerForCore = {
    state: timer.state,
    limitMs: timer.limitMs,
    accumulatedMs: timer.accumulatedMs,
    startedAt: timer.startedAt ? (Date.parse(timer.startedAt) as Instant) : undefined,
  };
  const remaining = remainingMs(timerForCore, clock as Instant);

  useEffect(() => {
    const prev = previous.current;
    previous.current = remaining;
    if (prev === null) return;
    const milestone = timerMilestone(remaining, prev, timer.limitMs);
    if (milestone) setAnnouncement(milestone);
    if (remaining <= 0 && prev > 0) expireRef.current?.();
  }, [remaining, timer.limitMs]);

  return (
    <div>
      <p className="tf-child-timer" aria-label="Tempo restante">
        {formatCountdown(remaining)}
      </p>
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
