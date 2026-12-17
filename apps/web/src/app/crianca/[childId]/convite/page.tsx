"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import { createClient } from "@/shared/supabase/browser";
import { CHILD_HOME_PATH } from "@/shared/routes";

const STORAGE_PREFIX = "tarefitas.child_invite.";

function readToken(childId: string): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
  const params = new URLSearchParams(hash);
  const fromHash = params.get("t");
  const key = STORAGE_PREFIX + childId;
  if (fromHash) {
    sessionStorage.setItem(key, fromHash);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    return fromHash;
  }
  return sessionStorage.getItem(key);
}

export default function ChildInvitePage() {
  const params = useParams<{ childId: string }>();
  const childId = typeof params.childId === "string" ? params.childId : "";
  const [token] = useState<string | null>(() => (typeof window === "undefined" ? null : readToken(childId)));
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const t = token ?? (typeof window === "undefined" ? null : readToken(childId));
    if (!t) { setMsg("Convite invalido. Pe?a um novo link."); return; }
    setLoading(true); setMsg(null);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) { setMsg("Configuracao ausente."); setLoading(false); return; }
    const res = await fetch(`${url}/functions/v1/accept-child-invite`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: key },
      body: JSON.stringify({ child_id: childId, token: t, pin }),
    });
    const body = await res.json().catch(() => ({} as { hashed_token?: string; error?: string }));
    if (!res.ok || typeof body.hashed_token !== "string") {
      setMsg("Nao foi possivel ativar o convite. Confira o PIN e o link.");
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: body.hashed_token, type: "magiclink" });
    if (error) { setMsg("Nao foi possivel entrar. Tente de novo."); setLoading(false); return; }
    sessionStorage.removeItem(STORAGE_PREFIX + childId);
    window.location.href = CHILD_HOME_PATH;
  }

  return (
    <main style={{ padding: 24, fontFamily: "system-ui", maxWidth: 420 }}>
      <h1>Ativar meu acesso</h1>
      <p>Crie um PIN de 4 n?meros. Guarde esse PIN.</p>
      <form onSubmit={onSubmit}>
        <label>PIN (4 n?meros)<br />
          <input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g, "").slice(0,4))} required />
        </label>
        <br />
        <button type="submit" disabled={loading || pin.length !== 4}>{loading?"Ativando...":"Ativar"}</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
    </main>
  );
}
