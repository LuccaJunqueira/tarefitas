// Sem hoisting de `jest.mock` no transformer do projeto: registrar antes dos imports.
jest.mock('@/features/children/api', () => ({
  useListChildrenQuery: () => ({
    data: [
      { id: 'c1', displayName: 'Ana', archivedAt: null },
      { id: 'c-archived', displayName: 'Bia', archivedAt: '2026-01-01T00:00:00Z' },
    ],
    isLoading: false,
    isError: false,
  }),
}));

jest.mock('./api', () => ({
  useGetFamilyProfilesQuery: () => ({
    data: [{ id: 'p1', displayName: 'Mae' }],
    isLoading: false,
    isError: false,
  }),
  useGetTaskCatalogQuery: () => ({
    data: catalogItems,
    isLoading: false,
    isError: false,
  }),
  useGetTaskEditQuery: (arg: { templateId: string }, options?: { skip?: boolean }) => {
    getTaskEditCalls.push({ templateId: arg.templateId, skipped: options?.skip === true });
    return { data: editItem, isLoading: false, isError: false };
  },
  useGetTaskVersionsQuery: (arg: { templateId: string }, options?: { skip?: boolean }) => ({
    data: options?.skip ? [] : versionsByTemplate[arg.templateId] ?? [],
    isLoading: false,
    isError: false,
  }),
  useGetEditPlanInputsQuery: () => ({ data: null, isLoading: false, isError: false }),
  useGetCompletedHistoryQuery: (filters: { cursor: string | null; status: string }) => {
    completedHistoryCalls.push(filters);
    return {
      data: filters.cursor
        ? { items: [completedItem('o2', '2026-12-21')], nextCursor: null }
        : { items: [completedItem('o1', '2026-12-22')], nextCursor: 'page-2' },
      isLoading: false,
      isError: false,
      isFetching: false,
    };
  },
  useGetOccurrenceTimelineQuery: (arg: { occurrenceId: string }) => {
    timelineCalls.push(arg.occurrenceId);
    return {
      data: {
        occurrenceId: arg.occurrenceId,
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
      isLoading: false,
      isError: false,
    };
  },
  useCreateTaskMutation: () => [jest.fn(), { isLoading: false }],
  useApplyTaskEditMutation: () => [jest.fn(), { isLoading: false }],
  useArchiveTaskMutation: () => [jest.fn(), { isLoading: false }],
}));

import { fireEvent, render, screen } from '@testing-library/react';
import { CompletedScreen } from './completed-screen';
import { ManageScreen } from './manage-screen';
import type { CompletedOccurrence, TaskCatalogItem, TaskVersionSummary } from './types';

const catalogItems: TaskCatalogItem[] = [];
const getTaskEditCalls: { templateId: string; skipped: boolean }[] = [];
const completedHistoryCalls: { cursor: string | null; status: string }[] = [];
const timelineCalls: string[] = [];
const versionsByTemplate: Record<string, TaskVersionSummary[]> = {};
let editItem: TaskCatalogItem | null = null;

const catalogItem: TaskCatalogItem = {
  templateId: 't1',
  childId: 'c1',
  archivedAt: null,
  versionId: 'v1',
  versionNumber: 1,
  title: 'Arrumar o quarto',
  icon: 'broom',
  category: 'casa',
  stepOrderMode: 'fixed',
  recurrenceKind: 'single',
  dueDate: '2026-12-23',
  weekdays: [],
  intervalDays: null,
  startsOn: '2026-12-23',
  scheduledTime: null,
  requiresConfirmation: false,
  pointsBase: 10,
  timerLimitMs: null,
  modifiedBy: 'p1',
  createdAt: '2026-12-23T00:00:00Z',
  steps: [{ key: 's1', kind: 'checklist', title: 'Lista', items: [{ key: 'i1', label: 'Cama' }] }],
};

function completedItem(id: string, localDate: string): CompletedOccurrence {
  return {
    id,
    childId: 'c1',
    title: `Tarefa ${id}`,
    localDate,
    status: 'aprovada',
    pointsBase: 10,
    pointsGranted: 10,
    submittedAt: '2026-12-22T10:00:00Z',
    finishedAt: '2026-12-22T10:05:00Z',
    feedback: null,
  };
}

beforeEach(() => {
  catalogItems.length = 0;
  getTaskEditCalls.length = 0;
  completedHistoryCalls.length = 0;
  for (const key of Object.keys(versionsByTemplate)) delete versionsByTemplate[key];
  editItem = null;
});

describe('Gerenciar', () => {
  it('so consulta get_task_edit ao abrir a edicao e mostra historico com modified_by', () => {
    catalogItems.push(catalogItem);
    versionsByTemplate.t1 = [
      { versionId: 'v2', versionNumber: 2, title: 'Arrumar', modifiedBy: 'p1', createdAt: '2026-12-24T00:00:00Z' },
      { versionId: 'v1', versionNumber: 1, title: 'Arrumar', modifiedBy: 'p2', createdAt: '2026-12-23T00:00:00Z' },
    ];

    render(<ManageScreen timeZone="UTC" />);
    expect(screen.getByText('Arrumar o quarto')).toBeTruthy();
    expect(getTaskEditCalls).toEqual([{ templateId: '', skipped: true }]);

    fireEvent.click(screen.getByRole('button', { name: 'Historico' }));
    expect(screen.getByText(/modificado por\s+Mae/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(getTaskEditCalls).toContainEqual({ templateId: 't1', skipped: false });
  });

  it('abre o formulario de edicao com gabarito quando get_task_edit responde', () => {
    catalogItems.push(catalogItem);
    editItem = {
      ...catalogItem,
      steps: [
        { key: 's1', kind: 'quiz', question: 'Cor?', correctAnswer: 'Azul', shieldEnabled: true },
      ],
    };

    render(<ManageScreen timeZone="UTC" />);
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(screen.getByRole('heading', { name: 'Editar tarefa (versao 1)' })).toBeTruthy();
    expect((screen.getByLabelText('Gabarito (opcional)') as HTMLInputElement).value).toBe('Azul');
  });
});

describe('Concluidas', () => {
  it('acumula paginas no Ver mais e reseta ao trocar filtro', () => {
    render(<CompletedScreen />);
    expect(screen.getByText('Tarefa o1')).toBeTruthy();
    expect(screen.queryByText('Tarefa o2')).toBeNull();
    expect(completedHistoryCalls[0]).toMatchObject({ cursor: null, status: 'todas' });

    fireEvent.click(screen.getByRole('button', { name: 'Ver mais' }));
    expect(completedHistoryCalls[1]).toMatchObject({ cursor: 'page-2', status: 'todas' });
    expect(screen.getByText('Tarefa o1')).toBeTruthy();
    expect(screen.getByText('Tarefa o2')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'aprovada' } });
    expect(completedHistoryCalls[2]).toMatchObject({ cursor: null, status: 'aprovada' });
    expect(screen.queryByText('Tarefa o2')).toBeNull();
  });

  it('abre o detalhe da ocorrencia com eventos e ajuste de pontos por responsavel', () => {
    timelineCalls.length = 0;
    render(<CompletedScreen />);
    expect(timelineCalls).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Ver detalhe' }));
    expect(timelineCalls).toEqual(['o1']);
    expect(screen.getByText('Linha do tempo')).toBeTruthy();
    expect(screen.getByText(/Pontos ajustados de 10 para 12 por Mae/)).toBeTruthy();
    expect(screen.getByText(/Aprovada · Mae/)).toBeTruthy();
    expect(screen.queryByText('Erro:')).toBeNull();
  });
});
