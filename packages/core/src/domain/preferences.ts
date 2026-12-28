import { domainError } from './errors';
import { err, ok, type Result } from './result';

/**
 * Preferencias de acessibilidade, com dono (responsavel ou crianca).
 * Espelha o dominio validado em `public.preferences` e nas RPCs 0025.
 * Nenhum dado de saude ou diagnostico e guardado: so ajustes de interface.
 */

export type FontSizeLevel = 1 | 2 | 3 | 4;
export type ContrastPreference = 'system' | 'standard' | 'high';
export type ThemePreference = 'system' | 'light' | 'dark';
export type FontFamilyPreference = 'facilitated' | 'dyslexia';
export type ComplexityPreference = 'standard' | 'simple';
export type MotionPreference = 'system' | 'reduce' | 'allow';

export interface Preferences {
  readonly fontSizeLevel: FontSizeLevel;
  readonly contrast: ContrastPreference;
  readonly theme: ThemePreference;
  readonly fontFamily: FontFamilyPreference;
  readonly complexity: ComplexityPreference;
  readonly motion: MotionPreference;
  readonly soundsEnabled: boolean;
  readonly calmMode: boolean;
  readonly schemaVersion: 1;
}

export type PreferenceKey = Exclude<keyof Preferences, 'schemaVersion'>;
export type PreferencePatch = Partial<{ -readonly [K in PreferenceKey]: Preferences[K] }>;
export type PreferenceActorRole = 'parent' | 'child';

export const FONT_SCALES: Readonly<Record<FontSizeLevel, number>> = {
  1: 100,
  2: 115,
  3: 130,
  4: 150,
};

export const DEFAULT_PREFERENCES: Preferences = {
  fontSizeLevel: 1,
  contrast: 'system',
  theme: 'system',
  fontFamily: 'facilitated',
  complexity: 'standard',
  motion: 'system',
  soundsEnabled: false,
  calmMode: false,
  schemaVersion: 1,
};

export const PARENT_PREFERENCE_KEYS = [
  'fontSizeLevel',
  'contrast',
  'theme',
  'fontFamily',
  'complexity',
  'motion',
  'soundsEnabled',
  'calmMode',
] as const satisfies readonly PreferenceKey[];

export const CHILD_PREFERENCE_KEYS = [
  'theme',
  'soundsEnabled',
  'calmMode',
] as const satisfies readonly PreferenceKey[];

const CONTRAST_VALUES: readonly ContrastPreference[] = ['system', 'standard', 'high'];
const THEME_VALUES: readonly ThemePreference[] = ['system', 'light', 'dark'];
const FONT_FAMILY_VALUES: readonly FontFamilyPreference[] = ['facilitated', 'dyslexia'];
const COMPLEXITY_VALUES: readonly ComplexityPreference[] = ['standard', 'simple'];
const MOTION_VALUES: readonly MotionPreference[] = ['system', 'reduce', 'allow'];

function isOneOf<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function isFontSizeLevel(value: unknown): value is FontSizeLevel {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

function invalid(message: string): Result<never> {
  return err(domainError('INVALID_PREFERENCE', message));
}

/** Normaliza qualquer registro (JSON de cookie, linha do banco) para o formato v1. */
export function normalizePreferences(input: unknown): Preferences {
  if (!input || typeof input !== 'object') return DEFAULT_PREFERENCES;
  const raw = input as Record<string, unknown>;
  return {
    fontSizeLevel: isFontSizeLevel(raw.fontSizeLevel) ? raw.fontSizeLevel : DEFAULT_PREFERENCES.fontSizeLevel,
    contrast: isOneOf(raw.contrast, CONTRAST_VALUES) ? raw.contrast : DEFAULT_PREFERENCES.contrast,
    theme: isOneOf(raw.theme, THEME_VALUES) ? raw.theme : DEFAULT_PREFERENCES.theme,
    fontFamily: isOneOf(raw.fontFamily, FONT_FAMILY_VALUES)
      ? raw.fontFamily
      : DEFAULT_PREFERENCES.fontFamily,
    complexity: isOneOf(raw.complexity, COMPLEXITY_VALUES)
      ? raw.complexity
      : DEFAULT_PREFERENCES.complexity,
    motion: isOneOf(raw.motion, MOTION_VALUES) ? raw.motion : DEFAULT_PREFERENCES.motion,
    soundsEnabled:
      typeof raw.soundsEnabled === 'boolean' ? raw.soundsEnabled : DEFAULT_PREFERENCES.soundsEnabled,
    calmMode: typeof raw.calmMode === 'boolean' ? raw.calmMode : DEFAULT_PREFERENCES.calmMode,
    schemaVersion: 1,
  };
}

/** Allowlist por papel, pareada com `public.update_preferences` (0025). */
export function allowedPreferenceKeys(role: PreferenceActorRole): readonly PreferenceKey[] {
  return role === 'parent' ? PARENT_PREFERENCE_KEYS : CHILD_PREFERENCE_KEYS;
}

/** Valida um patch antes de chamar a RPC; recusa campos fora do papel ou do dominio. */
export function validatePreferencePatch(
  role: PreferenceActorRole,
  patch: unknown,
): Result<PreferencePatch> {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    return invalid('patch de preferencias invalido');
  }
  const raw = patch as Record<string, unknown>;
  const allowed = allowedPreferenceKeys(role);
  const clean: PreferencePatch = {};

  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.includes(key as PreferenceKey)) {
      return err(domainError('ROLE_NOT_ALLOWED', `ajuste nao permitido: ${key}`));
    }
    switch (key) {
      case 'fontSizeLevel':
        if (!isFontSizeLevel(value)) return invalid('nivel de fonte invalido');
        clean.fontSizeLevel = value;
        break;
      case 'contrast':
        if (!isOneOf(value, CONTRAST_VALUES)) return invalid('contraste invalido');
        clean.contrast = value;
        break;
      case 'theme':
        if (!isOneOf(value, THEME_VALUES)) return invalid('tema invalido');
        clean.theme = value;
        break;
      case 'fontFamily':
        if (!isOneOf(value, FONT_FAMILY_VALUES)) return invalid('fonte invalida');
        clean.fontFamily = value;
        break;
      case 'complexity':
        if (!isOneOf(value, COMPLEXITY_VALUES)) return invalid('complexidade invalida');
        clean.complexity = value;
        break;
      case 'motion':
        if (!isOneOf(value, MOTION_VALUES)) return invalid('movimento invalido');
        clean.motion = value;
        break;
      case 'soundsEnabled':
        if (typeof value !== 'boolean') return invalid('som invalido');
        clean.soundsEnabled = value;
        break;
      case 'calmMode':
        if (typeof value !== 'boolean') return invalid('modo calmo invalido');
        clean.calmMode = value;
        break;
      default:
        return invalid('ajuste desconhecido');
    }
  }
  return ok(clean);
}

/** Regra efetiva das preferencias do responsavel: modo calmo reduz movimento. */
export function effectiveParentPreferences(parent: Preferences): Preferences {
  return parent.calmMode && parent.motion !== 'reduce'
    ? { ...parent, motion: 'reduce' }
    : parent;
}

/**
 * Regra efetiva da crianca: modo calmo e a soma dos dois (a crianca liga, nunca
 * desliga o que o responsavel ativou); som so toca se o responsavel permitiu e
 * a crianca ligou; movimento herda o do responsavel e calmo fora reduzido.
 */
export function effectiveChildPreferences(parent: Preferences, child: Preferences): Preferences {
  const calmMode = parent.calmMode || child.calmMode;
  const soundsEnabled = parent.soundsEnabled && child.soundsEnabled && !parent.calmMode;
  const motion: MotionPreference = calmMode || parent.motion === 'reduce' ? 'reduce' : parent.motion;
  return {
    ...child,
    motion,
    soundsEnabled,
    calmMode,
    schemaVersion: 1,
  };
}

export interface HtmlPreferenceAttributes {
  readonly 'data-theme': ThemePreference;
  readonly 'data-contrast': ContrastPreference;
  readonly 'data-scale': string;
  readonly 'data-font': 'default' | 'dyslexia';
  readonly 'data-motion': 'system' | 'reduced' | 'full';
  readonly 'data-complexity': ComplexityPreference;
  readonly 'data-calm': 'true' | 'false';
  readonly 'data-sounds': 'true' | 'false';
}

/**
 * Atributos escritos no `<html>` pelo servidor (sem flash).
 * `system` e resolvido por media queries em tokens.css, sem JS no cliente.
 */
export function htmlAttributesOf(prefs: Preferences): HtmlPreferenceAttributes {
  return {
    'data-theme': prefs.theme,
    'data-contrast': prefs.contrast,
    'data-scale': String(FONT_SCALES[prefs.fontSizeLevel]),
    'data-font': prefs.fontFamily === 'dyslexia' ? 'dyslexia' : 'default',
    'data-motion':
      prefs.motion === 'reduce'
        ? 'reduced'
        : prefs.motion === 'allow'
          ? 'full'
          : 'system',
    'data-complexity': prefs.complexity,
    'data-calm': prefs.calmMode ? 'true' : 'false',
    'data-sounds': prefs.soundsEnabled ? 'true' : 'false',
  };
}

/** Atalhos de um toque, descritos pelo efeito (nunca por condicao de saude). */
export const PREFERENCE_SHORTCUTS: ReadonlyArray<{
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly patch: PreferencePatch;
}> = [
  {
    id: 'leitura-facilitada',
    label: 'Leitura facilitada',
    description: 'Letras maiores, mais espaco entre linhas e uma etapa por vez.',
    patch: { fontSizeLevel: 2, fontFamily: 'dyslexia', complexity: 'simple' },
  },
  {
    id: 'mais-calma',
    label: 'Mais calma',
    description: 'Sem animacoes e com sons desligados.',
    patch: { calmMode: true, motion: 'reduce', soundsEnabled: false },
  },
  {
    id: 'contraste-forte',
    label: 'Contraste forte',
    description: 'Bordas e textos com mais separacao.',
    patch: { contrast: 'high' },
  },
];
