import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { Button } from './Button';
import { density } from '../tokens';

describe('Button', () => {
  it('renderiza com nome acessivel e tipo button por padrao', () => {
    render(<Button>Salvar</Button>);
    const btn = screen.getByRole('button', { name: 'Salvar' });
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('type')).toBe('button');
  });

  it('expoe estado desabilitado', () => {
    render(<Button disabled>Salvar</Button>);
    const btn = screen.getByRole('button', { name: 'Salvar' }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });

  it('tokens definem alvo minimo 44px (parent) e 56px (child)', () => {
    expect(density.parent.targetMin).toBe('2.75rem');
    expect(density.child.targetMin).toBe('3.5rem');
  });
});
