import { fireEvent, render, screen } from '@testing-library/react';

jest.mock('next/navigation', () => {
  const push = jest.fn();
  return { useRouter: () => ({ push }), __pushMock: push };
});

jest.mock('./api', () => {
  const weeklyPanel = {
    childId: 'c2',
    timeZone: 'America/Sao_Paulo',
    weekStart: '2026-12-14',
    weekEnd: '2026-12-20',
    counts: { done: 1, pending: 1, awaiting: 0 },
    occurrences: [
      {
        id: 'o1', localDate: '2026-12-14', status: 'aprovada', waitReason: null,
        title: 'Arrumar a cama', scheduledTime: '08:00:00', pointsBase: 10, pointsGranted: 10,
        sourceType: 'template', requiresConfirmation: true,
      },
      {
        id: 'o2', localDate: '2026-12-15', status: 'pendente', waitReason: null,
        title: 'Ler livro', scheduledTime: null, pointsBase: 5, pointsGranted: null,
        sourceType: 'template', requiresConfirmation: false,
      },
    ],
  };
  const useGetWeeklyPanelQuery = jest.fn(() => ({ data: weeklyPanel, isLoading: false, isError: false }));
  const useListChildrenQuery = jest.fn(() => ({
    data: [
      { id: 'c1', displayName: 'Ana', avatarKey: null, archivedAt: null, createdAt: '2026-01-01' },
      { id: 'c2', displayName: 'Bia', avatarKey: null, archivedAt: null, createdAt: '2026-01-02' },
    ],
    isLoading: false,
    isError: false,
  }));
  return { useGetWeeklyPanelQuery, useListChildrenQuery, __useGet: useGetWeeklyPanelQuery };
});

import * as api from './api';
import * as navigation from 'next/navigation';
import { PanelScreen } from './panel-screen';

const pushMock = (navigation as unknown as { __pushMock: jest.Mock }).__pushMock;
const useGetMock = (api as unknown as { __useGet: jest.Mock }).__useGet;

describe('PanelScreen', () => {
  it('mostra contagens e ocorrencias da semana', () => {
    render(<PanelScreen childId="c2" weekStart="2026-12-14" />);
    expect(screen.getByRole('heading', { name: 'Painel da semana: Bia' })).toBeTruthy();
    expect(screen.getAllByText('Feitas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pendentes').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Arrumar a cama').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Ler livro').length).toBeGreaterThan(0);
    expect(screen.getByText(/fuso America\/Sao_Paulo/)).toBeTruthy();
  });

  it('isolamento por crianca: consulta e titulo usam somente o childId da rota', () => {
    render(<PanelScreen childId="c2" weekStart="2026-12-14" />);
    expect(useGetMock).toHaveBeenCalledWith({ childId: 'c2', weekStart: '2026-12-14' });
    expect(useGetMock).not.toHaveBeenCalledWith({ childId: 'c1', weekStart: '2026-12-14' });
    expect(screen.getByRole('heading', { name: 'Painel da semana: Bia' })).toBeTruthy();
    expect(screen.queryByText('Painel da semana: Ana')).toBeNull();
  });

  it('troca de semana preserva a crianca na rota', () => {
    render(<PanelScreen childId="c2" weekStart="2026-12-14" />);
    fireEvent.click(screen.getByRole('button', { name: 'Próxima semana' }));
    expect(pushMock).toHaveBeenCalledWith('/filho/c2/painel?semana=2026-12-21');
  });

  it('fuso da familia marca como "ficou para tras" o que venceu em dia anterior', () => {
    render(<PanelScreen childId="c2" weekStart="2026-12-14" />);
    expect(screen.getAllByText('Ficou para trás').length).toBeGreaterThan(0);
  });

  it('mostra sete colunas no desktop e o DayToggle no mobile', () => {
    const { container } = render(<PanelScreen childId="c2" weekStart="2026-12-14" />);
    expect(container.querySelectorAll('.tf-week-desktop > section[aria-label^="Dia "]')).toHaveLength(7);
    expect(container.querySelector('.tf-week-mobile')).not.toBeNull();
    expect(screen.getByRole('group', { name: 'Escolha o dia' })).toBeTruthy();
  });
});
