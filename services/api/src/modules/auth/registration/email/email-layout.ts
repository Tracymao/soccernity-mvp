// CH-H18 / sprint-6/emails-premium: the one branded HTML layout for every outgoing email (the "premium" card
// layout, approved by the founder on 2026-12-04). Email-client rules: table layout, inline styles on every element,
// one <style> block that only holds the small-screen and dark-scheme media queries, no script, no web fonts, no
// background images. Light is what the inline styles say; a mail app that reads prefers-color-scheme gets the dark
// values from the <style> block.
//
// Colours are the two brand colours, or a brand colour blended with white (written as hex because email clients
// ignore alpha). No other colour is introduced:
//   #282E65 navy (brand)        #7BB929 green (brand)
//   #F4F9EE page background     green 8% on white
//   #EFF7E5 tint box fill       green 12% on white
//   #E9EAF0 card border         navy 10% on white
//   #575C87 body text           navy 78% on white
// Dark (the web's dark tokens, blended to solid hex the same way):
//   #0D0F21 page background     #161937 card
//   #2A3934 tint box fill       green 20% on the card
//   #393C55 card border         white 15% on the card
//   #A2A3AF body text           white 60% on the card
//   #FFFFFF headings, strong text and links; the button is green with navy text
import { escapeHtml } from './escape-html';
import { buildWebAppLink } from './web-app-link.util';

export const EMAIL_LOGO_PATH = '/email/soccernity-logo-mark.png';
// The same mark with its navy parts in white, for the dark card.
export const EMAIL_DARK_LOGO_PATH = '/email/soccernity-logo-mark-dark.png';

export const EMAIL_COLOURS = {
  navy: '#282E65',
  green: '#7BB929',
  page: '#F4F9EE',
  tint: '#EFF7E5',
  border: '#E9EAF0',
  body: '#575C87',
  white: '#FFFFFF',
} as const;

export const EMAIL_DARK_COLOURS = {
  page: '#0D0F21',
  card: '#161937',
  tint: '#2A3934',
  border: '#393C55',
  body: '#A2A3AF',
  white: '#FFFFFF',
  button: EMAIL_COLOURS.green,
  buttonText: EMAIL_COLOURS.navy,
} as const;

const { navy: NAVY, green: GREEN, page: PAGE, tint: TINT, border: BORDER, body: BODY, white: WHITE } = EMAIL_COLOURS;

const FONT_STACK = "-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Helvetica,Arial,sans-serif";
const FONT = `font-family:${FONT_STACK};`;
const WORDMARK_FONT = "font-family:Montserrat,'Helvetica Neue',Arial,sans-serif;";

const WRAP = 'word-break:break-word;overflow-wrap:anywhere;';
const PARAGRAPH =
  `margin:0 0 20px 0;padding:0;${FONT}font-size:16px;line-height:26px;color:${BODY};text-align:center;${WRAP}`;
const LINK = `color:${NAVY};font-weight:600;text-decoration:underline;`;
const STRONG = `font-weight:bold;color:${NAVY};`;
const TABLE = 'role="presentation" border="0" cellpadding="0" cellspacing="0"';

// Small-screen rules (and nothing else), at 520px and below.
const MOBILE_CSS =
  '@media (max-width:520px){' +
  '.sn-outer{padding:12px 12px 12px 12px !important;}' +
  '.sn-card{border-radius:12px !important;}' +
  '.sn-pad{padding-left:24px !important;padding-right:24px !important;}' +
  '.sn-title{font-size:24px !important;line-height:32px !important;}' +
  '.sn-btn{width:100% !important;}' +
  '}';

// Dark scheme. Classes and !important, because the light values are inline. A later rule of equal weight wins, so
// the button's link (.sn-card .sn-btn-cell a) is written to outweigh the other links.
const DARK = EMAIL_DARK_COLOURS;
const DARK_CSS =
  '@media (prefers-color-scheme:dark){' +
  `.sn-page{background-color:${DARK.page} !important;color-scheme:dark !important;}` +
  `.sn-card{background-color:${DARK.card} !important;border-color:${DARK.border} !important;}` +
  `.sn-pad,.sn-page p,.sn-page ul,.sn-page li,.sn-tint{color:${DARK.body} !important;}` +
  `.sn-title,.sn-word,.sn-card strong{color:${DARK.white} !important;}` +
  `.sn-card a{color:${DARK.white} !important;text-decoration:underline !important;}` +
  `.sn-tint span{color:${DARK.white} !important;}` +
  `.sn-tint{background-color:${DARK.tint} !important;}` +
  `.sn-btn-cell{background-color:${DARK.button} !important;}` +
  `.sn-card .sn-btn-cell a{color:${DARK.buttonText} !important;text-decoration:none !important;}` +
  '.sn-logo-light{display:none !important;}' +
  '.sn-logo-dark{display:block !important;}' +
  '}';

export interface EmailLayoutOptions {
  // Plain text (the subject line); escaped here.
  title: string;
  // The template's own body: bare <p>, <strong>, <a href="..."> and the output of renderEmailButton(),
  // renderEmailFallback() and renderEmailList().
  bodyHtml: string;
  // Plain text shown by inbox previews. Defaults to the title, so no new wording is introduced.
  preheader?: string;
  // Plain text below the card. Only for a template that already ships a footer line.
  footer?: string;
  // From emailLogoUrl(). Without it the wordmark text stands alone, so there is never a broken image.
  logoUrl?: string | null;
}

export function emailLogoUrl(webAppBaseUrl: string | undefined | null): string | null {
  return buildWebAppLink(webAppBaseUrl, EMAIL_LOGO_PATH, {});
}

// A "bulletproof" button: the table cell carries the colour and radius, the <a> carries the padding, and
// mso-padding-alt gives Outlook (which ignores padding on a link) the same height. Outlook shows square corners.
// Both arguments are escaped.
export function renderEmailButton(label: string, href: string): string {
  return (
    `<table ${TABLE} width="100%" style="width:100%;border-collapse:collapse;">` +
    `<tr><td align="center" style="padding:8px 0 28px 0;">` +
    `<table ${TABLE} class="sn-btn" width="280" style="width:280px;border-collapse:separate;">` +
    `<tr><td class="sn-btn-cell" align="center" bgcolor="${NAVY}" ` +
    `style="background-color:${NAVY};border-radius:8px;mso-padding-alt:16px 8px;">` +
    `<a href="${escapeHtml(href)}" style="display:block;padding:16px 8px;${FONT}font-size:16px;` +
    `font-weight:bold;line-height:20px;color:${WHITE};text-decoration:none;">${escapeHtml(label)}</a>` +
    `</td></tr></table>` +
    `</td></tr></table>`
  );
}

// The URL as displayed text, with a break opportunity (<wbr>) after each / ? & = - and _, so a long link wraps at
// a sensible point. Each piece is escaped on its own, so the pieces joined back together (tags removed) read as the
// plain URL. The element that holds the text also lets a very long token with none of those characters break
// anywhere instead of running past the box.
function breakableUrl(url: string): string {
  return url
    .split(/(?<=[/?&=\-_])/)
    .map((piece) => escapeHtml(piece))
    .join('<wbr>');
}

// CH-H56: the whole displayed URL (with its <wbr> break points) is ONE <a href="url">, so a mail app makes every part
// of it tappable, not just the part it would auto-link. The href is the exact url, attribute-escaped. Only an
// http(s) URL becomes a link; anything else (it should not happen) is shown as plain text in a span, as before.
const HTTP_URL = /^https?:\/\//i;
const URL_WRAP = 'overflow-wrap:anywhere;word-break:break-word;';
function fallbackUrl(url: string): string {
  const shown = breakableUrl(url);
  // The wrapping rule is on the URL only: on the whole box it would also split the lead-in sentence mid-word.
  if (!HTTP_URL.test(url)) return `<span style="color:${NAVY};font-weight:600;${URL_WRAP}">${shown}</span>`;
  // The style is written here (the LINK colour and underline plus the wrap rule) so styleBody() leaves it alone.
  return `<a href="${escapeHtml(url)}" style="${LINK}${URL_WRAP}">${shown}</a>`;
}

// The "link does not work" box under a button (or in place of one). The lead-in is the template's own sentence,
// passed as it is written, and is not normalised across templates. Both arguments are escaped.
export function renderEmailFallback(leadIn: string, url: string): string {
  return (
    `<table ${TABLE} width="100%" style="width:100%;border-collapse:collapse;">` +
    `<tr><td style="padding:0 0 20px 0;">` +
    `<table ${TABLE} width="100%" style="width:100%;border-collapse:separate;">` +
    `<tr><td class="sn-tint" align="center" bgcolor="${TINT}" style="background-color:${TINT};border-radius:8px;padding:14px 18px;` +
    `${FONT}font-size:13px;line-height:20px;color:${BODY};text-align:center;overflow-wrap:break-word;">` +
    `${escapeHtml(leadIn)}<br>` +
    fallbackUrl(url) +
    `</td></tr></table>` +
    `</td></tr></table>`
  );
}

// A bulleted list in a tint box. Items are plain text (escaped here), not markup. The box is centred like the
// rest of the body; the list inside it is left-aligned.
export function renderEmailList(items: readonly string[]): string {
  const li = `margin:0 0 10px 0;padding:0;${FONT}font-size:15px;line-height:24px;color:${BODY};text-align:left;${WRAP}`;
  return (
    `<table ${TABLE} width="100%" style="width:100%;border-collapse:collapse;">` +
    `<tr><td style="padding:0 0 20px 0;">` +
    `<table ${TABLE} width="100%" style="width:100%;border-collapse:separate;">` +
    `<tr><td class="sn-tint" align="left" bgcolor="${TINT}" style="background-color:${TINT};border-radius:12px;padding:20px 24px 10px 24px;">` +
    `<ul style="margin:0;padding:0 0 0 20px;${FONT}font-size:15px;line-height:24px;color:${BODY};text-align:left;">` +
    items.map((item) => `<li style="${li}">${escapeHtml(item)}</li>`).join('') +
    `</ul>` +
    `</td></tr></table>` +
    `</td></tr></table>`
  );
}

// Adds the inline styles to the template's bare tags. Only exact bare forms are matched, so the helpers' output
// (whose tags already carry a style) is left alone.
function styleBody(bodyHtml: string): string {
  return bodyHtml
    .replace(/<p>/g, `<p style="${PARAGRAPH}">`)
    .replace(/<strong>/g, `<strong style="${STRONG}">`)
    .replace(/<a href="([^"]*)">/g, `<a href="$1" style="${LINK}">`);
}

function renderHeader(logoUrl: string | null | undefined): string {
  // Two marks: the dark one is hidden until the dark rules swap them. Outlook's desktop app is not given it at all.
  const mark = logoUrl
    ? `<td style="padding:0 8px 0 0;vertical-align:middle;">` +
      `<img src="${escapeHtml(logoUrl)}" alt="" width="28" height="29" class="sn-logo-light" ` +
      `style="display:block;width:28px;height:29px;border:0;outline:none;">` +
      `<!--[if !mso]><!-->` +
      `<img src="${escapeHtml(logoUrl.replace(EMAIL_LOGO_PATH, EMAIL_DARK_LOGO_PATH))}" alt="" width="28" height="29" ` +
      `class="sn-logo-dark" style="display:none;width:28px;height:29px;border:0;outline:none;">` +
      `<!--<![endif]--></td>`
    : '';
  return (
    `<table ${TABLE} align="center" style="margin:0 auto;border-collapse:collapse;"><tr>` +
    mark +
    `<td class="sn-word" style="vertical-align:middle;${WORDMARK_FONT}font-size:18px;font-weight:bold;line-height:29px;` +
    `color:${NAVY};">Soccernity</td>` +
    `</tr></table>`
  );
}

export function renderEmailLayout({ title, bodyHtml, preheader, footer, logoUrl }: EmailLayoutOptions): string {
  const safeTitle = escapeHtml(title);
  const footerRow = footer
    ? `<tr><td class="sn-pad" align="center" style="padding:20px 24px 0 24px;">` +
      `<p style="margin:0;padding:0;${FONT}font-size:13px;line-height:20px;color:${BODY};text-align:center;${WRAP}">` +
      `${escapeHtml(footer)}</p></td></tr>`
    : '';

  return (
    `<!doctype html>` +
    `<html lang="en">` +
    `<head>` +
    `<meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<meta name="color-scheme" content="light dark">` +
    `<meta name="supported-color-schemes" content="light dark">` +
    `<title>${safeTitle}</title>` +
    `<style>${MOBILE_CSS}${DARK_CSS}</style>` +
    `</head>` +
    `<body class="sn-page" style="margin:0;padding:0;width:100%;background-color:${PAGE};color-scheme:light;">` +
    `<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;` +
    `line-height:1px;color:${PAGE};">${escapeHtml(preheader ?? title)}</div>` +
    `<table ${TABLE} class="sn-page" width="100%" bgcolor="${PAGE}" ` +
    `style="width:100%;background-color:${PAGE};border-collapse:collapse;">` +
    `<tr><td class="sn-outer" align="center" style="padding:32px 16px 40px 16px;">` +
    // Outlook ignores max-width, so it gets a fixed 600px table of its own.
    `<!--[if mso]><table ${TABLE} width="600" align="center"><tr><td><![endif]-->` +
    `<table ${TABLE} width="100%" style="width:100%;max-width:600px;margin:0 auto;border-collapse:separate;">` +
    `<tr><td class="sn-card" bgcolor="${WHITE}" ` +
    `style="background-color:${WHITE};border:1px solid ${BORDER};border-radius:16px;overflow:hidden;">` +
    `<table ${TABLE} width="100%" style="width:100%;border-collapse:collapse;">` +
    `<tr><td bgcolor="${GREEN}" height="4" ` +
    `style="background-color:${GREEN};height:4px;font-size:0;line-height:0;">&nbsp;</td></tr>` +
    `<tr><td align="center" style="padding:36px 24px 24px 24px;">${renderHeader(logoUrl)}</td></tr>` +
    `<tr><td class="sn-pad" align="center" style="padding:0 48px 20px 48px;">` +
    `<h1 class="sn-title" style="margin:0;padding:0;${FONT}font-size:30px;line-height:38px;font-weight:bold;` +
    `letter-spacing:-0.3px;color:${NAVY};text-align:center;${WRAP}">${safeTitle}</h1>` +
    `</td></tr>` +
    `<tr><td class="sn-pad" align="center" style="padding:0 48px 24px 48px;${FONT}font-size:16px;line-height:26px;` +
    `color:${BODY};text-align:center;${WRAP}">${styleBody(bodyHtml)}</td></tr>` +
    `</table>` +
    `</td></tr>` +
    footerRow +
    `</table>` +
    `<!--[if mso]></td></tr></table><![endif]-->` +
    `</td></tr></table>` +
    `</body>` +
    `</html>`
  );
}
