"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/shared/supabase/browser";

export default function PainelPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [tz, setTz] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo");
  const [msg, setMsg] = useState<string | null>(null);
  const [familyMsg, setFamilyMsg] = useState<string | null>(null);
  const [childId, setChildId] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [guardianLink, setGuardianLink] = useState<string | null>(null);

  async function ensureSession() {
    const supabase = createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw new Error("NO_SESSION");
    return supabase;
  }

  async function createFamily(e: React.FormEvent) {
    e.preventDefault();
    setFamilyMsg(null);
    try {
      const supabase = await ensureSession();
      const { error } = await supabase.rpc("create_family", { p_name: name, p_time_zone: tz, p_display_name: displayName });
      if (error) { setFamilyMsg("Nao foi possivel criar a familia (ou ela ja existe)."); return; }
      setFamilyMsg("Familia criada.");
    } catch { setFamilyMsg("Sessao invalida. Entre de novo."); }
  }

  async function createChild() {
    setMsg(null); setInviteLink(null); setGuardianLink(null);
    try {
      const supabase = await ensureSession();
      const { data, error } = await supabase.rpc("create_child", { p_display_name: "Crian?a", p_avatar_key: undefined });
      if (error || !data) { setMsg("Nao foi possivel criar a crianca."); return; }
      setChildId(String(data));
      const inv = await supabase.rpc("create_child_invite", { p_child_id: data as string });
      if (inv.error || !inv.data) { setMsg("Crianca criada, mas o convite falhou."); return; }
      const token = (inv.data as { token?: string }).token;
      setInviteLink(`${window.location.origin}/crianca/${data}/convite#t=${token}`);
    } catch { setMsg("Sessao invalida. Entre de novo."); }
  }

  async function createGuardianInvite() {
    setMsg(null);
    try {
      const supabase = await ensureSession();
      const inv = await supabase.rpc("create_guardian_invite");
      if (inv.error || !inv.data) { setMsg("Nao foi possivel criar convite de responsavel."); return; }
      const token = (inv.data as { token?: string }).token;
      setGuardianLink(`${window.location.origin}/convite#t=${token}`);
    } catch { setMsg("Sessao invalida. Entre de novo."); }
  }

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/entrar");
    router.refresh();
  }

  return (
    <main style={{ padding: 24, fontFamily: "system-ui", maxWidth: 720 }}>
      <h1>Painel (m?nimo)</h1>
      <p>Fluxo m?nimo da Etapa 4. <button onClick={logout}>Sair</button></p>

      <section style={{ marginTop: 16 }}>
        <h2>1) Fam?lia</h2>
        <form onSubmit={createFamily}>
          <label>Nome da fam?lia <input value={name} onChange={e=>setName(e.target.value)} /></label>{" "}
          <label>Seu nome <input value={displayName} onChange={e=>setDisplayName(e.target.value)} /></label>{" "}
          <label>Fuso <input value={tz} onChange={e=>setTz(e.target.value)} /></label>{" "}
          <button type="submit">Criar fam?lia</button>
        </form>
        {familyMsg && <p role="status">{familyMsg}</p>}
      </section>

      <section style={{ marginTop: 16 }}>
        <h2>2) Crian?a + convite</h2>
        <button onClick={createChild}>Criar crian?a e gerar convite</button>
        {childId && <p>Crian?a criada: <code>{childId}</code></p>}
        {inviteLink && <p>Link do convite (mostrado uma vez): <a href={inviteLink}>{inviteLink}</a></p>}
      </section>

      <section style={{ marginTop: 16 }}>
        <h2>3) Convidar respons?vel</h2>
        <button onClick={createGuardianInvite}>Gerar convite de respons?vel</button>
        {guardianLink && <p>Link (mostrado uma vez): <a href={guardianLink}>{guardianLink}</a></p>}
      </section>

      {msg && <p role="alert">{msg}</p>}
      <p style={{ fontSize: 12, color: "#555" }}>Links de convite cont?m segredo no fragmento (#). N?o compartilhe em canal p?blico.</p>
    </main>
  );
}
