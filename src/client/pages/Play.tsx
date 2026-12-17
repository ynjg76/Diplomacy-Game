import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp, useNow, fmtCountdown, go, prefs, type MyState } from '../state.tsx';
import { GlobeHost } from '../components/GlobeHost.tsx';
import { Flag, Icon, Seal } from '../components/Art.tsx';
import { Chat } from '../components/Chat.tsx';
import { OrdersTab, NationsTab, HistoryTab, RegionTab } from '../components/Panels.tsx';
import type { GlobeView, Arrow } from '../globe/GlobeView.ts';
import type { Order, Unit } from '../../shared/engine.ts';
import type { DayReport } from '../../shared/game.ts';
import { moveTargets, supportReach, convoyTargets, describeOrder } from '../../shared/rules.ts';

type Mode = 'move' | 'support' | 'convoy' | null;
const INK = '#16202b';

export function Play() {
  const { api, map, me, world, refreshWorld, refreshMe, toast } = useApp();
  const now = useNow();
  const g = useRef<GlobeView | null>(null);
  const [my, setMy] = useState<MyState | null>(null);
  const [orders, setOrders] = useState<Map<number, Order>>(new Map());
  const [undo, setUndo] = useState<Map<number, Order>[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [mode, setMode] = useState<Mode>(null);
  const [helper, setHelper] = useState<number | null>(null); // unit being supported / convoyed
  const [region, setRegion] = useState<number | null>(null);
  const [left, setLeft] = useState<string>(() => prefs.get('ob-left') || 'orders');
  const [leftOpen, setLeftOpen] = useState(() => prefs.get('ob-left-open') !== '0');
  const [rightOpen, setRightOpen] = useState(() => prefs.get('ob-right-open') !== '0');
  const [flat, setFlat] = useState(false);
  const [mPanel, setMPanel] = useState<'left' | 'right'>('left');
  const [hover, setHover] = useState<{ r: number; x: number; y: number } | null>(null);
  const [menu, setMenu] = useState(false);
  const [openDm, setOpenDm] = useState<number | null>(null);
  const [replay, setReplay] = useState<DayReport | null>(null);
  const [radialPos, setRadialPos] = useState<{ x: number; y: number; visible: boolean } | null>(null);
  const saveTimer = useRef<any>(null);
  const loaded = useRef(false);

  useEffect(() => { prefs.set('ob-left', left); prefs.set('ob-left-open', leftOpen ? '1' : '0'); prefs.set('ob-right-open', rightOpen ? '1' : '0'); }, [left, leftOpen, rightOpen]);

  const loadMine = useCallback(async () => {
    const s = await api.call<MyState | null>('myState');
    setMy(s);
    if (s?.orders) setOrders(new Map(s.orders.map((o: Order) => [o.unit, o])));
    loaded.current = true;
  }, [api]);
  useEffect(() => {
    if (me === null) { go('/login'); return; }
    if (me && !me.nationId) { go('/found'); return; }
    if (me) loadMine();
  }, [me, loadMine]);
  // reload after each tick
  useEffect(() => { if (world && loaded.current) { loadMine(); setSelected(null); setMode(null); } }, [world?.day]);

  const myId = my?.nation?.id ?? -1;
  const units = world?.units ?? [];
  const unitAt = useMemo(() => new Map(units.map((u) => [u.region, u])), [units]);
  const myUnits = useMemo(() => units.filter((u) => u.nation === myId), [units, myId]);
  const nation = (id: number) => world?.nations.find((n) => n.id === id);
  const sel = selected !== null ? unitAt.get(selected) ?? null : null;

  // ---------- order editing ----------
  const commit = (next: Map<number, Order>) => {
    setUndo((u) => [...u.slice(-30), orders]);
    setOrders(next);
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        const r: any = await api.call('setOrders', { orders: [...next.values()] });
        if (r.errors?.length) toast(r.errors[0].error);
      } catch (e: any) { toast(e.message); }
    }, 350);
  };
  const setOrder = (o: Order) => { const n = new Map(orders); n.set(o.unit, o); commit(n); };
  const doUndo = () => { const prev = undo[undo.length - 1]; if (!prev) return; setUndo(undo.slice(0, -1)); setOrders(prev); clearTimeout(saveTimer.current); api.call('setOrders', { orders: [...prev.values()] }).catch(() => {}); };
  const lastSel = useRef<number | null>(null);
  const finish = () => { if (selected !== null) lastSel.current = selected; setSelected(null); setMode(null); setHelper(null); };

  // ---------- highlights ----------
  const targets = useMemo(() => {
    if (!sel || !mode) return [] as number[];
    if (mode === 'move') return moveTargets(map, sel, units);
    if (mode === 'support') {
      const reach = supportReach(map, sel);
      if (helper === null) return units.filter((u) => u.region !== sel.region && u.nation !== 0 && (reach.includes(u.region) || moveTargets(map, u, units).some((t) => reach.includes(t)))).map((u) => u.region);
      const hu = unitAt.get(helper);
      if (!hu) return [];
      return [...(reach.includes(helper) ? [helper] : []), ...moveTargets(map, hu, units).filter((t) => reach.includes(t))];
    }
    if (mode === 'convoy') {
      if (helper === null) return units.filter((u) => u.type === 'legion' && convoyTargets(map, u, units).length > 0 && map.regions[u.region].adj.some((a) => map.regions[a].type === 'sea')).map((u) => u.region);
      const hu = unitAt.get(helper);
      return hu ? convoyTargets(map, hu, units) : [];
    }
    return [];
  }, [sel, mode, helper, units, map]);

  useEffect(() => {
    if (!g.current) return;
    g.current.setHighlights(targets, replay ? null : selected, replay ? [] : my?.nation ? [] : []);
  }, [targets, selected, replay]);

  // ---------- globe sync ----------
  useEffect(() => {
    if (!g.current || !world) return;
    if (replay) {
      g.current.setWorld(world.owner, world.nations, replay.after);
      g.current.animateFrom(replay.before);
      return;
    }
    g.current.setWorld(world.owner, world.nations, world.units);
  }, [world, replay]);
  useEffect(() => {
    if (!g.current) return;
    let arrows: Arrow[];
    if (replay) {
      arrows = replay.results.filter((r) => r.order.kind !== 'hold' && r.nation > 0).map((r) => toArrow(r.order, nation(r.nation)?.color ?? INK, !r.success));
    } else {
      arrows = [...orders.values()].map((o) => toArrow(o, INK, false));
      if (sel && mode === 'support' && helper !== null) arrows.push({ kind: 'support', from: sel.region, to: helper, color: '#b08a3e', faint: true });
    }
    g.current.setArrows(arrows);
  }, [orders, replay, sel, mode, helper]);

  const onRegionClick = (r: number) => {
    setRegion(r);
    if (replay) return;
    const u = unitAt.get(r);
    if (sel && mode) {
      if (mode === 'move') {
        if (targets.includes(r)) { setOrder({ kind: 'move', unit: sel.region, to: r }); finish(); return; }
      } else if (mode === 'support') {
        if (helper === null) { if (targets.includes(r)) { setHelper(r); return; } }
        else if (targets.includes(r)) {
          setOrder(r === helper ? { kind: 'support', unit: sel.region, target: helper } : { kind: 'support', unit: sel.region, target: helper, to: r });
          finish(); return;
        }
      } else if (mode === 'convoy') {
        if (helper === null) { if (targets.includes(r)) { setHelper(r); return; } }
        else if (targets.includes(r)) { setOrder({ kind: 'convoy', unit: sel.region, target: helper, to: r }); finish(); return; }
      }
    }
    if (u && u.nation === myId) { setSelected(r); setMode('move'); setHelper(null); return; }
    finish();
    if (!leftOpen || left !== 'region') { setLeft('region'); setLeftOpen(true); }
  };
  const onDrag = (from: number, to: number) => {
    const u = unitAt.get(from);
    if (!u || u.nation !== myId) return;
    if (moveTargets(map, u, units).includes(to)) { setOrder({ kind: 'move', unit: from, to }); finish(); }
    else toast('That unit cannot reach there.');
  };
  // handlers read latest state through a ref
  const handlers = useRef({ onRegionClick, onDrag });
  handlers.current = { onRegionClick, onDrag };

  // radial menu follows the selected unit
  useEffect(() => {
    if (selected === null) { setRadialPos(null); return; }
    let raf = 0;
    const f = () => { if (g.current) setRadialPos(g.current.screenOf(selected)); raf = requestAnimationFrame(f); };
    f();
    return () => cancelAnimationFrame(raf);
  }, [selected]);

  // ---------- keyboard ----------
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      const key = e.key.toLowerCase();
      if (key === 'tab') {
        e.preventDefault();
        if (!myUnits.length) return;
        const i = myUnits.findIndex((u) => u.region === (selected ?? lastSel.current));
        const step = e.shiftKey ? myUnits.length - 1 : 1;
        let nx = myUnits[(i + step) % myUnits.length];
        // prefer the next unit that still has no order
        for (let k = 1; k <= myUnits.length; k++) { const c = myUnits[(i + step * k) % myUnits.length]; if (!orders.has(c.region)) { nx = c; break; } }
        setSelected(nx.region); setMode('move'); setHelper(null); g.current?.flyTo(nx.region);
      } else if (key === 'escape' || key === 'enter') finish();
      else if (key === 'z' && !e.metaKey) doUndo();
      else if (key === 'f') toggleFlat();
      else if (key === ' ') { e.preventDefault(); toggleReady(); }
      else if (sel) {
        if (key === 'h') { setOrder({ kind: 'hold', unit: sel.region }); finish(); }
        if (key === 'm') { setMode('move'); setHelper(null); }
        if (key === 's') { setMode('support'); setHelper(null); }
        if (key === 'c' && sel.type === 'fleet' && map.regions[sel.region].type === 'sea') { setMode('convoy'); setHelper(null); }
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const toggleFlat = () => { const f = !flat; setFlat(f); g.current?.setFlat(f); };
  const toggleReady = async () => {
    if (!my?.nation) return;
    try { const r: any = await api.call('setReady', { ready: !my.ready }); setMy({ ...my, ready: r.ready }); if (r.ready) toast('Sealed. You can still change orders until the tick.'); } catch (e: any) { toast(e.message); }
  };
  const resolveNow = async () => {
    setMenu(false);
    try { await api.call('resolveNow'); await refreshWorld(); toast('The day has been resolved.'); } catch (e: any) { toast(e.message); }
  };

  if (!world || !my) return <div className="loader"><div><Seal size={60} /><p className="smallcaps">Unrolling the map…</p></div></div>;
  if (!my.nation) {
    return (
      <div className="authwrap"><div className="card deckle authcard">
        <h2>{my.pastNation ? `${my.pastNation.name} is no more` : 'No nation yet'}</h2>
        <p>{my.pastNation ? 'Your nation has fallen or gone dormant. Every ending is a beginning: found a new one.' : 'Found a nation to start playing.'}</p>
        <button className="btn primary" onClick={() => go('/found')}>Found a nation</button>
      </div></div>
    );
  }
  const n = my.nation;
  const left_ms = world.nextTickAt - now;
  const missing = myUnits.filter((u) => !orders.has(u.region)).length;
  const hoverRegion = hover ? map.regions[hover.r] : null;
  const hoverUnit = hover ? unitAt.get(hover.r) : undefined;
  const ownerOf = (r: number) => nation(world.owner[r]);

  let barText = 'Click one of your units to give it an order. Drag a unit onto a neighbour to move it.';
  if (replay) barText = `Replaying day ${replay.day}. Coloured arrows show every order; red ones failed.`;
  else if (sel && mode === 'move') barText = `${cap(sel.type)} ${map.regions[sel.region].name} → choose a glowing region to move into`;
  else if (sel && mode === 'support') barText = helper === null ? `${cap(sel.type)} ${map.regions[sel.region].name} supports… choose the unit to help` : `${cap(sel.type)} ${map.regions[sel.region].name} supports ${map.regions[helper].name} → choose where (its own region = support it holding)`;
  else if (sel && mode === 'convoy') barText = helper === null ? `Fleet ${map.regions[sel.region].name} convoys… choose a legion` : `Fleet ${map.regions[sel.region].name} convoys ${map.regions[helper].name} → choose a landing coast`;
  else if (sel) barText = describeOrder(map, orders.get(sel.region) ?? { kind: 'hold', unit: sel.region }, sel.type);

  return (
    <div className={`game ${leftOpen ? '' : 'left-closed'} ${rightOpen ? '' : 'right-closed'} m-${mPanel}`}>
      <header className="topbar">
        <a className="brand" href="#/"><Seal size={26} /><span className="hide-sm">Oathbound</span></a>
        <div className="sep" />
        <Flag flag={n.flag} width={30} />
        <div className="stat hide-sm"><small>Nation</small><span style={{ fontFamily: 'var(--serif)', fontWeight: 600 }}>{n.name}</span></div>
        <div className="stat"><small>Day</small><span>{world.day}</span></div>
        <div className={`stat ${left_ms < 3600000 ? 'urgent' : ''}`}><small>Tick in</small><span>{fmtCountdown(left_ms)}</span></div>
        <div className="stat hide-sm"><small>Muster</small><span>{world.daysToMuster === 0 ? 'today' : `${world.daysToMuster}d`}</span></div>
        <div className="stat hide-sm"><small>Holdings</small><span>{n.holdings}</span></div>
        <div className="stat hide-sm"><small>Units</small><span>{n.units}</span></div>
        {my.protected && <span className="pill prot hide-sm" title="Other players cannot attack you, and you cannot attack them">Protected until day {n.protectedUntil}</span>}
        <div className="grow" />
        <button className={`ready ${my.ready ? 'on' : ''}`} onClick={toggleReady} title="Space">
          <span className="seal">{my.ready && <Icon name="seal" size={14} />}</span>{my.ready ? 'Orders sealed' : missing ? `${missing} without orders` : 'Seal my orders'}
        </button>
        <button className="btn small ghost" style={{ width: 36, height: 36, padding: 0, borderRadius: '50%' }} onClick={() => setMenu(!menu)} aria-label="Settings"><Icon name="gear" /></button>
        {menu && (
          <div className="menu"><div className="card">
            <div className="eyebrow">Signed in as {me?.username}{me?.isAdmin ? ' · admin' : ''}</div>
            <hr className="rule" />
            <a href="#/chronicle">Chronicle</a> · <a href={`#/nation/${n.id}`}>My nation page</a> · <a href="#/rules">Rules</a>
            <hr className="rule" />
            {(me?.isAdmin || world.settings.openTick) && (
              <>
                <button className="btn small danger" onClick={resolveNow}>Resolve day {world.day} now</button>
                <p className="muted" style={{ fontSize: '0.78rem' }}>Testing tool: runs the daily tick immediately for the whole world.</p>
              </>
            )}
            {me?.isAdmin && <TickSettings />}
            <hr className="rule" />
            <button className="btn small ghost" onClick={async () => { await api.call('logout'); await refreshMe(); go('/'); }}>Log out</button>
          </div></div>
        )}
      </header>

      <aside className={`rail ${leftOpen ? '' : 'closed'}`}>
        <div className="railtabs">
          {[['orders', 'Orders', 'legion'], ['nations', 'Nations', 'flag'], ['history', 'History', 'history'], ['region', 'Region', 'info']].map(([k, label, icon]) => (
            <button key={k} className={left === k ? 'on' : ''} onClick={() => { setLeft(k); setLeftOpen(true); }}><Icon name={icon} size={14} />{label}</button>
          ))}
          <button className="collapse" onClick={() => setLeftOpen(!leftOpen)} aria-label={leftOpen ? 'Collapse panel' : 'Open panel'}><Icon name={leftOpen ? 'chev-left' : 'chev-right'} size={16} /></button>
        </div>
        <div className="railbody">
          {left === 'orders' && <OrdersTab my={my} units={myUnits} orders={orders} selected={selected} world={world}
            onSelect={(r) => { setSelected(r); setMode('move'); setHelper(null); g.current?.flyTo(r); }}
            onHoldAll={() => { const m = new Map(orders); myUnits.forEach((u) => { if (!m.has(u.region)) m.set(u.region, { kind: 'hold', unit: u.region }); }); commit(m); }}
            onClear={(r) => { const m = new Map(orders); m.delete(r); commit(m); }}
            onStanding={async (s) => { try { const r: any = await api.call('setStanding', s); setMy({ ...my, standing: r }); } catch (e: any) { toast(e.message); } }} />}
          {left === 'nations' && <NationsTab myId={n.id} onMessage={(id) => { setOpenDm(id); setRightOpen(true); }} onLocate={(r) => g.current?.flyTo(r, 2.4)} />}
          {left === 'history' && <HistoryTab myId={n.id} replay={replay} onReplay={(r) => { setReplay(r); finish(); }} />}
          {left === 'region' && <RegionTab region={region} />}
        </div>
      </aside>

      <main className="stagewrap">
        <GlobeHost onReady={(v) => {
          g.current = v;
          v.setWorld(world.owner, world.nations, world.units);
          v.onClick = (r) => handlers.current.onRegionClick(r);
          v.onDrag = (a, b) => handlers.current.onDrag(a, b);
          v.canDragFrom = (r) => !replay && unitAt.get(r)?.nation === myId;
          v.onHover = (r, x, y) => setHover(r === null ? null : { r, x, y });
          const home = n.home[0];
          if (home !== undefined) setTimeout(() => v.flyTo(home, 2.5), 50);
          v.setArrows([...orders.values()].map((o) => toArrow(o, INK, false)));
        }} />
        {replay && <div className="banner">Replay of day {replay.day} · <button className="btn small" onClick={() => g.current?.animateFrom(replay.before)}>Play again</button> <button className="btn small ghost" onClick={() => setReplay(null)}>Back to today</button></div>}
        {!replay && my.protected && !sel && <div className="banner">Newcomer protection: free cities are fair game, other players are not (until day {n.protectedUntil}).</div>}
        {hover && hoverRegion && (
          <div className="tooltip" style={{ left: hover.x, top: hover.y }}>
            <b>{hoverRegion.name}</b> <span className="muted">· {hoverRegion.type === 'sea' ? hoverRegion.terrain === 'deep' ? 'open sea' : 'coastal waters' : hoverRegion.terrain}</span>
            {hoverRegion.holding && <div>Holding{ownerOf(hover.r) ? ` of ${ownerOf(hover.r)!.name}` : ' · free city'}</div>}
            {!hoverRegion.holding && ownerOf(hover.r) && <div>Land of {ownerOf(hover.r)!.name}</div>}
            {hoverUnit && <div>{hoverUnit.nation === 0 ? 'Free-city garrison' : `${cap(hoverUnit.type)} of ${nation(hoverUnit.nation)?.name}`}</div>}
          </div>
        )}
        {sel && radialPos?.visible && !replay && (
          <div className="radial" style={{ left: radialPos.x, top: radialPos.y }}>
            {[
              ['hold', 'Hold', -90, () => { setOrder({ kind: 'hold', unit: sel.region }); finish(); }],
              ['move', 'Move', -30, () => { setMode('move'); setHelper(null); }],
              ['support', 'Supp', 30, () => { setMode('support'); setHelper(null); }],
              ...(sel.type === 'fleet' && map.regions[sel.region].type === 'sea' ? [['convoy', 'Conv', 90, () => { setMode('convoy'); setHelper(null); }]] : []),
              ['x', 'Close', 150, finish],
            ].map(([k, label, ang, fn]: any) => (
              <button key={k} className={mode === k ? 'on' : ''} title={`${label} (${String(k)[0].toUpperCase()})`}
                style={{ left: Math.cos((ang * Math.PI) / 180) * 62, top: Math.sin((ang * Math.PI) / 180) * 62 }} onClick={fn}>
                <Icon name={k} size={17} /><span>{label}</span>
              </button>
            ))}
          </div>
        )}
        <div className="maptools">
          <button className="btn" title="Zoom in" onClick={() => g.current?.controls && (g.current.camera.position.multiplyScalar(0.85))}><Icon name="plus" /></button>
          <button className="btn" title="Zoom out" onClick={() => g.current?.controls && (g.current.camera.position.multiplyScalar(1.15))}><Icon name="minus" /></button>
          <button className="btn" title="Globe or flat map (F)" onClick={toggleFlat}><Icon name={flat ? 'globe' : 'map'} /></button>
          <button className="btn" title="Back to my homeland" onClick={() => n.home[0] !== undefined && g.current?.flyTo(n.home[0], 2.4)}><Icon name="home" /></button>
        </div>
        <div className="legend">
          <svg width="16" height="16"><circle cx="8" cy="8" r="5" fill="none" stroke={INK} strokeWidth="1.6" /></svg><span>Holding</span>
          <Icon name="legion" size={16} /><span>Legion</span>
          <Icon name="fleet" size={16} /><span>Fleet</span>
          <svg width="16" height="16"><path d="M5 14V6l3-2 3 2v8z" fill="#b9c2ca" stroke={INK} /></svg><span>Free city</span>
        </div>
      </main>

      <aside className={`rail right ${rightOpen ? '' : 'closed'}`}>
        <div className="railtabs">
          <button className="collapse" onClick={() => setRightOpen(!rightOpen)} aria-label={rightOpen ? 'Collapse chat' : 'Open chat'}><Icon name={rightOpen ? 'chev-right' : 'chat'} size={16} /></button>
          <button className="on"><Icon name="chat" size={14} />Diplomacy{my.unread > 0 && <span className="pill" style={{ marginLeft: 4, color: 'var(--oxblood)' }}>{my.unread}</span>}</button>
        </div>
        <div className="railbody"><Chat myId={n.id} openDm={openDm} onOpened={() => setOpenDm(null)} /></div>
      </aside>

      <footer className="orderbar">
        <Icon name={mode ?? 'scroll'} />
        <div className="text">{barText}</div>
        <span className="show-sm" style={{ gap: 6 }}>
          <button className={`btn small ${mPanel === 'left' ? 'primary' : 'ghost'}`} onClick={() => { setMPanel('left'); setLeftOpen(true); }}>Orders</button>
          <button className={`btn small ${mPanel === 'right' ? 'primary' : 'ghost'}`} onClick={() => { setMPanel('right'); setRightOpen(true); }}>Chat{my.unread ? ` (${my.unread})` : ''}</button>
        </span>
        <span className="muted hide-sm hints" style={{ fontSize: '0.8rem' }}>
          <span><span className="kbd">Tab</span> next unit</span>
          <span><span className="kbd">H</span><span className="kbd">M</span><span className="kbd">S</span><span className="kbd">C</span> orders</span>
          <span><span className="kbd">Z</span> undo</span>
          <span><span className="kbd">F</span> flat map</span>
          <span><span className="kbd">Space</span> seal</span>
        </span>
      </footer>
    </div>
  );
}

function TickSettings() {
  const { api, world, toast, refreshWorld } = useApp();
  const s = world!.settings;
  const [hour, setHour] = useState(s.tickHourUtc);
  const [every, setEvery] = useState(s.tickEveryMinutes);
  const save = async () => { try { await api.call('setTickSchedule', { hour, minute: 0, everyMinutes: every }); await refreshWorld(); toast('Schedule saved.'); } catch (e: any) { toast(e.message); } };
  return (
    <div style={{ marginTop: '0.6rem' }}>
      <div className="eyebrow">World schedule (admin)</div>
      <div className="row2" style={{ marginTop: '0.4rem' }}>
        <label style={{ margin: 0 }}>Daily tick, UTC hour<input type="number" min={0} max={23} value={hour} onChange={(e) => setHour(Number(e.target.value))} /></label>
        <label style={{ margin: 0 }}>Or every N minutes<input type="number" min={0} value={every} onChange={(e) => setEvery(Number(e.target.value))} /></label>
      </div>
      <p className="muted" style={{ fontSize: '0.75rem' }}>Leave minutes at 0 for one tick a day. A test world can tick every 5 minutes.</p>
      <button className="btn small" onClick={save}>Save schedule</button>
    </div>
  );
}

function toArrow(o: Order, color: string, failed: boolean): Arrow {
  switch (o.kind) {
    case 'hold': return { kind: 'hold', from: o.unit, to: o.unit, color, failed };
    case 'move': return { kind: 'move', from: o.unit, to: o.to, color, failed };
    case 'support': return o.to === undefined ? { kind: 'support', from: o.unit, to: o.target, color, failed } : { kind: 'support', from: o.unit, to: o.to, via: o.target, color, failed };
    case 'convoy': return { kind: 'convoy', from: o.target, to: o.to, color, failed, faint: true };
  }
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export type { Unit };
