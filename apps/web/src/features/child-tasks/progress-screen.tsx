'use client';

import { useGetProgressQuery } from './api';
import type { ChildProgress } from './types';

export function ProgressScreen({ initialData }: { readonly initialData: ChildProgress }) {
  const { data } = useGetProgressQuery({
    weekStart: initialData.weekStart,
    weekEnd: initialData.weekEnd,
  });
  const progress = data ?? initialData;

  return (
    <div>
      <h1 style={{ marginTop: 0 }}>Meu progresso</h1>
      <ul className="tf-child-list">
        <li className="tf-child-card">Pontos: <strong>{progress.points}</strong></li>
        <li className="tf-child-card">Saldo: <strong>{progress.balance}</strong></li>
        <li className="tf-child-card">
          Tarefas da semana: <strong>{progress.weekApproved} de {progress.weekTotal}</strong>
        </li>
      </ul>
    </div>
  );
}
