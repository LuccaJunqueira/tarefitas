export type DayValue = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type DayOption = { value: DayValue; label: string; longLabel: string };

const DEFAULT_DAYS: DayOption[] = [
  { value: 'mon', label: 'S', longLabel: 'Segunda' },
  { value: 'tue', label: 'T', longLabel: 'Terca' },
  { value: 'wed', label: 'Q', longLabel: 'Quarta' },
  { value: 'thu', label: 'Q', longLabel: 'Quinta' },
  { value: 'fri', label: 'S', longLabel: 'Sexta' },
  { value: 'sat', label: 'S', longLabel: 'Sabado' },
  { value: 'sun', label: 'D', longLabel: 'Domingo' },
];

export type DayToggleProps = {
  value: DayValue[];
  onChange: (next: DayValue[]) => void;
  label?: string;
  options?: DayOption[];
  disabled?: boolean;
};

export function DayToggle({ value, onChange, label = 'Dias da semana', options = DEFAULT_DAYS, disabled = false }: DayToggleProps) {
  function toggle(day: DayValue) {
    if (disabled) return;
    const has = value.includes(day);
    onChange(has ? value.filter((d) => d !== day) : [...value, day]);
  }

  return (
    <div className="tf-field">
      <span className="tf-field__label">{label}</span>
      <div className="tf-daytoggle" role="group" aria-label={label}>
        {options.map((day) => {
          const pressed = value.includes(day.value);
          return (
            <button
              key={day.value}
              type="button"
              className="tf-daytoggle__btn"
              aria-pressed={pressed}
              aria-label={day.longLabel}
              disabled={disabled}
              onClick={() => toggle(day.value)}
            >
              {day.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
