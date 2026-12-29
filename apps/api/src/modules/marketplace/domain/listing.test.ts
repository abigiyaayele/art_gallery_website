import { describe, expect, it } from 'vitest';
import { missingForSubmission, orientationOf, slugFromName, statusOnSubmit } from './listing.js';

const complete = { widthCm: 60, heightCm: 80, depthCm: null, weightKg: 2, framed: false, readyToHang: true, style: 'Abstract' as const, subject: 'Landscape' as const };
const published = { status: 'available' as const, priceCents: 100000, medium: 'Oil on canvas', imageCount: 2 };

describe('missingForSubmission', () => {
  it('passes a complete, published artwork', () => {
    expect(missingForSubmission(published, complete, 'Ethiopia')).toEqual([]);
  });

  it('lists every gap in the artist’s words', () => {
    const missing = missingForSubmission(
      { status: 'draft', priceCents: null, medium: ' ', imageCount: 0 },
      { ...complete, widthCm: null, weightKg: null, style: '', subject: '' },
      '',
    );
    expect(missing).toEqual([
      'Publish the artwork first',
      'Set a price',
      'Add at least one photo',
      'Add the medium',
      'Add the width and height in cm',
      'Add the weight in kg',
      'Pick a style',
      'Pick a subject',
      'Set the country you ship from on the Marketplace page',
    ]);
  });

  it('refuses sold work', () => {
    expect(missingForSubmission({ ...published, status: 'sold' }, complete, 'Ethiopia')).toContain('Sold artworks cannot be listed');
  });
});

describe('orientationOf', () => {
  it('reads the shape from the size', () => {
    expect(orientationOf(60, 80)).toBe('portrait');
    expect(orientationOf(120, 80)).toBe('landscape');
    expect(orientationOf(50, 51)).toBe('square');
    expect(orientationOf(null, 80)).toBeNull();
  });
});

describe('statusOnSubmit', () => {
  it('sends new listings to review unless the artist is trusted', () => {
    expect(statusOnSubmit('not_listed', false)).toBe('in_review');
    expect(statusOnSubmit('rejected', false)).toBe('in_review');
    expect(statusOnSubmit('not_listed', true)).toBe('live');
    expect(statusOnSubmit('live', false)).toBe('live');
  });
});

describe('slugFromName', () => {
  it('makes a workspace slug from a name', () => {
    expect(slugFromName('Hana Tesfaye')).toBe('hana-tesfaye');
    expect(slugFromName('  Élodie  O’Brien ')).toBe('elodie-o-brien');
    expect(slugFromName('Bo')).toBe('artist-bo');
    expect(slugFromName('አበበ')).toBe('artist-new');
  });
});
