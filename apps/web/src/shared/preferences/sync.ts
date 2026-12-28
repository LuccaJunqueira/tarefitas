'use server';

import {
  DEFAULT_PREFERENCES,
  effectiveChildPreferences,
  effectiveParentPreferences,
} from '@tarefitas/core';
import { cookies } from 'next/headers';
import { createClient } from '@/shared/supabase/server';
import { PREFERENCES_COOKIE, encodePreferenceCookie } from './cookie';
import { PREFERENCES_SELECT, preferencesFromRow } from './row';

/**
 * Atualiza o cookie espelho com as preferencias EFETIVAS do usuario atual.
 * Leitura fresca (sem cache de request) para refletir a escrita que acabou de acontecer.
 * Nunca usa o alvo salvo (pai editando filho/familia nao deve sobrescrever o proprio cookie).
 */
export async function syncPreferenceCookie(): Promise<void> {
  const cookieStore = await cookies();
  let prefs = DEFAULT_PREFERENCES;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: profile } = await supabase
        .from('profiles')
        .select('id, family_id, role')
        .eq('user_id', user.id)
        .maybeSingle();
      if (profile) {
        const { data: ownRow } = await supabase
          .from('preferences')
          .select(PREFERENCES_SELECT)
          .eq('family_id', profile.family_id)
          .eq('profile_id', profile.id)
          .maybeSingle();
        const own = preferencesFromRow(ownRow);
        if (own) {
          if (profile.role === 'child') {
            const { data: familyRow } = await supabase
              .from('preferences')
              .select(PREFERENCES_SELECT)
              .eq('family_id', profile.family_id)
              .is('profile_id', null)
              .maybeSingle();
            prefs = effectiveChildPreferences(preferencesFromRow(familyRow) ?? DEFAULT_PREFERENCES, own);
          } else {
            prefs = effectiveParentPreferences(own);
          }
        }
      }
    }
  } catch {
    // Mantem default; melhor cookie generico do que falhar a acao de salvar.
  }

  cookieStore.set(PREFERENCES_COOKIE, encodePreferenceCookie(prefs), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    secure: process.env.NODE_ENV === 'production',
  });
}

/** Limpa o espelho no logout (cookie httpOnly, sem identidade). */
export async function clearPreferenceCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(PREFERENCES_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    secure: process.env.NODE_ENV === 'production',
  });
}
