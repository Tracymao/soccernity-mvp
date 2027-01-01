import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { expect } from '@playwright/test';
import { api, db, linkToken, registerViaApi, uniqueEmail, verifiedAccount, waitForEmail } from './helpers';
import { createContestCycle } from './contest-clock';
import { webWorld, type WebWorld } from './dark-world';
import { pngOfWidth } from './media-fixtures';
import {
  playerOnEntry,
  proofPng,
  selfConsent,
  teamInTournament,
  tournamentRow,
  uploadAgeProof,
} from './q2-tournaments';
import {
  DOB_REASON,
  createPasswordAdmin,
  isoForAge,
  minorWithConfirmedGuardian,
  nextWeekStart,
  uploadPng,
  weekStartFor,
  type PwAdmin,
} from './q6-admin';
import { FAKE_MEDIA, RUN_DIR } from './stack';

// Pre-launch FX22 (spec 98-e and 98-g): the Admin Console's queues and records, one of each, on top of the web world
// (support/dark-world.ts). Built once and kept in .run/dark-admin-world.json. Everything is synthetic.

export interface AdminWorld {
  web: WebWorld;
  staff: { superadmin: PwAdmin; admin: PwAdmin; editor: PwAdmin; moderator: PwAdmin; coordinator: PwAdmin };
  userId: string;
  reportId: string;
  appealReportId: string;
  enquiryId: string;
  mediaReviewId: string;
  suspectedId: string;
  usernameReviewId: string;
  dobUserId: string;
  cycleId: string;
  draftCycleId: string;
  competitionId: string;
  ageProofPlayerId: string;
  talentWeek: string;
  mediaId: string;
}

const CACHE = path.join(RUN_DIR, 'dark-admin-world.json');

async function ok<T = any>(res: Promise<{ status: number; body: any }>): Promise<T> {
  const r = await res;
  expect(r.status < 300, `${r.status} ${JSON.stringify(r.body)}`).toBe(true);
  return r.body as T;
}

/** An adult's picture the automatic check left for a person: pending, ready, in the review queue. */
async function pendingPicture(): Promise<string> {
  const acct = await registerViaApi({ age: 30, label: 'dkmedia', displayName: 'Morgan Picture' });
  const id = randomUUID();
  const privateKey = `private-media/${acct.userId}/${id}.png`;
  const put = await fetch(`${FAKE_MEDIA.storage}/${FAKE_MEDIA.privateBucket}/${privateKey}`, {
    method: 'PUT',
    headers: { 'content-type': 'image/png' },
    body: new Uint8Array(pngOfWidth(64)),
  });
  expect(put.ok).toBe(true);
  await db().postMedia.create({
    data: {
      id,
      uploaderId: acct.userId,
      kind: 'image',
      declaredContentType: 'image/png',
      declaredSize: 1024,
      uploadState: 'ready',
      status: 'pending',
      privateKey,
      publicKey: `post-media/${acct.userId}/${id}.png`,
      publicUrl: `https://example.test/post-media/${id}.png`,
      byteSize: 1024,
      contentType: 'image/png',
      confirmedAt: new Date(),
      reviewEnteredAt: new Date(),
      reviewEntrySource: 'auto_check',
    },
  });
  return id;
}

async function build(): Promise<AdminWorld> {
  const web = await webWorld();
  const staff = {
    superadmin: await createPasswordAdmin('superadmin', 'Sam Superadmin', { vetted: true }),
    admin: await createPasswordAdmin('admin', 'Addie Admin'),
    editor: await createPasswordAdmin('editor', 'Edie Editor'),
    moderator: await createPasswordAdmin('moderator', 'Morgan Moderator', { vetted: true }),
    coordinator: await createPasswordAdmin('tournament_coordinator', 'Cory Coordinator'),
  };
  const boss = staff.superadmin.token;
  const call = (method: string, route: string, body?: unknown, token = boss) => api(method, `/admin${route}`, { token, body });

  // An open report, and a removal that has been appealed.
  const author = await verifiedAccount('dkauthor', 30);
  const reporter = await verifiedAccount('dkreporter', 30);
  const report = async (text: string) => {
    const post = await ok(api('POST', '/posts', { token: author.token, body: { contentText: text } }));
    const made = await ok(
      api('POST', '/reports', {
        token: reporter.token,
        body: { targetType: 'post', targetId: post.id, reasonCategory: 'harassment_or_bullying', reason: 'Please have a look.' },
      }),
    );
    return made.id as string;
  };
  const reportId = await report('A post that has been reported.');
  const appealReportId = await report('A post that was removed and appealed.');
  await ok(call('PATCH', `/moderation/reports/${appealReportId}`, { action: 'content_removed' }, staff.moderator.token));
  await ok(api('POST', `/reports/${appealReportId}/appeal`, { token: author.token, body: { reason: 'Please look again.' } }));

  // A contact enquiry.
  const email = uniqueEmail('dkenquiry');
  await ok(
    api('POST', '/contact', {
      body: {
        name: 'Chioma Visitor',
        email,
        category: 'technical_issues',
        subject: 'Score not updating',
        message: 'The live score for last night’s match has been stuck since half time.',
      },
    }),
  );
  const enquiry = await db().contactEnquiry.findFirst({ where: { email: email.toLowerCase() } });

  // Media review: one file waiting, one set aside.
  const mediaReviewId = await pendingPicture();
  const setAside = await pendingPicture();
  const record = await ok(call('POST', `/media-review/${setAside}/suspected-illegal`, { reason: 'Synthetic check of the screen.' }));
  const suspected = await db().suspectedIllegalMedia.findFirstOrThrow({ orderBy: { createdAt: 'desc' } });
  const suspectedId = (record?.id as string) ?? suspected.id;

  // A username review request.
  const named = await registerViaApi({ age: 30, label: 'dkname', displayName: 'Ada Bello' });
  const revoked = await db().revokedUsername.create({
    data: {
      username: `dk_old_${Date.now().toString(36)}`,
      userId: named.userId,
      revokedAt: new Date(Date.now() - 6 * 86_400_000),
      holdUntil: new Date(Date.now() + 24 * 86_400_000),
      revokedByAdminId: staff.moderator.id,
    },
  });
  const usernameReview = await db().usernameReviewRequest.create({
    data: { revokedUsernameId: revoked.id, userId: named.userId, message: 'It was my own name.', status: 'pending' },
  });

  // A date of birth correction waiting for a second person, and a guardian's report of incorrect details.
  const child = await minorWithConfirmedGuardian('dkdob', 'Jamie Younger');
  await ok(call('POST', `/users/${child.userId}/dob-correction`, { dateOfBirth: isoForAge(25), reason: DOB_REASON }, staff.moderator.token));
  const disputed = await registerViaApi({ age: 15, label: 'dkdispute', displayName: 'Robin Dispute' });
  const asked = await waitForEmail(disputed.guardianEmail!, 'guardian-consent');
  await ok(api('POST', '/auth/guardian-consent/report-incorrect-details', { body: { consentToken: linkToken(asked.data.link) } }));

  // Invitations, a media file, a Talents week, contest cycles.
  await ok(call('POST', '/user-invitations', { emails: [uniqueEmail('dkinvite')], attested: true }));
  const media = await uploadPng(boss, 'dark-check.png', 320);
  const talentWeek = weekStartFor(new Date());
  await ok(call('PUT', `/talents/weeks/${nextWeekStart(talentWeek)}/source`, { source: 'community' }));
  const active = await db().contestCycle.findFirstOrThrow({ where: { status: { not: 'draft' } }, orderBy: { startsAt: 'desc' } });
  const draftKey = '2031-03';
  const draft =
    (await db().contestCycle.findUnique({ where: { monthKey: draftKey } })) ?? (await createContestCycle(db(), draftKey, 'draft'));

  // A proof of age waiting to be checked.
  const entry = await teamInTournament(
    { ...(await tournamentRow(web.tournament.id)), areaIds: [web.tournament.areaId] } as never,
    { label: 'dkproof' },
  );
  const player = await playerOnEntry(entry, { age: 25, label: 'dkproofp' });
  await ok(selfConsent(player.account, player.id));
  await ok(uploadAgeProof(player.account, player.id, proofPng()));

  const competition = await db().competition.findFirstOrThrow({ where: { id: web.prediction.id } });

  return {
    web,
    staff,
    userId: web.me.userId,
    reportId,
    appealReportId,
    enquiryId: enquiry.id,
    mediaReviewId,
    suspectedId,
    usernameReviewId: usernameReview.id,
    dobUserId: child.userId,
    cycleId: active.id,
    draftCycleId: draft.id,
    competitionId: competition.id,
    ageProofPlayerId: player.id,
    talentWeek,
    mediaId: media.id,
  };
}

export async function adminWorld(): Promise<AdminWorld> {
  if (fs.existsSync(CACHE)) {
    const cached = JSON.parse(fs.readFileSync(CACHE, 'utf8')) as AdminWorld;
    if (await db().adminUser.findUnique({ where: { id: cached.staff.superadmin.id } })) return cached;
  }
  // A build that failed is not tried again by each restarted worker of the same run: the first error is repeated.
  const failed = `${CACHE}.failed`;
  if (fs.existsSync(failed)) {
    const before = JSON.parse(fs.readFileSync(failed, 'utf8')) as { run: number; error: string };
    if (before.run === process.ppid) throw new Error(`The seed data could not be built earlier in this run: ${before.error}`);
  }
  const world = await build().catch((error: Error) => {
    fs.mkdirSync(RUN_DIR, { recursive: true });
    fs.writeFileSync(failed, JSON.stringify({ run: process.ppid, error: String(error.message).slice(0, 2000) }));
    throw error;
  });
  fs.mkdirSync(RUN_DIR, { recursive: true });
  fs.writeFileSync(CACHE, JSON.stringify(world));
  return world;
}
