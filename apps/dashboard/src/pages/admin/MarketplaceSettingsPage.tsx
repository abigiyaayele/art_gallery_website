import { COMMISSION_MAX_BPS, COMMISSION_MIN_BPS } from '@platform/contracts';
import { useEffect, useState } from 'react';
import { ErrorText, Field, PageHeader, Spinner } from '../../components/ui';
import { percent, useMarketplaceSettings, useSaveMarketplaceSettings } from '../../lib/marketplace';

export function MarketplaceSettingsPage() {
  const settings = useMarketplaceSettings();
  const save = useSaveMarketplaceSettings();
  const [form, setForm] = useState({ marketplaceName: '', marketplaceDomain: '', commissionBps: 150 });

  useEffect(() => {
    if (settings.data) {
      const { marketplaceName, marketplaceDomain, commissionBps } = settings.data;
      setForm({ marketplaceName, marketplaceDomain, commissionBps });
    }
  }, [settings.data]);

  if (settings.isLoading) return <Spinner />;
  const example = 1_000_000; // 10,000.00 in cents

  return (
    <>
      <PageHeader eyebrow="Platform" title="Marketplace settings" description="The marketplace's name, its domain and the commission it keeps on each sale." />
      <form
        className="card max-w-xl space-y-5"
        onSubmit={e => {
          e.preventDefault();
          save.mutate(form);
        }}
      >
        <Field label="Marketplace name" hint="Shown on the artist sign-up page and, later, the marketplace itself.">
          <input className="input" required maxLength={80} value={form.marketplaceName} onChange={e => setForm({ ...form, marketplaceName: e.target.value })} />
        </Field>
        <Field label="Domain" hint="Leave empty until you have one, e.g. artmarket.et">
          <input
            className="input font-mono"
            placeholder="artmarket.et"
            value={form.marketplaceDomain}
            onChange={e => setForm({ ...form, marketplaceDomain: e.target.value.trim().toLowerCase() })}
          />
        </Field>
        <Field label={`Commission: ${percent(form.commissionBps)}`} hint={`Between ${percent(COMMISSION_MIN_BPS)} and ${percent(COMMISSION_MAX_BPS)}. Applies to new sales.`}>
          <input
            type="range"
            className="w-full accent-stone-900"
            min={COMMISSION_MIN_BPS}
            max={COMMISSION_MAX_BPS}
            step={10}
            value={form.commissionBps}
            onChange={e => setForm({ ...form, commissionBps: Number(e.target.value) })}
          />
        </Field>
        <p className="rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-600">
          On a 10,000 ETB painting the platform keeps {((example * form.commissionBps) / 10_000 / 100).toLocaleString()} ETB and the artist gets{' '}
          {((example * (10_000 - form.commissionBps)) / 10_000 / 100).toLocaleString()} ETB, before payment fees.
        </p>
        <ErrorText error={save.error} />
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={save.isPending}>
            Save settings
          </button>
          {save.isSuccess && !save.isPending && <span className="text-sm text-emerald-700">Saved</span>}
        </div>
      </form>
    </>
  );
}
