import { useEffect, useState, lazy, Suspense } from 'react';
import { HashRouter, NavLink, Route, Routes, Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ContentProvider, Emblem, ToastProvider, useContent, useUser, isAdmin, Modal } from './ui/kit';
import { ONLINE, auth, loginProviders } from './lib/api';
import { LOCAL_USERS } from './lib/localStore';
import Home from './pages/Home';

const SetMaker = lazy(() => import('./pages/SetMaker'));
const Randomizer = lazy(() => import('./pages/Randomizer'));
const DraftNew = lazy(() => import('./pages/DraftNew'));
const DraftRoom = lazy(() => import('./pages/DraftRoom'));
const Tournaments = lazy(() => import('./pages/Tournaments'));
const TournamentPage = lazy(() => import('./pages/TournamentPage'));
const Maps = lazy(() => import('./pages/Maps'));
const Rules = lazy(() => import('./pages/Rules'));
const Admin = lazy(() => import('./pages/Admin'));
const Stream = lazy(() => import('./pages/Stream'));

function AuthDone() {
  const [qs] = useSearchParams();
  const nav = useNavigate();
  const [err, setErr] = useState('');
  const back = (() => { try { return sessionStorage.getItem('shc2arena:loginFrom') || '/'; } catch { return '/'; } })();
  useEffect(() => {
    const at = qs.get('at'), rt = qs.get('rt');
    if (qs.get('error')) return;
    if (!at || !rt) { nav('/'); return; }
    // replace: the login tokens must not stay in the browser history
    auth.fromTokens(at, rt).then(() => nav(back, { replace: true }), (e) => setErr((e as Error).message));
  }, [qs, nav, back]);
  const msg = qs.get('error') ?? err;
  return msg
    ? <div className="panel stack" style={{ maxWidth: 640 }}><h2>Login failed</h2><p className="err">{msg}</p><p><Link className="btn" to="/" replace>Back to the start page</Link></p></div>
    : <p className="muted">Logging you in…</p>;
}

function LoginBox({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [prov, setProv] = useState<Record<string, boolean> | null>(null);
  useEffect(() => { loginProviders().then(setProv); }, []);
  const loc = useLocation();
  // after logging in, come back to the page the player was on (e.g. a tournament he wants to sign up for)
  useEffect(() => { try { sessionStorage.setItem('shc2arena:loginFrom', loc.pathname + loc.search); } catch { /* ignore */ } }, [loc]);
  return (
    <Modal onClose={onClose}>
      <h2>Log in</h2>
      <p className="muted">You only need an account to run tournaments, play in them, or manage the site. Drafts and randomizers work without one.</p>
      <div className="stack">
        <button className="btn big primary" onClick={() => auth.steam()}>Continue with Steam</button>
        {prov?.discord && <button className="btn big" onClick={() => auth.discord()}>Continue with Discord</button>}
        {prov?.google && <button className="btn big" onClick={() => auth.google()}>Continue with Google</button>}
        {prov?.email !== false && <><hr className="sep" />
        {sent ? <p className="note">Check your email for a login link.</p> : (
          <form className="row" onSubmit={async (e) => { e.preventDefault(); try { await auth.email(email); setSent(true); } catch (x) { setErr((x as Error).message); } }}>
            <input type="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
            <button className="btn">Email me a link</button>
          </form>
        )}</>}
        {err && <p className="err">{err}</p>}
      </div>
    </Modal>
  );
}

function Shell() {
  const { site } = useContent();
  const user = useUser();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [login, setLogin] = useState(false);
  const stream = loc.pathname.startsWith('/stream');
  useEffect(() => { document.body.classList.toggle('stream', stream); }, [stream]);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { // a tab title per page (the draft room sets its own, with the player names)
    const p = loc.pathname;
    const page = p === '/draft/new' ? 'New draft' : p === '/set' ? 'Set maker' : p === '/randomizer' ? 'Map-rule randomizer' : p === '/tournaments' ? 'Tournaments'
      : p === '/maps' ? 'Maps' : p === '/rules' ? 'Rules' : p === '/admin' ? 'Admin' : '';
    if (!p.startsWith('/draft/') || p === '/draft/new') document.title = page ? `${page} · ${site.name}` : site.name;
  }, [loc.pathname, site.name]);
  return (
    <>
      {!ONLINE && (
        <div className="mode-bar">
          <span>Test mode — data stays in this browser. Open player links in other tabs to try a draft.</span>
          <label className="row" style={{ gap: 6 }}>Acting as
            <select value={user?.id ?? ''} onChange={(e) => auth.localAs(e.target.value || null)} style={{ width: 'auto', minHeight: 28, padding: '2px 6px' }}>
              <option value="">Visitor (not logged in)</option>
              {LOCAL_USERS.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role === 'head' ? 'head admin' : u.role})</option>)}
            </select>
          </label>
        </div>
      )}
      <header className="top">
        <Link to="/" className="brand"><Emblem />{site.name}</Link>
        <button className="btn small ghost menu-btn" aria-expanded={open} onClick={() => setOpen(!open)}>Menu</button>
        <nav className={'nav' + (open ? ' open' : '')} aria-label="Main">
          <NavLink to="/draft/new">Draft</NavLink>
          <NavLink to="/set">Set maker</NavLink>
          <NavLink to="/randomizer">Map-rule randomizer</NavLink>
          <NavLink to="/tournaments">Tournaments</NavLink>
          <NavLink to="/maps">Maps</NavLink>
          <NavLink to="/rules">Rules</NavLink>
          {isAdmin(user) && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="who">
          {user ? (
            <>
              <span className="small">{user.name}{user.role !== 'player' && <span className="chip official" style={{ marginLeft: 6 }}>{user.role === 'head' ? 'head admin' : 'admin'}</span>}</span>
              {ONLINE && <button className="btn small ghost" onClick={() => auth.signOut()}>Log out</button>}
            </>
          ) : ONLINE ? <button className="btn small" onClick={() => setLogin(true)}>Log in</button> : null}
        </div>
      </header>
      <main>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/set" element={<SetMaker />} />
            <Route path="/randomizer" element={<Randomizer />} />
            <Route path="/draft/new" element={<DraftNew />} />
            <Route path="/draft/:id" element={<DraftRoom />} />
            <Route path="/tournaments" element={<Tournaments />} />
            <Route path="/t/:id" element={<TournamentPage />} />
            <Route path="/maps" element={<Maps />} />
            <Route path="/rules" element={<Rules />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/stream/:kind/:id" element={<Stream />} />
            <Route path="/auth" element={<AuthDone />} />
            <Route path="*" element={<div className="panel"><h2>Page not found</h2><p><Link to="/">Go to the start page</Link></p></div>} />
          </Routes>
        </Suspense>
      </main>
      <footer>
        <span>{site.name} — made by <a href="https://steamcommunity.com/profiles/76561199489952592/" target="_blank" rel="noreferrer">PegaSuS22</a></span>
        {site.steamGroup && <a href={site.steamGroup} target="_blank" rel="noreferrer">Steam group chat</a>}
        {site.discord && <a href={site.discord} target="_blank" rel="noreferrer">Discord</a>}
        {site.youtube && <a href={site.youtube} target="_blank" rel="noreferrer">YouTube</a>}
        <Link to="/rules">Rules</Link>
      </footer>
      {login && <LoginBox onClose={() => setLogin(false)} />}
    </>
  );
}

export default function App() {
  return (
    <HashRouter>
      <ContentProvider>
        <ToastProvider>
          <Shell />
        </ToastProvider>
      </ContentProvider>
    </HashRouter>
  );
}
