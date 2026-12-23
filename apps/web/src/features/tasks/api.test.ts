import { messageFromError } from '@/shared/store/base-query';
import {
  QUEUE_EVENT_COLUMNS,
  QUEUE_OCCURRENCE_COLUMNS,
  QUEUE_STEP_COLUMNS,
  encodeQueueCursor,
} from './adapters';
import { QUEUE_INVALIDATION_TAGS, QUEUE_PAGE_SIZE, loadQueuePage, tasksApi } from './api';

type Call = { name: string; args: unknown[] };
type Result = { data: unknown; error: { message: string; code?: string } | null };

class FakeQuery {
  readonly calls: Call[] = [];
  constructor(private readonly result: Result) {}

  private record(name: string, ...args: unknown[]) {
    this.calls.push({ name, args });
    return this;
  }

  select(...args: unknown[]) { return this.record('select', ...args); }
  eq(...args: unknown[]) { return this.record('eq', ...args); }
  or(...args: unknown[]) { return this.record('or', ...args); }
  is(...args: unknown[]) { return this.record('is', ...args); }
  gt(...args: unknown[]) { return this.record('gt', ...args); }
  in(...args: unknown[]) { return this.record('in', ...args); }
  order(...args: unknown[]) { return this.record('order', ...args); }
  limit(...args: unknown[]) { return this.record('limit', ...args); }
  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return Promise.resolve(this.result).then(onfulfilled, onrejected);
  }
}

const queries: Record<string, FakeQuery> = {};

jest.mock('@/shared/supabase/browser', () => ({
  createClient: () => ({
    from: (table: string) => queries[table],
  }),
}));

function setResponses(responses: Record<string, Result>) {
  for (const [table, result] of Object.entries(responses)) {
    queries[table] = new FakeQuery(result);
  }
}

function q(table: string): FakeQuery {
  const fake = queries[table];
  if (!fake) throw new Error(`consulta nao configurada: ${table}`);
  return fake;
}

const occurrenceRow = {
  id: 'o1',
  child_id: 'c1',
  local_date: '2026-12-22',
  title: 'Arrumar a cama',
  scheduled_time: '08:00:00',
  points_base: 10,
  status: 'aguardandoResponsavel',
  wait_reason: 'exigida',
  round: 1,
  submitted_at: '2026-12-22T10:00:00Z',
  feedback: null,
};

describe('loadQueuePage', () => {
  it('le occurrences, steps e events por RLS com colunas explicitas e ordem estavel', async () => {
    setResponses({
      occurrences: { data: [occurrenceRow], error: null },
      occurrence_steps: { data: [], error: null },
      occurrence_events: { data: [], error: null },
    });

    const result = await loadQueuePage(
      { from: (table: string) => queries[table] } as never,
      null,
    );

    expect(result.error).toBeNull();
    expect(result.data?.items.map((item) => item.id)).toEqual(['o1']);
    expect(q('occurrences').calls).toEqual([
      { name: 'select', args: [`${QUEUE_OCCURRENCE_COLUMNS}, children!inner(archived_at)`] },
      { name: 'eq', args: ['status', 'aguardandoResponsavel'] },
      { name: 'is', args: ['children.archived_at', null] },
      { name: 'order', args: ['submitted_at', { ascending: true, nullsFirst: false }] },
      { name: 'order', args: ['id', { ascending: true }] },
      { name: 'limit', args: [QUEUE_PAGE_SIZE + 1] },
    ]);
    expect(q('occurrence_steps').calls).toEqual([
      { name: 'select', args: [QUEUE_STEP_COLUMNS] },
      { name: 'in', args: ['occurrence_id', ['o1']] },
    ]);
    expect(q('occurrence_events').calls).toEqual([
      { name: 'select', args: [QUEUE_EVENT_COLUMNS] },
      { name: 'in', args: ['occurrence_id', ['o1']] },
      { name: 'order', args: ['created_at', { ascending: true }] },
      { name: 'order', args: ['id', { ascending: true }] },
    ]);
    for (const fake of Object.values(queries)) {
      expect(fake.calls.some((call) => String(call.args[0]).includes('*'))).toBe(false);
      expect(fake.calls.some((call) => String(call.args[0]).toLowerCase().includes('private.'))).toBe(false);
    }
  });

  it('filtra por cursor (submitted_at, id) e por submitted_at nulo na ultima pagina', async () => {
    setResponses({
      occurrences: { data: [occurrenceRow], error: null },
      occurrence_steps: { data: [], error: null },
      occurrence_events: { data: [], error: null },
    });
    const cursor = encodeQueueCursor({ submittedAt: '2026-12-22T10:00:00Z', id: 'o0' });
    await loadQueuePage({ from: (table: string) => queries[table] } as never, cursor);
    expect(q('occurrences').calls.find((c) => c.name === 'or')?.args[0]).toBe(
      'submitted_at.gt."2026-12-22T10:00:00Z",and(submitted_at.eq."2026-12-22T10:00:00Z",id.gt."o0")',
    );

    setResponses({
      occurrences: { data: [occurrenceRow], error: null },
      occurrence_steps: { data: [], error: null },
      occurrence_events: { data: [], error: null },
    });
    const nullCursor = encodeQueueCursor({ submittedAt: null, id: 'o0' });
    await loadQueuePage({ from: (table: string) => queries[table] } as never, nullCursor);
    expect(q('occurrences').calls.find((c) => c.name === 'is' && c.args[0] === 'submitted_at')?.args).toEqual(['submitted_at', null]);
    expect(q('occurrences').calls.find((c) => c.name === 'gt')?.args).toEqual(['id', 'o0']);
  });

  it('devolve cursor somente quando o banco retorna mais uma linha (Ver mais)', async () => {
    const rows = Array.from({ length: QUEUE_PAGE_SIZE + 1 }, (_, index) => ({
      ...occurrenceRow,
      id: `o${index}`,
      submitted_at: `2026-12-22T10:00:0${index}Z`,
    }));
    setResponses({
      occurrences: { data: rows, error: null },
      occurrence_steps: { data: [], error: null },
      occurrence_events: { data: [], error: null },
    });
    const page = await loadQueuePage({ from: (table: string) => queries[table] } as never, null);
    expect(page.data?.items).toHaveLength(QUEUE_PAGE_SIZE);
    expect(page.data?.nextCursor).toEqual({ submittedAt: '2026-12-22T10:00:04Z', id: 'o4' });
  });

  it('transforma erro do banco em texto simples', async () => {
    setResponses({
      occurrences: { data: null, error: { message: 'RLS denied', code: '42501' } },
    });
    const result = await loadQueuePage({ from: (table: string) => queries[table] } as never, null);
    expect(messageFromError(result.error)).toBe('RLS denied');

    const bad = await loadQueuePage({ from: (table: string) => queries[table] } as never, 'cursor-invalido');
    expect(messageFromError(bad.error)).toBe('Cursor de paginação inválido.');
  });
});

describe('tags de invalidacao', () => {
  it('fila, painel e historico sao invalidados pelas mutacoes', () => {
    expect(QUEUE_INVALIDATION_TAGS).toEqual(['Queue', 'WeeklyPanel', 'History']);
    expect(tasksApi.util.invalidateTags).toBeDefined();
  });
});
