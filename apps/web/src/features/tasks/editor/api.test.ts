// Sem hoisting de `jest.mock` no transformer do projeto: registrar antes dos imports.
jest.mock('@/shared/supabase/browser', () => ({
  createClient: () => ({
    from: (table: string) => queries[table],
    rpc: (name: string, args: unknown) => {
      rpcCalls.push({ name, args });
      return Promise.resolve(rpcs[name]);
    },
  }),
}));

import { createClient } from '@/shared/supabase/browser';
import { friendlyMessage, messageFromError } from '@/shared/store/base-query';
import { makeStore } from '@/shared/store/store';
import {
  COMPLETED_COLUMNS,
  COMPLETED_PAGE_SIZE,
  EDIT_PLAN_OCCURRENCE_COLUMNS,
  TASK_STEP_COLUMNS,
  TASK_TEMPLATE_COLUMNS,
  TASK_VERSION_COLUMNS,
  TASK_VERSION_HISTORY_COLUMNS,
  editorApi,
  loadCompletedPage,
  loadEditPlanInputs,
  loadOccurrenceTimeline,
  loadTaskCatalog,
  loadTaskVersions,
} from './api';
import { encodeCompletedCursor } from './adapters';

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
  is(...args: unknown[]) { return this.record('is', ...args); }
  in(...args: unknown[]) { return this.record('in', ...args); }
  gte(...args: unknown[]) { return this.record('gte', ...args); }
  lte(...args: unknown[]) { return this.record('lte', ...args); }
  or(...args: unknown[]) { return this.record('or', ...args); }
  order(...args: unknown[]) { return this.record('order', ...args); }
  limit(...args: unknown[]) { return this.record('limit', ...args); }
  single() { return this.record('single'); }
  then<TResult1 = unknown, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ) {
    return Promise.resolve(this.result).then(onfulfilled, onrejected);
  }
}

const queries: Record<string, FakeQuery> = {};
const rpcs: Record<string, Result> = {};
const rpcCalls: { name: string; args: unknown }[] = [];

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

function fakeClient() {
  return { from: (table: string) => queries[table] } as never;
}

const templateRow = {
  id: 't1',
  child_id: 'c1',
  archived_at: null,
};

const versionRow = {
  id: 'v2',
  template_id: 't1',
  version_number: 2,
  title: 'Arrumar o quarto',
  icon: 'broom',
  category: 'casa',
  step_order_mode: 'fixed',
  recurrence_kind: 'every_n_days',
  recurrence_due_date: null,
  recurrence_weekdays: null,
  recurrence_interval_days: 15,
  starts_on: '2026-12-23',
  scheduled_time: '08:30:00',
  requires_confirmation: false,
  points_base: 10,
  timer_limit_ms: null,
  modified_by: 'p1',
  created_at: '2026-12-23T10:00:00Z',
};

const completedRow = {
  id: 'o1',
  child_id: 'c1',
  title: 'Arrumar a cama',
  local_date: '2026-12-22',
  status: 'aprovada',
  points_base: 10,
  points_granted: 12,
  submitted_at: '2026-12-22T10:00:00Z',
  finished_at: '2026-12-22T10:05:00Z',
  feedback: 'Muito bem!',
};

beforeEach(() => {
  for (const key of Object.keys(queries)) delete queries[key];
  for (const key of Object.keys(rpcs)) delete rpcs[key];
  rpcCalls.length = 0;
});

describe('editor: consultas de catalogo sem gabarito', () => {
  it('le templates ativos nao demo, ultima versao e etapas com colunas explicitas', async () => {
    setResponses({
      task_templates: { data: [templateRow], error: null },
      task_versions: { data: [versionRow], error: null },
      task_steps: {
        data: [
          { id: 's2', version_id: 'v2', position: 2, kind: 'essay', prompt: 'Conte' },
          {
            id: 's1',
            version_id: 'v2',
            position: 1,
            kind: 'checklist',
            title: 'Lista',
            checklist_items: [{ id: 'i1', label: 'Cama' }],
          },
        ],
        error: null,
      },
    });

    const result = await loadTaskCatalog(fakeClient());
    expect(result.error).toBeNull();
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toMatchObject({
      templateId: 't1',
      versionId: 'v2',
      versionNumber: 2,
      recurrenceKind: 'every_n_days',
      intervalDays: 15,
      scheduledTime: '08:30:00',
      modifiedBy: 'p1',
    });
    expect(result.data[0]?.steps.map((s) => s.kind)).toEqual(['checklist', 'essay']);
    expect(JSON.stringify(result.data)).not.toContain('correctAnswer');

    expect(q('task_templates').calls).toEqual([
      { name: 'select', args: [TASK_TEMPLATE_COLUMNS] },
      { name: 'is', args: ['archived_at', null] },
      { name: 'eq', args: ['is_demo', false] },
      { name: 'order', args: ['created_at', { ascending: false }] },
      { name: 'order', args: ['id', { ascending: true }] },
    ]);
    expect(q('task_versions').calls).toEqual([
      { name: 'select', args: [TASK_VERSION_COLUMNS] },
      { name: 'in', args: ['template_id', ['t1']] },
    ]);
    expect(q('task_steps').calls).toEqual([
      { name: 'select', args: [TASK_STEP_COLUMNS] },
      { name: 'in', args: ['version_id', ['v2']] },
    ]);
  });

  it('filtra por crianca e propaga erro de RLS', async () => {
    setResponses({
      task_templates: { data: null, error: { message: 'RLS denied', code: '42501' } },
    });
    const result = await loadTaskCatalog(fakeClient(), 'c1');
    expect(result.data).toEqual([]);
    expect(messageFromError(result.error)).toBe('RLS denied');
    expect(q('task_templates').calls.some((c) => c.name === 'eq' && c.args[0] === 'child_id')).toBe(true);
  });

  it('le historico de versoes ordenado decrescente', async () => {
    setResponses({
      task_versions: {
        data: [
          { id: 'v1', version_number: 1, title: 'Antiga', modified_by: 'p2', created_at: '2026-12-20T00:00:00Z' },
          { id: 'v2', version_number: 2, title: 'Nova', modified_by: 'p1', created_at: '2026-12-23T00:00:00Z' },
        ],
        error: null,
      },
    });
    const result = await loadTaskVersions(fakeClient(), 't1');
    expect(result.data?.map((v) => v.versionNumber)).toEqual([2, 1]);
    expect(result.data?.[0]).toMatchObject({ modifiedBy: 'p1', createdAt: '2026-12-23T00:00:00Z' });
    expect(q('task_versions').calls).toEqual([
      { name: 'select', args: [TASK_VERSION_HISTORY_COLUMNS] },
      { name: 'eq', args: ['template_id', 't1'] },
      { name: 'order', args: ['version_number', { ascending: false }] },
    ]);
  });
});

describe('editor: insumos do plano de reconciliacao', () => {
  it('usa o fuso da familia e identifica ocorrencias intocadas pelo par position/original_position', async () => {
    setResponses({
      families: { data: { time_zone: 'America/Sao_Paulo' }, error: null },
      occurrences: {
        data: [
          {
            id: 'o-untouched',
            local_date: '2026-12-23',
            status: 'pendente',
            version_id: 'v1',
            template_id: 't1',
            source_type: 'template',
          },
          {
            id: 'o-touched',
            local_date: '2026-12-24',
            status: 'emAndamento',
            version_id: 'v1',
            template_id: 't1',
            source_type: 'template',
          },
        ],
        error: null,
      },
      occurrence_steps: {
        data: [
          { id: 'os1', occurrence_id: 'o-untouched', position: 1, original_position: 1 },
          { id: 'os2', occurrence_id: 'o-touched', position: 2, original_position: 1 },
        ],
        error: null,
      },
      task_versions: { data: [{ id: 'v1', version_number: 1 }], error: null },
    });

    const result = await loadEditPlanInputs(fakeClient(), { templateId: 't1', childId: 'c1' });
    expect(result.error).toBeNull();
    expect(result.data?.occurrences).toEqual([
      { id: 'o-untouched', localDate: '2026-12-23', status: 'pendente', versionNumber: 1, untouched: true },
      { id: 'o-touched', localDate: '2026-12-24', status: 'emAndamento', versionNumber: 1, untouched: false },
    ]);
    expect(q('occurrences').calls).toEqual([
      { name: 'select', args: [EDIT_PLAN_OCCURRENCE_COLUMNS] },
      { name: 'eq', args: ['template_id', 't1'] },
      { name: 'eq', args: ['child_id', 'c1'] },
      { name: 'gte', args: ['local_date', result.data?.todayIso] },
      { name: 'lte', args: ['local_date', result.data?.windowEndIso] },
    ]);
  });
});

describe('editor: historico de concluidas com cursor', () => {
  it('filtra criancas demo/arquivadas, ordena por (local_date, id) e devolve cursor', async () => {
    setResponses({
      occurrences: { data: [completedRow, { ...completedRow, id: 'o2' }], error: null },
    });
    const cursor = encodeCompletedCursor({ localDate: '2026-12-25', id: 'o9' });
    const result = await loadCompletedPage(
      fakeClient(),
      { cursor, status: 'todas', childId: 'c1' },
      1,
    );
    expect(result.error).toBeNull();
    expect(result.data?.items).toHaveLength(1);
    expect(result.data?.items[0]).toMatchObject({ id: 'o1', pointsGranted: 12, feedback: 'Muito bem!' });
    expect(result.data?.nextCursor).toBeTruthy();

    const calls = q('occurrences').calls;
    expect(calls[0]).toEqual({
      name: 'select',
      args: [`${COMPLETED_COLUMNS}, children!inner(is_demo, archived_at)`],
    });
    expect(calls).toContainEqual({ name: 'eq', args: ['children.is_demo', false] });
    expect(calls).toContainEqual({ name: 'is', args: ['children.archived_at', null] });
    expect(calls).toContainEqual({ name: 'in', args: ['status', ['aprovada', 'cancelada']] });
    expect(calls).toContainEqual({ name: 'eq', args: ['child_id', 'c1'] });
    expect(calls).toContainEqual({
      name: 'or',
      args: ['local_date.lt."2026-12-25",and(local_date.eq."2026-12-25",id.lt."o9")'],
    });
    expect(calls).toContainEqual({ name: 'order', args: ['local_date', { ascending: false }] });
    expect(calls).toContainEqual({ name: 'order', args: ['id', { ascending: false }] });
    expect(calls).toContainEqual({ name: 'limit', args: [2] });
  });

  it('nao devolve cursor quando nao ha mais pagina e rejeita cursor invalido', async () => {
    setResponses({ occurrences: { data: [completedRow], error: null } });
    const single = await loadCompletedPage(fakeClient(), { cursor: null, status: 'aprovada' });
    expect(single.data?.items).toHaveLength(1);
    expect(single.data?.nextCursor).toBeNull();
    expect(q('occurrences').calls).toContainEqual({ name: 'in', args: ['status', ['aprovada']] });
    expect(q('occurrences').calls).toContainEqual({ name: 'limit', args: [COMPLETED_PAGE_SIZE + 1] });

    const bad = await loadCompletedPage(fakeClient(), { cursor: 'invalid', status: 'todas' });
    expect(messageFromError(bad.error)).toBe('Cursor de pagina invalido.');
  });
});

describe('editor: timeline do detalhe da ocorrencia', () => {
  it('chama get_occurrence_timeline com o id e devolve eventos e ajustes', async () => {
    rpcs.get_occurrence_timeline = {
      data: {
        occurrenceId: 'o1',
        events: [
          {
            id: 'e1',
            type: 'OccurrenceApproved',
            actorId: 'p1',
            actorName: 'Mae',
            at: '2026-12-22T11:00:00Z',
            feedback: null,
            detail: null,
          },
        ],
        adjustments: [
          {
            id: 'a1',
            actorId: 'p1',
            actorName: 'Mae',
            pointsBase: 10,
            pointsGranted: 12,
            at: '2026-12-22T11:00:00Z',
          },
        ],
      },
      error: null,
    };
    const result = await loadOccurrenceTimeline(createClient(), 'o1');
    expect(rpcCalls).toContainEqual({
      name: 'get_occurrence_timeline',
      args: { p_occurrence_id: 'o1' },
    });
    expect(result.error).toBeNull();
    expect(result.data?.events[0]).toMatchObject({ actorName: 'Mae' });
    expect(result.data?.adjustments[0]).toMatchObject({ pointsBase: 10, pointsGranted: 12 });
  });

  it('propaga erro generico sem vazar detalhe tecnico da consulta', async () => {
    rpcs.get_occurrence_timeline = {
      data: null,
      error: { message: 'permission denied for table approval_audits', code: '42501' },
    };
    const result = await loadOccurrenceTimeline(createClient(), 'o1');
    expect(result.data).toBeNull();
    expect(result.error).toMatchObject({ code: '42501' });
    expect(friendlyMessage(result.error)).not.toContain('approval_audits');
  });
});

describe('editor: endpoints RTK', () => {
  it('get_task_edit e chamado somente na edicao e devolve gabarito', async () => {
    rpcs.get_task_edit = {
      data: {
        templateId: 't1',
        familyId: 'f1',
        childId: 'c1',
        responsibleId: 'p1',
        archivedAt: null,
        version: {
          versionId: 'v1',
          versionNumber: 1,
          title: 'Quiz',
          icon: 'book',
          category: 'estudo',
          stepOrderMode: 'fixed',
          recurrence: { kind: 'single', dueDate: '2026-12-23', weekdays: null, intervalDays: null },
          startsOn: '2026-12-23',
          scheduledTime: null,
          requiresConfirmation: false,
          pointsBase: 10,
          timerLimitMs: null,
          steps: [{ id: 's1', kind: 'quiz', question: 'Cor?', correctAnswer: 'Azul', shieldEnabled: true }],
        },
      },
      error: null,
    };
    const store = makeStore();
    const result = await store.dispatch(editorApi.endpoints.getTaskEdit.initiate({ templateId: 't1' }));
    expect(result.error).toBeUndefined();
    expect(result.data?.steps[0]).toMatchObject({ correctAnswer: 'Azul', shieldEnabled: true });
    expect(rpcCalls).toEqual([{ name: 'get_task_edit', args: { p_template_id: 't1' } }]);
  });

  it('cria, edita e arquiva com as RPCs e invalida catalogo, fila, painel e historico', async () => {
    rpcs.create_task = { data: { templateId: 't1', versionId: 'v1', versionNumber: 1, created: true }, error: null };
    rpcs.apply_task_edit = {
      data: { versionId: 'v2', versionNumber: 2, created: 1, updated: 1, removed: 0, keptTouched: 0 },
      error: null,
    };
    rpcs.archive_task = { data: { templateId: 't1', archived: true, changed: true }, error: null };
    setResponses({
      task_templates: { data: [templateRow], error: null },
      task_versions: { data: [versionRow], error: null },
      task_steps: { data: [], error: null },
    });
    const store = makeStore();
    const subscription = store.dispatch(editorApi.endpoints.getTaskCatalog.initiate({}));
    await subscription;

    await store.dispatch(
      editorApi.endpoints.createTask.initiate({
        p_template_id: 't1',
        p_version_id: 'v1',
        p_child_id: 'c1',
        p_title: 'Arrumar',
        p_icon: 'broom',
        p_category: 'casa',
        p_step_order_mode: 'fixed',
        p_recurrence_kind: 'single',
        p_recurrence_due_date: '2026-12-23',
        p_recurrence_weekdays: null,
        p_recurrence_interval_days: null,
        p_starts_on: '2026-12-23',
        p_scheduled_time: null,
        p_requires_confirmation: false,
        p_points_base: 10,
        p_timer_limit_ms: null,
        p_steps: [{ kind: 'essay', prompt: 'Conte' }],
      }),
    );
    await store.dispatch(
      editorApi.endpoints.applyTaskEdit.initiate({
        args: {
          p_template_id: 't1',
          p_version_id: 'v2',
          p_edits: { recurrence: { kind: 'every_n_days', intervalDays: 15 } },
        },
        plan: { create: ['2026-12-23'], update: ['2026-12-24'], remove: ['o-old'], keptTouched: 0 },
      }),
    );
    await store.dispatch(editorApi.endpoints.archiveTask.initiate({ templateId: 't1' }));

    expect(rpcCalls.map((call) => call.name)).toEqual(['create_task', 'apply_task_edit', 'archive_task']);
    expect(rpcCalls[1]?.args).toMatchObject({
      p_template_id: 't1',
      p_version_id: 'v2',
      p_create: ['2026-12-23'],
      p_update: ['2026-12-24'],
      p_remove: ['o-old'],
    });
    const invalidated = editorApi.util.selectInvalidatedBy(store.getState(), [
      { type: 'TaskCatalog' },
      { type: 'Queue' },
      { type: 'WeeklyPanel' },
      { type: 'History' },
    ]);
    expect(invalidated.map((entry) => entry.endpointName)).toContain('getTaskCatalog');
    subscription.unsubscribe();
  });
});
