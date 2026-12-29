import type { MarketplaceArtworkCardDto } from '@platform/contracts';
import { Link } from 'react-router-dom';
import { priceLabel, sizeLabel } from '../lib/format';

export function ArtworkCard({ artwork: a }: { artwork: MarketplaceArtworkCardDto }) {
  const ratio = a.image?.width && a.image?.height ? `${a.image.width} / ${a.image.height}` : '4 / 5';
  const size = a.widthCm && a.heightCm ? sizeLabel(a).split(' (')[0] : '';
  return (
    <article className="group mb-8 break-inside-avoid">
      <Link to={`/art/${a.artist.slug}/${a.slug}`} className="block">
        <div className="overflow-hidden rounded-xl bg-stone-200" style={{ aspectRatio: ratio }}>
          {a.image ? (
            <img
              src={a.image.medium}
              alt={a.image.alt}
              loading="lazy"
              className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.02]"
            />
          ) : null}
        </div>
        <div className="mt-3 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate font-medium text-stone-900">{a.title}</h3>
            <p className="truncate text-sm text-stone-600">{a.artist.name}</p>
            <p className="truncate text-xs text-stone-500">{[a.medium, size].filter(Boolean).join(' · ')}</p>
          </div>
          <p className="shrink-0 text-sm font-medium">
            {a.sold ? (
              <span className="text-stone-500">Sold</span>
            ) : (
              <>
                {a.price?.onSale && <span className="mr-1.5 font-normal text-stone-400 line-through">{priceLabel({ ...a.price, effectiveCents: a.price.regularCents })}</span>}
                {priceLabel(a.price)}
              </>
            )}
          </p>
        </div>
      </Link>
    </article>
  );
}

export function ArtworkGrid({ artworks }: { artworks: MarketplaceArtworkCardDto[] }) {
  return (
    <div className="columns-2 gap-4 sm:gap-6 md:columns-3 xl:columns-4">
      {artworks.map(a => (
        <ArtworkCard key={`${a.artist.slug}/${a.slug}`} artwork={a} />
      ))}
    </div>
  );
}
