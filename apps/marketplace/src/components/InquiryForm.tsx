import { CheckCircle2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useInquiry } from '../lib/api';

export function InquiryForm({ artist, artwork, artistName, title }: { artist: string; artwork: string; artistName: string; title: string }) {
  const inquiry = useInquiry();
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: `Hello ${artistName.split(' ')[0]}, I'd like to buy “${title}”. Could you tell me about shipping to `, website: '' });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  if (inquiry.isSuccess) {
    return (
      <div className="flex gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm text-emerald-900">
        <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
        <p>
          Sent. {artistName} will reply to {form.email} directly.
        </p>
      </div>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    inquiry.mutate({ artist, artwork, ...form });
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="label">Your name</span>
          <input className="input" required autoComplete="name" value={form.name} onChange={set('name')} />
        </label>
        <label className="block">
          <span className="label">Email</span>
          <input className="input" type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
        </label>
      </div>
      <label className="block">
        <span className="label">Phone (optional)</span>
        <input className="input" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
      </label>
      <label className="block">
        <span className="label">Message</span>
        <textarea className="input min-h-28" required value={form.message} onChange={set('message')} />
      </label>
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={form.website} onChange={set('website')} aria-hidden />
      {inquiry.error && <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{inquiry.error.message}</p>}
      <button className="btn-primary w-full py-2.5" disabled={inquiry.isPending}>
        {inquiry.isPending ? 'Sending…' : `Send to ${artistName}`}
      </button>
    </form>
  );
}
