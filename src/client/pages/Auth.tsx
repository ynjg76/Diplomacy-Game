import { useState } from 'react';
import { useApp, go } from '../state.tsx';
import { TopNav } from '../components/Nav.tsx';

export function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const { api, refreshMe, toast } = useApp();
  const [f, setF] = useState({ username: '', email: '', login: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r: any = mode === 'signup'
        ? await api.call('signup', { username: f.username, email: f.email, password: f.password })
        : await api.call('login', { login: f.login, password: f.password });
      await refreshMe();
      toast(mode === 'signup' ? `Welcome to Veyra, ${r.me.username}.` : `Welcome back, ${r.me.username}.`);
      go(r.me.nationId ? '/play' : '/found');
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <>
      <TopNav />
      <div className="authwrap">
        <form className="card deckle authcard" onSubmit={submit}>
          <div className="tabs">
            <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => go('/signup')}>Sign up</button>
            <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => go('/login')}>Log in</button>
          </div>
          <h2>{mode === 'signup' ? 'Take your oath' : 'Return to Veyra'}</h2>
          {mode === 'signup' ? (
            <>
              <label htmlFor="u">Username</label><input id="u" autoComplete="username" value={f.username} onChange={set('username')} required />
              <label htmlFor="e">Email</label><input id="e" type="email" autoComplete="email" value={f.email} onChange={set('email')} required />
            </>
          ) : (
            <><label htmlFor="l">Email or username</label><input id="l" autoComplete="username" value={f.login} onChange={set('login')} required /></>
          )}
          <label htmlFor="p">Password</label>
          <input id="p" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} minLength={8} value={f.password} onChange={set('password')} required />
          {err && <div className="error" role="alert">{err}</div>}
          <div style={{ display: 'flex', gap: '0.6rem', marginTop: '1.2rem', alignItems: 'center' }}>
            <button className="btn primary" disabled={busy}>{mode === 'signup' ? 'Create account' : 'Log in'}</button>
            {mode === 'login' && <button type="button" className="btn ghost small" onClick={() => setShowReset(!showReset)}>Forgot password?</button>}
          </div>
          {showReset && <p className="muted" style={{ fontSize: '0.88rem' }}>Password reset by email needs a mail service, which this prototype does not have yet. Ask the world admin to help for now.</p>}
          <hr className="rule" />
          <p className="muted" style={{ fontSize: '0.85rem', margin: 0 }}>Google and Discord sign-in arrive with the hosted version. The first account on a new world becomes its admin.</p>
        </form>
      </div>
    </>
  );
}
