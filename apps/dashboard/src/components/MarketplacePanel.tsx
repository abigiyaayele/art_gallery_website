import { artStyles, artSubjects, type ListingDetailsInput, type ListingDto } from '@platform/contracts';
import { useEffect, useState } from 'react';
import { listingLabels, useListing, useListingActions } from '../lib/marketplace';
import { Badge, ErrorText, Field, Spinner } from './ui';

const numberOrNull = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v));
const toText = (n: number | null) => (n === null ? '' : String(n));

function detailsOf(l: ListingDto): ListingDetailsInput {
  return {
    widthCm: l.widthCm,
    heightCm: l.heightCm,
    depthCm: l.depthCm,
    weightKg: l.weightKg,
    framed: l.framed,
    readyToHang: l.readyToHang,
    style: l.style,
    subject: l.subject,
  };
}

/**
 * The artwork's marketplace listing: size, weight and tags buyers filter by,
 * and the button that sends it to review. Lives inside the artwork editor's
 * form, so it uses plain buttons, never a nested form.
 */
export function MarketplacePanel({ artworkId }: { artworkId: string }) {
  const listing = useListing(artworkId);
  const { save, submit, withdraw } = useListingActions(artworkId);
  const [d, setD] = useState<ListingDetailsInput | null>(null);
  const [text, setText] = useState({ widthCm: '', heightCm: '', depthCm: '', weightKg: '' });

  useEffect(() => {
    if (!listing.data) return;
    setD(detailsOf(listing.data));
    setText({
      widthCm: toText(listing.data.widthCm),
      heightCm: toText(listing.data.heightCm),
      depthCm: toText(listing.data.depthCm),
      weightKg: toText(listing.data.weightKg),
    });
  }, [listing.data]);

  if (listing.isLoading || !d) return <Spinner />;
  const l = listing.data!;
  const current: ListingDetailsInput = {
    ...d,
    widthCm: numberOrNull(text.widthCm),
    heightCm: numberOrNull(text.heightCm),
    depthCm: numberOrNull(text.depthCm),
    weightKg: numberOrNull(text.weightKg),
  };
  const dirty = JSON.stringify(current) !== JSON.stringify(detailsOf(l));
  const num = (k: keyof typeof text, label: string) => (
    <Field label={label}>
      <input className="input" inputMode="decimal" value={text[k]} onChange={e => setText({ ...text, [k]: e.target.value })} />
    </Field>
  );
  const listed = l.status === 'live' || l.status === 'in_review';

  return (
    <section className="card space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="display text-xl">Marketplace</h2>
        <Badge tone={listingLabels[l.status].tone}>{listingLabels[l.status].label}</Badge>
      </div>
      {l.status === 'rejected' && l.reviewNote && (
        <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">Reviewer: {l.reviewNote}</p>
      )}
      <div className="grid grid-cols-2 gap-3">
        {num('widthCm', 'Width (cm)')}
        {num('heightCm', 'Height (cm)')}
        {num('depthCm', 'Depth (cm)')}
        {num('weightKg', 'Weight (kg)')}
      </div>
      <Field label="Style">
        <select className="input" value={d.style} onChange={e => setD({ ...d, style: e.target.value as ListingDetailsInput['style'] })}>
          <option value="">Choose…</option>
          {artStyles.map(s => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <Field label="Subject">
        <select className="input" value={d.subject} onChange={e => setD({ ...d, subject: e.target.value as ListingDetailsInput['subject'] })}>
          <option value="">Choose…</option>
          {artSubjects.map(s => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </Field>
      <div className="space-y-1.5 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={d.framed} onChange={e => setD({ ...d, framed: e.target.checked })} /> Framed
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={d.readyToHang} onChange={e => setD({ ...d, readyToHang: e.target.checked })} /> Ready to hang
        </label>
      </div>
      {dirty && (
        <button type="button" className="btn-secondary w-full" disabled={save.isPending} onClick={() => save.mutate(current)}>
          {save.isPending ? 'Saving…' : 'Save marketplace details'}
        </button>
      )}
      <ErrorText error={save.error ?? submit.error ?? withdraw.error} />
      {!dirty && l.missing.length > 0 && !listed && (
        <div className="text-sm">
          <p className="mb-1 font-medium text-stone-700">Before you can list it:</p>
          <ul className="list-disc space-y-0.5 pl-5 text-stone-600">
            {l.missing.map(m => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
      )}
      {!dirty &&
        (listed ? (
          <button type="button" className="btn-ghost w-full" disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>
            {l.status === 'live' ? 'Take off the marketplace' : 'Cancel review'}
          </button>
        ) : (
          <button type="button" className="btn-primary w-full" disabled={submit.isPending || l.missing.length > 0} onClick={() => submit.mutate()}>
            {l.status === 'rejected' ? 'Send for review again' : 'Send to the marketplace'}
          </button>
        ))}
    </section>
  );
}
