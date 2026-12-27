'use client';

import Link from 'next/link';
import {
  CHILD_COPY,
  DAY_PERIOD_LABELS,
  DAY_PERIOD_ORDER,
  childStatusCopy,
} from '@tarefitas/core';
import { useGetMyDayQuery } from './api';
import { itemsByPeriod } from './adapters';
import type { MyDayItem, MyDayView } from './types';

function itemCard(item: MyDayItem, highlighted: boolean) {
  const copy = childStatusCopy(item.status, item.waitReason, item.feedback);
  const className = `tf-child-card${highlighted ? ' tf-child-card--highlight' : ''}${
    copy.tone === 'waiting' ? ' tf-child-card--waiting' : ''
  }${copy.tone === 'returned' ? ' tf-child-card--returned' : ''}`;
  return (
    <li key={item.id} className={className}>
      <h3 style={{ margin: '0 0 var(--space-2)' }}>
        <Link href={`/meu-dia/${item.id}`}>{item.title}</Link>
      </h3>
      <p style={{ margin: '0 0 var(--space-2)' }}>
        <strong>{copy.label}</strong> — {copy.message}
      </p>
      {copy.tone === 'returned' && item.feedback ? (
        <p style={{ margin: '0 0 var(--space-2)' }}>Recado: {item.feedback}</p>
      ) : null}
      {item.scheduledTime ? <p style={{ margin: 0 }}>Hora: {item.scheduledTime}</p> : null}
    </li>
  );
}

export function MyDayScreen({
  initialData,
}: {
  readonly initialData: MyDayView;
}) {
  const { data } = useGetMyDayQuery({ localDate: initialData.localDate });
  const view = data ?? initialData;
  const periods = itemsByPeriod(view.items);
  const hasContent = view.items.length > 0 || view.overdue.length > 0;

  return (
    <div className="tf-child-row" style={{ display: 'block' }}>
      <h1 style={{ marginTop: 0 }}>Meu dia</h1>
      <p aria-live="polite">{hasContent ? 'Veja o que fazer agora.' : CHILD_COPY.emptyDay}</p>

      {DAY_PERIOD_ORDER.map((period) => {
        const items = periods[period];
        if (items.length === 0) return null;
        return (
          <section key={period} aria-labelledby={`periodo-${period}`} style={{ marginTop: 'var(--space-6)' }}>
            <h2 id={`periodo-${period}`} style={{ fontSize: 'var(--text-xl)' }}>
              {DAY_PERIOD_LABELS[period]}
            </h2>
            <ul className="tf-child-list">
              {items.map((item) => itemCard(item, item.id === view.highlightedId))}
            </ul>
          </section>
        );
      })}

      {view.overdue.length > 0 ? (
        <section aria-labelledby="ficaram" style={{ marginTop: 'var(--space-8)' }}>
          <h2 id="ficaram" style={{ fontSize: 'var(--text-xl)' }}>{CHILD_COPY.overdue}</h2>
          <ul className="tf-child-list">
            {view.overdue.map((item) => itemCard(item, false))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
