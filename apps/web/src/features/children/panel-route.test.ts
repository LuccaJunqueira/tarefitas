import {
  addDaysIso,
  formatWeekRange,
  isIsoDate,
  mondayOf,
  normalizeWeekStart,
  panelPath,
  todayIsoInTimeZone,
} from './panel-route';

describe('panel route helpers', () => {
  it('normaliza segunda-feira e troca de semana', () => {
    expect(mondayOf('2026-12-20')).toBe('2026-12-14');
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(addDaysIso('2026-12-14', 7)).toBe('2026-12-21');
    expect(addDaysIso('2026-12-14', -7)).toBe('2026-12-07');
  });

  it('monta rota por crianca e valida data ISO', () => {
    expect(panelPath('abc', '2026-12-14')).toBe('/filho/abc/painel?semana=2026-12-14');
    expect(panelPath('a/b')).toBe('/filho/a%2Fb/painel');
    expect(isIsoDate('2026-12-14')).toBe(true);
    expect(isIsoDate('14/12/2026')).toBe(false);
    expect(formatWeekRange('2026-12-14', '2026-12-20')).toMatch(/12/);
  });

  it('fuso da familia define o dia de hoje e a semana, independente do TZ da maquina', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-21T02:00:00Z'));
    try {
      // Sao Paulo ainda esta no domingo (20/12); UTC ja e segunda (21/12).
      expect(todayIsoInTimeZone('America/Sao_Paulo')).toBe('2026-12-20');
      expect(todayIsoInTimeZone('UTC')).toBe('2026-12-21');
      expect(normalizeWeekStart(undefined, 'America/Sao_Paulo')).toBe('2026-12-14');
      expect(normalizeWeekStart(undefined, 'UTC')).toBe('2026-12-21');
    } finally {
      jest.useRealTimers();
    }
  });
});
