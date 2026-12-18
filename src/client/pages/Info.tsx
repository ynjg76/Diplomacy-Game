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
        <header className="gazette-head">
          <h1>News of the World</h1>
          <p>Printed after every tick. Day {world?.day ?? '…'} is being written now.</p>
        </header>
        <div className="double-rule" aria-hidden />
        <div className="gazette-grid">
          <div>
            {days.length === 0 && <p className="muted">The presses are quiet: no day has resolved yet.</p>}
            {days.map((d) => (
              <article key={d.day} className="chronicle-day">
                <div><div className="d">Day {d.day}</div><small className="muted">{new Date(d.resolvedAt).toLocaleDateString()}{d.muster ? ' · Muster' : ''}</small></div>
                <div><h3>{d.headlines[0]}</h3>{d.headlines.slice(1).map((h, i) => <p key={i}>{h}</p>)}</div>
              </article>
            ))}
          </div>
          <aside className="gazette-side">
            <div className="card deckle">
              <h3>Largest realms</h3>
              {top.map((n, i) => (
                <div key={n.id} className="nationrow">
                  <span className="mono muted">{i + 1}</span><Flag flag={n.flag} width={26} />
                  <span className="grow"><b><a href={`#/nation/${n.id}`} style={{ color: 'inherit', textDecoration: 'none' }}>{n.name}</a></b><small>{n.holdings} holdings</small></span>
                </div>
              ))}
              <p className="muted fine">Era rankings and titles arrive with the first 90-day era.</p>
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
      <div className="page nation-page">
        <div className="nation-head">
          <Flag flag={n.flag} width={150} />
          <div>
            <h1>{n.name}</h1>
            <p className="muted">{c?.name} nation, founded day {n.foundedDay}{n.bot ? ', computer-run' : n.ownerName ? `, led by ${n.ownerName}` : ''}</p>
            {n.motto && <p className="motto">“{n.motto}”</p>}
            <p className="muted" style={{ margin: '0.4rem 0 0' }}>{n.status !== 'active' ? `This nation is ${n.status}.` : `${n.holdings} holdings · ${n.units} units${co ? ` · member of ${co.name}` : ''}`}</p>
          </div>
        </div>
        <div className="double-rule" aria-hidden />
        <div className="nation-grid">
          <div className="card nation-panel">
            <h3>Holdings over time</h3>
            {hist.length > 1 ? (
              <svg className="spark" viewBox="0 0 300 80" preserveAspectRatio="none">
                <polyline points={pts} fill="none" stroke={n.color} strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                <line x1="0" y1="76" x2="300" y2="76" stroke="#1a1c1e" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              </svg>
            ) : <p className="muted">Not enough days yet.</p>}
            <p className="muted" style={{ fontSize: '0.8rem', margin: 0 }}>Peak: {max} holdings</p>
          </div>
          <div className="card nation-panel">
            <h3>Recent conquests and losses</h3>
            <ul>
              {d.events.slice().reverse().slice(0, 10).map((e: any, i: number) => (
                <li key={i}>Day {e.day}: {e.to === n.id ? `took ${map.regions[e.region].name}${e.from ? ` from ${world?.nations.find((x) => x.id === e.from)?.name}` : ' (free city)'}` : `lost ${map.regions[e.region].name} to ${world?.nations.find((x) => x.id === e.to)?.name}`}</li>
              ))}
              {d.events.length === 0 && <li className="muted">Nothing yet.</li>}
            </ul>
          </div>
        </div>
        <h3 className="lands-h">Lands</h3>
        <p className="lands">
          {d.regions.length === 0 ? 'None' : d.regions.map((r: number) => (
            <span key={r}>{map.regions[r].name}{map.regions[r].holding && <Icon name="holding" size={14} />}</span>
          ))}
        </p>
      </div>
    </>
  );
}
