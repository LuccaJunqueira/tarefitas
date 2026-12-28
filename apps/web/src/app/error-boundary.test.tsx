import { render, screen } from '@testing-library/react';
import ErrorPage from './error';
import GlobalError from './global-error';

describe('error boundaries neutros', () => {
  it('renderiza fallback local sem depender de banco', () => {
    const reset = jest.fn();
    render(<ErrorPage error={new Error('boom')} reset={reset} />);

    expect(screen.getByRole('heading', { name: 'Algo deu errado' })).toBeTruthy();
    screen.getByRole('button', { name: 'Tentar de novo' }).click();
    expect(reset).toHaveBeenCalled();
  });

  it('renderiza fallback global com html proprio', () => {
    const reset = jest.fn();
    render(<GlobalError error={new Error('boom')} reset={reset} />);

    expect(screen.getByRole('heading', { name: 'Algo deu errado' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
  });
});
