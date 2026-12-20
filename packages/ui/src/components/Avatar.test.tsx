import { render, screen } from '@testing-library/react';
import { Avatar } from './Avatar';

describe('Avatar', () => {
  it('mostra iniciais e rotulo acessivel', () => {
    render(<Avatar name="Ana Bia" />);
    const avatar = screen.getByRole('img', { name: 'Avatar de Ana Bia' });
    expect(avatar.textContent).toBe('AB');
  });

  it('aceita rotulo customizado', () => {
    render(<Avatar name="Ana" label="Responsavel Ana" />);
    expect(screen.getByRole('img', { name: 'Responsavel Ana' })).toBeTruthy();
  });
});
