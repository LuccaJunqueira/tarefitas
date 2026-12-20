"use client";

import { Card, Stack, StatusBadge } from '@tarefitas/ui';
import type { TaskStatus } from '@tarefitas/ui';
import { formatDateBR } from './panel-route';
import type { PanelOccurrence } from './types';

const STATUS_LABEL: Record<string, { label: string; tone: TaskStatus }> = {
  aprovada: { label: 'Feita', tone: 'approved' },
  aguardandoResponsavel: { label: 'Aguardando', tone: 'submitted' },
  pendente: { label: 'Pendente', tone: 'pending' },
  emAndamento: { label: 'Em andamento', tone: 'in_progress' },
  cancelada: { label: 'Cancelada', tone: 'missed' },
  late: { label: 'Ficou para trás', tone: 'missed' },
};

export function statusInfo(status: string): { label: string; tone: TaskStatus } {
  return STATUS_LABEL[status] ?? { label: 'Pendente', tone: 'pending' };
}

/** Compara datas locais (YYYY-MM-DD) no fuso da família, nunca no fuso da máquina. */
export function isLateInFamilyZone(item: PanelOccurrence, todayInFamilyZone: string | null): boolean {
  if (!todayInFamilyZone) return false;
  return item.localDate < todayInFamilyZone && item.status !== 'aprovada' && item.status !== 'cancelada';
}

export function OccurrenceRow({ item, compact = false, late = false }: { item: PanelOccurrence; compact?: boolean; late?: boolean }) {
  const info = late ? statusInfo('late') : statusInfo(item.status);
  return (
    <li style={{ listStyle: 'none' }}>
      <Card style={{ padding: compact ? 8 : 12 }}>
        <Stack gap={2}>
          <Stack direction="row" gap={2} style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <strong>{item.title}</strong>
            <StatusBadge status={info.tone} label={info.label} />
          </Stack>
          <p style={{ margin: 0, color: 'var(--color-text-muted)', fontSize: '0.95rem' }}>
            {formatDateBR(item.localDate)}
            {item.scheduledTime ? ` · ${item.scheduledTime.slice(0, 5)}` : ''}
            {item.pointsGranted != null ? ` · ${item.pointsGranted} pts` : ` · ${item.pointsBase} pts`}
          </p>
        </Stack>
      </Card>
    </li>
  );
}
