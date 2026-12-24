import { createClient } from '@/shared/supabase/server';

/** Fuso IANA da familia, lido no servidor para datas locais (fallback UTC). */
export async function familyTimeZone(): Promise<string> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from('families').select('time_zone').single();
    return typeof data?.time_zone === 'string' && data.time_zone ? data.time_zone : 'UTC';
  } catch {
    return 'UTC';
  }
}
