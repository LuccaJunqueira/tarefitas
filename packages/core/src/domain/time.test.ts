import { DomainError } from './errors.js';
import {
  addDays,
  compareLocalDates,
  daysBetween,
  instantFromDate,
  instantFromEpochMs,
  instantFromIso,
  instantToDate,
  instantToIso,
  localDate,
  localDateOf,
  localDateTimeOf,
  localTime,
  msBetween,
  addMs,
} from './time.js';

describe('Instant', () => {
  it('converte para Date e ISO sem perder o instante', () => {
    const value = instantFromIso('2026-03-02T12:00:00.000Z');
    expect(instantToIso(value)).toBe('2026-03-02T12:00:00.000Z');
    expect(instantToDate(value).toISOString()).toBe('2026-03-02T12:00:00.000Z');
    expect(instantFromDate(new Date('2026-03-02T12:00:00.000Z'))).toBe(value);
    expect(instantFromEpochMs(value)).toBe(value);
  });

  it('soma e mede milissegundos', () => {
    const start = instantFromIso('2026-03-02T12:00:00.000Z');
    const end = addMs(start, 90_000);
    expect(msBetween(start, end)).toBe(90_000);
  });

  it('recusa data invalida', () => {
    expect(() => instantFromIso('nao-e-data')).toThrow(DomainError);
    expect(() => instantFromDate(new Date('nao-e-data'))).toThrow(DomainError);
    expect(() => instantFromEpochMs(1.5)).toThrow(DomainError);
  });
});

describe('LocalDate', () => {
  it('aceita data real e recusa data impossivel', () => {
    expect(localDate('2026-02-28')).toBe('2026-02-28');
    expect(() => localDate('2026-02-30')).toThrow(DomainError);
    expect(() => localDate('2026-2-3')).toThrow(DomainError);
    expect(() => localDate('')).toThrow(DomainError);
  });

  it('soma dias e compara', () => {
    expect(addDays(localDate('2026-12-31'), 1)).toBe('2027-01-01');
    expect(daysBetween(localDate('2026-03-01'), localDate('2026-03-15'))).toBe(14);
    expect(compareLocalDates(localDate('2026-03-01'), localDate('2026-03-02'))).toBeLessThan(0);
  });

  it('recusa soma de dias nao inteira', () => {
    expect(() => addDays(localDate('2026-03-01'), 1.5)).toThrow(DomainError);
  });
});

describe('LocalTime', () => {
  it('aceita 00:00 e 23:59, recusa 24:00', () => {
    expect(localTime('00:00')).toBe('00:00');
    expect(localTime('23:59')).toBe('23:59');
    expect(() => localTime('24:00')).toThrow(DomainError);
    expect(() => localTime('9:00')).toThrow(DomainError);
    expect(() => localTime('09:60')).toThrow(DomainError);
  });
});

describe('fuso explicito', () => {
  it('usa o fuso informado, nao o da maquina', () => {
    const instant = instantFromIso('2026-12-01T02:30:00.000Z');
    expect(localDateOf(instant, 'UTC')).toBe('2026-12-01');
    expect(localDateOf(instant, 'America/Sao_Paulo')).toBe('2026-11-30');
  });

  it('recusa fuso desconhecido', () => {
    expect(() => localDateOf(instantFromIso('2026-03-02T12:00:00.000Z'), 'Marte/Olympus')).toThrow(
      DomainError,
    );
    expect(() =>
      localDateTimeOf(instantFromIso('2026-03-02T12:00:00.000Z'), 'Marte/Olympus'),
    ).toThrow(DomainError);
  });

  it('atravessa a entrada do horario de verao de Nova York em 08/03/2026', () => {
    // 06:59Z ainda e 01:59 EST (UTC-5); 07:00Z ja e 03:00 EDT (UTC-4).
    const before = localDateTimeOf(instantFromIso('2026-03-08T06:59:00.000Z'), 'America/New_York');
    const after = localDateTimeOf(instantFromIso('2026-03-08T07:00:00.000Z'), 'America/New_York');

    expect(before).toEqual({ date: '2026-03-08', time: '01:59' });
    expect(after).toEqual({ date: '2026-03-08', time: '03:00' });
  });

  it('atravessa a saida do horario de verao de Nova York em 01/11/2026', () => {
    // 01:30 acontece duas vezes: 05:30Z em EDT e 06:30Z em EST.
    const first = localDateTimeOf(instantFromIso('2026-11-01T05:30:00.000Z'), 'America/New_York');
    const second = localDateTimeOf(instantFromIso('2026-11-01T06:30:00.000Z'), 'America/New_York');

    expect(first).toEqual({ date: '2026-11-01', time: '01:30' });
    expect(second).toEqual({ date: '2026-11-01', time: '01:30' });
  });

  it('mantem o dia local correto perto da meia-noite', () => {
    expect(localDateOf(instantFromIso('2026-03-08T04:30:00.000Z'), 'America/New_York')).toBe(
      '2026-03-07',
    );
    expect(localDateOf(instantFromIso('2026-03-08T05:30:00.000Z'), 'America/New_York')).toBe(
      '2026-03-08',
    );
  });
});
