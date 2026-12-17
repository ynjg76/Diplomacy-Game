// Hand-drawn icon set: one pen weight (1.6), round caps, ink colour by default.
import type { Flag as FlagSpec } from '../../shared/game.ts';

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  const s = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true } as const;
  switch (name) {
    case 'legion': return <svg {...s}><g {...P}><path d="M12 3l6 3v5c0 4.5-2.7 8-6 10-3.3-2-6-5.5-6-10V6z" /><path d="M9 10h6M12 7v9" /></g></svg>;
    case 'fleet': return <svg {...s}><g {...P}><path d="M3 15h18l-2.5 4h-13z" /><path d="M12 15V3l6 9h-6M12 6l-5 7h5" /></g></svg>;
    case 'holding': return <svg {...s}><g {...P}><path d="M4 20V9l3 2V7l5-3 5 3v4l3-2v11z" /><path d="M10 20v-4h4v4" /></g></svg>;
    case 'hold': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" /></g></svg>;
    case 'move': return <svg {...s}><g {...P}><path d="M4 17c4-8 9-10 15-10" /><path d="M15 3l4 4-4 4" /></g></svg>;
    case 'support': return <svg {...s}><g {...P}><path d="M5 19l5-5M14 10l5-5" strokeDasharray="2 3" /><path d="M8 5h6l-3 5zM10 14l-5 5" /><circle cx="17" cy="17" r="3" /></g></svg>;
    case 'convoy': return <svg {...s}><g {...P}><path d="M3 16c3 2 6 2 9 0s6-2 9 0" /><path d="M7 12h10l-2 3H9z" /><path d="M12 12V5l4 5" /></g></svg>;
    case 'clock': return <svg {...s}><g {...P}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l3 2M9 2h6" /></g></svg>;
    case 'globe': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></g></svg>;
    case 'map': return <svg {...s}><g {...P}><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z" /><path d="M9 4v14M15 6v14" /></g></svg>;
    case 'chat': return <svg {...s}><g {...P}><path d="M4 5h16v10H9l-5 4z" /><path d="M8 9h8M8 12h5" /></g></svg>;
    case 'scroll': return <svg {...s}><g {...P}><path d="M6 4h11a3 3 0 010 6H8M6 4a2 2 0 00-2 2v12a2 2 0 002 2h11a2 2 0 002-2V10" /><path d="M8 14h7M8 17h5" /></g></svg>;
    case 'flag': return <svg {...s}><g {...P}><path d="M5 21V4M5 4h12l-3 4 3 4H5" /></g></svg>;
    case 'info': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></g></svg>;
    case 'plus': return <svg {...s}><g {...P}><path d="M12 5v14M5 12h14" /></g></svg>;
    case 'minus': return <svg {...s}><g {...P}><path d="M5 12h14" /></g></svg>;
    case 'chev-left': return <svg {...s}><g {...P}><path d="M15 5l-7 7 7 7" /></g></svg>;
    case 'chev-right': return <svg {...s}><g {...P}><path d="M9 5l7 7-7 7" /></g></svg>;
    case 'gear': return <svg {...s}><g {...P}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></g></svg>;
    case 'seal': return <svg {...s}><g {...P}><path d="M12 6l1.5 3.5L17 10l-2.6 2.4.7 3.6L12 14.3 8.9 16l.7-3.6L7 10l3.5-.5z" /></g></svg>;
    case 'home': return <svg {...s}><g {...P}><path d="M4 11l8-7 8 7v9H4z" /><path d="M10 20v-5h4v5" /></g></svg>;
    case 'history': return <svg {...s}><g {...P}><path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7L4 9" /><path d="M4 4v5h5M12 8v4l3 2" /></g></svg>;
    case 'book': return <svg {...s}><g {...P}><path d="M12 6c-2-1.5-5-2-8-1.5V19c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V4.5C17 4 14 4.5 12 6z" /><path d="M12 6v14.5" /></g></svg>;
    case 'x': return <svg {...s}><g {...P}><path d="M6 6l12 12M18 6L6 18" /></g></svg>;
    default: return null;
  }
}

export function Compass({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden>
      <g fill="none" stroke="#16202b" strokeWidth="0.8">
        <circle cx="50" cy="50" r="44" /><circle cx="50" cy="50" r="40" strokeDasharray="1 2.2" /><circle cx="50" cy="50" r="18" />
      </g>
      <g stroke="#16202b" strokeWidth="0.7">
        <path d="M50 6L56 44 50 50 44 44z" fill="#16202b" /><path d="M50 94L56 56 50 50 44 56z" fill="#ffffff" />
        <path d="M94 50L56 56 50 50 56 44z" fill="#ffffff" /><path d="M6 50L44 56 50 50 44 44z" fill="#16202b" />
        <path d="M78 22L54 46 50 50z M22 78L46 54 50 50z M22 22L46 46 50 50z M78 78L54 54 50 50z" fill="#c2933a" />
      </g>
      <text x="50" y="4.5" textAnchor="middle" fontFamily="Fraunces Variable, Georgia, serif" fontSize="7" fontWeight="700" fill="#16202b">N</text>
    </svg>
  );
}

export function Seal({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <path d="M20 2c3 0 4 2 7 2.5s4 3 5.5 5.5 3 4 2.5 7 1 4.5 0 7.5-3 3.5-4.5 6-4 2.5-7 3.5-4 2-7 1.5-4.5-1.5-7-3-4-3.5-5-6.5S1.5 22 2 19s2-4.5 3-7 3-3.5 5.5-5S16 2 20 2z" fill="#7a2e2a" />
      <circle cx="20" cy="20" r="11" fill="none" stroke="#4a1a17" strokeWidth="1.2" />
      <path d="M20 12l2 5.5 5.5.5-4.2 3.5 1.4 5.5L20 24l-4.7 3 1.4-5.5-4.2-3.5 5.5-.5z" fill="#4a1a17" />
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
  let div: React.ReactNode = null;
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
  return (
    <svg className={className} width={width} height={(width * 2) / 3} viewBox="0 0 60 40" style={{ display: 'block', flex: 'none' }} aria-hidden>
      <rect width="60" height="40" fill={f.field} />
      {div}
      {charge && (strokeOnly
        ? <path d={charge} fill={f.charge === 'sun' || f.charge === 'key' ? f.chargeColor : 'none'} stroke={f.chargeColor} strokeWidth="2.2" strokeLinecap="round" />
        : <path d={charge} fill={f.chargeColor} stroke="#16202b" strokeWidth="0.6" />)}
      <rect x="0.5" y="0.5" width="59" height="39" fill="none" stroke="#16202b" strokeWidth="1" />
    </svg>
  );
}
