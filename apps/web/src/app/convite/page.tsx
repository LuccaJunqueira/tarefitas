"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/shared/supabase/browser";
import { LOGIN_PATH, PARENT_HOME_PATH, SIGNUP_PATH } from "@/shared/routes";

const STORAGE_KEY = "tarefitas.guardian_invite.token";

function readToken(): string | null {
  if (typeof window === "undefined") return null;
  const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : "";
  const params = new URLSearchParams(hash);
  const fromHash = params.get("t");
  if (fromHash) {
    sessionStorage.setItem(STORAGE_KEY, fromHash);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    return fromHash;
  }
  return sessionStorage.getItem(STORAGE_KEY);
}

export default function ConviteResponsavelPage() {
  const [token] = useState<string | null>(() => (typeof window === "undefined" ? null : readToken()));
  const [displayName, setDisplayName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setHasSession(!!data.user));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token) { setMsg("Convite invalido. Peça um novo link."); return; }
    setLoading(true); setMsg(null);
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) { setMsg("Entre para aceitar o convite."); setHasSession(false); setLoading(false); return; }
    const { error } = await supabase.rpc("accept_guardian_invite", {
      p_token: token,
      p_display_name: displayName,
    });
    setLoading(false);
    if (error) {
      // Mensagem generica por seguranca (nao revela motivo real).
      setMsg("Nao foi possivel aceitar o convite. Ele pode estar invalido ou expirado.");
      return;
    }
    sessionStorage.removeItem(STORAGE_KEY);
    window.location.href = PARENT_HOME_PATH;
  }

  return (
    <main style={{ padding: 24, fontFamily: "system-ui", maxWidth: 520 }}>
      <h1>Convite de responsável</h1>
      {!token && <p role="alert">Convite invalido. Peça um novo link.</p>}
      {token && hasSession === false && (
        <div>
          <p>Para aceitar o convite, entre na sua conta (ou crie uma).</p>
          <p><a href={`${LOGIN_PATH}?next=/convite`}>Entrar</a> | <a href={`${SIGNUP_PATH}?next=/convite`}>Criar conta</a></p>
        </div>
      )}
      {token && hasSession !== false && (
        <form onSubmit={onSubmit}>
          <label>Seu nome<br /><input value={displayName} onChange={e=>setDisplayName(e.target.value)} required /></label>
          <br />
          <button type="submit" disabled={loading || hasSession === null}>{loading?"Confirmando...":"Aceitar convite"}</button>
        </form>
      )}
      {msg && <p role="alert">{msg}</p>}
      <p style={{ fontSize: 12, color: "#555" }}>O link do convite não deve ser compartilhado.</p>
    </main>
  );
}
