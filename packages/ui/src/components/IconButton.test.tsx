import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { IconButton } from './IconButton';

function XIcon() {
  return <svg data-testid="x" />;
}

describe('IconButton', () => {
  it('exige nome acessivel via aria-label', () => {
    render(<IconButton label="Fechar" icon={<XIcon />} />);
    const btn = screen.getByRole('button', { name: 'Fechar' });
    expect(btn.getAttribute('aria-label')).toBe('Fechar');
  });

  it('tem alvo minimo por tokens (44/56px)', async () => {
    const { density } = await import('../tokens');
    expect(density.parent.targetMin).toBe('2.75rem');
    expect(density.child.targetMin).toBe('3.5rem');
  });
});
