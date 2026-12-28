import { normalizePreferences, type Preferences } from '@tarefitas/core';

export const PREFERENCES_SELECT =
  'family_id, profile_id, font_size_level, contrast, theme, font_family, complexity, motion, sounds_enabled, calm_mode, schema_version';

export interface PreferencesRow {
  readonly family_id: string;
  readonly profile_id: string | null;
  readonly font_size_level: number;
  readonly contrast: string;
  readonly theme: string;
  readonly font_family: string;
  readonly complexity: string;
  readonly motion: string;
  readonly sounds_enabled: boolean;
  readonly calm_mode: boolean;
  readonly schema_version: number;
}

/** Converte a linha do banco em `Preferences`, descartando colunas de auditoria. */
export function preferencesFromRow(row: PreferencesRow | null | undefined): Preferences | null {
  if (!row) return null;
  return normalizePreferences({
    fontSizeLevel: row.font_size_level,
    contrast: row.contrast,
    theme: row.theme,
    fontFamily: row.font_family,
    complexity: row.complexity,
    motion: row.motion,
    soundsEnabled: row.sounds_enabled,
    calmMode: row.calm_mode,
    schemaVersion: row.schema_version,
  });
}
