import { artStyles, artSubjects } from '@platform/contracts';
import { SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArtworkGrid } from '../components/ArtworkCard';
import { Container, Empty, Spinner } from '../components/ui';
import { useInfo, useSearch } from '../lib/api';
import { setMeta } from '../lib/format';

const sizes = [
  { value: 'small', label: 'Small', hint: 'up to 50 cm' },
  { value: 'medium', label: 'Medium', hint: '50 to 100 cm' },
  { value: 'large', label: 'Large', hint: 'over 100 cm' },
];
const orientations = [
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
  { value: 'square', label: 'Square' },
];
const sorts = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price, low to high' },
  { value: 'price_desc', label: 'Price, high to low' },
];

const labels: Record<string, string> = Object.fromEntries([...sizes, ...orientations].map(o => [o.value, o.label]));

function chipLabel(key: string, value: string) {
  if (key === 'includeSold') return 'Including sold';
  if (key === 'q') return `“${value}”`;
  if (key === 'minPrice') return `From ${value}`;
  if (key === 'maxPrice') return `Up to ${value}`;
  if (key === 'country') return `Ships from ${value}`;
  if (key === 'artist') return `Artist: ${value}`;
  return labels[value] ?? value;
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="border-b border-stone-200 py-5 first:pt-0">
      <p className="eyebrow mb-3">{title}</p>
      {children}
    </div>
  );
}

export function BrowsePage() {
  const [params, setParams] = useSearchParams();
  const search = useSearch(params);
  const info = useInfo();
  const [showFilters, setShowFilters] = useState(false);
  const [price, setPrice] = useState({ min: params.get('minPrice') ?? '', max: params.get('maxPrice') ?? '' });
  const [country, setCountry] = useState(params.get('country') ?? '');

  useEffect(() => {
    setPrice({ min: params.get('minPrice') ?? '', max: params.get('maxPrice') ?? '' });
    setCountry(params.get('country') ?? '');
  }, [params]);

  const q = params.get('q');
  useEffect(() => {
    const name = info.data?.marketplaceName ?? 'Art Marketplace';
    setMeta(q ? `“${q}”: art for sale on ${name}` : `Browse original art for sale on ${name}`);
  }, [q, info.data]);

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const toggle = (key: string, value: string) => set(key, params.get(key) === value ? null : value);
  const applyPrice = () => {
    const next = new URLSearchParams(params);
    for (const [k, v] of [
      ['minPrice', price.min],
      ['maxPrice', price.max],
    ] as const) {
      if (v.trim()) next.set(k, v.trim());
      else next.delete(k);
    }
    if ((price.min || price.max) && !next.get('currency')) next.set('currency', 'ETB');
    setParams(next, { replace: true });
  };

  const items = search.data?.pages.flatMap(p => p.items) ?? [];
  const total = search.data?.pages[0]?.total ?? 0;
  const active = [...params.keys()].filter(k => !['sort'].includes(k));

  const chip = (key: string, value: string, label: string) => (
    <button key={value} type="button" onClick={() => toggle(key, value)} aria-pressed={params.get(key) === value} className={params.get(key) === value ? 'chip-active' : 'chip'}>
      {label}
    </button>
  );

  const filters = (
    <div>
      <Group title="Style">
        <div className="flex flex-wrap gap-2">{artStyles.filter(s => s !== 'Other').map(s => chip('style', s, s))}</div>
      </Group>
      <Group title="Subject">
        <div className="flex flex-wrap gap-2">{artSubjects.filter(s => s !== 'Other').map(s => chip('subject', s, s))}</div>
      </Group>
      <Group title="Size">
        <div className="space-y-1.5">
          {sizes.map(s => (
            <label key={s.value} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={params.get('size') === s.value} onChange={() => toggle('size', s.value)} />
              {s.label} <span className="text-stone-400">{s.hint}</span>
            </label>
          ))}
        </div>
      </Group>
      <Group title="Orientation">
        <div className="flex flex-wrap gap-2">{orientations.map(o => chip('orientation', o.value, o.label))}</div>
      </Group>
      <Group title="Price">
        <div className="flex items-center gap-2">
          <select className="input w-24 px-2" aria-label="Currency" value={params.get('currency') ?? 'ETB'} onChange={e => set('currency', e.target.value)}>
            <option>ETB</option>
            <option>USD</option>
            <option>EUR</option>
            <option>GBP</option>
          </select>
          <input className="input" inputMode="numeric" placeholder="Min" aria-label="Minimum price" value={price.min} onChange={e => setPrice({ ...price, min: e.target.value })} onBlur={applyPrice} />
          <input className="input" inputMode="numeric" placeholder="Max" aria-label="Maximum price" value={price.max} onChange={e => setPrice({ ...price, max: e.target.value })} onBlur={applyPrice} />
        </div>
        <p className="mt-2 text-xs text-stone-500">Shows works priced in the chosen currency.</p>
      </Group>
      <Group title="Ships from">
        <input className="input" placeholder="Country, e.g. Ethiopia" value={country} onChange={e => setCountry(e.target.value)} onBlur={() => set('country', country.trim() || null)} />
      </Group>
      <Group title="Availability">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={params.get('includeSold') === 'true'} onChange={e => set('includeSold', e.target.checked ? 'true' : null)} />
          Include sold works
        </label>
      </Group>
    </div>
  );

  return (
    <Container className="py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-2">Original art for sale</p>
          <h1 className="display text-5xl leading-none">{q ? `“${q}”` : 'Browse art'}</h1>
          <p className="mt-3 text-sm text-stone-500">{search.isLoading ? 'Loading…' : `${total} ${total === 1 ? 'work' : 'works'}`}</p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-secondary lg:hidden" onClick={() => setShowFilters(true)}>
            <SlidersHorizontal size={15} /> Filters{active.length > 0 && ` (${active.length})`}
          </button>
          <select className="input w-auto" aria-label="Sort" value={params.get('sort') ?? 'newest'} onChange={e => set('sort', e.target.value === 'newest' ? null : e.target.value)}>
            {sorts.map(s => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {active.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {active.map(k => (
            <button key={k} className="chip inline-flex items-center gap-1.5" onClick={() => set(k, null)}>
              {chipLabel(k, params.get(k) ?? '')} <X size={13} />
            </button>
          ))}
          <button className="text-sm text-stone-500 underline" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
            Clear all
          </button>
        </div>
      )}

      <div className="grid gap-10 lg:grid-cols-[260px_1fr]">
        <aside className="hidden lg:block">{filters}</aside>
        {showFilters && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="absolute inset-0 bg-stone-950/30" onClick={() => setShowFilters(false)} aria-hidden />
            <div className="relative ml-auto h-full w-[22rem] max-w-[90vw] overflow-y-auto bg-paper p-5 shadow-xl">
              <div className="mb-5 flex items-center justify-between">
                <p className="display text-2xl">Filters</p>
                <button onClick={() => setShowFilters(false)} aria-label="Close filters">
                  <X />
                </button>
              </div>
              {filters}
              <button className="btn-primary mt-5 w-full" onClick={() => setShowFilters(false)}>
                Show {total} {total === 1 ? 'work' : 'works'}
              </button>
            </div>
          </div>
        )}
        <div className="min-w-0">
          {search.isLoading && <Spinner />}
          {search.data && items.length === 0 && (
            <Empty title="Nothing matches yet">Try fewer filters, or a different search word.</Empty>
          )}
          <ArtworkGrid artworks={items} />
          {search.hasNextPage && (
            <div className="mt-4 text-center">
              <button className="btn-secondary px-6" disabled={search.isFetchingNextPage} onClick={() => search.fetchNextPage()}>
                {search.isFetchingNextPage ? 'Loading…' : 'Show more'}
              </button>
            </div>
          )}
        </div>
      </div>
    </Container>
  );
}
