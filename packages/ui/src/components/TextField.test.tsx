import { describe, expect, it } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { TextField } from './TextField';

describe('TextField', () => {
  it('associa label ao input e expoe erro', () => {
    render(<TextField label="Nome" error="Obrigatorio" />);
    const input = screen.getByLabelText('Nome') as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toContain('Obrigatorio');
  });
});
