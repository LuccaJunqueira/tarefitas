'use client';

import {
  normalizePreferences,
  validatePreferencePatch,
  type PreferencePatch,
  type Preferences,
  type PreferenceActorRole,
} from '@tarefitas/core';
import { createClient } from '@/shared/supabase/browser';
import { syncPreferenceCookie } from './sync';

export type SavePreferencesResult =
  | { readonly ok: true; readonly preferences: Preferences }
  | { readonly ok: false; readonly message: string };

/** Valida no cliente e envia a RPC com allowlist validada tambem no banco. */
export async function savePreferences({
  actorRole,
  targetProfileId,
  patch,
}: {
  readonly actorRole: PreferenceActorRole;
  readonly targetProfileId: string | null;
  readonly patch: PreferencePatch;
}): Promise<SavePreferencesResult> {
  const checked = validatePreferencePatch(actorRole, patch);
  if (!checked.ok) {
    return { ok: false, message: checked.error.message };
  }
  if (Object.keys(checked.value).length === 0) {
    return { ok: false, message: 'Escolha pelo menos um ajuste.' };
  }

  const supabase = createClient();
  const { data, error } = await supabase.rpc('update_preferences', {
    // `null` = padrao da familia; os tipos gerados nao propagam nullability de argumentos.
    p_target_profile_id: targetProfileId as unknown as string,
    p_patch: checked.value,
  });
  if (error) {
    return { ok: false, message: 'Nao foi possivel salvar os ajustes. Tente de novo.' };
  }

  const preferences = normalizePreferences(data);
  await syncPreferenceCookie();
  return { ok: true, preferences };
}

export async function copyPreferences({
  fromProfileId,
  toProfileId,
}: {
  readonly fromProfileId: string | null;
  readonly toProfileId: string | null;
}): Promise<SavePreferencesResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('copy_preferences', {
    p_from_profile_id: fromProfileId as unknown as string,
    p_to_profile_id: toProfileId as unknown as string,
  });
  if (error) return { ok: false, message: 'Nao foi possivel copiar os ajustes.' };
  const preferences = normalizePreferences(data);
  await syncPreferenceCookie();
  return { ok: true, preferences };
}

export async function setFamilyDefault(profileId: string | null): Promise<SavePreferencesResult> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc('set_family_default', {
    p_profile_id: profileId as unknown as string,
  });
  if (error) return { ok: false, message: 'Nao foi possivel definir o padrao da familia.' };
  const preferences = normalizePreferences(data);
  await syncPreferenceCookie();
  return { ok: true, preferences };
}
