import type { HTMLAttributes, ReactNode } from 'react';
import { CheckCircle2, Circle, Clock, Eye, RotateCcw, XCircle } from 'lucide-react';

export type TaskStatus =
  | 'pending'
  | 'in_progress'
  | 'submitted'
  | 'approved'
  | 'missed'
  | 'returned';

const STATUS: Record<TaskStatus, { label: string; icon: typeof Circle }> = {
  pending: { label: 'Pendente', icon: Circle },
  in_progress: { label: 'Em andamento', icon: Clock },
  submitted: { label: 'Enviada', icon: Eye },
  approved: { label: 'Aprovada', icon: CheckCircle2 },
  missed: { label: 'Ficou para tras', icon: XCircle },
  returned: { label: 'Voltou para voce', icon: RotateCcw },
};

export type StatusBadgeProps = HTMLAttributes<HTMLSpanElement> & {
  status: TaskStatus;
  label?: ReactNode;
};

export function StatusBadge({ status, label, className, ...props }: StatusBadgeProps) {
  const config = STATUS[status];
  const Icon = config.icon;
  return (
    <span className={['tf-badge', `tf-badge--${status}`, className].filter(Boolean).join(' ')} {...props}>
      <span className="tf-badge__icon" aria-hidden="true">
        <Icon size={16} strokeWidth={2.2} />
      </span>
      <span>{label ?? config.label}</span>
    </span>
  );
}
