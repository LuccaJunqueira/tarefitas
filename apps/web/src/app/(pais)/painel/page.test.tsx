// Sem hoisting de `jest.mock` no transformer do projeto: registrar antes dos imports.
const mockRpcs: { name: string; args: unknown }[] = [];
const mockInvokes: { name: string; body: unknown }[] = [];
let mockHasDemo = false;
let mockDemoResult: unknown = { ok: true, seeded: true };
let mockDemoError: unknown = null;
let mockAccessError: unknown = null;

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

jest.mock('@/features/children/api', () => ({
  useListChildrenQuery: () => ({
    data: [{ id: 'c1', displayName: 'Ana', archivedAt: null }],
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
  useHasActiveDemoSeedQuery: () => ({ data: mockHasDemo }),
  useLoadDemoSeedMutation: () => [
    async () => {
      mockRpcs.push({ name: 'load_demo_seed', args: {} });
      return mockDemoError ? { error: mockDemoError } : { data: mockDemoResult };
    },
    { isLoading: false },
  ],
  useClearDemoSeedMutation: () => [
    async () => {
      mockRpcs.push({ name: 'clear_demo_seed', args: {} });
      return mockDemoError ? { error: mockDemoError } : { data: mockDemoResult };
    },
    { isLoading: false },
  ],
  useArchiveChildMutation: () => [jest.fn(), { isLoading: false }],
  useRestoreChildMutation: () => [jest.fn(), { isLoading: false }],
}));

jest.mock('@/shared/supabase/browser', () => ({
  createClient: () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'parent-1' } }, error: null }) },
    rpc: async (name: string, args?: unknown) => {
      mockRpcs.push({ name, args });
      if (name === 'create_child') return { data: 'c2', error: null };
      if (name === 'create_child_invite' || name === 'create_guardian_invite') {
        return { data: { token: 'secret-token' }, error: null };
      }
      return { data: { ok: true }, error: null };
    },
    functions: {
      invoke: async (name: string, options?: { body?: unknown }) => {
        mockInvokes.push({ name, body: options?.body });
        return mockAccessError ? { data: null, error: mockAccessError } : { data: { ok: true }, error: null };
      },
    },
  }),
}));

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import PainelPage from './page';

beforeEach(() => {
  mockRpcs.length = 0;
  mockInvokes.length = 0;
  mockHasDemo = false;
  mockDemoResult = { ok: true, seeded: true };
  mockDemoError = null;
  mockAccessError = null;
});

describe('area dos pais', () => {
  it('renderiza o painel da familia', () => {
    render(<PainelPage />);
    expect(screen.getByRole('heading', { name: 'Painel da familia' })).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
  });

  it('carrega exemplos sem enviar id de familia e informa o resultado', async () => {
    render(<PainelPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Carregar exemplos' }));
    await waitFor(() => expect(screen.getByText(/Exemplos carregados/)).toBeTruthy());
    expect(mockRpcs).toEqual([{ name: 'load_demo_seed', args: {} }]);
  });

  it('oferece remover exemplos quando ja estao carregados', async () => {
    mockHasDemo = true;
    mockDemoResult = { ok: true, cleared: true };
    render(<PainelPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Remover exemplos' }));
    await waitFor(() => expect(screen.getByText(/Exemplos removidos/)).toBeTruthy());
    expect(mockRpcs).toEqual([{ name: 'clear_demo_seed', args: {} }]);
  });

  it('mostra mensagem generica se a carga de exemplos falhar', async () => {
    mockDemoError = { message: 'permissao negada para outra familia' };
    render(<PainelPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Carregar exemplos' }));
    await waitFor(() => expect(screen.getByText('Nao foi possivel carregar os exemplos. Tente de novo.')).toBeTruthy());
    expect(screen.queryByText(/outra familia/)).toBeNull();
  });

  it('mostra o convite uma vez, com botao copiar', async () => {
    render(<PainelPage />);
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    fireEvent.change(screen.getByLabelText('Nome da crianca'), { target: { value: 'Bia' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar crianca e gerar convite' }));
    await waitFor(() => expect(screen.getByText(/Link do convite \(mostrado uma vez\)/)).toBeTruthy());
    expect(screen.getByRole('link', { name: /convite#t=secret-token/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar link' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/crianca/c2/convite#t=secret-token')));
  });

  it('redefine o PIN pela Edge existente e informa o encerramento das sessoes', async () => {
    render(<PainelPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Redefinir PIN' }));
    fireEvent.change(screen.getByLabelText('Novo PIN de Ana'), { target: { value: '1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar novo PIN' }));
    await waitFor(() => expect(screen.getByText(/PIN redefinido/)).toBeTruthy());
    expect(mockInvokes).toEqual([
      { name: 'revoke-child-access', body: { action: 'reset_pin', child_id: 'c1', pin: '1234' } },
    ]);
    expect(screen.queryByDisplayValue('1234')).toBeNull();
  });

  it('recusa PIN fora do formato antes de chamar a Edge', () => {
    render(<PainelPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Redefinir PIN' }));
    fireEvent.change(screen.getByLabelText('Novo PIN de Ana'), { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar novo PIN' }));
    expect(screen.getByText('O PIN precisa ter 4 numeros.')).toBeTruthy();
    expect(mockInvokes).toHaveLength(0);
  });

  it('revoga convite pendente pela Edge e nao revela detalhe do erro', async () => {
    mockAccessError = { message: 'detalhe interno' };
    render(<PainelPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Revogar convite' }));
    await waitFor(() => expect(screen.getByText('Nao foi possivel concluir. Tente de novo.')).toBeTruthy());
    expect(mockInvokes).toEqual([
      { name: 'revoke-child-access', body: { action: 'revoke_invite', child_id: 'c1' } },
    ]);
    expect(screen.queryByText(/detalhe interno/)).toBeNull();
  });
});
