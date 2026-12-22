import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = {
  getQueue: jest.fn(),
  approve: jest.fn(),
  relaunch: jest.fn(),
  cancel: jest.fn(),
  respondToHelp: jest.fn(),
  grantMoreTime: jest.fn(),
  denyMoreTime: jest.fn(),
};

jest.mock('./api', () => ({
  useGetQueueQuery: (...args: unknown[]) => mocks.getQueue(...args),
  useApproveMutation: () => [mocks.approve],
  useRelaunchMutation: () => [mocks.relaunch],
  useCancelMutation: () => [mocks.cancel],
  useRespondToHelpMutation: () => [mocks.respondToHelp],
  useGrantMoreTimeMutation: () => [mocks.grantMoreTime],
  useDenyMoreTimeMutation: () => [mocks.denyMoreTime],
}));

import { QueueScreen, buttonsFor } from './queue-screen';
import type { QueueCursor, QueueItem } from './types';

function makeItem(overrides: Partial<QueueItem> = {}): QueueItem {
  const base = {
    id: 'o1',
    childId: 'c1',
    localDate: '2026-12-22',
    title: 'Arrumar a cama',
    scheduledTime: '08:00:00',
    pointsBase: 20,
    waitReason: 'exigida' as const,
    round: 1,
    submittedAt: '2026-12-22T10:00:00Z',
    feedback: null,
    responseTexts: ['Arrumei a cama e o travesseiro'],
    spentMs: 125_000,
    steps: [],
    events: [],
  };
  return { ...base, ...overrides };
}

function setQueue(items: readonly QueueItem[], nextCursor: QueueCursor | null = null, isLoading = false, isError = false) {
  mocks.getQueue.mockReturnValue({ data: { items, nextCursor }, isLoading, isError, isFetching: false, error: null });
}

describe('buttonsFor (motivo, nao status)', () => {
  it('habilita lote somente para exigida', () => {
    expect(buttonsFor('exigida').batch).toBe(true);
    for (const reason of ['dissertativa', 'respostaIncorreta', 'pedidoDeAjuda', 'pedidoDeTempo'] as const) {
      expect(buttonsFor(reason).batch).toBe(false);
    }
    expect(buttonsFor('dissertativa').approve).toBe(true);
    expect(buttonsFor('respostaIncorreta').relaunch).toBe(true);
    expect(buttonsFor('respostaIncorreta').approve).toBe(false);
    expect(buttonsFor('pedidoDeAjuda').help).toBe(true);
    expect(buttonsFor('pedidoDeTempo').time).toBe(true);
  });
});

describe('QueueScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mocks.approve.mockResolvedValue({ data: { status: 'aprovada' } });
    mocks.relaunch.mockResolvedValue({ data: { status: 'pendente' } });
    mocks.cancel.mockResolvedValue({ data: { status: 'cancelada' } });
    mocks.respondToHelp.mockResolvedValue({ data: { status: 'pendente' } });
    mocks.grantMoreTime.mockResolvedValue({ data: { status: 'pendente' } });
    mocks.denyMoreTime.mockResolvedValue({ data: { status: 'pendente' } });
    setQueue([]);
  });

  it('mostra resposta e tempo antes de aprovar, ajusta pontos e anuncia ganho do responsavel', async () => {
    setQueue([makeItem()]);
    render(<QueueScreen />);

    expect(screen.getByText('Arrumei a cama e o travesseiro')).toBeTruthy();
    expect(screen.getByText(/2 min 5 s \(estimado\)/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Pontos concedidos/), { target: { value: '35' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar' }));

    await waitFor(() => expect(mocks.approve).toHaveBeenCalledWith({ occurrenceId: 'o1', pointsGranted: 35 }));
    expect(await screen.findByText('Tarefa aprovada. Você ganhou 10 pontos')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('aprova em lote somente itens de exigida e anuncia o total', async () => {
    setQueue([
      makeItem({ id: 'o1', pointsBase: 20 }),
      makeItem({ id: 'o2', title: 'Ler livro', pointsBase: 10 }),
      makeItem({ id: 'o3', title: 'Resposta errada', waitReason: 'respostaIncorreta' }),
    ]);
    render(<QueueScreen />);

    expect(screen.getAllByLabelText(/Selecionar para aprovar em lote/)).toHaveLength(2);
    for (const checkbox of screen.getAllByLabelText(/Selecionar para aprovar em lote/)) {
      fireEvent.click(checkbox);
    }
    fireEvent.click(screen.getByRole('button', { name: /Aprovar selecionadas/ }));

    await waitFor(() => expect(mocks.approve).toHaveBeenCalledTimes(2));
    expect(mocks.approve).toHaveBeenCalledWith({ occurrenceId: 'o1' });
    expect(mocks.approve).toHaveBeenCalledWith({ occurrenceId: 'o2' });
    expect(screen.getByText('2 tarefas aprovadas. Você ganhou 15 pontos')).toBeTruthy();
  });

  it('valida pontos invalidos e mostra erro sem chamar RPC', async () => {
    setQueue([makeItem()]);
    render(<QueueScreen />);
    fireEvent.change(screen.getByLabelText(/Pontos concedidos/), { target: { value: '10001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar' }));

    expect(screen.getByRole('alert').textContent).toContain('inteiro entre 0 e 10000');
    expect(mocks.approve).not.toHaveBeenCalled();
  });

  it('mostra erro de RPC em texto e nao atualiza otimisticamente', async () => {
    setQueue([makeItem()]);
    mocks.approve.mockResolvedValue({ error: { message: 'sem permissao' } });
    render(<QueueScreen />);
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar' }));

    expect(await screen.findByText('sem permissao')).toBeTruthy();
    expect(screen.getByText('Arrumar a cama')).toBeTruthy();
  });

  it('pagina com Ver mais e preserva os itens ja carregados', async () => {
    setQueue([makeItem({ id: 'o1' })], { submittedAt: '2026-12-22T10:00:00Z', id: 'o1' });
    const { rerender } = render(<QueueScreen />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver mais' }));
    expect(mocks.getQueue).toHaveBeenLastCalledWith(expect.objectContaining({ cursor: expect.any(String) }));

    setQueue([makeItem({ id: 'o1' }), makeItem({ id: 'o2', title: 'Ler livro' })], null);
    rerender(<QueueScreen />);
    await waitFor(() => expect(screen.getByText('Ler livro')).toBeTruthy());
    expect(screen.getByText('Arrumar a cama')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver mais' })).toBeNull();
  });

  it('oferece so as acoes compativeis com cada motivo', () => {
    setQueue([
      makeItem({ id: 'o4', title: 'Pedido de ajuda', waitReason: 'pedidoDeAjuda' }),
      makeItem({ id: 'o5', title: 'Pedido de tempo', waitReason: 'pedidoDeTempo' }),
    ]);
    render(<QueueScreen />);
    expect(screen.getAllByRole('button', { name: 'Enviar resposta' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Conceder mais tempo' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Negar mais tempo' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Aprovar' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Aprovar selecionadas (0)' })).toBeNull();
  });

  it('mostra erro de carregamento em texto', () => {
    setQueue([], null, true);
    const { rerender } = render(<QueueScreen />);
    expect(screen.getByText('Carregando fila...')).toBeTruthy();

    mocks.getQueue.mockReturnValue({ data: undefined, isLoading: false, isError: true, isFetching: false, error: { message: 'offline' } });
    rerender(<QueueScreen />);
    expect(screen.getByText(/Não foi possível carregar a fila/)).toBeTruthy();
    expect(screen.getByText(/offline/)).toBeTruthy();
  });
});
