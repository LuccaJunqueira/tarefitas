import { describe, expect, it } from '@jest/globals';
import { nextActivityTimestamp, shouldExpireByInactivity } from '@/shared/inactivity';

describe('inactivity', () => {
  it('expira apos 2h sem uso', () => {
    const last = Date.UTC(2026, 0, 1, 10, 0, 0);
    expect(shouldExpireByInactivity(last, last + 2 * 60 * 60 * 1000 - 1)).toBe(false);
    expect(shouldExpireByInactivity(last, last + 2 * 60 * 60 * 1000)).toBe(true);
  });

  it('nao avanca marcador enquanto timer de tarefa roda', () => {
    const last = 1000;
    expect(nextActivityTimestamp(9999, true, last)).toBe(1000);
    expect(nextActivityTimestamp(9999, false, last)).toBe(9999);
  });
});
