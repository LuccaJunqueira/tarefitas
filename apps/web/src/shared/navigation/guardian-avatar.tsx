"use client";

import { Avatar } from '@tarefitas/ui';
import { useEffect, useState } from 'react';
import { createClient } from '@/shared/supabase/browser';

/** Nome neutro no servidor; o nome real entra depois da hidratação, sem divergir no primeiro paint. */
export function GuardianAvatar() {
  const [name, setName] = useState('Responsável');

  useEffect(() => {
    let active = true;
    try {
      const supabase = createClient();
      void supabase.auth.getUser().then(({ data }) => {
        if (!active) return;
        const meta = data.user?.user_metadata as { display_name?: unknown; full_name?: unknown } | undefined;
        const candidate = meta?.display_name ?? meta?.full_name ?? data.user?.email;
        if (typeof candidate === 'string' && candidate.trim()) setName(candidate.trim());
      });
    } catch {
      // Sem env configurada o avatar segue com o rótulo neutro.
    }
    return () => {
      active = false;
    };
  }, []);

  return <Avatar name={name} label={`Responsável: ${name}`} />;
}
