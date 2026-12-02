import { DomainError } from './errors.js';
import {
  createTimer,
  elapsedMs,
  grantMoreTime,
  isExpired,
  pauseTimer,
  remainingMs,
  resumeTimer,
  startTimer,
} from './timer.js';
import { durationMs } from './duration.js';
import { instantFromIso } from './time.js';

const start = instantFromIso('2026-03-02T12:00:00.000Z');
const at = (seconds: number) => instantFromIso(`2026-03-02T12:00:${String(seconds).padStart(2, '0')}.000Z`);

describe('Timer', () => {
  it('comeca parado, roda e acumula ao pausar', () => {
    let timer = createTimer(durationMs(60_000));
    expect(timer.state).toBe('notStarted');
    expect(elapsedMs(timer, start)).toBe(0);

    timer = startTimer(timer, start);
    expect(timer.state).toBe('running');
    expect(elapsedMs(timer, at(10))).toBe(10_000);

    timer = pauseTimer(timer, at(10));
    expect(timer.state).toBe('paused');
    expect(timer.accumulatedMs).toBe(10_000);
    expect(elapsedMs(timer, at(50))).toBe(10_000);
  });

  it('retomar nao cobra o tempo fora do app', () => {
    let timer = pauseTimer(startTimer(createTimer(durationMs(60_000)), start), at(10));
    timer = resumeTimer(timer, at(50));

    // 10 s antes da pausa + 5 s depois da retomada; os 40 s fora nao contam.
    expect(elapsedMs(timer, at(55))).toBe(15_000);
    expect(remainingMs(timer, at(55))).toBe(45_000);
    expect(isExpired(timer, at(55))).toBe(false);
  });

  it('expira pelo calculo, sem gravar estado', () => {
    const timer = startTimer(createTimer(durationMs(10_000)), start);
    expect(isExpired(timer, at(9))).toBe(false);
    expect(isExpired(timer, at(10))).toBe(true);
    expect(remainingMs(timer, at(30))).toBe(0);
    expect(timer.state).toBe('running');
  });

  it('tempo extra aumenta o limite', () => {
    const timer = grantMoreTime(startTimer(createTimer(durationMs(10_000)), start), 5_000);
    expect(timer.limitMs).toBe(15_000);
    expect(remainingMs(timer, at(5))).toBe(10_000);
  });

  it('recusa operacoes fora de ordem e tempo extra invalido', () => {
    const timer = createTimer(durationMs(10_000));
    expect(() => startTimer(startTimer(timer, start), start)).toThrow(DomainError);
    expect(() => pauseTimer(timer, start)).toThrow(DomainError);
    expect(() => resumeTimer(timer, start)).toThrow(DomainError);
    expect(() => grantMoreTime(timer, 0)).toThrow(DomainError);
    expect(() => grantMoreTime(timer, -1)).toThrow(DomainError);
    expect(() => grantMoreTime(timer, 1.5)).toThrow(DomainError);
  });
});
