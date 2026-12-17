import { useApp, go } from '../state.tsx';
import { Seal } from './Art.tsx';

export function TopNav() {
  const { me, api, refreshMe } = useApp();
  return (
    <header className="topnav">
      <a className="brand" href="#/"><Seal size={30} /> Oathbound</a>
      <nav>
        <a href="#/chronicle">Chronicle</a>
        <a href="#/rules">How to play</a>
        {me ? (
          <>
            <a href="#/play">{me.nationId ? 'Your nation' : 'Found a nation'}</a>
            <button className="btn small ghost" onClick={async () => { await api.call('logout'); await refreshMe(); go('/'); }}>Log out</button>
          </>
        ) : (
          <>
            <a href="#/login">Log in</a>
            <a className="btn small primary" href="#/signup">Join the world</a>
          </>
        )}
      </nav>
    </header>
  );
}
