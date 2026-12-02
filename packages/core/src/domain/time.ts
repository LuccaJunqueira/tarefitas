import { dayKey } from './day-key.js';
import { DomainError } from './errors.js';

/**
 * Instante absoluto em UTC, em milissegundos desde 1970.
 *
 * Nunca representa um dia de calendario: para isso existe `LocalDate`.
 */
export type Instant = number & { readonly __brand: 'Instant' };

/** Dia de calendario no formato `AAAA-MM-DD`, sem fuso. */
export type LocalDate = string & { readonly __brand: 'LocalDate' };

/** Hora de calendario no formato `HH:mm`, sem fuso. */
export type LocalTime = string & { readonly __brand: 'LocalTime' };

export type LocalDateTime = { readonly date: LocalDate; readonly time: LocalTime };

export function instantFromEpochMs(value: number): Instant {
  if (!Number.isInteger(value)) {
    throw new DomainError('INVALID_DATE', 'Instante precisa ser um numero inteiro de milissegundos.');
  }

  return value as Instant;
}

export function instantFromDate(date: Date): Instant {
  const value = date.getTime();
  if (!Number.isFinite(value)) {
    throw new DomainError('INVALID_DATE', 'Data invalida.');
  }

  return value as Instant;
}

export function instantFromIso(value: string): Instant {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) {
    throw new DomainError('INVALID_DATE', `Instante invalido: ${value}.`);
  }

  return ms as Instant;
}

export function instantToDate(value: Instant): Date {
  return new Date(value);
}

export function instantToIso(value: Instant): string {
  return new Date(value).toISOString();
}

export function addMs(value: Instant, milliseconds: number): Instant {
  return (value + milliseconds) as Instant;
}

export function msBetween(from: Instant, to: Instant): number {
  return to - from;
}

function assertTimeZone(timeZone: string): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date(0));
  } catch {
    throw new DomainError('INVALID_TIME_ZONE', `Fuso desconhecido: ${timeZone}.`);
  }
}

export function localDate(value: string): LocalDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) {
    throw new DomainError('INVALID_DATE', `Data local invalida: ${value}.`);
  }

  const year = Number(match[1]!);
  const month = Number(match[2]!);
  const day = Number(match[3]!);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new DomainError('INVALID_DATE', `Data local invalida: ${value}.`);
  }

  return value as LocalDate;
}

export function localTime(value: string): LocalTime {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new DomainError('INVALID_TIME', `Hora local invalida: ${value}.`);
  }

  return value as LocalTime;
}

function dateParts(value: LocalDate): { year: number; month: number; day: number } {
  const [year, month, day] = String(value).split('-').map(Number);
  return { year: year!, month: month!, day: day! };
}

function utcDateOf(value: LocalDate): Date {
  const { year, month, day } = dateParts(value);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function localDateOf(instant: Instant, timeZone: string): LocalDate {
  assertTimeZone(timeZone);
  return localDate(dayKey(instantToDate(instant), timeZone));
}

export function localDateTimeOf(instant: Instant, timeZone: string): LocalDateTime {
  assertTimeZone(timeZone);

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instantToDate(instant));

  const valueOf = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)!.value;

  const date = localDate(`${valueOf('year')}-${valueOf('month')}-${valueOf('day')}`);
  const time = localTime(`${valueOf('hour')}:${valueOf('minute')}`);

  return { date, time };
}

export function addDays(value: LocalDate, days: number): LocalDate {
  if (!Number.isInteger(days)) {
    throw new DomainError('INVALID_DATE', 'Quantidade de dias precisa ser inteira.');
  }

  const date = utcDateOf(value);
  date.setUTCDate(date.getUTCDate() + days);
  return localDate(formatUtcDate(date));
}

export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((utcDateOf(to).getTime() - utcDateOf(from).getTime()) / 86_400_000);
}

export function compareLocalDates(left: LocalDate, right: LocalDate): number {
  return daysBetween(right, left);
}
