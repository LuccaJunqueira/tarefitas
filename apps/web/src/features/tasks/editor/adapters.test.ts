import {
  DomainError,
  createTaskVersion,
  id,
  instantFromIso,
  localDate,
  singleRecurrence,
} from '@tarefitas/core';
import {
  buildCreateArgs,
  buildEditArgs,
  decodeCompletedCursor,
  deriveEditPlan,
  emptyForm,
  encodeCompletedCursor,
  formFromCatalog,
  isUntouchedRow,
  mapCompletedRow,
  mapOccurrenceTimelinePayload,
  mapTaskCatalogRows,
  mapTaskCommandPayload,
  mapTaskEditPayload,
  mapVersionHistoryRows,
  recurrenceToForm,
  stepToRpc,
  toCoreRecurrence,
  type EditPlanOccurrenceRow,
} from './adapters';
import {
  COMPLETED_COLUMNS,
  EDIT_PLAN_OCCURRENCE_COLUMNS,
  EDIT_PLAN_STEP_COLUMNS,
  TASK_STEP_COLUMNS,
  TASK_TEMPLATE_COLUMNS,
  TASK_VERSION_COLUMNS,
  TASK_VERSION_HISTORY_COLUMNS,
} from './api';
import type { TaskFormState } from './types';

const TODAY = '2026-12-23';
function idFactory(): () => string {
  let n = 0;
  return () => `id-${++n}`;
}

function validForm(overrides: Partial<TaskFormState> = {}): TaskFormState {
  return {
    ...emptyForm('c1', TODAY),
    title: 'Arrumar o quarto',
    pointsBase: 10,
    ...overrides,
  };
}

describe('editor: contrato de colunas sem gabarito no catalogo', () => {
  it('todas as consultas usam colunas explicitas e nenhuma le private', () => {
    for (const columns of [
      TASK_TEMPLATE_COLUMNS,
      TASK_VERSION_COLUMNS,
      TASK_STEP_COLUMNS,
      TASK_VERSION_HISTORY_COLUMNS,
      COMPLETED_COLUMNS,
      EDIT_PLAN_OCCURRENCE_COLUMNS,
      EDIT_PLAN_STEP_COLUMNS,
    ]) {
      expect(columns).not.toMatch(/\*/);
      expect(columns.toLowerCase()).not.toContain('private.');
      expect(columns.toLowerCase()).not.toContain('correct_answer');
      expect(columns.toLowerCase()).not.toContain('answer_key');
    }
  });
});

describe('editor: recorrencia e conversao', () => {
  it('mapeia every_n_days do banco para everyNDays do core e vice-versa', () => {
    const form = validForm({ recurrenceKind: 'every_n_days', intervalDays: 30 });
    expect(toCoreRecurrence(form)).toEqual({ kind: 'everyNDays', days: 30 });
    const parsed = recurrenceToForm('every_n_days', null, null, 30);
    expect(parsed).toEqual({
      recurrenceKind: 'every_n_days',
      dueDate: null,
      weekdays: [],
      intervalDays: 30,
    });
  });

  it('mapeia weekly com dias validos e recusa lista vazia no core', () => {
    const parsed = recurrenceToForm('weekly', null, ['mon', 'wed', 'invalid'], null);
    expect(parsed.weekdays).toEqual(['mon', 'wed']);
    expect(() => toCoreRecurrence(validForm({ recurrenceKind: 'weekly', weekdays: [] }))).toThrow(
      DomainError,
    );
  });
});

describe('editor: buildCreateArgs valida pelo core antes da RPC', () => {
  it('monta os 17 argumentos e remove ids de etapas do payload', () => {
    const form = validForm({
      steps: [
        { key: 'a', kind: 'checklist', title: 'Passos', items: [{ key: 'b', label: 'Guardar' }] },
        {
          key: 'c',
          kind: 'quiz',
          question: 'Qual cor?',
          correctAnswer: 'Azul',
          shieldEnabled: true,
        },
        { key: 'd', kind: 'essay', prompt: 'Conte o que fez' },
      ],
      requiresConfirmation: true,
      timerSeconds: '120',
      scheduledTime: '08:30',
    });
    const args = buildCreateArgs(form, { idFactory: idFactory(), templateId: 't-new', versionId: 'v-new' });

    expect(args.p_template_id).toBe('t-new');
    expect(args.p_version_id).toBe('v-new');
    expect(args.p_child_id).toBe('c1');
    expect(args.p_recurrence_kind).toBe('single');
    expect(args.p_recurrence_due_date).toBe(TODAY);
    expect(args.p_scheduled_time).toBe('08:30:00');
    expect(args.p_timer_limit_ms).toBe(120_000);
    expect(args.p_steps).toHaveLength(3);
    expect(args.p_steps[0]).toEqual({
      kind: 'checklist',
      title: 'Passos',
      items: [{ id: 'id-2', label: 'Guardar' }],
    });
    expect(args.p_steps[1]).toEqual({
      kind: 'quiz',
      question: 'Qual cor?',
      correctAnswer: 'Azul',
      shieldEnabled: true,
    });
    expect(args.p_steps[2]).toEqual({ kind: 'essay', prompt: 'Conte o que fez' });
    for (const step of args.p_steps) {
      expect(step).not.toHaveProperty('id'); // ids de etapa sao gerados no banco
    }
  });

  it('recusa escudo sem gabarito', () => {
    const form = validForm({
      steps: [{ key: 'q', kind: 'quiz', question: 'Pergunta?', correctAnswer: '', shieldEnabled: true }],
    });
    try {
      buildCreateArgs(form, { idFactory: idFactory() });
      throw new Error('deveria falhar');
    } catch (err) {
      expect(err).toBeInstanceOf(DomainError);
      expect((err as DomainError).code).toBe('SHIELD_WITHOUT_ANSWER');
    }
  });

  it('recusa dissertativa sem confirmacao e tempo fora do limite', () => {
    expect(() =>
      buildCreateArgs(
        validForm({
          steps: [{ key: 'e', kind: 'essay', prompt: 'Escreva' }],
          requiresConfirmation: false,
        }),
        { idFactory: idFactory() },
      ),
    ).toThrow(DomainError);

    expect(() => buildCreateArgs(validForm({ timerSeconds: '5' }), { idFactory: idFactory() })).toThrow(DomainError);
    expect(() => buildCreateArgs(validForm({ pointsBase: -1 }), { idFactory: idFactory() })).toThrow(DomainError);
  });

  it('stepToRpc preserva gabarito somente para o responsavel', () => {
    const step = {
      kind: 'quiz' as const,
      id: id<'StepId'>('s1'),
      question: 'Q?',
      correctAnswer: 'A',
      shieldEnabled: true,
    };
    expect(stepToRpc(step)).toMatchObject({ correctAnswer: 'A', shieldEnabled: true });
    expect(stepToRpc(step)).not.toHaveProperty('id');
  });
});

describe('editor: get_task_edit e buildEditArgs', () => {
  const payload = {
    templateId: 't1',
    familyId: 'f1',
    childId: 'c1',
    responsibleId: 'p1',
    archivedAt: null,
    version: {
      versionId: 'v1',
      versionNumber: 1,
      title: 'Arrumar o quarto',
      icon: 'broom',
      category: 'casa',
      stepOrderMode: 'fixed',
      recurrence: { kind: 'single', dueDate: TODAY, weekdays: null, intervalDays: null },
      startsOn: TODAY,
      scheduledTime: null,
      requiresConfirmation: false,
      pointsBase: 10,
      timerLimitMs: null,
      steps: [
        {
          id: 's1',
          kind: 'quiz',
          question: 'Qual cor?',
          prompt: null,
          items: null,
          shieldEnabled: true,
          correctAnswer: 'Azul',
        },
      ],
    },
  };

  it('interpreta o retorno da RPC com gabarito e recorrencia', () => {
    const item = mapTaskEditPayload(payload);
    expect(item).not.toBeNull();
    expect(item?.steps[0]).toMatchObject({ kind: 'quiz', correctAnswer: 'Azul', shieldEnabled: true });
    expect(item?.recurrenceKind).toBe('single');
    expect(item?.dueDate).toBe(TODAY);
    expect(mapTaskEditPayload(null)).toBeNull();
    expect(mapTaskEditPayload({})).toBeNull();
  });

  it('buildEditArgs valida a versao seguinte pelo core e devolve nextVersion', () => {
    const item = mapTaskEditPayload(payload);
    if (!item) throw new Error('payload invalido');
    const form = formFromCatalog(item);
    const built = buildEditArgs({ ...form, pointsBase: 15 }, item, {
      idFactory: idFactory(),
      versionId: 'v2',
    });
    expect(built.args.p_template_id).toBe('t1');
    expect(built.args.p_version_id).toBe('v2');
    expect(built.args.p_edits).toMatchObject({ pointsBase: 15, recurrence: { kind: 'single' } });
    expect(built.nextVersion.versionNumber).toBe(2);
    expect(built.nextVersion.pointsBase).toBe(15);
  });

  it('recusa editar para escudo sem gabarito', () => {
    const item = mapTaskEditPayload(payload);
    if (!item) throw new Error('payload invalido');
    const form = formFromCatalog(item);
    expect(() =>
      buildEditArgs(
        {
          ...form,
          steps: [{ key: 'q', kind: 'quiz', question: 'Q?', correctAnswer: '', shieldEnabled: true }],
        },
        item,
        { idFactory: idFactory() },
      ),
    ).toThrow(DomainError);
  });
});

describe('editor: catalogo e historico de versoes', () => {
  it('escolhe a versao mais recente, ordena etapas e nunca inclui gabarito', () => {
    const items = mapTaskCatalogRows(
      [{ id: 't1', child_id: 'c1', archived_at: null }],
      [
        { id: 'v1', template_id: 't1', version_number: 1, title: 'Antiga', starts_on: TODAY },
        {
          id: 'v2',
          template_id: 't1',
          version_number: 2,
          title: 'Atual',
          icon: 'book',
          category: 'estudo',
          step_order_mode: 'fixed',
          recurrence_kind: 'weekly',
          recurrence_weekdays: ['mon', 'fri'],
          starts_on: TODAY,
          scheduled_time: '08:00:00',
          requires_confirmation: true,
          points_base: 20,
          timer_limit_ms: null,
          modified_by: 'p1',
          created_at: '2026-12-23T00:00:00Z',
        },
      ],
      [
        {
          id: 's2',
          version_id: 'v2',
          position: 2,
          kind: 'essay',
          prompt: 'Escreva',
          shield_enabled: false,
        },
        {
          id: 's1',
          version_id: 'v2',
          position: 1,
          kind: 'checklist',
          title: 'Lista',
          checklist_items: [{ id: 'i1', label: 'Item' }],
          shield_enabled: false,
        },
      ],
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.versionNumber).toBe(2);
    expect(items[0]?.title).toBe('Atual');
    expect(items[0]?.weekdays).toEqual(['mon', 'fri']);
    expect(items[0]?.steps.map((step) => step.kind)).toEqual(['checklist', 'essay']);
    expect(JSON.stringify(items)).not.toContain('correctAnswer');
  });

  it('ordena historico por numero de versao e interpreta comandos', () => {
    expect(
      mapVersionHistoryRows([
        { id: 'v1', version_number: 1, title: 'A', modified_by: 'p1', created_at: '2026-12-01' },
        { id: 'v2', version_number: 2, title: 'B', modified_by: 'p1', created_at: '2026-12-02' },
      ]).map((v) => v.versionNumber),
    ).toEqual([2, 1]);
    expect(mapTaskCommandPayload({ versionId: 'v2', created: 0, updated: 2 })).toMatchObject({
      versionId: 'v2',
      created: 0,
      updated: 2,
    });
    expect(mapTaskCommandPayload(null)).toBeNull();
  });
});

describe('editor: timeline do detalhe da ocorrencia', () => {
  it('mapeia eventos e ajuste de pontos sem campos de resposta ou gabarito', () => {
    const timeline = mapOccurrenceTimelinePayload({
      occurrenceId: 'o1',
      events: [
        {
          id: 'e1',
          type: 'OccurrenceSubmitted',
          actorId: 'c1',
          actorName: 'Ana',
          at: '2026-12-22T10:00:00Z',
          feedback: null,
          detail: null,
        },
        {
          id: 'e2',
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
      lastAnswer: '5',
      correctAnswer: '4',
    });
    expect(timeline?.occurrenceId).toBe('o1');
    expect(timeline?.events.map((e) => e.type)).toEqual(['OccurrenceSubmitted', 'OccurrenceApproved']);
    expect(timeline?.events[1]).toMatchObject({ actorName: 'Mae' });
    expect(timeline?.adjustments).toEqual([
      {
        id: 'a1',
        actorId: 'p1',
        actorName: 'Mae',
        pointsBase: 10,
        pointsGranted: 12,
        at: '2026-12-22T11:00:00Z',
      },
    ]);
    expect(JSON.stringify(timeline)).not.toContain('lastAnswer');
    expect(JSON.stringify(timeline)).not.toContain('correctAnswer');
  });

  it('descarta itens malformados e devolve listas vazias em vez de undefined', () => {
    const timeline = mapOccurrenceTimelinePayload({
      occurrenceId: 'o1',
      events: [null, { id: 'e1' }],
      adjustments: [{ id: 'a1' }],
    });
    expect(timeline?.events).toEqual([]);
    expect(timeline?.adjustments).toEqual([]);
    expect(mapOccurrenceTimelinePayload({ occurrenceId: 'o1' })).toEqual({
      occurrenceId: 'o1',
      events: [],
      adjustments: [],
    });
    expect(mapOccurrenceTimelinePayload(null)).toBeNull();
  });
});

describe('editor: plano de reconciliacao derivado do core', () => {
  const nextVersion = createTaskVersion({
    id: id<'TaskVersionId'>('v2'),
    templateId: id<'TemplateId'>('t1'),
    versionNumber: 2,
    title: 'Arrumar',
    icon: 'broom',
    category: 'casa',
    steps: [
      {
        kind: 'checklist',
        id: id<'StepId'>('s1'),
        title: 'Lista',
        items: [{ id: id<'StepId'>('i1'), label: 'Cama' }],
      },
    ],
    stepOrderMode: 'fixed',
    recurrence: singleRecurrence(localDate(TODAY)),
    startsOn: localDate(TODAY),
    requiresConfirmation: false,
    pointsBase: 10,
    modifiedBy: id<'MemberId'>('p1'),
    createdAt: instantFromIso('2026-12-23T00:00:00Z'),
  });

  function occurrences(): EditPlanOccurrenceRow[] {
    return [
      { id: 'o-untouched', localDate: TODAY, status: 'pendente', versionNumber: 1, untouched: true },
      { id: 'o-touched', localDate: '2026-12-24', status: 'emAndamento', versionNumber: 1, untouched: false },
    ];
  }

  it('deriva create/update/remove/keptTouched com a recorrencia nova', () => {
    const plan = deriveEditPlan({
      nextVersion,
      childId: 'c1',
      templateId: 't1',
      todayIso: TODAY,
      windowEndIso: '2027-01-05',
      occurrences: occurrences(),
    });
    expect(plan.update).toEqual([TODAY]);
    expect(plan.remove).toEqual([]);
    expect(plan.keptTouched).toBe(1); // tocada fora da recorrencia nova fica como esta
    expect(plan.create).toEqual([]);
  });

  it('remove apenas intocada que saiu da recorrencia nova', () => {
    const plan = deriveEditPlan({
      nextVersion,
      childId: 'c1',
      templateId: 't1',
      todayIso: TODAY,
      windowEndIso: '2027-01-05',
      occurrences: [
        ...occurrences(),
        { id: 'o-untouched-out', localDate: '2026-12-25', status: 'pendente', versionNumber: 1, untouched: true },
      ],
    });
    expect(plan.remove).toEqual(['o-untouched-out']);
    expect(plan.keptTouched).toBe(1);
  });

  it('cria datas novas quando a recorrencia muda e preserva tocada que ainda pertence', () => {
    const weekly = createTaskVersion({
      ...nextVersion,
      recurrence: { kind: 'weekly', days: ['wed', 'thu', 'fri'] },
    });
    const plan = deriveEditPlan({
      nextVersion: weekly,
      childId: 'c1',
      templateId: 't1',
      todayIso: TODAY,
      windowEndIso: '2026-12-26',
      occurrences: [
        { id: 'o-touched', localDate: '2026-12-24', status: 'emAndamento', versionNumber: 1, untouched: false },
      ],
    });
    expect(plan.create).toContain(TODAY); // quarta
    expect(plan.create).toContain('2026-12-25'); // quinta
    expect(plan.remove).toEqual([]);
    expect(plan.keptTouched).toBe(0); // tocada que ainda pertence nao entra no plano
  });

  it('isUntouchedRow reproduz a regra do banco', () => {
    expect(isUntouchedRow('pendente', [{ position: 1, original_position: 1 }])).toBe(true);
    expect(isUntouchedRow('pendente', [{ position: 2, original_position: 1 }])).toBe(false);
    expect(isUntouchedRow('emAndamento', [])).toBe(false);
  });
});

describe('editor: cursor e mapeamento do historico', () => {
  it('faz roundtrip do cursor e recusa cursor invalido', () => {
    const encoded = encodeCompletedCursor({ localDate: TODAY, id: 'o1' });
    expect(decodeCompletedCursor(encoded)).toEqual({ localDate: TODAY, id: 'o1' });
    expect(decodeCompletedCursor('!!!')).toBeNull();
    expect(decodeCompletedCursor(null)).toBeNull();
  });

  it('mapeia apenas aprovada e cancelada', () => {
    expect(mapCompletedRow({ id: 'o1', status: 'pendente' })).toBeNull();
    expect(
      mapCompletedRow({
        id: 'o1',
        child_id: 'c1',
        title: 'Ler',
        local_date: TODAY,
        status: 'aprovada',
        points_base: 10,
        points_granted: 12,
      }),
    ).toMatchObject({ status: 'aprovada', pointsGranted: 12 });
  });
});
