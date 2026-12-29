import type {
  ArtistApplicationDto,
  ApplicationStatus,
  ListingDetailsInput,
  ListingDto,
  ListingStatus,
  ListingSummaryDto,
  MarketplaceInfoDto,
  MarketplaceSettingsDto,
  MarketplaceSettingsInput,
  MarketplaceStatusDto,
  ReviewQueueItemDto,
  ShopSettingsInput,
} from '@platform/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './api';

export const listingLabels: Record<ListingStatus, { label: string; tone: 'stone' | 'amber' | 'green' | 'red' }> = {
  not_listed: { label: 'Not listed', tone: 'stone' },
  in_review: { label: 'In review', tone: 'amber' },
  live: { label: 'Live', tone: 'green' },
  rejected: { label: 'Changes needed', tone: 'red' },
};

export const percent = (bps: number) => `${(bps / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;

export function useMarketplaceInfo() {
  return useQuery({ queryKey: ['marketplace', 'info'], queryFn: () => api<MarketplaceInfoDto>('/public/marketplace/info') });
}

// ---- Artist ----

function useInvalidateMarketplace() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['marketplace'] });
}

export function useMarketplaceStatus() {
  return useQuery({ queryKey: ['marketplace', 'status'], queryFn: () => api<MarketplaceStatusDto>('/marketplace') });
}

export function useSaveShop() {
  const invalidate = useInvalidateMarketplace();
  return useMutation({
    mutationFn: (input: ShopSettingsInput) => api<MarketplaceStatusDto>('/marketplace/shop', { method: 'PUT', json: input }),
    onSuccess: invalidate,
  });
}

export function useListingSummaries() {
  return useQuery({ queryKey: ['marketplace', 'listings'], queryFn: () => api<ListingSummaryDto[]>('/marketplace/listings') });
}

export function useListing(artworkId: string) {
  return useQuery({ queryKey: ['marketplace', 'listing', artworkId], queryFn: () => api<ListingDto>(`/artworks/${artworkId}/listing`) });
}

export function useListingActions(artworkId: string) {
  const qc = useQueryClient();
  const onSuccess = (data: ListingDto) => {
    qc.setQueryData(['marketplace', 'listing', artworkId], data);
    qc.invalidateQueries({ queryKey: ['marketplace', 'status'] });
    qc.invalidateQueries({ queryKey: ['marketplace', 'listings'] });
  };
  return {
    save: useMutation({
      mutationFn: (details: ListingDetailsInput) => api<ListingDto>(`/artworks/${artworkId}/listing`, { method: 'PUT', json: details }),
      onSuccess,
    }),
    submit: useMutation({ mutationFn: () => api<ListingDto>(`/artworks/${artworkId}/listing/submit`, { method: 'POST' }), onSuccess }),
    withdraw: useMutation({ mutationFn: () => api<ListingDto>(`/artworks/${artworkId}/listing/withdraw`, { method: 'POST' }), onSuccess }),
  };
}

// ---- Platform admin ----

export function useApplications(status: ApplicationStatus) {
  return useQuery({ queryKey: ['admin', 'applications', status], queryFn: () => api<ArtistApplicationDto[]>(`/admin/applications?status=${status}`) });
}

export function useApplicationActions() {
  const qc = useQueryClient();
  const onSuccess = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'applications'] });
    qc.invalidateQueries({ queryKey: ['admin', 'tenants'] });
  };
  return {
    approve: useMutation({
      mutationFn: ({ id, slug, themeKey, note }: { id: string; slug: string; themeKey: string; note: string }) =>
        api(`/admin/applications/${id}/approve`, { method: 'POST', json: { slug, themeKey, note } }),
      onSuccess,
    }),
    reject: useMutation({
      mutationFn: ({ id, note }: { id: string; note: string }) => api(`/admin/applications/${id}/reject`, { method: 'POST', json: { note } }),
      onSuccess,
    }),
  };
}

export function useReviewQueue() {
  return useQuery({ queryKey: ['admin', 'listing-review'], queryFn: () => api<ReviewQueueItemDto[]>('/admin/listings/review') });
}

export function useReviewActions() {
  const qc = useQueryClient();
  const onSuccess = () => qc.invalidateQueries({ queryKey: ['admin', 'listing-review'] });
  return {
    approve: useMutation({ mutationFn: (id: string) => api(`/admin/listings/${id}/approve`, { method: 'POST' }), onSuccess }),
    reject: useMutation({
      mutationFn: ({ id, note }: { id: string; note: string }) => api(`/admin/listings/${id}/reject`, { method: 'POST', json: { note } }),
      onSuccess,
    }),
    trust: useMutation({
      mutationFn: (tenantId: string) => api(`/admin/tenants/${tenantId}/marketplace-trusted`, { method: 'PUT', json: { trusted: true } }),
    }),
  };
}

export function useMarketplaceSettings() {
  return useQuery({ queryKey: ['admin', 'marketplace-settings'], queryFn: () => api<MarketplaceSettingsDto>('/admin/marketplace/settings') });
}

export function useSaveMarketplaceSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: MarketplaceSettingsInput) => api<MarketplaceSettingsDto>('/admin/marketplace/settings', { method: 'PUT', json: input }),
    onSuccess: data => {
      qc.setQueryData(['admin', 'marketplace-settings'], data);
      qc.invalidateQueries({ queryKey: ['marketplace'] });
    },
  });
}
