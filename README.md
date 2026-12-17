# Oathbound

A browser strategy game of negotiation and simultaneous orders, set on **Veyra**, an invented planet you can spin in 3D.
Everyone plays in **one persistent shared world**. Players found a nation, talk with their neighbours, write secret orders,
and once a day every order on the planet resolves at the same moment. No dice.

This is a working prototype of the plan in the project's plan doc. "Oathbound" and "Veyra" are placeholder names.

## Run it locally

You need **Node.js 22.6 or newer** (`node -v`).

```bash
npm install
npm run build      # builds the website into dist/
npm start          # serves game + website on http://localhost:8787
```

Open <http://localhost:8787>, click **Join the world**, create an account and found a nation.
The **first account** created on a new world becomes its admin.

For development with hot reload (website on :5173, API on :8787):

```bash
npm run dev
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm test` | Rules engine tests (Vitest) |
| `npm run typecheck` | TypeScript check of everything |
| `npm run build:demo` | Single-file offline demo in `dist-demo/index.html` (the whole game runs in the browser, saved in localStorage) |

### Testing the daily tick

Orders resolve once a day at **20:00 UTC** by default. To test without waiting:

- In the game, open the gear menu (top right) and press **Resolve day N now**. By default anyone can do this (`OPEN_TICK=1`); set `OPEN_TICK=0` to limit it to the admin.
- Or run a fast test world: `TICK_EVERY_MINUTES=5 npm start`.
- The admin can also change the schedule from the gear menu.

### Settings (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `8787` | HTTP port |
| `TICK_UTC` | `20:00` | Daily tick time in UTC |
| `TICK_EVERY_MINUTES` | `0` | If above 0, tick every N minutes instead (test worlds) |
| `OPEN_TICK` | `1` | `1` lets any player use "Resolve now"; `0` admin only |
| `BOTS` | `16` | Computer-run nations seeded into a brand-new world |
| `MAP_SEED` | `7031` | Planet seed. Changing it needs a fresh world |
| `DATA_DIR` | `./data` | Where `world.json` is kept |

To start the world over, stop the server and delete `data/world.json`.

## What works

- **Landing page** with the live globe showing today's real borders and units, a countdown to the tick, live counts and the latest chronicle headlines.
- **Accounts**: sign up, log in, log out (scrypt-hashed passwords, httpOnly session cookie, rate-limited).
- **Found a nation**: seven cultures, starting spots offered in your culture's homeland and kept away from other nations, preset or custom name, motto, colour, and a flag built from heraldic parts (division, tinctures, charge).
- **The planet**: about 2,200 regions generated from a seed (land, sea, coasts, ice caps, terrain, ~190 holdings, five continents plus isles, seven culture homelands), with generated names and lore lines. Borders are domain-warped so coasts look natural.
- **3D globe and flat atlas map** (press F): painted atlas texture with hatched mountains, stippled forests and coastal contour lines; watercolour territory washes; ink borders; region labels that appear as you zoom; carved-token units; order arrows; soft day–night terminator.
- **Orders, two clicks**: click your unit, click a glowing target. Radial menu for Hold / Move / Support / Convoy; drag a unit onto a neighbour to move; keyboard (Tab next unit, H M S C, Z undo, Esc, F, Space to seal). Orders save automatically and are re-validated on the server.
- **Rules engine**: deterministic adjudication with supports, support cutting, head-to-head battles, circular movement, convoys (multi-fleet chains, disruption), self-dislodgement protection, and convoy-paradox backup rule. 18 tests.
- **Daily tick** for the whole world: retreats resolved in the same tick (your standing preference, else toward home), holdings change hands, Muster Day every 7th day (build queue at home holdings or automatic; excess units disbanded farthest from home), fallen nations, dormancy after 7 days without orders (land becomes free cities), 14-day newcomer protection.
- **Free cities**: every unowned holding starts with a strength-1 garrison that must be beaten with a supported attack.
- **Computer-run nations** keep the world moving while it fills up.
- **Diplomacy**: world channel, continent channels, direct messages, coalitions (found, invite, accept, leave publicly) with their own chat.
- **History tab** with each day's battle report and a **replay** that animates the day's moves on the map. **Chronicle** page, **nation pages** (holdings over time, conquests and losses), **rules** page.
- Design: parchment and ink palette, Fraunces / Source Sans 3 / IBM Plex Mono bundled locally, hand-drawn SVG icon set, wax-seal "orders sealed" toggle.

## Defaults I chose (change any of them)

- **Stack**: a single TypeScript package (Vite + React + three.js, Express) instead of Next.js + Supabase, so it runs locally with one command and no accounts. All game logic lives in `src/shared/` as plain functions over a JSON world, so moving storage to Postgres/Supabase later only touches the server.
- **Storage**: the server keeps the world in `data/world.json` (written atomically). Fine for a prototype and a few hundred players; swap for a database before launch.
- **World size**: about 2,200 regions with ~190 holdings, room for roughly 50–60 nations of 3 holdings each. The plan's 5,000-region world needs the staged opening and tiled map data.
- **Bots**: 16 computer-run nations so the world isn't empty. They are not protected and fair game for newcomers' neighbours after protection.
- **Retreat default**: the empty neighbour closest to home; two units retreating into the same region both disband.
- **Fleets on coasts** can move coast-to-coast only along a shared sea. Legions move into non-adjacent coasts only by convoy.
- **Ownership**: any land region you stand on with any unit becomes yours; only holdings count for musters.
- **"Resolve now"** is open to all players by default for testing.

## Not built yet

- Email (verification, password reset, daily results, reminders) and Google / Discord sign-in: need a mail service and OAuth apps.
- Eras and rankings, pacts, the tutorial world, sound, browser notifications.
- Levels of detail / tiled map for 5,000+ regions, staged opening of new coasts.
- Moderation tools (report, mute), and a real database.
- Phone layout works but is basic.

## Code map

```
src/shared/   mapgen.ts (planet), names.ts (cultures, names, lore), engine.ts (adjudicator),
              rules.ts (legal orders), game.ts (accounts, world, tick, chat), bots.ts
src/server/   index.ts (Express API, scheduler, persistence)
src/client/   main.tsx, state.tsx, api.ts, demo.ts (in-browser backend),
              globe/ (three.js globe + painted texture), pages/, components/
test/         engine tests
```
