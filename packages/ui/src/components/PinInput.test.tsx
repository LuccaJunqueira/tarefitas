import { describe, expect, it } from '@jest/globals';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { PinInput } from './PinInput';

function Harness() {
  const [value, setValue] = useState('');
  return <PinInput value={value} onChange={setValue} length={4} label="PIN da crianca" />;
}

describe('PinInput', () => {
  it('tem nome acessivel por grupo e por digito', () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'PIN da crianca' })).toBeTruthy();
    expect(screen.getByLabelText('Digito 1 de 4')).toBeTruthy();
    expect(screen.getByLabelText('Digito 4 de 4')).toBeTruthy();
  });

  it('aceita digitacao e avanca o foco (teclado)', () => {
    render(<Harness />);
    const d1 = screen.getByLabelText('Digito 1 de 4') as HTMLInputElement;
    const d2 = screen.getByLabelText('Digito 2 de 4') as HTMLInputElement;
    d1.focus();
    fireEvent.change(d1, { target: { value: '1' } });
    expect(d1.value).toBe('1');
    expect(document.activeElement).toBe(d2);
  });

  it('backspace apaga e volta foco (teclado)', () => {
    render(<Harness />);
    const d1 = screen.getByLabelText('Digito 1 de 4') as HTMLInputElement;
    const d2 = screen.getByLabelText('Digito 2 de 4') as HTMLInputElement;
    const d3 = screen.getByLabelText('Digito 3 de 4') as HTMLInputElement;
    fireEvent.change(d1, { target: { value: '1' } });
    fireEvent.change(d2, { target: { value: '2' } });
    expect(document.activeElement).toBe(d3);
    fireEvent.keyDown(d3, { key: 'Backspace' });
    expect((screen.getByLabelText('Digito 2 de 4') as HTMLInputElement).value).toBe('');
    expect(document.activeElement).toBe(d2);
  });

  it('cola digitos', () => {
    render(<Harness />);
    const d1 = screen.getByLabelText('Digito 1 de 4') as HTMLInputElement;
    fireEvent.paste(d1, { clipboardData: { getData: () => '1234' } });
    expect((screen.getByLabelText('Digito 1 de 4') as HTMLInputElement).value).toBe('1');
    expect((screen.getByLabelText('Digito 4 de 4') as HTMLInputElement).value).toBe('4');
  });
});
