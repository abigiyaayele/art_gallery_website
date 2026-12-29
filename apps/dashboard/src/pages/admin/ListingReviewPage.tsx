import type { ReviewQueueItemDto } from '@platform/contracts';
import { ImageOff } from 'lucide-react';
import { useState } from 'react';
import { Badge, EmptyState, ErrorText, Field, PageHeader, Spinner } from '../../components/ui';
import { date, money } from '../../lib/format';
import { useReviewActions, useReviewQueue } from '../../lib/marketplace';

export function ListingReviewPage() {
  const queue = useReviewQueue();
  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="Listing review"
        description="Artworks artists have sent to the marketplace, oldest first. Approve to put them live, or send them back with a note."
      />
      {queue.isLoading && <Spinner />}
      <ErrorText error={queue.error} />
      {queue.data?.length === 0 && <EmptyState title="All caught up">New submissions show up here.</EmptyState>}
      <div className="grid gap-4 lg:grid-cols-2">
        {queue.data?.map(item => (
          <ReviewCard key={item.artworkId} item={item} />
        ))}
      </div>
    </>
  );
}

function ReviewCard({ item }: { item: ReviewQueueItemDto }) {
  const { approve, reject, trust } = useReviewActions();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const size = item.widthCm && item.heightCm ? `${item.widthCm} × ${item.heightCm} cm` : '';

  return (
    <article className="card flex flex-col gap-4 sm:flex-row">
      <div className="flex aspect-square w-full shrink-0 items-center justify-center overflow-hidden rounded-xl bg-stone-100 sm:w-40">
        {item.coverUrl ? <img src={item.coverUrl} alt="" className="h-full w-full object-cover" /> : <ImageOff className="text-stone-400" />}
      </div>
      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <h2 className="display text-xl leading-tight">{item.title}</h2>
          <p className="text-sm text-stone-500">
            by {item.artistName} · sent {date(item.submittedAt)}
          </p>
        </div>
        <p className="text-sm text-stone-700">{[item.medium, size, money(item.priceCents, item.currency)].filter(Boolean).join(' · ')}</p>
        <div className="flex flex-wrap gap-1.5">
          {item.style && <Badge>{item.style}</Badge>}
          {item.subject && <Badge>{item.subject}</Badge>}
        </div>
        {rejecting ? (
          <form
            className="space-y-2"
            onSubmit={e => {
              e.preventDefault();
              reject.mutate({ id: item.artworkId, note });
            }}
          >
            <Field label="What should the artist change?">
              <textarea className="input min-h-20" required value={note} onChange={e => setNote(e.target.value)} />
            </Field>
            <ErrorText error={reject.error} />
            <div className="flex gap-2">
              <button className="btn-danger" disabled={reject.isPending}>
                Send back
              </button>
              <button type="button" className="btn-ghost" onClick={() => setRejecting(false)}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary" disabled={approve.isPending} onClick={() => approve.mutate(item.artworkId)}>
              Approve
            </button>
            <button className="btn-secondary" onClick={() => setRejecting(true)}>
              Needs changes
            </button>
            <button
              className="btn-ghost text-xs"
              disabled={trust.isPending || trust.isSuccess}
              title="Future artworks from this artist go live without review"
              onClick={() => confirm(`Trust ${item.artistName}? Their next artworks will go live without review.`) && trust.mutate(item.tenantId)}
            >
              {trust.isSuccess ? 'Artist trusted' : 'Trust this artist'}
            </button>
          </div>
        )}
        <ErrorText error={approve.error ?? trust.error} />
      </div>
    </article>
  );
}
