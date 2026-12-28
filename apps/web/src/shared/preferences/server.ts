import {
  DEFAULT_PREFERENCES,
  effectiveChildPreferences,
  effectiveParentPreferences,
  type Preferences,
} from '@tarefitas/core';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { createClient } from '@/shared/supabase/server';
import { PREFERENCES_COOKIE, decodePreferenceCookie } from './cookie';
import { PREFERENCES_SELECT, preferencesFromRow } from './row';

export interface ServerPreferences {
  readonly preferences: Preferences;
  readonly role: 'parent' | 'child' | null;
  readonly source: 'db' | 'cookie' | 'default';
}

/**
 * Le as preferencias no servidor (uma vez por requisicao) antes de renderizar
 * o `<html>`: banco quando ha sessao valida, cookie espelho nas paginas publicas.
 * Nenhuma preferencia e decidida pelo navegador depois da primeira pintura.
 */
export const readServerPreferences = cache(async (): Promise<ServerPreferences> => {
  const fromCookie =
    decodePreferenceCookie((await cookies()).get(PREFERENCES_COOKIE)?.value) ?? DEFAULT_PREFERENCES;
  const fallback = (): ServerPreferences => ({
    preferences: fromCookie,
    role: null,
    source: fromCookie === DEFAULT_PREFERENCES ? 'default' : 'cookie',
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return fallback();

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) return fallback();

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, family_id, role')
      .eq('user_id', user.id)
      .maybeSingle();
    if (!profile) return fallback();

    const { data: ownRow } = await supabase
      .from('preferences')
      .select(PREFERENCES_SELECT)
      .eq('family_id', profile.family_id)
      .eq('profile_id', profile.id)
      .maybeSingle();
    const own = preferencesFromRow(ownRow);
    if (!own) return fallback();

    if (profile.role === 'child') {
      const { data: familyRow } = await supabase
        .from('preferences')
        .select(PREFERENCES_SELECT)
        .eq('family_id', profile.family_id)
        .is('profile_id', null)
        .maybeSingle();
      const familyDefault = preferencesFromRow(familyRow) ?? DEFAULT_PREFERENCES;
      return {
        preferences: effectiveChildPreferences(familyDefault, own),
        role: 'child',
        source: 'db',
      };
    }

    return {
      preferences: effectiveParentPreferences(own),
      role: 'parent',
      source: 'db',
    };
  } catch {
    // Sem rede/Supabase disponivel, o espelho do aparelho evita flash e quebra.
    return fallback();
  }
});
