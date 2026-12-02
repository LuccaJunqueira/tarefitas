import { render, screen } from '@testing-library/react';

import PainelPage from './page';

describe('area dos pais', () => {
  it('renderiza o painel', () => {
    render(<PainelPage />);

    expect(screen.getByRole('heading', { name: 'Painel dos pais' })).toBeTruthy();
  });
});
