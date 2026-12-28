import type { Metadata } from 'next';
import { htmlAttributesOf } from '@tarefitas/core';
import { Bricolage_Grotesque, Lexend } from 'next/font/google';
import type { ReactNode } from 'react';

import './globals.css';
import { ComplexityProvider } from '@/shared/preferences/complexity';
import { readServerPreferences } from '@/shared/preferences/server';
import { InactivityGuard } from '@/shared/inactivity-guard';

const lexend = Lexend({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-lexend',
});

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-bricolage',
});

export const metadata: Metadata = {
  title: 'Tarefitas',
  description: 'Tarefas da familia, com gamificacao.',
  icons: {
    icon: '/brand/favicon.svg',
  },
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { preferences } = await readServerPreferences();
  const attrs = htmlAttributesOf(preferences);

  return (
    <html
      lang="pt-BR"
      className={`${lexend.variable} ${bricolage.variable}`}
      data-audience="parent"
      {...attrs}
    >
      <body>
        <ComplexityProvider simple={attrs['data-complexity'] === 'simple'}>
          <InactivityGuard />
          {children}
        </ComplexityProvider>
      </body>
    </html>
  );
}
