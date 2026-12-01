import { INestApplication, ValidationPipe } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { AdminTokenService } from '../src/modules/admin/token/admin-token.service';
import { seedDob } from './dob-seed';
import { disconnectTestPrismaClient, getTestPrismaClient, resetDatabase } from './reset-database';

// R115 (B-100): the Competition migration against a real database (replayed, then its constraints and
// onDelete rules), and the admin API's real queries end to end.

const TABLES = [
  'CompetitionVoteEvent',
  'CompetitionVote',
  'CompetitionPrediction',
  'CompetitionEntry',
  'CompetitionFixture',
  'Competition',
];

describe('Competition (e2e)', () => {
  let app: INestApplication;
  const prisma = () => getTestPrismaClient();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    for (const job of app.get(SchedulerRegistry).getCronJobs().values()) job.stop();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await app.close();
    await disconnectTestPrismaClient();
  });

  async function adminToken(role: 'editor' | 'moderator' = 'editor') {
    const admin = await prisma().adminUser.create({
      data: { email: `e2e-comp-${randomUUID()}@example.com`, passwordHash: 'unused', fullName: 'Comp Admin', role },
    });
    const { accessToken } = await app.get(AdminTokenService).issueTokenPair(admin.id, admin.role);
    return { id: admin.id, auth: `Bearer ${accessToken.token}` };
  }

  const user = () => {
    const tag = randomUUID().slice(0, 8);
    return prisma().user.create({
      data: { email: `e2e-comp-u-${tag}@example.com`, passwordHash: 'unused', displayName: `U ${tag}`, dateOfBirth: seedDob('1990-01-01') },
    });
  };

  const match = (externalRef: string, kickoff: Date) =>
    prisma().matchData.create({
      data: { externalRef, competition: 'League', teams: ['A', 'B'], status: 'scheduled', kickoffTime: kickoff },
    });

  const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

  describe('the migration', () => {
    it('20261205090000 applies to a database holding matches, users and posts, leaving them intact (rolled back afterwards)', async () => {
      await match('mig-m1', inDays(3));
      const author = await user();
      await prisma().post.create({ data: { authorId: author.id, contentText: 'kept' } });

      const sql = fs
        .readFileSync(path.join(__dirname, '../prisma/migrations/20261205090000_add_competition/migration.sql'), 'utf8')
        .split(/\r?\n/)
        .filter((l) => !l.trim().startsWith('--'))
        .join(' ');
      const statements = sql.split(';').map((x) => x.trim()).filter(Boolean);
      expect(statements.filter((s) => s.startsWith('CREATE TABLE'))).toHaveLength(TABLES.length);
      expect(statements.filter((s) => /\bDROP\b/.test(s))).toEqual([]);

      const rollback = new Error('rollback');
      const seen = { matches: 0, posts: 0, competitions: -1 };
      await prisma()
        .$transaction(async (tx) => {
          for (const table of TABLES) await tx.$executeRawUnsafe(`DROP TABLE "${table}"`);
          for (const statement of statements) await tx.$executeRawUnsafe(statement);
          seen.matches = await tx.matchData.count();
          seen.posts = await tx.post.count();
          seen.competitions = await tx.competition.count();
          throw rollback;
        })
        .catch((err) => {
          if (err !== rollback) throw err;
        });
      expect(seen).toEqual({ matches: 1, posts: 1, competitions: 0 });
    });

    it('has the intended onDelete rule on every competition foreign key', async () => {
      const rows = await prisma().$queryRaw<{ conname: string; confdeltype: string }[]>`
        SELECT conname, confdeltype::text AS confdeltype FROM pg_constraint
        WHERE contype = 'f' AND conname LIKE 'Competition%'`;
      const rules = Object.fromEntries(rows.map((r) => [r.conname.replace(/_fkey$/, ''), r.confdeltype]));
      // c = cascade, r = restrict
      expect(rules).toEqual({
        Competition_createdByAdminId: 'r',
        CompetitionFixture_competitionId: 'c',
        CompetitionFixture_matchExternalRef: 'r',
        CompetitionEntry_competitionId: 'c',
        CompetitionEntry_userId: 'c',
        CompetitionEntry_postId: 'c',
        CompetitionPrediction_entryId: 'c',
        CompetitionPrediction_fixtureId: 'c',
        CompetitionVote_competitionId: 'c',
        CompetitionVote_voterId: 'c',
        CompetitionVote_entryId: 'c',
      });
    });

    it('enforces the unique rules and cascades a deleted account to its entries, predictions and votes', async () => {
      const admin = await adminToken();
      await match('m1', inDays(3));
      const competition = await prisma().competition.create({
        data: {
          name: 'C',
          type: 'prediction',
          mechanism: 'accuracy',
          entryBrief: 'b',
          opensAt: inDays(0),
          closesAt: inDays(2),
          createdByAdminId: admin.id,
          fixtures: { create: { matchExternalRef: 'm1' } },
        },
        include: { fixtures: true },
      });
      const [entrant, voter] = [await user(), await user()];
      const entry = await prisma().competitionEntry.create({
        data: { competitionId: competition.id, userId: entrant.id, sequence: 1 },
      });
      const prediction = { entryId: entry.id, fixtureId: competition.fixtures[0].id, predictedHomeGoals: 1, predictedAwayGoals: 0 };
      await prisma().competitionPrediction.create({ data: prediction });
      const vote = { competitionId: competition.id, voterId: voter.id, entryId: entry.id };
      await prisma().competitionVote.create({ data: vote });

      const duplicate = { code: 'P2002' };
      await expect(
        prisma().competitionFixture.create({ data: { competitionId: competition.id, matchExternalRef: 'm1' } }),
      ).rejects.toMatchObject(duplicate);
      await expect(
        prisma().competitionEntry.create({ data: { competitionId: competition.id, userId: entrant.id, sequence: 1 } }),
      ).rejects.toMatchObject(duplicate);
      await expect(prisma().competitionPrediction.create({ data: prediction })).rejects.toMatchObject(duplicate);
      const second = await prisma().competitionEntry.create({
        data: { competitionId: competition.id, userId: entrant.id, sequence: 2 },
      });
      // One vote per voter per competition, as the Contest's is one per voter per round.
      await expect(prisma().competitionVote.create({ data: { ...vote, entryId: second.id } })).rejects.toMatchObject(duplicate);

      await expect(prisma().matchData.delete({ where: { externalRef: 'm1' } })).rejects.toMatchObject({ code: 'P2003' });

      await prisma().user.delete({ where: { id: entrant.id } });
      expect(await prisma().competitionEntry.count()).toBe(0);
      expect(await prisma().competitionPrediction.count()).toBe(0);
      expect(await prisma().competitionVote.count()).toBe(0);
      expect(await prisma().competition.count()).toBe(1);
    });
  });

  describe('admin API on a real database', () => {
    it('creates, attaches, opens, extends, closes, lists and cancels, auditing each write', async () => {
      const editor = await adminToken('editor');
      const moderator = await adminToken('moderator');
      const server = () => request(app.getHttpServer());
      await match('late', inDays(5));
      await match('early', inDays(4));

      const created = await server()
        .post('/admin/competitions')
        .set('Authorization', editor.auth)
        .send({
          name: 'Scores',
          type: 'prediction',
          entryBrief: 'Predict.',
          opensAt: inDays(0).toISOString(),
          closesAt: inDays(2).toISOString(),
        })
        .expect(201);
      const url = `/admin/competitions/${created.body.id}`;
      expect(created.body).toMatchObject({ status: 'draft', mechanism: 'accuracy', maxEntriesPerUser: 1, entryCount: 0 });

      await server().post(`${url}/open`).set('Authorization', editor.auth).expect(409);
      const attached = await server()
        .post(`${url}/fixtures`)
        .set('Authorization', editor.auth)
        .send({ matchIds: ['late', 'early'] })
        .expect(201);
      expect(attached.body.fixtures.map((f: { matchId: string }) => f.matchId)).toEqual(['early', 'late']);
      await server().delete(`${url}/fixtures/late`).set('Authorization', editor.auth).expect(200);

      await server().post(`${url}/open`).set('Authorization', editor.auth).expect(200);
      await server().post(`${url}/open`).set('Authorization', editor.auth).expect(200); // idempotent
      await server().patch(url).set('Authorization', editor.auth).send({ name: 'No' }).expect(409);
      await server().patch(url).set('Authorization', editor.auth).send({ closesAt: inDays(3).toISOString() }).expect(200);
      await server().post(`${url}/close`).set('Authorization', editor.auth).expect(200);

      // A removed entry post drops out of the count; an entry without a post stays in it.
      const author = await user();
      const removed = await prisma().post.create({ data: { authorId: author.id, contentText: 'x', removedByModerationAt: new Date() } });
      await prisma().competitionEntry.create({
        data: { competitionId: created.body.id, userId: author.id, sequence: 1, postId: removed.id },
      });
      await prisma().competitionEntry.create({ data: { competitionId: created.body.id, userId: author.id, sequence: 2 } });
      const detail = await server().get(url).set('Authorization', moderator.auth).expect(200);
      expect(detail.body).toMatchObject({ status: 'closed', entryCount: 1 });

      const list = await server()
        .get('/admin/competitions?status=closed&type=prediction')
        .set('Authorization', moderator.auth)
        .expect(200);
      expect(list.body).toMatchObject({ nextCursor: null, items: [{ id: created.body.id, fixtureCount: 1, entryCount: 1 }] });
      await server().post(`${url}/cancel`).set('Authorization', moderator.auth).expect(403);
      await server().post(`${url}/cancel`).set('Authorization', editor.auth).expect(200);

      const audit = await prisma().adminActionLog.findMany({
        where: { targetType: 'competition', targetId: created.body.id },
        orderBy: { createdAt: 'asc' },
        select: { action: true },
      });
      expect(audit.map((a) => a.action)).toEqual([
        'competition.created',
        'competition.fixtures_attached',
        'competition.fixture_detached',
        'competition.opened',
        'competition.closing_extended',
        'competition.closed',
        'competition.cancelled',
      ]);
    });
  });
});
