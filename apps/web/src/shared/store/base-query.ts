import type { BaseQueryFn } from '@reduxjs/toolkit/query';

export type SupabaseQueryError = {
  message: string;
  code?: string;
};

type SupabaseQuery<T> = () => PromiseLike<
  { data: T; error: null } | { data: T | null; error: { message: string; code?: string } | null }
>;

export const supabaseBaseQuery: BaseQueryFn<
  { query: SupabaseQuery<unknown> },
  unknown,
  SupabaseQueryError
> = async ({ query }) => {
  try {
    const result = await query();
    if (result.error) {
      return {
        error: {
          message: result.error.message || 'Nao foi possivel concluir a acao.',
          code: result.error.code,
        },
      };
    }
    return { data: result.data };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Nao foi possivel concluir a acao.';
    return { error: { message } };
  }
};

export function messageFromError(error: unknown): string {
  if (!error || typeof error !== 'object') return 'Algo deu errado. Tente de novo.';
  const maybe = error as { message?: unknown };
  if (typeof maybe.message === 'string' && maybe.message.trim()) return maybe.message;
  return 'Algo deu errado. Tente de novo.';
}
