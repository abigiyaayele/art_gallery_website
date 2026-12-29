import { sizeBandLimits, type Discount, type MarketplaceSearchQuery } from '@platform/contracts';
import { sql, type Expression, type SqlBool } from 'kysely';
import type { Db } from '../../../shared/db/database.js';
import type { ArtistRecord, ArtworkDetailRecord, BrowseRepository, CardRecord } from '../application/ports.js';

const num = (v: string | null | undefined) => (v === null || v === undefined ? null : Number(v));
const likeEscape = (s: string) => s.replace(/[\\%_]/g, c => `\\${c}`);

/** What a buyer pays, in cents, matching catalog's computePrice. */
const effectivePrice = sql<number>`CASE a.discount_type
  WHEN 'percent' THEN round(a.price_cents * (100 - a.discount_value) / 100.0)
  WHEN 'fixed_price' THEN a.discount_value
  ELSE a.price_cents END`;

/**
 * Reads across artists, but only what is meant to be public: live listings of
 * published artworks from active workspaces. Every query starts from live().
 */
export class KyselyBrowseRepository implements BrowseRepository {
  constructor(private readonly db: Db) {}

  private live(includeSold: boolean) {
    return this.db
      .selectFrom('marketplace_listings as l')
      .innerJoin('artworks as a', 'a.id', 'l.artwork_id')
      .innerJoin('tenants as t', 't.id', 'l.tenant_id')
      .innerJoin('artist_profiles as p', 'p.tenant_id', 'l.tenant_id')
      .where('l.status', '=', 'live')
      .where('t.status', '=', 'active')
      .where('a.status', 'in', includeSold ? ['available', 'sold'] : ['available']);
  }

  private cards(includeSold: boolean) {
    return this.live(includeSold)
      .select([
        'l.tenant_id as tenantId',
        't.slug as artistSlug',
        'p.display_name as artistName',
        'p.location as artistLocation',
        'a.id as artworkId',
        'a.slug',
        'a.title',
        'a.medium',
        'a.year',
        'l.width_cm',
        'l.height_cm',
        'l.style',
        'l.subject',
        'a.price_cents',
        'a.currency',
        'a.discount_type',
        'a.discount_value',
        'a.status',
        'a.published_at',
      ])
      .select(eb =>
        eb.selectFrom('artwork_images as i').select('i.asset_id').whereRef('i.artwork_id', '=', 'a.id').orderBy('i.position').limit(1).as('coverAssetId'),
      );
  }

  private toCard(r: {
    tenantId: string;
    artistSlug: string;
    artistName: string;
    artistLocation: string;
    slug: string;
    title: string;
    medium: string;
    year: number | null;
    width_cm: string | null;
    height_cm: string | null;
    style: string;
    subject: string;
    price_cents: number | null;
    currency: string;
    discount_type: 'percent' | 'fixed_price' | null;
    discount_value: number | null;
    status: string;
    coverAssetId: string | null;
  }): CardRecord {
    return {
      tenantId: r.tenantId,
      artistSlug: r.artistSlug,
      artistName: r.artistName,
      artistLocation: r.artistLocation,
      slug: r.slug,
      title: r.title,
      medium: r.medium,
      year: r.year,
      widthCm: num(r.width_cm),
      heightCm: num(r.height_cm),
      style: r.style,
      subject: r.subject,
      priceCents: r.price_cents,
      currency: r.currency,
      discount: r.discount_type && r.discount_value !== null ? ({ type: r.discount_type, value: r.discount_value } as Discount) : null,
      sold: r.status === 'sold',
      coverAssetId: r.coverAssetId ?? null,
    };
  }

  async search(q: MarketplaceSearchQuery) {
    let query = this.cards(q.includeSold);
    if (q.q) {
      const like = `%${likeEscape(q.q)}%`;
      query = query.where(eb =>
        eb.or([
          eb('a.title', 'ilike', like),
          eb('a.medium', 'ilike', like),
          eb('a.description', 'ilike', like),
          eb('p.display_name', 'ilike', like),
          eb('l.style', 'ilike', like),
          eb('l.subject', 'ilike', like),
          eb(sql<string>`array_to_string(a.tags, ' ')`, 'ilike', like),
        ]),
      );
    }
    if (q.style) query = query.where('l.style', '=', q.style);
    if (q.subject) query = query.where('l.subject', '=', q.subject);
    if (q.orientation) {
      const o = q.orientation;
      query = query.where(
        o === 'landscape'
          ? sql<SqlBool>`l.width_cm > l.height_cm * 1.05`
          : o === 'portrait'
            ? sql<SqlBool>`l.width_cm < l.height_cm * 0.95`
            : sql<SqlBool>`l.width_cm BETWEEN l.height_cm * 0.95 AND l.height_cm * 1.05`,
      );
    }
    if (q.size) {
      const [lo, hi] = sizeBandLimits[q.size];
      query = query.where(sql<SqlBool>`greatest(l.width_cm, l.height_cm) > ${lo} AND greatest(l.width_cm, l.height_cm) <= ${hi}`);
    }
    if (q.currency) {
      query = query.where('a.currency', '=', q.currency);
      if (q.minPrice !== undefined) query = query.where(effectivePrice as Expression<number>, '>=', Math.round(q.minPrice * 100));
      if (q.maxPrice !== undefined) query = query.where(effectivePrice as Expression<number>, '<=', Math.round(q.maxPrice * 100));
    }
    if (q.country) query = query.where('t.ships_from_country', 'ilike', likeEscape(q.country));
    if (q.artist) query = query.where('t.slug', '=', q.artist);

    const { total } = await query
      .clearSelect()
      .select(eb => eb.fn.countAll<string>().as('total'))
      .executeTakeFirstOrThrow();

    let ordered = query;
    if (q.sort === 'price_asc') ordered = ordered.orderBy(effectivePrice, 'asc');
    else if (q.sort === 'price_desc') ordered = ordered.orderBy(effectivePrice, 'desc');
    // Unsold first, then the most recently approved.
    ordered = ordered.orderBy(sql`a.status = 'sold'`).orderBy('l.reviewed_at', 'desc').orderBy('a.id');
    const rows = await ordered.limit(q.limit).offset(q.offset).execute();
    return { items: rows.map(r => this.toCard(r)), total: Number(total) };
  }

  async artwork(artistSlug: string, artworkSlug: string): Promise<ArtworkDetailRecord | undefined> {
    const row = await this.cards(true)
      .select([
        'a.description',
        'a.story',
        'a.tags',
        'a.seo_title',
        'a.seo_description',
        'l.depth_cm',
        'l.weight_kg',
        'l.framed',
        'l.ready_to_hang',
        't.ships_from_country',
        't.handling_days',
      ])
      .where('t.slug', '=', artistSlug)
      .where('a.slug', '=', artworkSlug)
      .executeTakeFirst();
    if (!row) return undefined;
    const images = await this.db
      .selectFrom('artwork_images')
      .select('asset_id')
      .where('artwork_id', '=', row.artworkId)
      .orderBy('position')
      .execute();
    return {
      ...this.toCard(row),
      artworkId: row.artworkId,
      description: row.description,
      story: row.story,
      tags: row.tags,
      seoTitle: row.seo_title,
      seoDescription: row.seo_description,
      depthCm: num(row.depth_cm),
      weightKg: num(row.weight_kg),
      framed: row.framed,
      readyToHang: row.ready_to_hang,
      imageIds: images.map(i => i.asset_id),
      shipsFromCountry: row.ships_from_country,
      handlingDays: row.handling_days,
    };
  }

  async similar(artwork: ArtworkDetailRecord, limit: number) {
    if (!artwork.style && !artwork.subject) return [];
    const rows = await this.cards(false)
      .where('l.tenant_id', '!=', artwork.tenantId)
      .where(eb => eb.or([eb('l.style', '=', artwork.style), eb('l.subject', '=', artwork.subject)]))
      .orderBy(sql`(l.style = ${artwork.style})::int + (l.subject = ${artwork.subject})::int`, 'desc')
      .orderBy('l.reviewed_at', 'desc')
      .limit(limit)
      .execute();
    return rows.map(r => this.toCard(r));
  }

  private artistQuery() {
    return this.live(false)
      .select([
        'l.tenant_id as tenantId',
        't.slug',
        'p.display_name as name',
        'p.location',
        'p.tagline',
        'p.bio',
        'p.statement',
        'p.photo_asset_id as photoAssetId',
      ])
      .select(eb => eb.fn.countAll<string>().as('artworkCount'))
      .select(eb => eb.fn.max('l.reviewed_at').as('latest'))
      .select(eb =>
        eb
          .selectFrom('domains as d')
          .select('d.hostname')
          .whereRef('d.tenant_id', '=', 'l.tenant_id')
          .where('d.is_primary', '=', true)
          .limit(1)
          .as('primaryHost'),
      )
      .groupBy(['l.tenant_id', 't.slug', 'p.display_name', 'p.location', 'p.tagline', 'p.bio', 'p.statement', 'p.photo_asset_id']);
  }

  private toArtist(r: {
    tenantId: string;
    slug: string;
    name: string;
    location: string;
    tagline: string;
    bio: string;
    statement: string;
    photoAssetId: string | null;
    artworkCount: string;
    primaryHost: string | null;
  }): ArtistRecord {
    return { ...r, artworkCount: Number(r.artworkCount), primaryHost: r.primaryHost ?? null };
  }

  async artists(query: { q?: string; limit: number }) {
    let q = this.artistQuery();
    if (query.q) {
      const like = `%${likeEscape(query.q)}%`;
      q = q.where(eb => eb.or([eb('p.display_name', 'ilike', like), eb('p.location', 'ilike', like)]));
    }
    const rows = await q.orderBy('latest', 'desc').limit(query.limit).execute();
    return rows.map(r => this.toArtist(r));
  }

  async artist(slug: string) {
    const row = await this.artistQuery().where('t.slug', '=', slug).executeTakeFirst();
    return row && this.toArtist(row);
  }

  async styleCounts() {
    const rows = await this.live(false)
      .where('l.style', '!=', '')
      .select(['l.style as name'])
      .select(eb => eb.fn.countAll<string>().as('count'))
      .groupBy('l.style')
      .orderBy('count', 'desc')
      .execute();
    return rows.map(r => ({ name: r.name, count: Number(r.count) }));
  }

  async sitemap() {
    const rows = await this.live(true).select(['t.slug as artist', 'a.slug', 'a.updated_at', 'l.updated_at as listed']).execute();
    const artists = new Map<string, Date>();
    const entries = rows.map(r => {
      const updatedAt = r.updated_at > r.listed ? r.updated_at : r.listed;
      const prev = artists.get(r.artist);
      if (!prev || prev < updatedAt) artists.set(r.artist, updatedAt);
      return { path: `/art/${r.artist}/${r.slug}`, updatedAt };
    });
    return [...[...artists].map(([slug, updatedAt]) => ({ path: `/artists/${slug}`, updatedAt })), ...entries];
  }

  async liveListing(artistSlug: string, artworkSlug: string) {
    const row = await this.live(false).select('l.tenant_id').where('t.slug', '=', artistSlug).where('a.slug', '=', artworkSlug).executeTakeFirst();
    return row && { tenantId: row.tenant_id };
  }
}
