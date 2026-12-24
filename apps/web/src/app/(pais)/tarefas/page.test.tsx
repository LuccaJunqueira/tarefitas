import { render, screen } from '@testing-library/react';

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

jest.mock('@/shared/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ single: async () => ({ data: { time_zone: 'America/Sao_Paulo' } }) }) }),
  }),
}));

jest.mock('@/features/tasks/queue-screen', () => ({
  QueueScreen: () => <div>Conteudo aguardando</div>,
}));
jest.mock('@/features/tasks/editor/completed-screen', () => ({
  CompletedScreen: () => <div>Conteudo concluidas</div>,
}));
jest.mock('@/features/tasks/editor/manage-screen', () => ({
  ManageScreen: ({ timeZone }: { timeZone: string }) => <div>Gerenciar em {timeZone}</div>,
}));

import TarefasPage from './page';

async function renderWithAba(aba?: string) {
  const element = await TarefasPage({ searchParams: Promise.resolve({ aba }) });
  return render(element);
}

describe('tarefas: abas por URL', () => {
  it('padrao aguardando quando aba ausente ou invalida', async () => {
    const { unmount } = await renderWithAba();
    expect(screen.getByText('Conteudo aguardando')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Aguardando' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Gerenciar' }).getAttribute('aria-current')).toBeNull();
    unmount();

    await renderWithAba('inexistente');
    expect(screen.getByText('Conteudo aguardando')).toBeTruthy();
  });

  it('renderiza somente a secao da aba escolhida e passa o fuso da familia', async () => {
    const { unmount } = await renderWithAba('concluidas');
    expect(screen.getByText('Conteudo concluidas')).toBeTruthy();
    expect(screen.queryByText('Conteudo aguardando')).toBeNull();
    expect(screen.getByRole('link', { name: 'Concluídas' }).getAttribute('aria-current')).toBe('page');
    unmount();

    await renderWithAba('gerenciar');
    expect(screen.getByText('Gerenciar em America/Sao_Paulo')).toBeTruthy();
    expect(screen.queryByText('Conteudo concluidas')).toBeNull();
  });
});
