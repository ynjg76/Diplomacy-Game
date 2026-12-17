// Name and lore generators. Each culture has its own sound so a region's name tells
// you where on Veyra you are.
import { pick, type Rng } from './rng.ts';

export interface Culture {
  id: string;
  name: string;
  homeland: string;
  feel: string;
  pigment: string; // default nation colour
  pre: string[];
  mid: string[];
  suf: string[];
  nations: string[]; // preset nation names
}

export const CULTURES: Culture[] = [
  { id: 'halvardi', name: 'Halvardi', homeland: 'Northern fjords', feel: 'Cold sea powers, fleet-minded', pigment: '#3f5f7d',
    pre: ['Hal', 'Skj', 'Vor', 'Ey', 'Brak', 'Tor', 'Sig', 'Ulf', 'Rann', 'Kjel'], mid: ['ve', 'a', 'ol', 'ing', 'e', 'ar', ''], suf: ['fjord', 'vik', 'holm', 'stad', 'nes', 'gard', 'by', 'sund'],
    nations: ['Halvardmark', 'The Skjold Thing', 'Eyrvik Jarldom', 'Torsund League'] },
  { id: 'ishmerai', name: 'Ishmerai', homeland: 'River deltas', feel: 'Old, rich river kingdoms', pigment: '#b38a2e',
    pre: ['Ish', 'Mer', 'Sa', 'Ne', 'Ha', 'Teph', 'Amu', 'Kha', 'Ser', 'Ib'], mid: ['ma', 'ra', 'e', 'i', 'ru', 'no', ''], suf: ['ai', 'et', 'ophis', 'umen', 'is', 'ahar', 'ennu', 'esh'],
    nations: ['Ishmerat', 'The Merophid Crown', 'Saheret', 'Kingdom of Nehru'] },
  { id: 'voskan', name: 'Voskan', homeland: 'Volcanic isles', feel: 'Small, hard-to-reach island states', pigment: '#8c3b2b',
    pre: ['Vos', 'Kar', 'Dra', 'Zel', 'Ostr', 'Gor', 'Vel', 'Krem', 'Brod', 'Tsar'], mid: ['o', 'a', 'e', 'ov', 'in', ''], suf: ['ka', 'grad', 'ovo', 'ets', 'ina', 'avar', 'osk', 'ice'],
    nations: ['Voskaria', 'The Ember Isles', 'Krem Ostrova', 'Dravetsk'] },
  { id: 'tarnish', name: 'Tarnish', homeland: 'High mountains', feel: 'Landlocked mountain lords', pigment: '#6b5a48',
    pre: ['Tarn', 'Ash', 'Kest', 'Ald', 'Bram', 'Cor', 'Duns', 'Hew', 'Mor', 'Wex'], mid: ['er', 'en', 'el', 'a', 'ing', ''], suf: ['ford', 'pass', 'crag', 'moor', 'dale', 'cairn', 'wick', 'ton'],
    nations: ['High Tarn', 'The Ashcrag Lords', 'Kestrel March', 'Duns Moorland'] },
  { id: 'orrin', name: 'Orrin', homeland: 'Merchant archipelago', feel: 'Merchant city-states', pigment: '#3d7a6e',
    pre: ['Orr', 'Lio', 'Cas', 'Pell', 'Ven', 'Mar', 'Sol', 'Tir', 'Ael', 'Quen'], mid: ['i', 'e', 'a', 'ol', 'ar', ''], suf: ['ino', 'essa', 'ora', 'anto', 'ezza', 'ia', 'eno', 'ara'],
    nations: ['Serene Orrin', 'Lionessa', 'The Casora Compact', 'Pellanto'] },
  { id: 'keshi', name: 'Keshi', homeland: 'Open steppe', feel: 'Open plains, fast legions', pigment: '#a0643a',
    pre: ['Kesh', 'Tem', 'Ugr', 'Bat', 'Ka', 'Ol', 'Sar', 'Ty', 'Jor', 'Nog'], mid: ['u', 'a', 'ur', 'ai', 'o', ''], suf: ['khan', 'tai', 'ul', 'gur', 'mak', 'tash', 'yrt', 'dai'],
    nations: ['The Kesh Horde', 'Temurtai', 'Ugrul Khanate', 'Sarytash'] },
  { id: 'velmoran', name: 'Velmoran', homeland: 'Deep forests', feel: 'Defensive forest cantons', pigment: '#55693a',
    pre: ['Vel', 'Mor', 'Ilth', 'Fen', 'Lor', 'Sy', 'Ael', 'Thal', 'Wyn', 'Ny'], mid: ['a', 'e', 'en', 'i', 'or', ''], suf: ['wen', 'mere', 'lin', 'dell', 'iel', 'wood', 'ath', 'ys'],
    nations: ['Velmor Cantons', 'Ilthwen', 'The Fenmere Wardens', 'Lorien Weald'] },
];
export const cultureById = (id: string) => CULTURES.find((c) => c.id === id)!;

export function baseName(r: Rng, culture: string) {
  const c = cultureById(culture);
  const s = pick(r, c.pre) + pick(r, c.mid) + pick(r, c.suf);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const terrainWord: Record<string, string[]> = {
  mountains: ['Peaks', 'Heights', 'Spine', 'Teeth'],
  hills: ['Downs', 'Rise', 'Hills', 'Tors'],
  forest: ['Wood', 'Weald', 'Shaw'],
  jungle: ['Tangle', 'Greenwall'],
  desert: ['Sands', 'Waste', 'Dunes'],
  steppe: ['Steppe', 'Reach', 'Plain'],
  tundra: ['Fell', 'Barrens'],
  marsh: ['Fen', 'Marsh', 'Mire'],
  plains: ['Fields', 'Vale', 'Lowlands'],
};

export function makeName(r: Rng, culture: string, terrain: string) {
  const b = baseName(r, culture);
  const roll = r();
  if (roll < 0.62) return b;
  const w = terrainWord[terrain] || terrainWord.plains;
  return r() < 0.5 ? `${b} ${pick(r, w)}` : `The ${b} ${pick(r, w)}`;
}

export function seaName(r: Rng, terrain: string) {
  const roots = ['Grey', 'Salt', 'Lantern', 'Whale', 'Cinder', 'Gull', 'Amber', 'Drowned', 'Mirror', 'Iron', 'Hollow', 'Tern', 'Copper', 'Kelp', 'Widow', 'Storm', 'Pearl', 'Rook', 'Ember', 'Silver', 'Thorn', 'Black', 'Bell', 'Moon', 'Oar', 'Seal', 'Coral', 'Fog', 'Ash', 'Crown'];
  const shallow = ['Sound', 'Bight', 'Gulf', 'Strait', 'Narrows', 'Shoals', 'Firth', 'Roads'];
  const deep = ['Deep', 'Reach', 'Expanse', 'Trench', 'Main', 'Waters', 'Abyss', 'Rollers'];
  const root = pick(r, roots);
  const kind = pick(r, terrain === 'deep' ? deep : shallow);
  return r() < 0.3 ? `${kind} of ${root}` : `The ${root} ${kind}`;
}

export function loreLine(r: Rng, terrain: string, holding: boolean) {
  const t: Record<string, string[]> = {
    deep: ['Charts here are mostly guesswork.', 'Sailors keep their voices low over this water.', 'The swell never quite settles.', 'Wrecks lie thick on the floor below.'],
    shallows: ['Pilots charge double to cross the bars.', 'Fishing fleets crowd these waters in spring.', 'At low tide you can see the old causeway.', 'Lighthouses mark every shoal.'],
    mountains: ['Snow sits on the passes nine months a year.', 'The old roads are cut into the cliff face.', 'Only goats and smugglers know every path.'],
    hills: ['Terraced vineyards climb every slope.', 'Watchtowers crown each hilltop.', 'Sheep outnumber people ten to one.'],
    forest: ['The trees here are older than any kingdom.', 'Charcoal burners live deep in the wood.', 'Roads vanish under the canopy.'],
    jungle: ['Rain falls every afternoon without fail.', 'Ruined temples hide under the vines.'],
    desert: ['Caravans travel by night between the wells.', 'Glass-sand dunes sing in the wind.'],
    steppe: ['Grass to the horizon, and horses on it.', 'Clan cairns mark the old grazing rights.'],
    tundra: ['Reindeer herders follow the thaw north.', 'The ground stays frozen a hand below the moss.'],
    marsh: ['Stilt villages stand above the reeds.', 'Eel-trappers know the only dry paths.'],
    plains: ['Barley fields run to the river.', 'Market towns sit a day’s ride apart.', 'Windmills turn along every ridge.'],
  };
  const line = pick(r, t[terrain] || t.plains);
  return holding ? `${line} ${pick(r, ['A walled city keeps the granaries here.', 'Its citadel feeds an army.', 'The town here pays tithes in grain and iron.'])}` : line;
}
