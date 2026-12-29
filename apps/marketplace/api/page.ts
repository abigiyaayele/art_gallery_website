/**
 * Serves the app's index.html for artwork and artist pages with the page's own
 * title, description, Open Graph tags and structured data filled in, so search
 * engines and link previews see real content. The app then takes over in the
 * browser as usual. Any failure falls back to the plain index.html.
 */
import type { MarketplaceArtistDto, MarketplaceArtworkDto } from '@platform/contracts';

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** JSON inside <script> must not close the tag. */
const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

interface Meta {
  title: string;
  description: string;
  image?: string;
  url: string;
  type: string;
  jsonLd?: unknown;
}

function inject(html: string, m: Meta) {
  const tags = [
    `<title>${escape(m.title)}</title>`,
    `<meta name="description" content="${escape(m.description)}" />`,
    `<link rel="canonical" href="${escape(m.url)}" />`,
    `<meta property="og:title" content="${escape(m.title)}" />`,
    `<meta property="og:description" content="${escape(m.description)}" />`,
    `<meta property="og:type" content="${m.type}" />`,
    `<meta property="og:url" content="${escape(m.url)}" />`,
    m.image ? `<meta property="og:image" content="${escape(m.image)}" />` : '',
    `<meta name="twitter:card" content="${m.image ? 'summary_large_image' : 'summary'}" />`,
    m.jsonLd ? `<script type="application/ld+json">${jsonForScript(m.jsonLd)}</script>` : '',
  ]
    .filter(Boolean)
    .join('\n    ');
  return html
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta name="description"[^>]*>/, '')
    .replace('</head>', `    ${tags}\n  </head>`);
}

async function getJson<T>(url: string): Promise<T | undefined> {
  const res = await fetch(url, { headers: { accept: 'application/json' } });
  return res.ok ? ((await res.json()) as T) : undefined;
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = `${request.headers.get('x-forwarded-proto') ?? 'https'}://${request.headers.get('x-forwarded-host') ?? url.host}`;
  const html = await (await fetch(`${origin}/index.html`)).text();
  const api = (process.env.API_URL ?? '').replace(/\/$/, '');
  const kind = url.searchParams.get('kind');
  const artist = url.searchParams.get('artist') ?? '';
  const slug = url.searchParams.get('slug') ?? '';
  const send = (body: string, status = 200) =>
    new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600' } });

  try {
    if (!api || !/^[a-z0-9-]{1,80}$/.test(artist) || (kind === 'art' && !/^[a-z0-9-]{1,80}$/.test(slug))) return send(html);
    const info = await getJson<{ marketplaceName: string }>(`${api}/public/marketplace/info`);
    const site = info?.marketplaceName ?? 'Art Marketplace';

    if (kind === 'art') {
      const a = await getJson<MarketplaceArtworkDto>(`${api}/public/marketplace/artworks/${artist}/${slug}`);
      if (!a) return send(html, 404);
      const pageUrl = `${origin}/art/${artist}/${slug}`;
      return send(
        inject(html, {
          title: `${a.seoTitle} | ${site}`,
          description: a.seoDescription || `${a.title}, ${a.medium} by ${a.artist.name}.`,
          image: a.images[0]?.large,
          url: pageUrl,
          type: 'product',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'VisualArtwork',
            name: a.title,
            description: a.description,
            image: a.images.map(i => i.large),
            artMedium: a.medium,
            ...(a.widthCm && { width: { '@type': 'Distance', name: `${a.widthCm} cm` } }),
            ...(a.heightCm && { height: { '@type': 'Distance', name: `${a.heightCm} cm` } }),
            creator: { '@type': 'Person', name: a.artist.name, url: `${origin}/artists/${a.artist.slug}` },
            ...(a.price && {
              offers: {
                '@type': 'Offer',
                price: (a.price.effectiveCents / 100).toFixed(2),
                priceCurrency: a.price.currency,
                availability: a.sold ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock',
                url: pageUrl,
              },
            }),
          },
        }),
      );
    }

    if (kind === 'artist') {
      const a = await getJson<MarketplaceArtistDto>(`${api}/public/marketplace/artists/${artist}`);
      if (!a) return send(html, 404);
      return send(
        inject(html, {
          title: `${a.name}: artworks for sale | ${site}`,
          description: (a.tagline || a.bio || `Original art by ${a.name}.`).slice(0, 160),
          image: a.photoUrl ?? a.covers[0],
          url: `${origin}/artists/${artist}`,
          type: 'profile',
          jsonLd: { '@context': 'https://schema.org', '@type': 'Person', name: a.name, description: a.bio, image: a.photoUrl ?? undefined, homeLocation: a.location || undefined },
        }),
      );
    }
  } catch {
    // Fall through to the plain page.
  }
  return send(html);
}
