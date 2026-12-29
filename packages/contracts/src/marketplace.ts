import { z } from 'zod';
import { email, password } from './auth.js';
import { slug } from './common.js';

const text = (max: number) => z.string().trim().max(max);

// ---- Platform settings -------------------------------------------------------

/** Commission is kept between 1% and 2% of each sale, in basis points (150 = 1.5%). */
export const COMMISSION_MIN_BPS = 100;
export const COMMISSION_MAX_BPS = 200;
export const commissionBps = z.number().int().min(COMMISSION_MIN_BPS).max(COMMISSION_MAX_BPS);

export const marketplaceSettingsInput = z.object({
  marketplaceName: text(80).min(1),
  /** The marketplace's own domain, e.g. "artmarket.et"; empty until one is chosen. */
  marketplaceDomain: z.union([z.literal(''), z.string().trim().toLowerCase().max(253).regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Not a valid domain')]),
  commissionBps,
});
export type MarketplaceSettingsInput = z.infer<typeof marketplaceSettingsInput>;

export interface MarketplaceSettingsDto extends MarketplaceSettingsInput {
  updatedAt: string;
}

/** Public, for the sign-up page: what the platform is called and what it keeps. */
export interface MarketplaceInfoDto {
  marketplaceName: string;
  marketplaceDomain: string;
  commissionBps: number;
}

// ---- Artist applications -----------------------------------------------------

export const applicationStatuses = ['pending', 'approved', 'rejected'] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];

const url = z
  .string()
  .trim()
  .max(500)
  .url('Use a full link starting with https://')
  .refine(u => /^https?:\/\//i.test(u), 'Use a full link starting with https://');

export const artistApplicationInput = z.object({
  name: text(120).min(1),
  email,
  password,
  country: text(80).min(2),
  city: text(80).default(''),
  mediums: z.array(text(40).min(1)).min(1, 'Pick at least one medium').max(8),
  statement: text(2000).min(40, 'Tell us a little more (at least 40 characters)'),
  portfolioLinks: z.array(url).min(1, 'Add at least one link to your work').max(5),
  /** A honeypot field real people leave empty. */
  website: z.string().max(500).optional(),
});
export type ArtistApplicationInput = z.infer<typeof artistApplicationInput>;

export interface ArtistApplicationDto {
  id: string;
  name: string;
  email: string;
  country: string;
  city: string;
  mediums: string[];
  statement: string;
  portfolioLinks: string[];
  status: ApplicationStatus;
  reviewNote: string;
  tenantId: string | null;
  /** Whether the email already belongs to an account (approval then reuses it). */
  existingAccount: boolean;
  /** A free workspace slug suggested from the name. */
  suggestedSlug: string;
  reviewedAt: string | null;
  createdAt: string;
}

export const approveApplicationInput = z.object({
  slug,
  themeKey: z.string().min(1).max(40).default('minimal'),
  note: text(1000).default(''),
});
export type ApproveApplicationInput = z.infer<typeof approveApplicationInput>;

export const rejectApplicationInput = z.object({ note: text(1000).min(1, 'Tell the artist why') });

// ---- Listings --------------------------------------------------------------------

export const listingStatuses = ['not_listed', 'in_review', 'live', 'rejected'] as const;
export type ListingStatus = (typeof listingStatuses)[number];

export const artStyles = ['Abstract', 'Contemporary', 'Expressionism', 'Figurative', 'Impressionism', 'Minimalism', 'Modern', 'Pop art', 'Realism', 'Street art', 'Surrealism', 'Traditional', 'Other'] as const;
export const artSubjects = ['Abstract', 'Animals', 'Architecture', 'Cityscape', 'Culture', 'Faith', 'Landscape', 'Nature', 'People', 'Portrait', 'Still life', 'Other'] as const;

const cm = z.number().positive().max(10000).nullable();

export const listingDetailsInput = z.object({
  widthCm: cm,
  heightCm: cm,
  depthCm: cm,
  weightKg: z.number().positive().max(10000).nullable(),
  framed: z.boolean(),
  readyToHang: z.boolean(),
  style: z.union([z.literal(''), z.enum(artStyles)]),
  subject: z.union([z.literal(''), z.enum(artSubjects)]),
});
export type ListingDetailsInput = z.infer<typeof listingDetailsInput>;

export type Orientation = 'portrait' | 'landscape' | 'square';

export interface ListingDto extends ListingDetailsInput {
  artworkId: string;
  status: ListingStatus;
  reviewNote: string;
  orientation: Orientation | null;
  /** What still blocks submitting this artwork, in words for the artist. */
  missing: string[];
  submittedAt: string | null;
  reviewedAt: string | null;
}

/** One row of the artist's Marketplace page or the admin review queue. */
export interface ListingSummaryDto {
  artworkId: string;
  title: string;
  artworkStatus: 'draft' | 'available' | 'sold';
  priceCents: number | null;
  currency: string;
  coverUrl: string | null;
  status: ListingStatus;
  reviewNote: string;
  submittedAt: string | null;
}

export interface ReviewQueueItemDto extends ListingSummaryDto {
  tenantId: string;
  artistName: string;
  medium: string;
  widthCm: number | null;
  heightCm: number | null;
  style: string;
  subject: string;
}

export const rejectListingInput = z.object({ note: text(1000).min(1, 'Tell the artist why') });

// ---- Artist marketplace profile and onboarding -------------------------------

export const shopSettingsInput = z.object({
  shipsFromCountry: text(80).min(2),
  handlingDays: z.number().int().min(1).max(30),
});
export type ShopSettingsInput = z.infer<typeof shopSettingsInput>;

export interface OnboardingStepDto {
  key: 'profile' | 'shipping' | 'payments' | 'first_listing';
  title: string;
  done: boolean;
}

export interface MarketplaceStatusDto {
  marketplaceName: string;
  commissionBps: number;
  trusted: boolean;
  shop: { shipsFromCountry: string; handlingDays: number };
  steps: OnboardingStepDto[];
  counts: Record<ListingStatus, number>;
}
