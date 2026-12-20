import { render, screen } from '@testing-library/react';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('./api', () => ({
  useListChildrenQuery: () => ({ data: [{ id: 'c1', displayName: 'Ana', avatarKey: null, archivedAt: null, createdAt: '2026-01-01' }], isLoading: false, isError: false }),
  useGetWeeklyPanelQuery: () => ({
    data: {
      childId: 'c1',
      timeZone: 'America/Sao_Paulo',
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20',
      counts: { done: 1, pending: 1, awaiting: 0 },
      occurrences: [
        { id: 'o1', localDate: '2026-12-14', status: 'aprovada', waitReason: null, title: 'Arrumar a cama', scheduledTime: '08:00:00', pointsBase: 10, pointsGranted: 10, sourceType: 'template', requiresConfirmation: true },
        { id: 'o2', localDate: '2026-12-15', status: 'pendente', waitReason: null, title: 'Ler livro', scheduledTime: null, pointsBase: 5, pointsGranted: null, sourceType: 'template', requiresConfirmation: false },
      ],
    },
    isLoading: false,
    isError: false,
  }),
}));

import { PanelScreen } from './panel-screen';

describe('PanelScreen', () => {
  it('mostra contagens e ocorrencias da semana', () => {
    render(<PanelScreen childId="c1" weekStart="2026-12-14" />);
    expect(screen.getByRole('heading', { name: 'Painel da semana: Ana' })).toBeTruthy();
    expect(screen.getAllByText('Feitas').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Pendentes').length).toBeGreaterThan(0);
    expect(screen.getByText('Arrumar a cama')).toBeTruthy();
    expect(screen.getByText('Ler livro')).toBeTruthy();
    expect(screen.getByText(/fuso America\/Sao_Paulo/)).toBeTruthy();
  });
});
