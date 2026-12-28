"use client";

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Card, EmptyState, Page, Stack, TextField } from '@tarefitas/ui';
import { createClient } from '@/shared/supabase/browser';
import { clearPreferenceCookie } from '@/shared/preferences/sync';
import {
  useArchiveChildMutation,
  useClearDemoSeedMutation,
  useHasActiveDemoSeedQuery,
  useListChildrenQuery,
  useLoadDemoSeedMutation,
  useRestoreChildMutation,
} from '@/features/children/api';
import { mondayOf, panelPath, todayIsoInTimeZone } from '@/features/children/panel-route';
import { friendlyMessage } from '@/shared/store/base-query';
import { SimpleStepper } from '@/shared/preferences/simple-stepper';

const PIN_FORMAT = /^[0-9]{4}$/;
const ACCESS_ERROR = 'Nao foi possivel concluir. Tente de novo.';

export function FamilyPanel({ familyTimeZone }: { familyTimeZone: string }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [tz, setTz] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Sao_Paulo');
  const [childName, setChildName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [familyMsg, setFamilyMsg] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [guardianLink, setGuardianLink] = useState<string | null>(null);
  const [copyMsg, setCopyMsg] = useState<string | null>(null);
  const [seedMsg, setSeedMsg] = useState<string | null>(null);
  const [pinTarget, setPinTarget] = useState<string | null>(null);
  const [pinValue, setPinValue] = useState('');
  const [accessMsg, setAccessMsg] = useState<string | null>(null);
  const [accessBusy, setAccessBusy] = useState(false);

  const children = useListChildrenQuery();
  const demoSeed = useHasActiveDemoSeedQuery();
  const [loadDemoSeed, loadSeedState] = useLoadDemoSeedMutation();
  const [clearDemoSeed, clearSeedState] = useClearDemoSeedMutation();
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
    setMsg(null); setInviteLink(null); setGuardianLink(null); setCopyMsg(null);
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
    setMsg(null); setGuardianLink(null); setCopyMsg(null);
    try {
      const supabase = await ensureSession();
      const inv = await supabase.rpc('create_guardian_invite');
      if (inv.error || !inv.data) { setMsg('Nao foi possivel criar convite de responsavel.'); return; }
      const token = (inv.data as { token?: string }).token;
      setGuardianLink(`${window.location.origin}/convite#t=${token}`);
    } catch { setMsg('Sessao invalida. Entre de novo.'); }
  }

  async function copyLink(link: string) {
    setCopyMsg(null);
    try {
      await navigator.clipboard.writeText(link);
      setCopyMsg('Link copiado. Guarde em lugar seguro: ele nao aparece de novo.');
    } catch {
      setCopyMsg('Nao foi possivel copiar. Selecione o link e copie manualmente.');
    }
  }

  async function onSeedExamples() {
    setSeedMsg(null);
    const result = await (demoSeed.data ? clearDemoSeed() : loadDemoSeed());
    if ('error' in result) {
      setSeedMsg(demoSeed.data ? 'Nao foi possivel remover os exemplos. Tente de novo.' : 'Nao foi possivel carregar os exemplos. Tente de novo.');
      return;
    }
    if (demoSeed.data) {
      setSeedMsg(result.data?.cleared ? 'Exemplos removidos. Seus dados reais continuam intactos.' : 'Nao havia exemplos ativos para remover.');
    } else {
      setSeedMsg(result.data?.seeded === false ? 'Os exemplos ja estavam carregados.' : 'Exemplos carregados. Veja criancas e tarefas ficticias na sua familia.');
    }
  }

  async function invokeChildAccess(body: { action: 'reset_pin' | 'revoke_invite'; child_id: string; pin?: string }) {
    setAccessMsg(null);
    try {
      const supabase = await ensureSession();
      const { data, error } = await supabase.functions.invoke('revoke-child-access', { body });
      if (error || !data || (data as { ok?: boolean }).ok !== true) {
        setAccessMsg(ACCESS_ERROR);
        return false;
      }
      return true;
    } catch {
      setAccessMsg('Sessao invalida. Entre de novo.');
      return false;
    }
  }

  async function onRevokeInvite(childId: string) {
    setAccessBusy(true);
    const ok = await invokeChildAccess({ action: 'revoke_invite', child_id: childId });
    setAccessBusy(false);
    if (ok) setAccessMsg('Convite revogado. O link antigo nao funciona mais.');
  }

  async function onResetPin(e: React.FormEvent, childId: string) {
    e.preventDefault();
    if (!PIN_FORMAT.test(pinValue)) {
      setAccessMsg('O PIN precisa ter 4 numeros.');
      return;
    }
    setAccessBusy(true);
    const ok = await invokeChildAccess({ action: 'reset_pin', child_id: childId, pin: pinValue });
    setAccessBusy(false);
    if (ok) {
      setPinTarget(null);
      setPinValue('');
      setAccessMsg('PIN redefinido. As sessoes dessa crianca foram encerradas.');
    }
  }

  async function logout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    await clearPreferenceCookie();
    router.push('/entrar');
    router.refresh();
  }

  async function onArchive(childId: string) {
    setMsg(null);
    const res = await archiveChild({ childId });
    if ('error' in res) setMsg(friendlyMessage(res.error));
  }

  async function onRestore(childId: string) {
    setMsg(null);
    const res = await restoreChild({ childId });
    if ('error' in res) setMsg(friendlyMessage(res.error));
  }

  const weekStart = mondayOf(todayIsoInTimeZone(familyTimeZone));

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
            {children.isError ? <p role="alert">Nao foi possivel carregar as criancas. {friendlyMessage(children.error)}</p> : null}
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
                                <>
                                  <Button variant="ghost" onClick={() => onRevokeInvite(child.id)} disabled={accessBusy}>Revogar convite</Button>
                                  <Button variant="ghost" onClick={() => { setPinTarget(pinTarget === child.id ? null : child.id); setPinValue(''); setAccessMsg(null); }} disabled={accessBusy}>Redefinir PIN</Button>
                                  <Button variant="ghost" onClick={() => onArchive(child.id)} disabled={archiveState.isLoading}>Arquivar</Button>
                                </>
                              )}
                            </Stack>
                          </Stack>
                          {pinTarget === child.id && !child.archivedAt ? (
                            <form noValidate onSubmit={(e) => onResetPin(e, child.id)}>
                              <Stack gap={2}>
                                <TextField
                                  label={`Novo PIN de ${child.displayName}`}
                                  hint="4 numeros. Encerra as sessoes abertas dessa crianca."
                                  type="password"
                                  inputMode="numeric"
                                  pattern="[0-9]{4}"
                                  maxLength={4}
                                  autoComplete="off"
                                  value={pinValue}
                                  onChange={(e) => setPinValue(e.target.value)}
                                />
                                <div><Button type="submit" disabled={accessBusy}>Salvar novo PIN</Button></div>
                              </Stack>
                            </form>
                          ) : null}
                        </Stack>
                      </Card>
                    </li>
                  ))}
                </Stack>
              </ul>
            ) : null}
            <p role="status" aria-live="polite" style={{ margin: 0 }}>{accessMsg}</p>
          </Stack>
        </Card>

        <SimpleStepper
          labels={['Familia', 'Crianca e convite', 'Convidar responsavel', 'Dados de exemplo']}
          steps={[
            <Card key="familia">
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
                {familyMsg && <p role="status" aria-live="polite">{familyMsg}</p>}
              </Stack>
            </Card>,
            <Card key="crianca">
              <Stack gap={3}>
                <h2 style={{ margin: 0 }}>2) Crianca e convite</h2>
                <TextField label="Nome da crianca" value={childName} onChange={(e) => setChildName(e.target.value)} placeholder="Ex.: Ana" />
                <div><Button onClick={createChild}>Criar crianca e gerar convite</Button></div>
                {inviteLink && (
                  <Stack gap={2}>
                    <p role="status" aria-live="polite">Link do convite (mostrado uma vez): <a href={inviteLink}>{inviteLink}</a></p>
                    <div><Button variant="secondary" onClick={() => copyLink(inviteLink)}>Copiar link</Button></div>
                  </Stack>
                )}
              </Stack>
            </Card>,
            <Card key="responsavel">
              <Stack gap={3}>
                <h2 style={{ margin: 0 }}>3) Convidar responsavel</h2>
                <div><Button variant="secondary" onClick={createGuardianInvite}>Gerar convite de responsavel</Button></div>
                {guardianLink && (
                  <Stack gap={2}>
                    <p role="status" aria-live="polite">Link (mostrado uma vez): <a href={guardianLink}>{guardianLink}</a></p>
                    <div><Button variant="secondary" onClick={() => copyLink(guardianLink)}>Copiar link</Button></div>
                  </Stack>
                )}
                {copyMsg && <p role="status" aria-live="polite">{copyMsg}</p>}
              </Stack>
            </Card>,
            <Card key="exemplos">
              <Stack gap={3}>
                <h2 style={{ margin: 0 }}>4) Dados de exemplo</h2>
                <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>
                  Carregue criancas e tarefas ficticias so na sua familia para explorar as telas. Seus dados reais nao mudam.
                </p>
                <div>
                  <Button
                    variant="secondary"
                    onClick={onSeedExamples}
                    disabled={loadSeedState.isLoading || clearSeedState.isLoading}
                  >
                    {demoSeed.data ? 'Remover exemplos' : 'Carregar exemplos'}
                  </Button>
                </div>
                {seedMsg && <p role="status" aria-live="polite">{seedMsg}</p>}
              </Stack>
            </Card>,
          ]}
          nextLabel="Proximo passo"
          backLabel="Passo anterior"
        />

        {msg && <p role="alert">{msg}</p>}
        <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', margin: 0 }}>
          Links de convite contem segredo no fragmento (#). Nao compartilhe em canal publico.
        </p>
      </Stack>
    </Page>
  );
}

