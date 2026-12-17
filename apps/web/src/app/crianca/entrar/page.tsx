"use client";
import { useState } from "react";
import { createClient } from "@/shared/supabase/browser";
import { CHILD_HOME_PATH } from "@/shared/routes";

export default function ChildLoginPage() {
  const [childId, setChildId] = useState("");
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setMsg(null);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) { setMsg("Configuracao ausente."); setLoading(false); return; }
    const res = await fetch(`${url}/functions/v1/child-login`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: key },
      body: JSON.stringify({ child_id: childId.trim(), pin }),
    });
    const body = await res.json().catch(() => ({} as { hashed_token?: string; error?: string }));
    if (!res.ok || typeof body.hashed_token !== "string") {
      setMsg("Nao foi possivel entrar. Confira os dados.");
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: body.hashed_token, type: "magiclink" });
    if (error) { setMsg("Nao foi possivel entrar. Tente de novo."); setLoading(false); return; }
    window.location.href = CHILD_HOME_PATH;
  }

  return (
    <main style={{ padding: 24, fontFamily: "system-ui", maxWidth: 420 }}>
      <h1>Entrar (criança)</h1>
      <form onSubmit={onSubmit}>
        <label>Seu código<br /><input value={childId} onChange={e=>setChildId(e.target.value)} required /></label>
        <br />
        <label>PIN (4 números)<br />
          <input inputMode="numeric" pattern="[0-9]{4}" maxLength={4} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g, "").slice(0,4))} required />
        </label>
        <br />
        <button type="submit" disabled={loading || pin.length !== 4 || !childId.trim()}>{loading?"Entrando...":"Entrar"}</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
      <p style={{ fontSize: 12, color: "#555" }}>Se você não consegue entrar, peça ajuda ao responsável.</p>
    </main>
  );
}
