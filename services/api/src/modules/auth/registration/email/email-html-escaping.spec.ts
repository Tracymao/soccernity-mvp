// CH-H19: no value placed into an email HTML body can become markup. Driven from the sample map, whose Record type
// forces an entry for every RegistrationEmailTemplate member.
import { readFileSync } from 'fs';
import { join } from 'path';
import { emailSamples } from '../../../../scripts/email-preview-samples';
import { renderPasswordResetHtml } from '../../password-reset/email/password-reset-email.service';
import { renderEmailFallback, renderEmailList } from './email-layout';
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
    const benign = renderPasswordResetHtml('x', `${BASE}/x`, BASE);
    const html = renderPasswordResetHtml(HOSTILE, HOSTILE_URL, BASE);
    expectInert(html, benign);
    expect(hrefs(html)).toEqual([escapeHtml(HOSTILE_URL)]);
    expectInert(renderPasswordResetHtml(HOSTILE, HOSTILE, BASE), benign);
  });

  // The two layout helpers take raw values and escape them themselves.
  it('renderEmailFallback and renderEmailList: hostile text stays text', () => {
    const fallback = renderEmailFallback(HOSTILE, HOSTILE_URL);
    expectInert(fallback, renderEmailFallback('x', `${BASE}/x`));
    expect(decode(fallback)).toContain(`${HOSTILE}<br><span`);
    expect(decode(fallback).replace(/<wbr>/g, '')).toContain(`${HOSTILE_URL}</span>`);
    const list = renderEmailList([HOSTILE, HOSTILE]);
    expectInert(list, renderEmailList(['x', 'x']));
    expect(decode(list).split(`>${HOSTILE}</li>`)).toHaveLength(3);
  });

  // The displayed URL is split into pieces joined by <wbr>; each piece is escaped on its own.
  describe('renderEmailFallback break points', () => {
    const urlOf = (html: string): string => html.split(';">')[html.split(';">').length - 1].split('</span>')[0];
    // The only markup inside the displayed URL is <wbr>, so removing it by literal match is enough.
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

    it('keeps the span rule for long tokens and drops break-all', () => {
      const html = renderEmailFallback('lead', `${BASE}/x`);
      expect(html).toContain('overflow-wrap:anywhere;word-break:break-word;');
      expect(html).not.toContain('break-all');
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
      expect(html).toContain(`${leadIn}<br><span`);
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
    expect(calls.length).toBe(21); // TRN-3A added two (the tournament consent and the consent-given emails); sprint-6/user-invitations added the member invitation; TRN-4O1 added the staff password reset
    for (const call of calls) {
      expect(call).toMatch(/^renderEmailFallback\('[^'$`]*', data\.(link|reinstateLink|withdrawalPageLink)\)$/);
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
