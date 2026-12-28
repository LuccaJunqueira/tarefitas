'use client';

import { createContext, useContext, type ReactNode } from 'react';

const ComplexityContext = createContext(false);

/** Valor vem do servidor junto com data-complexity no <html>; sem flash. */
export function ComplexityProvider({
  simple,
  children,
}: {
  readonly simple: boolean;
  readonly children: ReactNode;
}) {
  return <ComplexityContext.Provider value={simple}>{children}</ComplexityContext.Provider>;
}

export function useSimpleMode(): boolean {
  return useContext(ComplexityContext);
}
