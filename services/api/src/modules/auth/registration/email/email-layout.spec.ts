// CH-H18: every outgoing HTML email goes through the one branded layout.
import type { ConfigService } from '@nestjs/config';
import { existsSync } from 'fs';
import { join } from 'path';
import { emailSamples } from '../../../../scripts/email-preview-samples';
import { PasswordResetEmailService, renderPasswordResetHtml } from '../../password-reset/email/password-reset-email.service';
import { EMAIL_COLOURS, EMAIL_DARK_COLOURS, EMAIL_DARK_LOGO_PATH, emailLogoUrl, renderEmailButton, renderEmailFallback, renderEmailLayout, renderEmailList } from './email-layout';
import { RegistrationEmailService, RegistrationEmailTemplate, renderEmailHtml } from './registration-email.service';

const mockSendEmail = jest.fn();
jest.mock('postmark', () => ({ ServerClient: jest.fn().mockImplementation(() => ({ sendEmail: mockSendEmail })) }));

const BASE = 'https://app.soccernity.com';
const LOGO = `${BASE}/email/soccernity-logo-mark.png`;
const samples = emailSamples(BASE);

// Driven from the sample map, whose Record type forces one entry per member of the template union.
const cases: [string, string, string][] = (Object.keys(samples) as RegistrationEmailTemplate[]).map((template) => [
  template,
  samples[template].subject,
  renderEmailHtml({ template, ...samples[template] }, BASE),
]);
cases.push(
  [
    'appeal-decision (overturned)',
    'Your appeal has been reviewed',
    renderEmailHtml(
      { template: 'appeal-decision', subject: 'Your appeal has been reviewed', data: { decision: 'overturned' } },
      BASE,
    ),
  ],
  [
    'password-reset',
    'Reset your Soccernity password',
    renderPasswordResetHtml('Reset your Soccernity password', `${BASE}/reset-password?token=sample`, BASE, 60),
  ],
);

const escaped = (s: string) => s.replace(/'/g, '&#39;');
const count = (html: string, pattern: RegExp) => (html.match(pattern) ?? []).length;

describe('branded email layout', () => {
  it.each(cases)('%s is a full branded document', (_name, subject, html) => {
    expect(html.startsWith('<!doctype html><html lang="en">')).toBe(true);
    expect(html.endsWith('</body></html>')).toBe(true);
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('<meta name="viewport"');
    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html).toContain('<meta name="supported-color-schemes" content="light dark">');
    expect(html).toContain('@media (prefers-color-scheme:dark){');
    expect(html).toContain(`<title>${escaped(subject)}</title>`);
    expect(html).toContain(`>${escaped(subject)}</h1>`);
    // The wordmark text sits next to the logo, so the image is decorative and a screen reader reads the name once.
    expect(html).toContain(`<img src="${LOGO}" alt="" width="28" height="29"`);
    expect(html).toContain('>Soccernity</td>');
    // The approved card: green bar, white card with a 1px border, 600px wide, page background behind it.
    expect(html).toContain('height="4"');
    expect(html).toContain('max-width:600px');
    expect(html).toContain('border:1px solid #E9EAF0;border-radius:16px;overflow:hidden');
    expect(html).toContain('background-color:#F4F9EE');
    expect(html).not.toContain('border-top:1px dashed');
    expect(html).not.toMatch(/<script|javascript:|<link\b|@import/i);
    expect(html).not.toMatch(/unsubscribe/i);
  });

  it.each(cases)('%s uses nothing Outlook or Gmail drops, and styles its tags inline', (_name, _subject, html) => {
    expect(html).not.toMatch(/display:\s*(inline-)?(flex|grid)|position:|var\(|background-image/i);
    for (const tag of html.match(/<(p|a|ul|li|strong|h1|img|body|div)\b[^>]*>/g) ?? []) expect(tag).toContain('style="');
    expect(count(html, /<table\b/g)).toBe(count(html, /<table role="presentation"/g));
  });

  it.each(cases)('%s links only over https, with escaped values', (_name, _subject, html) => {
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]*)"/g)) {
      expect(url).toMatch(/^https:\/\//);
      expect(url).not.toMatch(/[<>']|&(?!amp;|#39;|quot;|lt;|gt;)/);
    }
  });

  it('adds no link of its own: a template without one still has none', () => {
    for (const template of ['account-reinstated', 'password-changed', 'email-change-unavailable'] as const) {
      const html = renderEmailHtml({ template, ...samples[template] }, BASE);
      expect(html).not.toMatch(/<a |href=/);
    }
  });

  it('the button escapes its label and link', () => {
    const html = renderEmailButton('A "quoted" <label>', `${BASE}/x?a=1&b="<y>`);
    expect(html).toContain('>A &quot;quoted&quot; &lt;label&gt;</a>');
    expect(html).toContain(`href="${BASE}/x?a=1&amp;b=&quot;&lt;y&gt;"`);
    expect(html).not.toContain('<label>');
    expect(html).not.toContain('<y>');
  });

  it('escapes the subject in the title and heading', () => {
    const html = renderEmailHtml({ template: 'account-reinstated', subject: 'A <b> & "c"', data: {} }, BASE);
    expect(html).toContain('<title>A &lt;b&gt; &amp; &quot;c&quot;</title>');
    expect(html).not.toContain('<b>');
  });

  it('shows the logo image only when the web app base URL can be trusted', () => {
    expect(emailLogoUrl(BASE)).toBe(LOGO);
    expect(emailLogoUrl('http://localhost:5173')).toBe('http://localhost:5173/email/soccernity-logo-mark.png');
    for (const base of [undefined, '', 'replace-me', 'https://app.example', 'http://app.soccernity.com']) {
      const html = renderEmailHtml({ template: 'account-reinstated', ...samples['account-reinstated'] }, base);
      expect(html).not.toContain('<img');
      expect(html).toContain('>Soccernity</td>');
    }
  });

  it('renders the Welcome email with its title, button, sign-off and footer', () => {
    const html = renderEmailHtml({ template: 'welcome', ...samples.welcome }, BASE);
    expect(html).toContain('>Welcome to Soccernity</h1>');
    const button = html.match(/<a href="([^"]*)" style="display:block;[^"]*">Sign in to Soccernity<\/a>/);
    expect(button?.[1]).toBe(`${BASE}/login`);
    expect(html).toContain('See you on the pitch,<br>The Soccernity Team</p>');
    const footer = 'You are receiving this email because you have a Soccernity account.';
    expect(html.split(footer)).toHaveLength(2);
    // The footer sits below the card, not inside it.
    expect(html.indexOf(footer)).toBeGreaterThan(html.indexOf('</h1>'));
    expect(html).toMatch(/<\/table><\/td><\/tr><tr><td class="sn-pad" align="center" style="padding:20px 24px 0 24px;"><p [^>]*font-size:13px/);
  });

  it('is what both senders hand to the provider', async () => {
    const values: Record<string, string> = {
      EMAIL_PROVIDER_API_KEY: 'test-key',
      POSTMARK_FROM_EMAIL: 'no-reply@soccernity.com',
      WEB_APP_BASE_URL: BASE,
    };
    const config = { get: (key: string) => values[key] } as unknown as ConfigService;
    mockSendEmail.mockResolvedValue({ MessageID: 'm' });
    await new RegistrationEmailService(config).sendAccountReinstatedEmail('a@example.com');
    await new PasswordResetEmailService(config).sendPasswordResetEmail('a@example.com', 'sample', 60);
    for (const [message] of mockSendEmail.mock.calls) {
      expect(message.HtmlBody).toContain('<!doctype html>');
      expect(message.HtmlBody).toContain(LOGO);
    }
    expect(mockSendEmail).toHaveBeenCalledTimes(2);
  });
});

// WCAG 2.x relative luminance and contrast ratio, computed from the hex values the layout actually uses.
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('premium email layout: contrast, type size and fonts', () => {
  const { navy, body, tint, white } = EMAIL_COLOURS;

  it.each([
    ['body text on white', body, white],
    ['body text on the tint box', body, tint],
    ['navy on white (links, strong, title)', navy, white],
    ['white on navy (button)', white, navy],
    ['navy on the tint box (fallback URL)', navy, tint],
  ])('%s is at least 4.5:1', (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('uses only the approved hex values', () => {
    const html = renderEmailHtml({ template: 'welcome', ...samples.welcome }, BASE);
    const allowed = new Set([...Object.values(EMAIL_COLOURS), ...Object.values(EMAIL_DARK_COLOURS)].map((c) => c.toUpperCase()));
    const used = new Set((html.match(/#[0-9a-fA-F]{6}\b/g) ?? []).map((c) => c.toUpperCase()));
    expect([...used].filter((c) => !allowed.has(c))).toEqual([]);
    for (const old of ['#6A6E93', '#D4D5E0', '#B5B7CB']) expect(html.toUpperCase()).not.toContain(old);
  });

  it.each(cases)('%s: no visible text under 12px and no web font', (_name, _subject, html) => {
    // The hidden preheader (display:none, 1px) and the zero-size spacer cell hold no visible text.
    const visibleHtml = html.replace(/<div style="display:none;[^>]*>[\s\S]*?<\/div>/, '').replace(/font-size:0;/g, '');
    const sizes = [...visibleHtml.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(0);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
    expect(html).not.toMatch(/@font-face|@import|fonts\.googleapis|<link\b/i);
    for (const [, family] of html.matchAll(/font-family:([^;"]*)/g)) expect(family).toMatch(/sans-serif$/);
  });

  it('has the small-screen and dark-scheme rules and nothing else in its one <style> block', () => {
    const html = renderEmailLayout({ title: 't', bodyHtml: '<p>x</p>' });
    expect(html.match(/<style>/g)).toHaveLength(1);
    const css = html.match(/<style>([\s\S]*?)<\/style>/)![1];
    expect(css.match(/@media/g)).toEqual(['@media', '@media']);
    expect(css).toContain('@media (prefers-color-scheme:dark)');
    expect(css).toContain('@media (max-width:520px)');
    expect(css).toContain('font-size:24px !important;line-height:32px !important');
    expect(css).toContain('border-radius:12px');
  });
});

describe('dark colour scheme', () => {
  const { page, card, tint, body, white, button, buttonText } = EMAIL_DARK_COLOURS;
  const darkCss = (html: string) => html.slice(html.indexOf('@media (prefers-color-scheme:dark)'), html.indexOf('</style>'));
  const WELCOME = renderEmailHtml({ template: 'welcome', ...samples.welcome }, BASE);

  it.each([
    ['body text on the card', body, card],
    ['body text on the page (footer)', body, page],
    ['body text on the tint box', body, tint],
    ['white on the card (heading, strong, links)', white, card],
    ['white on the tint box (link)', white, tint],
    ['navy on green (button)', buttonText, button],
  ])('%s is at least 4.5:1', (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('overrides the inline colours with !important, by class', () => {
    const css = darkCss(WELCOME);
    expect(css).toContain(`.sn-page{background-color:${page} !important;`);
    expect(css).toContain(`.sn-card{background-color:${card} !important;border-color:${EMAIL_DARK_COLOURS.border} !important;}`);
    expect(css).toContain(`.sn-tint{background-color:${tint} !important;}`);
    expect(css).toContain(`.sn-btn-cell{background-color:${button} !important;}`);
    expect(css).toContain(`.sn-card .sn-btn-cell a{color:${buttonText} !important;text-decoration:none !important;}`);
    for (const [, declaration] of css.matchAll(/[{;]([a-z-]+:[^;{}]+);/g)) expect(declaration).toMatch(/ !important$/);
    // The green top bar is left alone.
    expect(WELCOME).toContain('<td bgcolor="#7BB929" height="4" ');
  });

  it.each(cases)('%s: every class the dark rules rely on is on the element it styles', (_name, _subject, html) => {
    expect(html).toContain('<body class="sn-page" ');
    expect(html).toContain('<table role="presentation" border="0" cellpadding="0" cellspacing="0" class="sn-page"');
    for (const name of ['sn-card', 'sn-title', 'sn-word']) expect(html).toContain(`class="${name}"`);
    // Every filled box and button cell carries its class, so none stays light on the dark card.
    expect(count(html, /bgcolor="#EFF7E5"/g)).toBe(count(html, /<td class="sn-tint" [^>]*bgcolor="#EFF7E5"/g));
    expect(count(html, /bgcolor="#282E65"/g)).toBe(count(html, /<td class="sn-btn-cell" [^>]*bgcolor="#282E65"/g));
  });

  it('swaps to the light-on-dark logo mark, hidden until then and never given to Outlook', () => {
    expect(WELCOME).toContain(`<!--[if !mso]><!--><img src="${BASE}/email/soccernity-logo-mark-dark.png" alt="" width="28" height="29" class="sn-logo-dark" style="display:none;`);
    expect(darkCss(WELCOME)).toContain('.sn-logo-light{display:none !important;}.sn-logo-dark{display:block !important;}');
    expect(existsSync(join(__dirname, '../../../../../../../apps/web/public', EMAIL_DARK_LOGO_PATH))).toBe(true);
  });
});

describe('premium email helpers', () => {
  const HOSTILE = `<img src=x onerror=alert(1)>"'&`;

  it('renderEmailFallback shows its own lead-in, then the URL, in the tint box', () => {
    const url = `${BASE}/x?token=abc`;
    for (const leadIn of [
      'If the button does not work, copy this link into your browser:',
      'If the button does not work, copy this into your browser:',
    ]) {
      const html = renderEmailFallback(leadIn, url);
      expect(html).toContain(`bgcolor="${EMAIL_COLOURS.tint}"`);
      expect(html).toContain('border-radius:8px;padding:14px 18px;');
      // The wrapping rule is on the URL only, so the lead-in sentence never splits inside a word.
      expect(html.match(/overflow-wrap:anywhere;word-break:break-word;/g)).toHaveLength(1);
      expect(html).not.toContain('break-all');
      expect(html).toContain(
        `${leadIn}<br><a href="${url}" style="color:#282E65;font-weight:600;text-decoration:underline;overflow-wrap:anywhere;word-break:break-word;">` +
          'https:/<wbr>/<wbr>app.soccernity.com/<wbr>x?<wbr>token=<wbr>abc</a>',
      );
    }
  });

  it('renderEmailFallback escapes both arguments', () => {
    const html = renderEmailFallback(HOSTILE, HOSTILE);
    expect(html).not.toContain('<img');
    // The URL is shown in pieces joined by <wbr> (this one breaks after the "="), so remove those first.
    expect(html.replace(/<wbr>/g, '').match(/&lt;img src=x onerror=alert\(1\)&gt;&quot;&#39;&amp;/g)).toHaveLength(2);
  });

  it('renderEmailList builds a left-aligned list in a tint box and escapes every item', () => {
    const html = renderEmailList(['One', `Can't ${HOSTILE}`]);
    expect(html).toContain(`bgcolor="${EMAIL_COLOURS.tint}"`);
    expect(html).toContain('border-radius:12px;padding:20px 24px 10px 24px;');
    expect(html.match(/<li style="[^"]*margin:0 0 10px 0;[^"]*font-size:15px;line-height:24px;[^"]*text-align:left;/g)).toHaveLength(2);
    expect(html).toContain('>One</li>');
    expect(html).toContain('Can&#39;t &lt;img src=x onerror=alert(1)&gt;&quot;&#39;&amp;</li>');
    expect(html).not.toContain('<img');
  });

  it('the username-revoked email uses the list box, and no template uses a bare <ul>', () => {
    const html = renderEmailHtml({ template: 'username-revoked', ...samples['username-revoked'] }, BASE);
    expect(html.match(/<li /g)).toHaveLength(3);
    for (const [, , other] of cases) expect(other).not.toMatch(/<(ul|li)>/);
  });

  it('the fallback box is used with each template\'s own lead-in', () => {
    const lead = (template: RegistrationEmailTemplate): string[] =>
      [...renderEmailHtml({ template, ...samples[template] }, BASE).matchAll(/>(If the (?:button|link) does not work, copy this[^<]*:)<br>/g)].map((m) => m[1]);
    expect(lead('password-reset-completed')).toEqual(['If the button does not work, copy this into your browser:']);
    expect(lead('verify-email')).toEqual(['If the button does not work, copy this link into your browser:']);
    expect(lead('login-lockout-notice')).toEqual(['If the button does not work, copy this into your browser:']);
  });
});
