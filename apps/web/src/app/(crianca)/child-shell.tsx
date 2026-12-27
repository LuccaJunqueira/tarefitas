'use client';

import type { ReactNode } from 'react';
import { SkipLink } from '@tarefitas/ui';
import { ChildNav } from './crianca-nav';
import { useFocusMode } from './focus-context';

export function ChildShell({ children }: { children: ReactNode }) {
  const { focus } = useFocusMode();
  return (
    <div data-audience="child" data-focus={focus ? 'true' : 'false'} className="tf-child-shell">
      <SkipLink href="#conteudo" />
      {!focus ? (
        <header className="tf-child-header">
          <strong>Tarefitas</strong>
        </header>
      ) : null}
      <main id="conteudo" className="tf-child-main" tabIndex={-1}>
        {children}
      </main>
      <ChildNav />
    </div>
  );
}
