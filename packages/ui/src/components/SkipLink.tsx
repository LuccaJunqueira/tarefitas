import type { AnchorHTMLAttributes, ReactNode } from 'react';

export type SkipLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  children?: ReactNode;
};

export function SkipLink({ href, children = 'Pular para o conteudo', className, ...props }: SkipLinkProps) {
  return (
    <a href={href} className={['tf-skip-link', className].filter(Boolean).join(' ')} {...props}>
      {children}
    </a>
  );
}
