import {
  QUEUE_EVENT_COLUMNS,
  QUEUE_OCCURRENCE_COLUMNS,
  QUEUE_STEP_COLUMNS,
  buildQueuePage,
  decodeQueueCursor,
  encodeQueueCursor,
  mapOccurrenceCommandPayload,
  sortQueueRows,
} from './adapters';

describe('fila: colunas explicitas e nenhum gabarito', () => {
  it('todas as consultas usam colunas explicitas, sem * e sem private.*', () => {
    for (const columns of [
      QUEUE_OCCURRENCE_COLUMNS,
      QUEUE_STEP_COLUMNS,
      QUEUE_EVENT_COLUMNS,
    ]) {
      expect(columns).not.toMatch(/\*/);
      expect(columns.toLowerCase()).not.toContain('private.');
      expect(columns.toLowerCase()).not.toContain('correct_answer');
      expect(columns.toLowerCase()).not.toContain('answer_key');
    }
    expect(QUEUE_STEP_COLUMNS).toContain('last_answer');
    expect(QUEUE_STEP_COLUMNS).not.toContain('correct');
  });

  it('ordena por submitted_at e id, com nulos por ultimo', () => {
    const rows = [
      { id: 'z', submitted_at: null },
      { id: 'b', submitted_at: '2026-12-22T10:00:00Z' },
      { id: 'a', submitted_at: '2026-12-22T10:00:00Z' },
      { id: 'c', submitted_at: '2026-12-22T09:00:00Z' },
    ];
    expect(
      sortQueueRows(rows as unknown as Parameters<typeof sortQueueRows>[0]).map((r) => r.id),
    ).toEqual(['c', 'a', 'b', 'z']);
  });

  it('codifica e decodifica cursor derivado da ultima linha do banco', () => {
    const cursor = { submittedAt: '2026-12-22T10:00:00+00:00', id: '1111' };
    const encoded = encodeQueueCursor(cursor);
    expect(encoded).not.toContain('=');
    expect(decodeQueueCursor(encoded)).toEqual(cursor);
    expect(decodeQueueCursor('invalido')).toBeNull();
    expect(decodeQueueCursor(null)).toBeNull();
    expect(decodeQueueCursor(encodeQueueCursor({ submittedAt: null, id: '2222' }))).toEqual({
      submittedAt: null,
      id: '2222',
    });
  });

  it('devolve so a pagina e o cursor quando ha mais linhas', () => {
    const occurrences = Array.from({ length: 6 }, (_, index) => ({
      id: `o${index}`,
      child_id: 'c1',
      local_date: '2026-12-22',
      title: `Tarefa ${index}`,
      scheduled_time: null,
      points_base: 10,
      status: 'aguardandoResponsavel',
      wait_reason: 'exigida',
      round: 1,
      submitted_at: `2026-12-22T10:0${index}:00Z`,
      feedback: null,
    }));
    const page = buildQueuePage(occurrences, [], [], 5);
    expect(page.items.map((i) => i.id)).toEqual(['o0', 'o1', 'o2', 'o3', 'o4']);
    expect(page.nextCursor).toEqual({ submittedAt: '2026-12-22T10:04:00Z', id: 'o4' });
    expect(buildQueuePage(occurrences.slice(0, 5), [], [], 5).nextCursor).toBeNull();
  });

  it('monta resposta e tempo gasto derivado dos eventos sem trazer gabarito', () => {
    const occurrence = {
      id: 'o1',
      child_id: 'c1',
      local_date: '2026-12-22',
      title: 'Ler livro',
      scheduled_time: '08:00:00',
      points_base: 24,
      status: 'aguardandoResponsavel',
      wait_reason: 'dissertativa',
      round: 2,
      submitted_at: '2026-12-22T12:00:00Z',
      feedback: 'Capitulo 3',
    };
    const steps = [
      {
        occurrence_id: 'o1',
        step_id: 's1',
        position: 1,
        kind: 'essay',
        completed: true,
        last_answer: 'Resposta da crianca',
        last_result: null,
        attempts: 1,
      },
    ];
    const events = [
      {
        id: 'e1',
        occurrence_id: 'o1',
        type: 'OccurrenceStarted',
        actor_id: 'c1',
        feedback: null,
        detail: null,
        created_at: '2026-12-22T12:00:00Z',
      },
      {
        id: 'e2',
        occurrence_id: 'o1',
        type: 'TimerPaused',
        actor_id: 'c1',
        feedback: null,
        detail: 'appExit',
        created_at: '2026-12-22T12:00:03Z',
      },
      {
        id: 'e3',
        occurrence_id: 'o1',
        type: 'TimerResumed',
        actor_id: 'c1',
        feedback: null,
        detail: null,
        created_at: '2026-12-22T15:00:03Z',
      },
      {
        id: 'e4',
        occurrence_id: 'o1',
        type: 'OccurrenceSubmitted',
        actor_id: 'c1',
        feedback: null,
        detail: null,
        created_at: '2026-12-22T15:00:06Z',
      },
    ];
    const page = buildQueuePage([occurrence], steps, events, 5);
    const item = page.items[0]!;
    expect(item.responseTexts).toEqual(['Resposta da crianca', 'Capitulo 3']);
    expect(item.spentMs).toBe(6000);
    expect(JSON.stringify(page)).not.toMatch(/gabarito|correctAnswer|correct_answer/i);

    // Mesmo que uma linha inesperada chegue, o adapter so projeta colunas conhecidas.
    const withSecret = buildQueuePage(
      [{ ...occurrence, correct_answer: 'B', answer_key: 'B' }],
      [{ ...steps[0]!, correct_answer: 'B' }],
      events,
      5,
    );
    expect(JSON.stringify(withSecret)).not.toMatch(/correct_answer|answer_key|"B"/);
    expect(mapOccurrenceCommandPayload({ occurrenceId: 'o1', status: 'aprovada', pointsBase: 24, pointsGranted: 12 })).toEqual({
      occurrenceId: 'o1',
      status: 'aprovada',
      pointsBase: 24,
      pointsGranted: 12,
    });
    expect(mapOccurrenceCommandPayload(null)).toBeNull();
  });
});
