import { render, screen } from '@testing-library/react';

import MeuDiaPage from './page';

describe('area da crianca', () => {
  it('renderiza o meu dia', () => {
    render(<MeuDiaPage />);

    expect(screen.getByRole('heading', { name: 'Meu dia' })).toBeTruthy();
  });
});
