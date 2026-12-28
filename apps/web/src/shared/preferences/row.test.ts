import { preferencesFromRow, type PreferencesRow } from './row';

const row: PreferencesRow = {
  family_id: 'fam-1',
  profile_id: 'prof-1',
  font_size_level: 3,
  contrast: 'high',
  theme: 'dark',
  font_family: 'dyslexia',
  complexity: 'simple',
  motion: 'reduce',
  sounds_enabled: true,
  calm_mode: false,
  schema_version: 1,
};

describe('preferencesFromRow', () => {
  it('converte colunas do banco para o formato do core', () => {
    expect(preferencesFromRow(row)).toEqual({
      fontSizeLevel: 3,
      contrast: 'high',
      theme: 'dark',
      fontFamily: 'dyslexia',
      complexity: 'simple',
      motion: 'reduce',
      soundsEnabled: true,
      calmMode: false,
      schemaVersion: 1,
    });
  });

  it('devolve null quando nao ha linha', () => {
    expect(preferencesFromRow(null)).toBeNull();
  });
});
