import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPlatformAdmin, login, onboardTenant, publishArtwork, setupTestApp } from './helpers.js';

let ctx: Awaited<ReturnType<typeof setupTestApp>>;
let adminToken: string;
const admin = () => ({ authorization: `Bearer ${adminToken}` });

type Artist = Awaited<ReturnType<typeof onboardTenant>>;
let hana: Artist;
let abel: Artist;

const details = (over: Record<string, unknown> = {}) => ({
  widthCm: 60,
  heightCm: 80,
  depthCm: 3,
  weightKg: 2,
  framed: false,
  readyToHang: true,
  style: 'Abstract',
  subject: 'Landscape',
  ...over,
});

/** Publishes an artwork, fills its listing and puts it live through review. */
async function listLive(artist: Artist, title: string, priceCents: number, listing: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  const art = await publishArtwork(ctx.app, artist.auth, title, priceCents, { medium: 'Oil on canvas', ...extra });
  await ctx.app.inject({ method: 'PUT', url: `/artworks/${art.id}/listing`, headers: artist.auth, payload: details(listing) });
  const sub = await ctx.app.inject({ method: 'POST', url: `/artworks/${art.id}/listing/submit`, headers: artist.auth });
  if (sub.statusCode !== 200) throw new Error(sub.body);
  await ctx.app.inject({ method: 'POST', url: `/admin/listings/${art.id}/approve`, headers: admin() });
  return art;
}

const get = (url: string) => ctx.app.inject({ method: 'GET', url });

beforeAll(async () => {
  ctx = await setupTestApp();
  const a = await createPlatformAdmin(ctx.db);
  adminToken = (await login(ctx.app, a.email, a.password)).token;
  hana = await onboardTenant(ctx.app, adminToken, 'hana');
  abel = await onboardTenant(ctx.app, adminToken, 'abel');
  await ctx.app.inject({ method: 'PUT', url: '/marketplace/shop', headers: hana.auth, payload: { shipsFromCountry: 'Ethiopia', handlingDays: 4 } });
  await ctx.app.inject({ method: 'PUT', url: '/marketplace/shop', headers: abel.auth, payload: { shipsFromCountry: 'Kenya', handlingDays: 5 } });
  await ctx.app.inject({ method: 'PUT', url: '/site/profile', headers: hana.auth, payload: { displayName: 'Hana Tesfaye', location: 'Addis Ababa', bio: 'Painter of markets.' } });

  await listLive(hana, 'Highland Market', 4500000, {}, { currency: 'ETB', tags: ['market', 'colour'] });
  await listLive(hana, 'Blue Coffee', 1200000, { style: 'Figurative', subject: 'People', widthCm: 120, heightCm: 90 }, { currency: 'ETB' });
  await listLive(abel, 'Savanna Light', 90000, { widthCm: 40, heightCm: 40, subject: 'Nature' }, { currency: 'USD' });

  // Not public: a draft, an artwork not sent to the marketplace, and one in review.
  await ctx.app.inject({ method: 'POST', url: '/artworks', headers: hana.auth, payload: { title: 'Secret Draft', priceCents: 1000 } });
  await publishArtwork(ctx.app, hana.auth, 'Website Only', 50000, { medium: 'Ink' });
  const inReview = await publishArtwork(ctx.app, abel.auth, 'Waiting Room', 70000, { medium: 'Acrylic' });
  await ctx.app.inject({ method: 'PUT', url: `/artworks/${inReview.id}/listing`, headers: abel.auth, payload: details() });
  await ctx.app.inject({ method: 'POST', url: `/artworks/${inReview.id}/listing/submit`, headers: abel.auth });
});
afterAll(() => ctx.close());

describe('marketplace browse', () => {
  it('lists only live listings, newest approved first', async () => {
    const res = await get('/public/marketplace/artworks');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    const titles = res.json().items.map((c: { title: string }) => c.title);
    expect(titles).toEqual(['Savanna Light', 'Blue Coffee', 'Highland Market']);
    expect(res.json().total).toBe(3);
    const card = res.json().items[2];
    expect(card).toMatchObject({ slug: 'highland-market', artist: { slug: 'hana', name: 'Hana Tesfaye' }, orientation: 'portrait', price: { currency: 'ETB', effectiveCents: 4500000 } });
    expect(card.image.medium).toMatch(/^http/);
    expect(card.image.medium).not.toMatch(/sig=|token=/);
  });

  it('searches and filters', async () => {
    const titles = async (qs: string) => (await get(`/public/marketplace/artworks?${qs}`)).json().items.map((c: { title: string }) => c.title);
    expect(await titles('q=coffee')).toEqual(['Blue Coffee']);
    expect(await titles('q=MARKET')).toEqual(['Highland Market']);
    expect(await titles('q=hana')).toEqual(['Blue Coffee', 'Highland Market']);
    expect(await titles('style=Figurative')).toEqual(['Blue Coffee']);
    expect(await titles('subject=Nature')).toEqual(['Savanna Light']);
    expect(await titles('orientation=square')).toEqual(['Savanna Light']);
    expect(await titles('orientation=landscape')).toEqual(['Blue Coffee']);
    expect(await titles('size=small')).toEqual(['Savanna Light']);
    expect(await titles('size=large')).toEqual(['Blue Coffee']);
    expect(await titles('country=kenya')).toEqual(['Savanna Light']);
    expect(await titles('artist=hana&sort=price_asc')).toEqual(['Blue Coffee', 'Highland Market']);
    expect(await titles('currency=ETB&minPrice=20000')).toEqual(['Highland Market']);
    expect(await titles('currency=USD&maxPrice=1000')).toEqual(['Savanna Light']);
    expect(await titles('q=%25')).toEqual([]);
    expect((await get('/public/marketplace/artworks?style=Nope')).statusCode).toBe(400);
  });

  it('shows an artwork page with its artist, more work and similar work', async () => {
    const res = await get('/public/marketplace/artworks/hana/highland-market');
    expect(res.statusCode).toBe(200);
    const a = res.json();
    expect(a).toMatchObject({ title: 'Highland Market', widthCm: 60, weightKg: 2, readyToHang: true, shipsFromCountry: 'Ethiopia', handlingDays: 4, tags: ['market', 'colour'] });
    expect(a.images).toHaveLength(1);
    expect(a.seoTitle).toBe('Highland Market by Hana Tesfaye');
    expect(a.artistProfile).toMatchObject({ slug: 'hana', artworkCount: 2 });
    expect(a.moreFromArtist.map((c: { title: string }) => c.title)).toEqual(['Blue Coffee']);
    expect(a.similar.map((c: { title: string }) => c.title)).toEqual(['Savanna Light']);
  });

  it('hides anything not live', async () => {
    expect((await get('/public/marketplace/artworks/hana/secret-draft')).statusCode).toBe(404);
    expect((await get('/public/marketplace/artworks/hana/website-only')).statusCode).toBe(404);
    expect((await get('/public/marketplace/artworks/abel/waiting-room')).statusCode).toBe(404);
    expect((await get('/public/marketplace/artworks/abel/highland-market')).statusCode).toBe(404);
  });

  it('lists artists with live work and shows each artist', async () => {
    const artists = (await get('/public/marketplace/artists')).json();
    expect(artists.map((a: { slug: string }) => a.slug)).toEqual(['abel', 'hana']);
    expect(artists[1]).toMatchObject({ name: 'Hana Tesfaye', location: 'Addis Ababa', artworkCount: 2 });
    expect(artists[1].covers).toHaveLength(2);
    expect((await get('/public/marketplace/artists?q=addis')).json().map((a: { slug: string }) => a.slug)).toEqual(['hana']);

    const hanaPage = (await get('/public/marketplace/artists/hana')).json();
    expect(hanaPage).toMatchObject({ bio: 'Painter of markets.', websiteUrl: 'https://hana.platform.test' });
    expect(hanaPage.artworks).toHaveLength(2);

    const nobody = await onboardTenant(ctx.app, adminToken, 'nobody');
    expect(nobody).toBeTruthy();
    expect((await get('/public/marketplace/artists/nobody')).statusCode).toBe(404);
  });

  it('builds the home page and sitemap', async () => {
    const home = (await get('/public/marketplace/home')).json();
    expect(home.totalArtworks).toBe(3);
    expect(home.newest).toHaveLength(3);
    expect(home.artists).toHaveLength(2);
    expect(home.styles).toEqual([
      { name: 'Abstract', count: 2 },
      { name: 'Figurative', count: 1 },
    ]);
    const paths = (await get('/public/marketplace/sitemap')).json().map((e: { path: string }) => e.path).sort();
    expect(paths).toEqual(['/art/abel/savanna-light', '/art/hana/blue-coffee', '/art/hana/highland-market', '/artists/abel', '/artists/hana']);
  });

  it('keeps sold work reachable but out of default results', async () => {
    const sold = await listLive(abel, 'Gone Home', 50000, { subject: 'People' }, { currency: 'USD' });
    await ctx.app.inject({ method: 'POST', url: `/artworks/${sold.id}/mark-sold`, headers: abel.auth });
    const titles = (await get('/public/marketplace/artworks')).json().items.map((c: { title: string }) => c.title);
    expect(titles).not.toContain('Gone Home');
    const withSold = (await get('/public/marketplace/artworks?includeSold=true')).json().items;
    expect(withSold.at(-1)).toMatchObject({ title: 'Gone Home', sold: true });
    expect((await get('/public/marketplace/artworks/abel/gone-home')).json().sold).toBe(true);
  });

  it('hides suspended artists', async () => {
    const t = await onboardTenant(ctx.app, adminToken, 'paused');
    await ctx.app.inject({ method: 'PUT', url: '/marketplace/shop', headers: t.auth, payload: { shipsFromCountry: 'Ghana', handlingDays: 5 } });
    await listLive(t, 'Paused Work', 30000);
    expect((await get('/public/marketplace/artworks/paused/paused-work')).statusCode).toBe(200);
    await ctx.app.inject({ method: 'PATCH', url: `/admin/tenants/${t.tenant.id}`, headers: admin(), payload: { status: 'suspended' } });
    expect((await get('/public/marketplace/artworks/paused/paused-work')).statusCode).toBe(404);
    expect((await get('/public/marketplace/artists/paused')).statusCode).toBe(404);
  });

  it('sends an inquiry to the artist’s inbox', async () => {
    const payload = { artist: 'hana', artwork: 'highland-market', name: 'Sara', email: 'sara@buyer.test', message: 'Can you ship to Berlin?' };
    const res = await ctx.app.inject({ method: 'POST', url: '/public/marketplace/inquiries', payload });
    expect(res.statusCode).toBe(201);
    const inbox = (await ctx.app.inject({ method: 'GET', url: '/inquiries', headers: hana.auth })).json();
    expect(inbox[0]).toMatchObject({ name: 'Sara', kind: 'purchase', message: 'Can you ship to Berlin?' });
    expect(inbox[0].artworkId).toBeTruthy();
    expect((await ctx.app.inject({ method: 'GET', url: '/inquiries', headers: abel.auth })).json()).toEqual([]);

    const notLive = await ctx.app.inject({ method: 'POST', url: '/public/marketplace/inquiries', payload: { ...payload, artwork: 'website-only' } });
    expect(notLive.statusCode).toBe(404);
  });
});
