'use client';

import {
  CHILD_PREFERENCE_KEYS,
  normalizePreferences,
  type PreferencePatch,
  type Preferences,
} from '@tarefitas/core';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { savePreferences } from '@/shared/preferences/api';
import { PreferenceControls } from '@/shared/preferences/preference-controls';
import { PreferencePreview } from '@/shared/preferences/preview';
import type { ChildSettingsData } from '@/shared/preferences/load';

export function ChildSettingsForm({
  data,
}: {
  readonly data: ChildSettingsData;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Preferences>(data.preferences);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const soundPermission = data.familyDefault.soundsEnabled && !data.familyDefault.calmMode;

  function patchDraft(patch: PreferencePatch) {
    setDraft((current) => normalizePreferences({ ...current, ...patch }));
    setStatus(null);
  }

  async function save() {
    setBusy(true);
    setStatus(null);
    const result = await savePreferences({
      actorRole: 'child',
      targetProfileId: data.profileId,
      patch: {
        theme: draft.theme,
        soundsEnabled: soundPermission ? draft.soundsEnabled : false,
        calmMode: draft.calmMode,
      },
    });
    setBusy(false);
    setStatus(
      result.ok
        ? { tone: 'ok', text: 'Ajustes salvos.' }
        : { tone: 'error', text: result.message },
    );
    if (result.ok) router.refresh();
  }

  return (
    <div className="tf-settings-layout">
      <h2 style={{ marginTop: 0 }}>Meus ajustes</h2>
      <p>Voce pode escolher o tema, os sons (se liberados) e o modo calmo.</p>
      <PreferenceControls
        value={draft}
        allowed={CHILD_PREFERENCE_KEYS}
        soundPermission={soundPermission}
        onChange={patchDraft}
      />
      <PreferencePreview preferences={draft} />
      <div className="tf-settings-actions">
        <button type="button" className="tf-simple-btn" disabled={busy} onClick={save}>
          Salvar meus ajustes
        </button>
      </div>
      <p role="status" aria-live="polite" className={status?.tone === 'error' ? 'tf-settings-error' : 'tf-settings-ok'}>
        {status?.text ?? ''}
      </p>
    </div>
  );
}
