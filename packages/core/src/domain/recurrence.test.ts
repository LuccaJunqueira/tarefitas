import { DomainError } from './errors.js';
import {
  everyNDaysRecurrence,
  occurrenceDates,
  singleRecurrence,
  weekdayOf,
  weeklyRecurrence,
} from './recurrence.js';
import { localDate } from './time.js';

const day = localDate;

describe('Recurrence', () => {
  it('semanal gera um ou mais dias dentro da janela', () => {
    const dates = occurrenceDates(
      weeklyRecurrence(['mon', 'wed']),
      day('2026-03-02'),
      day('2026-03-02'),
      day('2026-03-09'),
    );

    expect(dates).toEqual(['2026-03-02', '2026-03-04', '2026-03-09']);
  });

  it('a cada 15 e 30 dias conta a partir de startsOn', () => {
    expect(
      occurrenceDates(
        everyNDaysRecurrence(15),
        day('2026-03-02'),
        day('2026-03-02'),
        day('2026-04-02'),
      ),
    ).toEqual(['2026-03-02', '2026-03-17', '2026-04-01']);

    expect(
      occurrenceDates(
        everyNDaysRecurrence(30),
        day('2026-03-02'),
        day('2026-03-02'),
        day('2026-05-02'),
      ),
    ).toEqual(['2026-03-02', '2026-04-01', '2026-05-01']);
  });

  it('unica gera so a data marcada', () => {
    expect(
      occurrenceDates(
        singleRecurrence(day('2026-03-04')),
        day('2026-03-02'),
        day('2026-03-02'),
        day('2026-03-09'),
      ),
    ).toEqual(['2026-03-04']);
  });

  it('nao gera retroativa quando a data ja passou', () => {
    expect(
      occurrenceDates(
        singleRecurrence(day('2026-03-01')),
        day('2026-03-01'),
        day('2026-03-02'),
        day('2026-03-09'),
      ),
    ).toEqual([]);
  });

  it('nao gera antes de startsOn', () => {
    expect(
      occurrenceDates(
        weeklyRecurrence(['mon']),
        day('2026-03-09'),
        day('2026-03-02'),
        day('2026-03-09'),
      ),
    ).toEqual(['2026-03-09']);
  });

  it('recusa dias vazios, repetidos ou invalidos', () => {
    expect(() => weeklyRecurrence([])).toThrow(DomainError);
    expect(() => weeklyRecurrence(['mon', 'mon'])).toThrow(DomainError);
    expect(() => weeklyRecurrence(['funday' as never])).toThrow(DomainError);
    expect(() => everyNDaysRecurrence(7 as never)).toThrow(DomainError);
  });

  it('identifica o dia da semana sem depender do fuso do processo', () => {
    expect(weekdayOf(day('2026-03-02'))).toBe('mon');
    expect(weekdayOf(day('2026-03-08'))).toBe('sun');
  });

  it('devolve vazio quando a janela esta invertida', () => {
    expect(
      occurrenceDates(
        weeklyRecurrence(['mon']),
        day('2026-03-02'),
        day('2026-03-09'),
        day('2026-03-02'),
      ),
    ).toEqual([]);
  });
});
