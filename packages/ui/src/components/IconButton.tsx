import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type IconButtonVariant = 'secondary' | 'ghost' | 'primary';

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  label: string;
  icon: ReactNode;
  variant?: IconButtonVariant;
};

export function IconButton({ label, icon, variant = 'secondary', className, type = 'button', ...props }: IconButtonProps) {
  const classes = [
    'tf-icon-btn',
    variant === 'ghost' ? 'tf-icon-btn--ghost' : '',
    variant === 'primary' ? 'tf-icon-btn--primary' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <button type={type} className={classes} aria-label={label} title={label} {...props}>
      <span aria-hidden="true" style={{ display: 'inline-flex' }}>{icon}</span>
    </button>
  );
}
