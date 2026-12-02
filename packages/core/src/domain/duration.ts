import { DomainError } from './errors.js';

export const MIN_DURATION_MS = 10_000;
export const MAX_DURATION_MS = 2 * 60 * 60 * 1000;

/** Duracao de tarefa: de 10 segundos a 2 horas. */
export type TaskDuration = number & { readonly __brand: 'TaskDuration' };

export function durationMs(value: number): TaskDuration {
  if (!Number.isInteger(value) || value < MIN_DURATION_MS || value > MAX_DURATION_MS) {
    throw new DomainError(
      'INVALID_DURATION',
      `Duracao precisa ficar entre ${MIN_DURATION_MS} e ${MAX_DURATION_MS} ms.`,
    );
  }

  return value as TaskDuration;
}
