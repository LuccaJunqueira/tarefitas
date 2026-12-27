'use client';

import { createContext, useContext, useState, type ReactNode } from 'react';

type FocusValue = {
  readonly focus: boolean;
  readonly setFocus: (value: boolean) => void;
};

const FocusContext = createContext<FocusValue>({ focus: false, setFocus: () => {} });

export function FocusProvider({ children }: { children: ReactNode }) {
  const [focus, setFocus] = useState(false);
  return <FocusContext.Provider value={{ focus, setFocus }}>{children}</FocusContext.Provider>;
}

export function useFocusMode() {
  return useContext(FocusContext);
}
