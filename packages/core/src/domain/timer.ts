import { DomainError } from './errors.js';
import type { TaskDuration } from './duration.js';
import type { Instant } from './time.js';

export type TimerState = 'notStarted' | 'running' | 'paused';

/**
 * Relogio da tarefa. `expired` nao existe como estado: e calculado.
 *
 * Ao sair do app o timer pausa; ao retomar, `startedAt` vira o agora, entao o
 * tempo fora do app nao e cobrado.
 */
export type Timer = {
  readonly state: TimerState;
  readonly limitMs: number;
  readonly accumulatedMs: number;
  readonly startedAt?: Instant;
};

export function createTimer(limitMs: TaskDuration): Timer {
  return Object.freeze({
    state: 'notStarted' as const,
    limitMs,
    accumulatedMs: 0,
  });
}

export function startTimer(timer: Timer, at: Instant): Timer {
  if (timer.state === 'running') {
    throw new DomainError('TIMER_ALREADY_RUNNING', 'O timer ja esta rodando.');
  }

  return Object.freeze({
    state: 'running' as const,
    limitMs: timer.limitMs,
    accumulatedMs: timer.accumulatedMs,
    startedAt: at,
  });
}

export function resumeTimer(timer: Timer, at: Instant): Timer {
  if (timer.state !== 'paused') {
    throw new DomainError('TIMER_NOT_PAUSED', 'So e possivel retomar um timer pausado.');
  }

  return startTimer(timer, at);
}

export function pauseTimer(timer: Timer, at: Instant): Timer {
  if (timer.state !== 'running' || timer.startedAt === undefined) {
    throw new DomainError('TIMER_NOT_RUNNING', 'So e possivel pausar um timer em execucao.');
  }

  const elapsed = Math.max(0, at - timer.startedAt);

  return Object.freeze({
    state: 'paused' as const,
    limitMs: timer.limitMs,
    accumulatedMs: timer.accumulatedMs + elapsed,
  });
}

export function elapsedMs(timer: Timer, now: Instant): number {
  const running = timer.state === 'running' && timer.startedAt !== undefined;
  const current = running ? Math.max(0, now - (timer.startedAt as number)) : 0;
  return timer.accumulatedMs + current;
}

export function remainingMs(timer: Timer, now: Instant): number {
  return Math.max(0, timer.limitMs - elapsedMs(timer, now));
}

export function isExpired(timer: Timer, now: Instant): boolean {
  return elapsedMs(timer, now) >= timer.limitMs;
}

export function grantMoreTime(timer: Timer, extraMs: number): Timer {
  if (!Number.isInteger(extraMs) || extraMs <= 0) {
    throw new DomainError('INVALID_EXTRA_TIME', 'Tempo extra precisa ser um inteiro positivo.');
  }

  return Object.freeze({
    ...timer,
    limitMs: timer.limitMs + extraMs,
  });
}
