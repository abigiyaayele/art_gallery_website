import type { ReactNode } from 'react';

export function Spinner() {
  return (
    <div className="flex justify-center py-24">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-stone-200 border-t-accent-500" aria-label="Loading" />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-stone-50/60 px-6 py-16 text-center">
      <p className="display text-3xl text-stone-800">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-stone-500">{children}</div>}
    </div>
  );
}

export function Container({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mx-auto max-w-7xl px-4 md:px-8 ${className}`}>{children}</div>;
}
