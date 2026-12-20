import { addDaysIso, formatWeekRange, isIsoDate, mondayOf, panelPath } from './panel-route';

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
});
