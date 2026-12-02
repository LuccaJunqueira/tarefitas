import { render, screen } from '@testing-library/react';

import NotFound from './not-found';

describe('pagina 404', () => {
  it('renderiza o aviso e os dois caminhos de volta', () => {
    render(<NotFound />);

    expect(screen.getByRole('heading', { name: 'Pagina nao encontrada' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'painel' }).getAttribute('href')).toBe('/painel');
    expect(screen.getByRole('link', { name: 'meu dia' }).getAttribute('href')).toBe('/meu-dia');
  });
});
