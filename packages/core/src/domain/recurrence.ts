import { DomainError } from './errors.js';
import { addDays, daysBetween, type LocalDate, localDate } from './time.js';

export type Weekday = 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';

const WEEKDAYS: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export type Recurrence =
  | { readonly kind: 'single'; readonly dueDate: LocalDate }
  | { readonly kind: 'weekly'; readonly days: readonly Weekday[] }
  | { readonly kind: 'everyNDays'; readonly days: 15 | 30 };

export function singleRecurrence(dueDate: LocalDate): Recurrence {
  return Object.freeze({ kind: 'single' as const, dueDate: localDate(String(dueDate)) });
}

export function weeklyRecurrence(days: readonly Weekday[]): Recurrence {
  if (days.length === 0) {
    throw new DomainError('INVALID_RECURRENCE', 'Recorrencia semanal precisa de pelo menos um dia.');
  }

  const unique = new Set<Weekday>();
  for (const day of days) {
    if (!WEEKDAYS.includes(day)) {
      throw new DomainError('INVALID_RECURRENCE', `Dia da semana invalido: ${String(day)}.`);
    }
    unique.add(day);
  }

  if (unique.size !== days.length) {
    throw new DomainError('INVALID_RECURRENCE', 'Dias da semana nao podem se repetir.');
  }

  return Object.freeze({
    kind: 'weekly' as const,
    days: Object.freeze([...unique]),
  });
}

export function everyNDaysRecurrence(days: 15 | 30): Recurrence {
  if (days !== 15 && days !== 30) {
    throw new DomainError('INVALID_RECURRENCE', 'Recorrencia por intervalo aceita apenas 15 ou 30 dias.');
  }

  return Object.freeze({ kind: 'everyNDays' as const, days });
}

export function assertRecurrence(recurrence: Recurrence): void {
  switch (recurrence.kind) {
    case 'single':
      localDate(String(recurrence.dueDate));
      return;
    case 'weekly':
      weeklyRecurrence(recurrence.days);
      return;
    case 'everyNDays':
      everyNDaysRecurrence(recurrence.days);
      return;
    default:
      throw new DomainError('INVALID_RECURRENCE', 'Tipo de recorrencia desconhecido.');
  }
}

export function weekdayOf(date: LocalDate): Weekday {
  const index = new Date(`${String(date)}T00:00:00.000Z`).getUTCDay();
  return WEEKDAYS[index] ?? 'mon';
}

function matches(recurrence: Recurrence, startsOn: LocalDate, date: LocalDate): boolean {
  const offset = daysBetween(startsOn, date);
  if (offset < 0) {
    return false;
  }

  switch (recurrence.kind) {
    case 'single':
      return daysBetween(recurrence.dueDate, date) === 0;
    case 'weekly':
      return recurrence.days.includes(weekdayOf(date));
    case 'everyNDays':
      return offset % recurrence.days === 0;
    default:
      return false;
  }
}

/**
 * Datas de ocorrencia dentro da janela, contadas a partir de `startsOn`.
 *
 * Nunca gera retroativa: `from` e o piso, normalmente o dia local de hoje.
 */
export function occurrenceDates(
  recurrence: Recurrence,
  startsOn: LocalDate,
  from: LocalDate,
  to: LocalDate,
): LocalDate[] {
  assertRecurrence(recurrence);
  const validStartsOn = localDate(String(startsOn));
  const validFrom = localDate(String(from));
  const validTo = localDate(String(to));

  if (daysBetween(validFrom, validTo) < 0) {
    return [];
  }

  const first = daysBetween(validStartsOn, validFrom) > 0 ? validFrom : validStartsOn;
  const dates: LocalDate[] = [];

  for (let date = first; daysBetween(date, validTo) >= 0; date = addDays(date, 1)) {
    if (matches(recurrence, validStartsOn, date)) {
      dates.push(date);
    }
  }

  return dates;
}
