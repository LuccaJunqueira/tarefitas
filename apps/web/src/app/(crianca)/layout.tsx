import type { ReactNode } from 'react';
import { StoreProvider } from '@/shared/store/provider';
import { ChildShell } from './child-shell';
import { FocusProvider } from './focus-context';

export default function CriancaLayout({ children }: { children: ReactNode }) {
  return (
    <StoreProvider>
      <FocusProvider>
        <ChildShell>{children}</ChildShell>
      </FocusProvider>
    </StoreProvider>
  );
}
