import { truncateExcerpt } from './excerpt.util';

// CH-H26: the small HTML document a link-preview crawler reads for one published
// article. Crawlers do not run scripts, so apps/web (a single-page app) cannot
// give them per-article tags itself.

export const PREVIEW_CRAWLER_PATTERN =
  /facebookexternalhit|facebot|twitterbot|whatsapp|linkedinbot|slackbot|slack-imgproxy|telegrambot|discordbot|pinterest|skypeuripreview/i;

export function isPreviewCrawler(userAgent: string | undefined): boolean {
  return PREVIEW_CRAWLER_PATTERN.test(userAgent ?? '');
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

// Safe for both element text and quoted attribute values.
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);
}

export interface SharePreview {
  title: string;
  excerpt: string;
  publishedAt: Date;
  coverImage: { url: string; type: string } | null;
  // The real article page on the web app.
  articleUrl: string;
  // The address that was shared (this route). Null only when API_PUBLIC_BASE_URL is unusable.
  shareUrl: string | null;
  // The site's own share image, used when the article has no usable cover image.
  fallbackImageUrl: string;
}

export function renderSharePreview(preview: SharePreview): string {
  const cover = preview.coverImage;
  const candidate =
    cover?.type === 'image' && cover.url.startsWith('https://') ? cover.url : preview.fallbackImageUrl;
  const image = candidate.startsWith('https://') ? candidate : null;
  const title = preview.title;
  const description = truncateExcerpt(preview.excerpt.replace(/\s+/g, ' '));

  const property = (name: string, value: string) => `<meta property="${name}" content="${escapeHtml(value)}">`;
  const named = (name: string, value: string) => `<meta name="${name}" content="${escapeHtml(value)}">`;

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<title>${escapeHtml(title)}</title>`,
    named('description', description),
    property('og:type', 'article'),
    property('og:site_name', 'Soccernity'),
    property('og:title', title),
    property('og:description', description),
    ...(preview.shareUrl ? [property('og:url', preview.shareUrl)] : []),
    ...(image ? [property('og:image', image)] : []),
    property('article:published_time', preview.publishedAt.toISOString()),
    named('twitter:card', image ? 'summary_large_image' : 'summary'),
    named('twitter:title', title),
    named('twitter:description', description),
    ...(image ? [named('twitter:image', image)] : []),
    '</head>',
    '<body>',
    `<h1>${escapeHtml(title)}</h1>`,
    `<p>${escapeHtml(description)}</p>`,
    `<p><a href="${escapeHtml(preview.articleUrl)}">Read this article on Soccernity</a></p>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}
