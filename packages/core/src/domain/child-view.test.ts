import {
  CHILD_COPY,
  childStatusCopy,
  dayPeriodOf,
  formatCountdown,
  timerMilestone,
  weekBoundsOf,
} from './child-view';

describe('dayPeriodOf', () => {
  it.each([
    ['00:00', 'noite'],
    ['04:59', 'noite'],
    ['05:00', 'manha'],
    ['11:59', 'manha'],
    ['12:00', 'tarde'],
    ['17:59', 'tarde'],
    ['18:00', 'noite'],
    ['23:59', 'noite'],
    [null, 'manha'],
  ] as const)('%s -> %s', (time, expected) => {
    expect(dayPeriodOf(time)).toBe(expected);
  });
});

describe('childStatusCopy', () => {
  it('usa frase neutra para toda espera, sem a palavra incorreta', () => {
    for (const reason of ['respostaIncorreta', 'exigida', 'dissertativa', 'pedidoDeAjuda', 'pedidoDeTempo']) {
      const copy = childStatusCopy('aguardandoResponsavel', reason);
      expect(copy.message.toLowerCase()).not.toContain('incorreta');
      expect(copy.tone).toBe('waiting');
    }
    expect(childStatusCopy('aguardandoResponsavel', 'respostaIncorreta').message).toBe(CHILD_COPY.waiting);
    expect(childStatusCopy('aguardandoResponsavel', 'pedidoDeAjuda').message).toBe(CHILD_COPY.helpSent);
    expect(childStatusCopy('aguardandoResponsavel', 'pedidoDeTempo').message).toBe(CHILD_COPY.moreTimeSent);
  });

  it('mostra Voltou para você com o feedback em destaque', () => {
    const copy = childStatusCopy('emAndamento', null, 'Tente contar devagar.');
    expect(copy.label).toBe('Voltou para você');
    expect(copy.tone).toBe('returned');
  });

  it('trata aprovada e cancelada', () => {
    expect(childStatusCopy('aprovada').tone).toBe('approved');
    expect(childStatusCopy('cancelada').tone).toBe('done');
  });
});

describe('formatCountdown', () => {
  it('formata MM:SS e HH:MM:SS sem negativos', () => {
    expect(formatCountdown(0)).toBe('00:00');
    expect(formatCountdown(-1000)).toBe('00:00');
    expect(formatCountdown(65_000)).toBe('01:05');
    expect(formatCountdown(3_661_000)).toBe('01:01:01');
  });
});

describe('weekBoundsOf', () => {
  it('calcula segunda e domingo no calendario local, sem fuso do ambiente', () => {
    expect(weekBoundsOf('2026-12-26')).toEqual({ weekStart: '2026-12-21', weekEnd: '2026-12-27' });
    expect(weekBoundsOf('2026-12-21')).toEqual({ weekStart: '2026-12-21', weekEnd: '2026-12-27' });
    expect(weekBoundsOf('2026-12-27')).toEqual({ weekStart: '2026-12-21', weekEnd: '2026-12-27' });
  });
});

describe('timerMilestone', () => {
  it('anuncia apenas marcos, nunca a cada segundo', () => {
    expect(timerMilestone(119_000, 120_000, 240_000)).toBe('Metade do tempo.');
    expect(timerMilestone(59_000, 60_000, 240_000)).toBe('Um minuto restante.');
    expect(timerMilestone(29_000, 30_000, 40_000)).toBe('Trinta segundos restantes.');
    expect(timerMilestone(9_000, 10_000, 40_000)).toBe('Dez segundos restantes.');
    expect(timerMilestone(0, 1_000, 40_000)).toBe('O tempo acabou.');
    expect(timerMilestone(118_000, 119_000, 240_000)).toBeNull();
  });
});
