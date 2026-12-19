import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { LogoSymbol } from './LogoSymbol';

describe('LogoSymbol', () => {
  it('tem nome acessivel quando title ? informado', () => {
    render(<LogoSymbol title="Tarefitas" />);
    expect(screen.getByRole('img', { name: 'Tarefitas' })).toBeTruthy();
  });

  it('fica decorativo (sem role img) quando sem title', () => {
    const { container } = render(<LogoSymbol />);
    expect(container.querySelector('[role="img"]')).toBeNull();
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('gera ids de mask ?nicos por inst?ncia', () => {
    const { container } = render(
      <div>
        <LogoSymbol />
        <LogoSymbol />
      </div>,
    );
    const masks = Array.from(container.querySelectorAll('mask')).map((m) => m.id);
    expect(masks).toHaveLength(2);
    expect(masks[0]).toBeTruthy();
    expect(masks[0]).not.toBe(masks[1]);
    const uses = Array.from(container.querySelectorAll('g[mask]')).map((g) => g.getAttribute('mask'));
    expect(uses[0]).toContain(masks[0]);
    expect(uses[1]).toContain(masks[1]);
  });
});
