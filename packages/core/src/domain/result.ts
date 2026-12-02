import type { DomainError } from './errors.js';

/**
 * Resultado explicito: erro de regra e parte do contrato, nao excecao.
 */
export type Result<T, E = DomainError> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: E };

export function ok<T>(value: T): Result<T, never> {
  return { ok: true, value };
}

export function err<E>(error: E): Result<never, E> {
  return { ok: false, error };
}

export function isOk<T, E>(result: Result<T, E>): result is { ok: true; value: T } {
  return result.ok;
}

export function isErr<T, E>(result: Result<T, E>): result is { ok: false; error: E } {
  return !result.ok;
}

/**
 * Converte um valor ou erro lancado em `Result`.
 *
 * Usado pelos casos de uso para que nenhuma `DomainError` escape como excecao.
 */
export function attempt<T>(operation: () => T): Result<T> {
  try {
    return ok(operation());
  } catch (error) {
    if (error instanceof Error && 'code' in error) {
      return err(error as DomainError);
    }
    throw error;
  }
}

export function unwrapOrThrow<T>(result: Result<T>): T {
  if (result.ok) {
    return result.value;
  }
  throw result.error;
}
