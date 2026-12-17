import { describe, it, expect, beforeAll } from 'vitest';
import { generateMap, type GameMap } from '../src/shared/mapgen.ts';
import { Game, newDb, MUSTER_EVERY } from '../src/shared/game.ts';

let map: GameMap;
beforeAll(() => { map = generateMap(7031).map; });
const flag = { field: '#aa3333', division: 'plain', second: '#ffffff', charge: 'none', chargeColor: '#ffffff' };
const A = { uid: 'admin-1' }, B = { uid: 'player-2' };

function setup() {
  const db = newDb(map, Date.UTC(2026, 11, 17, 10));
  const g = new Game(db, map, { now: () => Date.UTC(2026, 11, 17, 10), hash: async () => '', verify: async () => false, token: () => 't', save: () => {} });
  g.seedBots(4);
  g.addExternalUser(A.uid, 'a@x.io', 'Ada');
  g.addExternalUser(B.uid, 'b@x.io', 'Bo');
  return { g, db };
}

describe('admin tools', () => {
  it('are refused to non-admins', async () => {
    const { g } = setup();
    for (const m of ['adminOverview', 'adminAdvance', 'adminToMuster', 'adminSetOpenTick', 'adminSetAdmin']) {
      await expect(g.call(m, B, {})).rejects.toThrow(/admin/);
    }
    await expect(g.call('adminOverview', undefined, {})).rejects.toThrow(/log in/);
  });

  it('fast-forwards days and jumps to Muster Day', async () => {
    const { g, db } = setup();
    const r: any = await g.call('adminAdvance', A, { days: 3 });
    expect(r.day).toBe(4);
    expect(db.reports.length).toBe(3);
    const m: any = await g.call('adminToMuster', A, {});
    expect(m.day % MUSTER_EVERY).toBe(0);
    const before = db.world.day;
    await g.call('adminToMuster', A, { resolve: true });
    expect(db.world.day).toBe(before + 1);
    expect(db.reports.at(-1)!.muster).toBe(true);
    expect(((await g.call('adminAdvance', A, { days: 999 })) as any).resolved).toBe(30);
  });

  it('places and removes units, sets owners, protection and admins', async () => {
    const { g, db } = setup();
    const spot = g.startSpots(undefined, { culture: 'keshi' })[0];
    const { nation }: any = g.found(B, { culture: 'keshi', region: spot.region, name: 'Boland', color: '#aa3333', flag });
    const land = map.regions.find((r) => r.type === 'land' && !r.coastal && !db.world.units.some((u) => u.region === r.id))!;
    await expect(g.call('adminPlaceUnit', A, { region: land.id, type: 'fleet', nation: nation.id })).rejects.toThrow(/coast/);
    await g.call('adminPlaceUnit', A, { region: land.id, type: 'legion', nation: nation.id });
    expect(db.world.units.some((u) => u.region === land.id && u.nation === nation.id)).toBe(true);
    expect(db.world.owner[land.id]).toBe(nation.id);
    await expect(g.call('adminPlaceUnit', A, { region: land.id, type: 'legion', nation: 0 })).rejects.toThrow(/already/);
    await g.call('adminRemoveUnit', A, { region: land.id });
    expect(db.world.units.some((u) => u.region === land.id)).toBe(false);
    await g.call('adminSetOwner', A, { region: land.id, nation: 0 });
    expect(db.world.owner[land.id]).toBe(0);
    expect(g.isProtected(g.nation(nation.id))).toBe(true);
    await g.call('adminSetProtection', A, { nation: nation.id, days: 0 });
    expect(g.isProtected(g.nation(nation.id))).toBe(false);
    await g.call('adminSetOpenTick', A, { open: false });
    await expect(g.call('resolveNow', B, {})).rejects.toThrow(/admin/);
    await g.call('adminSetAdmin', A, { user: B.uid, admin: true });
    expect(((await g.call('adminOverview', B, {})) as any).players.length).toBe(2);
    await expect(g.call('adminSetAdmin', A, { user: A.uid, admin: false })).rejects.toThrow(/own/);
  });
});

describe('auto-continue and admin emails', () => {
  it('resolves the day once every player has sealed, ignoring bots', () => {
    const { g, db } = setup();
    const spotA = g.startSpots(undefined, { culture: 'keshi' })[0];
    g.found(A, { culture: 'keshi', region: spotA.region, name: 'Aland', color: '#aa3333', flag });
    const spotB = g.startSpots(undefined, { culture: 'halvardi' })[0];
    g.found(B, { culture: 'halvardi', region: spotB.region, name: 'Boland', color: '#3333aa', flag });
    expect(g.setReady(A, { ready: true }).resolved).toBe(null);
    expect(db.world.day).toBe(1);
    expect(g.setReady(B, { ready: true }).resolved).toBe(1);
    expect(db.world.day).toBe(2);
    expect(db.ready).toEqual({});
    db.settings.autoResolve = false;
    g.setReady(A, { ready: true }); g.setReady(B, { ready: true });
    expect(db.world.day).toBe(2);
  });

  it('gives admin to listed emails instead of the first player, and never publishes them', () => {
    const db = newDb(map, Date.UTC(2026, 11, 17, 10), { adminEmails: ['Boss@X.io'] });
    const g = new Game(db, map, { now: () => Date.UTC(2026, 11, 17, 10), hash: async () => '', verify: async () => false, token: () => 't', save: () => {} });
    expect((g.addExternalUser('u1', 'friend@x.io', 'Friend') as any).isAdmin).toBe(false);
    expect((g.addExternalUser('u2', 'boss@x.io', 'Boss') as any).isAdmin).toBe(true);
    expect(JSON.stringify(g.world())).not.toContain('boss@x.io');
  });
});

describe('sealed status', () => {
  it('shows who has sealed without revealing orders', () => {
    const { g } = setup();
    g.found(A, { culture: 'keshi', region: g.startSpots(undefined, { culture: 'keshi' })[0].region, name: 'Aland', color: '#aa3333', flag });
    g.found(B, { culture: 'halvardi', region: g.startSpots(undefined, { culture: 'halvardi' })[0].region, name: 'Boland', color: '#3333aa', flag });
    g.setReady(A, { ready: true });
    const w = g.world();
    expect(w.stats).toMatchObject({ players: 2, sealed: 1 });
    expect(w.nations.find((n) => n.name === 'Aland')!.sealed).toBe(true);
    expect(w.nations.find((n) => n.name === 'Boland')!.sealed).toBe(false);
    expect(JSON.stringify(w)).not.toContain('"orders"');
  });
});
