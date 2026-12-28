import { DEFAULT_PREFERENCES } from '@tarefitas/core';
import { decodePreferenceCookie, encodePreferenceCookie } from './cookie';

describe('cookie espelho de preferencias', () => {
  it('faz roundtrip sem guardar identidade nem schema_version separado', () => {
    const prefs = {
      ...DEFAULT_PREFERENCES,
      fontSizeLevel: 3 as const,
      contrast: 'high' as const,
      theme: 'dark' as const,
      complexity: 'simple' as const,
    };
    const raw = encodePreferenceCookie(prefs);
    expect(raw).not.toContain('updated_by');
    expect(raw).not.toContain('familyId');
    expect(raw).not.toContain('family_id');
    expect(raw).not.toContain('profile_id');
    expect(raw).not.toContain('user_id');
    expect(raw).not.toContain('role');
    expect(decodePreferenceCookie(raw)).toEqual(prefs);
  });

  it('descarta cookie corrompido ou de outra versao', () => {
    expect(decodePreferenceCookie(undefined)).toBeNull();
    expect(decodePreferenceCookie('not-json')).toBeNull();
    expect(decodePreferenceCookie(encodeURIComponent('{"v":99,"theme":"dark"}'))).toBeNull();
  });
});
