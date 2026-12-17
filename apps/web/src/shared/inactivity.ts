export const INACTIVITY_LIMIT_MS = 2 * 60 * 60 * 1000;

export function shouldExpireByInactivity(
  lastActiveAtMs: number,
  nowMs: number,
  limitMs = INACTIVITY_LIMIT_MS,
) {
  if (!Number.isFinite(lastActiveAtMs) || !Number.isFinite(nowMs) || !Number.isFinite(limitMs)) {
    return true;
  }
  return nowMs - lastActiveAtMs >= limitMs;
}

export function nextActivityTimestamp(
  nowMs: number,
  isTaskTimerRunning: boolean,
  previousLastActiveAtMs: number,
) {
  if (isTaskTimerRunning) return previousLastActiveAtMs;
  return nowMs;
}
