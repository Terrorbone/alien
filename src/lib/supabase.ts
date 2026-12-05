import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey) : null;

export interface MetaProgress {
  maps_completed: number;
  permanent_powers: string[];
  total_kills: number;
  best_survival_seconds: number;
}

const LS_KEY = 'alien-survival-meta';

function fallbackRead(): MetaProgress {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw) as MetaProgress;
  } catch {
    // ignore
  }
  return {
    maps_completed: 0,
    permanent_powers: [],
    total_kills: 0,
    best_survival_seconds: 0,
  };
}

function fallbackWrite(meta: MetaProgress) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

export async function loadMeta(): Promise<MetaProgress> {
  if (!supabase) return fallbackRead();
  const { data, error } = await supabase
    .from('meta_progress')
    .select('maps_completed, permanent_powers, total_kills, best_survival_seconds')
    .eq('id', 1)
    .maybeSingle();
  if (error || !data) return fallbackRead();
  return data as MetaProgress;
}

export async function saveMeta(meta: MetaProgress): Promise<void> {
  fallbackWrite(meta);
  if (!supabase) return;
  const { error } = await supabase
    .from('meta_progress')
    .upsert(
      {
        id: 1,
        maps_completed: meta.maps_completed,
        permanent_powers: meta.permanent_powers,
        total_kills: meta.total_kills,
        best_survival_seconds: meta.best_survival_seconds,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  if (error) console.error('Failed to save progress:', error.message);
}
