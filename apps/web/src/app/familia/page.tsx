"use client";
import { useState } from "react";
import { createClient } from "@/shared/supabase/browser";
import { PARENT_HOME_PATH } from "@/shared/routes";

export default function FamiliaPage() {
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [tz, setTz] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setMsg(null);
    const supabase = createClient();
    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) { setMsg("Sessao invalida. Entre de novo."); setLoading(false); return; }
    const { error } = await supabase.rpc("create_family", {
      p_name: name,
      p_time_zone: tz,
      p_display_name: displayName,
    });
    setLoading(false);
    if (error) { setMsg("Nao foi possivel criar a familia. Confira os dados."); return; }
    window.location.href = PARENT_HOME_PATH;
  }

  return (
    <main style={{ padding: 24, fontFamily: "system-ui", maxWidth: 520 }}>
      <h1>Criar familia</h1>
      <p>Primeiro acesso do responsavel.</p>
      <form onSubmit={onSubmit}>
        <label>Nome da familia<br /><input value={name} onChange={e=>setName(e.target.value)} required /></label>
        <br />
        <label>Seu nome<br /><input value={displayName} onChange={e=>setDisplayName(e.target.value)} required /></label>
        <br />
        <label>Fuso horario (IANA)<br /><input value={tz} onChange={e=>setTz(e.target.value)} required /></label>
        <br />
        <button type="submit" disabled={loading}>{loading?"Criando...":"Criar familia"}</button>
      </form>
      {msg && <p role="alert">{msg}</p>}
    </main>
  );
}
