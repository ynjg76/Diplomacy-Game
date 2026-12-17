// Oathbound server: one Express app that serves the game API, the map and the built client,
// and runs the daily tick.
import express from 'express';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import { randomBytes, scrypt as _scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateMap } from '../shared/mapgen.ts';
import { Game, GameError, newDb, nextTick, type Db } from '../shared/game.ts';

const scrypt = promisify(_scrypt) as (p: string, s: Buffer, l: number) => Promise<Buffer>;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DATA_DIR = process.env.DATA_DIR || path.join(root, 'data');
const DB_FILE = path.join(DATA_DIR, 'world.json');
const PORT = Number(process.env.PORT || 8787);
const SEED = Number(process.env.MAP_SEED || 7031);
const BOTS = Number(process.env.BOTS ?? 16);
const [tickH, tickM] = (process.env.TICK_UTC || '20:00').split(':').map(Number);
const EVERY = Number(process.env.TICK_EVERY_MINUTES || 0);
const OPEN_TICK = (process.env.OPEN_TICK ?? '1') !== '0';

console.log('Generating Veyra…');
const { map } = generateMap(SEED);
const mapJson = JSON.stringify(map);
fs.mkdirSync(DATA_DIR, { recursive: true });

let db: Db;
let fresh = false;
if (fs.existsSync(DB_FILE)) {
  db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  if (db.mapSeed !== SEED) throw new Error(`data/world.json was made with map seed ${db.mapSeed}; delete it or set MAP_SEED.`);
} else {
  db = newDb(map, Date.now(), { tickHourUtc: tickH, tickMinuteUtc: tickM || 0, tickEveryMinutes: EVERY, openTick: OPEN_TICK });
  fresh = true;
}
// env overrides persisted settings so the schedule can be changed by restarting
if (process.env.TICK_UTC || process.env.TICK_EVERY_MINUTES || process.env.OPEN_TICK) {
  db.settings = { ...db.settings, tickHourUtc: tickH, tickMinuteUtc: tickM || 0, tickEveryMinutes: EVERY, openTick: OPEN_TICK };
  db.world.nextTickAt = nextTick(db.settings, Date.now());
}

let saveTimer: NodeJS.Timeout | null = null;
function saveNow() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}
const game = new Game(db, map, {
  now: () => Date.now(),
  token: () => randomBytes(24).toString('base64url'),
  hash: async (p) => { const salt = randomBytes(16); const h = await scrypt(p, salt, 32); return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`; },
  verify: async (p, stored) => {
    const [, s, h] = stored.split('$');
    const got = await scrypt(p, Buffer.from(s, 'hex'), 32);
    return timingSafeEqual(got, Buffer.from(h, 'hex'));
  },
  save: () => { if (!saveTimer) saveTimer = setTimeout(() => { saveTimer = null; saveNow(); }, 300); },
});
if (fresh) { game.seedBots(BOTS); saveNow(); console.log(`New world created with ${BOTS} computer-run nations.`); }

const app = express();
app.disable('x-powered-by');
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: '64kb' }));

app.get('/api/map', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.setHeader('ETag', map.version);
  if (req.headers['if-none-match'] === map.version) return res.status(304).end();
  res.send(mapJson);
});

// naive rate limit for auth endpoints
const hits = new Map<string, number[]>();
function limited(ip: string, max: number) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => t > now - 60000);
  list.push(now); hits.set(ip, list);
  return list.length > max;
}

app.post('/api/rpc/:method', async (req, res) => {
  const method = req.params.method;
  const token = req.cookies?.ob_session as string | undefined;
  if ((method === 'login' || method === 'signup') && limited(req.ip || 'x', 10)) return res.status(429).json({ error: 'Too many attempts. Wait a minute.' });
  try {
    const out = await game.call(method, token, req.body?.args);
    if ((method === 'login' || method === 'signup') && out?.token) {
      res.cookie('ob_session', out.token, { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 24 * 60, secure: req.secure });
      return res.json({ result: { me: out.me } });
    }
    if (method === 'logout') res.clearCookie('ob_session');
    res.json({ result: out ?? null });
  } catch (e) {
    if (e instanceof GameError) return res.status(400).json({ error: e.message });
    console.error(e);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  }
});

const dist = path.join(root, 'dist');
if (fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

setInterval(() => { try { if (game.maybeTick()) console.log(`Day ${db.world.day - 1} resolved.`); } catch (e) { console.error('tick failed', e); } }, 5000);
process.on('SIGINT', () => { saveNow(); process.exit(0); });
process.on('SIGTERM', () => { saveNow(); process.exit(0); });

app.listen(PORT, () => {
  console.log(`Oathbound server on http://localhost:${PORT}`);
  console.log(`Day ${db.world.day}. Next tick ${new Date(db.world.nextTickAt).toISOString()}`);
});
