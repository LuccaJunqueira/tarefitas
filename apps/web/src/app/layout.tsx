import type { Metadata } from 'next';
import { Lexend } from 'next/font/google';
import type { ReactNode } from 'react';

import './globals.css';
import { InactivityGuard } from '@/shared/inactivity-guard';

const lexend = Lexend({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-lexend',
});

export const metadata: Metadata = {
  title: 'Tarefitas',
  description: 'Tarefas da familia, com gamificacao.',
  icons: {
    icon: '/brand/app-icon.svg',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={lexend.variable}
      data-theme="light"
      data-contrast="default"
      data-audience="parent"
      data-scale="100"
      data-font="default"
      data-motion="system"
      data-complexity="standard"
    >
      <body>
        <InactivityGuard />
        {children}
      </body>
    </html>
  );
}
