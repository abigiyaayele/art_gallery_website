import { ExternalLink, MapPin } from 'lucide-react';
import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { ArtworkGrid } from '../components/ArtworkCard';
import { Container, Spinner } from '../components/ui';
import { useArtist, useInfo } from '../lib/api';
import { setMeta } from '../lib/format';
import { NotFoundPage } from './NotFoundPage';

export function ArtistPage() {
  const { slug = '' } = useParams();
  const artist = useArtist(slug);
  const info = useInfo();
  const a = artist.data;

  useEffect(() => {
    if (a) setMeta(`${a.name}: artworks for sale | ${info.data?.marketplaceName ?? 'Art Marketplace'}`, (a.tagline || a.bio).slice(0, 160));
  }, [a, info.data]);

  if (artist.isLoading) return <Spinner />;
  if (!a) return <NotFoundPage what="Artist" />;
  const available = a.artworks.filter(w => !w.sold);
  const sold = a.artworks.filter(w => w.sold);

  return (
    <>
      <section className="border-b border-stone-200 bg-canvas">
        <Container className="flex flex-col gap-8 py-12 md:flex-row md:items-center">
          <span className="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-100 text-4xl font-semibold text-accent-700">
            {a.photoUrl ? <img src={a.photoUrl} alt={a.name} className="h-full w-full object-cover" /> : a.name.slice(0, 1)}
          </span>
          <div className="max-w-2xl">
            <h1 className="display text-5xl leading-none md:text-6xl">{a.name}</h1>
            {a.tagline && <p className="mt-3 text-lg text-stone-700">{a.tagline}</p>}
            <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-stone-600">
              {a.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin size={14} /> {a.location}
                </span>
              )}
              <span>
                {a.artworkCount} {a.artworkCount === 1 ? 'work' : 'works'} available
              </span>
              {a.websiteUrl && (
                <a href={a.websiteUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 font-medium text-stone-900 hover:underline">
                  Artist's website <ExternalLink size={13} />
                </a>
              )}
            </div>
          </div>
        </Container>
      </section>
      <Container className="py-12">
        {(a.bio || a.statement) && (
          <div className="mb-14 grid gap-8 md:grid-cols-2">
            {a.bio && (
              <section>
                <h2 className="eyebrow mb-3">About</h2>
                <p className="whitespace-pre-line leading-relaxed text-stone-700">{a.bio}</p>
              </section>
            )}
            {a.statement && (
              <section>
                <h2 className="eyebrow mb-3">Statement</h2>
                <p className="display whitespace-pre-line text-2xl leading-snug text-stone-800">{a.statement}</p>
              </section>
            )}
          </div>
        )}
        <h2 className="display mb-6 text-3xl">Available work</h2>
        <ArtworkGrid artworks={available} />
        {sold.length > 0 && (
          <>
            <h2 className="display mb-6 mt-10 text-3xl text-stone-500">Sold</h2>
            <ArtworkGrid artworks={sold} />
          </>
        )}
      </Container>
    </>
  );
}
