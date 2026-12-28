import { normalizePreferences, type Preferences } from '@tarefitas/core';

/** Espelho nao sensivel das preferencias (somente ajustes, sem identidade). */
export const PREFERENCES_COOKIE = 'tf_prefs';
const COOKIE_VERSION = 1;

export function encodePreferenceCookie(preferences: Preferences): string {
  const clean = normalizePreferences(preferences);
  const { schemaVersion, ...adjustments } = clean;
  void schemaVersion;
  return encodeURIComponent(JSON.stringify({ v: COOKIE_VERSION, ...adjustments }));
}

export function decodePreferenceCookie(raw: string | undefined | null): Preferences | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(decodeURIComponent(raw));
    if (!parsed || typeof parsed !== 'object') return null;
    if ((parsed as { v?: unknown }).v !== COOKIE_VERSION) return null;
    return normalizePreferences(parsed);
  } catch {
    return null;
  }
}
