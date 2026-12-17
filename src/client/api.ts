// Talks to the game. In normal mode that is the Node server; in the self-contained
// demo build the very same game code runs inside the browser.
import { buildRaster, type GameMap } from '../shared/mapgen.ts';

export interface Api {
  demo: boolean;
  call<T = any>(method: string, args?: any): Promise<T>;
  loadMap(): Promise<GameMap>;
}

export class HttpApi implements Api {
  demo = false;
  async call<T>(method: string, args?: any): Promise<T> {
    const r = await fetch(`/api/rpc/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ args: args ?? {} }),
    });
    let j: any = null;
    try { j = await r.json(); } catch { /* ignore */ }
    if (!r.ok) throw new Error(j?.error || `Request failed (${r.status})`);
    return j.result as T;
  }
  async loadMap() {
    const r = await fetch('/api/map');
    if (!r.ok) throw new Error('Could not load the map.');
    return (await r.json()) as GameMap;
  }
}

let rasterCache: { seed: number; raster: Uint16Array } | null = null;
export function rasterFor(map: GameMap) {
  if (rasterCache?.seed === map.seed) return rasterCache.raster;
  const raster = buildRaster(map);
  rasterCache = { seed: map.seed, raster };
  return raster;
}
export function primeRaster(map: GameMap, raster: Uint16Array) { rasterCache = { seed: map.seed, raster }; }

export async function makeApi(): Promise<Api> {
  if (import.meta.env.VITE_DEMO) {
    const { LocalApi } = await import('./demo.ts');
    return new LocalApi();
  }
  return new HttpApi();
}
