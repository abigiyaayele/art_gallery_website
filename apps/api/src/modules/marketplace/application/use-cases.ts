import type {
  ApplicationStatus,
  ApproveApplicationInput,
  ArtistApplicationDto,
  ArtistApplicationInput,
  ListingDetailsInput,
  ListingDto,
  ListingStatus,
  ListingSummaryDto,
  MarketplaceInfoDto,
  MarketplaceSettingsInput,
  MarketplaceStatusDto,
  ReviewQueueItemDto,
  ShopSettingsInput,
  TenantDto,
} from '@platform/contracts';
import { listingStatuses } from '@platform/contracts';
import { assertCan, assertPlatformAdmin } from '../../../shared/auth/policy.js';
import type { Actor } from '../../../shared/context.js';
import { ConflictError, DomainError, NotFoundError } from '../../../shared/errors.js';
import type { PasswordHasher } from '../../identity/application/ports.js';
import { missingForSubmission, orientationOf, slugFromName, statusOnSubmit } from '../domain/listing.js';
import type {
  ApplicationRecord,
  ApplicationRepository,
  CoverImages,
  ListingRecord,
  ListingRepository,
  ListingSummaryRecord,
  PaymentsStatus,
  PlatformSettingsRepository,
} from './ports.js';

// ---- Platform settings -------------------------------------------------------

export class GetMarketplaceInfo {
  constructor(private readonly settings: PlatformSettingsRepository) {}

  async execute(): Promise<MarketplaceInfoDto> {
    const { marketplaceName, marketplaceDomain, commissionBps } = await this.settings.get();
    return { marketplaceName, marketplaceDomain, commissionBps };
  }
}

export class GetMarketplaceSettings {
  constructor(private readonly settings: PlatformSettingsRepository) {}

  async execute(actor: Actor | undefined) {
    assertPlatformAdmin(actor);
    return this.settings.get();
  }
}

export class SaveMarketplaceSettings {
  constructor(private readonly settings: PlatformSettingsRepository) {}

  async execute(actor: Actor | undefined, input: MarketplaceSettingsInput) {
    assertPlatformAdmin(actor);
    return this.settings.save(input);
  }
}

// ---- Artist applications -----------------------------------------------------

/** Creates the artist's workspace and owner account on approval. */
export interface WorkspaceCreator {
  create(
    actor: Actor,
    input: { name: string; slug: string; themeKey: string; owner: { email: string; name: string; passwordHash: string } },
  ): Promise<TenantDto>;
  slugTaken(slug: string): Promise<boolean>;
  emailHasAccount(email: string): Promise<boolean>;
  /** Copies what the artist told us when applying onto their new profile and shop. */
  seedProfile(tenantId: string, application: ApplicationRecord): Promise<void>;
}

export class SubmitApplication {
  constructor(
    private readonly applications: ApplicationRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async execute(input: ArtistApplicationInput): Promise<{ id: string } | undefined> {
    // A filled honeypot is a bot: pretend it worked and store nothing.
    if (input.website) return undefined;
    if (await this.applications.hasPending(input.email)) {
      throw new ConflictError('An application with this email is already waiting for review');
    }
    const { password, website: _website, ...rest } = input;
    const created = await this.applications.create({ ...rest, passwordHash: await this.hasher.hash(password) });
    return { id: created.id };
  }
}

export class ListApplications {
  constructor(
    private readonly applications: ApplicationRepository,
    private readonly workspaces: WorkspaceCreator,
  ) {}

  async execute(actor: Actor | undefined, status: ApplicationStatus | undefined): Promise<ArtistApplicationDto[]> {
    assertPlatformAdmin(actor);
    const rows = await this.applications.list(status);
    return Promise.all(rows.map(r => toApplicationDto(r, this.workspaces)));
  }
}

async function suggestSlug(name: string, workspaces: WorkspaceCreator) {
  const base = slugFromName(name);
  for (let n = 1; n < 50; n++) {
    const candidate = n === 1 ? base : `${base.slice(0, 36)}-${n}`;
    if (!(await workspaces.slugTaken(candidate))) return candidate;
  }
  return `${base.slice(0, 30)}-${Date.now().toString(36).slice(-6)}`;
}

async function toApplicationDto(r: ApplicationRecord, workspaces: WorkspaceCreator): Promise<ArtistApplicationDto> {
  const pending = r.status === 'pending';
  return {
    id: r.id,
    name: r.name,
    email: r.email,
    country: r.country,
    city: r.city,
    mediums: r.mediums,
    statement: r.statement,
    portfolioLinks: r.portfolioLinks,
    status: r.status,
    reviewNote: r.reviewNote,
    tenantId: r.tenantId,
    existingAccount: pending ? await workspaces.emailHasAccount(r.email) : false,
    suggestedSlug: pending ? await suggestSlug(r.name, workspaces) : '',
    reviewedAt: r.reviewedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

export class ApproveApplication {
  constructor(
    private readonly applications: ApplicationRepository,
    private readonly workspaces: WorkspaceCreator,
  ) {}

  async execute(actor: Actor | undefined, id: string, input: ApproveApplicationInput): Promise<TenantDto> {
    assertPlatformAdmin(actor);
    const application = await this.applications.find(id);
    if (!application) throw new NotFoundError('Application');
    if (application.status !== 'pending') throw new ConflictError('This application has already been reviewed');

    const tenant = await this.workspaces.create(actor, {
      name: application.name,
      slug: input.slug,
      themeKey: input.themeKey,
      owner: { email: application.email, name: application.name, passwordHash: application.passwordHash },
    });
    await this.workspaces.seedProfile(tenant.id, application);
    await this.applications.review(id, { status: 'approved', note: input.note, reviewerId: actor.userId, tenantId: tenant.id });
    return tenant;
  }
}

export class RejectApplication {
  constructor(private readonly applications: ApplicationRepository) {}

  async execute(actor: Actor | undefined, id: string, note: string) {
    assertPlatformAdmin(actor);
    const application = await this.applications.find(id);
    if (!application) throw new NotFoundError('Application');
    if (!(await this.applications.review(id, { status: 'rejected', note, reviewerId: actor.userId }))) {
      throw new ConflictError('This application has already been reviewed');
    }
  }
}

// ---- The artist's listings ------------------------------------------------------

const emptyDetails: ListingDetailsInput = {
  widthCm: null,
  heightCm: null,
  depthCm: null,
  weightKg: null,
  framed: false,
  readyToHang: false,
  style: '',
  subject: '',
};

export class MarketplaceListings {
  constructor(
    private readonly listings: ListingRepository,
    private readonly covers: CoverImages,
  ) {}

  async get(actor: Actor, artworkId: string): Promise<ListingDto> {
    assertCan(actor, 'artwork:write');
    const artwork = await this.listings.artwork(actor.tenantId, artworkId);
    if (!artwork) throw new NotFoundError('Artwork');
    const listing = await this.listings.find(actor.tenantId, artworkId);
    const shop = await this.listings.shop(actor.tenantId);
    const details = listing ? pickDetails(listing) : emptyDetails;
    return {
      artworkId,
      ...details,
      status: listing?.status ?? 'not_listed',
      reviewNote: listing?.reviewNote ?? '',
      orientation: orientationOf(details.widthCm, details.heightCm),
      missing: missingForSubmission(artwork, details, shop?.shipsFromCountry ?? ''),
      submittedAt: listing?.submittedAt?.toISOString() ?? null,
      reviewedAt: listing?.reviewedAt?.toISOString() ?? null,
    };
  }

  async saveDetails(actor: Actor, artworkId: string, details: ListingDetailsInput): Promise<ListingDto> {
    assertCan(actor, 'artwork:write');
    if (!(await this.listings.artwork(actor.tenantId, artworkId))) throw new NotFoundError('Artwork');
    await this.listings.saveDetails(actor.tenantId, artworkId, details);
    return this.get(actor, artworkId);
  }

  /** Sends the artwork to the marketplace: to review, or straight live for trusted artists. */
  async submit(actor: Actor, artworkId: string): Promise<ListingDto> {
    assertCan(actor, 'artwork:publish');
    const current = await this.get(actor, artworkId);
    if (current.missing.length) {
      throw new DomainError('listing_incomplete', 'This artwork is not ready for the marketplace yet', { missing: current.missing });
    }
    if (current.status === 'live' || current.status === 'in_review') return current;
    const shop = await this.listings.shop(actor.tenantId);
    const next = statusOnSubmit(current.status, !!shop?.trusted);
    await this.listings.setStatus(actor.tenantId, artworkId, next, { note: '', submitted: true, reviewed: next === 'live' });
    return this.get(actor, artworkId);
  }

  /** Takes the artwork off the marketplace (or out of review). Details are kept. */
  async withdraw(actor: Actor, artworkId: string): Promise<ListingDto> {
    assertCan(actor, 'artwork:publish');
    const current = await this.get(actor, artworkId);
    if (current.status !== 'not_listed') await this.listings.setStatus(actor.tenantId, artworkId, 'not_listed', { note: '' });
    return this.get(actor, artworkId);
  }

  async summaries(actor: Actor): Promise<ListingSummaryDto[]> {
    assertCan(actor, 'workspace:read');
    const rows = await this.listings.summaries(actor.tenantId);
    return toSummaries(rows, this.covers);
  }
}

function pickDetails(l: ListingRecord): ListingDetailsInput {
  return {
    widthCm: l.widthCm,
    heightCm: l.heightCm,
    depthCm: l.depthCm,
    weightKg: l.weightKg,
    framed: l.framed,
    readyToHang: l.readyToHang,
    style: l.style,
    subject: l.subject,
  };
}

async function toSummaries<T extends ListingSummaryRecord>(rows: T[], covers: CoverImages) {
  const byTenant = new Map<string, string[]>();
  for (const r of rows) if (r.coverAssetId) byTenant.set(r.tenantId, [...(byTenant.get(r.tenantId) ?? []), r.coverAssetId]);
  const urls = new Map<string, string>();
  for (const [tenantId, ids] of byTenant) for (const [id, url] of await covers.thumbs(tenantId, ids)) urls.set(id, url);
  return rows.map(({ tenantId: _t, coverAssetId, submittedAt, ...r }) => ({
    ...r,
    coverUrl: coverAssetId ? (urls.get(coverAssetId) ?? null) : null,
    submittedAt: submittedAt?.toISOString() ?? null,
  }));
}

// ---- The artist's shop and onboarding -----------------------------------------

export class MarketplaceStatus {
  constructor(
    private readonly listings: ListingRepository,
    private readonly settings: PlatformSettingsRepository,
    private readonly payments: PaymentsStatus,
  ) {}

  async get(actor: Actor): Promise<MarketplaceStatusDto> {
    assertCan(actor, 'workspace:read');
    const tenantId = actor.tenantId;
    const [shop, platform, profile, payments, rows] = await Promise.all([
      this.listings.shop(tenantId),
      this.settings.get(),
      this.listings.profileComplete(tenantId),
      this.payments.enabled(tenantId),
      this.listings.summaries(tenantId),
    ]);
    if (!shop) throw new NotFoundError('Workspace');
    const counts = Object.fromEntries(listingStatuses.map(s => [s, 0])) as Record<ListingStatus, number>;
    for (const r of rows) counts[r.status]++;
    return {
      marketplaceName: platform.marketplaceName,
      commissionBps: shop.commissionBps ?? platform.commissionBps,
      trusted: shop.trusted,
      shop: { shipsFromCountry: shop.shipsFromCountry, handlingDays: shop.handlingDays },
      steps: [
        { key: 'profile', title: 'Add a bio and a photo of yourself on your Profile', done: profile },
        { key: 'shipping', title: 'Set the country you ship from', done: !!shop.shipsFromCountry.trim() },
        { key: 'payments', title: 'Connect Chapa in Settings so buyers can pay you', done: payments },
        { key: 'first_listing', title: 'Send your first artwork to the marketplace', done: counts.in_review + counts.live > 0 },
      ],
      counts,
    };
  }

  async saveShop(actor: Actor, input: ShopSettingsInput) {
    assertCan(actor, 'workspace:manage');
    await this.listings.saveShop(actor.tenantId, input);
    return this.get(actor);
  }
}

// ---- Admin listing review ---------------------------------------------------------

export class ListingReview {
  constructor(
    private readonly listings: ListingRepository,
    private readonly covers: CoverImages,
  ) {}

  async queue(actor: Actor | undefined): Promise<ReviewQueueItemDto[]> {
    assertPlatformAdmin(actor);
    const rows = await this.listings.reviewQueue();
    const summaries = await toSummaries(rows, this.covers);
    return rows.map((r, i) => ({
      ...summaries[i]!,
      tenantId: r.tenantId,
      artistName: r.artistName,
      medium: r.medium,
      widthCm: r.widthCm,
      heightCm: r.heightCm,
      style: r.style,
      subject: r.subject,
    }));
  }

  async approve(actor: Actor | undefined, artworkId: string) {
    assertPlatformAdmin(actor);
    const found = await this.listings.findInReview(artworkId);
    if (!found) throw new NotFoundError('Listing in review');
    await this.listings.setStatus(found.tenantId, artworkId, 'live', { note: '', reviewed: true });
  }

  async reject(actor: Actor | undefined, artworkId: string, note: string) {
    assertPlatformAdmin(actor);
    const found = await this.listings.findInReview(artworkId);
    if (!found) throw new NotFoundError('Listing in review');
    await this.listings.setStatus(found.tenantId, artworkId, 'rejected', { note, reviewed: true });
  }

  async setTrusted(actor: Actor | undefined, tenantId: string, trusted: boolean) {
    assertPlatformAdmin(actor);
    if (!(await this.listings.setTrusted(tenantId, trusted))) throw new NotFoundError('Tenant');
  }
}
