import {
  attachStepContent,
  buildChildProgress,
  decodeChoiceOptions,
  buildMyDay,
  decodeOccurrencePayload,
  decodeStepContent,
  itemsByPeriod,
} from './adapters';
import type { ChildDayRow, ChildStepContentRow } from './adapters';

const basePayload = {
  occurrenceId: 'occ-1',
  childId: 'child-1',
  localDate: '2026-12-26',
  title: 'Arrumar a mochila',
  scheduledTime: '07:30',
  pointsBase: 10,
  pointsGranted: null,
  status: 'emAndamento',
  waitReason: null,
  round: 1,
  stepOrderMode: 'fixed',
  requiresConfirmation: false,
  feedback: null,
  updatedAt: '2026-12-26T10:00:00Z',
  timer: { state: 'running', limitMs: 120_000, accumulatedMs: 10_000, startedAt: '2026-12-26T10:00:00Z' },
  steps: [
    {
      stepId: 'step-1',
      position: 1,
      kind: 'quiz',
      autoCorrected: true,
      attempts: 1,
      shieldUsesRemaining: 1,
      completed: false,
      lastAnswer: 'azul',
      lastResult: 'wrong',
    },
  ],
  options: [{ templateId: 'tpl-1', position: 1 }],
};

describe('decodeOccurrencePayload', () => {
  it('descarta qualquer campo de gabarito e mantem so a projecao allowlisted', () => {
    const decoded = decodeOccurrencePayload({
      ...basePayload,
      correctAnswer: 'vermelho',
      correct_answer: 'vermelho',
      answerKey: 'vermelho',
      stepAnswerKeys: [{ correctAnswer: 'vermelho' }],
    });
    expect(decoded).not.toBeNull();
    expect(JSON.stringify(decoded)).not.toContain('vermelho');
    expect(decoded?.steps[0]?.shieldUsesRemaining).toBe(1);
    expect(decoded?.timer?.limitMs).toBe(120_000);
  });

  it('rejeita payload incompleto', () => {
    expect(decodeOccurrencePayload(null)).toBeNull();
    expect(decodeOccurrencePayload({ occurrenceId: 'occ-1' })).toBeNull();
  });

  it('anexa conteudo e titulos das opcoes', () => {
    const occurrence = decodeOccurrencePayload(basePayload)!;
    const contentRows: ChildStepContentRow[] = [
      {
        id: 'step-1',
        version_id: 'v1',
        position: 1,
        kind: 'quiz',
        title: null,
        question: 'Qual cor?',
        prompt: null,
        checklist_items: null,
      },
    ];
    const merged = attachStepContent(
      occurrence,
      decodeStepContent(contentRows),
      new Map([['tpl-1', 'Ler um livro']]),
    );
    expect(merged.stepContent[0]?.question).toBe('Qual cor?');
    expect(merged.options[0]?.title).toBe('Ler um livro');
  });
});

describe('decodeChoiceOptions', () => {
  it('mantem apenas templateId, position e title', () => {
    const options = decodeChoiceOptions([
      { templateId: 'tpl-2', position: 2, title: 'Ler', icon: 'book', category: 'leitura' },
      { templateId: 'tpl-1', position: 1, title: 'Desenhar', correctAnswer: 'segredo' },
    ]);
    expect(options).toEqual([
      { templateId: 'tpl-1', position: 1, title: 'Desenhar' },
      { templateId: 'tpl-2', position: 2, title: 'Ler' },
    ]);
    expect(JSON.stringify(options)).not.toContain('segredo');
  });
});

describe('buildMyDay', () => {
  const row = (over: Partial<ChildDayRow>): ChildDayRow => ({
    id: 'o1',
    child_id: 'c1',
    local_date: '2026-12-26',
    title: 'Tarefa',
    scheduled_time: '08:00',
    status: 'pendente',
    wait_reason: null,
    feedback: null,
    points_base: 5,
    ...over,
  });

  it('destaca em andamento e separa o que ficou para tras', () => {
    const day = buildMyDay(
      [
        row({ id: 'late', local_date: '2026-12-25', status: 'pendente' }),
        row({ id: 'done', local_date: '2026-12-25', status: 'aprovada' }),
        row({ id: 'pending', scheduled_time: '15:00' }),
        row({ id: 'active', scheduled_time: '09:00', status: 'emAndamento' }),
      ],
      '2026-12-26',
    );
    expect(day.highlightedId).toBe('active');
    expect(day.items.map((i) => i.id)).toEqual(['active', 'pending']);
    expect(day.overdue.map((i) => i.id)).toEqual(['late']);
  });

  it('agrupa por periodo', () => {
    const day = buildMyDay(
      [
        row({ id: 'm', scheduled_time: '07:00' }),
        row({ id: 't', scheduled_time: '13:00' }),
        row({ id: 'n', scheduled_time: '19:00' }),
      ],
      '2026-12-26',
    );
    const grouped = itemsByPeriod(day.items);
    expect(grouped.manha.map((i) => i.id)).toEqual(['m']);
    expect(grouped.tarde.map((i) => i.id)).toEqual(['t']);
    expect(grouped.noite.map((i) => i.id)).toEqual(['n']);
  });
});

describe('buildChildProgress', () => {
  it('soma pontos ganhos e separa gastos (store_spend e negativo no banco)', () => {
    const progress = buildChildProgress(
      [
        { child_id: 'c1', profile_id: null, amount: 10, kind: 'child_base' },
        { child_id: 'c1', profile_id: null, amount: 5, kind: 'parent_approve' },
        { child_id: 'c1', profile_id: null, amount: -3, kind: 'store_spend' },
        { child_id: null, profile_id: 'p1', amount: 99, kind: 'adjustment' },
      ],
      '2026-12-21',
      '2026-12-27',
      [
        { local_date: '2026-12-22', status: 'aprovada' },
        { local_date: '2026-12-23', status: 'pendente' },
        { local_date: '2026-12-01', status: 'aprovada' },
      ],
    );
    expect(progress).toEqual({
      weekStart: '2026-12-21',
      weekEnd: '2026-12-27',
      points: 15,
      spent: 3,
      balance: 12,
      weekApproved: 1,
      weekTotal: 2,
    });
  });
});
