import type { MarketplaceArtistCardDto } from '@platform/contracts';
import { Link } from 'react-router-dom';

export function ArtistCard({ artist: a }: { artist: MarketplaceArtistCardDto }) {
  const covers = [...a.covers, ...Array(3).fill(null)].slice(0, 3) as (string | null)[];
  return (
    <Link to={`/artists/${a.slug}`} className="group block rounded-2xl border border-stone-200/80 bg-white p-3 shadow-soft transition hover:shadow-lift">
      <div className="grid aspect-[3/2] grid-cols-3 grid-rows-2 gap-1.5 overflow-hidden rounded-xl">
        {covers.map((c, i) => (
          <div key={i} className={`bg-stone-100 ${i === 0 ? 'col-span-2 row-span-2' : ''}`}>
            {c && <img src={c} alt="" loading="lazy" className="h-full w-full object-cover" />}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-3 px-1 pb-1">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent-100 text-sm font-semibold text-accent-700">
          {a.photoUrl ? <img src={a.photoUrl} alt="" className="h-full w-full object-cover" /> : a.name.slice(0, 1)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium group-hover:underline">{a.name}</p>
          <p className="truncate text-sm text-stone-500">
            {[a.location, `${a.artworkCount} ${a.artworkCount === 1 ? 'work' : 'works'}`].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
    </Link>
  );
}
