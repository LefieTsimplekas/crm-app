import { useEffect, useState } from 'react';
import { supabase } from '../data/supabase';

type Access = { state: 'ready'; tabs: string[] | null } | { state: 'loading' | 'error' };

const demo = import.meta.env.MODE === 'demo';

export function useCrmAccess(uid: string | undefined, revision: number): Access {
  const [result, setResult] = useState<{ uid: string; revision: number; access: Access }>();

  useEffect(() => {
    if (!uid || demo) return;
    let active = true;
    async function load(userId: string) {
      let access: Access;
      try {
        const { data, error } = await supabase.from('crm_readers').select('tabs').eq('user_id', userId).maybeSingle();
        access = error ? { state: 'error' } : { state: 'ready', tabs: data?.tabs ?? null };
      } catch {
        access = { state: 'error' };
      }
      if (active) setResult({ uid: userId, revision, access });
    }
    void load(uid);
    return () => {
      active = false;
    };
  }, [uid, revision]);

  if (demo) return { state: 'ready', tabs: null };
  return result && result.uid === uid && result.revision === revision ? result.access : { state: 'loading' };
}
