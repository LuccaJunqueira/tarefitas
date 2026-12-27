import { render, screen } from '@testing-library/react';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
  usePathname: () => '/meu-dia',
}));

jest.mock('@/features/child-tasks/api', () => ({
  useGetMyDayQuery: () => ({
    data: {
      localDate: '2026-12-26',
      highlightedId: 'o1',
      items: [
        {
          id: 'o1',
          localDate: '2026-12-26',
          title: 'Arrumar a mochila',
          scheduledTime: '07:30',
          status: 'emAndamento',
          waitReason: null,
          feedback: null,
          pointsBase: 10,
        },
      ],
      overdue: [],
    },
    isLoading: false,
  }),
}));

import { MyDayScreen } from '@/features/child-tasks/my-day-screen';

describe('area da crianca', () => {
  it('renderiza o meu dia com a tarefa destacada', () => {
    render(
      <MyDayScreen
        initialData={{ localDate: '2026-12-26', items: [], overdue: [], highlightedId: null }}
      />,
    );

    expect(screen.getByRole('heading', { name: 'Meu dia' })).toBeTruthy();
    expect(screen.getByText('Arrumar a mochila')).toBeTruthy();
    expect(screen.getByText(/Em andamento/)).toBeTruthy();
  });
});
