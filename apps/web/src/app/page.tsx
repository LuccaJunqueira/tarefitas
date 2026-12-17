import { redirect } from 'next/navigation';
import { createClient } from '@/shared/supabase/server';
import { CHILD_HOME_PATH, CHILD_LOGIN_PATH, LOGIN_PATH, PARENT_HOME_PATH } from '@/shared/routes';

export default async function HomePage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const role = (data?.claims?.app_metadata as { role?: string } | undefined)?.role;
  if (role === 'child') redirect(CHILD_HOME_PATH);
  if (role === 'parent') redirect(PARENT_HOME_PATH);
  // sem sessao: mostra escolha simples
  return (
    <main style={{ padding: 24, fontFamily: 'system-ui', maxWidth: 520 }}>
      <h1>Tarefitas</h1>
      <p>Entre para continuar.</p>
      <ul>
        <li><a href={LOGIN_PATH}>Sou responsável (entrar)</a></li>
        <li><a href="/criar-conta">Criar conta de responsável</a></li>
        <li><a href={CHILD_LOGIN_PATH}>Sou criança (entrar com PIN)</a></li>
      </ul>
    </main>
  );
}
