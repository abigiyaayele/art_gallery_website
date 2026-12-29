import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPlatformAdmin, login, onboardTenant, publishArtwork, setupTestApp, uploadImage } from './helpers.js';

let ctx: Awaited<ReturnType<typeof setupTestApp>>;
let admin: Record<string, string>;

beforeAll(async () => {
  ctx = await setupTestApp();
  const a = await createPlatformAdmin(ctx.db);
  admin = { authorization: `Bearer ${(await login(ctx.app, a.email, a.password)).token}` };
});
afterAll(() => ctx.close());

const application = (email: string, extra: Record<string, unknown> = {}) => ({
  name: 'Hana Tesfaye',
  email,
  password: 'hana-password-123',
  country: 'Ethiopia',
  city: 'Addis Ababa',
  mediums: ['Oil', 'Acrylic'],
  statement: 'I paint the markets and highlands of Ethiopia in bold colour and layered texture.',
  portfolioLinks: ['https://instagram.com/hana.paints'],
  ...extra,
});

const details = { widthCm: 60, heightCm: 80, depthCm: 3, weightKg: 2.5, framed: false, readyToHang: true, style: 'Abstract', subject: 'Landscape' };

describe('marketplace settings', () => {
  it('starts at 1.5% commission and keeps it between 1% and 2%', async () => {
    const info = (await ctx.app.inject({ method: 'GET', url: '/public/marketplace/info' })).json();
    expect(info).toMatchObject({ commissionBps: 150 });

    const tooHigh = await ctx.app.inject({
      method: 'PUT',
      url: '/admin/marketplace/settings',
      headers: admin,
      payload: { marketplaceName: 'Test Market', marketplaceDomain: '', commissionBps: 300 },
    });
    expect(tooHigh.statusCode).toBe(400);

    const saved = await ctx.app.inject({
      method: 'PUT',
      url: '/admin/marketplace/settings',
      headers: admin,
      payload: { marketplaceName: 'Test Market', marketplaceDomain: 'testmarket.et', commissionBps: 200 },
    });
    expect(saved.json()).toMatchObject({ marketplaceName: 'Test Market', marketplaceDomain: 'testmarket.et', commissionBps: 200 });
    expect((await ctx.app.inject({ method: 'GET', url: '/public/marketplace/info' })).json().marketplaceName).toBe('Test Market');
  });

  it('only lets platform admins change settings', async () => {
    const artist = await onboardTenant(ctx.app, admin.authorization!.slice(7), 'settings-artist');
    const res = await ctx.app.inject({ method: 'GET', url: '/admin/marketplace/settings', headers: artist.auth });
    expect(res.statusCode).toBe(403);
  });
});

describe('artist applications', () => {
  it('takes an application, and approval creates a workspace the artist can sign in to', async () => {
    const submit = await ctx.app.inject({ method: 'POST', url: '/public/marketplace/applications', payload: application('hana@artists.test') });
    expect(submit.statusCode).toBe(201);

    const duplicate = await ctx.app.inject({ method: 'POST', url: '/public/marketplace/applications', payload: application('hana@artists.test') });
    expect(duplicate.statusCode).toBe(409);

    const list = (await ctx.app.inject({ method: 'GET', url: '/admin/applications?status=pending', headers: admin })).json();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Hana Tesfaye', status: 'pending', suggestedSlug: 'hana-tesfaye', existingAccount: false });
    expect(list[0]).not.toHaveProperty('passwordHash');

    const approve = await ctx.app.inject({
      method: 'POST',
      url: `/admin/applications/${list[0].id}/approve`,
      headers: admin,
      payload: { slug: 'hana-tesfaye' },
    });
    expect(approve.statusCode).toBe(201);

    // The password chosen at sign-up works, and the profile and shop carry what they told us.
    const { token } = await login(ctx.app, 'hana@artists.test', 'hana-password-123');
    const auth = { authorization: `Bearer ${token}` };
    const profile = (await ctx.app.inject({ method: 'GET', url: '/site/profile', headers: auth })).json();
    expect(profile.location).toBe('Addis Ababa, Ethiopia');
    expect(profile.statement).toMatch(/markets and highlands/);
    const status = (await ctx.app.inject({ method: 'GET', url: '/marketplace', headers: auth })).json();
    expect(status.shop.shipsFromCountry).toBe('Ethiopia');

    const again = await ctx.app.inject({ method: 'POST', url: `/admin/applications/${list[0].id}/approve`, headers: admin, payload: { slug: 'hana-2' } });
    expect(again.statusCode).toBe(409);
    const stored = await ctx.db.selectFrom('artist_applications').select('password_hash').where('id', '=', list[0].id).executeTakeFirstOrThrow();
    expect(stored.password_hash).toBe('');
  });

  it('rejects with a reason', async () => {
    await ctx.app.inject({ method: 'POST', url: '/public/marketplace/applications', payload: application('abel@artists.test', { name: 'Abel' }) });
    const [app] = (await ctx.app.inject({ method: 'GET', url: '/admin/applications?status=pending', headers: admin })).json();
    const noReason = await ctx.app.inject({ method: 'POST', url: `/admin/applications/${app.id}/reject`, headers: admin, payload: { note: '' } });
    expect(noReason.statusCode).toBe(400);
    const res = await ctx.app.inject({ method: 'POST', url: `/admin/applications/${app.id}/reject`, headers: admin, payload: { note: 'Please share more finished work.' } });
    expect(res.statusCode).toBe(204);
    const rejected = (await ctx.app.inject({ method: 'GET', url: '/admin/applications?status=rejected', headers: admin })).json();
    expect(rejected[0]).toMatchObject({ name: 'Abel', reviewNote: 'Please share more finished work.' });
  });

  it('validates the form and quietly drops bots', async () => {
    const apply = (payload: Record<string, unknown>) => ctx.app.inject({ method: 'POST', url: '/public/marketplace/applications', payload, remoteAddress: '10.0.0.9' });
    const bad = await apply(application('x@artists.test', { portfolioLinks: ['not a link'], statement: 'short' }));
    expect(bad.statusCode).toBe(400);
    const bot = await apply(application('bot@artists.test', { website: 'https://spam.test' }));
    expect(bot.statusCode).toBe(201);
    const stored = await ctx.db.selectFrom('artist_applications').select('id').where('email', '=', 'bot@artists.test').execute();
    expect(stored).toHaveLength(0);
  });

  it('limits sign-ups per visitor', async () => {
    const codes = [];
    for (let i = 0; i < 6; i++) {
      const res = await ctx.app.inject({ method: 'POST', url: '/public/marketplace/applications', payload: application(`burst${i}@artists.test`), remoteAddress: '10.0.0.10' });
      codes.push(res.statusCode);
    }
    expect(codes).toEqual([201, 201, 201, 201, 201, 429]);
  });

  it('keeps applications admin-only', async () => {
    const artist = await onboardTenant(ctx.app, admin.authorization!.slice(7), 'nosy-artist');
    expect((await ctx.app.inject({ method: 'GET', url: '/admin/applications', headers: artist.auth })).statusCode).toBe(403);
    expect((await ctx.app.inject({ method: 'GET', url: '/admin/applications' })).statusCode).toBe(401);
  });
});

describe('listings', () => {
  it('tells the artist what is missing, then sends a complete artwork to review', async () => {
    const artist = await onboardTenant(ctx.app, admin.authorization!.slice(7), 'lister');
    const artwork = await publishArtwork(ctx.app, artist.auth, 'Highland Market', 250000, { medium: 'Oil on canvas' });

    const empty = (await ctx.app.inject({ method: 'GET', url: `/artworks/${artwork.id}/listing`, headers: artist.auth })).json();
    expect(empty.status).toBe('not_listed');
    expect(empty.missing).toContain('Add the width and height in cm');
    expect(empty.missing).toContain('Set the country you ship from on the Marketplace page');

    const early = await ctx.app.inject({ method: 'POST', url: `/artworks/${artwork.id}/listing/submit`, headers: artist.auth });
    expect(early.statusCode).toBe(422);
    expect(early.json().error.code).toBe('listing_incomplete');

    await ctx.app.inject({ method: 'PUT', url: '/marketplace/shop', headers: artist.auth, payload: { shipsFromCountry: 'Ethiopia', handlingDays: 4 } });
    const saved = (await ctx.app.inject({ method: 'PUT', url: `/artworks/${artwork.id}/listing`, headers: artist.auth, payload: details })).json();
    expect(saved).toMatchObject({ widthCm: 60, weightKg: 2.5, orientation: 'portrait', missing: [] });

    const submitted = (await ctx.app.inject({ method: 'POST', url: `/artworks/${artwork.id}/listing/submit`, headers: artist.auth })).json();
    expect(submitted.status).toBe('in_review');

    const queue = (await ctx.app.inject({ method: 'GET', url: '/admin/listings/review', headers: admin })).json();
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ artworkId: artwork.id, title: 'Highland Market', artistName: 'Artist lister', widthCm: 60 });
    expect(queue[0].coverUrl).toBeTruthy();

    const reject = await ctx.app.inject({ method: 'POST', url: `/admin/listings/${artwork.id}/reject`, headers: admin, payload: { note: 'Add a photo in daylight.' } });
    expect(reject.statusCode).toBe(204);
    const rejected = (await ctx.app.inject({ method: 'GET', url: `/artworks/${artwork.id}/listing`, headers: artist.auth })).json();
    expect(rejected).toMatchObject({ status: 'rejected', reviewNote: 'Add a photo in daylight.' });

    await ctx.app.inject({ method: 'POST', url: `/artworks/${artwork.id}/listing/submit`, headers: artist.auth });
    expect((await ctx.app.inject({ method: 'POST', url: `/admin/listings/${artwork.id}/approve`, headers: admin })).statusCode).toBe(204);
    const live = (await ctx.app.inject({ method: 'GET', url: `/artworks/${artwork.id}/listing`, headers: artist.auth })).json();
    expect(live).toMatchObject({ status: 'live', reviewNote: '' });

    const status = (await ctx.app.inject({ method: 'GET', url: '/marketplace', headers: artist.auth })).json();
    expect(status.counts.live).toBe(1);
    expect(status.steps.find((s: { key: string }) => s.key === 'first_listing').done).toBe(true);
    expect(status.steps.find((s: { key: string }) => s.key === 'shipping').done).toBe(true);

    const withdrawn = (await ctx.app.inject({ method: 'POST', url: `/artworks/${artwork.id}/listing/withdraw`, headers: artist.auth })).json();
    expect(withdrawn).toMatchObject({ status: 'not_listed', widthCm: 60 });
  });

  it('lets trusted artists skip review', async () => {
    const artist = await onboardTenant(ctx.app, admin.authorization!.slice(7), 'trusted-one');
    const trust = await ctx.app.inject({ method: 'PUT', url: `/admin/tenants/${artist.tenant.id}/marketplace-trusted`, headers: admin, payload: { trusted: true } });
    expect(trust.statusCode).toBe(204);
    await ctx.app.inject({ method: 'PUT', url: '/marketplace/shop', headers: artist.auth, payload: { shipsFromCountry: 'Kenya', handlingDays: 5 } });
    const artwork = await publishArtwork(ctx.app, artist.auth, 'Coast', 90000, { medium: 'Acrylic' });
    await ctx.app.inject({ method: 'PUT', url: `/artworks/${artwork.id}/listing`, headers: artist.auth, payload: details });
    const res = (await ctx.app.inject({ method: 'POST', url: `/artworks/${artwork.id}/listing/submit`, headers: artist.auth })).json();
    expect(res.status).toBe('live');
  });

  it('keeps each artist to their own artworks', async () => {
    const owner = await onboardTenant(ctx.app, admin.authorization!.slice(7), 'owner-art');
    const other = await onboardTenant(ctx.app, admin.authorization!.slice(7), 'other-art');
    const artwork = await publishArtwork(ctx.app, owner.auth, 'Mine', 50000);
    for (const req of [
      { method: 'GET' as const, url: `/artworks/${artwork.id}/listing` },
      { method: 'PUT' as const, url: `/artworks/${artwork.id}/listing`, payload: details },
      { method: 'POST' as const, url: `/artworks/${artwork.id}/listing/submit` },
      { method: 'POST' as const, url: `/artworks/${artwork.id}/listing/withdraw` },
    ]) {
      const res = await ctx.app.inject({ ...req, headers: other.auth });
      expect(res.statusCode, req.url).toBe(404);
    }
    expect((await ctx.app.inject({ method: 'GET', url: '/marketplace/listings', headers: other.auth })).json()).toEqual([]);
    expect((await ctx.app.inject({ method: 'POST', url: `/admin/listings/${artwork.id}/approve`, headers: other.auth })).statusCode).toBe(403);
  });

  it('builds the onboarding checklist from the profile and payments', async () => {
    const artist = await onboardTenant(ctx.app, admin.authorization!.slice(7), 'checklist');
    const before = (await ctx.app.inject({ method: 'GET', url: '/marketplace', headers: artist.auth })).json();
    expect(before.steps.every((s: { done: boolean }) => !s.done)).toBe(true);
    expect(before.commissionBps).toBe(200);

    const photo = (await uploadImage(ctx.app, artist.auth, undefined, 'me.png', 'site')).json();
    await ctx.app.inject({ method: 'PUT', url: '/site/profile', headers: artist.auth, payload: { displayName: 'Checklist', bio: 'Painter.', photoAssetId: photo.id } });
    await ctx.app.inject({
      method: 'PUT',
      url: '/settings/payments',
      headers: artist.auth,
      payload: { provider: 'chapa', secretKey: 'CHASECK_TEST-abcdefgh1234', webhookSecret: 'whsec-123456789' },
    });
    const after = (await ctx.app.inject({ method: 'GET', url: '/marketplace', headers: artist.auth })).json();
    const done = Object.fromEntries(after.steps.map((s: { key: string; done: boolean }) => [s.key, s.done]));
    expect(done).toEqual({ profile: true, shipping: false, payments: true, first_listing: false });
  });
});
