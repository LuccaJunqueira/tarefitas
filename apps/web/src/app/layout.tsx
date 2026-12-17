import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import './globals.css';
import { InactivityGuard } from '@/shared/inactivity-guard';

export const metadata: Metadata = {
  title: 'Tarefitas',
  description: 'Tarefas da familia, com gamificacao.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body><InactivityGuard />{children}</body>
    </html>
  );
}
