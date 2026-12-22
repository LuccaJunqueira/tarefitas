import { spentTimeFromEvents, type SpentTimeEvent } from './spent-time';

const T0 = 1_700_000_000_000;

function event(type: SpentTimeEvent['type'], offsetMs: number, id?: string): SpentTimeEvent {
  return { type, at: T0 + offsetMs, ...(id ? { id } : {}) };
}

describe('spentTimeFromEvents', () => {
  it('soma somente os intervalos ativos, ignorando pausa longa (salto de relogio)', () => {
    const events = [
      event('OccurrenceStarted', 0),
      event('TimerPaused', 2_000),
      // Salto de 3 horas fora do app: nao conta.
      event('TimerResumed', 2_000 + 3 * 60 * 60 * 1000),
      event('OccurrenceSubmitted', 2_000 + 3 * 60 * 60 * 1000 + 5_000),
    ];
    expect(spentTimeFromEvents(events)).toBe(7_000);
  });

  it('conta pausa por ajuda e retomada pela resposta, sem cobrar a espera do responsavel', () => {
    const events = [
      event('OccurrenceStarted', 0),
      event('HelpRequested', 1_000),
      event('HelpAnswered', 10 * 60 * 1000),
      event('OccurrenceSubmitted', 10 * 60 * 1000 + 1_500),
    ];
    expect(spentTimeFromEvents(events)).toBe(2_500);
  });

  it('pedido de tempo pausa e a negacao retoma; relancamento nao abre intervalo duplicado', () => {
    const events = [
      event('OccurrenceStarted', 0),
      event('MoreTimeRequested', 4_000),
      event('TimerPaused', 61_000),
      event('MoreTimeDenied', 60 * 60 * 1000),
      event('OccurrenceRelaunched', 2 * 60 * 60 * 1000),
      event('OccurrenceSubmitted', 2 * 60 * 60 * 1000 + 3_000),
    ];
    expect(spentTimeFromEvents(events)).toBe(4_000 + (60 * 60 * 1000 + 3_000));
  });

  it('nao conta duplicidade de pausa nem intervalo ainda aberto', () => {
    const events = [
      event('OccurrenceStarted', 0),
      event('TimerPaused', 1_000),
      event('TimerPaused', 5_000),
      event('TimerResumed', 9_000),
    ];
    expect(spentTimeFromEvents(events)).toBe(1_000);
  });

  it('ordena eventos fora de ordem e ignora eventos sem inicio', () => {
    const events = [
      event('OccurrenceSubmitted', 5_000, 'c'),
      event('TimerResumed', 3_000, 'b'),
      event('OccurrenceStarted', 0, 'a'),
    ];
    expect(spentTimeFromEvents(events)).toBe(5_000);
    expect(spentTimeFromEvents([event('StepAnswered', 1_000), event('OccurrenceSubmitted', 2_000)])).toBe(0);
  });

  it('para no envio mesmo quando chegam eventos posteriores de aprovacao', () => {
    const events = [
      event('OccurrenceStarted', 0),
      event('OccurrenceSubmitted', 1_200),
      event('OccurrenceApproved', 9 * 60 * 60 * 1000),
    ];
    expect(spentTimeFromEvents(events)).toBe(1_200);
  });
});
