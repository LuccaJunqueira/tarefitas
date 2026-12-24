// Sem hoisting de `jest.mock` no transformer do projeto: registrar antes dos imports.
jest.mock('@/shared/supabase/browser', () => ({
  createClient: () => ({
    from: (table: string) => queries[table],
    rpc: (name: string, args?: unknown) => {
      rpcCalls.push({ name, args });
      return Promise.resolve(rpcs[name]);
    },
  }),
}));

import { makeStore } from '@/shared/store/store';
import { childrenApi } from './api';

type Result = { data: unknown; error: { message: string } | null };

class FakeQuery {
  readonly calls: unknown[][] = [];
  constructor(private readonly result: Result) {}
  select(...args: unknown[]) { this.calls.push(['select', ...args]); return this; }
  eq(...args: unknown[]) { this.calls.push(['eq', ...args]); return this; }
  is(...args: unknown[]) { this.calls.push(['is', ...args]); return this; }
  order(...args: unknown[]) { this.calls.push(['order', ...args]); return this; }
  limit(...args: unknown[]) { this.calls.push(['limit', ...args]); return this; }
  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return Promise.resolve(this.result).then(onfulfilled, onrejected);
  }
}

const queries: Record<string, FakeQuery> = {};
const rpcs: Record<string, Result> = {};
const rpcCalls: { name: string; args?: unknown }[] = [];

function childrenQuery(): FakeQuery {
  const fake = queries.children;
  if (!fake) throw new Error('consulta children nao configurada');
  return fake;
}

beforeEach(() => {
  for (const key of Object.keys(queries)) delete queries[key];
  for (const key of Object.keys(rpcs)) delete rpcs[key];
  rpcCalls.length = 0;
  queries.children = new FakeQuery({ data: [{ id: 'demo-1' }], error: null });
});

describe('childrenApi (exemplos)', () => {
  it('lista somente criancas reais, mantendo arquivadas para restaurar', async () => {
    const store = makeStore();
    queries.children = new FakeQuery({ data: [], error: null });
    await store.dispatch(childrenApi.endpoints.listChildren.initiate());
    expect(childrenQuery().calls).toContainEqual(['select', 'id, display_name, avatar_key, archived_at, created_at, is_demo']);
    expect(childrenQuery().calls).toContainEqual(['eq', 'is_demo', false]);
    expect(childrenQuery().calls.some((call) => call[0] === 'is' && call[1] === 'archived_at')).toBe(false);
  });

  it('detecta exemplos ativos por RLS sem enviar id de familia', async () => {
    const store = makeStore();
    await store.dispatch(childrenApi.endpoints.hasActiveDemoSeed.initiate());
    expect(childrenQuery().calls).toEqual([
      ['select', 'id'],
      ['eq', 'is_demo', true],
      ['is', 'archived_at', null],
      ['limit', 1],
    ]);
  });

  it('carrega exemplos sem argumento e invalida o estado de exemplo', async () => {
    const store = makeStore();
    await store.dispatch(childrenApi.endpoints.hasActiveDemoSeed.initiate());
    expect(childrenQuery().calls).toHaveLength(4);

    rpcs.load_demo_seed = { data: { ok: true, seeded: true }, error: null };
    await store.dispatch(childrenApi.endpoints.loadDemoSeed.initiate());
    expect(rpcCalls).toEqual([{ name: 'load_demo_seed', args: undefined }]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(childrenQuery().calls.length).toBeGreaterThan(4);
  });

  it('limpa exemplos sem argumento e sem DELETE', async () => {
    const store = makeStore();
    rpcs.clear_demo_seed = { data: { ok: true, cleared: true }, error: null };
    const result = await store.dispatch(childrenApi.endpoints.clearDemoSeed.initiate());
    expect(result.data).toEqual({ ok: true, cleared: true });
    expect(rpcCalls).toEqual([{ name: 'clear_demo_seed', args: undefined }]);
  });

  it('traduz erro de permissao para estado de erro sem vazar dado de outra familia', async () => {
    const store = makeStore();
    rpcs.load_demo_seed = { data: null, error: { message: 'operacao nao permitida' } };
    const result = await store.dispatch(childrenApi.endpoints.loadDemoSeed.initiate());
    expect(result.error).toEqual({ message: 'operacao nao permitida' });
    expect(rpcCalls).toEqual([{ name: 'load_demo_seed', args: undefined }]);
  });
});
