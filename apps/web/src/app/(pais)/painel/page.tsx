"use client";

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState, Page, Stack, TextField } from '@tarefitas/ui';
import { createClient } from '@/shared/supabase/browser';
import { useArchiveChildMutation, useListChildrenQuery, useRestoreChildMutation } from '@/features/children/api';
import { panelPath } from '@/features/children/panel-route';
import { messageFromError } from '@/shared/store/base-query';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function PainelPage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [tz, setTz] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo');
  const [childName, setChildName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [familyMsg, setFamilyMsg] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [guardianLink, setGuardianLink] = useState<string | null>(null);

  const children = useListChildrenQuery();
  const [archiveChild, archiveState] = useArchiveChildMutation();
  const [restoreChild, restoreState] = useRestoreChildMutation();

  async function ensureSession() {
    const supabase = createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw new Error('NO_SESSION');
    return supabase;
  }

  async function createFamily(e: React.FormEvent) {
    e.preventDefault();
    setFamilyMsg(null);
    try {
      const supabase = await ensureSession();
      const { error } = await supabase.rpc('create_family', { p_name: name, p_time_zone: tz, p_display_name: displayName });
      if (error) { setFamilyMsg('Nao foi possivel criar a familia (ou ela ja existe).'); return; }
      setFamilyMsg('Familia criada.');
    } catch { setFamilyMsg('Sessao invalida. Entre de novo.'); }
  }

  async function createChild() {
    setMsg(null); setInviteLink(null); setGuardianLink(null);
    const safeName = childName.trim() || 'Crianca';
    try {
      const supabase = await ensureSession();
      const { data, error } = await supabase.rpc('create_child', { p_display_name: safeName, p_avatar_key: undefined });
      if (error || !data) { setMsg('Nao foi possivel criar a crianca.'); return; }
      const inv = await supabase.rpc('create_child_invite', { p_child_id: data as string });
      if (inv.error || !inv.data) { setMsg('Crianca criada, mas o convite falhou.'); return; }
      const token = (inv.data as { token?: string }).token;
      setInviteLink(`${window.location.origin}/crianca/${data}/convite#t=${token}`);
      setChildName('');
      void children.refetch();
    } catch { setMsg('Sessao invalida. Entre de novo.'); }
  }

  async function createGuardianInvite() {
    setMsg(null);
    try {
      const supabase = await ensureSession();
      const inv = await supabase.rpc('create_guardian_invite');
      if (inv.error || !inv.data) { setMsg('Nao foi possivel criar convite de responsavel.'); return; }
      const token = (inv.data as { token?: string }).token;
      setGuardianLink(`${window.location.origin}/convite#t=${token}`);
    } catch { setMsg('Sessao invalida. Entre de novo.'); }
  }

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push('/entrar');
    router.refresh();
  }

  async function onArchive(childId: string) {
    setMsg(null);
    const res = await archiveChild({ childId });
    if ('error' in res) setMsg(messageFromError(res.error));
  }

  async function onRestore(childId: string) {
    setMsg(null);
    const res = await restoreChild({ childId });
    if ('error' in res) setMsg(messageFromError(res.error));
  }

  const weekStart = todayIso();

  return (
    <Page>
      <Stack gap={6}>
        <header>
          <Stack gap={2}>
            <h1 style={{ margin: 0, fontSize: '1.8rem' }}>Painel da familia</h1>
            <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
              Acompanhe a semana de cada crianca e cuide dos acessos da familia.
            </p>
            <div><Button variant="ghost" onClick={logout}>Sair</Button></div>
          </Stack>
        </header>

        <Card>
          <Stack gap={4}>
            <h2 style={{ margin: 0 }}>Criancas</h2>
            {children.isLoading ? <p role="status">Carregando criancas...</p> : null}
            {children.isError ? <p role="alert">Nao foi possivel carregar as criancas. {messageFromError(children.error)}</p> : null}
            {!children.isLoading && !children.isError && (children.data?.length ?? 0) === 0 ? (
              <EmptyState
                  imageSrc="/brand/hero-family.webp"
                  imageAlt=""
                  title="Nenhuma crianca por aqui ainda"
                  description="Cadastre uma crianca para acompanhar a semana dela."
                />
            ) : null}
            {children.data && children.data.length > 0 ? (
              <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                <Stack gap={3}>
                  {children.data.map((child) => (
                    <li key={child.id}>
                      <Card style={{ padding: 14 }}>
                        <Stack gap={2}>
                          <Stack direction="row" gap={2} style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                            <div>
                              <strong>{child.displayName}</strong>
                              {child.archivedAt ? <span style={{ marginLeft: 8, color: 'var(--color-text-muted)' }}>(arquivada)</span> : null}
                            </div>
                            <Stack direction="row" gap={2} style={{ flexWrap: 'wrap' }}>
                              <Link href={panelPath(child.id, weekStart)} style={{ alignSelf: 'center' }}>Ver semana</Link>
                              {child.archivedAt ? (
                                <Button variant="secondary" onClick={() => onRestore(child.id)} disabled={restoreState.isLoading}>Restaurar</Button>
                              ) : (
                                <Button variant="ghost" onClick={() => onArchive(child.id)} disabled={archiveState.isLoading}>Arquivar</Button>
                              )}
                            </Stack>
                          </Stack>
                        </Stack>
                      </Card>
                    </li>
                  ))}
                </Stack>
              </ul>
            ) : null}
          </Stack>
        </Card>

        <Card>
          <Stack gap={3}>
            <h2 style={{ margin: 0 }}>1) Familia</h2>
            <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>Crie a familia se este for o primeiro acesso.</p>
            <form onSubmit={createFamily}>
              <Stack gap={3}>
                <TextField label="Nome da familia" value={name} onChange={(e) => setName(e.target.value)} />
                <TextField label="Seu nome" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
                <TextField label="Fuso" value={tz} onChange={(e) => setTz(e.target.value)} hint="Ex.: America/Sao_Paulo" />
                <div><Button type="submit">Criar familia</Button></div>
              </Stack>
            </form>
            {familyMsg && <p role="status">{familyMsg}</p>}
          </Stack>
        </Card>

        <Card>
          <Stack gap={3}>
            <h2 style={{ margin: 0 }}>2) Crianca e convite</h2>
            <TextField label="Nome da crianca" value={childName} onChange={(e) => setChildName(e.target.value)} placeholder="Ex.: Ana" />
            <div><Button onClick={createChild}>Criar crianca e gerar convite</Button></div>
            {inviteLink && (
              <p role="status">Link do convite (mostrado uma vez): <a href={inviteLink}>{inviteLink}</a></p>
            )}
          </Stack>
        </Card>

        <Card>
          <Stack gap={3}>
            <h2 style={{ margin: 0 }}>3) Convidar responsavel</h2>
            <div><Button variant="secondary" onClick={createGuardianInvite}>Gerar convite de responsavel</Button></div>
            {guardianLink && <p role="status">Link (mostrado uma vez): <a href={guardianLink}>{guardianLink}</a></p>}
          </Stack>
        </Card>

        {msg && <p role="alert">{msg}</p>}
        <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', margin: 0 }}>
          Links de convite contem segredo no fragmento (#). Nao compartilhe em canal publico.
        </p>
      </Stack>
    </Page>
  );
}
