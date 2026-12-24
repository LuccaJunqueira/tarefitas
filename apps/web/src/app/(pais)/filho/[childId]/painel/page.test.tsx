let mockFamilyTimeZone = 'UTC';

jest.mock('@/shared/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ single: async () => ({ data: { time_zone: mockFamilyTimeZone } }) }) }),
  }),
}));

jest.mock('@/features/children/panel-screen', () => ({
  PanelScreen: ({ childId, weekStart }: { childId: string; weekStart: string }) => (
    <div>{`${childId} em ${weekStart}`}</div>
  ),
}));

import { render, screen } from '@testing-library/react';
import ChildPanelPage from './page';

async function renderPage(semana?: string) {
  const element = await ChildPanelPage({
    params: Promise.resolve({ childId: 'c1' }),
    searchParams: Promise.resolve(semana ? { semana } : {}),
  });
  return render(element);
}

describe('painel da semana da crianca', () => {
  beforeEach(() => {
    mockFamilyTimeZone = 'UTC';
  });

  it('calcula a semana inicial no fuso da familia, nao na data UTC', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-21T02:00:00Z'));
    try {
      // SP ainda e domingo (20/12); UTC ja e segunda (21/12).
      mockFamilyTimeZone = 'America/Sao_Paulo';
      const { unmount } = await renderPage();
      expect(screen.getByText('c1 em 2026-12-14')).toBeTruthy();
      unmount();

      mockFamilyTimeZone = 'UTC';
      await renderPage();
      expect(screen.getByText('c1 em 2026-12-21')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('respeita semana explicita na URL mesmo fora do fuso atual', async () => {
    const { unmount } = await renderPage('2026-12-07');
    expect(screen.getByText('c1 em 2026-12-07')).toBeTruthy();
    unmount();

    await renderPage('2026-12-10');
    expect(screen.getByText('c1 em 2026-12-07')).toBeTruthy();
  });
});
