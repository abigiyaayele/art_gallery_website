import type {
  AssetDto,
  MarketplaceArtistCardDto,
  MarketplaceArtistDto,
  MarketplaceArtworkCardDto,
  MarketplaceArtworkDto,
  MarketplaceHomeDto,
  MarketplaceImageDto,
  MarketplaceInquiryInput,
  MarketplaceSearchQuery,
  Page,
} from '@platform/contracts';
import { NotFoundError } from '../../../shared/errors.js';
import { computePrice } from '../../catalog/domain/pricing.js';
import { orientationOf } from '../domain/listing.js';
import type { ArtistRecord, BrowseRepository, CardRecord, PlatformSettingsRepository, PublicImages } from './ports.js';

function toImage(a: AssetDto | undefined, fallbackAlt: string): MarketplaceImageDto | null {
  if (!a || a.status !== 'ready') return null;
  const large = a.urls.large ?? a.urls.medium ?? a.urls.thumb;
  if (!large) return null;
  return {
    alt: a.altText || fallbackAlt,
    width: a.width,
    height: a.height,
    thumb: a.urls.thumb ?? large,
    medium: a.urls.medium ?? large,
    large,
  };
}

/** Sends an inquiry to the artist, as if made on their own website. */
export interface InquirySink {
  submit(tenantId: string, input: { name: string; email: string; phone: string; message: string; artworkSlug: string; website?: string }): Promise<void>;
}

/** What buyers browse: live listings from every artist, read-only and public. */
export class BrowseMarketplace {
  constructor(
    private readonly repo: BrowseRepository,
    private readonly images: PublicImages,
    private readonly settings: PlatformSettingsRepository,
    private readonly inquiries: InquirySink,
  ) {}

  private async describeAll(pairs: { tenantId: string; id: string | null }[]) {
    const byTenant = new Map<string, string[]>();
    for (const p of pairs) if (p.id) byTenant.set(p.tenantId, [...(byTenant.get(p.tenantId) ?? []), p.id]);
    const out = new Map<string, AssetDto>();
    for (const [tenantId, ids] of byTenant) for (const [id, a] of await this.images.describe(tenantId, ids)) out.set(id, a);
    return out;
  }

  private async cards(rows: CardRecord[]): Promise<MarketplaceArtworkCardDto[]> {
    const assets = await this.describeAll(rows.map(r => ({ tenantId: r.tenantId, id: r.coverAssetId })));
    return rows.map(r => ({
      slug: r.slug,
      title: r.title,
      artist: { slug: r.artistSlug, name: r.artistName, location: r.artistLocation },
      medium: r.medium,
      year: r.year,
      widthCm: r.widthCm,
      heightCm: r.heightCm,
      orientation: orientationOf(r.widthCm, r.heightCm),
      style: r.style,
      subject: r.subject,
      price: computePrice(r.priceCents, r.currency, r.discount),
      sold: r.sold,
      image: r.coverAssetId ? toImage(assets.get(r.coverAssetId), r.title) : null,
    }));
  }

  private async artistCards(rows: ArtistRecord[]): Promise<MarketplaceArtistCardDto[]> {
    const photos = await this.describeAll(rows.map(r => ({ tenantId: r.tenantId, id: r.photoAssetId })));
    return Promise.all(
      rows.map(async r => {
        const { items } = await this.repo.search(searchDefaults({ artist: r.slug, limit: 3 }));
        const covers = (await this.cards(items)).map(c => c.image?.medium).filter((u): u is string => !!u);
        return {
          slug: r.slug,
          name: r.name,
          location: r.location,
          tagline: r.tagline,
          photoUrl: r.photoAssetId ? (toImage(photos.get(r.photoAssetId), r.name)?.medium ?? null) : null,
          artworkCount: r.artworkCount,
          covers,
        };
      }),
    );
  }

  async search(query: MarketplaceSearchQuery): Promise<Page<MarketplaceArtworkCardDto>> {
    const { items, total } = await this.repo.search(query);
    return { items: await this.cards(items), total };
  }

  async artwork(artistSlug: string, artworkSlug: string): Promise<MarketplaceArtworkDto> {
    const r = await this.repo.artwork(artistSlug, artworkSlug);
    if (!r) throw new NotFoundError('Artwork');
    const [card] = await this.cards([r]);
    const assets = await this.images.describe(r.tenantId, r.imageIds);
    const artist = await this.repo.artist(artistSlug);
    const more = (await this.repo.search(searchDefaults({ artist: artistSlug, limit: 5 }))).items.filter(m => m.slug !== r.slug).slice(0, 4);
    const similar = await this.repo.similar(r, 4);
    return {
      ...card!,
      description: r.description,
      story: r.story,
      tags: r.tags,
      depthCm: r.depthCm,
      weightKg: r.weightKg,
      framed: r.framed,
      readyToHang: r.readyToHang,
      images: r.imageIds.map(id => toImage(assets.get(id), r.title)).filter((x): x is MarketplaceImageDto => !!x),
      seoTitle: r.seoTitle || `${r.title} by ${r.artistName}`,
      seoDescription: r.seoDescription || r.description.slice(0, 160),
      shipsFromCountry: r.shipsFromCountry,
      handlingDays: r.handlingDays,
      // A sold work keeps its page; its artist may have nothing else live.
      artistProfile: artist
        ? (await this.artistCards([artist]))[0]!
        : { slug: r.artistSlug, name: r.artistName, location: r.artistLocation, tagline: '', photoUrl: null, artworkCount: 0, covers: [] },
      moreFromArtist: await this.cards(more),
      similar: await this.cards(similar),
    };
  }

  async artists(q: string | undefined): Promise<MarketplaceArtistCardDto[]> {
    return this.artistCards(await this.repo.artists({ q, limit: 60 }));
  }

  async artist(slug: string): Promise<MarketplaceArtistDto> {
    const r = await this.repo.artist(slug);
    if (!r) throw new NotFoundError('Artist');
    const [card] = await this.artistCards([r]);
    const { items } = await this.repo.search(searchDefaults({ artist: slug, includeSold: true, limit: 60 }));
    return {
      ...card!,
      bio: r.bio,
      statement: r.statement,
      websiteUrl: r.primaryHost ? `https://${r.primaryHost}` : null,
      artworks: await this.cards(items),
    };
  }

  async home(): Promise<MarketplaceHomeDto> {
    const [settings, newest, artists, styles] = await Promise.all([
      this.settings.get(),
      this.repo.search(searchDefaults({ limit: 12 })),
      this.repo.artists({ limit: 6 }),
      this.repo.styleCounts(),
    ]);
    return {
      marketplaceName: settings.marketplaceName,
      newest: await this.cards(newest.items),
      artists: await this.artistCards(artists),
      styles,
      totalArtworks: newest.total,
    };
  }

  async sitemap() {
    return (await this.repo.sitemap()).map(e => ({ path: e.path, updatedAt: e.updatedAt.toISOString() }));
  }

  async inquire(input: MarketplaceInquiryInput) {
    if (input.website) return;
    const listing = await this.repo.liveListing(input.artist, input.artwork);
    if (!listing) throw new NotFoundError('Artwork');
    await this.inquiries.submit(listing.tenantId, {
      name: input.name,
      email: input.email,
      phone: input.phone,
      message: input.message,
      artworkSlug: input.artwork,
    });
  }
}

function searchDefaults(over: Partial<MarketplaceSearchQuery>): MarketplaceSearchQuery {
  return { includeSold: false, sort: 'newest', limit: 24, offset: 0, ...over };
}
