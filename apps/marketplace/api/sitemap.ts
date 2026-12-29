/** /sitemap.xml and /robots.txt, built from the marketplace's live listings. */
import type { MarketplaceSitemapEntry } from '@platform/contracts';

const xmlEscape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = `${request.headers.get('x-forwarded-proto') ?? 'https'}://${request.headers.get('x-forwarded-host') ?? url.host}`;

  if (url.searchParams.get('file') === 'robots') {
    return new Response(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }

  const api = (process.env.API_URL ?? '').replace(/\/$/, '');
  let entries: MarketplaceSitemapEntry[] = [];
  try {
    const res = await fetch(`${api}/public/marketplace/sitemap`);
    if (res.ok) entries = (await res.json()) as MarketplaceSitemapEntry[];
  } catch {
    // An empty sitemap still lists the main pages.
  }
  const urls = [
    { path: '/', updatedAt: undefined },
    { path: '/art', updatedAt: undefined },
    { path: '/artists', updatedAt: undefined },
    ...entries,
  ]
    .map(e => `  <url><loc>${xmlEscape(origin + e.path)}</loc>${e.updatedAt ? `<lastmod>${e.updatedAt.slice(0, 10)}</lastmod>` : ''}</url>`)
    .join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=3600' },
  });
}
