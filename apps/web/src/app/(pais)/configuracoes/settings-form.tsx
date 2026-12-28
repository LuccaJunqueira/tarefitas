'use client';

import {
  DEFAULT_PREFERENCES,
  PREFERENCE_SHORTCUTS,
  PARENT_PREFERENCE_KEYS,
  normalizePreferences,
  type PreferencePatch,
  type Preferences,
} from '@tarefitas/core';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PreferenceControls } from '@/shared/preferences/preference-controls';
import { PreferencePreview } from '@/shared/preferences/preview';
import {
  copyPreferences,
  savePreferences,
  setFamilyDefault,
} from '@/shared/preferences/api';
import type { SettingsData } from '@/shared/preferences/load';

const FAMILY_KEY = 'family';

type TargetKey = string | typeof FAMILY_KEY;

interface Option {
  readonly key: TargetKey;
  readonly label: string;
  readonly profileId: string | null;
  readonly preferences: Preferences;
}

export function SettingsForm({ data }: { readonly data: SettingsData }) {
  const router = useRouter();
  const options: Option[] = [
    {
      key: FAMILY_KEY,
      label: 'Padrao da familia',
      profileId: null,
      preferences: data.familyDefault ?? DEFAULT_PREFERENCES,
    },
    ...data.targets.map((t) => ({
      key: t.profileId as TargetKey,
      label: t.profileId === data.actorProfileId ? `${t.displayName} (voce)` : t.displayName,
      profileId: t.profileId,
      preferences: t.preferences,
    })),
  ];

  const [selectedKey, setSelectedKey] = useState<TargetKey>(data.actorProfileId);
  const selected = options.find((o) => o.key === selectedKey) ?? options[0];
  const [draft, setDraft] = useState<Preferences>(
    selected?.preferences ?? data.familyDefault ?? DEFAULT_PREFERENCES,
  );
  const [copyFrom, setCopyFrom] = useState<string>(FAMILY_KEY);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!selected) {
    return <p role="alert">Nenhum perfil disponivel.</p>;
  }

  function selectTarget(key: TargetKey) {
    const next = options.find((o) => o.key === key);
    if (!next) return;
    setSelectedKey(key);
    setDraft(next.preferences);
    setStatus(null);
  }

  function patchDraft(patch: PreferencePatch) {
    setDraft((current) => normalizePreferences({ ...current, ...patch }));
    setStatus(null);
  }

  async function run(action: () => Promise<{ ok: boolean; message?: string }>, okText: string) {
    setBusy(true);
    setStatus(null);
    const result = await action();
    setBusy(false);
    if (result.ok) {
      setStatus({ tone: 'ok', text: okText });
      router.refresh();
    } else {
      setStatus({ tone: 'error', text: result.message ?? 'Nao foi possivel concluir.' });
    }
  }

  return (
    <div className="tf-settings-layout">
      <div role="group" aria-label="Escolha de perfil" className="tf-settings-tabs">
        {options.map((option) => (
          <button
            key={option.key}
            type="button"
            className="tf-simple-btn tf-simple-btn--soft"
            aria-pressed={option.key === selected.key}
            onClick={() => selectTarget(option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <h2 style={{ margin: 'var(--space-4) 0 var(--space-2)' }}>
        Ajustes de {selected.label}
      </h2>
      <p style={{ margin: '0 0 var(--space-4)', color: 'var(--color-text-muted)' }}>
        Escolha pelo efeito que voce quer. A crianca pode mudar apenas tema, sons e modo calmo.
      </p>

      <div role="group" aria-label="Atalhos de um toque" className="tf-settings-shortcuts">
        {PREFERENCE_SHORTCUTS.map((shortcut) => (
          <button
            key={shortcut.id}
            type="button"
            className="tf-simple-btn tf-simple-btn--soft"
            title={shortcut.description}
            onClick={() => patchDraft(shortcut.patch)}
          >
            {shortcut.label}
          </button>
        ))}
      </div>

      <PreferenceControls
        value={draft}
        allowed={PARENT_PREFERENCE_KEYS}
        onChange={patchDraft}
      />

      <PreferencePreview preferences={draft} />

      <div className="tf-settings-actions">
        <button
          type="button"
          className="tf-simple-btn"
          disabled={busy}
          onClick={() => {
            const { schemaVersion, ...patch } = draft;
            void schemaVersion;
            return run(
              () =>
                savePreferences({
                  actorRole: 'parent',
                  targetProfileId: selected.profileId,
                  patch,
                }),
              'Ajustes salvos. No proximo carregamento eles ja chegam aplicados.',
            );
          }}
        >
          Salvar ajustes
        </button>
        <button
          type="button"
          className="tf-simple-btn tf-simple-btn--soft"
          disabled={busy}
          onClick={() => {
            setDraft(selected.preferences);
            setStatus(null);
          }}
        >
          Voltar ao salvo
        </button>
      </div>

      <fieldset className="tf-settings-field">
        <legend>Copiar ajustes</legend>
        <div className="tf-settings-actions">
          <label htmlFor="copy-from" className="tf-settings-hint">
            Copiar de:
          </label>
          <select
            id="copy-from"
            className="tf-settings-select"
            value={copyFrom}
            onChange={(e) => setCopyFrom(e.target.value)}
          >
            {options
              .filter((o) => o.key !== selected.key)
              .map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
          </select>
          <button
            type="button"
            className="tf-simple-btn tf-simple-btn--soft"
            disabled={busy}
            onClick={() =>
              run(
                () =>
                  copyPreferences({
                    fromProfileId: copyFrom === FAMILY_KEY ? null : copyFrom,
                    toProfileId: selected.profileId,
                  }),
                'Ajustes copiados.',
              )
            }
          >
            Copiar para {selected.label}
          </button>
          {selected.profileId ? (
            <button
              type="button"
              className="tf-simple-btn tf-simple-btn--soft"
              disabled={busy}
              onClick={() =>
                run(
                  () => setFamilyDefault(selected.profileId),
                  'Padrao da familia atualizado. Criancas novas vao herdar estes ajustes.',
                )
              }
            >
              Definir como padrao da familia
            </button>
          ) : null}
        </div>
      </fieldset>

      <p role="status" aria-live="polite" className={status?.tone === 'error' ? 'tf-settings-error' : 'tf-settings-ok'}>
        {status?.text ?? ''}
      </p>
    </div>
  );
}
