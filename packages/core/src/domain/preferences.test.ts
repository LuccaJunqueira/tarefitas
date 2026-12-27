import {
  CHILD_PREFERENCE_KEYS,
  DEFAULT_PREFERENCES,
  FONT_SCALES,
  PREFERENCE_SHORTCUTS,
  allowedPreferenceKeys,
  effectiveChildPreferences,
  effectiveParentPreferences,
  htmlAttributesOf,
  normalizePreferences,
  validatePreferencePatch,
} from './preferences';

describe('preferencias (Etapa 9)', () => {
  it('normaliza registro parcial ou invalido para o formato v1', () => {
    expect(normalizePreferences({ fontSizeLevel: 4, theme: 'dark', extra: 'x' })).toEqual({
      ...DEFAULT_PREFERENCES,
      fontSizeLevel: 4,
      theme: 'dark',
    });
    expect(normalizePreferences({ contrast: 'ultra', soundsEnabled: 'sim' })).toEqual(
      DEFAULT_PREFERENCES,
    );
    expect(normalizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
  });

  it('mantem a allowlist da crianca pareada com a regra do banco', () => {
    expect(CHILD_PREFERENCE_KEYS).toEqual(['theme', 'soundsEnabled', 'calmMode']);
    expect(allowedPreferenceKeys('parent')).toHaveLength(8);
    expect(validatePreferencePatch('child', { theme: 'light', calmMode: true }).ok).toBe(true);
    const forbidden = validatePreferencePatch('child', { contrast: 'high' });
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.error.code).toBe('ROLE_NOT_ALLOWED');
  });

  it('recusa dominio invalido e schemaVersion', () => {
    expect(validatePreferencePatch('parent', { fontSizeLevel: 9 }).ok).toBe(false);
    expect(validatePreferencePatch('parent', { soundsEnabled: 'sim' }).ok).toBe(false);
    expect(validatePreferencePatch('parent', { schemaVersion: 2 }).ok).toBe(false);
    expect(validatePreferencePatch('parent', []).ok).toBe(false);
  });

  it('modo calmo da crianca e a soma com o do responsavel; som exige ambos', () => {
    const parent = { ...DEFAULT_PREFERENCES, calmMode: false, soundsEnabled: true };
    const child = { ...DEFAULT_PREFERENCES, calmMode: true, soundsEnabled: true };
    const eff = effectiveChildPreferences(parent, child);
    expect(eff.calmMode).toBe(true);
    expect(eff.soundsEnabled).toBe(true);
    expect(eff.motion).toBe('reduce');

    const parentCalm = { ...parent, calmMode: true };
    const eff2 = effectiveChildPreferences(parentCalm, child);
    expect(eff2.calmMode).toBe(true);
    expect(eff2.soundsEnabled).toBe(false);
    expect(eff2.motion).toBe('reduce');
  });

  it('traduz preferencias em atributos do <html> sem resolver system no cliente', () => {
    expect(htmlAttributesOf(DEFAULT_PREFERENCES)).toEqual({
      'data-theme': 'system',
      'data-contrast': 'system',
      'data-scale': '100',
      'data-font': 'default',
      'data-motion': 'system',
      'data-complexity': 'standard',
      'data-calm': 'false',
      'data-sounds': 'false',
    });
    const custom = normalizePreferences({
      fontSizeLevel: 4,
      contrast: 'high',
      theme: 'dark',
      fontFamily: 'dyslexia',
      complexity: 'simple',
      motion: 'allow',
      soundsEnabled: true,
      calmMode: false,
    });
    expect(htmlAttributesOf(effectiveParentPreferences(custom))).toEqual({
      'data-theme': 'dark',
      'data-contrast': 'high',
      'data-scale': '150',
      'data-font': 'dyslexia',
      'data-motion': 'full',
      'data-complexity': 'simple',
      'data-calm': 'false',
      'data-sounds': 'true',
    });
    expect(FONT_SCALES).toEqual({ 1: 100, 2: 115, 3: 130, 4: 150 });
  });

  it('atalhos descrevem efeito e cabem na allowlist dos pais', () => {
    expect(PREFERENCE_SHORTCUTS.map((s) => s.id)).toEqual([
      'leitura-facilitada',
      'mais-calma',
      'contraste-forte',
    ]);
    for (const shortcut of PREFERENCE_SHORTCUTS) {
      expect(validatePreferencePatch('parent', shortcut.patch).ok).toBe(true);
      expect(shortcut.description).not.toMatch(/dislexia|diagnostico|deficiencia/i);
    }
  });
});
