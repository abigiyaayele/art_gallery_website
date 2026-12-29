import {
  applicationStatuses,
  approveApplicationInput,
  artistApplicationInput,
  listingDetailsInput,
  marketplaceInquiryInput,
  marketplaceSearchQuery,
  slug,
  marketplaceSettingsInput,
  rejectApplicationInput,
  rejectListingInput,
  shopSettingsInput,
  uuid,
} from '@platform/contracts';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { requireActor } from '../../../shared/http/auth.js';
import { parse } from '../../../shared/http/validate.js';
import type {
  ApproveApplication,
  GetMarketplaceInfo,
  GetMarketplaceSettings,
  ListApplications,
  ListingReview,
  MarketplaceListings,
  MarketplaceStatus,
  RejectApplication,
  SaveMarketplaceSettings,
  SubmitApplication,
} from '../application/use-cases.js';
import type { BrowseMarketplace } from '../application/browse.js';

export interface MarketplaceUseCases {
  info: GetMarketplaceInfo;
  getSettings: GetMarketplaceSettings;
  saveSettings: SaveMarketplaceSettings;
  apply: SubmitApplication;
  listApplications: ListApplications;
  approveApplication: ApproveApplication;
  rejectApplication: RejectApplication;
  listings: MarketplaceListings;
  status: MarketplaceStatus;
  review: ListingReview;
  browse: BrowseMarketplace;
}

const idParam = z.object({ id: uuid });

export function marketplaceRoutes(uc: MarketplaceUseCases) {
  return async (app: FastifyInstance) => {
    // Public: the sign-up page
    app.get('/public/marketplace/info', async () => uc.info.execute());
    app.post('/public/marketplace/applications', { config: { rateLimit: { max: 5, timeWindow: '1 hour' } } }, async (req, reply) => {
      await uc.apply.execute(parse(artistApplicationInput, req.body));
      return reply.status(201).send({ ok: true });
    });

    // Public: the marketplace buyers browse. Short public caching keeps it fast.
    const cached = {
      onSend: async (_req: FastifyRequest, reply: FastifyReply, payload: unknown) => {
        if (reply.statusCode === 200) reply.header('cache-control', 'public, max-age=60');
        return payload;
      },
    };
    app.get('/public/marketplace/home', cached, async () => uc.browse.home());
    app.get('/public/marketplace/artworks', cached, async req => uc.browse.search(parse(marketplaceSearchQuery, req.query)));
    app.get('/public/marketplace/artworks/:artist/:artwork', cached, async req => {
      const p = parse(z.object({ artist: slug, artwork: z.string().min(1).max(80) }), req.params);
      return uc.browse.artwork(p.artist, p.artwork);
    });
    app.get('/public/marketplace/artists', cached, async req => {
      const { q } = parse(z.object({ q: z.string().trim().max(100).optional() }), req.query);
      return uc.browse.artists(q || undefined);
    });
    app.get('/public/marketplace/artists/:artist', cached, async req => uc.browse.artist(parse(z.object({ artist: slug }), req.params).artist));
    app.get('/public/marketplace/sitemap', cached, async () => uc.browse.sitemap());
    app.post('/public/marketplace/inquiries', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
      await uc.browse.inquire(parse(marketplaceInquiryInput, req.body));
      return reply.status(201).send({ ok: true });
    });

    // Artist: shop, onboarding and listings
    app.get('/marketplace', async req => uc.status.get(requireActor(req)));
    app.put('/marketplace/shop', async req => uc.status.saveShop(requireActor(req), parse(shopSettingsInput, req.body)));
    app.get('/marketplace/listings', async req => uc.listings.summaries(requireActor(req)));
    app.get('/artworks/:id/listing', async req => uc.listings.get(requireActor(req), parse(idParam, req.params).id));
    app.put('/artworks/:id/listing', async req =>
      uc.listings.saveDetails(requireActor(req), parse(idParam, req.params).id, parse(listingDetailsInput, req.body)),
    );
    app.post('/artworks/:id/listing/submit', async req => uc.listings.submit(requireActor(req), parse(idParam, req.params).id));
    app.post('/artworks/:id/listing/withdraw', async req => uc.listings.withdraw(requireActor(req), parse(idParam, req.params).id));

    // Platform admin
    app.get('/admin/marketplace/settings', async req => uc.getSettings.execute(requireActor(req)));
    app.put('/admin/marketplace/settings', async req => uc.saveSettings.execute(requireActor(req), parse(marketplaceSettingsInput, req.body)));

    app.get('/admin/applications', async req => {
      const { status } = parse(z.object({ status: z.enum(applicationStatuses).optional() }), req.query);
      return uc.listApplications.execute(requireActor(req), status);
    });
    app.post('/admin/applications/:id/approve', async (req, reply) => {
      const tenant = await uc.approveApplication.execute(requireActor(req), parse(idParam, req.params).id, parse(approveApplicationInput, req.body));
      return reply.status(201).send(tenant);
    });
    app.post('/admin/applications/:id/reject', async (req, reply) => {
      await uc.rejectApplication.execute(requireActor(req), parse(idParam, req.params).id, parse(rejectApplicationInput, req.body).note);
      return reply.status(204).send();
    });

    app.get('/admin/listings/review', async req => uc.review.queue(requireActor(req)));
    app.post('/admin/listings/:id/approve', async (req, reply) => {
      await uc.review.approve(requireActor(req), parse(idParam, req.params).id);
      return reply.status(204).send();
    });
    app.post('/admin/listings/:id/reject', async (req, reply) => {
      await uc.review.reject(requireActor(req), parse(idParam, req.params).id, parse(rejectListingInput, req.body).note);
      return reply.status(204).send();
    });
    app.put('/admin/tenants/:id/marketplace-trusted', async (req, reply) => {
      const { trusted } = parse(z.object({ trusted: z.boolean() }), req.body);
      await uc.review.setTrusted(requireActor(req), parse(idParam, req.params).id, trusted);
      return reply.status(204).send();
    });
  };
}
