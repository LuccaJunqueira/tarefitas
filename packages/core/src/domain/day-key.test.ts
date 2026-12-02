import { dayKey } from './day-key.js';

describe('dayKey', () => {
  // 2026-12-01T02:30:00Z: em Sao Paulo (UTC-3) ainda e 30/11.
  const instant = new Date('2026-12-01T02:30:00.000Z');

  it('usa o fuso informado, nao o fuso da maquina', () => {
    expect(dayKey(instant, 'UTC')).toBe('2026-12-01');
    expect(dayKey(instant, 'America/Sao_Paulo')).toBe('2026-11-30');
  });

  it('formata datas com zero a esquerda', () => {
    expect(dayKey(new Date('2026-01-05T12:00:00.000Z'), 'UTC')).toBe('2026-01-05');
  });

  it('recusa data invalida', () => {
    expect(() => dayKey(new Date('nao-e-data'), 'UTC')).toThrow(RangeError);
  });

  it('recusa fuso desconhecido', () => {
    expect(() => dayKey(instant, 'Marte/Olympus')).toThrow(RangeError);
  });
});
