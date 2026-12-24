'use client';

import { useState } from 'react';
import { Button, Card, ConfirmDialog, EmptyState, Stack } from '@tarefitas/ui';
import { useListChildrenQuery } from '@/features/children/api';
import {
  useArchiveTaskMutation,
  useGetFamilyProfilesQuery,
  useGetTaskCatalogQuery,
  useGetTaskEditQuery,
  useGetTaskVersionsQuery,
} from './api';
import { EDITOR_MESSAGES, messageFromTaskError } from './messages';
import { TaskForm } from './task-form';
import type { TaskCatalogItem } from './types';

export type ManageScreenProps = {
  readonly timeZone: string;
};

function recurrenceLabel(item: TaskCatalogItem): string {
  if (item.recurrenceKind === 'single') return `Dia ${item.dueDate ?? item.startsOn}`;
  if (item.recurrenceKind === 'weekly') return 'Dias da semana';
  return `A cada ${item.intervalDays ?? 15} dias`;
}

export function ManageScreen({ timeZone }: ManageScreenProps) {
  const [childFilter, setChildFilter] = useState('');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [historyTemplateId, setHistoryTemplateId] = useState<string | null>(null);
  const [archiveTemplate, setArchiveTemplate] = useState<TaskCatalogItem | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const childrenQuery = useListChildrenQuery();
  const profilesQuery = useGetFamilyProfilesQuery(undefined);
  const catalogQuery = useGetTaskCatalogQuery({ childId: childFilter || undefined });
  const editQuery = useGetTaskEditQuery(
    { templateId: editingTemplateId ?? '' },
    { skip: !editingTemplateId },
  );
  const historyQuery = useGetTaskVersionsQuery(
    { templateId: historyTemplateId ?? '' },
    { skip: !historyTemplateId },
  );
  const [archiveTask] = useArchiveTaskMutation();

  const children = (childrenQuery.data ?? []).filter((child) => !child.archivedAt);
  const childName = (id: string) => children.find((child) => child.id === id)?.displayName ?? 'Crianca';
  const profileName = (id: string) =>
    profilesQuery.data?.find((profile) => profile.id === id)?.displayName ?? 'Responsavel';
  const items = catalogQuery.data ?? [];

  function startEdit(templateId: string) {
    setError(null);
    setFeedback(null);
    setHistoryTemplateId(null);
    setEditingTemplateId(templateId);
  }

  function stopEdit() {
    setEditingTemplateId(null);
  }

  async function confirmArchive() {
    if (!archiveTemplate) return;
    setError(null);
    const res = await archiveTask({ templateId: archiveTemplate.templateId });
    setArchiveTemplate(null);
    if ('error' in res) {
      setError(messageFromTaskError(res.error));
      return;
    }
    if (editingTemplateId === archiveTemplate.templateId) stopEdit();
    if (historyTemplateId === archiveTemplate.templateId) setHistoryTemplateId(null);
    setFeedback(EDITOR_MESSAGES.archived);
  }

  return (
    <Stack gap={6}>
      <Card>
        <Stack gap={3}>
          <label className="tf-field">
            <span className="tf-field__label">Filtrar por crianca</span>
            <select
              className="tf-input"
              value={childFilter}
              onChange={(e) => setChildFilter(e.target.value)}
            >
              <option value="">Todas as criancas</option>
              {children.map((child) => (
                <option key={child.id} value={child.id}>{child.displayName}</option>
              ))}
            </select>
          </label>
          {catalogQuery.isLoading ? <p role="status">Carregando tarefas...</p> : null}
          {catalogQuery.isError ? (
            <p role="alert">{EDITOR_MESSAGES.loadError} {messageFromTaskError(catalogQuery.error)}</p>
          ) : null}
          {!catalogQuery.isLoading && !catalogQuery.isError && items.length === 0 ? (
            <EmptyState
              imageSrc="/brand/hero-family.webp"
              imageAlt=""
              title="Nenhuma tarefa cadastrada"
              description="Crie a primeira tarefa usando o formulario abaixo."
            />
          ) : null}
          {items.length > 0 ? (
            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              <Stack gap={3}>
                {items.map((item) => (
                  <li key={item.templateId}>
                    <Card style={{ padding: 14 }}>
                      <Stack gap={2}>
                        <div>
                          <strong>{item.title}</strong>
                          <span style={{ marginLeft: 8, color: 'var(--color-text-muted)' }}>
                            v{item.versionNumber}
                          </span>
                        </div>
                        <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                          {childName(item.childId)} · {recurrenceLabel(item)} · {item.pointsBase} pontos
                        </p>
                        <Stack direction="row" gap={2} style={{ flexWrap: 'wrap' }}>
                          <Button variant="secondary" onClick={() => startEdit(item.templateId)}>
                            Editar
                          </Button>
                          <Button
                            variant="ghost"
                            onClick={() => {
                              setHistoryTemplateId(
                                historyTemplateId === item.templateId ? null : item.templateId,
                              );
                            }}
                          >
                            Historico
                          </Button>
                          <Button variant="ghost" onClick={() => setArchiveTemplate(item)}>
                            Arquivar
                          </Button>
                        </Stack>

                        {historyTemplateId === item.templateId ? (
                          <div>
                            {historyQuery.isLoading ? <p role="status">Carregando versoes...</p> : null}
                            {historyQuery.isError ? (
                              <p role="alert">{messageFromTaskError(historyQuery.error)}</p>
                            ) : null}
                            <ol style={{ paddingLeft: 20, margin: 0 }}>
                              {(historyQuery.data ?? []).map((version) => (
                                <li key={version.versionId}>
                                  v{version.versionNumber} — {version.title} · modificado por{' '}
                                  {profileName(version.modifiedBy)} · {version.createdAt.slice(0, 10)}
                                </li>
                              ))}
                            </ol>
                          </div>
                        ) : null}
                      </Stack>
                    </Card>
                  </li>
                ))}
              </Stack>
            </ul>
          ) : null}
        </Stack>
      </Card>

      {editingTemplateId && editQuery.isLoading ? <p role="status">Carregando tarefa para edicao...</p> : null}
      {editingTemplateId && editQuery.isError ? (
        <p role="alert">{messageFromTaskError(editQuery.error)}</p>
      ) : null}

      <TaskForm
        key={editingTemplateId ?? 'new'}
        childOptions={children}
        timeZone={timeZone}
        editing={editQuery.data ?? null}
        onCancelEdit={stopEdit}
        onSaved={(message) => {
          setFeedback(message);
          stopEdit();
        }}
      />

      <div aria-live="polite">
        {feedback ? <p style={{ margin: 0 }}>{feedback}</p> : null}
      </div>
      <div role="alert">
        {error ? <p style={{ margin: 0, color: 'var(--color-danger)' }}>{error}</p> : null}
      </div>

      <ConfirmDialog
        open={archiveTemplate !== null}
        title="Arquivar tarefa"
        description={EDITOR_MESSAGES.archiveConfirm}
        confirmLabel="Arquivar"
        tone="danger"
        onConfirm={() => void confirmArchive()}
        onCancel={() => setArchiveTemplate(null)}
      />
    </Stack>
  );
}
