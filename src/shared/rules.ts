// Order legality helpers shared by the browser (to only offer legal orders) and the
// server (to re-check everything it receives).
import { adjacentFor, canOccupy, type GameMap } from './mapgen.ts';
import type { Order, Unit } from './engine.ts';

export function neighbours(map: GameMap, unit: Unit): number[] {
  return map.regions[unit.region].adj.filter((r) => adjacentFor(map, unit.region, r, unit.type));
}

/** Land regions a legion could reach by convoy through sea regions that hold fleets. */
export function convoyTargets(map: GameMap, unit: Unit, units: Unit[]): number[] {
  if (unit.type !== 'legion') return [];
  const fleetSeas = new Set(units.filter((u) => u.type === 'fleet' && map.regions[u.region].type === 'sea').map((u) => u.region));
  const start = map.regions[unit.region].adj.filter((s) => fleetSeas.has(s));
  const seen = new Set(start);
  const q = [...start];
  const out = new Set<number>();
  while (q.length) {
    const s = q.shift()!;
    for (const n of map.regions[s].adj) {
      const R = map.regions[n];
      if (fleetSeas.has(n) && !seen.has(n)) { seen.add(n); q.push(n); }
      if (R.type === 'land' && R.coastal && n !== unit.region && !adjacentFor(map, unit.region, n, 'legion')) out.add(n);
    }
  }
  return [...out];
}

export function moveTargets(map: GameMap, unit: Unit, units: Unit[]) {
  return [...neighbours(map, unit), ...convoyTargets(map, unit, units)];
}

/** Regions this unit can lend support into. */
export function supportReach(map: GameMap, unit: Unit) {
  return neighbours(map, unit);
}

/** Geodesic-ish graph distance on any passable region, used for bots and retreats. */
export function bfs(map: GameMap, from: number[], passable: (r: number) => boolean = (r) => map.regions[r].type !== 'ice'): Int32Array {
  const d = new Int32Array(map.regions.length).fill(-1);
  const q: number[] = [];
  for (const f of from) { d[f] = 0; q.push(f); }
  for (let i = 0; i < q.length; i++) {
    const r = q[i];
    for (const n of map.regions[r].adj) if (d[n] < 0 && passable(n)) { d[n] = d[r] + 1; q.push(n); }
  }
  return d;
}

export interface Ctx {
  map: GameMap;
  units: Unit[];
  owner: number[];
  /** true when the two nations may not fight (newcomer protection). */
  shielded: (a: number, b: number) => boolean;
}

/** Returns null when legal, otherwise a plain-language reason. */
export function checkOrder(ctx: Ctx, nation: number, o: Order): string | null {
  const { map, units } = ctx;
  const at = new Map(units.map((u) => [u.region, u]));
  const u = at.get(o.unit);
  if (!u || u.nation !== nation) return 'That is not your unit.';
  if (o.kind === 'hold') return null;
  if (o.kind === 'move') {
    if (!moveTargets(map, u, units).includes(o.to)) return 'That region is out of reach.';
    if (!canOccupy(map.regions[o.to], u.type)) return 'That unit cannot go there.';
    const occ = at.get(o.to);
    const victim = occ && occ.nation > 0 ? occ.nation : ctx.owner[o.to] > 0 ? ctx.owner[o.to] : 0;
    if (victim && victim !== nation && ctx.shielded(nation, victim)) return 'Newcomer protection: these nations cannot fight yet.';
    return null;
  }
  if (o.kind === 'support') {
    const t = at.get(o.target);
    if (!t) return 'There is no unit there to support.';
    if (o.target === o.unit) return 'A unit cannot support itself.';
    const reach = supportReach(map, u);
    if (o.to === undefined) return reach.includes(o.target) ? null : 'Too far away to support that unit.';
    if (!reach.includes(o.to)) return 'Your unit cannot reach that region to support.';
    if (!moveTargets(map, t, units).includes(o.to)) return 'That unit cannot move there.';
    return null;
  }
  if (o.kind === 'convoy') {
    if (u.type !== 'fleet' || map.regions[u.region].type !== 'sea') return 'Only fleets at sea can convoy.';
    const t = at.get(o.target);
    if (!t || t.type !== 'legion') return 'Only legions can be convoyed.';
    if (map.regions[o.to].type !== 'land') return 'Convoys must land on a coast.';
    return null;
  }
  return 'Unknown order.';
}

export function describeOrder(map: GameMap, o: Order, type?: string): string {
  const n = (r: number) => map.regions[r]?.name ?? '?';
  const t = type ? `${type[0].toUpperCase()}${type.slice(1)} ` : '';
  switch (o.kind) {
    case 'hold': return `${t}${n(o.unit)} holds`;
    case 'move': return `${t}${n(o.unit)} → ${n(o.to)}`;
    case 'support': return o.to === undefined ? `${t}${n(o.unit)} supports ${n(o.target)} holding` : `${t}${n(o.unit)} supports ${n(o.target)} → ${n(o.to)}`;
    case 'convoy': return `${t}${n(o.unit)} convoys ${n(o.target)} → ${n(o.to)}`;
  }
}
