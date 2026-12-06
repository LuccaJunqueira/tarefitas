import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  everyNDaysRecurrence,
  occurrenceDates,
  singleRecurrence,
  weeklyRecurrence,
  type Recurrence,
  type Weekday,
} from './recurrence.js';
import { localDate } from './time.js';

type VectorRecurrence =
  | { readonly kind: 'single'; readonly dueDate: string }
  | { readonly kind: 'weekly'; readonly days: readonly Weekday[] }
  | { readonly kind: 'everyNDays'; readonly days: 15 | 30 };

type RecurrenceVector = {
  readonly id: string;
  readonly recurrence: VectorRecurrence;
  readonly startsOn: string;
  readonly from: string;
  readonly to: string;
  readonly expected: readonly string[];
};

type VectorsFile = {
  readonly version: number;
  readonly vectors: readonly RecurrenceVector[];
};

const file = JSON.parse(
  readFileSync(
    join(process.cwd(), 'packages/core/contracts/recurrence-vectors.v1.json'),
    'utf8',
  ),
) as VectorsFile;

function recurrenceOf(input: VectorRecurrence): Recurrence {
  switch (input.kind) {
    case 'single':
      return singleRecurrence(localDate(input.dueDate));
    case 'weekly':
      return weeklyRecurrence(input.days);
    case 'everyNDays':
      return everyNDaysRecurrence(input.days);
  }
}

describe('contrato recurrence-vectors.v1.json', () => {
  it('tem versao 1 e ids unicos', () => {
    expect(file.version).toBe(1);
    expect(new Set(file.vectors.map((vector) => vector.id)).size).toBe(file.vectors.length);
  });

  it.each(file.vectors.map((vector) => [vector.id, vector] as const))(
    'vetor %s',
    (_id, vector) => {
      expect(
        occurrenceDates(
          recurrenceOf(vector.recurrence),
          localDate(vector.startsOn),
          localDate(vector.from),
          localDate(vector.to),
        ),
      ).toEqual(vector.expected);
    },
  );
});
