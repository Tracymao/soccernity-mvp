// TRN-2A test support. A small in-memory stand-in for the tables the tournament code touches, with a generic
// evaluator for the Prisma `where` operators it uses, so the specs check who really ends up with what rather than
// the shape of a call. $transaction rolls the tables back if the callback throws, so "nothing is left behind after a
// refusal" is something the specs can actually assert. Every name here is invented, and the two example tournaments
// in the specs are deliberately different shapes, so no spec depends on a count or a place.

type Row = Record<string, any>;

/** A new stage has none of the TRN-4B settings set (the database column is null). */
const STAGE_SETTINGS_UNSET = {
  groupCount: null,
  groupSize: null,
  qualifiersPerGroup: null,
  bestRunnersUp: null,
  qualifiersPerArea: null,
  legs: null,
  pointsWin: null,
  pointsDraw: null,
  pointsLoss: null,
  tieBreakers: null,
  walkoverScore: null,
  matchLengthMinutes: null,
  seedingMode: null,
};

const getPath = (row: any, path: string[]) => path.reduce((v, k) => (v == null ? v : v[k]), row);
const same = (a: any, b: any) => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);
const asNumber = (v: any) => (v instanceof Date ? v.getTime() : v);

export function matches(row: any, where: any): boolean {
  if (where === undefined || where === null) return true;
  return Object.entries(where).every(([key, cond]: [string, any]) => {
    if (cond === undefined) return true;
    if (key === 'AND') return [cond].flat().every((c) => matches(row, c));
    if (key === 'OR') return cond.some((c: any) => matches(row, c));
    if (key === 'NOT') return ![cond].flat().some((c) => matches(row, c));
    if (key === 'tournamentId_teamId' || key === 'tournamentId_userId' || key === 'matchId_tournamentPlayerId') return matches(row, cond);
    const value = row?.[key];
    if (cond === null) return value === null || value === undefined;
    if (cond instanceof Date || typeof cond !== 'object') return same(value, cond);
    if ('is' in cond) return cond.is === null ? value == null : !!value && matches(value, cond.is);
    if ('in' in cond) return cond.in.includes(value);
    if ('notIn' in cond) return !cond.notIn.includes(value);
    if ('none' in cond) return !((value ?? []) as any[]).some((v) => matches(v, cond.none));
    if ('some' in cond) return ((value ?? []) as any[]).some((v) => matches(v, cond.some));
    if ('not' in cond) return cond.not === null ? value != null : !same(value, cond.not);
    if ('lt' in cond) return value != null && asNumber(value) < asNumber(cond.lt);
    if ('gt' in cond) return value != null && asNumber(value) > asNumber(cond.gt);
    return !!value && matches(value, cond);
  });
}

function sorted(rows: Row[], orderBy: any): Row[] {
  const keys = [orderBy ?? []].flat();
  const out = [...rows];
  out.sort((a, b) => {
    for (const k of keys) {
      const [field, dir] = Object.entries(k)[0] as [string, any];
      const path: string[] = [field];
      let d = dir;
      while (typeof d === 'object') {
        const [f2, d2] = Object.entries(d)[0] as [string, any];
        path.push(f2);
        d = d2;
      }
      const x = asNumber(getPath(a, path));
      const y = asNumber(getPath(b, path));
      if (x === y) continue;
      const cmp = x < y ? -1 : 1;
      return d === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
  return out;
}

/** Applies the `where` a select puts on a nested list (e.g. the memberships of ONE team) and recurses into nested selects. */
function narrow(row: any, select: any): any {
  if (!row || !select || typeof select !== 'object') return row;
  const out = { ...row };
  for (const [k, v] of Object.entries<any>(select)) {
    if (!v || typeof v !== 'object') continue;
    if (Array.isArray(out[k])) {
      let list = out[k] as any[];
      if (v.where) list = list.filter((x) => matches(x, v.where));
      out[k] = v.select ? list.map((x) => narrow(x, v.select)) : list;
    } else if (out[k] && typeof out[k] === 'object' && v.select) {
      out[k] = narrow(out[k], v.select);
    }
  }
  return out;
}

export class TournamentWorld {
  admins: Row[] = [];
  users: Row[] = [];
  teams: Row[] = [];
  tournaments: Row[] = [];
  areas: Row[] = [];
  stages: Row[] = [];
  entries: Row[] = [];
  logs: Row[] = [];
  players: Row[] = [];
  memberships: Row[] = [];
  blocks: Row[] = [];
  notifications: Row[] = [];
  // The guardian consent history (append only).
  consentEvents: Row[] = [];
  // TRN-3D1: the evidence rule's two tables (a set-aside record, a deferred deletion).
  suspected: Row[] = [];
  deferred: Row[] = [];
  // TRN-4A: matches, their team sheets and goals (empty unless a spec adds rows).
  tournamentMatches: Row[] = [];
  matchPlayers: Row[] = [];
  matchGoals: Row[] = [];
  // TRN-4B: a recorded order for a tied group, and the entries a stage has advanced.
  standingOrders: Row[] = [];
  stageAdvances: Row[] = [];
  now = new Date('2026-12-05T12:00:00Z');
  private ids = 0;
  private tick = 0;

  clock = { now: () => this.now };

  private id(prefix: string) {
    return `${prefix}-${++this.ids}`;
  }
  private stamp() {
    return new Date(this.now.getTime() + ++this.tick);
  }

  // ---- fixtures ----
  // TRN-3D1: an admin is child-safety vetted unless a spec says otherwise (AdminUser.childSafetyVetted, read fresh).
  addAdmin(id = 'admin-1', extra: Row = {}) {
    this.admins.push({ id, role: 'moderator', childSafetyVetted: true, ...extra });
    return id;
  }
  addUser(id: string, extra: Row = {}) {
    this.users.push({ id, username: id, displayName: 'Invented Name', accountStatus: 'active', isMinor: false, ...extra });
    return id;
  }
  addTeam(id: string, createdById: string | null, extra: Row = {}) {
    this.teams.push({ id, name: `${id} FC`, city: 'Testville', leagueType: 'informal', createdById, ...extra });
    return id;
  }
  addTournament(id: string, extra: Row = {}) {
    this.tournaments.push({
      id,
      name: id,
      country: 'GB',
      regionName: null,
      timezone: 'Europe/London',
      areaLabel: 'Area',
      maxAgeYears: 16,
      status: 'draft',
      startDate: new Date('2027-03-01T00:00:00Z'),
      registrationClosedAt: null,
      createdByAdminId: 'admin-1',
      createdAt: this.stamp(),
      updatedAt: this.stamp(),
      cancelledAt: null,
      finishedAt: null,
      finishedByAdminId: null,
      showPlayerNames: false,
      ...extra,
    });
    return id;
  }
  addArea(tournamentId: string, name: string, position?: number, id = this.id('area')) {
    const p = position ?? this.areas.filter((a) => a.tournamentId === tournamentId).length;
    this.areas.push({ id, tournamentId, name, position: p, createdAt: this.stamp() });
    return id;
  }
  addStage(tournamentId: string, name = 'Stage', position?: number, extra: Row = {}) {
    const p = position ?? this.stages.filter((s) => s.tournamentId === tournamentId).length;
    const id = this.id('stage');
    this.stages.push({ id, tournamentId, name, scope: 'per_area', format: 'knockout', status: 'pending', position: p, ...STAGE_SETTINGS_UNSET, ...extra });
    return id;
  }
  addEntry(tournamentId: string, teamId: string, areaId: string, status = 'submitted', extra: Row = {}) {
    const id = this.id('entry');
    this.entries.push({
      id,
      tournamentId,
      teamId,
      areaId,
      status,
      submittedById: this.teams.find((t) => t.id === teamId)?.createdById ?? null,
      decidedByAdminId: null,
      decidedAt: null,
      decisionNote: null,
      createdAt: this.stamp(),
      updatedAt: this.stamp(),
      ...extra,
    });
    return id;
  }

  /** TRN-3A. A person with an (encrypted-stand-in) date of birth, and for a minor a confirmed guardian by default. */
  addPerson(id: string, o: { dob: string; minor?: boolean; guardianEmail?: string | null; guardianConfirmed?: boolean } & Row) {
    const { dob, minor = false, guardianEmail, guardianConfirmed = true, ...rest } = o;
    this.addUser(id, {
      dateOfBirth: `enc:${dob}`,
      isMinor: minor,
      guardian: minor && guardianEmail !== null ? { email: guardianEmail ?? `${id}-parent@example.test`, consentStatus: guardianConfirmed ? 'confirmed' : 'pending' } : null,
      guardianNoticeWithhold: null,
      ...rest,
    });
    return id;
  }
  addMember(userId: string, teamId: string, extra: Row = {}) {
    const minor = this.users.find((u) => u.id === userId)?.isMinor;
    this.memberships.push({
      id: this.id('member'),
      userId,
      teamId,
      status: 'active',
      guardianApprovedAt: minor ? new Date('2026-01-01T00:00:00Z') : null,
      ...extra,
    });
  }
  addBlock(blockerId: string, blockedId: string) {
    this.blocks.push({ id: this.id('block'), blockerId, blockedId });
  }
  /** A registered player row (already added by the organiser). */
  addPlayer(tournamentId: string, entryId: string, userId: string, extra: Row = {}) {
    const id = extra.id ?? this.id('player');
    this.players.push({
      id,
      tournamentId,
      entryId,
      userId,
      addedById: null,
      createdAt: this.stamp(),
      updatedAt: this.stamp(),
      removedAt: null,
      guardianPhone: null,
      ageProofStatus: 'none',
      ageProofKey: null,
      ageProofSubmittedAt: null,
      ageProofDecidedAt: null,
      ageProofDecidedByAdminId: null,
      ageProofRejectReason: null,
      consentBy: 'none',
      consentStatus: 'none',
      consentTokenHash: null,
      consentTokenExpiresAt: null,
      consentGuardianKey: null,
      consentGivenAt: null,
      consentWithdrawnAt: null,
      withdrawTokenHash: null,
      emergencyName: null,
      emergencyRelationship: null,
      emergencyPhone: null,
      ...extra,
    });
    return id;
  }

  /** A tournament in the given status with `areaNames` and `stageCount` stages: two differently shaped examples in the specs. */
  seed(id: string, status: string, areaNames: string[], stageCount: number, extra: Row = {}) {
    this.addTournament(id, { status, ...extra });
    const areaIds = areaNames.map((n) => this.addArea(id, n));
    for (let i = 0; i < stageCount; i++) this.addStage(id, `Stage ${i + 1}`);
    return areaIds;
  }

  // ---- hydration (relations the services read) ----
  private team(t: Row) {
    const organiser = t.createdById ? this.users.find((u) => u.id === t.createdById) : null;
    return { ...t, createdBy: organiser ?? null };
  }
  private tournament(t: Row) {
    return {
      ...t,
      areas: sorted(this.areas.filter((a) => a.tournamentId === t.id), [{ position: 'asc' }]),
      stages: sorted(this.stages.filter((s) => s.tournamentId === t.id), [{ position: 'asc' }]),
      _count: {
        areas: this.areas.filter((a) => a.tournamentId === t.id).length,
        stages: this.stages.filter((s) => s.tournamentId === t.id).length,
        entries: this.entries.filter((e) => e.tournamentId === t.id).length,
      },
    };
  }
  private entry(e: Row) {
    const team = this.teams.find((t) => t.id === e.teamId);
    return {
      ...e,
      team: team ? this.team(team) : undefined,
      area: this.areas.find((a) => a.id === e.areaId),
      tournament: this.tournaments.find((t) => t.id === e.tournamentId),
      homeMatches: this.tournamentMatches.filter((m) => m.homeEntryId === e.id),
      awayMatches: this.tournamentMatches.filter((m) => m.awayEntryId === e.id),
    };
  }

  private match(m: Row) {
    const entry = (id: string | null) => {
      const row = id ? this.entries.find((e) => e.id === id) : undefined;
      return row ? this.entry(row) : null;
    };
    return {
      ...m,
      stage: this.stages.find((x) => x.id === m.stageId) ?? null,
      tournament: this.tournaments.find((x) => x.id === m.tournamentId) ?? null,
      area: this.areas.find((x) => x.id === m.areaId) ?? null,
      homeEntry: entry(m.homeEntryId),
      awayEntry: entry(m.awayEntryId),
    };
  }

  private user(u: Row) {
    return {
      ...u,
      grassrootsMemberships: this.memberships.filter((m) => m.userId === u.id),
      blockedBy: this.blocks.filter((b) => b.blockedId === u.id),
      blocksMade: this.blocks.filter((b) => b.blockerId === u.id),
    };
  }
  private player(p: Row) {
    const entry = this.entries.find((e) => e.id === p.entryId);
    const user = this.users.find((u) => u.id === p.userId);
    return {
      ...p,
      entry: entry ? this.entry(entry) : undefined,
      tournament: this.tournaments.find((t) => t.id === p.tournamentId),
      user: user ? this.user(user) : undefined,
    };
  }

  private snapshot() {
    return structuredClone({
      tournaments: this.tournaments,
      areas: this.areas,
      stages: this.stages,
      entries: this.entries,
      logs: this.logs,
      teams: this.teams,
      players: this.players,
      notifications: this.notifications,
      consentEvents: this.consentEvents,
      admins: this.admins,
      suspected: this.suspected,
      deferred: this.deferred,
      tournamentMatches: this.tournamentMatches,
      matchPlayers: this.matchPlayers,
      matchGoals: this.matchGoals,
      standingOrders: this.standingOrders,
      stageAdvances: this.stageAdvances,
    });
  }
  private restore(s: ReturnType<TournamentWorld['snapshot']>) {
    Object.assign(this, s);
  }

  /** A stand-in for DobEncryptionService: addPerson stores `enc:<YYYY-MM-DD>`. */
  dobEncryption() {
    return {
      decrypt: (stored: string) => {
        if (!stored.startsWith('enc:')) throw new Error('cannot decrypt');
        return new Date(`${stored.slice(4)}T00:00:00.000Z`);
      },
    };
  }

  prisma(): any {
    const table = (name: keyof TournamentWorld, hydrate: (r: Row) => Row, prefix: string, defaults: () => Row = () => ({})) => {
      const raw = () => this[name] as Row[];
      const list = () => raw().map(hydrate);
      return {
        findUnique: jest.fn(async ({ where, select }: any) => narrow(list().find((r) => matches(r, where)) ?? null, select)),
        findFirst: jest.fn(async ({ where, orderBy, select }: any = {}) =>
          narrow(sorted(list().filter((r) => matches(r, where)), orderBy)[0] ?? null, select),
        ),
        findMany: jest.fn(async ({ where, orderBy, take, select }: any = {}) => {
          const out = sorted(list().filter((r) => matches(r, where)), orderBy).map((r) => narrow(r, select));
          return take !== undefined ? out.slice(0, take) : out;
        }),
        count: jest.fn(async ({ where }: any = {}) => list().filter((r) => matches(r, where)).length),
        create: jest.fn(async ({ data }: any) => {
          const { areas, stages, ...rest } = data;
          const row = { id: this.id(prefix), createdAt: this.stamp(), updatedAt: this.stamp(), ...defaults(), ...rest };
          raw().push(row);
          for (const a of areas?.create ?? []) this.areas.push({ id: this.id('area'), tournamentId: row.id, createdAt: this.stamp(), ...a });
          for (const s of stages?.create ?? []) this.stages.push({ id: this.id('stage'), tournamentId: row.id, status: 'pending', ...STAGE_SETTINGS_UNSET, ...s });
          return hydrate(row);
        }),
        createMany: jest.fn(async ({ data }: any) => {
          for (const d of data) raw().push({ id: this.id(prefix), createdAt: this.stamp(), ...defaults(), ...d });
          return { count: data.length };
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const hit = raw().find((r) => matches(r, where));
          if (!hit) throw new Error('update: no row');
          Object.assign(hit, data, { updatedAt: this.stamp() });
          return hydrate(hit);
        }),
        updateMany: jest.fn(async ({ where, data }: any) => {
          const hits = raw().filter((r) => matches(hydrate(r), where));
          hits.forEach((r) => Object.assign(r, data, { updatedAt: this.stamp() }));
          return { count: hits.length };
        }),
        delete: jest.fn(async ({ where }: any) => {
          const hit = raw().find((r) => matches(r, where));
          if (!hit) throw new Error('delete: no row');
          raw().splice(raw().indexOf(hit), 1);
          return hit;
        }),
        deleteMany: jest.fn(async ({ where }: any) => {
          const hits = raw().filter((r) => matches(hydrate(r), where));
          hits.forEach((r) => raw().splice(raw().indexOf(r), 1));
          return { count: hits.length };
        }),
        groupBy: jest.fn(async ({ by, where }: any) => {
          const groups = new Map<string, Row>();
          for (const r of list().filter((x) => matches(x, where))) {
            const key = by.map((f: string) => r[f]).join('|');
            const g = groups.get(key) ?? { ...Object.fromEntries(by.map((f: string) => [f, r[f]])), _count: { _all: 0 } };
            g._count._all++;
            groups.set(key, g);
          }
          return [...groups.values()];
        }),
      };
    };

    const prisma: any = {
      user: table('users', (u) => this.user(u), 'user'),
      block: table('blocks', (b) => b, 'block'),
      notification: table('notifications', (n) => n, 'notification'),
      guardianConsentEvent: table('consentEvents', (e) => e, 'event'),
      tournamentPlayer: table('players', (p) => this.player(p), 'player', () => ({
        removedAt: null,
        ageProofStatus: 'none',
        consentBy: 'none',
        consentStatus: 'none',
      })),
      grassrootsTeam: table('teams', (t) => this.team(t), 'team'),
      tournament: table('tournaments', (t) => this.tournament(t), 'tournament', () => ({
        status: 'draft',
        areaLabel: 'Area',
        regionName: null,
        startDate: null,
        registrationClosedAt: null,
        cancelledAt: null,
        finishedAt: null,
        finishedByAdminId: null,
        showPlayerNames: false,
      })),
      tournamentArea: table('areas', (a) => a, 'area'),
      tournamentStage: table('stages', (s) => s, 'stage', () => ({ status: 'pending' })),
      tournamentEntry: table('entries', (e) => this.entry(e), 'entry', () => ({
        decidedByAdminId: null,
        decidedAt: null,
        decisionNote: null,
        submittedById: null,
      })),
      tournamentMatch: table('tournamentMatches', (m) => this.match(m), 'match', () => ({
        // What the database gives a new row (every nullable column is null, not missing).
        status: 'scheduled',
        areaId: null,
        groupLabel: null,
        round: null,
        roundLabel: null,
        matchNumber: null,
        tieNumber: null,
        leg: null,
        homeEntryId: null,
        awayEntryId: null,
        homeSlot: null,
        awaySlot: null,
        scheduledAt: null,
        venueName: null,
        publishedAt: null,
        mustHaveWinner: false,
        resultType: null,
        homeScore: null,
        awayScore: null,
        homePenalties: null,
        awayPenalties: null,
        winnerEntryId: null,
        walkoverWinnerEntryId: null,
        resultEnteredAt: null,
        confirmedAt: null,
        disputedAt: null,
        disputeNote: null,
        disputeResolvedAt: null,
        resolutionNote: null,
      })),
      tournamentMatchPlayer: table('matchPlayers', (r) => r, 'matchPlayer'),
      tournamentMatchGoal: table('matchGoals', (r) => r, 'matchGoal'),
      tournamentStandingOrder: table('standingOrders', (r) => r, 'order'),
      tournamentStageAdvance: table('stageAdvances', (r) => r, 'advance'),
      adminUser: table('admins', (a) => a, 'admin'),
      adminActionLog: table('logs', (l) => l, 'log'),
      suspectedIllegalMedia: table('suspected', (r) => r, 'record', () => ({ status: 'set_aside' })),
      postMediaDeferredDeletion: table('deferred', (r) => r, 'deferral'),
      $executeRaw: jest.fn().mockResolvedValue(1),
    };
    prisma.$transaction = jest.fn(async (fn: (tx: unknown) => unknown) => {
      const before = this.snapshot();
      try {
        return await fn(prisma);
      } catch (e) {
        this.restore(before);
        throw e;
      }
    });
    return prisma;
  }
}
