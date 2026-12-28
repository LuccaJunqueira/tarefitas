import { fireEvent, render, screen } from '@testing-library/react';
import { ComplexityProvider } from './complexity';
import { SimpleStepper } from './simple-stepper';

describe('modo simples (estrutural)', () => {
  const steps = [<p key="a">Primeira coisa</p>, <p key="b">Segunda coisa</p>];
  const labels = ['Primeira', 'Segunda'];

  it('no modo padrao mostra tudo de uma vez', () => {
    render(
      <ComplexityProvider simple={false}>
        <SimpleStepper steps={steps} labels={labels} />
      </ComplexityProvider>,
    );
    expect(screen.getByText('Primeira coisa')).toBeTruthy();
    expect(screen.getByText('Segunda coisa')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Proxima' })).toBeNull();
  });

  it('no modo simples mostra uma etapa por vez e permite avancar e voltar', () => {
    render(
      <ComplexityProvider simple={true}>
        <SimpleStepper steps={steps} labels={labels} />
      </ComplexityProvider>,
    );
    expect(screen.getByText('Primeira coisa')).toBeTruthy();
    expect(screen.queryByText('Segunda coisa')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('1 de 2');
    fireEvent.click(screen.getByRole('button', { name: 'Proxima' }));
    expect(screen.queryByText('Primeira coisa')).toBeNull();
    expect(screen.getByText('Segunda coisa')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Proxima' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }));
    expect(screen.getByText('Primeira coisa')).toBeTruthy();
  });
});
