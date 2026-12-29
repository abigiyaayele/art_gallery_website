import type {
  ApplicationStatus,
  AssetDto,
  Discount,
  MarketplaceSearchQuery,
  ArtistApplicationInput,
  ListingDetailsInput,
  ListingStatus,
  MarketplaceSettingsDto,
  MarketplaceSettingsInput,
  ShopSettingsInput,
} from '@platform/contracts';
import type { ListingArtwork } from '../domain/listing.js';

export interface PlatformSettingsRepository {
  get(): Promise<MarketplaceSettingsDto>;
  save(input: MarketplaceSettingsInput): Promise<MarketplaceSettingsDto>;
}

export interface ApplicationRecord extends Omit<ArtistApplicationInput, 'password' | 'website'> {
  id: string;
  passwordHash: string;
  status: ApplicationStatus;
  reviewNote: string;
  tenantId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export interface ApplicationRepository {
  create(input: Omit<ApplicationRecord, 'id' | 'status' | 'reviewNote' | 'tenantId' | 'reviewedAt' | 'createdAt'>): Promise<ApplicationRecord>;
  hasPending(email: string): Promise<boolean>;
  list(status: ApplicationStatus | undefined): Promise<ApplicationRecord[]>;
  find(id: string): Promise<ApplicationRecord | undefined>;
  /** Marks a pending application reviewed; false when it was no longer pending. */
  review(id: string, change: { status: 'approved' | 'rejected'; note: string; reviewerId: string; tenantId?: string }): Promise<boolean>;
}

export interface ShopProfile {
  trusted: boolean;
  commissionBps: number | null;
  shipsFromCountry: string;
  handlingDays: number;
}

export interface ListingRecord extends ListingDetailsInput {
  artworkId: string;
  status: ListingStatus;
  reviewNote: string;
  submittedAt: Date | null;
  reviewedAt: Date | null;
}

export interface ListingSummaryRecord {
  artworkId: string;
  tenantId: string;
  title: string;
  artworkStatus: ListingArtwork['status'];
  priceCents: number | null;
  currency: string;
  coverAssetId: string | null;
  status: ListingStatus;
  reviewNote: string;
  submittedAt: Date | null;
}

export interface ReviewQueueRecord extends ListingSummaryRecord {
  artistName: string;
  medium: string;
  widthCm: number | null;
  heightCm: number | null;
  style: string;
  subject: string;
}

export interface ListingRepository {
  /** The artwork's facts a listing depends on; undefined when the artwork is not this tenant's. */
  artwork(tenantId: string, artworkId: string): Promise<ListingArtwork | undefined>;
  find(tenantId: string, artworkId: string): Promise<ListingRecord | undefined>;
  saveDetails(tenantId: string, artworkId: string, details: ListingDetailsInput): Promise<void>;
  setStatus(tenantId: string, artworkId: string, status: ListingStatus, change?: { note?: string; submitted?: boolean; reviewed?: boolean }): Promise<void>;
  /** Every artwork of the tenant with its listing state (not_listed when there is none). */
  summaries(tenantId: string): Promise<ListingSummaryRecord[]>;
  reviewQueue(): Promise<ReviewQueueRecord[]>;
  /** A listing in review, from any tenant; for the admin. */
  findInReview(artworkId: string): Promise<{ tenantId: string } | undefined>;
  shop(tenantId: string): Promise<ShopProfile | undefined>;
  saveShop(tenantId: string, input: ShopSettingsInput): Promise<void>;
  setTrusted(tenantId: string, trusted: boolean): Promise<boolean>;
  /** Whether the artist's profile has a bio and a photo. */
  profileComplete(tenantId: string): Promise<boolean>;
}

/** Thumbnail URLs for artwork cover images, signed when needed. */
export interface CoverImages {
  thumbs(tenantId: string, assetIds: string[]): Promise<Map<string, string>>;
}

/** Whether the artist can take payments (Chapa connected). */
export interface PaymentsStatus {
  enabled(tenantId: string): Promise<boolean>;
}

// ---- Public marketplace -------------------------------------------------------

export interface CardRecord {
  tenantId: string;
  artistSlug: string;
  artistName: string;
  artistLocation: string;
  slug: string;
  title: string;
  medium: string;
  year: number | null;
  widthCm: number | null;
  heightCm: number | null;
  style: string;
  subject: string;
  priceCents: number | null;
  currency: string;
  discount: Discount | null;
  sold: boolean;
  coverAssetId: string | null;
}

export interface ArtworkDetailRecord extends CardRecord {
  artworkId: string;
  description: string;
  story: string;
  tags: string[];
  seoTitle: string;
  seoDescription: string;
  depthCm: number | null;
  weightKg: number | null;
  framed: boolean;
  readyToHang: boolean;
  imageIds: string[];
  shipsFromCountry: string;
  handlingDays: number;
}

export interface ArtistRecord {
  tenantId: string;
  slug: string;
  name: string;
  location: string;
  tagline: string;
  bio: string;
  statement: string;
  photoAssetId: string | null;
  artworkCount: number;
  primaryHost: string | null;
}

export interface BrowseRepository {
  search(query: MarketplaceSearchQuery): Promise<{ items: CardRecord[]; total: number }>;
  artwork(artistSlug: string, artworkSlug: string): Promise<ArtworkDetailRecord | undefined>;
  /** Live works similar to this one (same style or subject), from any artist but this one. */
  similar(artwork: ArtworkDetailRecord, limit: number): Promise<CardRecord[]>;
  artists(query: { q?: string; limit: number }): Promise<ArtistRecord[]>;
  artist(slug: string): Promise<ArtistRecord | undefined>;
  styleCounts(): Promise<{ name: string; count: number }[]>;
  sitemap(): Promise<{ path: string; updatedAt: Date }[]>;
  /** The tenant behind a live listing, for inquiries. */
  liveListing(artistSlug: string, artworkSlug: string): Promise<{ tenantId: string } | undefined>;
}

/** Public (unsigned, cacheable) image URLs; artwork images are public once published. */
export interface PublicImages {
  describe(tenantId: string, assetIds: string[]): Promise<Map<string, AssetDto>>;
}
