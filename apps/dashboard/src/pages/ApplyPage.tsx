import { CheckCircle2, Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ErrorText, Field } from '../components/ui';
import { api } from '../lib/api';
import { percent, useMarketplaceInfo } from '../lib/marketplace';

const mediumOptions = ['Oil', 'Acrylic', 'Watercolour', 'Mixed media', 'Drawing', 'Printmaking', 'Photography', 'Sculpture', 'Digital', 'Textile'];

const blank = {
  name: '',
  email: '',
  password: '',
  country: 'Ethiopia',
  city: '',
  statement: '',
  website: '',
};

export function ApplyPage() {
  const info = useMarketplaceInfo();
  const [form, setForm] = useState(blank);
  const [mediums, setMediums] = useState<string[]>([]);
  const [links, setLinks] = useState<string[]>(['']);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof blank) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const name = info.data?.marketplaceName ?? 'the marketplace';

  const toggleMedium = (m: string) => setMediums(mediums.includes(m) ? mediums.filter(x => x !== m) : [...mediums, m]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/public/marketplace/applications', {
        method: 'POST',
        json: { ...form, mediums, portfolioLinks: links.map(l => l.trim()).filter(Boolean) },
      });
      setDone(true);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <div className="relative hidden overflow-hidden bg-stone-900 p-12 text-stone-50 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="absolute inset-0 opacity-80"
          style={{
            background:
              'radial-gradient(55% 45% at 25% 30%, #3f5f4a 0%, transparent 70%), radial-gradient(50% 45% at 75% 75%, #b8562f 0%, transparent 70%), radial-gradient(35% 30% at 70% 20%, #d9a441 0%, transparent 70%)',
            filter: 'blur(20px)',
          }}
        />
        <p className="eyebrow relative text-stone-300">Sell on {name}</p>
        <div className="relative max-w-md space-y-6">
          <p className="display text-6xl leading-[0.95]">Show your work to collectors everywhere.</p>
          <ul className="space-y-3 text-stone-200">
            <li>Your own artist page and website, included.</li>
            <li>Buyers in Ethiopia and abroad pay online; your share goes straight to your bank.</li>
            <li>{info.data ? `We keep only ${percent(info.data.commissionBps)} of each sale.` : 'A small commission on each sale, nothing up front.'}</li>
          </ul>
        </div>
      </div>
      <div className="flex justify-center px-4 py-12">
        {done ? (
          <div className="w-full max-w-md space-y-5 self-center text-center">
            <CheckCircle2 className="mx-auto text-emerald-600" size={44} />
            <h1 className="display text-4xl leading-none">Application sent</h1>
            <p className="text-stone-600">
              Thank you, {form.name.split(' ')[0]}. We review every application by hand. Once you're approved, sign in with the email and password you just
              chose.
            </p>
            <Link to="/login" className="btn-primary inline-flex">
              Go to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="w-full max-w-lg space-y-5">
            <div>
              <p className="eyebrow mb-2">For artists</p>
              <h1 className="display text-5xl leading-none">Apply to sell</h1>
              <p className="mt-3 text-sm text-stone-500">
                Tell us about yourself and share where we can see your work. Already approved?{' '}
                <Link to="/login" className="font-medium text-stone-900 underline">
                  Sign in
                </Link>
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Your name">
                <input className="input" required autoComplete="name" value={form.name} onChange={set('name')} />
              </Field>
              <Field label="Email">
                <input className="input" type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
              </Field>
            </div>
            <Field label="Choose a password" hint="At least 10 characters. You'll use it to sign in once approved.">
              <input className="input" type="password" required minLength={10} autoComplete="new-password" value={form.password} onChange={set('password')} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Country">
                <input className="input" required value={form.country} onChange={set('country')} />
              </Field>
              <Field label="City">
                <input className="input" value={form.city} onChange={set('city')} />
              </Field>
            </div>
            <fieldset>
              <legend className="label">What do you work in?</legend>
              <div className="flex flex-wrap gap-2">
                {mediumOptions.map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMedium(m)}
                    aria-pressed={mediums.includes(m)}
                    className={mediums.includes(m) ? 'chip-active' : 'chip'}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </fieldset>
            <Field label="About your work" hint="A few sentences: what you make, how, and why.">
              <textarea className="input min-h-28" required minLength={40} maxLength={2000} value={form.statement} onChange={set('statement')} />
            </Field>
            <fieldset className="space-y-2">
              <legend className="label">Where can we see your work?</legend>
              <p className="-mt-1 text-xs text-stone-500">Your website, Instagram, or an online portfolio. Up to 5 links.</p>
              {links.map((l, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    className="input"
                    type="url"
                    required={i === 0}
                    placeholder="https://"
                    value={l}
                    onChange={e => setLinks(links.map((x, j) => (j === i ? e.target.value : x)))}
                    aria-label={`Link ${i + 1}`}
                  />
                  {links.length > 1 && (
                    <button type="button" className="btn-ghost px-2" onClick={() => setLinks(links.filter((_, j) => j !== i))} aria-label="Remove link">
                      <X size={16} />
                    </button>
                  )}
                </div>
              ))}
              {links.length < 5 && (
                <button type="button" className="btn-ghost text-sm" onClick={() => setLinks([...links, ''])}>
                  <Plus size={14} /> Add another link
                </button>
              )}
            </fieldset>
            {/* Left empty by people; bots tend to fill it. */}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={form.website} onChange={set('website')} aria-hidden />
            <ErrorText error={error} />
            <button className="btn-primary w-full py-2.5" disabled={busy || mediums.length === 0}>
              {busy ? 'Sending…' : 'Send application'}
            </button>
            {mediums.length === 0 && <p className="text-center text-xs text-stone-500">Pick at least one medium to continue.</p>}
          </form>
        )}
      </div>
    </div>
  );
}
