import { useEffect, useState } from 'react';
import { useApp } from '../state.tsx';
import { TopNav } from '../components/Nav.tsx';
import { Flag, Icon } from '../components/Art.tsx';
import { cultureById, CULTURES } from '../../shared/names.ts';

export function Chronicle() {
  const { api, world } = useApp();
  const [days, setDays] = useState<{ day: number; resolvedAt: number; muster: boolean; headlines: string[] }[]>([]);
  useEffect(() => { api.call<any>('chronicle').then(setDays); }, [world?.day]);
  const top = world?.nations.filter((n) => n.status === 'active').sort((a, b) => b.holdings - a.holdings).slice(0, 8) ?? [];
  return (
    <>
      <TopNav />
      <div className="page">
        <h1 style={{ textAlign: 'center', margin: '0.6rem 0 0.2rem' }}>News of the World</h1>
        <p className="muted" style={{ textAlign: 'center', fontFamily: 'var(--serif)', fontStyle: 'italic' }}>Printed after every tick. Day {world?.day ?? '…'} is being written now.</p>
        <hr className="rule" />
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '2.5rem' }}>
          <div>
            {days.length === 0 && <p className="muted">The presses are quiet: no day has resolved yet.</p>}
            {days.map((d) => (
              <article key={d.day} className="chronicle-day">
                <div><div className="d">Day {d.day}</div><small className="muted">{new Date(d.resolvedAt).toLocaleDateString()}{d.muster ? ' · Muster' : ''}</small></div>
                <div><h3>{d.headlines[0]}</h3>{d.headlines.slice(1).map((h, i) => <p key={i}>{h}</p>)}</div>
              </article>
            ))}
          </div>
          <aside>
            <div className="card deckle">
              <div className="eyebrow">Largest realms</div>
              {top.map((n, i) => (
                <div key={n.id} className="nationrow">
                  <span className="mono muted">{i + 1}</span><Flag flag={n.flag} width={26} />
                  <span className="grow"><b><a href={`#/nation/${n.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{n.name}</a></b><small>{n.holdings} holdings</small></span>
                </div>
              ))}
              <p className="muted" style={{ fontSize: '0.8rem' }}>Era rankings and titles arrive with the first 90-day era.</p>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}

export function NationPage({ id }: { id: number }) {
  const { api, map, world } = useApp();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api.call('nationPage', { id }).then(setD).catch((e) => setErr(e.message)); }, [id, world?.day]);
  if (err) return <><TopNav /><div className="page"><p>{err}</p></div></>;
  if (!d) return <><TopNav /><div className="page"><p className="muted">Loading…</p></div></>;
  const n = d.nation;
  const hist: { day: number; holdings: number }[] = d.history.filter((h: any) => h.day >= n.foundedDay);
  const max = Math.max(3, ...hist.map((h) => h.holdings));
  const pts = hist.map((h, i) => `${(i / Math.max(1, hist.length - 1)) * 300},${76 - (h.holdings / max) * 70}`).join(' ');
  const c = cultureById(n.culture);
  const co = world?.coalitions.find((x) => x.id === n.coalition);
  return (
    <>
      <TopNav />
      <div className="page">
        <div style={{ display: 'flex', gap: '1.6rem', alignItems: 'center', marginTop: '1rem' }}>
          <Flag flag={n.flag} width={150} />
          <div>
            <h1 style={{ fontSize: '3rem', margin: '0 0 0.3rem' }}>{n.name}</h1>
            <p className="muted" style={{ margin: '0 0 0.4rem' }}>{c?.name} nation, founded day {n.foundedDay}{n.bot ? ', computer-run' : n.ownerName ? `, led by ${n.ownerName}` : ''}</p>
            {n.motto && <p style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: '1.2rem', margin: 0 }}>“{n.motto}”</p>}
            <p className="muted" style={{ margin: '0.4rem 0 0' }}>{n.status !== 'active' ? `This nation is ${n.status}.` : `${n.holdings} holdings · ${n.units} units${co ? ` · member of ${co.name}` : ''}`}</p>
          </div>
        </div>
        <hr className="rule" />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2rem' }}>
          <div className="card">
            <div className="eyebrow">Holdings over time</div>
            {hist.length > 1 ? (
              <svg className="spark" viewBox="0 0 300 80" preserveAspectRatio="none">
                <polyline points={pts} fill="none" stroke={n.color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                <line x1="0" y1="76" x2="300" y2="76" stroke="#16202b" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              </svg>
            ) : <p className="muted">Not enough days yet.</p>}
            <p className="muted" style={{ fontSize: '0.8rem', margin: 0 }}>Peak: {max} holdings</p>
          </div>
          <div className="card">
            <div className="eyebrow">Recent conquests and losses</div>
            <ul style={{ paddingLeft: '1.1rem', fontFamily: 'var(--serif)' }}>
              {d.events.slice().reverse().slice(0, 10).map((e: any, i: number) => (
                <li key={i}>Day {e.day}: {e.to === n.id ? `took ${map.regions[e.region].name}${e.from ? ` from ${world?.nations.find((x) => x.id === e.from)?.name}` : ' (free city)'}` : `lost ${map.regions[e.region].name} to ${world?.nations.find((x) => x.id === e.to)?.name}`}</li>
              ))}
              {d.events.length === 0 && <li className="muted">Nothing yet.</li>}
            </ul>
          </div>
        </div>
        <h3 style={{ marginTop: '1.5rem' }}>Lands</h3>
        <p style={{ fontFamily: 'var(--serif)' }}>{d.regions.map((r: number) => map.regions[r].name + (map.regions[r].holding ? ' ★' : '')).join(' · ') || 'None'}</p>
      </div>
    </>
  );
}

export function Rules() {
  return (
    <>
      <TopNav />
      <div className="page rules" style={{ maxWidth: 820 }}>
        <h1 style={{ marginTop: '0.6rem' }}>How a day works</h1>
        <p>Veyra is one shared world. Every nation writes its orders in secret during the day. At the tick, every order on the planet resolves at the same moment. Nothing is random: a move succeeds only when it has more strength behind it than anything opposing it.</p>
        <div className="figure">
          <div className="card"><Icon name="legion" size={40} /><h3>Legions</h3><p style={{ fontSize: '0.95rem' }}>March on land and coasts.</p></div>
          <div className="card"><Icon name="fleet" size={40} /><h3>Fleets</h3><p style={{ fontSize: '0.95rem' }}>Sail seas and coasts; carry legions across water.</p></div>
          <div className="card"><Icon name="holding" size={40} /><h3>Holdings</h3><p style={{ fontSize: '0.95rem' }}>Walled cities. Each one feeds one unit.</p></div>
        </div>
        <h2>The four orders</h2>
        <table>
          <tbody>
            <tr><th>Hold</th><td>Stay and defend. Units without orders hold.</td></tr>
            <tr><th>Move</th><td>Go to a neighbouring region. Entering an occupied region is an attack: strength 1 plus every valid support.</td></tr>
            <tr><th>Support</th><td>Add 1 to another unit’s hold or move, into a region your unit could itself reach. Support is cut if your supporting unit is attacked from anywhere except the region it is supporting into.</td></tr>
            <tr><th>Convoy</th><td>A fleet at sea carries a legion. A chain of fleets can carry it across several seas; if any fleet in the chain is driven out, the convoy fails.</td></tr>
          </tbody>
        </table>
        <h2>Who wins a clash</h2>
        <ul>
          <li>The strongest move into a region wins it, if it is stronger than the defender and than every other move into that region.</li>
          <li>Equal strength means nobody gets in. Ties always favour the defender.</li>
          <li>A beaten defender is driven out and retreats in the same tick: to the region you set in advance, or toward home by default. If there is nowhere to go, it disbands.</li>
          <li>You cannot attack your own units, and supports from a nation never help dislodge that same nation’s units.</li>
        </ul>
        <h2>Holdings and Muster Day</h2>
        <p>A holding is yours when your unit is standing in it after a tick. Every 7th day is Muster Day: if you own more holdings than you have units, new units are raised at your free home holdings (set your build queue in the Orders tab); if you have more units than holdings, the units farthest from home are disbanded.</p>
        <p>Free cities start with a garrison of strength 1. Take one with a supported attack: two units against one.</p>
        <h2>Joining, protection and silence</h2>
        <ul>
          <li>Anyone can found a nation on any day, in one of seven cultures: {CULTURES.map((c) => c.name).join(', ')}.</li>
          <li>For 14 days a new nation cannot attack other players or be attacked by them. Free cities and computer-run nations are fair game.</li>
          <li>Lose every holding and your nation falls. You can found a new one the next day.</li>
          <li>Seven days without orders and a nation goes dormant: its armies vanish and its cities declare themselves free.</li>
        </ul>
        <h2>Controls</h2>
        <table>
          <tbody>
            <tr><th>Click a unit</th><td>Select it. Legal moves glow, and an arrow previews the move under your cursor. Click a glowing region to move.</td></tr>
            <tr><th>Drag a unit</th><td>Move it onto a neighbour in one gesture.</td></tr>
            <tr><th>Order bar</th><td>Appears at the bottom of the map when a unit is selected: Hold, Move, Support, Convoy. Support and convoy take two clicks: first the unit you help or carry, then where it goes (click the helped unit again to support it holding). After each order the next unit without one is selected for you.</td></tr>
            <tr><th>Keys</th><td>H M S C pick the order · Tab next unit · Z undo · Esc cancel · F flat map · Space seal your orders</td></tr>
          </tbody>
        </table>
        <p className="muted">Orders save as you go. You can change them until the tick.</p>
      </div>
    </>
  );
}
