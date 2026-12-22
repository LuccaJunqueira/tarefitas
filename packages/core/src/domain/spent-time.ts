import type { OccurrenceEventType } from './events';

/**
 * Evento minimo necessario para derivar o tempo gasto. Nao depende de rede,
 * relogio do sistema nem de `Date.now()`.
 *
 * `at` e epoch ms (UTC) para que o cliente web possa consumir este modulo
 * isoladamente, sem arrastar o barrel do core no bundle do Turbopack.
 */
export type SpentTimeEvent = {
  readonly type: OccurrenceEventType;
  readonly at: number;
  readonly id?: string;
};

const START_EVENTS: ReadonlySet<OccurrenceEventType> = new Set(['OccurrenceStarted']);

const RESUME_EVENTS: ReadonlySet<OccurrenceEventType> = new Set([
  'TimerResumed',
  'HelpAnswered',
  'MoreTimeGranted',
  'MoreTimeDenied',
  'OccurrenceRelaunched',
]);

const STOP_EVENTS: ReadonlySet<OccurrenceEventType> = new Set([
  'TimerPaused',
  'HelpRequested',
  'MoreTimeRequested',
  'OccurrenceSubmitted',
  'OccurrenceApproved',
  'OccurrenceCancelled',
]);

/**
 * Tempo gasto derivado da linha do tempo de eventos: soma os intervalos entre
 * iniciar/retomar e pausar/entregar. Eventos fora de ordem sao ordenados por
 * instante; um intervalo ainda aberto nao e contado (nao ha `now` aqui).
 *
 * Derivado e nao autoritativo: as regras do timer e dos limites continuam no
 * banco (`timer_accumulated_ms` / `timer_started_at`). Esta funcao serve apenas
 * para mostrar ao responsavel o tempo de trabalho visivel no log.
 */
export function spentTimeFromEvents(events: readonly SpentTimeEvent[]): number {
  const ordered = [...events].sort(
    (left, right) => left.at - right.at || String(left.id ?? '').localeCompare(String(right.id ?? '')),
  );

  let total = 0;
  let runningSince: number | null = null;

  for (const event of ordered) {
    if (START_EVENTS.has(event.type) || RESUME_EVENTS.has(event.type)) {
      if (runningSince === null) runningSince = event.at;
      continue;
    }

    if (STOP_EVENTS.has(event.type) && runningSince !== null) {
      total += Math.max(0, event.at - runningSince);
      runningSince = null;
    }
  }

  return total;
}
