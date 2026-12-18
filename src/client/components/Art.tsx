// Hand-drawn icon set: one pen weight (1.6), round caps, ink colour by default.
// Compass, Seal and Flag are the chart's engraved furniture: ink lines on paper, no gradients.
import type { ReactNode } from 'react';
import type { Flag as FlagSpec } from '../../shared/game.ts';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const s = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  switch (name) {
    case 'legion': return <svg {...s}><g {...P}><rect x="4" y="4" width="16" height="16" rx="1" /><path d="M8 8l8 8M16 8l-8 8M7 11l2-2M15 9l2 2" /></g></svg>;
    case 'fleet': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="9" /><path d="M12 7v10M9.5 9h5M7.5 13.5c.8 2 2.4 3.5 4.5 3.5s3.7-1.5 4.5-3.5" /><circle cx="12" cy="6.6" r="1.1" /></g></svg>;
    case 'holding': return <svg {...s}><g {...P}><path d="M4 20.5V9.5h3v2h2.5V6.5L12 4l2.5 2.5v5H17v-2h3v11z" /><path d="M10.2 20.5v-3.6a1.8 1.8 0 013.6 0v3.6M3 20.5h18" /></g></svg>;
    case 'hold': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="7.5" /><circle cx="12" cy="12" r="2.6" /><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4" /></g></svg>;
    case 'move': return <svg {...s}><g {...P}><path d="M4 18.5c3.2-6.8 7.8-10.2 15-10.6" /><path d="M14.6 4.2l4.6 3.7-3.8 4.6" /></g></svg>;
    case 'support': return <svg {...s}><g {...P}><path d="M4 19.5L18.5 5" /><path d="M12.2 5h6.3v6.3" /><path d="M6.7 6.9c1.1 2.4 2.5 4.1 4.5 5.4" strokeDasharray="0.1 2.8" /><circle cx="5.2" cy="5.2" r="1.7" /></g></svg>;
    case 'convoy': return <svg {...s}><g {...P}><path d="M2.5 19c2.4 1.6 4.8 1.6 7.2 0s4.8-1.6 7.2 0 3.6 1.2 4.6.6" /><path d="M6 14h12l-2.2 3H8.2z" /><path d="M12 14V4.5l4.5 6.5H12" /></g></svg>;
    case 'clock': return <svg {...s}><g {...P}><circle cx="12" cy="13" r="8" /><path d="M12 8.5V13l3 2M9.5 2.5h5M12 2.5V5" /></g></svg>;
    case 'globe': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="9" /><path d="M3.5 9h17M3.5 15h17M12 3c3.2 3.2 3.2 14.8 0 18M12 3c-3.2 3.2-3.2 14.8 0 18" /></g></svg>;
    case 'map': return <svg {...s}><g {...P}><path d="M3 6.2l6-2.2 6 2.2 6-2.2v13.8L15 20l-6-2.2-6 2.2z" /><path d="M9 4v13.8M15 6.2V20" /></g></svg>;
    case 'chat': return <svg {...s}><g {...P}><path d="M4 5h16v10.5H10l-4.5 3.8v-3.8H4z" /><path d="M8 9h8M8 12h5" /></g></svg>;
    case 'scroll': return <svg {...s}><g {...P}><path d="M7 4h10.5a2.5 2.5 0 010 5H15M7 4a2.5 2.5 0 00-2.5 2.5V8H7M7 4a2.5 2.5 0 012.5 2.5V18a2.5 2.5 0 01-2.5 2.5h10a2.5 2.5 0 002.5-2.5V9" /><path d="M12 13h4.5M12 16h3" /></g></svg>;
    case 'flag': return <svg {...s}><g {...P}><path d="M5.5 21.5V3.5" /><path d="M5.5 4.5h12.5l-3 4 3 4H5.5" /></g></svg>;
    case 'info': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.6v.2" /></g></svg>;
    case 'plus': return <svg {...s}><g {...P}><path d="M12 5v14M5 12h14" /></g></svg>;
    case 'minus': return <svg {...s}><g {...P}><path d="M5 12h14" /></g></svg>;
    case 'chev-left': return <svg {...s}><g {...P}><path d="M14.5 5.5L8 12l6.5 6.5" /></g></svg>;
    case 'chev-right': return <svg {...s}><g {...P}><path d="M9.5 5.5L16 12l-6.5 6.5" /></g></svg>;
    case 'gear': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="3" /><path d="M10.6 3h2.8l.5 2.4 1.7.7 2-1.4 2 2-1.4 2 .7 1.7 2.4.5v2.8l-2.4.5-.7 1.7 1.4 2-2 2-2-1.4-1.7.7-.5 2.4h-2.8l-.5-2.4-1.7-.7-2 1.4-2-2 1.4-2-.7-1.7L3 13.4v-2.8l2.4-.5.7-1.7-1.4-2 2-2 2 1.4 1.7-.7z" /></g></svg>;
    case 'seal': return <svg {...s}><g {...P}><path d="M12 3.2c1.6 0 2.2 1 3.6 1.3 1.5.4 2.6 1.1 3.2 2.5.6 1.3 1.9 2.2 1.8 3.8-.1 1.5.5 2.6-.2 4-.6 1.3-.8 2.6-2.1 3.4-1.3.9-2.1 2-3.7 2.1-1.5.1-2.4.9-3.9.4-1.5-.5-2.8-.4-3.8-1.6-1-1.1-2.4-1.6-2.8-3.1C3.7 14.5 3 13.4 3.4 12c.3-1.5.1-2.7 1.1-3.8 1-1.2 1.4-2.5 2.9-3.1C8.8 4.5 10.4 3.2 12 3.2z" /><circle cx="12" cy="12" r="4.6" /><path d="M12 9.6l.8 1.6 1.6.8-1.6.8-.8 1.6-.8-1.6-1.6-.8 1.6-.8z" /></g></svg>;
    case 'home': return <svg {...s}><g {...P}><path d="M3.5 11.5L12 4l8.5 7.5" /><path d="M5.5 10v10h13V10" /><path d="M10 20v-5.2h4V20" /></g></svg>;
    case 'history': return <svg {...s}><g {...P}><path d="M4.4 13.5A7.8 7.8 0 1012 4.2a7.8 7.8 0 00-6.1 2.9" /><path d="M5.4 3.6v3.8h3.8M12 8v4.2l3 1.8" /></g></svg>;
    case 'book': return <svg {...s}><g {...P}><path d="M12 6.2C10 4.8 7 4.3 3.5 4.7v14c3.5-.4 6.5.1 8.5 1.5 2-1.4 5-1.9 8.5-1.5v-14C17 4.3 14 4.8 12 6.2z" /><path d="M12 6.2v14" /></g></svg>;
    case 'x': return <svg {...s}><g {...P}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></g></svg>;
    default: return null;
  }
}

/* ---------- compass rose ----------
   A sixteen-point rose as engraved on a printed chart: every point is split along its axis into an
   inked half and a paper half, inside a ring of degree graduations. Ink is currentColor. */
const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
const at = (r: number, deg: number, c = 60) => `${(c + Math.cos(rad(deg)) * r).toFixed(2)} ${(c + Math.sin(rad(deg)) * r).toFixed(2)}`;
function Point({ deg, len, half }: { deg: number; len: number; half: number }) {
  const tip = at(len, deg), l = at(half, deg - 45), r = at(half, deg + 45);
  return (
    <g strokeLinejoin="round">
      <path d={`M${tip}L${l}L60 60z`} fill="currentColor" stroke="currentColor" strokeWidth="0.5" />
      <path d={`M${tip}L${r}L60 60z`} style={{ fill: 'var(--rose-paper, #fff)' }} stroke="currentColor" strokeWidth="0.6" />
    </g>
  );
}
export function Compass({ className }: { className?: string }) {
  const ticks: ReactNode[] = [];
  for (let a = 0; a < 360; a += 5) {
    const long = a % 30 === 0, mid = a % 10 === 0;
    ticks.push(<path key={a} d={`M${at(46, a)}L${at(long ? 41.5 : mid ? 43 : 44.2, a)}`} />);
  }
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden>
      <g fill="none" stroke="currentColor">
        <circle cx="60" cy="60" r="49" strokeWidth="0.5" />
        <circle cx="60" cy="60" r="46" strokeWidth="0.9" />
        <g strokeWidth="0.45">{ticks}</g>
        <circle cx="60" cy="60" r="38" strokeWidth="0.4" strokeDasharray="0.6 1.6" />
        <circle cx="60" cy="60" r="21" strokeWidth="0.45" />
      </g>
      {[22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((d) => <Point key={d} deg={d} len={30} half={5.2} />)}
      {[45, 135, 225, 315].map((d) => <Point key={d} deg={d} len={37} half={7} />)}
      {[0, 90, 180, 270].map((d) => <Point key={d} deg={d} len={d === 0 ? 50 : 45} half={8.6} />)}
      <circle cx="60" cy="60" r="3.2" style={{ fill: 'var(--rose-paper, #fff)' }} stroke="currentColor" strokeWidth="0.6" />
      <circle cx="60" cy="60" r="1.1" fill="currentColor" />
      <path d="M60 2.6l2.8 4.6H57.2z" fill="currentColor" />
      <text x="60" y="118.6" textAnchor="middle" style={{ font: 'italic 600 8px var(--serif, serif)' }} fill="currentColor">S</text>
      <text x="117.2" y="62.8" textAnchor="middle" style={{ font: 'italic 600 8px var(--serif, serif)' }} fill="currentColor">E</text>
      <text x="2.8" y="62.8" textAnchor="middle" style={{ font: 'italic 600 8px var(--serif, serif)' }} fill="currentColor">W</text>
    </svg>
  );
}

/* ---------- wax seal ----------
   A pressed blob of oxblood wax: an uneven puddle with a raised rim, a struck ring of beads and a
   compass star in the middle. Light comes from the upper left, so the rim is lit there. */
const WAX = 'M20 1.6c2.4 0 3.4 1.5 5.6 1.9 2.4.4 4.3 1.2 5.6 3.2 1.1 1.7 3.1 2.6 3.6 4.9.5 2.1 2.2 3.4 1.9 5.8-.3 2 .8 3.6.1 5.8-.7 2.1-.6 3.9-2.2 5.4-1.5 1.4-2 3.3-4.1 4.1-2 .8-3.2 2.4-5.6 2.5-2.1.1-3.4 1.3-5.6.8-2.2-.5-4-.1-5.7-1.7-1.6-1.4-3.6-2-4.4-4.2-.8-2-2.6-3.1-2.6-5.5 0-2-1.4-3.4-.9-5.6.5-2.1.1-3.9 1.5-5.6 1.3-1.6 1.7-3.6 3.6-4.6C11.6 3.8 13 2.2 15.3 1.9c1.8-.2 2.7-.3 4.7-.3z';
export function Seal({ size = 40 }: { size?: number }) {
  const beads = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    return <circle key={i} cx={(20 + Math.cos(a) * 9.6).toFixed(2)} cy={(20 + Math.sin(a) * 9.6).toFixed(2)} r="0.6" fill="#5e1d1a" />;
  });
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d={WAX} fill="#5e1d1a" />
      <path d={WAX} fill="#8c2f2b" transform="translate(0.25 0.2) scale(0.965)" />
      <circle cx="20" cy="20" r="12.6" fill="#a2413a" />
      <circle cx="20.5" cy="20.6" r="11.6" fill="#76241f" />
      <circle cx="20" cy="20" r="11.2" fill="#8c2f2b" />
      <path d="M9.6 15.4A11.6 11.6 0 0124.6 8.8" fill="none" stroke="#c4675d" strokeWidth="1.1" strokeLinecap="round" />
      {beads}
      <path d="M20 11.6l1.7 6.7 6.7 1.7-6.7 1.7-1.7 6.7-1.7-6.7-6.7-1.7 6.7-1.7z" fill="#d88a7f" stroke="#5e1d1a" strokeWidth="0.5" strokeLinejoin="round" />
      <path d="M20 11.6l1.7 6.7L20 20zM28.4 20l-6.7 1.7L20 20zM20 28.4l-1.7-6.7L20 20zM11.6 20l6.7-1.7L20 20z" fill="#6a211d" />
      <circle cx="20" cy="20" r="1.1" fill="#5e1d1a" />
    </svg>
  );
}

const CHARGES: Record<string, string> = {
  star: 'M30 9l3.5 7.6 8.3.9-6.2 5.6 1.8 8.2L30 27l-7.4 4.3 1.8-8.2-6.2-5.6 8.3-.9z',
  tower: 'M22 32V16h3v3h3v-3h4v3h3v-3h3v16zM28 32v-6h4v6z',
  ship: 'M18 25h24l-4 6H22zM30 25V9l9 13h-9M30 13l-7 9h7',
  crown: 'M19 28l-2-14 7 6 6-10 6 10 7-6-2 14z',
  sun: 'M30 13a7 7 0 110 14 7 7 0 010-14zM30 5v5M30 30v5M17 20h5M38 20h5M21 11l3 3M36 26l3 3M21 29l3-3M36 14l3-3',
  key: 'M24 20a5 5 0 1110 0 5 5 0 01-10 0zM34 20h10v4M40 20v4',
  wheat: 'M30 33V10M30 14l-5-4M30 14l5-4M30 20l-5-4M30 20l5-4M30 26l-5-4M30 26l5-4',
  moon: 'M34 9a11 11 0 100 22 9 9 0 010-22z',
  mountain: 'M15 31l10-16 5 7 4-5 11 14z',
};

export function Flag({ flag, width = 36, className }: { flag: FlagSpec; width?: number; className?: string }) {
  const f = flag;
  const second = f.second;
  let div: ReactNode = null;
  switch (f.division) {
    case 'per-pale': div = <rect x="30" y="0" width="30" height="40" fill={second} />; break;
    case 'per-fess': div = <rect x="0" y="20" width="60" height="20" fill={second} />; break;
    case 'per-bend': div = <path d="M0 0L60 40H0z" fill={second} />; break;
    case 'quarterly': div = <><rect x="30" y="0" width="30" height="20" fill={second} /><rect x="0" y="20" width="30" height="20" fill={second} /></>; break;
    case 'chevron': div = <path d="M0 40L30 16 60 40V30L30 6 0 30z" fill={second} />; break;
    case 'cross': div = <path d="M24 0h12v14h24v12H36v14H24V26H0V14h24z" fill={second} />; break;
    case 'saltire': div = <path d="M0 0h8l22 15L52 0h8v5L38 20l22 15v5h-8L30 25 8 40H0v-5l22-15L0 5z" fill={second} />; break;
    case 'fess': div = <rect x="0" y="14" width="60" height="12" fill={second} />; break;
    case 'pale': div = <rect x="22" y="0" width="16" height="40" fill={second} />; break;
  }
  const charge = CHARGES[f.charge];
  const strokeOnly = f.charge === 'sun' || f.charge === 'wheat' || f.charge === 'key';
  // big flags get the full chart neatline (ink, paper gap, ink); small ones a single hairline
  const fine = width >= 72;
  return (
    <svg className={className} width={width} height={(width * 2) / 3} viewBox="0 0 60 40" style={{ display: 'block', flex: 'none' }} aria-hidden>
      <rect width="60" height="40" fill={f.field} />
      {div}
      {charge && (strokeOnly
        ? <path d={charge} fill={f.charge === 'sun' || f.charge === 'key' ? f.chargeColor : 'none'} stroke={f.chargeColor} strokeWidth="2.2" strokeLinecap="round" />
        : <path d={charge} fill={f.chargeColor} stroke="#1a1c1e" strokeWidth="0.6" strokeLinejoin="round" />)}
      {fine ? (<>
        <rect x="1.6" y="1.6" width="56.8" height="36.8" fill="none" stroke="#1a1c1e" strokeWidth="0.35" opacity="0.7" />
        <rect x="0.95" y="0.95" width="58.1" height="38.1" fill="none" stroke="#fff" strokeWidth="0.6" opacity="0.55" />
        <rect x="0.3" y="0.3" width="59.4" height="39.4" fill="none" stroke="#1a1c1e" strokeWidth="0.6" />
      </>) : (<>
        <rect x="1.4" y="1.4" width="57.2" height="37.2" fill="none" stroke="#fff" strokeWidth="0.8" opacity="0.35" />
        <rect x="0.5" y="0.5" width="59" height="39" fill="none" stroke="#1a1c1e" strokeWidth="1" />
      </>)}
    </svg>
  );
}
