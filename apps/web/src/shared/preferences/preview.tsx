'use client';

import { htmlAttributesOf, type Preferences } from '@tarefitas/core';

/** Aplica os atributos somente ao quadro de previa, nunca a pagina inteira. */
export function PreferencePreview({ preferences }: { readonly preferences: Preferences }) {
  return (
    <div className="tf-settings-preview" {...htmlAttributesOf(preferences)}>
      <p className="tf-settings-preview-label">Previa (aplica somente neste quadro)</p>
      <h3 style={{ margin: '0 0 var(--space-2)' }}>Assim fica a leitura</h3>
      <p style={{ margin: '0 0 var(--space-3)' }}>
        Um exemplo de tarefa: arrumar a mochila antes de dormir.
      </p>
      <button type="button" className="tf-simple-btn" disabled>
        Exemplo de botao
      </button>
    </div>
  );
}
