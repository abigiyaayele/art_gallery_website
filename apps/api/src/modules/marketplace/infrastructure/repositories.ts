import type { ApplicationStatus, ListingDetailsInput, ListingStatus, MarketplaceSettingsInput, ShopSettingsInput } from '@platform/contracts';
import { sql } from 'kysely';
import type { Db } from '../../../shared/db/database.js';
import type { ArtistApplicationRow, MarketplaceListingRow } from '../../../shared/db/schema.js';
import type {
  ApplicationRecord,
  ApplicationRepository,
  ListingRecord,
  ListingRepository,
  ListingSummaryRecord,
  PlatformSettingsRepository,
  ReviewQueueRecord,
} from '../application/ports.js';

const num = (v: string | null) => (v === null ? null : Number(v));

export class KyselyPlatformSettingsRepository implements PlatformSettingsRepository {
  constructor(private readonly db: Db) {}

  async get() {
    const r = await this.db.selectFrom('platform_settings').selectAll().executeTakeFirstOrThrow();
    return {
      marketplaceName: r.marketplace_name,
      marketplaceDomain: r.marketplace_domain,
      commissionBps: r.commission_bps,
      updatedAt: r.updated_at.toISOString(),
    };
  }

  async save(input: MarketplaceSettingsInput) {
    await this.db
      .updateTable('platform_settings')
      .set({
        marketplace_name: input.marketplaceName,
        marketplace_domain: input.marketplaceDomain,
        commission_bps: input.commissionBps,
        updated_at: new Date(),
      })
      .execute();
    return this.get();
  }
}

const toApplication = (r: ArtistApplicationRow): ApplicationRecord => ({
  id: r.id,
  name: r.name,
  email: r.email,
  passwordHash: r.password_hash,
  country: r.country,
  city: r.city,
  mediums: r.mediums,
  statement: r.statement,
  portfolioLinks: r.portfolio_links,
  status: r.status,
  reviewNote: r.review_note,
  tenantId: r.tenant_id,
  reviewedAt: r.reviewed_at,
  createdAt: r.created_at,
});

export class KyselyApplicationRepository implements ApplicationRepository {
  constructor(private readonly db: Db) {}

  async create(input: Parameters<ApplicationRepository['create']>[0]) {
    const row = await this.db
      .insertInto('artist_applications')
      .values({
        name: input.name,
        email: input.email,
        password_hash: input.passwordHash,
        country: input.country,
        city: input.city,
        mediums: input.mediums,
        statement: input.statement,
        portfolio_links: input.portfolioLinks,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
    return toApplication(row);
  }

  async hasPending(email: string) {
    const row = await this.db
      .selectFrom('artist_applications')
      .select('id')
      .where('email', '=', email)
      .where('status', '=', 'pending')
      .executeTakeFirst();
    return !!row;
  }

  async list(status: ApplicationStatus | undefined) {
    let q = this.db.selectFrom('artist_applications').selectAll();
    if (status) q = q.where('status', '=', status);
    // Pending oldest first (a queue), the rest newest first.
    const rows = await q.orderBy(sql`status = 'pending'`, 'desc').orderBy(sql`CASE WHEN status = 'pending' THEN created_at END`, 'asc').orderBy('created_at', 'desc').execute();
    return rows.map(toApplication);
  }

  async find(id: string) {
    const row = await this.db.selectFrom('artist_applications').selectAll().where('id', '=', id).executeTakeFirst();
    return row && toApplication(row);
  }

  async review(id: string, change: { status: 'approved' | 'rejected'; note: string; reviewerId: string; tenantId?: string }) {
    const res = await this.db
      .updateTable('artist_applications')
      .set({
        status: change.status,
        review_note: change.note,
        reviewed_by: change.reviewerId,
        reviewed_at: new Date(),
        tenant_id: change.tenantId ?? null,
        // The hash is not needed once the application is closed.
        password_hash: '',
      })
      .where('id', '=', id)
      .where('status', '=', 'pending')
      .executeTakeFirst();
    return Number(res.numUpdatedRows) > 0;
  }
}

const toListing = (r: MarketplaceListingRow): ListingRecord => ({
  artworkId: r.artwork_id,
  status: r.status,
  reviewNote: r.review_note,
  widthCm: num(r.width_cm),
  heightCm: num(r.height_cm),
  depthCm: num(r.depth_cm),
  weightKg: num(r.weight_kg),
  framed: r.framed,
  readyToHang: r.ready_to_hang,
  style: r.style as ListingDetailsInput['style'],
  subject: r.subject as ListingDetailsInput['subject'],
  submittedAt: r.submitted_at,
  reviewedAt: r.reviewed_at,
});

export class KyselyListingRepository implements ListingRepository {
  constructor(private readonly db: Db) {}

  async artwork(tenantId: string, artworkId: string) {
    const row = await this.db
      .selectFrom('artworks as a')
      .select(['a.status', 'a.price_cents', 'a.medium'])
      .select(eb =>
        eb.selectFrom('artwork_images as i').select(eb.fn.countAll<string>().as('n')).whereRef('i.artwork_id', '=', 'a.id').as('image_count'),
      )
      .where('a.tenant_id', '=', tenantId)
      .where('a.id', '=', artworkId)
      .executeTakeFirst();
    return row && { status: row.status, priceCents: row.price_cents, medium: row.medium, imageCount: Number(row.image_count ?? 0) };
  }

  async find(tenantId: string, artworkId: string) {
    const row = await this.db
      .selectFrom('marketplace_listings')
      .selectAll()
      .where('tenant_id', '=', tenantId)
      .where('artwork_id', '=', artworkId)
      .executeTakeFirst();
    return row && toListing(row);
  }

  async saveDetails(tenantId: string, artworkId: string, d: ListingDetailsInput) {
    const values = {
      width_cm: d.widthCm,
      height_cm: d.heightCm,
      depth_cm: d.depthCm,
      weight_kg: d.weightKg,
      framed: d.framed,
      ready_to_hang: d.readyToHang,
      style: d.style,
      subject: d.subject,
      updated_at: new Date(),
    };
    await this.db
      .insertInto('marketplace_listings')
      .values({ artwork_id: artworkId, tenant_id: tenantId, ...values })
      .onConflict(oc => oc.column('artwork_id').doUpdateSet(values).where('marketplace_listings.tenant_id', '=', tenantId))
      .execute();
  }

  async setStatus(tenantId: string, artworkId: string, status: ListingStatus, change: { note?: string; submitted?: boolean; reviewed?: boolean } = {}) {
    const now = new Date();
    await this.db
      .updateTable('marketplace_listings')
      .set({
        status,
        updated_at: now,
        ...(change.note !== undefined && { review_note: change.note }),
        ...(change.submitted && { submitted_at: now }),
        ...(change.reviewed && { reviewed_at: now }),
      })
      .where('tenant_id', '=', tenantId)
      .where('artwork_id', '=', artworkId)
      .execute();
  }

  private summaryQuery() {
    return this.db
      .selectFrom('artworks as a')
      .leftJoin('marketplace_listings as l', 'l.artwork_id', 'a.id')
      .select([
        'a.id as artworkId',
        'a.tenant_id as tenantId',
        'a.title',
        'a.status as artworkStatus',
        'a.price_cents as priceCents',
        'a.currency',
        'a.medium',
        'l.status as listingStatus',
        'l.review_note as reviewNote',
        'l.submitted_at as submittedAt',
        'l.width_cm',
        'l.height_cm',
        'l.style',
        'l.subject',
      ])
      .select(eb =>
        eb
          .selectFrom('artwork_images as i')
          .select('i.asset_id')
          .whereRef('i.artwork_id', '=', 'a.id')
          .orderBy('i.position')
          .limit(1)
          .as('coverAssetId'),
      );
  }

  async summaries(tenantId: string): Promise<ListingSummaryRecord[]> {
    const rows = await this.summaryQuery().where('a.tenant_id', '=', tenantId).orderBy('a.sort_order').orderBy('a.created_at', 'desc').execute();
    return rows.map(r => ({
      artworkId: r.artworkId,
      tenantId: r.tenantId,
      title: r.title,
      artworkStatus: r.artworkStatus,
      priceCents: r.priceCents,
      currency: r.currency,
      coverAssetId: r.coverAssetId ?? null,
      status: r.listingStatus ?? 'not_listed',
      reviewNote: r.reviewNote ?? '',
      submittedAt: r.submittedAt ?? null,
    }));
  }

  async reviewQueue(): Promise<ReviewQueueRecord[]> {
    const rows = await this.summaryQuery()
      .innerJoin('artist_profiles as p', 'p.tenant_id', 'a.tenant_id')
      .select('p.display_name as artistName')
      .where('l.status', '=', 'in_review')
      .orderBy('l.submitted_at')
      .execute();
    return rows.map(r => ({
      artworkId: r.artworkId,
      tenantId: r.tenantId,
      title: r.title,
      artworkStatus: r.artworkStatus,
      priceCents: r.priceCents,
      currency: r.currency,
      coverAssetId: r.coverAssetId ?? null,
      status: 'in_review',
      reviewNote: r.reviewNote ?? '',
      submittedAt: r.submittedAt ?? null,
      artistName: r.artistName,
      medium: r.medium,
      widthCm: num(r.width_cm ?? null),
      heightCm: num(r.height_cm ?? null),
      style: r.style ?? '',
      subject: r.subject ?? '',
    }));
  }

  async findInReview(artworkId: string) {
    const row = await this.db
      .selectFrom('marketplace_listings')
      .select('tenant_id')
      .where('artwork_id', '=', artworkId)
      .where('status', '=', 'in_review')
      .executeTakeFirst();
    return row && { tenantId: row.tenant_id };
  }

  async shop(tenantId: string) {
    const row = await this.db
      .selectFrom('tenants')
      .select(['marketplace_trusted', 'commission_bps', 'ships_from_country', 'handling_days'])
      .where('id', '=', tenantId)
      .executeTakeFirst();
    return (
      row && {
        trusted: row.marketplace_trusted,
        commissionBps: row.commission_bps,
        shipsFromCountry: row.ships_from_country,
        handlingDays: row.handling_days,
      }
    );
  }

  async saveShop(tenantId: string, input: ShopSettingsInput) {
    await this.db
      .updateTable('tenants')
      .set({ ships_from_country: input.shipsFromCountry, handling_days: input.handlingDays, updated_at: new Date() })
      .where('id', '=', tenantId)
      .execute();
  }

  async setTrusted(tenantId: string, trusted: boolean) {
    const res = await this.db.updateTable('tenants').set({ marketplace_trusted: trusted, updated_at: new Date() }).where('id', '=', tenantId).executeTakeFirst();
    return Number(res.numUpdatedRows) > 0;
  }

  async profileComplete(tenantId: string) {
    const row = await this.db.selectFrom('artist_profiles').select(['bio', 'photo_asset_id']).where('tenant_id', '=', tenantId).executeTakeFirst();
    return !!row && !!row.bio.trim() && !!row.photo_asset_id;
  }

  /** Copies an approved application's location and statement onto the new artist's profile and shop. */
  async seedProfile(tenantId: string, a: ApplicationRecord) {
    const location = [a.city, a.country].filter(Boolean).join(', ');
    await this.db
      .updateTable('artist_profiles')
      .set({
        location: sql<string>`CASE WHEN location = '' THEN ${location} ELSE location END`,
        statement: sql<string>`CASE WHEN statement = '' THEN ${a.statement} ELSE statement END`,
      })
      .where('tenant_id', '=', tenantId)
      .execute();
    await this.db
      .updateTable('tenants')
      .set({ ships_from_country: a.country })
      .where('id', '=', tenantId)
      .where('ships_from_country', '=', '')
      .execute();
  }
}
