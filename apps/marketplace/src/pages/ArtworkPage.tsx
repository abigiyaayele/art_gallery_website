import type { MarketplaceImageDto } from '@platform/contracts';
import { MapPin, Package, Truck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArtworkGrid } from '../components/ArtworkCard';
import { InquiryForm } from '../components/InquiryForm';
import { Container, Spinner } from '../components/ui';
import { ApiRequestError, useArtwork, useInfo } from '../lib/api';
import { money, priceLabel, setMeta, sizeLabel } from '../lib/format';
import { NotFoundPage } from './NotFoundPage';

function Gallery({ images, title }: { images: MarketplaceImageDto[]; title: string }) {
  const [index, setIndex] = useState(0);
  const current = images[index];
  if (!current) return <div className="aspect-[4/5] rounded-2xl bg-stone-200" aria-label={`No photo of ${title} yet`} />;
  return (
    <div>
      <div className="flex items-center justify-center rounded-2xl bg-canvas p-4 md:p-10">
        <img src={current.large} alt={current.alt} className="max-h-[75vh] w-auto rounded shadow-lift" width={current.width ?? undefined} height={current.height ?? undefined} />
      </div>
      {images.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {images.map((img, i) => (
            <button
              key={img.thumb}
              onClick={() => setIndex(i)}
              aria-label={`Photo ${i + 1}`}
              aria-current={i === index}
              className={`h-20 w-20 shrink-0 overflow-hidden rounded-lg ring-2 ${i === index ? 'ring-stone-900' : 'ring-transparent opacity-70 hover:opacity-100'}`}
            >
              <img src={img.thumb} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function ArtworkPage() {
  const { artist = '', slug = '' } = useParams();
  const artwork = useArtwork(artist, slug);
  const info = useInfo();
  const a = artwork.data;

  useEffect(() => {
    if (a) setMeta(`${a.seoTitle} | ${info.data?.marketplaceName ?? 'Tibeb Art'}`, a.seoDescription);
  }, [a, info.data]);

  if (artwork.isLoading) return <Spinner />;
  if (artwork.error instanceof ApiRequestError && artwork.error.status === 404) return <NotFoundPage what="Artwork" />;
  if (!a) return <NotFoundPage what="Artwork" />;

  const facts = [
    ['Medium', a.medium],
    ['Size', sizeLabel(a)],
    ['Weight', a.weightKg ? `${a.weightKg} kg` : ''],
    ['Year', a.year ? String(a.year) : ''],
    ['Style', a.style],
    ['Subject', a.subject],
    ['Framing', a.framed ? 'Framed' : 'Not framed'],
    ['Ready to hang', a.readyToHang ? 'Yes' : 'No'],
  ].filter(([, v]) => v);

  return (
    <>
      <Container className="py-8">
        <nav className="mb-6 text-sm text-stone-500" aria-label="Breadcrumb">
          <Link to="/art" className="hover:underline">
            Art
          </Link>
          {a.style && (
            <>
              {' / '}
              <Link to={`/art?style=${encodeURIComponent(a.style)}`} className="hover:underline">
                {a.style}
              </Link>
            </>
          )}
        </nav>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Gallery images={a.images} title={a.title} />
          <div className="space-y-8">
            <div>
              <h1 className="display text-5xl leading-none">{a.title}</h1>
              <p className="mt-3 text-lg">
                by{' '}
                <Link to={`/artists/${a.artist.slug}`} className="font-medium underline-offset-4 hover:underline">
                  {a.artist.name}
                </Link>
              </p>
              <p className="mt-1 text-sm text-stone-500">{[a.medium, sizeLabel(a)].filter(Boolean).join(' · ')}</p>
            </div>

            <div className="card space-y-4">
              {a.sold ? (
                <p className="display text-3xl text-stone-500">Sold</p>
              ) : (
                <div className="flex items-baseline gap-3">
                  <p className="display text-4xl">{priceLabel(a.price)}</p>
                  {a.price?.onSale && <p className="text-stone-400 line-through">{money(a.price.regularCents, a.price.currency)}</p>}
                  {a.price?.onSale && a.price.percentOff && <span className="rounded-full bg-accent-50 px-2 py-0.5 text-xs font-medium text-accent-700">{a.price.percentOff}% off</span>}
                </div>
              )}
              <ul className="space-y-2 text-sm text-stone-600">
                {a.shipsFromCountry && (
                  <li className="flex items-center gap-2">
                    <MapPin size={15} className="shrink-0 text-stone-400" /> Ships from {a.shipsFromCountry}
                  </li>
                )}
                <li className="flex items-center gap-2">
                  <Package size={15} className="shrink-0 text-stone-400" /> Packed and handed to the courier within {a.handlingDays} days
                </li>
                <li className="flex items-center gap-2">
                  <Truck size={15} className="shrink-0 text-stone-400" /> Shipping is quoted by the artist for your address
                </li>
              </ul>
              {!a.sold && (
                <div className="border-t border-stone-100 pt-4">
                  <p className="mb-3 font-medium">Ask {a.artist.name.split(' ')[0]} to buy this work</p>
                  <InquiryForm artist={a.artist.slug} artwork={a.slug} artistName={a.artist.name} title={a.title} />
                  <p className="mt-3 text-xs text-stone-500">Online checkout is coming soon. For now the artist replies by email to arrange payment and shipping.</p>
                </div>
              )}
            </div>

            {(a.description || a.story) && (
              <section className="space-y-3">
                <h2 className="display text-2xl">About the work</h2>
                {a.description && <p className="whitespace-pre-line leading-relaxed text-stone-700">{a.description}</p>}
                {a.story && <p className="whitespace-pre-line leading-relaxed text-stone-600">{a.story}</p>}
              </section>
            )}

            <section>
              <h2 className="display mb-3 text-2xl">Details</h2>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                {facts.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-stone-500">{k}</dt>
                    <dd className="font-medium text-stone-800">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <Link to={`/artists/${a.artistProfile.slug}`} className="card flex items-center gap-4 transition hover:shadow-lift">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-100 font-semibold text-accent-700">
                {a.artistProfile.photoUrl ? <img src={a.artistProfile.photoUrl} alt="" className="h-full w-full object-cover" /> : a.artistProfile.name.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="font-medium">{a.artistProfile.name}</p>
                <p className="truncate text-sm text-stone-500">{a.artistProfile.tagline || a.artistProfile.location}</p>
                <p className="mt-1 text-sm font-medium text-accent-700">See all {a.artistProfile.artworkCount} works</p>
              </div>
            </Link>
          </div>
        </div>
      </Container>

      {a.moreFromArtist.length > 0 && (
        <Container className="pt-16">
          <h2 className="display mb-6 text-3xl">More from {a.artist.name}</h2>
          <ArtworkGrid artworks={a.moreFromArtist} />
        </Container>
      )}
      {a.similar.length > 0 && (
        <Container className="pt-10">
          <h2 className="display mb-6 text-3xl">You might also like</h2>
          <ArtworkGrid artworks={a.similar} />
        </Container>
      )}
    </>
  );
}
