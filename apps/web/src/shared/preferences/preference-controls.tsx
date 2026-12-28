'use client';

import {
  FONT_SCALES,
  type ContrastPreference,
  type ComplexityPreference,
  type FontFamilyPreference,
  type FontSizeLevel,
  type MotionPreference,
  type PreferenceKey,
  type PreferencePatch,
  type Preferences,
  type ThemePreference,
} from '@tarefitas/core';

const SCALE_LABELS: Record<FontSizeLevel, string> = {
  1: '100% — tamanho padrao',
  2: '115% — um pouco maior',
  3: '130% — grande',
  4: '150% — muito grande',
};

function RadioGroup<T extends string | number>({
  legend,
  name,
  value,
  options,
  disabled,
  onChange,
}: {
  readonly legend: string;
  readonly name: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly disabled?: boolean;
  readonly onChange: (value: T) => void;
}) {
  return (
    <fieldset className="tf-settings-field" disabled={disabled}>
      <legend>{legend}</legend>
      <div className="tf-settings-options">
        {options.map((option) => (
          <label key={String(option.value)} className="tf-settings-option">
            <input
              type="radio"
              name={name}
              value={String(option.value)}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Controles de ajustes por efeito (nunca por condicao ou diagnostico). */
export function PreferenceControls({
  value,
  allowed,
  soundPermission = true,
  onChange,
}: {
  readonly value: Preferences;
  readonly allowed: readonly PreferenceKey[];
  readonly soundPermission?: boolean;
  readonly onChange: (patch: PreferencePatch) => void;
}) {
  const can = (key: PreferenceKey) => allowed.includes(key);

  return (
    <div className="tf-settings-controls">
      {can('fontSizeLevel') ? (
        <RadioGroup<FontSizeLevel>
          legend="Tamanho da leitura"
          name="fontSizeLevel"
          value={value.fontSizeLevel}
          options={([1, 2, 3, 4] as const).map((level) => ({
            value: level,
            label: SCALE_LABELS[level],
          }))}
          onChange={(fontSizeLevel) => onChange({ fontSizeLevel })}
        />
      ) : null}

      {can('contrast') ? (
        <RadioGroup<ContrastPreference>
          legend="Contraste"
          name="contrast"
          value={value.contrast}
          options={[
            { value: 'system', label: 'Seguir o aparelho' },
            { value: 'standard', label: 'Padrao' },
            { value: 'high', label: 'Alto — mais separacao entre texto e fundo' },
          ]}
          onChange={(contrast) => onChange({ contrast })}
        />
      ) : null}

      {can('theme') ? (
        <RadioGroup<ThemePreference>
          legend="Tema"
          name="theme"
          value={value.theme}
          options={[
            { value: 'system', label: 'Seguir o aparelho' },
            { value: 'light', label: 'Claro' },
            { value: 'dark', label: 'Escuro' },
          ]}
          onChange={(theme) => onChange({ theme })}
        />
      ) : null}

      {can('fontFamily') ? (
        <RadioGroup<FontFamilyPreference>
          legend="Espaco entre letras e linhas"
          name="fontFamily"
          value={value.fontFamily}
          options={[
            { value: 'facilitated', label: 'Padrao' },
            { value: 'dyslexia', label: 'Mais espaco para leitura' },
          ]}
          onChange={(fontFamily) => onChange({ fontFamily })}
        />
      ) : null}

      {can('complexity') ? (
        <RadioGroup<ComplexityPreference>
          legend="Quantidade de informacao na tela"
          name="complexity"
          value={value.complexity}
          options={[
            { value: 'standard', label: 'Padrao — tudo visivel' },
            { value: 'simple', label: 'Uma coisa por vez' },
          ]}
          onChange={(complexity) => onChange({ complexity })}
        />
      ) : null}

      {can('motion') ? (
        <RadioGroup<MotionPreference>
          legend="Movimento"
          name="motion"
          value={value.motion}
          options={[
            { value: 'system', label: 'Seguir o aparelho' },
            { value: 'reduce', label: 'Reduzir animacoes' },
            { value: 'allow', label: 'Permitir animacoes' },
          ]}
          onChange={(motion) => onChange({ motion })}
        />
      ) : null}

      {can('soundsEnabled') ? (
        <fieldset className="tf-settings-field" disabled={!soundPermission}>
          <legend>Sons</legend>
          <label className="tf-settings-option">
            <input
              type="checkbox"
              checked={value.soundsEnabled && soundPermission}
              onChange={(e) => onChange({ soundsEnabled: e.target.checked })}
            />
            <span>
              {soundPermission
                ? 'Ligar sons suaves apos cada acao'
                : 'Sons desligados pelo responsavel'}
            </span>
          </label>
        </fieldset>
      ) : null}

      {can('calmMode') ? (
        <fieldset className="tf-settings-field">
          <legend>Modo calmo</legend>
          <label className="tf-settings-option">
            <input
              type="checkbox"
              checked={value.calmMode}
              onChange={(e) => onChange({ calmMode: e.target.checked })}
            />
            <span>Menos estimulos: sem animacoes</span>
          </label>
        </fieldset>
      ) : null}

      <p className="tf-settings-hint">Escala atual: {FONT_SCALES[value.fontSizeLevel]}%.</p>
    </div>
  );
}
