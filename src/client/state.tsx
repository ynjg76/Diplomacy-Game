import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Api } from './api.ts';
import { rasterFor } from './api.ts';
import type { GameMap } from '../shared/mapgen.ts';
import type { Game } from '../shared/game.ts';

export type WorldView = ReturnType<Game['world']>;
/** The signed-in player. needsName: signed in with Supabase but has not picked a ruler's name yet. */
export type Me = (NonNullable<ReturnType<Game['me']>> & { needsName?: boolean; suggested?: string }) | null;
export type MyState = NonNullable<ReturnType<Game['myState']>>;
export type PublicNation = WorldView['nations'][number];

interface Ctx {
  api: Api; map: GameMap; raster: Uint16Array;
  /** undefined until the first check finishes; null when signed out. */
  me: Me | undefined; world: WorldView | null;
  refreshMe: () => Promise<void>; refreshWorld: () => Promise<void>;
  toast: (m: string) => void;
}
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export function AppProvider({ api, map, children }: { api: Api; map: GameMap; children: ReactNode }) {
  const [me, setMe] = useState<Me | undefined>(undefined);
  const [world, setWorld] = useState<WorldView | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const raster = rasterFor(map);
  const refreshMe = useCallback(async () => setMe(await api.call('me')), [api]);
  const refreshWorld = useCallback(async () => setWorld(await api.call('world')), [api]);
  const toast = useCallback((m: string) => { setMsg(m); setTimeout(() => setMsg((x) => (x === m ? null : x)), 3200); }, []);
  // Supabase: refresh on sign-in/out; a password-reset link lands on the new-password page
  useEffect(() => api.auth?.onChange((event) => {
    if (event === 'PASSWORD_RECOVERY') go('/reset');
    if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') refreshMe().catch(() => {});
  }), [api, refreshMe]);
  useEffect(() => {
    refreshMe(); refreshWorld();
    const i = setInterval(refreshWorld, 20000);
    return () => clearInterval(i);
  }, [refreshMe, refreshWorld]);
  // refresh right after the tick
  useEffect(() => {
    if (!world) return;
    const ms = world.nextTickAt - Date.now() + 2500;
    if (ms < 0 || ms > 2 ** 31 - 1) return;
    const t = setTimeout(refreshWorld, ms);
    return () => clearTimeout(t);
  }, [world?.nextTickAt, refreshWorld]);
  return (
    <C.Provider value={{ api, map, raster, me, world, refreshMe, refreshWorld, toast }}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </C.Provider>
  );
}

export function useRoute(): [string, (to: string) => void] {
  const [r, setR] = useState(location.hash.slice(1) || '/');
  useEffect(() => {
    const f = () => setR(location.hash.slice(1) || '/');
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return [r, (to: string) => { location.hash = to; }];
}
export const go = (to: string) => { location.hash = to; };

export function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const i = setInterval(() => setN(Date.now()), ms); return () => clearInterval(i); }, [ms]);
  return n;
}
export function fmtCountdown(ms: number) {
  if (ms < 0) ms = 0;
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
export const prefs = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } },
};
