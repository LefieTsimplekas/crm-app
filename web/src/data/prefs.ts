import { useCallback, useSyncExternalStore } from 'react';
import type { CompanyCardLayout } from '../domain/companyCardLayout';
import type { TableSort } from '../domain/columnFilters';
import type { MatrixColumns, ReportPreferences } from '../domain/reportMetrics';
import type { TrackingView } from '../domain/tracking';
import { supabase } from './supabase';

/**
 * Προσωπικές ρυθμίσεις: στον browser και στον πίνακα user_prefs (αν υπάρχει), κάτω από το κλειδί «v2»,
 * ώστε να μη συγκρούονται με τις ρυθμίσεις της παλιάς έκδοσης στην ίδια εγγραφή.
 */
export interface Prefs {
  cols?: string[];
  companyCardLayout?: CompanyCardLayout;
  sorts?: Record<string, TableSort>;
  widths?: Record<string, Record<string, number>>;
  year?: number;
  handler?: string;
  trackingViews?: TrackingView[];
  me?: string;
  orange?: number;
  red?: number;
  report?: ReportPreferences;
  matrixColumns?: MatrixColumns;
}
const demo = import.meta.env.MODE === 'demo';
const LS_KEY = demo ? 'leadscrm:demo:v2' : 'leadscrm:v2';
let prefs: Prefs = read();
let serverAll: Record<string, unknown> = {};
let uid = '';
let companyLayoutOwner = '';
let syncOn = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function read(): Prefs {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? '{}') as Prefs;
  } catch {
    return {};
  }
}
/** Από την παλιά έκδοση: στήλες και πλάτη της Παρακολούθησης, ώστε να μη χαθούν. */
function legacy(all: Record<string, unknown>): Prefs {
  const out: Prefs = {};
  const get = (k: string): unknown => {
    if (k in all) return all[k];
    try {
      const v = localStorage.getItem('leadscrm:' + k);
      return v ? JSON.parse(v) : undefined;
    } catch {
      return undefined;
    }
  };
  const cols = get('cols');
  if (Array.isArray(cols)) out.cols = cols.filter((c): c is string => typeof c === 'string');
  const w = get('widths') as Record<string, Record<string, number>> | undefined;
  if (w?.trk) out.widths = { trk: w.trk };
  for (const k of ['year', 'handler', 'me', 'orange', 'red'] as const) {
    const v = get(k);
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}
function emit() {
  listeners.forEach((l) => l());
}
function cachePrefs() {
  try {
    const localPrefs = { ...prefs };
    delete localPrefs.companyCardLayout;
    localStorage.setItem(LS_KEY, JSON.stringify(localPrefs));
  } catch {
    /* ιδιωτική περιήγηση: μόνο στη μνήμη */
  }
}
function persist() {
  cachePrefs();
  if (!syncOn) return;
  clearTimeout(timer);
  timer = setTimeout(() => void flushPrefs(), 1200);
}
export async function flushPrefs() {
  clearTimeout(timer);
  if (!syncOn || !uid) return;
  const userId = uid;
  const { data } = await supabase.from('user_prefs').select('prefs').eq('user_id', userId).maybeSingle();
  if (uid !== userId || !syncOn) return;
  serverAll = { ...((data?.prefs as Record<string, unknown> | undefined) ?? serverAll), v2: prefs };
  await supabase.from('user_prefs').upsert({ user_id: userId, prefs: serverAll, updated_at: new Date().toISOString() });
}
function companyLayoutKey(userId: string) {
  return `${LS_KEY}:company-card:${userId}`;
}

function cachedCompanyLayout(userId: string): CompanyCardLayout | undefined {
  try {
    return JSON.parse(localStorage.getItem(companyLayoutKey(userId)) ?? 'null') ?? undefined;
  } catch {
    return undefined;
  }
}

function cacheCompanyLayout(userId: string, value: CompanyCardLayout | undefined) {
  try {
    if (value) localStorage.setItem(companyLayoutKey(userId), JSON.stringify(value));
    else localStorage.removeItem(companyLayoutKey(userId));
  } catch {
    /* ιδιωτική περιήγηση: μόνο στη μνήμη */
  }
}

export async function loadPrefs(userId: string) {
  uid = userId;
  syncOn = false;
  clearTimeout(timer);
  const localLayout = cachedCompanyLayout(userId);
  companyLayoutOwner = userId;
  prefs = { ...prefs, companyCardLayout: localLayout };
  emit();
  if (demo) return;

  const { data, error } = await supabase.from('user_prefs').select('prefs').eq('user_id', userId).maybeSingle();
  if (uid !== userId) return;
  const layoutChanged = prefs.companyCardLayout !== localLayout;
  const pendingLayout = prefs.companyCardLayout;
  if (error) {
    if (!Object.keys(prefs).some((key) => key !== 'companyCardLayout'))
      prefs = { ...legacy({}), companyCardLayout: pendingLayout };
    emit();
    return;
  }
  serverAll = (data?.prefs as Record<string, unknown>) ?? {};
  const v2 = serverAll.v2 as Prefs | undefined;
  prefs = v2 && Object.keys(v2).length ? { ...v2 } : { ...legacy(serverAll), ...prefs };
  prefs.companyCardLayout = layoutChanged ? pendingLayout : (v2?.companyCardLayout ?? localLayout);
  syncOn = true;
  cacheCompanyLayout(userId, prefs.companyCardLayout);
  cachePrefs();
  emit();
  if (!v2 || layoutChanged || (!v2.companyCardLayout && localLayout)) await flushPrefs();
}
export function setPref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  prefs = { ...prefs, [k]: v };
  persist();
  emit();
}
export const prefsSynced = () => syncOn;
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const getPrefs = () => prefs;

export function usePref<K extends keyof Prefs>(
  k: K,
  fallback: NonNullable<Prefs[K]>,
): [NonNullable<Prefs[K]>, (v: NonNullable<Prefs[K]>) => void] {
  const all = useSyncExternalStore(subscribe, getPrefs);
  const set = useCallback((v: NonNullable<Prefs[K]>) => setPref(k, v), [k]);
  return [(all[k] ?? fallback) as NonNullable<Prefs[K]>, set];
}

export function useCompanyCardLayout(userId: string) {
  const all = useSyncExternalStore(subscribe, getPrefs);
  const value = companyLayoutOwner === userId ? all.companyCardLayout : cachedCompanyLayout(userId);

  function setLayout(layout: CompanyCardLayout) {
    if (companyLayoutOwner !== userId) return;
    cacheCompanyLayout(userId, layout);
    setPref('companyCardLayout', layout);
  }

  return [value, setLayout] as const;
}
