"use client";
import { useState } from "react";
import { createClient } from "@/shared/supabase/browser";
import { PARENT_HOME_PATH } from "@/shared/routes";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setMsg(null);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) { setMsg("Nao foi possivel entrar. Confira os dados."); return; }
    const params = new URLSearchParams(window.location.search);
    window.location.href = params.get("next") || PARENT_HOME_PATH;
  }

  return (
    <main style={{ padding: 24, fontFamily: "system-ui", maxWidth: 420 }}>
      <h1>Entrar</h1>
      <form onSubmit={onSubmit}>
        <label>E-mail<br /><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label>
        <br />
        <label>Senha<br /><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} /></label>
        <br />
        <button type="submit" disabled={loading}>{loading?"Entrando...":"Entrar"}</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
      <p><a href="/criar-conta">Criar conta</a></p>
    </main>
  );
}
