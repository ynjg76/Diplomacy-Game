// Small map diagrams for the landing page. Paths with class "draw" trace themselves in when
// their container gets `.in`; elements with class "pop" appear once the line lands.
const D = { pathLength: 100 } as const;

function Unit({ x, y, kind = 'L', enemy }: { x: number; y: number; kind?: 'L' | 'F'; enemy?: boolean }) {
  return (
    <g>
      <circle className={enemy ? 'enemy' : 'unit'} cx={x} cy={y} r={11} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize="11" fontFamily="Fraunces Variable, Georgia, serif" fontWeight="600" fill={enemy ? '#8c2f2b' : '#16202b'}>{kind}</text>
    </g>
  );
}
const Head = ({ x, y, a, red }: { x: number; y: number; a: number; red?: boolean }) => (
  <path className="head pop" d="M0 0L-11 -6L-11 6Z" transform={`translate(${x} ${y}) rotate(${a})`} style={red ? { fill: '#8c2f2b' } : undefined} />
);

export function OrderDiagram({ kind }: { kind: 'hold' | 'move' | 'support' | 'convoy' }) {
  return (
    <svg className="diagram" viewBox="0 0 200 130" aria-hidden>
      {kind === 'hold' && (<>
        <path className="land" d="M36 24C78 8 128 10 166 28c20 22 22 52 2 76-40 20-96 22-136 2C14 82 14 46 36 24z" />
        <circle className="ring pop" cx="100" cy="65" r="24" />
        <Unit x={100} y={65} />
      </>)}
      {kind === 'move' && (<>
        <path className="land" d="M8 30c30-18 62-14 88-4l4 82c-30 12-64 12-92-2z" />
        <path className="land" d="M104 26c30-10 62-8 88 6l2 76c-30 14-60 12-86 2z" />
        <path className="path draw" {...D} d="M62 60C90 36 124 38 140 56" />
        <Head x={146} y={63} a={48} />
        <Unit x={50} y={66} />
      </>)}
      {kind === 'support' && (<>
        <path className="land" d="M6 10h86v52H6z" rx="8" />
        <path className="land" d="M6 68h86v54H6z" />
        <path className="land" d="M98 16h96v100H98z" />
        <path className="path draw" {...D} d="M62 95C96 100 118 90 132 76" />
        <Head x={137} y={71} a={-42} />
        <path className="path dash draw" d="M62 36C92 34 116 44 128 58" />
        <Unit x={150} y={64} enemy />
        <Unit x={48} y={36} />
        <Unit x={48} y={95} />
      </>)}
      {kind === 'convoy' && (<>
        <path className="sea" d="M0 0h200v130H0z" />
        <path className="land" d="M0 18c22-4 40 4 50 18 6 30 4 60-6 84H0z" />
        <path className="land" d="M200 14c-22-2-40 8-48 22-6 30-4 60 6 82h42z" />
        <path className="path draw" {...D} d="M38 56Q100 6 160 52" />
        <Head x={165} y={57} a={40} />
        <Unit x={100} y={80} kind="F" />
        <Unit x={26} y={66} />
      </>)}
    </svg>
  );
}

export function StepArt({ step }: { step: 'found' | 'talk' | 'order' | 'resolve' }) {
  return (
    <svg className="diagram" viewBox="0 0 320 200" aria-hidden>
      {step === 'found' && (<>
        <path className="sea" d="M0 0h320v200H0z" />
        <path className="land" d="M0 0h190c-12 26 8 40-4 64-10 22 18 36 6 62-10 24 10 46-2 74H0z" />
        <path className="land" d="M240 120c18-10 44-8 56 6 8 16-6 34-26 36-22 2-40-6-42-20 0-10 4-16 12-22z" />
        <circle className="unit" cx="70" cy="60" r="7" /><circle className="unit" cx="120" cy="140" r="7" />
        <circle className="unit pop" cx="140" cy="80" r="9" style={{ fill: '#c2933a' }} />
        <g className="pop">
          <path d="M140 80V34" stroke="#16202b" strokeWidth="2" />
          <path d="M140 34h30l-7 8 7 8h-30z" fill="#2c5a78" />
        </g>
        <path className="path dash draw" d="M70 60L140 80L120 140" />
      </>)}
      {step === 'talk' && (<>
        <g><path d="M50 150V52" stroke="#16202b" strokeWidth="2" /><path d="M50 52h34l-8 9 8 9H50z" fill="#2c5a78" /></g>
        <g><path d="M270 150V52" stroke="#16202b" strokeWidth="2" /><path d="M270 52h-34l8 9-8 9h34z" fill="#8c2f2b" /></g>
        <g className="pop" style={{ transitionDelay: '0.3s' }}><rect x="96" y="64" width="96" height="34" rx="12" fill="#fff" stroke="#c9d2d9" /><path d="M110 76h60M110 86h38" stroke="#7b8693" strokeWidth="3" strokeLinecap="round" /></g>
        <g className="pop" style={{ transitionDelay: '0.8s' }}><rect x="132" y="110" width="92" height="34" rx="12" fill="#16202b" /><path d="M146 122h58M146 132h30" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".8" /></g>
      </>)}
      {step === 'order' && (<>
        <path className="land" d="M20 40c50-20 110-18 150-6l6 130c-50 14-110 14-156 0z" />
        <path className="land" d="M180 36c40-10 80-8 120 4l2 124c-40 12-80 12-122 2z" />
        <path className="path draw" {...D} d="M100 110C150 70 200 70 230 96" />
        <path className="head pop" d="M0 0L-12 -7L-12 7Z" transform="translate(236 102) rotate(40)" />
        <circle className="unit" cx="90" cy="116" r="14" />
        <text x="90" y="121" textAnchor="middle" fontSize="13" fontFamily="Fraunces Variable, Georgia, serif" fontWeight="600" fill="#16202b">L</text>
        <g className="pop" style={{ transitionDelay: '1.5s' }}>
          <circle cx="262" cy="48" r="18" fill="#8c2f2b" transform="rotate(-12 262 48)" />
          <path d="M262 38l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#fff" opacity=".9" />
        </g>
      </>)}
      {step === 'resolve' && (<>
        <circle cx="160" cy="100" r="70" fill="#fff" stroke="#c9d2d9" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <path key={i} d={`M${160 + Math.sin(a) * 58} ${100 - Math.cos(a) * 58}L${160 + Math.sin(a) * 64} ${100 - Math.cos(a) * 64}`} stroke="#7b8693" strokeWidth="2" strokeLinecap="round" />;
        })}
        <path d="M160 100V58" stroke="#16202b" strokeWidth="3" strokeLinecap="round" />
        <path className="path draw" {...D} d="M160 100L126 120" style={{ stroke: '#16202b', strokeWidth: 4 }} />
        <circle cx="160" cy="100" r="5" fill="#16202b" />
        <path className="path draw" {...D} d="M20 40Q60 60 88 74" />
        <path className="path draw" {...D} d="M300 40Q262 60 232 74" />
        <path className="path draw" {...D} d="M20 172Q60 150 90 130" />
        <path className="path draw" {...D} d="M300 172Q262 150 230 130" />
      </>)}
    </svg>
  );
}
