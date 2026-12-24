import { messageFromError } from '@/shared/store/base-query';

export const TASK_TAB_LABELS = {
  aguardando: 'Aguardando',
  concluidas: 'Concluídas',
  gerenciar: 'Gerenciar',
} as const;

export type TaskTab = keyof typeof TASK_TAB_LABELS;

export const TASK_TABS: readonly TaskTab[] = ['aguardando', 'concluidas', 'gerenciar'];

export const TAB_ANNOUNCEMENTS: Record<TaskTab, string> = {
  aguardando: 'Aguardando confirmacao',
  concluidas: 'Tarefas concluidas',
  gerenciar: 'Gerenciar tarefas',
};

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_STEP: 'Confira o titulo, a categoria e as etapas da tarefa.',
  SHIELD_WITHOUT_ANSWER: 'O escudo so funciona quando o quiz tem gabarito.',
  ESSAY_REQUIRES_CONFIRMATION: 'Tarefa com dissertativa exige confirmacao do responsavel.',
  INVALID_RECURRENCE: 'Confira a recorrencia e a data de inicio da tarefa.',
  INVALID_POINTS: 'Os pontos precisam ser um numero inteiro maior ou igual a zero.',
  INVALID_TIMER_LIMIT: 'O tempo limite precisa ficar entre 10 segundos e 2 horas.',
  INVALID_DURATION: 'O tempo limite precisa ficar entre 10 segundos e 2 horas.',
  INVALID_TIME: 'O horario informado nao e valido.',
  INVALID_DATE: 'A data informada nao e valida.',
  INVALID_COMMAND: 'Nao foi possivel concluir a edicao. Tente de novo.',
  INVALID_ID: 'Esta tarefa ja foi alterada. Recarregue a lista.',
  TASK_NOT_FOUND: 'Tarefa nao encontrada na familia.',
  VERSION_NOT_FOUND: 'Tarefa sem versao.',
  ROLE_NOT_ALLOWED: 'Apenas o responsavel da familia pode fazer isso.',
  FAMILY_MISMATCH: 'A crianca nao pertence a esta familia.',
};

/** Traduz tanto DomainError do core quanto `message` = codigo vinda do banco. */
export function messageFromTaskError(error: unknown): string {
  if (!error || typeof error !== 'object') return 'Algo deu errado. Tente de novo.';
  const candidate = error as { code?: unknown; message?: unknown };
  const code = typeof candidate.code === 'string' ? candidate.code : undefined;
  const raw = typeof candidate.message === 'string' ? candidate.message : '';
  const key = code ?? (ERROR_MESSAGES[raw] ? raw : undefined);
  if (key && ERROR_MESSAGES[key]) return ERROR_MESSAGES[key] ?? raw;
  return messageFromError(error);
}

export const EDITOR_MESSAGES = {
  created: 'Tarefa criada.',
  edited: 'Nova versao salva. As ocorrencias ainda nao comecadas foram atualizadas.',
  archived: 'Tarefa arquivada. O historico continua disponivel.',
  loadError: 'Nao foi possivel carregar as tarefas.',
  empty: 'Nenhuma tarefa cadastrada ainda.',
  editWarning:
    'Editar cria uma nova versao. Ocorrencias ja iniciadas ou enviadas ficam na versao anterior.',
  archiveConfirm: 'Arquivar esta tarefa? Ela deixa de gerar ocorrencias novas.',
} as const;
