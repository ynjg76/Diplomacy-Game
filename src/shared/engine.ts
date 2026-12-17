// Deterministic order adjudicator for simultaneous-order wargames.
// Follows the guess-and-check algorithm described by Lucas Kruijswijk: each order's
// outcome is resolved recursively; dependency cycles are settled by trying both
// guesses, and true paradoxes fall back to a backup rule (circular movement succeeds,
// convoy paradoxes make the convoyed moves fail).
import { adjacentFor, type GameMap, type UnitType } from './mapgen.ts';

export interface Unit { region: number; nation: number; type: UnitType }
export type Order =
  | { kind: 'hold'; unit: number }
  | { kind: 'move'; unit: number; to: number }
  | { kind: 'support'; unit: number; target: number; to?: number } // to omitted = support hold
  | { kind: 'convoy'; unit: number; target: number; to: number };

export interface OrderResult { order: Order; nation: number; type: UnitType; success: boolean; note?: string }
export interface Dislodged { unit: Unit; from: number /* attacker origin */ }
export interface Adjudication {
  results: OrderResult[];
  moved: { from: number; to: number }[]; // successful moves
  dislodged: Dislodged[];
  contested: Set<number>; // standoff regions left empty: no retreats there
}

const U = 0, G = 1, R = 2;

export function adjudicate(map: GameMap, units: Unit[], given: Order[]): Adjudication {
  const unitAt = new Map<number, Unit>();
  for (const u of units) unitAt.set(u.region, u);
  const orders = new Map<number, Order>();
  for (const o of given) if (unitAt.has(o.unit)) orders.set(o.unit, o);
  for (const u of units) if (!orders.has(u.region)) orders.set(u.region, { kind: 'hold', unit: u.region });

  // sanitize: orders that cannot work at all become holds
  const notes = new Map<number, string>();
  for (const [r, o] of orders) {
    const u = unitAt.get(r)!;
    let bad: string | null = null;
    if (o.kind === 'move') {
      if (o.to === r) bad = 'cannot move to own region';
      else if (!adjacentFor(map, r, o.to, u.type)) {
        if (u.type !== 'legion' || map.regions[o.to]?.type !== 'land') bad = 'not adjacent';
      }
    } else if (o.kind === 'support') {
      const tu = unitAt.get(o.target);
      if (!tu) bad = 'no unit to support';
      else if (o.to === undefined) {
        if (!adjacentFor(map, r, o.target, u.type) && !reachableForSupport(map, r, o.target, u.type)) bad = 'cannot reach';
      } else if (!reachableForSupport(map, r, o.to, u.type)) bad = 'cannot reach';
    } else if (o.kind === 'convoy') {
      if (u.type !== 'fleet' || map.regions[r].type !== 'sea') bad = 'only fleets at sea convoy';
      const tu = unitAt.get(o.target);
      if (!tu || tu.type !== 'legion') bad = 'no legion to convoy';
    }
    if (bad) { notes.set(r, bad); orders.set(r, { kind: 'hold', unit: r }); }
  }

  const moveOf = (r: number) => { const o = orders.get(r); return o && o.kind === 'move' ? o : null; };
  const viaConvoy = (r: number) => { const o = moveOf(r); return !!o && !adjacentFor(map, r, o.to, unitAt.get(r)!.type); };
  // index orders by what they relate to
  const movesInto = new Map<number, number[]>();
  const supportsFor = new Map<string, number[]>(); // key target:to | target:h
  const convoysFor = new Map<string, number[]>();
  for (const [r, o] of orders) {
    if (o.kind === 'move') { if (!movesInto.has(o.to)) movesInto.set(o.to, []); movesInto.get(o.to)!.push(r); }
    if (o.kind === 'support') {
      const k = `${o.target}:${o.to ?? 'h'}`;
      if (!supportsFor.has(k)) supportsFor.set(k, []); supportsFor.get(k)!.push(r);
    }
    if (o.kind === 'convoy') {
      const k = `${o.target}:${o.to}`;
      if (!convoysFor.has(k)) convoysFor.set(k, []); convoysFor.get(k)!.push(r);
    }
  }

  const state = new Map<number, number>();
  const res = new Map<number, boolean>();
  const deps: number[] = [];

  function resolve(nr: number): boolean {
    const s = state.get(nr) ?? U;
    if (s === R) return res.get(nr)!;
    if (s === G) { if (!deps.includes(nr)) deps.push(nr); return res.get(nr)!; }
    const old = deps.length;
    res.set(nr, false); state.set(nr, G);
    const first = adj(nr);
    if (deps.length === old) {
      if (state.get(nr) !== R) { res.set(nr, first); state.set(nr, R); }
      return first;
    }
    if (deps[old] !== nr) { deps.push(nr); res.set(nr, first); return first; }
    while (deps.length > old) state.set(deps.pop()!, U);
    res.set(nr, true); state.set(nr, G);
    const second = adj(nr);
    if (first === second) {
      while (deps.length > old) state.set(deps.pop()!, U);
      res.set(nr, first); state.set(nr, R);
      return first;
    }
    backup(old);
    return resolve(nr);
  }

  function backup(old: number) {
    const cyc = deps.splice(old);
    const hasConvoy = cyc.some((r) => orders.get(r)!.kind === 'convoy');
    for (const r of cyc) {
      const o = orders.get(r)!;
      if (hasConvoy) {
        if (o.kind === 'move' && viaConvoy(r)) { res.set(r, false); state.set(r, R); }
        else if (o.kind === 'convoy') { res.set(r, false); state.set(r, R); }
        else state.set(r, U);
      } else if (o.kind === 'move') { res.set(r, true); state.set(r, R); }
      else state.set(r, U);
    }
  }

  const supportCount = (key: string, excludeNation?: number) =>
    (supportsFor.get(key) || []).filter((s) => (excludeNation === undefined || unitAt.get(s)!.nation !== excludeNation) && resolve(s)).length;

  function path(r: number): boolean {
    const o = moveOf(r)!;
    if (!viaConvoy(r)) return true;
    const fleets = (convoysFor.get(`${r}:${o.to}`) || []).filter((f) => resolve(f));
    // BFS from r over convoying fleets to a fleet adjacent to destination
    const seen = new Set<number>();
    const queue = fleets.filter((f) => map.regions[f].adj.includes(r));
    queue.forEach((f) => seen.add(f));
    while (queue.length) {
      const f = queue.shift()!;
      if (map.regions[f].adj.includes(o.to)) return true;
      for (const g of fleets) if (!seen.has(g) && map.regions[f].adj.includes(g)) { seen.add(g); queue.push(g); }
    }
    return false;
  }
  const headToHead = (a: number) => {
    const o = moveOf(a)!;
    const b = moveOf(o.to);
    return !!b && b.to === a && !viaConvoy(a) && !viaConvoy(o.to);
  };
  function holdStrength(r: number) {
    const u = unitAt.get(r);
    if (!u) return 0;
    if (moveOf(r)) return resolve(r) ? 0 : 1;
    return 1 + supportCount(`${r}:h`);
  }
  function attackStrength(a: number) {
    if (!path(a)) return 0;
    const o = moveOf(a)!;
    const me = unitAt.get(a)!;
    const du = unitAt.get(o.to);
    const key = `${a}:${o.to}`;
    if (!du || (moveOf(o.to) && !headToHead(a) && resolve(o.to))) return 1 + supportCount(key);
    if (du.nation === me.nation) return 0;
    return 1 + supportCount(key, du.nation);
  }
  const defendStrength = (b: number) => 1 + supportCount(`${b}:${moveOf(b)!.to}`);
  function preventStrength(c: number) {
    if (!path(c)) return 0;
    const o = moveOf(c)!;
    if (headToHead(c) && resolve(o.to)) return 0;
    return 1 + supportCount(`${c}:${o.to}`);
  }

  function adj(nr: number): boolean {
    const o = orders.get(nr)!;
    if (o.kind === 'move') {
      if (!path(nr)) return false;
      const atk = attackStrength(nr);
      if (headToHead(nr)) { if (atk <= defendStrength(o.to)) return false; }
      else if (atk <= holdStrength(o.to)) return false;
      for (const c of movesInto.get(o.to) || []) if (c !== nr && atk <= preventStrength(c)) return false;
      return true;
    }
    if (o.kind === 'support') {
      // the supported unit must actually be doing what is supported
      const t = orders.get(o.target);
      if (!t) return false;
      if (o.to === undefined ? t.kind === 'move' : !(t.kind === 'move' && t.to === o.to)) return false;
      const me = unitAt.get(nr)!;
      for (const x of movesInto.get(nr) || []) {
        if (unitAt.get(x)!.nation === me.nation) continue;
        if (!path(x)) continue;
        if (o.to !== undefined && x === o.to) { if (resolve(x)) return false; continue; }
        return false;
      }
      return true;
    }
    if (o.kind === 'convoy') {
      const t = moveOf(o.target);
      if (!t || t.to !== o.to) return false;
      for (const x of movesInto.get(nr) || []) if (resolve(x)) return false;
      return true;
    }
    return true; // hold
  }

  const results: OrderResult[] = [];
  const moved: { from: number; to: number }[] = [];
  for (const [r, o] of orders) {
    const u = unitAt.get(r)!;
    const ok = o.kind === 'hold' ? true : resolve(r);
    let note = notes.get(r);
    if (!note && !ok) note = o.kind === 'move' ? 'bounced' : o.kind === 'support' ? 'cut or void' : o.kind === 'convoy' ? 'disrupted' : undefined;
    results.push({ order: o, nation: u.nation, type: u.type, success: ok, note });
    if (o.kind === 'move' && ok) moved.push({ from: r, to: o.to });
  }
  const movedFrom = new Set(moved.map((m) => m.from));
  const dislodged: Dislodged[] = [];
  for (const m of moved) {
    const victim = unitAt.get(m.to);
    if (victim && !movedFrom.has(m.to)) dislodged.push({ unit: victim, from: m.from });
  }
  const contested = new Set<number>();
  const occupiedAfter = new Set<number>([...units.map((u) => u.region).filter((r) => !movedFrom.has(r)), ...moved.map((m) => m.to)]);
  for (const [to, list] of movesInto) {
    if (list.length && !moved.some((m) => m.to === to) && !occupiedAfter.has(to)) contested.add(to);
  }
  return { results, moved, dislodged, contested };
}

/** A unit can support into a region it could move to (convoy routes don't count). */
export function reachableForSupport(map: GameMap, from: number, to: number, t: UnitType) {
  return adjacentFor(map, from, to, t);
}
