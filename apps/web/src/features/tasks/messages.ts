import { parentPointsFor } from '@tarefitas/core';

export const QUEUE_TITLE = 'Tarefas — fila de confirmação';

export const WAIT_REASON_LABEL: Record<string, string> = {
  exigida: 'Confirmação exigida',
  dissertativa: 'Resposta dissertativa',
  respostaIncorreta: 'Resposta incorreta',
  pedidoDeAjuda: 'Pedido de ajuda',
  pedidoDeTempo: 'Pedido de mais tempo',
};

export function approveAnnouncement(base: number): string {
  return `Tarefa aprovada. Você ganhou ${parentPointsFor(base, 'approve')} pontos`;
}

export function batchApproveAnnouncement(bases: readonly number[]): string {
  const total = bases.reduce((sum, base) => sum + parentPointsFor(base, 'approve'), 0);
  return `${bases.length} tarefas aprovadas. Você ganhou ${total} pontos`;
}

export const MESSAGES = {
  loading: 'Carregando fila...',
  empty: 'Nenhuma tarefa aguardando confirmação.',
  loadError: 'Não foi possível carregar a fila.',
  verMais: 'Ver mais',
  aprovar: 'Aprovar',
  aprovarSelecionadas: 'Aprovar selecionadas',
  lancarNovamente: 'Lançar novamente',
  cancelar: 'Cancelar',
  responder: 'Enviar resposta',
  concederTempo: 'Conceder mais tempo',
  negarTempo: 'Negar mais tempo',
  pontosConcedidos: 'Pontos concedidos (opcional)',
  feedback: 'Mensagem para a criança (opcional)',
  tempoExtra: 'Tempo extra em minutos',
  respondido: 'Resposta enviada.',
  lancada: 'Tarefa lançada novamente.',
  cancelada: 'Tarefa cancelada.',
  tempoConcedido: 'Mais tempo concedido.',
  tempoNegado: 'Pedido de tempo negado.',
  acaoFalhou: 'Não foi possível concluir a ação.',
  resposta: 'Resposta da criança',
  tempoGasto: 'Tempo gasto',
  selecionar: 'Selecionar para aprovar em lote',
  loteAjuda: 'Lote disponível somente para confirmação exigida.',
} as const;

export function formatSpentTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0 s';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours} h ${minutes} min`;
  if (minutes > 0) return `${minutes} min ${seconds} s`;
  return `${seconds} s`;
}
