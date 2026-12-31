import { test, expect, type Locator, type Page, type TestInfo } from '@playwright/test';
import { adminPageAs, api, createQaAdmin, db, type QaAdmin } from '../support/helpers';
import { acceptedFixture, newFixture, newTeam, type Person } from '../support/q3-grassroots';
import { DESKTOP, MOBILE, RUN, adult, expectNoSidewaysScroll, signIn, type Verified } from '../support/q5-community';
import { DOB_REASON, isoForAge, minorWithConfirmedGuardian, settled, sidewaysOverflow } from '../support/q6-admin';

// FX19 (founder decision 2026-12-30), small screen fixes, in real Chrome against the real API:
//   1. Pending date-of-birth corrections (admin): seven columns of its own above 720px, names wrap and are not cut off.
//   3. The guardian box on the correction form (admin): its words, and when it shows.
//   4. The password boxes under Deactivate and Delete in Edit Profile look like the other inputs there.
//   5. A fixture the other registered team has not accepted is tagged AWAITING REPLY.
//   6. A join refused because the room was deactivated: the card or page updates in place and the refusal stays.
// Screenshots go to the test's output folder, which the workflow uploads with its results.

const PHONE = { width: 390, height: 844 };
const INACTIVE_SENTENCE = 'This Banter Room is not active right now. You can still read it, but posting, joining and changing topics are closed.';
const letters = () => Array.from({ length: 6 }, () => 'bcdfghjklmnpqrstvwxz'[Math.floor(Math.random() * 20)]).join('');

const picture = (page: Page, info: TestInfo, name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });

/** A picture for people, at twice the pixel size, whatever the context was made with. */
async function sharpPicture(page: Page, info: TestInfo, name: string): Promise<void> {
  const size = page.viewportSize()!;
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 2, mobile: false });
  await page.screenshot({ path: info.outputPath(`${name}.png`) });
  await session.send('Emulation.clearDeviceMetricsOverride');
  await session.detach();
  await page.setViewportSize(size);
}

/** Parts of `whole` that sit on top of each other, run past it, or hold text wider than themselves. */
async function layoutProblems(whole: Locator, partSelector: string): Promise<string[]> {
  return whole.evaluate((root, selector) => {
    const problems: string[] = [];
    const outer = root.getBoundingClientRect();
    const parts = Array.from(root.querySelectorAll<HTMLElement>(selector)).map((el) => ({
      el,
      name: el.getAttribute('class') ?? el.tagName,
      box: el.getBoundingClientRect(),
    }));
    for (const { el, name, box } of parts) {
      if (box.left < outer.left - 1 || box.right > outer.right + 1 || box.top < outer.top - 1 || box.bottom > outer.bottom + 1) {
        problems.push(`${name} is outside the row`);
      }
      if (el.scrollWidth > el.clientWidth + 1) problems.push(`${name} holds text wider than itself`);
    }
    for (let i = 0; i < parts.length; i += 1) {
      for (let j = i + 1; j < parts.length; j += 1) {
        const a = parts[i].box;
        const b = parts[j].box;
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) {
          problems.push(`${parts[i].name} overlaps ${parts[j].name}`);
        }
      }
    }
    return problems;
  }, partSelector);
}

// ---------------------------------------------------------------------------
// 1. Pending date-of-birth corrections
// ---------------------------------------------------------------------------
test.describe('pending date-of-birth corrections table', () => {
  let asker: QaAdmin;
  let approver: QaAdmin;
  const childName = `Chukwuemekanwachukwu Oghenetejiri-Abdulrahman ${letters()}`;
  let childId = '';

  test.beforeAll(async () => {
    asker = await createQaAdmin('moderator', `Oluwaseunfunmilayo Adebayo-Oluwatobiloba Ogunleye-Fashola ${letters()}`, { vetted: true });
    approver = await createQaAdmin('superadmin', `Abel Approver ${letters()}`, { vetted: true });
    const child = await minorWithConfirmedGuardian('fx19dob', childName);
    childId = child.userId;
    const asked = await api('POST', `/admin/users/${childId}/dob-correction`, {
      token: asker.token,
      body: { dateOfBirth: isoForAge(25), reason: DOB_REASON },
    });
    expect(asked.body.status, JSON.stringify(asked.body)).toBe('approval_required');
  });

  async function open(browser: import('@playwright/test').Browser, width: number): Promise<{ page: Page; row: Locator }> {
    const page = await adminPageAs(browser, approver.token);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/users/dob-correction-requests');
    await settled(page);
    const row = page.getByRole('row').filter({ has: page.locator(`a[href$="/users/${childId}"]`) });
    await expect(row).toBeVisible();
    return { page, row };
  }

  for (const width of [721, 1023, 1280, 1440]) {
    test(`at ${width}px the seven cells sit on one line under their headings and the names are whole`, async ({ browser }, info) => {
      const { page, row } = await open(browser, width);
      const heads = page.getByRole('row').filter({ has: page.getByRole('columnheader') });
      const boxes = async (of: Locator) =>
        of.locator(':scope > span').evaluateAll((spans) => spans.map((s) => s.getBoundingClientRect().toJSON() as DOMRect));
      const cells = await boxes(row);
      const headings = await boxes(heads);
      expect(cells).toHaveLength(7);
      expect(headings).toHaveLength(7);
      for (let i = 0; i < 7; i += 1) {
        expect(Math.abs(cells[i].x - headings[i].x), `column ${i + 1} starts under its heading`).toBeLessThanOrEqual(1);
        expect(Math.abs(cells[i].width - headings[i].width), `column ${i + 1} is as wide as its heading`).toBeLessThanOrEqual(1);
        // One line of the grid: every cell is centred on the same line, and each starts after the one before ends.
        const middle = (r: DOMRect) => r.y + r.height / 2;
        expect(Math.abs(middle(cells[i]) - middle(cells[0])), `cell ${i + 1} is on the first line`).toBeLessThanOrEqual(2);
        if (i > 0) expect(cells[i].x, `cell ${i + 1} follows cell ${i}`).toBeGreaterThanOrEqual(cells[i - 1].x + cells[i - 1].width);
      }

      for (const [label, name] of [
        ['User', childName],
        ['Asked by', asker.fullName],
      ] as const) {
        const cell = row.locator(`[data-label="${label}"]`);
        await expect(cell).toHaveText(name);
        const cut = await cell.evaluate((el) => ({
          wider: el.scrollWidth > el.clientWidth + 1,
          ellipsis: getComputedStyle(el).textOverflow === 'ellipsis',
          oneLineOnly: getComputedStyle(el).whiteSpace === 'nowrap',
        }));
        expect(cut, `${label} is not cut off`).toEqual({ wider: false, ellipsis: false, oneLineOnly: false });
      }

      // The page never scrolls sideways; the table frame may, below 1280.
      expect(await sidewaysOverflow(page)).toBe(0);
      const frame = page.getByRole('table', { name: 'Pending date-of-birth corrections' });
      if (width >= 1280) {
        expect(await frame.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        const frameBox = (await frame.boundingBox())!;
        for (const name of ['Approve', 'Decline']) {
          const box = (await row.getByRole('button', { name, exact: true }).boundingBox())!;
          expect(box.x + box.width, `${name} inside the frame`).toBeLessThanOrEqual(frameBox.x + frameBox.width);
          expect(box.x + box.width, `${name} inside the screen`).toBeLessThanOrEqual(width);
        }
      }
      await sharpPicture(page, info, `dob-table-${width}`);
      await page.context().close();
    });
  }

  test('at 720px it is still the card layout', async ({ browser }, info) => {
    const { page, row } = await open(browser, 720);
    const lefts = await row.locator(':scope > span').evaluateAll((spans) => spans.map((s) => Math.round(s.getBoundingClientRect().x)));
    expect(new Set(lefts).size, 'every cell is stacked at the same left edge').toBe(1);
    expect(await sidewaysOverflow(page)).toBe(0);
    await picture(page, info, 'dob-cards-720');
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// 3. The guardian box on the correction form
// ---------------------------------------------------------------------------
test.describe('guardian box on the date-of-birth correction form', () => {
  const SENTENCE =
    'After this correction the account is under 18 and no guardian is on file. A second approver has to approve it first. After that we email the consent request to the guardian at the address you enter below. Use the address from the support ticket.';
  let asker: QaAdmin;

  test.beforeAll(async () => {
    asker = await createQaAdmin('moderator', `Box Asker ${letters()}`, { vetted: true });
  });

  async function form(browser: import('@playwright/test').Browser, userId: string): Promise<Page> {
    const page = await adminPageAs(browser, asker.token);
    await page.goto(`/users/${userId}/dob-correction`);
    await expect(page.getByLabel('Current date of birth')).toBeVisible();
    return page;
  }

  test('an adult made a minor reads the new words, and not once the account is waiting for deletion', async ({ browser }, info) => {
    const user = await adult('fx19-box');
    let page = await form(browser, user.userId);
    await page.locator('#dob-new').fill(isoForAge(15));
    await expect(page.getByTestId('guardian-fields').locator('p')).toHaveText(SENTENCE);
    await picture(page, info, 'guardian-box');
    await page.context().close();

    await db().user.update({ where: { id: user.userId }, data: { accountStatus: 'pending_deletion' } });
    page = await form(browser, user.userId);
    await page.locator('#dob-new').fill(isoForAge(15));
    await expect(page.getByRole('button', { name: 'Review correction' })).toBeVisible();
    await expect(page.getByTestId('guardian-fields')).toHaveCount(0);
    await page.context().close();
  });

  test('a minor with no guardian: not in the same age group, shown across a line', async ({ browser }) => {
    const child = await minorWithConfirmedGuardian('fx19box', `Box Child ${letters()}`); // aged 17
    await db().guardian.delete({ where: { minorUserId: child.userId } });
    const page = await form(browser, child.userId);
    await page.locator('#dob-new').fill(isoForAge(16));
    await expect(page.getByRole('button', { name: 'Review correction' })).toBeVisible();
    await expect(page.getByTestId('guardian-fields')).toHaveCount(0);
    await page.locator('#dob-new').fill(isoForAge(14));
    await expect(page.getByTestId('guardian-fields')).toBeVisible();
    await page.context().close();
  });
});

// ---------------------------------------------------------------------------
// 4. Password boxes in Edit Profile
// ---------------------------------------------------------------------------
for (const size of [DESKTOP, PHONE]) {
  test.describe(`Edit Profile password boxes, ${size.width}px`, () => {
    test.use({ viewport: size });

    test('look like the other inputs in the dialog, and fill their panel', async ({ page }, info) => {
      const who = await adult('fx19-panel');
      await signIn(page, who);
      await page.goto('/profile');
      await page.getByRole('button', { name: 'Edit Profile' }).click();
      const reference = page.locator('#edit-profile-phone');
      const look = (of: Locator) =>
        of.evaluate((el) => {
          const s = getComputedStyle(el);
          return {
            border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`,
            radius: s.borderTopLeftRadius,
            height: s.height,
            font: `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`,
            padding: s.paddingLeft,
            background: s.backgroundColor,
          };
        });
      const ring = (of: Locator) =>
        of.evaluate((el) => {
          const s = getComputedStyle(el);
          return `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor} ${s.outlineOffset}`;
        });
      await reference.focus();
      const wantedRing = await ring(reference);
      await reference.blur();
      const wanted = await look(reference);

      for (const [open, label] of [
        ['Deactivate', 'Password to confirm deactivation'],
        ['Delete', 'Password to confirm deletion'],
      ] as const) {
        await page.getByRole('button', { name: open, exact: true }).click();
        const box = page.getByLabel(label);
        await expect(box).toHaveAttribute('placeholder', 'Enter your password to confirm');
        expect(await look(box), label).toEqual(wanted);
        await box.focus();
        expect(await ring(box), `${label}: focus ring`).toBe(wantedRing);
        const spare = await box.evaluate((el) => {
          const panel = el.closest('form')!;
          const s = getComputedStyle(panel);
          return panel.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - el.getBoundingClientRect().width;
        });
        expect(Math.abs(spare), `${label}: full width of the panel`).toBeLessThanOrEqual(1);
        await expectNoSidewaysScroll(page);
        await box.scrollIntoViewIfNeeded();
        await sharpPicture(page, info, `password-panel-${open.toLowerCase()}-${size.width}`);
      }
    });
  });
}

// ---------------------------------------------------------------------------
// 5. A fixture waiting for the other team
// ---------------------------------------------------------------------------
test.describe('a fixture waiting for the other team', () => {
  let home: Person;
  let away: Person;
  let stranger: Person;
  let teamA: { id: string; name: string };
  let teamB: { id: string; name: string };
  let waitingId = '';
  let acceptedId = '';

  test.beforeAll(async () => {
    [home, away, stranger] = await Promise.all([adult('fx19-home'), adult('fx19-away'), adult('fx19-stranger')]);
    teamA = await newTeam(home, { name: `Harbour Road Community Football Club Seniors ${RUN}` });
    teamB = await newTeam(away, { name: `Oluwaseunfunmilayo Memorial Grassroots Football Association ${RUN}` });
    waitingId = (await newFixture(home, teamA.id, { teamBId: teamB.id, venue: 'Pitch Seven' })).id;
    acceptedId = (await acceptedFixture(home, teamA as never, away, teamB as never, { venue: 'Pitch Eight' })).id;
  });

  const rowFor = (page: Page, venue: string) => page.locator('.grassroots-fixture').filter({ hasText: venue });
  const PARTS = '.grassroots-fixture__date, .grassroots-fixture__crest, .grassroots-fixture__name, .grassroots-fixture__venue, .grassroots-pill, .grassroots-fixture__manage';

  for (const width of [1280, 390, 360]) {
    test(`at ${width}px both lists and pages say AWAITING REPLY and nothing overlaps`, async ({ browser }, info) => {
      for (const [role, who] of [
        ['organiser', home],
        ['visitor', stranger],
      ] as const) {
        const context = await browser.newContext({ viewport: { width, height: 900 } });
        const page = await context.newPage();
        await signIn(page, who);
        await page.goto(`/grassroots/${teamA.id}`);
        const waiting = rowFor(page, 'Pitch Seven');
        await expect(waiting.locator('.grassroots-pill'), role).toHaveText('AWAITING REPLY');
        await expect(rowFor(page, 'Pitch Eight').locator('.grassroots-pill'), role).toHaveText('SCHEDULED');
        if (role === 'organiser') {
          await expect(waiting).toContainText(`Waiting for ${teamB.name} to accept`);
          // Manage shows once the page knows who this is.
          await expect(waiting.getByRole('link', { name: 'Manage' })).toBeVisible();
        }
        expect(await layoutProblems(waiting, PARTS), `${role} team page`).toEqual([]);
        const name = (await waiting.locator('.grassroots-fixture__name').boundingBox())!;
        expect(name.width, `${role}: the team name has room`).toBeGreaterThanOrEqual(150);
        expect((await waiting.locator('.grassroots-pill').boundingBox())!.height, 'the tag is one line').toBeLessThan(30);
        await expectNoSidewaysScroll(page);
        await sharpPicture(page, info, `team-page-${role}-${width}`);

        await page.goto(`/grassroots/fixtures/${waitingId}`);
        await expect(page.locator('.grassroots-pill'), role).toHaveText('AWAITING REPLY');
        expect(await layoutProblems(page.locator('.grassroots-fixcard__top'), '.grassroots-fixcard__when, .grassroots-pill')).toEqual([]);
        await expectNoSidewaysScroll(page);
        await picture(page, info, `fixture-page-${role}-${width}`);
        await page.goto(`/grassroots/fixtures/${acceptedId}`);
        await expect(page.locator('.grassroots-pill'), role).toHaveText('SCHEDULED');
        await context.close();
      }
    });
  }
});

// ---------------------------------------------------------------------------
// 6. A refused join on a room that has just been deactivated
// ---------------------------------------------------------------------------
test.describe('a join refused because the room was just deactivated', () => {
  let creator: Verified;
  let made = 0;

  test.beforeAll(async () => {
    creator = await adult('fx19-creator');
  });

  async function makeRoom(label: string): Promise<{ id: string; name: string }> {
    made += 1;
    const name = `Fx19 ${label} ${RUN} ${String(made).padStart(3, '0')}`;
    const res = await api('POST', '/banter-rooms', { token: creator.token, body: { name, scopeType: 'topic' } });
    expect([200, 201], JSON.stringify(res.body)).toContain(res.status);
    return { id: res.body.id as string, name };
  }

  async function switchOff(room: { id: string }): Promise<void> {
    const res = await api('PATCH', `/banter-rooms/${room.id}/status`, { token: creator.token, body: { status: 'inactive' } });
    expect(res.status, JSON.stringify(res.body)).toBe(200);
  }

  const memberRows = (roomId: string, who: Verified) => db().banterRoomMember.count({ where: { banterRoomId: roomId, userId: who.userId } });

  for (const size of [DESKTOP, MOBILE]) {
    for (const way of ['mouse', 'keyboard'] as const) {
      test.describe(`${size.width}px by ${way}`, () => {
        test.use({ viewport: size });

        test('on the list: the card updates, the refusal stays, focus goes to the room link', async ({ page }, info) => {
          const late = await adult('fx19-list');
          const room = await makeRoom('list');
          await signIn(page, late);
          await page.goto('/banter');
          // The search runs after a pause in typing and reloads the list: wait for it before pressing anything.
          const searched = page.waitForResponse((r) => new URL(r.url()).searchParams.get('q') === room.name);
          await page.getByRole('searchbox', { name: 'Search rooms by name' }).fill(room.name);
          await searched;
          await expect(page.locator('.banter-room-list > li')).toHaveCount(1);
          const card = page.locator('.banter-room-list > li').filter({ hasText: room.name });
          const join = card.getByRole('button', { name: 'Join', exact: true });
          await expect(join).toBeVisible();
          await switchOff(room);

          const link = card.getByRole('link').first();
          if (way === 'mouse') {
            await join.click();
          } else {
            await link.focus();
            await page.keyboard.press('Tab');
            await expect(join).toBeFocused();
            await page.keyboard.press('Enter');
          }

          await expect(card.getByRole('button', { name: /Join|Leave/ })).toHaveCount(0);
          await expect(card.getByRole('img', { name: 'Inactive room' })).toBeVisible();
          await expect(card.getByRole('alert')).toHaveText(INACTIVE_SENTENCE);
          await expect(link).toBeFocused();
          await page.keyboard.press('Tab');
          await expect(card.getByRole('button', { name: 'Report', exact: true })).toBeFocused();
          expect(await layoutProblems(card, '.banter-room__link, .banter-join, .report-action__trigger')).toEqual([]);
          await expectNoSidewaysScroll(page);
          await sharpPicture(page, info, `list-refused-card-${size.width}-${way}`);
          expect(await memberRows(room.id, late)).toBe(0);
        });

        test('on the room page: the pill and the closed line show, the refusal stays, focus goes to the feed heading', async ({ page }, info) => {
          const late = await adult('fx19-room');
          const room = await makeRoom('room');
          await signIn(page, late);
          await page.goto(`/banter/${room.id}`);
          const add = page.getByRole('button', { name: 'Add to My Bants' });
          await expect(add).toBeVisible();
          await switchOff(room);

          if (way === 'mouse') {
            await add.click();
          } else {
            await page.getByRole('button', { name: 'Report room' }).focus();
            await page.keyboard.press('Tab');
            await expect(add).toBeFocused();
            await page.keyboard.press('Enter');
          }

          await expect(page.getByRole('button', { name: /My Bants/ })).toHaveCount(0);
          await expect(page.locator('.banter-room-page__inactive-pill')).toHaveText('Inactive');
          await expect(page.getByRole('img', { name: 'Inactive room' })).toBeVisible();
          await expect(page.getByText('This room is not active. New posts are turned off.')).toBeVisible();
          await expect(page.locator('.banter-join__error')).toHaveText(INACTIVE_SENTENCE);
          await expect(page.getByRole('heading', { name: 'Room feed' })).toBeFocused();
          await expectNoSidewaysScroll(page);
          await picture(page, info, `room-refused-${size.width}-${way}`);
          expect(await memberRows(room.id, late)).toBe(0);
        });
      });
    }
  }
});
