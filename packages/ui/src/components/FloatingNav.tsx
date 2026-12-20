import type { ReactNode } from 'react';

export type FloatingNavItem = {
  href: string;
  label: string;
  icon?: ReactNode;
};

export type FloatingNavProps = {
  items: FloatingNavItem[];
  currentPath?: string;
  label?: string;
};

function isCurrent(path: string | undefined, href: string): boolean {
  if (!path) return false;
  if (path === href) return true;
  if (href === '/') return false;
  return path.startsWith(`${href}/`) || path.startsWith(`${href}?`);
}

/** Navegação fixa no rodapé. Usa <a> de propósito: o pacote de UI não depende do Next. */
export function FloatingNav({ items, currentPath, label = 'Navegação principal' }: FloatingNavProps) {
  return (
    <nav className="tf-floating-nav" aria-label={label}>
      <ul className="tf-floating-nav__list">
        {items.map((item) => {
          const active = isCurrent(currentPath, item.href);
          return (
            <li key={item.href} className="tf-floating-nav__item">
              <a
                href={item.href}
                className={['tf-floating-nav__link', active ? 'tf-floating-nav__link--active' : ''].filter(Boolean).join(' ')}
                aria-current={active ? 'page' : undefined}
              >
                {item.icon ? <span className="tf-floating-nav__icon" aria-hidden="true">{item.icon}</span> : null}
                <span>{item.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
