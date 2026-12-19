import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> & {
  label: string;
  hint?: ReactNode;
  error?: ReactNode;
};

export function TextField({ label, hint, error, id, className, required, ...props }: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={['tf-field', className].filter(Boolean).join(' ')}>
      <label className="tf-field__label" htmlFor={inputId}>
        {label}{required ? <span aria-hidden="true"> *</span> : null}
      </label>
      {hint ? <p id={hintId} className="tf-field__hint">{hint}</p> : null}
      <input
        id={inputId}
        className={['tf-input', error ? 'tf-input--error' : ''].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        required={required}
        {...props}
      />
      {error ? <p id={errorId} className="tf-field__error" role="alert">{error}</p> : null}
    </div>
  );
}
