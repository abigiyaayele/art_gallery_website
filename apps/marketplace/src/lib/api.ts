import type {
  ApiError,
  MarketplaceArtistCardDto,
  MarketplaceArtistDto,
  MarketplaceArtworkCardDto,
  MarketplaceArtworkDto,
  MarketplaceHomeDto,
  MarketplaceInfoDto,
  MarketplaceInquiryInput,
  Page,
} from '@platform/contracts';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery } from '@tanstack/react-query';

const BASE = '/api';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers);
  let body = init.body;
  if (init.json !== undefined) {
    headers.set('content-type', 'application/json');
    body = JSON.stringify(init.json);
  }
  const res = await fetch(`${BASE}${path}`, { ...init, headers, body });
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(res.status, err?.error.message ?? res.statusText);
  }
  return (await res.json()) as T;
}

export const dashboardUrl = (import.meta.env.VITE_DASHBOARD_URL ?? 'http://localhost:5173').replace(/\/$/, '');

export const useInfo = () => useQuery({ queryKey: ['info'], queryFn: () => api<MarketplaceInfoDto>('/public/marketplace/info'), staleTime: 10 * 60_000 });

export const useHome = () => useQuery({ queryKey: ['home'], queryFn: () => api<MarketplaceHomeDto>('/public/marketplace/home') });

export const PAGE_SIZE = 24;

export function useSearch(params: URLSearchParams) {
  const qs = new URLSearchParams(params);
  qs.delete('offset');
  return useInfiniteQuery({
    queryKey: ['search', qs.toString()],
    queryFn: ({ pageParam }) => {
      const page = new URLSearchParams(qs);
      page.set('limit', String(PAGE_SIZE));
      page.set('offset', String(pageParam));
      return api<Page<MarketplaceArtworkCardDto>>(`/public/marketplace/artworks?${page}`);
    },
    initialPageParam: 0,
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
  });
}

export const useArtwork = (artist: string, slug: string) =>
  useQuery({ queryKey: ['artwork', artist, slug], queryFn: () => api<MarketplaceArtworkDto>(`/public/marketplace/artworks/${artist}/${slug}`) });

export const useArtists = (q: string) =>
  useQuery({
    queryKey: ['artists', q],
    queryFn: () => api<MarketplaceArtistCardDto[]>(`/public/marketplace/artists${q ? `?q=${encodeURIComponent(q)}` : ''}`),
    placeholderData: keepPreviousData,
  });

export const useArtist = (slug: string) => useQuery({ queryKey: ['artist', slug], queryFn: () => api<MarketplaceArtistDto>(`/public/marketplace/artists/${slug}`) });

export const useInquiry = () =>
  useMutation({ mutationFn: (input: MarketplaceInquiryInput) => api<{ ok: true }>('/public/marketplace/inquiries', { method: 'POST', json: input }) });
