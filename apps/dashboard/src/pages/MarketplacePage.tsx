import { CheckCircle2, Circle, ImageOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, EmptyState, ErrorText, Field, PageHeader, Spinner } from '../components/ui';
import { money } from '../lib/format';
import { listingLabels, percent, useListingSummaries, useMarketplaceStatus, useSaveShop } from '../lib/marketplace';

const stepLinks: Record<string, string> = { profile: '/profile', payments: '/settings', first_listing: '/artworks' };

export function MarketplacePage() {
  const status = useMarketplaceStatus();
  const listings = useListingSummaries();
  const saveShop = useSaveShop();
  const [shop, setShop] = useState({ shipsFromCountry: '', handlingDays: 5 });

  useEffect(() => {
    if (status.data) setShop(status.data.shop);
  }, [status.data]);

  if (status.isLoading) return <Spinner />;
  if (!status.data) return <ErrorText error={status.error} />;
  const s = status.data;
  const remaining = s.steps.filter(step => !step.done).length;

  return (
    <>
      <PageHeader
        eyebrow="Sales"
        title={s.marketplaceName}
        description={`List your work on ${s.marketplaceName} next to other artists. Buyers in Ethiopia and abroad can find and buy it; the platform keeps ${percent(s.commissionBps)} of each sale.`}
      />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <section className="card">
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 className="display text-2xl">Get ready to sell</h2>
              <span className="text-sm text-stone-500">{remaining === 0 ? 'All done' : `${remaining} of ${s.steps.length} left`}</span>
            </div>
            <ol className="space-y-2">
              {s.steps.map(step => (
                <li key={step.key} className="flex items-center gap-3 text-sm">
                  {step.done ? <CheckCircle2 size={18} className="shrink-0 text-emerald-600" /> : <Circle size={18} className="shrink-0 text-stone-300" />}
                  <span className={step.done ? 'text-stone-400 line-through' : 'text-stone-800'}>{step.title}</span>
                  {!step.done && stepLinks[step.key] && (
                    <Link to={stepLinks[step.key]!} className="ml-auto text-xs font-medium text-accent-700 hover:underline">
                      Go
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </section>

          <section className="card overflow-x-auto p-0">
            <div className="flex items-baseline justify-between gap-3 px-5 pt-5">
              <h2 className="display text-2xl">Your artworks</h2>
              <p className="text-sm text-stone-500">
                {s.counts.live} live · {s.counts.in_review} in review
              </p>
            </div>
            <p className="px-5 pb-4 pt-1 text-sm text-stone-500">Open an artwork to add its size and details, then send it to the marketplace.</p>
            {listings.data?.length === 0 ? (
              <div className="px-5 pb-5">
                <EmptyState title="No artworks yet">Add your first artwork, publish it, then list it here.</EmptyState>
              </div>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {listings.data?.map(l => (
                    <tr key={l.artworkId} className="border-t border-stone-100">
                      <td className="w-16 py-2 pl-5">
                        <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-stone-100">
                          {l.coverUrl ? <img src={l.coverUrl} alt="" className="h-full w-full object-cover" /> : <ImageOff size={16} className="text-stone-400" />}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <Link to={`/artworks/${l.artworkId}`} className="font-medium hover:underline">
                          {l.title}
                        </Link>
                        {l.status === 'rejected' && l.reviewNote && <p className="text-xs text-red-700">{l.reviewNote}</p>}
                        {l.artworkStatus === 'draft' && <p className="text-xs text-stone-500">Draft: publish it first</p>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-stone-600">{money(l.priceCents, l.currency)}</td>
                      <td className="px-5 py-2 text-right">
                        <Badge tone={listingLabels[l.status].tone}>{listingLabels[l.status].label}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <form
            className="card space-y-4"
            onSubmit={e => {
              e.preventDefault();
              saveShop.mutate(shop);
            }}
          >
            <h2 className="display text-2xl">Shipping</h2>
            <Field label="I ship from" hint="The country your artworks leave from.">
              <input className="input" required minLength={2} value={shop.shipsFromCountry} onChange={e => setShop({ ...shop, shipsFromCountry: e.target.value })} />
            </Field>
            <Field label="Days to pack and hand over" hint="How long after a sale you need before the piece ships.">
              <input
                className="input"
                type="number"
                min={1}
                max={30}
                required
                value={shop.handlingDays}
                onChange={e => setShop({ ...shop, handlingDays: Number(e.target.value) })}
              />
            </Field>
            <ErrorText error={saveShop.error} />
            <div className="flex items-center gap-3">
              <button className="btn-primary" disabled={saveShop.isPending}>
                Save
              </button>
              {saveShop.isSuccess && !saveShop.isPending && <span className="text-sm text-emerald-700">Saved</span>}
            </div>
          </form>
          {s.trusted && (
            <p className="rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              You're a trusted artist: new listings go live without review.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
