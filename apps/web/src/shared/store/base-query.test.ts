import { friendlyMessage, messageFromError, supabaseBaseQuery } from './base-query';

describe('feedback e erros centralizados', () => {
  it('nunca devolve undefined para Result vazio', () => {
    for (const empty of [null, undefined, {}, { message: '' }, { message: '   ' }, { message: 'undefined' }]) {
      expect(messageFromError(empty)).toBe('Algo deu errado. Tente de novo.');
      expect(friendlyMessage(empty)).toBe('Algo deu errado. Tente de novo.');
    }
  });

  it('traduz codigos de permissao e familia sem revelar detalhe tecnico', () => {
    expect(friendlyMessage({ code: '42501', message: 'permission denied for table children' }))
      .toBe('Voce nao tem permissao para fazer isso nesta familia.');
    expect(friendlyMessage({ code: 'FAMILY_MISMATCH', message: 'family_id xyz' }))
      .toBe('A crianca nao pertence a esta familia.');
  });

  it('esconde mensagens tecnicas, tokens e ids de outra familia', () => {
    const technical = [
      'new row violates row-level security policy for table "occurrences"',
      'relation "private.step_answer_keys" does not exist',
      'invalid input syntax for type uuid: "12345678-1234-1234-1234-123456789abc"',
      'detail: another family child_id=abc',
      'sb_publishable_secret_value',
    ];
    for (const message of technical) {
      expect(friendlyMessage({ message })).toBe('Algo deu errado. Tente de novo.');
    }
  });

  it('preserva mensagens curtas e simples do banco', () => {
    expect(friendlyMessage({ message: 'sem permissao' })).toBe('sem permissao');
    expect(friendlyMessage({ message: 'offline' })).toBe('offline');
  });

  it('nao contem texto de punicao nas mensagens', () => {
    expect(messageFromError(null)).not.toMatch(/perdeu|puni|desconta/i);
    expect(friendlyMessage({ code: '42501' })).not.toMatch(/perdeu|puni|desconta/i);
  });

  it('supabaseBaseQuery produz texto mesmo quando a consulta lanca', async () => {
    const api = {} as never;
    const result = await supabaseBaseQuery({ query: async () => { throw new Error('boom'); } }, api, {});
    expect(result).toEqual({ error: { message: 'boom' } });
    const empty = await supabaseBaseQuery(
      { query: async () => ({ data: null, error: { message: '' } }) },
      api,
      {},
    );
    expect('error' in empty && empty.error?.message).toBe('Nao foi possivel concluir a acao.');
  });
});
