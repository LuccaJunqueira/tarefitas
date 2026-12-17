import { render, screen } from '@testing-library/react';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));

import PainelPage from './page';

describe('area dos pais', () => {
  it('renderiza o painel', () => {
    render(<PainelPage />);
    expect(screen.getByRole('heading', { name: 'Painel (m?nimo)' })).toBeTruthy();
  });
});
