import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { EmptyState } from './EmptyState';
import { Button } from './Button';

describe('EmptyState', () => {
  it('renderiza titulo, descricao e acao', () => {
    render(
      <EmptyState
        imageSrc="/brand/empty-store.svg"
        imageAlt=""
        title="Loja vazia"
        description="Quando houver recompensas, elas aparecem aqui."
        action={<Button>Adicionar recompensa</Button>}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Loja vazia' })).toBeTruthy();
    expect(screen.getByText('Quando houver recompensas, elas aparecem aqui.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Adicionar recompensa' })).toBeTruthy();
  });

  it('marca ilustracao decorativa como aria-hidden', () => {
    const { container } = render(
      <EmptyState imageSrc="/brand/empty-404.svg" imageAlt="" title="Nada por aqui" />,
    );
    const img = container.querySelector('img');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('aria-hidden')).toBe('true');
  });
});
