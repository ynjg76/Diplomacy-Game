// Small engraved chart diagrams for the landing page and the manual. Land is buff with ink hatching
// and water-lined coasts; the sea is shoal tint. Paths with class "draw" trace themselves in when
// their container gets `.in`; elements with class "pop" appear once the line lands.
import { useId, type CSSProperties, type ReactNode } from 'react';

const D = { pathLength: 100 } as const;
const label: CSSProperties = { fontFamily: 'var(--serif)', fontStyle: 'italic', fontWeight: 500 };
const sans: CSSProperties = { fontFamily: 'var(--sans)', fontWeight: 700, fontStretch: '88%' };

/** Hatch and sea patterns, unique per diagram so many can share a page. */
function Defs({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={`${id}h`} width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">
        <path className="hatch" d="M0 0V3.4" />
      </pattern>
      <pattern id={`${id}s`} width="200" height="5" patternUnits="userSpaceOnUse">
        <path className="sealine" d="M0 2.5H200" />
      </pattern>
    </defs>
  );
}

/** A landmass: water-lines outside the coast, buff fill, hatching, an inked coastline. */
function Land({ d, id }: { d: string; id: string }) {
  return (
    <g className="landmass">
      <path className="wl wl3" d={d} />
      <path className="wl wl2" d={d} />
      <path className="wl wl1" d={d} />
      <path className="land" d={d} />
      <path d={d} fill={`url(#${id}h)`} />
      <path className="coast" d={d} />
    </g>
  );
}
function Sea({ id, w, h }: { id: string; w: number; h: number }) {
  return (<><rect className="sea" width={w} height={h} /><rect width={w} height={h} fill={`url(#${id}s)`} /></>);
}
function Unit({ x, y, kind = 'L', enemy, r = 11 }: { x: number; y: number; kind?: 'L' | 'F'; enemy?: boolean; r?: number }) {
  return (
    <g className={enemy ? 'u enemy' : 'u'}>
      <circle className="u-body" cx={x} cy={y} r={r} />
      <circle className="u-inner" cx={x} cy={y} r={r - 2.6} />
      <text x={x} y={y + r * 0.36} textAnchor="middle" fontSize={r * 0.95} style={sans}>{kind}</text>
    </g>
  );
}
/** An engraved arrowhead: a narrow notched barb. */
const Head = ({ x, y, a, red, s = 1 }: { x: number; y: number; a: number; red?: boolean; s?: number }) => (
  <g transform={`translate(${x} ${y}) rotate(${a}) scale(${s})`}><path className={`head pop${red ? ' red' : ''}`} d="M1 0L-11 -5.2L-7.6 0L-11 5.2Z" /></g>
);
const City = ({ x, y }: { x: number; y: number }) => (
  <g className="city"><circle cx={x} cy={y} r="4.6" /><circle cx={x} cy={y} r="1.5" className="dotc" /></g>
);
const Soundings = ({ pts }: { pts: [number, number, string][] }) => (
  <g className="sounding" aria-hidden>{pts.map(([x, y, t], i) => <text key={i} x={x} y={y} style={label} fontSize="7">{t}</text>)}</g>
);

function Frame({ w, h, children }: { w: number; h: number; children: ReactNode }) {
  return <svg className="diagram" viewBox={`0 0 ${w} ${h}`} aria-hidden>{children}</svg>;
}

export function OrderDiagram({ kind }: { kind: 'hold' | 'move' | 'support' | 'convoy' }) {
  const id = 'dg' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Frame w={200} h={130}>
      <Defs id={id} />
      <Sea id={id} w={200} h={130} />
      {kind === 'hold' && (<>
        <Land id={id} d="M40 28c22-14 52-10 70-16 22-6 44 2 56 16 14 16 10 34 18 50 6 16-8 30-28 34-24 6-46-2-70 4-24 5-50-2-60-20-8-16 2-28-4-42-4-12 6-20 18-26z" />
        <g className="ring pop"><circle cx="100" cy="66" r="25" /><circle cx="100" cy="66" r="21.5" className="thin" />
          <path d="M100 37v6M100 89v6M71 66h6M123 66h6" /></g>
        <Unit x={100} y={66} />
        <Soundings pts={[[14, 18, '14'], [182, 16, '22'], [10, 118, '9'], [186, 122, '17']]} />
      </>)}
      {kind === 'move' && (<>
        <Land id={id} d="M12 34c18-16 44-10 62-18 20-8 38 4 58 0 22-4 44-4 56 12 8 12-2 26 4 40 6 16 0 30-16 36-22 8-44-2-66 4-22 6-44 6-64-2-18-8-28-22-26-40 1-12-12-20-8-32z" />
        <path className="border" d="M101 14c-6 14 6 24-2 38-6 12 8 22 0 36-6 12 4 20 2 30" />
        <path className="path draw" {...D} d="M64 62C88 38 120 38 140 56" />
        <Head x={145} y={61} a={44} />
        <Unit x={52} y={70} />
      </>)}
      {kind === 'support' && (<>
        <Land id={id} d="M8 20c14-12 34-8 52-12 22-4 40 6 62 2 22-4 46-4 62 6 10 8 6 22 8 36 2 16 6 30-2 44-8 12-24 18-42 18-22 0-42-4-64 0-22 4-44 6-62-2-14-6-18-20-16-36 2-14-8-24-6-36 1-10 1-16 8-20z" />
        <path className="border" d="M102 8c-6 16 6 30-2 48-6 16 6 30 0 46-4 10 2 16 0 22" />
        <path className="border" d="M8 66c18-6 30 4 48-2 16-6 30 4 46-2" />
        <path className="path draw" {...D} d="M62 96C96 100 118 90 132 76" />
        <Head x={137} y={71} a={-42} />
        <path className="path dash draw" d="M60 38C92 36 114 46 126 60" />
        <Unit x={152} y={62} enemy />
        <Unit x={46} y={38} />
        <Unit x={46} y={96} />
      </>)}
      {kind === 'convoy' && (<>
        <Land id={id} d="M-8 10c20-2 36 2 46 12 10 10 2 22 10 34 8 14-2 26 0 40 2 12-4 24-12 34H-8z" />
        <Land id={id} d="M208 6c-22 0-36 6-44 18-8 12 2 24-6 36-8 14 2 28-2 42-2 10 6 20 14 28h38z" />
        <text className="seaname" x="132" y="118" textAnchor="middle" style={label} fontSize="9" letterSpacing="2">the Narrows</text>
        <path className="path draw" {...D} d="M36 68Q100 106 160 58" />
        <Head x={165} y={54.4} a={-37} />
        <Unit x={100} y={84} kind="F" />
        <Unit x={24} y={64} />
        <Soundings pts={[[70, 24, '12'], [128, 22, '18'], [96, 44, '23'], [66, 112, '7']]} />
      </>)}
    </Frame>
  );
}

export function StepArt({ step }: { step: 'found' | 'talk' | 'order' | 'resolve' }) {
  const id = 'sa' + useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Frame w={320} h={200}>
      <Defs id={id} />
      <Sea id={id} w={320} h={200} />
      {step === 'found' && (<>
        <Land id={id} d="M-10 -10h196c-10 22 6 38-4 60-10 22 16 36 4 62-10 24 12 46-2 90H-10z" />
        <Land id={id} d="M240 122c18-12 44-10 56 4 8 16-6 34-26 36-22 2-40-6-42-20 0-10 4-14 12-20z" />
        <path className="border dash draw" d="M40 34C70 24 120 30 156 52c18 24 10 58-6 86-20 24-62 28-94 14-24-16-34-48-26-78 2-10 6-16 10-22z" />
        <City x={70} y={60} /><City x={120} y={140} /><City x={150} y={86} />
        <g className="pop">
          <path className="pole" d="M150 86V36" />
          <path className="pennant" d="M150 36h34l-7 8 7 8h-34z" />
        </g>
        <text className="seaname" x="258" y="64" textAnchor="middle" style={label} fontSize="12" letterSpacing="3">Western Main</text>
        <Soundings pts={[[226, 30, '31'], [292, 38, '27'], [214, 96, '18'], [300, 92, '24'], [218, 180, '12'], [304, 186, '15']]} />
      </>)}
      {step === 'talk' && (<>
        <Land id={id} d="M-10 -10h92c10 24-6 44 6 66 12 20-4 40 6 62 8 18-2 40 4 82H-10z" />
        <Land id={id} d="M330 -10H240c-8 26 8 42-2 66-10 22 6 42-4 64-8 20 4 42-2 80h98z" />
        <g><path className="pole" d="M44 156V58" /><path className="pennant" d="M44 58h32l-7 8 7 8H44z" /></g>
        <g><path className="pole" d="M276 156V58" /><path className="pennant red" d="M276 58h-32l7 8-7 8h32z" /></g>
        <path className="path dash course draw" d="M96 82C140 66 180 66 226 84" />
        <path className="path dash course draw" d="M226 132C180 150 140 150 96 132" />
        <g className="pop missive" style={{ transitionDelay: '0.5s' }}>
          <rect x="138" y="56" width="44" height="30" /><path d="M144 64h32M144 70h26M144 76h20" className="ruled" />
          <circle cx="176" cy="82" r="5" className="wax" />
        </g>
        <g className="pop missive" style={{ transitionDelay: '1s' }}>
          <rect x="138" y="124" width="44" height="30" /><path d="M144 132h32M144 138h22M144 144h28" className="ruled" />
          <circle cx="144" cy="150" r="5" className="wax" />
        </g>
        <text className="seaname" x="160" y="186" textAnchor="middle" style={label} fontSize="11" letterSpacing="2.5">the Sound</text>
      </>)}
      {step === 'order' && (<>
        <Land id={id} d="M18 44c30-22 76-18 110-22 32-4 70 2 104-6 32-6 66 6 76 26 8 20-4 42 2 64 6 24-2 48-24 58-34 12-70 4-104 8-36 4-70 10-106 2-30-6-48-26-46-54 1-24-24-46-12-76z" />
        <path className="border" d="M170 22c-8 22 8 38-2 60-8 20 8 40-2 62-4 12 2 22 0 32" />
        <path className="path draw" {...D} d="M106 112C150 74 196 72 226 98" />
        <Head x={231} y={103} a={42} s={1.15} />
        <Unit x={92} y={118} r={15} />
        <g className="pop stamp" style={{ transitionDelay: '1.5s' }}>
          <circle cx="266" cy="44" r="19" className="wax" />
          <circle cx="266" cy="44" r="13.5" className="wax-ring" />
          <path d="M266 34l2.4 7.6 7.6 2.4-7.6 2.4-2.4 7.6-2.4-7.6-7.6-2.4 7.6-2.4z" className="wax-star" />
        </g>
      </>)}
      {step === 'resolve' && (<>
        <Land id={id} d="M-10 -10h96c6 18-8 30-22 38-18 10-30 26-74 22z" />
        <Land id={id} d="M330 -10h-96c-6 18 8 30 22 38 18 10 30 26 74 22z" />
        <Land id={id} d="M-10 210h96c6-18-8-30-22-38-18-10-30-26-74-22z" />
        <Land id={id} d="M330 210h-96c-6-18 8-30 22-38 18-10 30-26 74-22z" />
        <g className="dial">
          <circle cx="160" cy="100" r="58" className="face" />
          <circle cx="160" cy="100" r="53" className="thin" />
          {Array.from({ length: 60 }, (_, i) => {
            const a = (i / 60) * Math.PI * 2, r1 = i % 5 ? 49.5 : 45;
            return <path key={i} d={`M${(160 + Math.sin(a) * 53).toFixed(1)} ${(100 - Math.cos(a) * 53).toFixed(1)}L${(160 + Math.sin(a) * r1).toFixed(1)} ${(100 - Math.cos(a) * r1).toFixed(1)}`} className={i % 5 ? 'tick' : 'tick big'} />;
          })}
          <path d="M160 100V62" className="hand" />
          <path className="hand draw" {...D} d="M160 100L132 116" />
          <circle cx="160" cy="100" r="3.4" className="hub" />
        </g>
        <path className="path draw" {...D} d="M40 34Q70 54 96 70" />
        <path className="path red draw" {...D} d="M280 34Q250 54 224 70" />
        <path className="path red draw" {...D} d="M40 166Q70 146 96 130" />
        <path className="path draw" {...D} d="M280 166Q250 146 224 130" />
        <Head x={100} y={73} a={36} /><Head x={220} y={73} a={144} red /><Head x={100} y={127} a={-36} red /><Head x={220} y={127} a={-144} />
        <Unit x={30} y={28} r={9} /><Unit x={290} y={28} r={9} enemy /><Unit x={30} y={172} r={9} enemy /><Unit x={290} y={172} r={9} />
      </>)}
    </Frame>
  );
}
