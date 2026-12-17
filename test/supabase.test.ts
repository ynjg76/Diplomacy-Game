// Supabase mode: external identities (no local passwords) and the Postgres store.
// The Postgres part runs only when TEST_DATABASE_URL points at a scratch database that has
// supabase/migrations applied (plus a stub auth.users table), e.g.
//   TEST_DATABASE_URL=postgres://postgres:pw@localhost/obtest npm test
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { generateMap, type GameMap } from '../src/shared/mapgen.ts';
import { Game, newDb, type Db } from '../src/shared/game.ts';
import { supabaseRpc } from '../src/server/rpc.ts';
import { connect, loadDb, saveDb } from '../src/server/pgstore.ts';

let map: GameMap;
beforeAll(() => { map = generateMap(7031).map; });
const flag = { field: '#aa3333', division: 'plain', second: '#ffffff', charge: 'none', chargeColor: '#ffffff' };
const UID_A = '11111111-1111-4111-8111-111111111111';
const UID_B = '22222222-2222-4222-8222-222222222222';

function makeGame(db?: Db) {
  let now = Date.UTC(2026, 11, 17, 10);
  db ??= newDb(map, now);
  const g = new Game(db, map, { now: () => now, hash: async () => { throw new Error('no local passwords'); }, verify: async () => false, token: () => 'tok', save: () => {} });
  return { g, db, advance: (ms: number) => { now += ms; } };
}

describe('Supabase identities', () => {
  it('asks for a name, then creates the player; first one is admin', async () => {
    const { g } = makeGame();
    const who = { uid: UID_A, email: 'Ada@x.io' };
    const me1: any = await supabaseRpc(g, 'me', {}, who);
    expect(me1.needsName).toBe(true);
    await expect(supabaseRpc(g, 'found', {}, who)).rejects.toThrow(/log in/i);
    const me2: any = await supabaseRpc(g, 'claimName', { username: 'Ada' }, who);
    expect(me2).toMatchObject({ id: UID_A, username: 'Ada', email: 'ada@x.io', isAdmin: true });
    await expect(supabaseRpc(g, 'claimName', { username: 'Other' }, who)).rejects.toThrow(/already/);
  });

  it('uses the sign-up name from metadata, and asks again if it is taken', async () => {
    const { g } = makeGame();
    expect(((await supabaseRpc(g, 'me', {}, { uid: UID_A, email: 'a@x.io', username: 'Ada' })) as any).username).toBe('Ada');
    const b: any = await supabaseRpc(g, 'me', {}, { uid: UID_B, email: 'b@x.io', username: 'ada' });
    expect(b.needsName).toBe(true);
    expect(b.suggested).toBe('ada');
    await expect(supabaseRpc(g, 'claimName', { username: 'ADA' }, { uid: UID_B, email: 'b@x.io' })).rejects.toThrow(/taken/);
    expect(((await supabaseRpc(g, 'claimName', { username: 'Bo' }, { uid: UID_B, email: 'b@x.io' })) as any).isAdmin).toBe(false);
  });

  it('refuses the local password methods and plays with a verified identity', async () => {
    const { g, db } = makeGame();
    await expect(supabaseRpc(g, 'signup', { username: 'x', email: 'x@x.io', password: 'password1' }, null)).rejects.toThrow(/login page/);
    await expect(supabaseRpc(g, 'login', { login: 'x@x.io', password: 'password1' }, null)).rejects.toThrow(/login page/);
    const who = { uid: UID_A, email: 'a@x.io', username: 'Ada' };
    const spot = (g.startSpots(undefined, { culture: 'keshi' }))[0];
    const { nation }: any = await supabaseRpc(g, 'found', { culture: 'keshi', region: spot.region, name: 'Testland', color: '#aa3333', flag }, who);
    expect(db.users.find((u) => u.id === UID_A)!.nationId).toBe(nation.id);
    expect(((await supabaseRpc(g, 'world', {}, null)) as any).nations.some((n: any) => n.name === 'Testland')).toBe(true);
  });
});

const URL = process.env.TEST_DATABASE_URL;
describe.skipIf(!URL)('Postgres store', () => {
  const sql = URL ? connect(URL) : (null as any);
  const W = 'test-' + Date.now();
  afterAll(async () => { if (sql) { await sql`delete from oathbound.worlds where id like 'test-%'`; await sql.end(); } });

  it('round-trips a world and writes only what changed', async () => {
    const { g, db, advance } = makeGame();
    g.seedBots(6);
    await sql`insert into auth.users (id) values (${UID_A}) on conflict do nothing`;
    await supabaseRpc(g, 'claimName', { username: 'Ada' }, { uid: UID_A, email: 'a@x.io' });
    const spot = g.startSpots(undefined, { culture: 'keshi' })[0];
    await supabaseRpc(g, 'found', { culture: 'keshi', region: spot.region, name: 'Testland', color: '#aa3333', flag }, { uid: UID_A, email: 'a@x.io' });
    await supabaseRpc(g, 'send', { channel: 'world', body: 'Hello, Veyra' }, { uid: UID_A, email: 'a@x.io' });
    advance(86400000); g.maybeTick();

    const empty = await loadDb(sql, W);
    expect(empty.db).toBeNull();
    await sql.begin((tx: any) => saveDb(tx, W, db, empty.marks));

    const back = await loadDb(sql, W);
    expect(back.db!.world).toEqual(JSON.parse(JSON.stringify(db.world)));
    expect(back.db!.users).toEqual(db.users);
    expect(back.db!.messages).toEqual(db.messages);
    expect(back.db!.reports.map((r) => r.day)).toEqual(db.reports.map((r) => r.day));
    expect(back.db!.reports[0]).toEqual(JSON.parse(JSON.stringify(db.reports[0])));
    const [p] = await sql`select auth_user_id, username from oathbound.players where world_id = ${W} and id = ${UID_A}`;
    expect(p).toMatchObject({ auth_user_id: UID_A, username: 'Ada' });

    // continue on the loaded copy, as the Edge Function does, under the lock
    await sql.begin(async (tx: any) => {
      const { db: d, marks } = await loadDb(tx, W, { lock: true, reports: 1, messages: 10 });
      const { g: g2 } = makeGame(d!);
      await supabaseRpc(g2, 'send', { channel: 'world', body: 'Second' }, { uid: UID_A, email: 'a@x.io' });
      expect(marks.users.size).toBe(1);
      await saveDb(tx, W, d!, marks);
    });
    const [{ n }] = await sql`select count(*)::int as n from oathbound.messages where world_id = ${W}`;
    expect(n).toBe(db.messages.length + 1);
    const again = await loadDb(sql, W);
    expect(again.db!.messages.at(-1)!.body).toBe('Second');
    expect(again.db!.nextMessageId).toBe(again.db!.messages.at(-1)!.id + 1);
  });
});

describe('pre-generated map', () => {
  it('src/client/public/map.json matches the generator (run npm run build:map after changing mapgen)', async () => {
    const fs = await import('node:fs');
    const saved = fs.readFileSync(new globalThis.URL('../src/client/public/map.json', import.meta.url), 'utf8');
    expect(saved === JSON.stringify(map)).toBe(true);
  });
});
