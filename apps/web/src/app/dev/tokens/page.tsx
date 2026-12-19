'use client';

import { colorCombos, colorTokenKeys, categories, scales } from '@tarefitas/ui';
import { useEffect, useState } from 'react';

const axes = {
  theme: ['light', 'dark'],
  contrast: ['default', 'high'],
  audience: ['parent', 'child'],
  scale: ['100', '115', '130', '150'],
  font: ['default', 'dyslexia'],
  motion: ['system', 'reduced', 'full'],
  complexity: ['standard', 'simple'],
} as const;

type Axis = keyof typeof axes;
type State = { [K in Axis]: (typeof axes)[K][number] };

const defaults: State = {
  theme: 'light',
  contrast: 'default',
  audience: 'parent',
  scale: '100',
  font: 'default',
  motion: 'system',
  complexity: 'standard',
};

function Swatch({ name, varName }: { name: string; varName: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
      <span
        style={{
          width: 28,
          height: 28,
          borderRadius: 6,
          background: `var(${varName})`,
          border: '2px solid var(--color-border)',
          display: 'inline-block',
        }}
      />
      <code style={{ fontSize: 12 }}>{name}</code>
    </div>
  );
}

export default function TokensDevPage() {
  const [state, setState] = useState<State>(defaults);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = state.theme;
    root.dataset.contrast = state.contrast;
    root.dataset.audience = state.audience;
    root.dataset.scale = state.scale;
    root.dataset.font = state.font;
    root.dataset.motion = state.motion;
    root.dataset.complexity = state.complexity;
  }, [state]);

  useEffect(() => {
    return () => {
      const root = document.documentElement;
      (Object.keys(defaults) as Axis[]).forEach((k) => {
        root.dataset[k] = defaults[k];
      });
    };
  }, []);

  function set<K extends Axis>(key: K, value: State[K]) {
    setState((s) => ({ ...s, [key]: value }));
  }

  return (
    <main
      style={{
        padding: 'var(--space-6)',
        maxWidth: 1100,
        margin: '0 auto',
        fontFamily: 'var(--font-body)',
      }}
    >
      <h1 style={{ fontSize: 'var(--text-3xl)', marginBottom: 'var(--space-2)' }}>
        Tokens (Etapa 5)
      </h1>
      <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-4)' }}>
        Pagina de teste interna. Use os controles para alternar os atributos no &lt;html&gt;.
      </p>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 'var(--space-3)',
          marginBottom: 'var(--space-8)',
          padding: 'var(--space-4)',
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-card)',
        }}
      >
        {(Object.keys(axes) as Axis[]).map((axis) => (
          <label key={axis} style={{ display: 'grid', gap: 4, fontSize: 'var(--text-label)' }}>
            <span style={{ fontWeight: 600 }}>data-{axis}</span>
            <select
              value={state[axis]}
              onChange={(e) => set(axis, e.target.value as State[Axis])}
              style={{
                minHeight: 'var(--target-min)',
                padding: '0 var(--space-2)',
                borderRadius: 'var(--radius-input)',
                border: '2px solid var(--color-border)',
                background: 'var(--color-surface)',
                color: 'var(--color-text)',
                fontSize: 'var(--text-body)',
              }}
            >
              {axes[axis].map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        ))}
      </section>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: 'var(--space-4)',
          marginBottom: 'var(--space-8)',
        }}
      >
        <div
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-card)',
            padding: 'var(--space-4)',
            boxShadow: 'var(--shadow-2)',
          }}
        >
          <h2 style={{ fontSize: 'var(--text-lg)', marginTop: 0 }}>Superficie / texto</h2>
          <p>
            Texto principal (corpo).{' '}
            <span style={{ color: 'var(--color-text-muted)' }}>Texto secundario (muted).</span>
          </p>
          <p>
            <a href="#foco" style={{ color: 'var(--color-primary)' }}>
              Link/acao primaria
            </a>
          </p>
          <button
            type="button"
            style={{
              minHeight: 'var(--target-min)',
              padding: '0 var(--space-4)',
              borderRadius: 'var(--radius-input)',
              border: 'none',
              background: 'var(--color-primary)',
              color: 'var(--color-on-primary)',
              fontSize: 'var(--text-body)',
              cursor: 'pointer',
            }}
          >
            Botao primario
          </button>
        </div>

        <div
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-card)',
            padding: 'var(--space-4)',
            boxShadow: 'var(--shadow-1)',
          }}
        >
          <h2 style={{ fontSize: 'var(--text-lg)', marginTop: 0 }}>Estados (icone + texto + cor)</h2>
          <p
            style={{
              background: 'var(--color-attention-bg)',
              color: 'var(--color-attention)',
              padding: 8,
              borderRadius: 8,
            }}
          >
            (!) Precisa de olhar (atencao)
          </p>
          <p
            style={{
              background: 'var(--color-danger-bg)',
              color: 'var(--color-danger)',
              padding: 8,
              borderRadius: 8,
            }}
          >
            (x) Erro (so area dos pais)
          </p>
          <p
            style={{
              background: 'var(--color-success-bg)',
              color: 'var(--color-on-success)',
              padding: 8,
              borderRadius: 8,
            }}
          >
            (ok) Concluido / sucesso
          </p>
        </div>

        <div
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-card)',
            padding: 'var(--space-4)',
          }}
        >
          <h2 style={{ fontSize: 'var(--text-lg)', marginTop: 0 }}>Amostras</h2>
          <Swatch name="bg" varName="--color-bg" />
          <Swatch name="surface" varName="--color-surface" />
          <Swatch name="primary" varName="--color-primary" />
          <Swatch name="accent" varName="--color-accent" />
          <Swatch name="focus" varName="--color-focus" />
          <Swatch name="border" varName="--color-border" />
        </div>
      </section>

      <section style={{ marginBottom: 'var(--space-8)' }}>
        <h2 style={{ fontSize: 'var(--text-xl)' }}>Categorias (tint + icone + texto escuro)</h2>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
          {Object.entries(categories).map(([key, cat]) => (
            <div
              key={key}
              style={{
                background: cat.tint,
                color: cat.text,
                borderRadius: 'var(--radius-card)',
                padding: 'var(--space-3) var(--space-4)',
                minWidth: 140,
                border: `2px solid ${cat.icon}`,
              }}
            >
              <div style={{ fontWeight: 700 }}>{cat.label}</div>
              <div style={{ fontSize: 'var(--text-xs)' }}>{key}</div>
            </div>
          ))}
        </div>
      </section>

      <section style={{ marginBottom: 'var(--space-8)' }}>
        <h2 style={{ fontSize: 'var(--text-xl)' }}>Tipografia (escala 1.125 / 16px)</h2>
        <div style={{ display: 'grid', gap: 4 }}>
          <span style={{ fontSize: 'var(--text-xs)' }}>xs 14 ? rotulo minimo</span>
          <span style={{ fontSize: 'var(--text-sm)' }}>sm 16 ? corpo base</span>
          <span style={{ fontSize: 'var(--text-md)' }}>md 18</span>
          <span style={{ fontSize: 'var(--text-lg)' }}>lg 20</span>
          <span style={{ fontSize: 'var(--text-xl)' }}>xl 22.5</span>
          <span style={{ fontSize: 'var(--text-2xl)' }}>2xl 25</span>
          <span style={{ fontSize: 'var(--text-3xl)' }}>3xl 28</span>
        </div>
      </section>

      <section id="foco">
        <h2 style={{ fontSize: 'var(--text-xl)' }}>Alvo de toque / foco</h2>
        <p style={{ color: 'var(--color-text-muted)' }}>
          Alvo minimo: <code>var(--target-min)</code> (44px parent, 56px child). Tab ate aqui para ver
          o foco.
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            style={{
              minHeight: 'var(--target-min)',
              minWidth: 'var(--target-min)',
              padding: '0 var(--space-4)',
              borderRadius: 'var(--radius-input)',
              border: '2px solid var(--color-border)',
              background: 'var(--color-surface)',
              color: 'var(--color-text)',
            }}
          >
            Secundario
          </button>
          <input
            aria-label="Campo de exemplo"
            placeholder="Campo (44/56px)"
            style={{
              minHeight: 'var(--target-min)',
              padding: '0 var(--space-3)',
              borderRadius: 'var(--radius-input)',
              border: '2px solid var(--color-border)',
              fontSize: 'var(--text-body)',
              background: 'var(--color-surface)',
              color: 'var(--color-text)',
            }}
          />
        </div>
      </section>

      <p style={{ marginTop: 'var(--space-8)', color: 'var(--color-text-muted)', fontSize: 'var(--text-xs)' }}>
        combinacoes: {colorCombos.map((c) => c.theme + '/' + c.contrast).join(', ')} | tokens:{' '}
        {colorTokenKeys.length} | densidades: parent/child | escalas: {scales.join('/')}%
      </p>
    </main>
  );
}
