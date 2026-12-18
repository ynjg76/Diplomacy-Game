import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state.tsx';
import { Flag, Icon } from './Art.tsx';

type Channel = { id: string; label: string; kind: string; unread: number };
type Msg = { id: number; channel: string; from: number; body: string; at: number };

export function Chat({ myId, openDm, onOpened }: { myId: number; openDm: number | null; onOpened: () => void }) {
  const { api, world } = useApp();
  const [channels, setChannels] = useState<Channel[]>([]);
  const [current, setCurrent] = useState('world');
  const [dmTo, setDmTo] = useState<number | null>(null);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  const nation = (id: number) => world?.nations.find((n) => n.id === id);

  const loadChannels = () => api.call<Channel[]>('channels').then(setChannels).catch(() => {});
  useEffect(() => { loadChannels(); const i = setInterval(loadChannels, 8000); return () => clearInterval(i); }, []);
  useEffect(() => {
    if (openDm === null) return;
    const id = `dm:${Math.min(myId, openDm)}-${Math.max(myId, openDm)}`;
    setCurrent(id); setDmTo(openDm); onOpened();
  }, [openDm]);
  useEffect(() => {
    setMsgs([]); last.current = 0;
    let alive = true;
    const pull = async () => {
      try {
        const m = await api.call<Msg[]>('messages', { channel: current, after: last.current });
        if (!alive || !m.length) return;
        last.current = m[m.length - 1].id;
        setMsgs((x) => [...x, ...m].slice(-200));
        setTimeout(() => box.current?.scrollTo({ top: box.current.scrollHeight }), 10);
        loadChannels();
      } catch { /* channel may not exist yet */ }
    };
    pull();
    const i = setInterval(pull, 4000);
    return () => { alive = false; clearInterval(i); };
  }, [current]);
  const send = async () => {
    if (!text.trim()) return;
    setErr('');
    try {
      const isNewDm = current.startsWith('dm:') && dmTo !== null;
      await api.call('send', isNewDm ? { to: dmTo, body: text } : { channel: current, body: text });
      setText('');
      const m = await api.call<Msg[]>('messages', { channel: current, after: last.current });
      if (m.length) { last.current = m[m.length - 1].id; setMsgs((x) => [...x, ...m]); }
      setTimeout(() => box.current?.scrollTo({ top: box.current.scrollHeight }), 10);
      loadChannels();
    } catch (x: any) { setErr(x.message); }
  };
  const list = [...channels];
  if (current.startsWith('dm:') && !list.some((c) => c.id === current) && dmTo !== null) list.push({ id: current, label: nation(dmTo)?.name ?? 'Direct', kind: 'dm', unread: 0 });
  return (
    <div className="chat">
      <div className="channels">
        {list.map((c) => (
          <button key={c.id} className={c.id === current ? 'on' : ''} onClick={() => { setCurrent(c.id); if (c.kind === 'dm') setDmTo(Number(c.id.slice(3).split('-').find((x) => Number(x) !== myId))); }}>
            <span style={{ display: 'inline-flex', verticalAlign: '-2px', marginRight: 3 }}>{c.kind === 'dm' ? <Icon name="chat" size={13} /> : c.kind === 'coalition' ? <Icon name="flag" size={13} /> : <Icon name="globe" size={13} />}</span>{c.label}{c.unread > 0 && <span className="badge">{c.unread}</span>}
          </button>
        ))}
      </div>
      <div className="msgs" ref={box}>
        {msgs.length === 0 && <p className="chat-empty">{current.startsWith('dm:') ? 'Start a private conversation. Only the two of you can read it.' : 'No messages yet.'}</p>}
        {msgs.map((m) => {
          if (m.from === 0) return <div key={m.id} className="msg sys">{m.body}</div>;
          const n = nation(m.from);
          return (
            <div key={m.id} className="msg">
              <div className="who">{n && <Flag flag={n.flag} width={18} />}<span style={{ color: n ? `color-mix(in srgb, ${n.color} 62%, var(--ink))` : undefined }}>{n?.name ?? 'Unknown'}</span>{m.from === myId && <small className="muted">(you)</small>}
                <time>{new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time></div>
              <div>{m.body}</div>
            </div>
          );
        })}
      </div>
      {err && <div className="error">{err}</div>}
      <div className="composer">
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Write to your neighbours…" maxLength={800}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} aria-label="Message" />
        <button className="btn small" onClick={send}>Send</button>
      </div>
    </div>
  );
}
