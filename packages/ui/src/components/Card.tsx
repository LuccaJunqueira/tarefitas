import type { HTMLAttributes, ReactNode } from 'react';

export type CardProps = HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section' | 'article';
  elevated?: boolean;
  children?: ReactNode;
};

export function Card({ as: Tag = 'section', elevated = false, className, children, ...props }: CardProps) {
  const classes = ['tf-card', elevated ? 'tf-card--elevated' : '', className].filter(Boolean).join(' ');
  return <Tag className={classes} {...(props as Record<string, unknown>)}>{children}</Tag>;
}
