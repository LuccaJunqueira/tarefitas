import { DEFAULT_PREFERENCES, type Preferences } from '@tarefitas/core';
import { createClient } from '@/shared/supabase/server';
import { PREFERENCES_SELECT, preferencesFromRow } from './row';

export interface PreferenceTarget {
  readonly profileId: string;
  readonly displayName: string;
  readonly role: 'parent' | 'child';
  readonly preferences: Preferences;
}

export interface SettingsData {
  readonly actorProfileId: string;
  readonly familyId: string;
  readonly familyDefault: Preferences | null;
  readonly targets: readonly PreferenceTarget[];
}

/** Carrega preferencias visiveis ao responsavel (RLS limita a propria familia). */
export async function loadParentSettings(): Promise<SettingsData | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, user_id, family_id, role, display_name')
      .order('display_name');
    const { data: rows } = await supabase.from('preferences').select(PREFERENCES_SELECT);
    if (!profiles || !rows) return null;

    const actor = profiles.find((p) => p.user_id === user.id && p.role === 'parent');
    if (!actor) return null;

    const byProfile = new Map<string, Preferences>();
    let familyDefault: Preferences | null = null;
    for (const row of rows) {
      const parsed = preferencesFromRow(row);
      if (!parsed) continue;
      if (row.profile_id === null) familyDefault = parsed;
      else byProfile.set(row.profile_id, parsed);
    }

    // Cada responsavel edita as proprias e as dos filhos, nunca as de outro responsavel.
    const targets: PreferenceTarget[] = profiles
      .filter(
        (p) =>
          p.family_id === actor.family_id &&
          (p.id === actor.id || p.role === 'child'),
      )
      .map((p) => ({
        profileId: p.id,
        displayName: p.display_name,
        role: p.role as 'parent' | 'child',
        preferences: byProfile.get(p.id) ?? DEFAULT_PREFERENCES,
      }))
      .sort((a, b) => {
        if (a.profileId === actor.id) return -1;
        if (b.profileId === actor.id) return 1;
        return a.displayName.localeCompare(b.displayName, 'pt-BR');
      });

    return {
      actorProfileId: actor.id,
      familyId: actor.family_id,
      familyDefault,
      targets,
    };
  } catch {
    return null;
  }
}

export interface ChildSettingsData {
  readonly profileId: string;
  readonly preferences: Preferences;
  readonly familyDefault: Preferences;
}

/** Carrega somente o proprio perfil e o padrao da familia (permissao de som). */
export async function loadChildSettings(): Promise<ChildSettingsData | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) return null;

    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, user_id, family_id, role');
    const { data: rows } = await supabase.from('preferences').select(PREFERENCES_SELECT);
    if (!profiles || !rows) return null;

    const actor = profiles.find((p) => p.user_id === user.id && p.role === 'child');
    if (!actor) return null;

    const ownRow = rows.find((r) => r.profile_id === actor.id);
    const defaultRow = rows.find((r) => r.profile_id === null && r.family_id === actor.family_id);
    return {
      profileId: actor.id,
      preferences: preferencesFromRow(ownRow) ?? DEFAULT_PREFERENCES,
      familyDefault: preferencesFromRow(defaultRow) ?? DEFAULT_PREFERENCES,
    };
  } catch {
    return null;
  }
}
