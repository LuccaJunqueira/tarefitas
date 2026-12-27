import type { OccurrenceStatus, WaitReason } from './occurrence';
import type { LocalTime } from './time';

export type DayPeriod = 'manha' | 'tarde' | 'noite';

export const DAY_PERIOD_LABELS: Record<DayPeriod, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
};

export const DAY_PERIOD_ORDER: readonly DayPeriod[] = ['manha', 'tarde', 'noite'];

/**
 * Faixas fixas da Etapa 7, applicadas sempre no fuso da familia (nunca no do navegador).
 * Manha 05:00-11:59, tarde 12:00-17:59, noite 18:00-04:59.
 */
export function dayPeriodOf(time: LocalTime | string | null | undefined): DayPeriod {
  if (!time) return 'manha';
  const match = /^(\d{2}):(\d{2})/.exec(time);
  if (!match) return 'manha';
  const hour = Number(match[1]);
  if (hour >= 5 && hour < 12) return 'manha';
  if (hour >= 12 && hour < 18) return 'tarde';
  return 'noite';
}

export type ChildTone = 'now' | 'waiting' | 'returned' | 'approved' | 'done';

export type ChildStatusCopy = {
  readonly label: string;
  readonly message: string;
  readonly tone: ChildTone;
};

/** Frases curtas e neutras: nunca "incorreta", nunca punicao. */
export const CHILD_COPY = {
  helpConfirm: 'A tarefa vai ficar aguardando uma resposta do responsável. Tudo bem?',
  helpSent: 'Pedido enviado. Vamos esperar o responsável responder.',
  moreTimeSent: 'Pedido enviado. Vamos esperar o responsável responder.',
  timeUp: 'O tempo acabou. Você pode enviar o que fez ou pedir mais tempo.',
  shieldReady: 'Quase! Você pode usar um escudo para tentar de novo.',
  shieldUsed: 'Escudo usado. Pode tentar de novo.',
  waiting: 'Enviado, esperando o responsável olhar.',
  returned: 'Voltou para você.',
  approved: 'Muito bem! Tarefa concluída.',
  overdue: 'Ficaram para trás',
  emptyDay: 'Por hoje está tudo em dia. Aproveite!',
} as const;

export function childStatusCopy(
  status: OccurrenceStatus | string,
  waitReason?: WaitReason | string | null,
  feedback?: string | null,
): ChildStatusCopy {
  if (status === 'aprovada') {
    return { label: 'Concluída', message: CHILD_COPY.approved, tone: 'approved' };
  }
  if (status === 'cancelada') {
    return { label: 'Encerrada', message: 'Esta tarefa foi encerrada.', tone: 'done' };
  }
  if (status === 'aguardandoResponsavel') {
    if (waitReason === 'pedidoDeAjuda') {
      return { label: 'Aguardando ajuda', message: CHILD_COPY.helpSent, tone: 'waiting' };
    }
    if (waitReason === 'pedidoDeTempo') {
      return { label: 'Aguardando mais tempo', message: CHILD_COPY.moreTimeSent, tone: 'waiting' };
    }
    // respostaIncorreta, exigida, dissertativa: todas usam a mesma frase neutra.
    return { label: 'Enviado', message: CHILD_COPY.waiting, tone: 'waiting' };
  }

  const returned = typeof feedback === 'string' && feedback.trim() !== '';
  if (returned) {
    return {
      label: 'Voltou para você',
      message: CHILD_COPY.returned,
      tone: 'returned',
    };
  }
  if (status === 'emAndamento') {
    return { label: 'Em andamento', message: 'Continue no seu ritmo.', tone: 'now' };
  }
  return { label: 'Para fazer', message: 'Quando estiver pronto, comece.', tone: 'now' };
}

/** Segunda e domingo da semana (AAAA-MM-DD) do dia local informado. */
export function weekBoundsOf(localDate: string): { readonly weekStart: string; readonly weekEnd: string } {
  const parsed = Date.parse(`${localDate}T00:00:00Z`);
  if (Number.isNaN(parsed)) {
    throw new RangeError('Data local invalida.');
  }
  const weekday = new Date(parsed).getUTCDay(); // 0 = domingo
  const daysSinceMonday = (weekday + 6) % 7;
  const monday = new Date(parsed - daysSinceMonday * 86_400_000);
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  return {
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
  };
}

/** Formato MM:SS ou HH:MM:SS para o relogio visual. */
export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Marcos anunciados ao leitor de tela: metade do tempo, 60 s, 30 s, 10 s e fim.
 * Nunca anuncia a cada segundo.
 */
export function timerMilestone(
  remainingMs: number,
  previousRemainingMs: number,
  limitMs: number,
): string | null {
  if (remainingMs <= 0) return 'O tempo acabou.';
  const half = limitMs / 2;
  const crossed = (mark: number) =>
    previousRemainingMs > remainingMs && previousRemainingMs >= mark && remainingMs <= mark;
  if (crossed(half)) return 'Metade do tempo.';
  if (crossed(60_000)) return 'Um minuto restante.';
  if (crossed(30_000)) return 'Trinta segundos restantes.';
  if (crossed(10_000)) return 'Dez segundos restantes.';
  return null;
}
