'use client';

import { useState, type FormEvent } from 'react';
import { Button, Card, Stack, TextField } from '@tarefitas/ui';
import type { Weekday } from '@tarefitas/core';
import { todayIsoInTimeZone } from '@/features/children/panel-route';
import {
  CATEGORY_OPTIONS,
  ICON_OPTIONS,
  WEEKDAY_OPTIONS,
  buildCreateArgs,
  buildEditArgs,
  deriveEditPlan,
  emptyForm,
  formFromCatalog,
  makeId,
} from './adapters';
import {
  useApplyTaskEditMutation,
  useCreateTaskMutation,
  useGetEditPlanInputsQuery,
  type ApplyTaskEditPayload,
} from './api';
import { EDITOR_MESSAGES, messageFromTaskError } from './messages';
import type { TaskCatalogItem, TaskFormState, TaskFormStep } from './types';

export type TaskFormProps = {
  readonly childOptions: readonly { readonly id: string; readonly displayName: string }[];
  readonly timeZone: string;
  readonly editing: TaskCatalogItem | null;
  readonly onCancelEdit?: () => void;
  readonly onSaved?: (message: string) => void;
};

function defaultStep(kind: TaskFormStep['kind'], key = makeId()): TaskFormStep {
  if (kind === 'checklist') {
    return { key, kind: 'checklist', title: '', items: [{ key: makeId(), label: '' }] };
  }
  if (kind === 'quiz') {
    return { key, kind: 'quiz', question: '', correctAnswer: '', shieldEnabled: false };
  }
  return { key, kind: 'essay', prompt: '' };
}

export function TaskForm({
  childOptions,
  timeZone,
  editing,
  onCancelEdit,
  onSaved,
}: TaskFormProps) {
  const todayIso = todayIsoInTimeZone(timeZone);
  const [form, setForm] = useState<TaskFormState>(() =>
    editing ? formFromCatalog(editing) : emptyForm(childOptions[0]?.id ?? '', todayIso),
  );
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);

  const [createTask, createState] = useCreateTaskMutation();
  const [applyTaskEdit, editState] = useApplyTaskEditMutation();
  const planInputs = useGetEditPlanInputsQuery(
    { templateId: editing?.templateId ?? '', childId: editing?.childId ?? '' },
    { skip: !editing },
  );

  const busy = createState.isLoading || editState.isLoading;

  function update(patch: Partial<TaskFormState>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function updateStep(index: number, next: TaskFormStep) {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.map((step, i) => (i === index ? next : step)),
    }));
  }

  function addStep(kind: TaskFormStep['kind']) {
    setForm((prev) => ({ ...prev, steps: [...prev.steps, defaultStep(kind)] }));
  }

  function removeStep(index: number) {
    setForm((prev) => ({ ...prev, steps: prev.steps.filter((_, i) => i !== index) }));
  }

  function toggleWeekday(day: Weekday) {
    setForm((prev) => ({
      ...prev,
      weekdays: prev.weekdays.includes(day)
        ? prev.weekdays.filter((d) => d !== day)
        : [...prev.weekdays, day],
    }));
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setAnnouncement(null);
    try {
      if (editing) {
        const { args, nextVersion } = buildEditArgs(form, editing);
        const window = planInputs.data;
        if (!window) {
          setError('Nao foi possivel carregar as ocorrencias da janela.');
          return;
        }
        const plan = deriveEditPlan({
          nextVersion,
          childId: form.childId,
          templateId: editing.templateId,
          todayIso: window.todayIso,
          windowEndIso: window.windowEndIso,
          occurrences: window.occurrences,
        });
        const payload: ApplyTaskEditPayload = { args, plan };
        const res = await applyTaskEdit(payload);
        if ('error' in res) {
          setError(messageFromTaskError(res.error));
          return;
        }
        setAnnouncement(EDITOR_MESSAGES.edited);
        onSaved?.(EDITOR_MESSAGES.edited);
        return;
      }

      const args = buildCreateArgs(form);
      const res = await createTask(args);
      if ('error' in res) {
        setError(messageFromTaskError(res.error));
        return;
      }
      setForm(emptyForm(form.childId, todayIso));
      setAnnouncement(EDITOR_MESSAGES.created);
      onSaved?.(EDITOR_MESSAGES.created);
    } catch (err) {
      setError(messageFromTaskError(err));
    }
  }

  return (
    <Card>
      <Stack gap={4}>
        <h2 style={{ margin: 0 }}>
          {editing ? `Editar tarefa (versao ${editing.versionNumber})` : 'Criar tarefa'}
        </h2>
        {editing ? <p style={{ margin: 0 }}>{EDITOR_MESSAGES.editWarning}</p> : null}

        <form onSubmit={onSubmit} noValidate>
          <Stack gap={4}>
            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 700, marginBottom: 12 }}>1) Dados da tarefa</legend>
              <Stack gap={3}>
                <label className="tf-field">
                  <span className="tf-field__label">Crianca</span>
                  <select
                    className="tf-input"
                    value={form.childId}
                    disabled={editing !== null}
                    onChange={(e) => update({ childId: e.target.value })}
                  >
                    {childOptions.map((child) => (
                      <option key={child.id} value={child.id}>{child.displayName}</option>
                    ))}
                  </select>
                </label>
                <TextField
                  label="Titulo"
                  value={form.title}
                  onChange={(e) => update({ title: e.target.value })}
                  required
                />
                <Stack direction="row" gap={3} style={{ flexWrap: 'wrap' }}>
                  <label className="tf-field">
                    <span className="tf-field__label">Icone</span>
                    <select
                      className="tf-input"
                      value={form.icon}
                      onChange={(e) => update({ icon: e.target.value })}
                    >
                      {ICON_OPTIONS.map((option) => (
                        <option key={option.key} value={option.key}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="tf-field">
                    <span className="tf-field__label">Categoria</span>
                    <select
                      className="tf-input"
                      value={form.category}
                      onChange={(e) => update({ category: e.target.value })}
                    >
                      {CATEGORY_OPTIONS.map((option) => (
                        <option key={option.key} value={option.key}>{option.label}</option>
                      ))}
                    </select>
                  </label>
                </Stack>
                <Stack direction="row" gap={3} style={{ flexWrap: 'wrap' }}>
                  <label className="tf-field">
                    <span className="tf-field__label">Ordem das etapas</span>
                    <select
                      className="tf-input"
                      value={form.stepOrderMode}
                      onChange={(e) =>
                        update({ stepOrderMode: e.target.value === 'child' ? 'child' : 'fixed' })
                      }
                    >
                      <option value="fixed">Fixa</option>
                      <option value="child">A crianca escolhe</option>
                    </select>
                  </label>
                  <TextField
                    label="Pontos base"
                    type="number"
                    min={0}
                    step={1}
                    value={String(form.pointsBase)}
                    onChange={(e) => update({ pointsBase: Number(e.target.value) })}
                    required
                  />
                  <TextField
                    label="Tempo limite (segundos)"
                    type="number"
                    min={10}
                    max={7200}
                    step={1}
                    value={form.timerSeconds}
                    onChange={(e) => update({ timerSeconds: e.target.value })}
                    hint="Vazio = sem tempo limite; entre 10 s e 2 h."
                  />
                </Stack>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <input
                    type="checkbox"
                    checked={form.requiresConfirmation}
                    onChange={(e) => update({ requiresConfirmation: e.target.checked })}
                  />
                  Exige confirmacao do responsavel
                </label>
              </Stack>
            </fieldset>

            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 700, marginBottom: 12 }}>2) Recorrencia</legend>
              <Stack gap={3}>
                <label className="tf-field">
                  <span className="tf-field__label">Repeticao</span>
                  <select
                    className="tf-input"
                    value={form.recurrenceKind}
                    onChange={(e) => {
                      const kind = e.target.value as TaskFormState['recurrenceKind'];
                      update({
                        recurrenceKind: kind,
                        ...(kind === 'weekly' && form.weekdays.length === 0
                          ? { weekdays: ['mon'] }
                          : {}),
                      });
                    }}
                  >
                    <option value="single">Um dia</option>
                    <option value="weekly">Dias da semana</option>
                    <option value="every_n_days">A cada 15 ou 30 dias</option>
                  </select>
                </label>

                {form.recurrenceKind === 'single' ? (
                  <TextField
                    label="Data da tarefa"
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => update({ dueDate: e.target.value })}
                    required
                  />
                ) : null}

                {form.recurrenceKind === 'weekly' ? (
                  <div role="group" aria-label="Dias da semana" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                    {WEEKDAY_OPTIONS.map((option) => (
                      <label key={option.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="checkbox"
                          checked={form.weekdays.includes(option.key)}
                          onChange={() => toggleWeekday(option.key)}
                        />
                        {option.label}
                      </label>
                    ))}
                  </div>
                ) : null}

                {form.recurrenceKind === 'every_n_days' ? (
                  <label className="tf-field">
                    <span className="tf-field__label">Intervalo</span>
                    <select
                      className="tf-input"
                      value={String(form.intervalDays)}
                      onChange={(e) => update({ intervalDays: Number(e.target.value) === 30 ? 30 : 15 })}
                    >
                      <option value="15">A cada 15 dias</option>
                      <option value="30">A cada 30 dias</option>
                    </select>
                  </label>
                ) : null}

                <Stack direction="row" gap={3} style={{ flexWrap: 'wrap' }}>
                  <TextField
                    label="Comeca em"
                    type="date"
                    value={form.startsOn}
                    onChange={(e) => update({ startsOn: e.target.value })}
                    required
                  />
                  <TextField
                    label="Horario (opcional)"
                    type="time"
                    value={form.scheduledTime}
                    onChange={(e) => update({ scheduledTime: e.target.value })}
                  />
                </Stack>
              </Stack>
            </fieldset>

            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 700, marginBottom: 12 }}>3) Etapas</legend>
              <Stack gap={3}>
                {form.steps.map((step, index) => (
                  <Card key={step.key} style={{ padding: 12 }}>
                    <Stack gap={3}>
                      <Stack direction="row" gap={3} style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                        <label className="tf-field">
                          <span className="tf-field__label">Etapa {index + 1}</span>
                          <select
                            className="tf-input"
                            value={step.kind}
                            onChange={(e) =>
                              updateStep(index, defaultStep(e.target.value as TaskFormStep['kind'], step.key))
                            }
                          >
                            <option value="checklist">Checklist</option>
                            <option value="quiz">Quiz</option>
                            <option value="essay">Dissertativa</option>
                          </select>
                        </label>
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => removeStep(index)}
                          disabled={form.steps.length <= 1}
                        >
                          Remover etapa
                        </Button>
                      </Stack>

                      {step.kind === 'checklist' ? (
                        <Stack gap={2}>
                          <TextField
                            label="Titulo do checklist"
                            value={step.title}
                            onChange={(e) => updateStep(index, { ...step, title: e.target.value })}
                            required
                          />
                          {step.items.map((item, itemIndex) => (
                            <Stack key={item.key} direction="row" gap={2} style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                              <TextField
                                label={`Item ${itemIndex + 1}`}
                                value={item.label}
                                onChange={(e) =>
                                  updateStep(index, {
                                    ...step,
                                    items: step.items.map((entry) =>
                                      entry.key === item.key ? { ...entry, label: e.target.value } : entry,
                                    ),
                                  })
                                }
                                required
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                disabled={step.items.length <= 1}
                                onClick={() =>
                                  updateStep(index, {
                                    ...step,
                                    items: step.items.filter((entry) => entry.key !== item.key),
                                  })
                                }
                              >
                                Remover item
                              </Button>
                            </Stack>
                          ))}
                          <div>
                            <Button
                              type="button"
                              variant="secondary"
                              onClick={() =>
                                updateStep(index, {
                                  ...step,
                                  items: [...step.items, { key: makeId(), label: '' }],
                                })
                              }
                            >
                              Adicionar item
                            </Button>
                          </div>
                        </Stack>
                      ) : null}

                      {step.kind === 'quiz' ? (
                        <Stack gap={2}>
                          <TextField
                            label="Pergunta"
                            value={step.question}
                            onChange={(e) => updateStep(index, { ...step, question: e.target.value })}
                            required
                          />
                          <TextField
                            label="Gabarito (opcional)"
                            value={step.correctAnswer}
                            onChange={(e) =>
                              updateStep(index, {
                                ...step,
                                correctAnswer: e.target.value,
                                shieldEnabled:
                                  e.target.value.trim() === '' ? false : step.shieldEnabled,
                              })
                            }
                            hint="Sem gabarito nao ha correcao automatica nem escudo."
                          />
                          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                            <input
                              type="checkbox"
                              checked={step.shieldEnabled}
                              disabled={step.correctAnswer.trim() === ''}
                              onChange={(e) =>
                                updateStep(index, { ...step, shieldEnabled: e.target.checked })
                              }
                            />
                            Oferecer escudo (exige gabarito)
                          </label>
                        </Stack>
                      ) : null}

                      {step.kind === 'essay' ? (
                        <TextField
                          label="Enunciado da dissertativa"
                          value={step.prompt}
                          onChange={(e) => updateStep(index, { ...step, prompt: e.target.value })}
                          hint="Tarefa com dissertativa exige confirmacao do responsavel."
                          required
                        />
                      ) : null}
                    </Stack>
                  </Card>
                ))}
                <Stack direction="row" gap={2} style={{ flexWrap: 'wrap' }}>
                  <Button type="button" variant="secondary" onClick={() => addStep('checklist')}>
                    Adicionar checklist
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => addStep('quiz')}>
                    Adicionar quiz
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => addStep('essay')}>
                    Adicionar dissertativa
                  </Button>
                </Stack>
              </Stack>
            </fieldset>

            <Stack direction="row" gap={3} style={{ flexWrap: 'wrap', alignItems: 'center' }}>
              <Button type="submit" disabled={busy || childOptions.length === 0}>
                {editing ? 'Salvar nova versao' : 'Criar tarefa'}
              </Button>
              {editing && onCancelEdit ? (
                <Button type="button" variant="ghost" onClick={onCancelEdit}>
                  Cancelar edicao
                </Button>
              ) : null}
            </Stack>
            <div role="alert">
              {error ? <p style={{ margin: 0, color: 'var(--color-danger)' }}>{error}</p> : null}
            </div>
            <div aria-live="polite">
              {announcement ? <p style={{ margin: 0 }}>{announcement}</p> : null}
            </div>
          </Stack>
        </form>
      </Stack>
    </Card>
  );
}
