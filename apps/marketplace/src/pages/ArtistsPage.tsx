import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ArtistCard } from '../components/ArtistCard';
import { Container, Empty, Spinner } from '../components/ui';
import { useArtists, useInfo } from '../lib/api';
import { setMeta } from '../lib/format';

export function ArtistsPage() {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const artists = useArtists(debounced);
  const info = useInfo();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 250);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setMeta(`Artists | ${info.data?.marketplaceName ?? 'Art Marketplace'}`), [info.data]);

  return (
    <Container className="py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-2">Meet the makers</p>
          <h1 className="display text-5xl leading-none">Artists</h1>
        </div>
        <div className="relative w-full max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
          <input type="search" className="input rounded-full pl-10" placeholder="Name or city" aria-label="Search artists" value={q} onChange={e => setQ(e.target.value)} />
        </div>
      </div>
      {artists.isLoading && <Spinner />}
      {artists.data?.length === 0 && <Empty title="No artists found">Try another name or city.</Empty>}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {artists.data?.map(a => (
          <ArtistCard key={a.slug} artist={a} />
        ))}
      </div>
    </Container>
  );
}
