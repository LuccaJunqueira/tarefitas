'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createClient } from '@/shared/supabase/browser';
import { clearPreferenceCookie } from '@/shared/preferences/sync';
import { CHILD_SETTINGS_PATH, LOGIN_PATH } from '@/shared/routes';
import { useFocusMode } from './focus-context';

const LINKS = [
  { href: '/meu-dia', label: 'Meu dia' },
  { href: '/meu-dia/progresso', label: 'Meu progresso' },
  { href: CHILD_SETTINGS_PATH, label: 'Meus ajustes' },
] as const;

export function ChildNav() {
  const pathname = usePathname();
  const { focus } = useFocusMode();
  if (focus) return null;

  async function signOut() {
    await createClient().auth.signOut();
    await clearPreferenceCookie();
    window.location.href = LOGIN_PATH;
  }

  return (
    <nav aria-label="Navegacao da crianca" className="tf-child-nav">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={pathname === link.href ? 'page' : undefined}
        >
          {link.label}
        </Link>
      ))}
      <button type="button" onClick={signOut}>
        Sair
      </button>
    </nav>
  );
}
