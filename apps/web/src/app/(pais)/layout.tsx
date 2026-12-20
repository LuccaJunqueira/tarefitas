import type { ReactNode } from 'react';
import { SkipLink } from '@tarefitas/ui';
import { GuardianAvatar } from '@/shared/navigation/guardian-avatar';
import { ParentNav } from '@/shared/navigation/parent-nav';
import { StoreProvider } from '@/shared/store/provider';

export default function PaisLayout({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <SkipLink href="#conteudo" />
      <header className="tf-parent-header">
        <strong>Tarefitas</strong>
        <GuardianAvatar />
      </header>
      <main id="conteudo" className="tf-parent-main" tabIndex={-1}>
        {children}
      </main>
      <ParentNav />
    </StoreProvider>
  );
}
