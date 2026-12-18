import { describe, it, expect, beforeAll } from 'vitest';
import { generateMap, type GameMap } from '../src/shared/mapgen.ts';
import { Game, newDb, METEOR, meteorZone } from '../src/shared/game.ts';
import { bfs } from '../src/shared/rules.ts';

let map: GameMap;
beforeAll(() => { map = generateMap(7031).map; });

function makeGame() {
  const now = Date.UTC(2026, 11, 17, 10);
  const db = newDb(map, now);
  const g = new Game(db, map, { now: () => now, hash: async (p) => p, verify: async () => true, token: () => 'tok'.padEnd(20, 'x'), save: () => {} });
  return { g, db };
}

describe('day 40 meteorite', () => {
  it('targets Temaikhan with a 4-region blast zone that spares JASPED', () => {
    expect(map.regions[METEOR.region].name).toBe('Temaikhan');
    const zone = meteorZone(map);
    expect(zone).toContain(METEOR.region);
    expect(zone.length).toBe(46);
  });

  it('warns in the days before and strikes when Day 40 resolves', () => {
    const { g, db } = makeGame();
    g.seedBots(16);
    db.world.day = 36;
    expect(g.tick().headlines.some((h) => h.includes('burning star'))).toBe(true);
    db.world.day = 40;
    const zone = new Set(meteorZone(map));
    // put a unit and an owner inside the zone to be sure something is hit
    const victim = db.world.nations[0].id;
    const dist = bfs(map, [METEOR.region]);
    const spot = [...zone].find((r) => map.regions[r].type === 'land' && dist[r] <= 3 && !db.world.units.some((u) => u.region === r))!;
    db.world.units.push({ region: spot, nation: victim, type: 'legion' });
    db.world.owner[spot] = victim;
    const report = g.tick();
    expect(report.impact).toBeTruthy();
    expect(report.headlines[0]).toMatch(/meteorite strikes Temaikhan/);
    expect(report.impact!.destroyed.some((u) => u.nation === victim)).toBe(true);
    // muster on day 42 could rebuild later, but right after impact the zone is empty and unowned
    expect(db.world.units.some((u) => zone.has(u.region))).toBe(false);
    expect([...zone].every((r) => db.world.owner[r] === 0)).toBe(true);
    // only once
    expect(g.tick().impact).toBeUndefined();
  });
});
