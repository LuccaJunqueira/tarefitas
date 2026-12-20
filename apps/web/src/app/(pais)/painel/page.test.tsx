import { render, screen } from '@testing-library/react';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

jest.mock('@/features/children/api', () => ({
  useListChildrenQuery: () => ({ data: [], isLoading: false, isError: false, refetch: jest.fn() }),
  useArchiveChildMutation: () => [jest.fn(), { isLoading: false }],
  useRestoreChildMutation: () => [jest.fn(), { isLoading: false }],
}));

import PainelPage from './page';

describe('area dos pais', () => {
  it('renderiza o painel da familia', () => {
    render(<PainelPage />);
    expect(screen.getByRole('heading', { name: 'Painel da familia' })).toBeTruthy();
    expect(screen.getByText('Nenhuma crianca por aqui ainda')).toBeTruthy();
  });
});
