"use client";
import { useState } from "react";
import { createClient } from "@/shared/supabase/browser";
import { FAMILY_SETUP_PATH } from "@/shared/routes";

export default function SignupPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setMsg(null);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({ email, password });
    setLoading(false);
    if (error) { setMsg("Nao foi possivel criar a conta. Confira os dados."); return; }
    const params = new URLSearchParams(window.location.search);
    if (data.session) { window.location.href = params.get("next") || FAMILY_SETUP_PATH; return; }
    setMsg("Conta criada. Agora entre.");
  }

  return (
    <main style={{ padding: 24, fontFamily: "system-ui", maxWidth: 420 }}>
      <h1>Criar conta</h1>
      <form onSubmit={onSubmit}>
        <label>E-mail<br /><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required /></label>
        <br />
        <label>Senha (minimo 8)<br /><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} /></label>
        <br />
        <button type="submit" disabled={loading}>{loading?"Criando...":"Criar conta"}</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
      <p><a href="/entrar">Ja tenho conta</a></p>
    </main>
  );
}
