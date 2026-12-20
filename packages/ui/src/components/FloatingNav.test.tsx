import { render, screen } from '@testing-library/react';
import { FloatingNav } from './FloatingNav';

describe('FloatingNav', () => {
  it('marca o link atual com aria-current', () => {
    render(
      <FloatingNav
        currentPath="/tarefas/aguardando"
        items={[
          { href: '/painel', label: 'Painel' },
          { href: '/tarefas', label: 'Tarefas' },
        ]}
      />,
    );
    const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
    expect(nav.querySelectorAll('a')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Tarefas' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Painel' }).getAttribute('aria-current')).toBeNull();
  });
});
