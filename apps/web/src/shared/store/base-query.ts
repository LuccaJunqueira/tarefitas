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

const DEFAULT_ERROR = 'Algo deu errado. Tente de novo.';

const FRIENDLY_BY_CODE: Record<string, string> = {
  '42501': 'Voce nao tem permissao para fazer isso nesta familia.',
  '23503': 'Este item nao pertence a esta familia.',
  '23505': 'Este registro ja existe. Atualize a lista e tente de novo.',
  '22P02': 'Dado invalido. Confira e tente de novo.',
  P0001: 'Nao foi possivel concluir. Confira os dados e tente de novo.',
  NOT_ALLOWED: 'Apenas o responsavel da familia pode fazer isso.',
  ROLE_NOT_ALLOWED: 'Apenas o responsavel da familia pode fazer isso.',
  FAMILY_MISMATCH: 'A crianca nao pertence a esta familia.',
  NO_SESSION: 'Sessao invalida. Entre de novo.',
};

const TECHNICAL_MESSAGE =
  /(relation|policy|schema|table|column|select |insert |update |delete |\brls\b|pg_|\bsql\b|detail:|hint:|stack|secret|service_role|token|family_id|child_id|[0-9a-f]{8}-|:)/i;

const EMPTY_TEXT = new Set(['undefined', 'null', '[object Object]']);

/** Converte qualquer erro (inclusive vazio) em texto; mantem mensagens curtas do banco. */
export function messageFromError(error: unknown): string {
  if (!error || typeof error !== 'object') return DEFAULT_ERROR;
  const maybe = error as { message?: unknown };
  if (typeof maybe.message === 'string' && maybe.message.trim() && !EMPTY_TEXT.has(maybe.message.trim())) {
    return maybe.message;
  }
  return DEFAULT_ERROR;
}

/**
 * Mensagem centralizada em linguagem simples para a interface.
 * Nunca expoe detalhe tecnico, token, id ou informacao de outra familia.
 */
export function friendlyMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return DEFAULT_ERROR;
  const maybe = error as { code?: unknown; message?: unknown };
  const code = typeof maybe.code === 'string' ? maybe.code : undefined;
  if (code && FRIENDLY_BY_CODE[code]) return FRIENDLY_BY_CODE[code];
  const raw = messageFromError(error);
  if (FRIENDLY_BY_CODE[raw]) return FRIENDLY_BY_CODE[raw];
  if (raw === DEFAULT_ERROR || TECHNICAL_MESSAGE.test(raw) || raw.length > 120) return DEFAULT_ERROR;
  return raw;
}
