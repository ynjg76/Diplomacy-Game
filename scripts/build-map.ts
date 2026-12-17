// Pre-generates the planet so neither the Edge Function nor the hosted site has to run the
// (slow, ~3 s) generator: writes src/client/public/map.json (served with the site, and fetched by the Edge Function).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateMap } from '../src/shared/mapgen.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const seed = Number(process.env.MAP_SEED || 7031);
const json = JSON.stringify(generateMap(seed).map);
for (const dir of ['src/client/public']) {
  fs.mkdirSync(path.join(root, dir), { recursive: true });
  fs.writeFileSync(path.join(root, dir, 'map.json'), json);
}
console.log(`map.json written for seed ${seed} (${Math.round(json.length / 1024)} KB)`);
