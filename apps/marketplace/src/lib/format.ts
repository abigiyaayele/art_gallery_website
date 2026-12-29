import type { MarketplaceArtworkCardDto, Price } from '@platform/contracts';

export function money(cents: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
}

export const priceLabel = (price: Price | null) => (price ? money(price.effectiveCents, price.currency) : 'Price on request');

const cm = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 1 });

export function sizeLabel(a: Pick<MarketplaceArtworkCardDto, 'widthCm' | 'heightCm'> & { depthCm?: number | null }) {
  if (!a.widthCm || !a.heightCm) return '';
  const inches = (n: number) => (n / 2.54).toLocaleString(undefined, { maximumFractionDigits: 1 });
  const metric = [a.widthCm, a.heightCm, a.depthCm].filter((n): n is number => !!n).map(cm).join(' × ');
  const imperial = [a.widthCm, a.heightCm, a.depthCm].filter((n): n is number => !!n).map(inches).join(' × ');
  return `${metric} cm (${imperial} in)`;
}

/** Sets the page title and description while a page is open. */
export function setMeta(title: string, description?: string) {
  document.title = title;
  if (description !== undefined) document.querySelector('meta[name="description"]')?.setAttribute('content', description);
}
