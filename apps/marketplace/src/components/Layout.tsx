import { Menu, Search, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { dashboardUrl, useInfo } from '../lib/api';

const nav = [
  { to: '/art', label: 'Browse art' },
  { to: '/artists', label: 'Artists' },
];

export function SearchBox({ autoFocus = false, size = 'md' }: { autoFocus?: boolean; size?: 'md' | 'lg' }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();
  const [q, setQ] = useState(pathname === '/art' ? (params.get('q') ?? '') : '');
  useEffect(() => {
    if (pathname === '/art') setQ(params.get('q') ?? '');
  }, [params, pathname]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = pathname === '/art' ? new URLSearchParams(params) : new URLSearchParams();
    if (q.trim()) next.set('q', q.trim());
    else next.delete('q');
    navigate(`/art?${next}`);
  };

  return (
    <form onSubmit={submit} role="search" className="relative w-full">
      <Search size={size === 'lg' ? 20 : 16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
      <input
        type="search"
        autoFocus={autoFocus}
        aria-label="Search art"
        placeholder="Search by title, artist, medium or style"
        value={q}
        onChange={e => setQ(e.target.value)}
        className={`input rounded-full ${size === 'lg' ? 'py-3.5 pl-11 text-base' : 'pl-10'}`}
      />
    </form>
  );
}

export function Layout() {
  const info = useInfo();
  const name = info.data?.marketplaceName ?? 'Art Marketplace';
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3 md:px-8">
          <Link to="/" className="display shrink-0 text-2xl leading-none text-stone-900">
            {name}
          </Link>
          <nav className="ml-4 hidden items-center gap-1 md:flex">
            {nav.map(n => (
              <NavLink
                key={n.to}
                to={n.to}
                className={({ isActive }) => `rounded-full px-3 py-1.5 text-sm transition ${isActive ? 'bg-stone-900 text-stone-50' : 'text-stone-600 hover:text-stone-900'}`}
              >
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto hidden w-full max-w-sm lg:block">{pathname !== '/' && <SearchBox />}</div>
          <a href={`${dashboardUrl}/apply`} className="btn-secondary ml-auto hidden md:inline-flex lg:ml-0">
            Sell your art
          </a>
          <button className="ml-auto p-1 md:hidden" onClick={() => setOpen(!open)} aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open}>
            {open ? <X /> : <Menu />}
          </button>
        </div>
        {open && (
          <div className="space-y-3 border-t border-stone-200 px-4 py-4 md:hidden">
            <SearchBox />
            {nav.map(n => (
              <Link key={n.to} to={n.to} className="block py-1 text-lg">
                {n.label}
              </Link>
            ))}
            <a href={`${dashboardUrl}/apply`} className="block py-1 text-lg">
              Sell your art
            </a>
          </div>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="mt-20 border-t border-stone-200 bg-canvas">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 md:grid-cols-3 md:px-8">
          <div>
            <p className="display text-2xl">{name}</p>
            <p className="mt-2 max-w-xs text-sm text-stone-600">Original art, straight from the artists who made it.</p>
          </div>
          <div className="text-sm">
            <p className="eyebrow mb-3">Collect</p>
            <ul className="space-y-2 text-stone-700">
              <li>
                <Link to="/art">Browse art</Link>
              </li>
              <li>
                <Link to="/artists">Artists</Link>
              </li>
              <li>
                <Link to="/art?sort=newest">New this week</Link>
              </li>
            </ul>
          </div>
          <div className="text-sm">
            <p className="eyebrow mb-3">For artists</p>
            <ul className="space-y-2 text-stone-700">
              <li>
                <a href={`${dashboardUrl}/apply`}>Apply to sell</a>
              </li>
              <li>
                <a href={`${dashboardUrl}/login`}>Artist sign in</a>
              </li>
            </ul>
          </div>
        </div>
      </footer>
    </div>
  );
}
