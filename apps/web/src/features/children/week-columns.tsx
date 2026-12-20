"use client";

import { Card, DayToggle, Stack, type DayValue } from '@tarefitas/ui';
import { isLateInFamilyZone, OccurrenceRow } from './occurrence-row';
import { addDaysIso, formatDateBR } from './panel-route';
import type { PanelOccurrence } from './types';

export const DAY_VALUES: DayValue[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const DAY_INDEX: Record<DayValue, number> = { mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6 };

export function dayValueFor(dateIso: string): DayValue {
  const d = new Date(`${dateIso}T00:00:00Z`);
  const day = d.getUTCDay();
  return DAY_VALUES[day === 0 ? 6 : day - 1] ?? 'mon';
}

export function WeekColumns({
  weekStart,
  occurrences,
  selectedDay,
  onSelectDay,
  todayInFamilyZone = null,
}: {
  weekStart: string;
  occurrences: PanelOccurrence[];
  selectedDay: DayValue;
  onSelectDay: (day: DayValue) => void;
  todayInFamilyZone?: string | null;
}) {
  const columns = DAY_VALUES.map((value, index) => {
    const iso = addDaysIso(weekStart, index);
    return { value, iso, items: occurrences.filter((o) => o.localDate === iso) };
  });

  const row = (item: PanelOccurrence, compact: boolean) => (
    <OccurrenceRow key={item.id} item={item} compact={compact} late={isLateInFamilyZone(item, todayInFamilyZone)} />
  );

  return (
    <Stack gap={4}>
      {/* Desktop: sete colunas, uma por dia da semana da família. */}
      <div className="tf-week-desktop">
        {columns.map((col) => (
          <section key={col.value} aria-label={`Dia ${formatDateBR(col.iso)}`}>
            <Stack gap={2}>
              <h3 style={{ margin: 0, fontSize: '0.95rem' }}>{formatDateBR(col.iso)}</h3>
              {col.items.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.9rem' }}>Sem tarefas</p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  <Stack gap={2}>{col.items.map((item) => row(item, true))}</Stack>
                </ul>
              )}
            </Stack>
          </section>
        ))}
      </div>

      {/* Abaixo de 768 px: um dia por vez, escolhido por botões (DayToggle). */}
      <div className="tf-week-mobile">
        <Stack gap={4}>
          <DayToggle
            value={[selectedDay]}
            onChange={(next) => {
              const day = next[0];
              if (day) onSelectDay(day);
            }}
            label="Escolha o dia"
          />
          {columns
            .filter((col) => col.value === selectedDay)
            .map((col) => (
              <Card key={col.value}>
                <Stack gap={2}>
                  <h3 style={{ margin: 0 }}>{formatDateBR(col.iso)}</h3>
                  {col.items.length === 0 ? (
                    <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>Sem tarefas neste dia.</p>
                  ) : (
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      <Stack gap={2}>{col.items.map((item) => row(item, false))}</Stack>
                    </ul>
                  )}
                </Stack>
              </Card>
            ))}
        </Stack>
      </div>
    </Stack>
  );
}
