import type { ReactNode } from 'react';
import { StatusBadge, type TaskStatus } from './StatusBadge';

export type TaskCardProps = {
  title: string;
  status: TaskStatus;
  categoryColor: string;
  meta?: ReactNode;
  action?: ReactNode;
};

export function TaskCard({ title, status, categoryColor, meta, action }: TaskCardProps) {
  return (
    <article className="tf-taskcard">
      <span className="tf-taskcard__stripe" style={{ background: categoryColor }} aria-hidden="true" />
      <div className="tf-taskcard__body">
        <h3 className="tf-taskcard__title">{title}</h3>
        {meta ? <p className="tf-taskcard__meta">{meta}</p> : null}
        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
          <StatusBadge status={status} />
          {action}
        </div>
      </div>
    </article>
  );
}
