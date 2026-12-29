import type { ApplicationStatus, ArtistApplicationDto } from '@platform/contracts';
import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { Badge, EmptyState, ErrorText, Field, PageHeader, Spinner } from '../../components/ui';
import { date } from '../../lib/format';
import { useApplicationActions, useApplications } from '../../lib/marketplace';

const tabs: { key: ApplicationStatus; label: string }[] = [
  { key: 'pending', label: 'Waiting' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
];

export function ApplicationsPage() {
  const [tab, setTab] = useState<ApplicationStatus>('pending');
  const applications = useApplications(tab);

  return (
    <>
      <PageHeader
        eyebrow="Platform"
        title="Artist applications"
        description="Artists apply from the sign-up page. Approving one creates their workspace, website and login with the password they chose."
      />
      <div className="mb-5 flex flex-wrap gap-2">
        {tabs.map(t => (
          <button key={t.key} className={tab === t.key ? 'chip-active' : 'chip'} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      {applications.isLoading && <Spinner />}
      <ErrorText error={applications.error} />
      {applications.data?.length === 0 && (
        <EmptyState title={tab === 'pending' ? 'No one is waiting' : 'Nothing here yet'}>
          {tab === 'pending' && 'New applications from the sign-up page show up here.'}
        </EmptyState>
      )}
      <div className="space-y-4">
        {applications.data?.map(a => (
          <ApplicationCard key={a.id} application={a} />
        ))}
      </div>
    </>
  );
}

function ApplicationCard({ application: a }: { application: ArtistApplicationDto }) {
  const { approve, reject } = useApplicationActions();
  const [mode, setMode] = useState<'idle' | 'approve' | 'reject'>('idle');
  const [slug, setSlug] = useState(a.suggestedSlug);
  const [themeKey, setThemeKey] = useState('minimal');
  const [note, setNote] = useState('');

  return (
    <article className="card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="display text-2xl leading-tight">{a.name}</h2>
          <p className="text-sm text-stone-500">
            {a.email} · {[a.city, a.country].filter(Boolean).join(', ')} · applied {date(a.createdAt)}
          </p>
        </div>
        {a.status === 'approved' && <Badge tone="green">Approved {date(a.reviewedAt)}</Badge>}
        {a.status === 'rejected' && <Badge tone="red">Rejected {date(a.reviewedAt)}</Badge>}
        {a.existingAccount && <Badge tone="blue">Has an account already</Badge>}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {a.mediums.map(m => (
          <Badge key={m}>{m}</Badge>
        ))}
      </div>
      <p className="whitespace-pre-line text-[15px] leading-relaxed text-stone-700">{a.statement}</p>
      <ul className="space-y-1 text-sm">
        {a.portfolioLinks.map(l => (
          <li key={l}>
            <a href={l} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1.5 break-all text-accent-700 hover:underline">
              {l} <ExternalLink size={13} className="shrink-0" />
            </a>
          </li>
        ))}
      </ul>
      {a.reviewNote && <p className="rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-600">Note: {a.reviewNote}</p>}

      {a.status === 'pending' && mode === 'idle' && (
        <div className="flex flex-wrap gap-2 border-t border-stone-100 pt-4">
          <button className="btn-primary" onClick={() => setMode('approve')}>
            Approve
          </button>
          <button className="btn-secondary" onClick={() => setMode('reject')}>
            Reject
          </button>
        </div>
      )}

      {mode === 'approve' && (
        <form
          className="grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-2"
          onSubmit={e => {
            e.preventDefault();
            approve.mutate({ id: a.id, slug, themeKey, note });
          }}
        >
          <Field label="Workspace slug" hint="Also their website address, e.g. hana → hana.yourplatform.com">
            <input className="input font-mono" required pattern="[a-z0-9]+(-[a-z0-9]+)*" minLength={3} maxLength={40} value={slug} onChange={e => setSlug(e.target.value)} />
          </Field>
          <Field label="Website theme">
            <select className="input" value={themeKey} onChange={e => setThemeKey(e.target.value)}>
              <option value="minimal">Minimal</option>
              <option value="atelier">Atelier</option>
            </select>
          </Field>
          <div className="sm:col-span-2">
            <ErrorText error={approve.error} />
          </div>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn-primary" disabled={approve.isPending}>
              {approve.isPending ? 'Creating workspace…' : 'Approve and create workspace'}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setMode('idle')}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {mode === 'reject' && (
        <form
          className="space-y-3 border-t border-stone-100 pt-4"
          onSubmit={e => {
            e.preventDefault();
            reject.mutate({ id: a.id, note });
          }}
        >
          <Field label="Reason" hint="Kept with the application.">
            <textarea className="input min-h-20" required value={note} onChange={e => setNote(e.target.value)} />
          </Field>
          <ErrorText error={reject.error} />
          <div className="flex gap-2">
            <button className="btn-danger" disabled={reject.isPending}>
              Reject application
            </button>
            <button type="button" className="btn-ghost" onClick={() => setMode('idle')}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </article>
  );
}
