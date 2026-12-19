import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { StatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('mostra rotulo e estado', () => {
    render(<StatusBadge status="returned" />);
    expect(screen.getByText('Voltou para voce')).toBeTruthy();
  });
});
