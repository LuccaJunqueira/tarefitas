import type { ReactNode } from 'react';
import { StoreProvider } from '@/shared/store/provider';

export default function PaisLayout({ children }: { children: ReactNode }) {
  return <StoreProvider>{children}</StoreProvider>;
}
