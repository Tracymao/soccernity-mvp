// CH-H19: no value placed into an email HTML body can become markup. Driven from the sample map, whose Record type
// forces an entry for every RegistrationEmailTemplate member.
import { readFileSync } from 'fs';
import { join } from 'path';
import { emailSamples } from '../../../../scripts/email-preview-samples';
import { renderPasswordResetHtml } from '../../password-reset/email/password-reset-email.service';
import { EMAIL_COLOURS, renderEmailFallback, renderEmailList } from './email-layout';
import { escapeHtml } from './escape-html';
import { RegistrationEmailTemplate, renderEmailHtml } from './registration-email.service';

const BASE = 'https://app.soccernity.com';
const HOSTILE = `<img src=x onerror=alert(1)>"'&`;
const HOSTILE_URL = `${BASE}/x?a=1&b=${HOSTILE}`;

type Data = Record<string, string>;
const samples = emailSamples(BASE);
const cases: [string, RegistrationEmailTemplate, Data][] = (Object.keys(samples) as RegistrationEmailTemplate[]).map(
  (t) => [t, t, samples[t].data],
);
cases.push(['appeal-decision (overturned)', 'appeal-decision', { decision: 'overturned' }]);

const fill = (data: Data, value: string): Data =>
  Object.fromEntries(Object.keys(data).map((k) => [k, k === 'decision' ? data[k] : value]));

const render = (template: RegistrationEmailTemplate, data: Data, subject = 'x'): string =>
  renderEmailHtml({ template, data, subject }, BASE);

const tags = (html: string): string[] => html.match(/<[^>]*>/g) ?? [];
const decode = (s: string): string =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
const hrefs = (html: string): string[] => [...html.matchAll(/ href="([^"]*)"/g)].map((m) => m[1]);

function expectInert(html: string, benign: string): void {
  expect(html).not.toContain('<img src=x');
  // Quoted attribute values are removed first: an escaped value cannot close its quotes, so what is inside is inert.
  for (const tag of tags(html)) expect(tag.replace(/"[^"]*"/g, '""')).not.toContain('onerror');
  // Same number of "<" as with harmless values: every one belongs to the layout or the template. The <wbr> break
  // points in a displayed URL depend on how many / ? & = - _ the URL has, so they are left out of this count and
  // checked on their own below.
  const withoutBreaks = (h: string): string => h.replace(/<wbr>/g, '');
  expect(withoutBreaks(html).split('<').length).toBe(withoutBreaks(benign).split('<').length);
}

describe('email HTML escaping', () => {
  it.each(cases)('%s: the sample supplies every value the template reads', (_name, template, data) => {
    const read = new Set<string>();
    render(
      template,
      new Proxy(data, {
        get(target, key: string) {
          read.add(key);
          return target[key];
        },
      }),
    );
    expect([...read].filter((k) => !(k in data))).toEqual([]);
  });

  it.each(cases)('%s: a hostile value and subject stay text', (_name, template, data) => {
    expectInert(render(template, fill(data, HOSTILE), HOSTILE), render(template, fill(data, 'x')));
  });

  it.each(cases)('%s: links stay one escaped URL', (_name, template, data) => {
    const html = render(template, fill(data, HOSTILE_URL));
    expectInert(html, render(template, fill(data, `${BASE}/x`)));
    for (const href of hrefs(html)) {
      expect(href).not.toMatch(/[<>']|&(?!amp;|lt;|gt;|quot;|#39;)/);
      expect(decode(href)).toBe(HOSTILE_URL);
      expect(new URL(decode(href)).origin).toBe(BASE);
    }
    expect(hrefs(html).length).toBe(hrefs(render(template, data)).length);
  });

  it('password-reset: a hostile subject and link stay text', () => {
    const benign = renderPasswordResetHtml('x', `${BASE}/x`, BASE, 60);
    const html = renderPasswordResetHtml(HOSTILE, HOSTILE_URL, BASE, 60);
    expectInert(html, benign);
    expect(hrefs(html)).toEqual([escapeHtml(HOSTILE_URL)]);
    expectInert(renderPasswordResetHtml(HOSTILE, HOSTILE, BASE, 60), benign);
  });

  // The two layout helpers take raw values and escape them themselves.
  it('renderEmailFallback and renderEmailList: hostile text stays text', () => {
    const fallback = renderEmailFallback(HOSTILE, HOSTILE_URL);
    expectInert(fallback, renderEmailFallback('x', `${BASE}/x`));
    expect(decode(fallback)).toContain(`${HOSTILE}<br><a href=`);
    expect(decode(fallback).replace(/<wbr>/g, '')).toContain(`${HOSTILE_URL}</a>`);
    const list = renderEmailList([HOSTILE, HOSTILE]);
    expectInert(list, renderEmailList(['x', 'x']));
    expect(decode(list).split(`>${HOSTILE}</li>`)).toHaveLength(3);
  });

  // The displayed URL is split into pieces joined by <wbr>; each piece is escaped on its own.
  describe('renderEmailFallback break points', () => {
    const urlOf = (html: string): string => html.split(';">')[html.split(';">').length - 1].split('</a>')[0];
    // The only markup inside the displayed URL (the text of the <a>) is <wbr>, so removing it by literal match is enough.
    const strip = (html: string): string => html.split('<wbr>').join('');

    it('escapes every piece: a URL with & < " and \' renders no raw character', () => {
      const url = `${BASE}/a-b_c/d?x=1&y=<script>"q"'z'&w=2`;
      const shown = urlOf(renderEmailFallback('x', url));
      // Only the <wbr> tags are markup; what is left has no raw < > " ' and no bare &.
      const text = shown.replace(/<wbr>/g, '');
      expect(text).not.toMatch(/[<>"']/);
      expect(text).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)/);
      expect(shown.match(/<[^>]*>/g)?.every((tag) => tag === '<wbr>')).toBe(true);
      expect(decode(text)).toBe(url);
    });

    it('breaks after each of / ? & = - and _, and nowhere else', () => {
      const url = `${BASE}/forgot-password/reset_token?a=1&b=2`;
      const pieces = urlOf(renderEmailFallback('x', url)).split('<wbr>');
      expect(pieces.length).toBeGreaterThan(8);
      for (const piece of pieces.slice(0, -1)) expect(piece).toMatch(/(\/|\?|&amp;|=|-|_)$/);
      expect(pieces.slice(0, -1).every((piece) => !/[/?=_-].+/.test(decode(piece)))).toBe(true);
    });

    it('the visible text with tags stripped is the plain URL (a short link and a 330-character one)', () => {
      const long = `${BASE}/guardian-consent/confirm?token=${'a1B2c3D4'.repeat(40)}&utm_source=email`;
      for (const url of [`${BASE}/x`, `${BASE}/forgot-password?token=abc-def_ghi`, long]) {
        expect(decode(strip(urlOf(renderEmailFallback('lead', url))))).toBe(url);
      }
      expect(long.length).toBeGreaterThan(330);
    });

    it('keeps the wrap rule on the link for long tokens and drops break-all', () => {
      const html = renderEmailFallback('lead', `${BASE}/x`);
      expect(html).toContain('overflow-wrap:anywhere;word-break:break-word;');
      expect(html).not.toContain('break-all');
    });
  });

  // CH-H56: the whole displayed URL is one real hyperlink, so a mail app makes every part of it tappable.
  describe('renderEmailFallback hyperlink (CH-H56)', () => {
    const anchors = (html: string): string[] => html.match(/<a [^>]*>/g) ?? [];
    // The text between the tags (<wbr> included); test-only, never used to sanitise anything.
    const textOf = (html: string): string => html.split(/<[^>]*>/).join('');

    it('wraps the whole URL in exactly one <a href> whose href decodes to the exact URL', () => {
      const url = `${BASE}/verify-email?token=abc-def_ghi`;
      const html = renderEmailFallback('lead', url);
      expect(anchors(html)).toHaveLength(1);
      expect(html.match(/<\/a>/g)).toHaveLength(1);
      expect(hrefs(html)).toEqual([url]);
      // The <a> holds all of the visible URL and nothing else; the lead-in sits outside it.
      const inner = html.split(/<a [^>]*>/)[1].split('</a>')[0];
      expect(decode(inner.split('<wbr>').join(''))).toBe(url);
      expect(decode(textOf(html))).toBe(`lead${url}`);
    });

    it('escapes & in the query once, in the href and in the visible text', () => {
      const url = `${BASE}/x?a=1&b=2&c=%26&d=<s>"'`;
      const html = renderEmailFallback('lead', url);
      expect(hrefs(html)).toEqual([`${BASE}/x?a=1&amp;b=2&amp;c=%26&amp;d=&lt;s&gt;&quot;&#39;`]);
      expect(decode(hrefs(html)[0])).toBe(url);
      expect(decode(textOf(html))).toBe(`lead${url}`);
      expect(html).not.toMatch(/&(?!amp;|lt;|gt;|quot;|#39;)/);
    });

    it('keeps the navy, semi-bold, underlined look and the wrap rule on the <a>, with no new colour and no target', () => {
      const [a] = anchors(renderEmailFallback('lead', `${BASE}/x`));
      expect(a).toContain('color:#282E65;font-weight:600;text-decoration:underline;');
      expect(a).toContain('overflow-wrap:anywhere;word-break:break-word;');
      expect(a).not.toContain('target=');
      expect(renderEmailFallback('lead', `${BASE}/x`).match(/#[0-9A-Fa-f]{6}/g)?.every((c) => Object.values(EMAIL_COLOURS).includes(c.toUpperCase() as never))).toBe(true);
    });

    it('a hostile URL and lead-in stay inert, and the href is one quoted attribute', () => {
      const html = renderEmailFallback(HOSTILE, HOSTILE_URL);
      expectInert(html, renderEmailFallback('x', `${BASE}/x`));
      expect(anchors(html)).toHaveLength(1);
      expect(hrefs(html)).toEqual([escapeHtml(HOSTILE_URL)]);
      expect(decode(hrefs(html)[0])).toBe(HOSTILE_URL);
      expect(html).not.toContain('<script');
    });

    it('only an http(s) URL becomes a link: anything else is shown as plain text in a span', () => {
      for (const url of ['javascript:alert(1)', 'data:text/html,<b>x</b>', '//evil.example/x', 'ftp://x/y', 'not a url', '']) {
        const html = renderEmailFallback('lead', url);
        expect(html).not.toContain('<a ');
        expect(html).not.toContain('href=');
        expect(html).toContain('<span style="color:#282E65;font-weight:600;overflow-wrap:anywhere;word-break:break-word;">');
        expect(decode(textOf(html))).toBe(`lead${url}`);
      }
      expect(renderEmailFallback('lead', 'HTTP://x.example/y')).toContain('<a href="HTTP://x.example/y"');
    });

    // Every template that renders the fallback box shows its URL as a link; the box's href is the template's own link.
    it.each(cases)('%s: each fallback box holds one anchor to the template link', (_name, template, data) => {
      const html = render(template, data);
      const boxes = [...html.matchAll(/>((?:If the (?:button|link) does not work|They can ask for a link here|You can withdraw your consent at any time here)[^<]*:)<br>(.{0,400})/g)];
      for (const [, , after] of boxes) {
        expect(after).toMatch(/^<a href="https:\/\/app\.soccernity\.com\/[^"]*" style="[^"]*text-decoration:underline;[^"]*">/);
        const href = /^<a href="([^"]*)"/.exec(after)![1];
        expect(Object.values(data).map(escapeHtml)).toContain(href);
      }
    });

    // The emails named in the CH-H56 brief, plus the rest of the registration family that has the box.
    it.each([
      ['verify-email', 'link'],
      ['guardian-consent', 'link'],
      ['guardian-reinstatement-link', 'link'],
      ['email-change-verify', 'link'],
      ['two-factor-recovery-link', 'link'],
      ['guardian-consent-declined', 'reinstateLink'],
      ['guardian-reinstatement-confirmed', 'withdrawalPageLink'],
    ] as [RegistrationEmailTemplate, string][])('%s: the link box is a real hyperlink to the full URL', (template, key) => {
      const url = samples[template]?.data[key];
      if (!url) throw new Error(`no sample ${key} for ${template}`);
      const html = render(template, samples[template].data);
      expect(html).toContain(`<br><a href="${escapeHtml(url)}" style="`);
      const inner = html.split(`<br><a href="${escapeHtml(url)}" style="`)[1].split('</a>')[0].replace(/^[^>]*>/, '');
      expect(decode(inner.split('<wbr>').join(''))).toBe(url);
    });
  });

  // The four emails that end with a link box: with no link in the data, no box (and no lead-in) is rendered.
  describe.each([
    ['guardian-consent-declined', 'reinstateLink', 'They can ask for a link here:'],
    ['guardian-consent-withdrawn', 'reinstateLink', 'They can ask for a link here:'],
    ['guardian-consent-expired', 'reinstateLink', 'They can ask for a link here:'],
    ['guardian-reinstatement-confirmed', 'withdrawalPageLink', 'You can withdraw your consent at any time here:'],
  ] as [RegistrationEmailTemplate, string, string][])('%s link box', (template, key, leadIn) => {
    it('renders the box with its own exact lead-in when the link is there', () => {
      const html = render(template, samples[template].data);
      expect(html).toContain(`${leadIn}<br><a href="`);
      expect(html).toContain(`bgcolor="#EFF7E5"`);
      expect(html.match(/<wbr>/g)?.length).toBeGreaterThan(3);
    });

    it('renders no box and no lead-in when the link is missing', () => {
      const html = render(template, { ...samples[template].data, [key]: '' });
      expect(html).not.toContain(leadIn);
      expect(html).not.toContain('<wbr>');
      expect(html).not.toContain('bgcolor="#EFF7E5"');
    });
  });

  it('every call of the fallback helper in the HTML builder passes a plain value (the helper escapes)', () => {
    const source = readFileSync(join(__dirname, 'registration-email.service.ts'), 'utf8');
    const calls = source.match(/renderEmailFallback\([^)]*\)/g) ?? [];
    expect(calls.length).toBe(26); // Decision Log #1064 added the account-deactivated reset link; W2-A added two (the sign-up confirmation and the already-have-an-account notice); TRN-3A added two (the tournament consent and the consent-given emails); sprint-6/user-invitations added the member invitation; TRN-4O1 added the staff password reset; the re-sent withdraw link added one; A33-A added the account-deletion-cancelled reset link
    for (const call of calls) {
      expect(call).toMatch(/^renderEmailFallback\('[^'$`]*', data\.(link|resetLink|reinstateLink|withdrawalPageLink)\)$/);
    }
    expect(source).not.toMatch(/renderEmailList\([^)]*escapeHtml/);
  });

  it('keeps the visible wording for a normal name and link', () => {
    const visible = (template: RegistrationEmailTemplate, data: Data): string =>
      decode(
        render(template, data)
          .split('</h1>')[1]
          // <wbr> is a break opportunity, not a space: it adds nothing to the visible text.
          .replace(/<wbr>/g, '')
          .replace(/<[^>]*>/g, ' ')
          .replace(/&nbsp;/g, ' '),
      )
        .replace(/\s+/g, ' ')
        .trim();
    const link = `${BASE}/go?token=tok-1`;

    expect(visible('welcome', { firstName: 'Ada', link })).toContain(
      'Hi Ada, Your email is verified and your account is ready. Welcome aboard.',
    );
    expect(visible('verify-email', { link })).toContain(
      `Verify your Soccernity email address: Verify my email If the button does not work, copy this link into your browser: ${link} If you did not request this, you can safely ignore this email.`,
    );
    expect(
      visible('guardian-consent', { minorDisplayName: 'Ada', link, withdrawalPageLink: `${BASE}/withdraw` }),
    ).toContain(
      `Ada has registered for a Soccernity account and listed you as their guardian. To review and respond to the request (no account needed): Review the request If the button does not work, copy this link into your browser: ${link} If you approve and later change your mind, you can withdraw your consent at any time.`,
    );
  });

  // A bare ${data.x} (or string concatenation) in the HTML builder fails here, before any sample is involved.
  it('the HTML builder has no unescaped interpolation', () => {
    const source = readFileSync(join(__dirname, 'registration-email.service.ts'), 'utf8');
    const start = source.indexOf('function renderHtmlBody(');
    const body = source.slice(start, source.indexOf('SUSPENSION_GENERIC_REASON_LINE', start)).replace(/\/\/ .*$/gm, '');
    expect(start).toBeGreaterThan(-1);
    expect(body).toContain('escapeHtml(data.');
    expect(body.match(/\$\{\s*data\.\w+\s*(\}|\|\||\?\?|\+)|\+\s*data\.\w+|\bdata\.\w+\s*\+/g)).toBeNull();
  });
});
