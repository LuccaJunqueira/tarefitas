import { useRef, type KeyboardEvent, type ClipboardEvent } from 'react';

export type PinInputProps = {
  length?: 4 | 6;
  value: string;
  onChange: (value: string) => void;
  label?: string;
  error?: string;
  disabled?: boolean;
  name?: string;
  autoFocus?: boolean;
};

function onlyDigits(v: string): string {
  return v.replace(/\D/g, '');
}

export function PinInput({
  length = 4,
  value,
  onChange,
  label = 'PIN',
  error,
  disabled = false,
  name = 'pin',
  autoFocus = false,
}: PinInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => onlyDigits(value)[i] ?? '');
  const errorId = error ? `${name}-error` : undefined;

  function focusIndex(i: number) {
    const clamped = Math.max(0, Math.min(length - 1, i));
    refs.current[clamped]?.focus();
  }

  function setDigit(index: number, digit: string) {
    const next = digits.slice();
    next[index] = digit;
    onChange(next.join(''));
  }

  function handleChange(index: number, raw: string) {
    const d = onlyDigits(raw).slice(-1);
    setDigit(index, d);
    if (d && index < length - 1) focusIndex(index + 1);
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        setDigit(index, '');
        e.preventDefault();
      } else if (index > 0) {
        focusIndex(index - 1);
        setDigit(index - 1, '');
        e.preventDefault();
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusIndex(index - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusIndex(index + 1);
    }
  }

  function handlePaste(index: number, e: ClipboardEvent<HTMLInputElement>) {
    const text = onlyDigits(e.clipboardData.getData('text'));
    if (!text) return;
    e.preventDefault();
    const next = digits.slice();
    for (let i = 0; i < text.length && index + i < length; i++) {
      next[index + i] = text[i] as string;
    }
    onChange(next.join(''));
    focusIndex(Math.min(length - 1, index + text.length));
  }

  return (
    <div className="tf-field">
      <span className="tf-field__label" id={`${name}-label`}>{label}</span>
      <div className="tf-pin" role="group" aria-labelledby={`${name}-label`} aria-describedby={errorId}>
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => { refs.current[i] = el; }}
            className={['tf-pin__digit', error ? 'tf-pin__digit--error' : ''].filter(Boolean).join(' ')}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            pattern="[0-9]*"
            maxLength={1}
            value={digit}
            disabled={disabled}
            autoFocus={autoFocus && i === 0}
            aria-label={`Digito ${i + 1} de ${length}`}
            aria-invalid={error ? true : undefined}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={(e) => handlePaste(i, e)}
          />
        ))}
      </div>
      {error ? <p id={errorId} className="tf-field__error" role="alert">{error}</p> : null}
    </div>
  );
}
