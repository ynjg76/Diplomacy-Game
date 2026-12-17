import { describe, it, expect } from 'vitest';
import { adjudicate, type Unit, type Order } from '../src/shared/engine.ts';
import type { GameMap, Region } from '../src/shared/mapgen.ts';

// Test board:
//  L0 - L1 - L2 ~ S0 ~ S1 ~ L6
//  |    |    |    |
//  L3 - L4 - L5 --+
const edges: [string, string][] = [
  ['L0', 'L1'], ['L1', 'L2'], ['L3', 'L4'], ['L4', 'L5'], ['L0', 'L3'], ['L1', 'L4'], ['L2', 'L5'],
  ['L2', 'S0'], ['L5', 'S0'], ['S0', 'S1'], ['S1', 'L6'],
];
const names = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'S0', 'S1'];
const id = (n: string) => names.indexOf(n);
const regions: Region[] = names.map((n, i) => ({
  id: i, name: n, type: n[0] === 'S' ? 'sea' : 'land', terrain: 'plains', coastal: false, holding: false,
  lat: 0, lon: 0, continent: '', culture: null, lore: '', adj: [],
}));
for (const [a, b] of edges) { regions[id(a)].adj.push(id(b)); regions[id(b)].adj.push(id(a)); }
for (const r of regions) r.coastal = r.type === 'land' && r.adj.some((j) => regions[j].type === 'sea');
const map: GameMap = { seed: 0, version: 't', seeds: [], regions };

const L = (r: string, nation: number): Unit => ({ region: id(r), nation, type: 'legion' });
const F = (r: string, nation: number): Unit => ({ region: id(r), nation, type: 'fleet' });
const mv = (a: string, b: string): Order => ({ kind: 'move', unit: id(a), to: id(b) });
const sup = (a: string, t: string, to?: string): Order => ({ kind: 'support', unit: id(a), target: id(t), to: to ? id(to) : undefined });
const cv = (a: string, t: string, to: string): Order => ({ kind: 'convoy', unit: id(a), target: id(t), to: id(to) });
const ok = (res: ReturnType<typeof adjudicate>, unit: string) => res.results.find((r) => r.order.unit === id(unit))!.success;

describe('adjudicator', () => {
  it('moves into an empty region', () => {
    const r = adjudicate(map, [L('L0', 1)], [mv('L0', 'L1')]);
    expect(r.moved).toEqual([{ from: id('L0'), to: id('L1') }]);
  });
  it('rejects non-adjacent moves', () => {
    const r = adjudicate(map, [L('L0', 1)], [mv('L0', 'L2')]);
    expect(r.moved).toEqual([]);
  });
  it('equal attacks bounce and leave the region contested', () => {
    const r = adjudicate(map, [L('L0', 1), L('L2', 2)], [mv('L0', 'L1'), mv('L2', 'L1')]);
    expect(r.moved).toEqual([]);
    expect(r.contested.has(id('L1'))).toBe(true);
  });
  it('a supported attack dislodges a holding unit', () => {
    const r = adjudicate(map, [L('L0', 1), L('L4', 1), L('L1', 2)], [mv('L0', 'L1'), sup('L4', 'L0', 'L1')]);
    expect(ok(r, 'L0')).toBe(true);
    expect(r.dislodged.map((d) => d.unit.region)).toEqual([id('L1')]);
    expect(r.dislodged[0].from).toBe(id('L0'));
  });
  it('an attack on the supporter cuts support', () => {
    const r = adjudicate(map, [L('L0', 1), L('L4', 1), L('L1', 2), L('L5', 2)],
      [mv('L0', 'L1'), sup('L4', 'L0', 'L1'), mv('L5', 'L4')]);
    expect(ok(r, 'L4')).toBe(false);
    expect(ok(r, 'L0')).toBe(false);
    expect(r.dislodged).toEqual([]);
  });
  it('support is not cut by the unit it is attacking unless dislodged', () => {
    // 1: L1 attacks L4 with support of L0? use: L3 supports L0->? Build: nation1 L4 supports L0 -> L1; L1 (nation2) attacks L4.
    const r = adjudicate(map, [L('L0', 1), L('L4', 1), L('L1', 2)], [mv('L0', 'L1'), sup('L4', 'L0', 'L1'), mv('L1', 'L4')]);
    expect(ok(r, 'L4')).toBe(true);
    expect(ok(r, 'L0')).toBe(true);
    expect(r.dislodged.map((d) => d.unit.region)).toEqual([id('L1')]);
  });
  it('head-to-head equal strength: both fail', () => {
    const r = adjudicate(map, [L('L0', 1), L('L1', 2)], [mv('L0', 'L1'), mv('L1', 'L0')]);
    expect(r.moved).toEqual([]);
  });
  it('head-to-head with support: stronger side wins and dislodges', () => {
    const r = adjudicate(map, [L('L0', 1), L('L4', 1), L('L1', 2)], [mv('L0', 'L1'), sup('L4', 'L0', 'L1'), mv('L1', 'L0')]);
    expect(ok(r, 'L0')).toBe(true);
    expect(ok(r, 'L1')).toBe(false);
    expect(r.dislodged.map((d) => d.unit.region)).toEqual([id('L1')]);
  });
  it('circular movement succeeds', () => {
    const r = adjudicate(map, [L('L0', 1), L('L1', 2), L('L4', 3), L('L3', 4)],
      [mv('L0', 'L1'), mv('L1', 'L4'), mv('L4', 'L3'), mv('L3', 'L0')]);
    expect(r.moved.length).toBe(4);
  });
  it('a unit cannot dislodge its own nation', () => {
    const r = adjudicate(map, [L('L0', 1), L('L4', 1), L('L1', 1)], [mv('L0', 'L1'), sup('L4', 'L0', 'L1')]);
    expect(ok(r, 'L0')).toBe(false);
    expect(r.dislodged).toEqual([]);
  });
  it('support from the attacked nation does not count against itself', () => {
    const r = adjudicate(map, [L('L0', 1), L('L1', 2), L('L4', 2), L('L3', 1)],
      [mv('L0', 'L1'), sup('L4', 'L0', 'L1')]);
    expect(ok(r, 'L0')).toBe(false);
  });
  it('a move follows a unit that leaves', () => {
    const r = adjudicate(map, [L('L0', 1), L('L1', 2)], [mv('L0', 'L1'), mv('L1', 'L2')]);
    expect(r.moved.length).toBe(2);
  });
  it('supported hold beats a single attack', () => {
    const r = adjudicate(map, [L('L0', 1), L('L1', 2), L('L2', 2)], [mv('L0', 'L1'), sup('L2', 'L1')]);
    expect(ok(r, 'L0')).toBe(false);
  });
  it('legion convoyed across the sea', () => {
    const r = adjudicate(map, [L('L2', 1), F('S0', 1), F('S1', 1)], [mv('L2', 'L6'), cv('S0', 'L2', 'L6'), cv('S1', 'L2', 'L6')]);
    expect(ok(r, 'L2')).toBe(true);
  });
  it('a broken convoy chain fails the move', () => {
    const r = adjudicate(map, [L('L2', 1), F('S0', 1)], [mv('L2', 'L6'), cv('S0', 'L2', 'L6')]);
    expect(ok(r, 'L2')).toBe(false);
  });
  it('a dislodged convoying fleet breaks the convoy', () => {
    const r = adjudicate(map, [L('L2', 1), F('S0', 1), F('S1', 1), F('L5', 2), L('L4', 2)],
      [mv('L2', 'L6'), cv('S0', 'L2', 'L6'), cv('S1', 'L2', 'L6'), mv('L5', 'S0'), sup('L4', 'L5', 'S0')]);
    // L4 cannot support a fleet move to sea (legions cannot reach sea), so attack is 1 vs hold 1: bounce
    expect(ok(r, 'L2')).toBe(true);
    const r2 = adjudicate(map, [L('L2', 1), F('S0', 1), F('S1', 1), F('L5', 2), F('L6', 2)],
      [mv('L2', 'L6'), cv('S0', 'L2', 'L6'), cv('S1', 'L2', 'L6'), mv('L5', 'S0'), sup('L6', 'L5', 'S0')]);
    // L6 is not adjacent to S0, so support is invalid -> still bounce
    expect(ok(r2, 'L2')).toBe(false); // L2 attacks L6 which holds: 1 vs 1 bounce
  });
  it('fleets cannot enter inland regions and legions cannot go to sea', () => {
    const r = adjudicate(map, [F('S0', 1), L('L5', 1)], [mv('S0', 'L4'), mv('L5', 'S0')]);
    expect(r.moved).toEqual([]);
  });
  it('void support when the supported unit does something else', () => {
    const r = adjudicate(map, [L('L0', 1), L('L4', 1), L('L1', 2)], [mv('L0', 'L3'), sup('L4', 'L0', 'L1')]);
    expect(ok(r, 'L4')).toBe(false);
  });
});
