import type { ListingDetailsInput, ListingStatus, Orientation } from '@platform/contracts';

/** What a listing needs from the artwork it belongs to. */
export interface ListingArtwork {
  status: 'draft' | 'available' | 'sold';
  priceCents: number | null;
  medium: string;
  imageCount: number;
}

/** Everything that still stops an artwork going to the marketplace, in the artist's words. */
export function missingForSubmission(artwork: ListingArtwork, details: ListingDetailsInput, shipsFromCountry: string): string[] {
  const missing: string[] = [];
  if (artwork.status === 'draft') missing.push('Publish the artwork first');
  if (artwork.status === 'sold') missing.push('Sold artworks cannot be listed');
  if (!artwork.priceCents) missing.push('Set a price');
  if (artwork.imageCount < 1) missing.push('Add at least one photo');
  if (!artwork.medium.trim()) missing.push('Add the medium');
  if (!details.widthCm || !details.heightCm) missing.push('Add the width and height in cm');
  if (!details.weightKg) missing.push('Add the weight in kg');
  if (!details.style) missing.push('Pick a style');
  if (!details.subject) missing.push('Pick a subject');
  if (!shipsFromCountry.trim()) missing.push('Set the country you ship from on the Marketplace page');
  return missing;
}

export function orientationOf(widthCm: number | null, heightCm: number | null): Orientation | null {
  if (!widthCm || !heightCm) return null;
  const ratio = widthCm / heightCm;
  if (ratio > 1.05) return 'landscape';
  if (ratio < 0.95) return 'portrait';
  return 'square';
}

/**
 * Where a listing goes when the artist submits it: trusted artists skip
 * review. Listings already live stay live.
 */
export function statusOnSubmit(current: ListingStatus, trusted: boolean): ListingStatus {
  if (current === 'live') return 'live';
  return trusted ? 'live' : 'in_review';
}

/** A slug suggestion from an artist's name, e.g. "Hana Tesfaye" → "hana-tesfaye". */
export function slugFromName(name: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36)
    .replace(/-+$/g, '');
  return base.length >= 3 ? base : `artist-${base || 'new'}`.slice(0, 36);
}
