import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  leadingIcon?: ReactNode;
  children?: ReactNode;
};

export function Button({
  variant = 'primary',
  fullWidth = false,
  leadingIcon,
  children,
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  const classes = [
    'tf-btn',
    `tf-btn--${variant}`,
    fullWidth ? 'tf-btn--full' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <button type={type} className={classes} {...props}>
      {leadingIcon ? <span aria-hidden="true" style={{ display: 'inline-flex' }}>{leadingIcon}</span> : null}
      {children}
    </button>
  );
}
