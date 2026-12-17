import { useEffect, useRef } from 'react';
import { useApp, useNow, fmtCountdown, go } from '../state.tsx';
import { GlobeHost } from '../components/GlobeHost.tsx';
import { TopNav } from '../components/Nav.tsx';
import { Compass, Icon } from '../components/Art.tsx';
import type { GlobeView } from '../globe/GlobeView.ts';

export function Landing() {
  const { world, me } = useApp();
  const now = useNow();
  const g = useRef<GlobeView | null>(null);
  useEffect(() => {
    if (g.current && world) g.current.setWorld(world.owner, world.nations, world.units);
  }, [world]);
  const play = () => go(me ? '/play' : '/signup');
  const tickAt = world ? new Date(world.nextTickAt) : null;
  return (
    <div className="landing">
      <TopNav />
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">A world of oaths, kept and broken</div>
          <h1>One planet.<br />Every order<br />at once.</h1>
          <p className="lede">
            Found a nation on Veyra, a world shared by everyone who plays. Talk with your neighbours, write your orders in secret,
            and once a day the whole planet moves together. No dice: only alliances, timing and nerve.
          </p>
          {world && tickAt && (
            <div className="tickbox">
              <span className="eyebrow">Day {world.day} resolves in</span>
              <span className="eyebrow">{world.daysToMuster === 0 ? 'Muster Day' : 'Next muster'}</span>
              <span className="big">{fmtCountdown(world.nextTickAt - now)}</span>
              <span className="big">{world.daysToMuster === 0 ? 'today' : `${world.daysToMuster}d`}</span>
              <span className="muted" style={{ fontSize: '0.8rem' }}>at {tickAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} your time</span>
            </div>
          )}
          <div style={{ display: 'flex', gap: '0.8rem', flexWrap: 'wrap' }}>
            <button className="btn primary big" onClick={play}>{me ? (me.nationId ? 'Return to your nation' : 'Found your nation') : 'Found your nation'}</button>
            <a className="btn big ghost" href="#/rules">How a day works</a>
          </div>
          {world && (
            <div className="stats">
              <div><b>{world.stats.nations}</b>nations standing</div>
              <div><b>{world.stats.freeCities}</b>free cities left</div>
              <div><b>{world.stats.battlesYesterday}</b>clashes yesterday</div>
            </div>
          )}
        </div>
        <div className="hero-globe">
          <GlobeHost autoRotate interactive onReady={(v) => { g.current = v; v.showLabels = true; if (world) v.setWorld(world.owner, world.nations, world.units); }} />
          <Compass className="compass" />
        </div>
      </section>
      <section className="strip">
        <div><div className="num">i.</div><h3>Found</h3><p>Pick one of seven cultures, a starting coast, a name and a flag built from heraldic parts.</p></div>
        <div><div className="num">ii.</div><h3>Negotiate</h3><p>Message any nation, form coalitions, promise everything. Nothing said is binding.</p></div>
        <div><div className="num">iii.</div><h3>Order</h3><p>Click a unit, click a target. Hold, move, support or convoy. Change your mind until the tick.</p></div>
        <div><div className="num">iv.</div><h3>Resolve</h3><p>Every evening the world moves at once. The strongest coordinated move wins; ties hold.</p></div>
      </section>
      <section className="news">
        <div>
          <div className="eyebrow">The Veyran Chronicle</div>
          <h2>{world?.lastDay ? `Dispatches from day ${world.lastDay}` : 'The world awaits its first day'}</h2>
          <a href="#/chronicle">Read every day’s news <Icon name="chev-right" size={14} /></a>
        </div>
        <ul>
          {(world?.headlines.length ? world.headlines : ['Seventeen realms stake their claims on Veyra.', 'Free cities bar their gates and wait.']).map((h, i) => <li key={i}>{h}</li>)}
        </ul>
      </section>
      <footer className="footer"><span>Oathbound prototype</span><span>·</span><span>An original world. Placeholder names.</span></footer>
    </div>
  );
}
