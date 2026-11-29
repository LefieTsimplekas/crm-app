import { supabase } from './supabase';

export type Hall13State = 'visible' | 'hidden' | 'archived';

export type FloorPlanEntry = {
  id: string;
  title: string;
  file_name: string;
  published: boolean;
  synced_at: string | null;
  archived_at: string | null;
};

export async function loadFloorPlanAccess() {
  const [catalog, manager, legacy] = await Promise.all([
    supabase.from('floor_plan_files').select('id, title, file_name, published, synced_at, archived_at').order('title'),
    supabase.from('floor_plan_managers').select('user_id').limit(1).maybeSingle(),
    supabase.from('floor_plan_hall13').select('state').eq('id', 1).maybeSingle(),
  ]);

  if (manager.error) throw manager.error;
  const needsSetup = legacy.error?.code === 'PGRST205' || legacy.error?.code === '42P01';
  if (needsSetup) {
    const existing = await supabase
      .from('floor_plan_files')
      .select('id, title, file_name, published, synced_at')
      .order('title');
    if (existing.error) throw existing.error;
    return {
      entries: (existing.data ?? []).map((entry) => ({ ...entry, archived_at: null })) as FloorPlanEntry[],
      canManage: Boolean(manager.data),
      legacy: 'visible' as Hall13State,
      needsSetup,
    };
  }

  if (catalog.error || legacy.error) throw catalog.error ?? legacy.error;
  return {
    entries: (catalog.data ?? []) as FloorPlanEntry[],
    canManage: Boolean(manager.data),
    legacy: (legacy.data?.state ?? null) as Hall13State | null,
    needsSetup,
  };
}
