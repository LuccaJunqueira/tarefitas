import type { HTMLAttributes, ReactNode } from 'react';

export type StackProps = HTMLAttributes<HTMLDivElement> & {
  children?: ReactNode;
  direction?: 'column' | 'row';
  gap?: 2 | 3 | 4 | 6;
  as?: 'div' | 'section' | 'nav' | 'main' | 'ul';
};

export function Stack({ children, direction = 'column', gap = 4, as: Tag = 'div', className, ...props }: StackProps) {
  const classes = [
    'tf-stack',
    direction === 'row' ? 'tf-stack--row' : '',
    `tf-stack--gap-${gap}`,
    className,
  ].filter(Boolean).join(' ');
  return <Tag className={classes} {...(props as Record<string, unknown>)}>{children}</Tag>;
}

export type PageProps = HTMLAttributes<HTMLDivElement> & {
  children?: ReactNode;
};

export function Page({ children, className, ...props }: PageProps) {
  return (
    <div className={['tf-page', className].filter(Boolean).join(' ')} {...props}>
      <div className="tf-page__inner">{children}</div>
    </div>
  );
}
