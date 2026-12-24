import Link from 'next/link';
import { Stack } from '@tarefitas/ui';
import { createClient } from '@/shared/supabase/server';
import { QueueScreen } from '@/features/tasks/queue-screen';
import { CompletedScreen } from '@/features/tasks/editor/completed-screen';
import { ManageScreen } from '@/features/tasks/editor/manage-screen';
import { TAB_ANNOUNCEMENTS, TASK_TAB_LABELS, TASK_TABS, type TaskTab } from '@/features/tasks/editor/messages';

function tabFrom(value: string | string[] | undefined): TaskTab {
  const raw = Array.isArray(value) ? value[0] : value;
  return TASK_TABS.includes(raw as TaskTab) ? (raw as TaskTab) : 'aguardando';
}

async function familyTimeZone(): Promise<string> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from('families').select('time_zone').single();
    return typeof data?.time_zone === 'string' && data.time_zone ? data.time_zone : 'UTC';
  } catch {
    return 'UTC';
  }
}

export default async function TarefasPage({
  searchParams,
}: {
  searchParams: Promise<{ aba?: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const tab = tabFrom(params.aba);

  return (
    <Stack gap={4}>
      <header>
        <h1 style={{ margin: 0, fontSize: '1.8rem' }}>Tarefas</h1>
        <nav aria-label="Abas de tarefas" style={{ marginTop: 12 }}>
          <ul style={{ display: 'flex', flexWrap: 'wrap', gap: 12, listStyle: 'none', padding: 0, margin: 0 }}>
            {TASK_TABS.map((key) => (
              <li key={key}>
                <Link
                  href={`/tarefas?aba=${key}`}
                  aria-current={key === tab ? 'page' : undefined}
                  style={{
                    fontWeight: key === tab ? 700 : 400,
                    textDecoration: key === tab ? 'underline' : 'none',
                  }}
                >
                  {TASK_TAB_LABELS[key]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div aria-live="polite" style={{ marginTop: 8 }}>
          {TAB_ANNOUNCEMENTS[tab]}
        </div>
      </header>

      {tab === 'aguardando' ? <QueueScreen /> : null}
      {tab === 'concluidas' ? <CompletedScreen /> : null}
      {tab === 'gerenciar' ? <ManageScreen timeZone={await familyTimeZone()} /> : null}
    </Stack>
  );
}
