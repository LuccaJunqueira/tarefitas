import { DomainError, domainError, isDomainError } from './errors.js';
import { feedback } from './feedback.js';
import { attempt, err, isErr, isOk, ok, unwrapOrThrow } from './result.js';
import { AT, parentId } from './__fixtures__.js';

describe('Result', () => {
  it('cria sucesso e erro e distingue os dois', () => {
    const success = ok(1);
    const failure = err(new DomainError('INVALID_ID', 'id invalido'));

    expect(isOk(success)).toBe(true);
    expect(isErr(success)).toBe(false);
    expect(isOk(failure)).toBe(false);
    expect(isErr(failure)).toBe(true);
  });

  it('attempt captura DomainError e deixa erro desconhecido escapar', () => {
    const captured = attempt(() => {
      throw new DomainError('INVALID_DATE', 'data invalida');
    });
    expect(captured.ok).toBe(false);
    if (!captured.ok) {
      expect(captured.error.code).toBe('INVALID_DATE');
    }

    expect(attempt(() => 7)).toEqual(ok(7));

    expect(() =>
      attempt(() => {
        throw new SyntaxError('inesperado');
      }),
    ).toThrow('inesperado');
  });

  it('unwrapOrThrow devolve o valor ou lanca o erro', () => {
    expect(unwrapOrThrow(ok('ok'))).toBe('ok');
    const failure = err(new DomainError('INVALID_ID', 'id invalido'));
    expect(() => unwrapOrThrow(failure)).toThrow('id invalido');
  });
});

describe('DomainError', () => {
  it('carrega name e code estaveis', () => {
    const error = domainError('ROLE_NOT_ALLOWED', 'sem papel');
    expect(error).toBeInstanceOf(DomainError);
    expect(error.name).toBe('DomainError');
    expect(error.code).toBe('ROLE_NOT_ALLOWED');
  });

  it('isDomainError confere por code sem depender de instanceof', () => {
    const duplicate = Object.assign(new Error('x'), { code: 'STEP_NOT_FOUND' });

    expect(isDomainError(new DomainError('INVALID_ID', 'x'))).toBe(true);
    expect(isDomainError(new DomainError('INVALID_ID', 'x'), 'INVALID_ID')).toBe(true);
    expect(isDomainError(new DomainError('INVALID_ID', 'x'), 'INVALID_DATE')).toBe(false);
    expect(isDomainError(duplicate, 'STEP_NOT_FOUND')).toBe(true);

    expect(isDomainError('texto')).toBe(false);
    expect(isDomainError(undefined)).toBe(false);
    expect(isDomainError(new Error('sem code'))).toBe(false);
    expect(isDomainError({ code: 7 })).toBe(false);
  });
});

describe('feedback', () => {
  it('congela o recado valido', () => {
    const value = feedback({ message: 'Tente de novo.', at: AT, authorId: parentId });
    expect(value).toEqual({ message: 'Tente de novo.', at: AT, authorId: parentId });
    expect(Object.isFrozen(value)).toBe(true);
  });

  it('recusa recado vazio', () => {
    expect(() => feedback({ message: '   ', at: AT, authorId: parentId })).toThrow(
      'Feedback nao pode ficar vazio.',
    );
  });
});
