import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useApp, useNow, fmtCountdown, go } from '../state.tsx';
import { GlobeHost } from '../components/GlobeHost.tsx';
import { TopNav } from '../components/Nav.tsx';
import { Compass, Icon, Seal } from '../components/Art.tsx';
import { OrderDiagram, StepArt } from '../components/Diagrams.tsx';
import { CountUp, useReveal, useScrollVars } from '../components/Motion.tsx';
import type { GlobeView } from '../globe/GlobeView.ts';

const d = (ms: number) => ({ '--d': ms }) as CSSProperties;

const STEPS = [
  { n: 'i.', art: 'found', title: 'Found a nation', body: 'Pick one of seven cultures, a free stretch of coast, a name and a banner built from heraldic parts. You start with three cities and a small army.' },
  { n: 'ii.', art: 'talk', title: 'Talk to your neighbours', body: 'Message any nation privately or speak to the whole world. Form coalitions, trade promises, plan joint attacks. Nothing said is binding.' },
  { n: 'iii.', art: 'order', title: 'Write your orders', body: 'Click a unit, click where it should go. Seal your orders when you are happy, or keep changing them until the deadline.' },
  { n: 'iv.', art: 'resolve', title: 'The world moves at once', body: 'Every evening all orders on Veyra resolve together. The best-supported move wins, ties stand still, and the morning brings the news.' },
] as const;

const ORDERS = [
  { k: 'hold', title: 'Hold', body: 'Stay put and defend. A holding unit can only be pushed out by a stronger attack.' },
  { k: 'move', title: 'Move', body: 'March or sail into a neighbouring region. If two moves collide at equal strength, neither gets in.' },
  { k: 'support', title: 'Support', body: 'Lend strength to another unit’s move or hold, yours or an ally’s. This is how borders change.' },
  { k: 'convoy', title: 'Convoy', body: 'A fleet at sea can carry a legion across the water to a distant shore.' },
] as const;

/** The bearing ring engraved around the globe: degree graduations and three-figure bearings. */
function BearingRing() {
  const ticks: string[] = [];
  const labels: { x: number; y: number; a: number; t: string }[] = [];
  for (let a = 0; a < 360; a += 1) {
    const r2 = a % 10 === 0 ? 488 : a % 5 === 0 ? 496 : 501;
    const t = ((a - 90) * Math.PI) / 180;
    ticks.push(`M${(Math.cos(t) * 506).toFixed(1)} ${(Math.sin(t) * 506).toFixed(1)}L${(Math.cos(t) * r2).toFixed(1)} ${(Math.sin(t) * r2).toFixed(1)}`);
    if (a % 10 === 0) labels.push({ x: Math.cos(t) * 523, y: Math.sin(t) * 523, a, t: String(a).padStart(3, '0') });
  }
  return (
    <svg className="bearing" viewBox="-540 -540 1080 1080" aria-hidden>
      <circle className="b-line" r="506" pathLength={100} />
      <circle className="b-line" r="512" pathLength={100} />
      <circle className="b-line thin" r="482" pathLength={100} />
      <g className="b-ticks"><path d={ticks.join('')} /></g>
      <g className="b-labels">
        {labels.map((l) => <text key={l.a} x={l.x} y={l.y} transform={`rotate(${l.a} ${l.x.toFixed(1)} ${l.y.toFixed(1)})`} textAnchor="middle" dominantBaseline="central">{l.t}</text>)}
      </g>
    </svg>
  );
}

/** The graduated latitude strip used as the page's signature divider. */
function Scale({ className = '', from = 10, step = 10, n = 9, hemi = 'N' }: { className?: string; from?: number; step?: number; n?: number; hemi?: string }) {
  return (
    <div className={`lat ${className}`} aria-hidden>
      <span className="lat-ticks" />
      <span className="lat-bar" />
      <span className="lat-nums">{Array.from({ length: n }, (_, i) => <i key={i}>{from + i * step}°{hemi}</i>)}</span>
    </div>
  );
}

/** Depth soundings and a dotted contour, set faintly into the sea field behind the census. */
function SoundingField() {
  const nums = [[46, 44, 34], [300, 36, 29], [620, 40, 38], [930, 70, 44], [1060, 150, 52], [1240, 60, 31], [1380, 130, 39],
    [990, 260, 26], [1170, 230, 21], [1320, 300, 18], [1110, 350, 17], [60, 372, 23], [420, 380, 19], [760, 370, 22], [1400, 380, 12]];
  return (
    <svg className="soundings" viewBox="0 0 1440 400" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <path className="contour" d="M880 -10c30 60 -10 110 40 160s150 40 190 110 -30 100 20 150" />
      <path className="contour" d="M1180 -10c-20 50 30 90 90 110s100 70 80 140 30 110 110 160" />
      <path className="contour" d="M-20 340c120 -20 260 20 420 0s300 -30 440 0" />
      <g>{nums.map(([x, y, t], i) => <text key={i} x={x} y={y}>{t}</text>)}</g>
    </svg>
  );
}

export function Landing() {
  const { world, me } = useApp();
  const now = useNow();
  const g = useRef<GlobeView | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useReveal(root, [world ? 1 : 0]);
  useScrollVars(root);
  // the entrance waits for the globe's first frames (shader compiling can stall the page), so it is seen
  const [entered, setEntered] = useState(false);
  const start = () => requestAnimationFrame(() => requestAnimationFrame(() => setEntered(true)));
  useEffect(() => { const t = setTimeout(() => setEntered(true), 2500); return () => clearTimeout(t); }, []);
  useEffect(() => {
    if (g.current && world) g.current.setWorld(world.owner, world.nations, world.units);
  }, [world]);
  const play = () => go(me ? '/play' : '/signup');
  const cta = me ? (me.nationId ? 'Return to your nation' : 'Found your nation') : 'Found your nation';
  const tickAt = world ? new Date(world.nextTickAt) : null;
  const left = world ? fmtCountdown(world.nextTickAt - now) : '';
  const headlines = world?.headlines.length ? world.headlines : ['Seventeen realms stake their claims on Veyra.', 'Free cities bar their gates and wait.'];

  return (
    <div className="landing" ref={root} data-go={entered ? '' : undefined}>
      <TopNav />

      <section className="hero">
        <div className="hero-copy">
          <h1 aria-label="One planet. Every order at once.">
            <span className="ln" aria-hidden><span style={d(250)}>One planet.</span></span>
            <span className="ln" aria-hidden><span style={d(380)}>Every order</span></span>
            <span className="ln" aria-hidden><span style={d(510)}><em>at once.</em></span></span>
          </h1>
          <p className="lede enter" style={d(820)}>
            Found a nation on Veyra, a world shared by everyone who plays. Talk with your neighbours, write your orders in secret,
            and once a day the whole planet moves together. No dice: only alliances, timing and nerve.
          </p>
          <div className="ctas enter" style={d(960)}>
            <button className="btn primary big" onClick={play}>{cta}</button>
            <a className="btn big ghost" href="#/manual">Read the Game Manual</a>
          </div>
          {world && tickAt && (
            <div className="clock enter" style={d(1120)}>
              <span className="pulse" aria-hidden />
              <span>Day {world.day} resolves in</span>
              <span className="t" role="timer">{left}</span>
              <span className="muted hide-sm">at {tickAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} your time</span>
            </div>
          )}
        </div>
        <div className="hero-globe">
          <BearingRing />
          <GlobeHost autoRotate interactive onReady={(v) => { g.current = v; v.showLabels = true; if (world) v.setWorld(world.owner, world.nations, world.units); start(); }} />
          <Compass className="compass" />
        </div>
        <a className="scrollcue enter" style={d(1500)} href="#how" onClick={(e) => { e.preventDefault(); document.getElementById('how')?.scrollIntoView(); }}>
          <i aria-hidden />How a day works
        </a>
        <Scale className="hero-scale" />
      </section>

      {world && (
        <section className="section census">
          <SoundingField />
          <p data-reveal="ink">
            Right now <CountUp value={world.stats.nations} /> nations stand on Veyra,{' '}
            <CountUp value={world.stats.freeCities} /> free cities are waiting to be taken, and{' '}
            {world.stats.battlesYesterday === 0 ? <>nobody has fought yet.</> : <><CountUp value={world.stats.battlesYesterday} /> {world.stats.battlesYesterday === 1 ? 'clash was' : 'clashes were'} fought yesterday.</>}
          </p>
        </section>
      )}

      <section className="section how" id="how">
        <div className="section-head" data-reveal="head">
          <h2>How a day works</h2>
          <p>One day on Veyra is one real day. You can play it in five minutes or spend the whole evening negotiating.</p>
        </div>
        <div className="timeline" data-progress>
          <span className="fill" aria-hidden />
          {STEPS.map((s) => (
            <div className="tstep" data-inview key={s.n}>
              <span className="dot" aria-hidden />
              <div className="txt" data-reveal="rise">
                <span className="n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
              <div className="art" data-reveal="unroll" style={d(140)}><StepArt step={s.art} /></div>
            </div>
          ))}
        </div>
      </section>

      <section className="section orders-field">
        <div className="section-head" data-reveal="head">
          <h2>Four orders. No dice.</h2>
          <p>Every unit gets one order a day. Battles are decided by how many units back a move, so the strongest coalition wins, not the luckiest roll.</p>
        </div>
        <div className="orders">
          {ORDERS.map((o, i) => (
            <article className="order" key={o.k} data-reveal="unroll" style={d(i * 140)}>
              <div className="order-txt">
                <h3><Icon name={o.k} size={22} />{o.title}</h3>
                <p>{o.body}</p>
              </div>
              <figure><OrderDiagram kind={o.k} /><figcaption aria-hidden>Fig. {i + 1}</figcaption></figure>
            </article>
          ))}
        </div>
      </section>

      <section className="section news">
        <div className="dispatch">
          <div data-reveal="head">
            <h2>{world?.lastDay ? `News from day ${world.lastDay}` : 'The world awaits its first day'}</h2>
            <p className="dispatch-note">The Veyran Chronicle is written after every tick from what actually happened.</p>
            <a className="more" href="#/chronicle">Read the chronicle <Icon name="chev-right" size={14} /></a>
          </div>
          <ol>
            {headlines.slice(0, 6).map((h, i) => <li key={i} data-reveal="rule" style={d(i * 110)}>{h}</li>)}
          </ol>
        </div>
      </section>

      <section className="section finale">
        <Compass className="finale-rose" />
        <div className="finale-sheet">
          <h2 data-reveal="rise">Your seat at the table is open.</h2>
          {world && <span className="big-t" data-reveal="ink" style={d(160)} aria-label={`Next tick in ${left}`}>{left}</span>}
          <p data-reveal="rise" style={d(260)}>Join before the next tick and your nation takes part in tonight’s moves. New nations are protected from other players for their first two weeks.</p>
          <div data-reveal="rise" style={d(340)}><button className="btn primary big" onClick={play}>{cta}</button></div>
        </div>
      </section>

      <footer className="footer">
        <Seal size={22} />
        <span>Dominion prototype. An original world with placeholder names.</span>
        <span className="grow" />
        <a href="#/manual">Game Manual</a>
        <a href="#/chronicle">Chronicle</a>
        {!me && <a href="#/login">Log in</a>}
      </footer>
    </div>
  );
}
