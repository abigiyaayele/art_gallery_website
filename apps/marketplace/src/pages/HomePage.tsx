import { ArrowRight } from 'lucide-react';
import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArtistCard } from '../components/ArtistCard';
import { ArtworkGrid } from '../components/ArtworkCard';
import { SearchBox } from '../components/Layout';
import { Container, Empty, Spinner } from '../components/ui';
import { dashboardUrl, useHome } from '../lib/api';
import { setMeta } from '../lib/format';

const priceBands = [
  { label: 'Under 10,000 ETB', qs: 'currency=ETB&maxPrice=10000' },
  { label: '10,000 to 50,000 ETB', qs: 'currency=ETB&minPrice=10000&maxPrice=50000' },
  { label: 'Under $500', qs: 'currency=USD&maxPrice=500' },
  { label: 'Large works', qs: 'size=large' },
];

export function HomePage() {
  const home = useHome();
  const name = home.data?.marketplaceName;

  useEffect(() => {
    if (name) setMeta(`${name}: original art from independent artists`, 'Discover and buy original paintings and artworks straight from the artists who made them.');
  }, [name]);

  return (
    <>
      <section className="relative overflow-hidden border-b border-stone-200 bg-stone-900 text-stone-50">
        <div
          aria-hidden
          className="absolute inset-0 opacity-70"
          style={{
            background:
              'radial-gradient(45% 60% at 15% 30%, #b8562f 0%, transparent 70%), radial-gradient(40% 55% at 85% 70%, #3f5f4a 0%, transparent 70%), radial-gradient(30% 40% at 60% 10%, #d9a441 0%, transparent 70%)',
            filter: 'blur(24px)',
          }}
        />
        <Container className="relative py-20 md:py-28">
          <p className="eyebrow text-stone-300">Original art, direct from the studio</p>
          <h1 className="display mt-4 max-w-3xl text-5xl leading-[0.95] md:text-7xl">Find a work you'll live with for years.</h1>
          <p className="mt-5 max-w-xl text-stone-300">
            Paintings and artworks from independent artists in Ethiopia and beyond. Every piece is one of a kind and comes straight from the artist.
          </p>
          <div className="mt-8 max-w-xl text-stone-900">
            <SearchBox size="lg" />
          </div>
          {home.data && home.data.styles.length > 0 && (
            <div className="mt-5 flex flex-wrap gap-2">
              {home.data.styles.slice(0, 6).map(s => (
                <Link key={s.name} to={`/art?style=${encodeURIComponent(s.name)}`} className="rounded-full border border-white/25 px-3 py-1 text-sm text-stone-100 transition hover:bg-white/10">
                  {s.name}
                </Link>
              ))}
            </div>
          )}
        </Container>
      </section>

      {home.isLoading && <Spinner />}
      {home.data && home.data.totalArtworks === 0 && (
        <Container className="py-16">
          <Empty title="The first works are on their way">
            Artists are setting up their shops.{' '}
            <a className="font-medium text-stone-900 underline" href={`${dashboardUrl}/apply`}>
              Are you an artist?
            </a>
          </Empty>
        </Container>
      )}

      {home.data && home.data.newest.length > 0 && (
        <Container className="py-14">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow mb-2">Just listed</p>
              <h2 className="display text-4xl leading-none">New this week</h2>
            </div>
            <Link to="/art" className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
              See all {home.data.totalArtworks} <ArrowRight size={15} />
            </Link>
          </div>
          <ArtworkGrid artworks={home.data.newest} />
        </Container>
      )}

      <Container className="pb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {priceBands.map(b => (
            <Link key={b.label} to={`/art?${b.qs}`} className="card flex items-center justify-between gap-3 transition hover:shadow-lift">
              <span className="display text-xl">{b.label}</span>
              <ArrowRight size={16} className="text-stone-400" />
            </Link>
          ))}
        </div>
      </Container>

      {home.data && home.data.artists.length > 0 && (
        <Container className="py-14">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="eyebrow mb-2">Meet the makers</p>
              <h2 className="display text-4xl leading-none">Artists</h2>
            </div>
            <Link to="/artists" className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline">
              All artists <ArrowRight size={15} />
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {home.data.artists.map(a => (
              <ArtistCard key={a.slug} artist={a} />
            ))}
          </div>
        </Container>
      )}

      <Container className="pt-6">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-canvas p-8 md:flex-row md:items-center md:p-12">
          <div>
            <h2 className="display text-4xl leading-none">Are you an artist?</h2>
            <p className="mt-3 max-w-lg text-stone-600">Get your own artist page and website, reach collectors at home and abroad, and keep almost all of every sale.</p>
          </div>
          <a href={`${dashboardUrl}/apply`} className="btn-primary px-5 py-3">
            Apply to sell
          </a>
        </div>
      </Container>
    </>
  );
}
