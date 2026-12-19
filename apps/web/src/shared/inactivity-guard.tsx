"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/shared/supabase/browser";
import { getSupabaseBrowserEnv } from "@/shared/supabase/env";
import { INACTIVITY_LIMIT_MS, shouldExpireByInactivity } from "@/shared/inactivity";
import { CHILD_LOGIN_PATH, LOGIN_PATH } from "@/shared/routes";

const KEY = "tarefitas.lastActiveAt";

export function InactivityGuard() {
  const pathname = usePathname();
  useEffect(() => {
    if (!getSupabaseBrowserEnv()) {
      // Sem env (dev/local): guard inativo para nao derrubar a pagina.
      console.warn("[tarefitas] InactivityGuard inativo: env do Supabase ausente.");
      return;
    }
    const supabase = createClient();

    const now = Date.now();
    const last = Number(sessionStorage.getItem(KEY) || "0");

    async function expireIfNeeded() {
      if (last && shouldExpireByInactivity(last, Date.now(), INACTIVITY_LIMIT_MS)) {
        sessionStorage.removeItem(KEY);
        await supabase.auth.signOut().catch(() => undefined);
        const isChild = pathname?.startsWith("/meu-dia") || pathname?.startsWith("/crianca/entrar");
        window.location.href = isChild ? CHILD_LOGIN_PATH : LOGIN_PATH;
        return true;
      }
      return false;
    }

    expireIfNeeded().then((expired) => {
      if (!expired) sessionStorage.setItem(KEY, String(now));
    });

    function touch() {
      // Nao conta atividade automatica durante execucao com timer? o timer fica na tela da etapa 7;
      // aqui registramos interacao real do usuario.
      sessionStorage.setItem(KEY, String(Date.now()));
    }
    const events = ["click", "keydown", "touchstart", "scroll"] as const;
    events.forEach((ev) => window.addEventListener(ev, touch, { passive: true }));
    const id = window.setInterval(() => { void expireIfNeeded(); }, 60_000);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, touch));
      window.clearInterval(id);
    };
  }, [pathname]);
  return null;
}
