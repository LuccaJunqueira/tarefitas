import { mapArchiveResult, mapChildRow, mapWeeklyPanel, sortChildren } from './adapters';

describe('children adapters', () => {
  it('mapeia e ordena criancas (ativas primeiro)', () => {
    const rows = [
      { id: 'b', display_name: 'Bia', avatar_key: null, archived_at: '2026-01-01', created_at: '2026-01-01' },
      { id: 'a', display_name: 'Ana', avatar_key: 'cat', archived_at: null, created_at: '2026-01-02' },
    ];
    const mapped = sortChildren(rows.map(mapChildRow));
    expect(mapped.map((c) => c.id)).toEqual(['a', 'b']);
    expect(mapped[0]).toMatchObject({ displayName: 'Ana', avatarKey: 'cat', archivedAt: null });
  });

  it('mapeia painel semanal sem campos extras', () => {
    const panel = mapWeeklyPanel({
      childId: 'c1',
      timeZone: 'America/Sao_Paulo',
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20',
      counts: { done: 1, pending: 2, awaiting: 3 },
      occurrences: [
        { id: 'o1', localDate: '2026-12-14', status: 'pendente', waitReason: null, title: 'X', scheduledTime: null, pointsBase: 5, pointsGranted: null, sourceType: 'template', requiresConfirmation: false, leaked: 'nope' },
        { id: 'bad' },
      ],
    });
    expect(panel).not.toBeNull();
    expect(panel?.counts).toEqual({ done: 1, pending: 2, awaiting: 3 });
    expect(panel?.occurrences).toHaveLength(1);
    expect(panel?.occurrences[0]).not.toHaveProperty('leaked');
  });

  it('mapeia resultado de arquivamento', () => {
    expect(mapArchiveResult({ childId: 'c1', archived: true })).toEqual({ childId: 'c1', archived: true });
    expect(mapArchiveResult({ nope: true })).toBeNull();
  });
});
