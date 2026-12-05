// TRN-2A test support. A small in-memory stand-in for the tables the tournament code touches, with a generic
// evaluator for the Prisma `where` operators it uses, so the specs check who really ends up with what rather than
// the shape of a call. $transaction rolls the tables back if the callback throws, so "nothing is left behind after a
// refusal" is something the specs can actually assert. Every name here is invented, and the two example tournaments
// in the specs are deliberately different shapes, so no spec depends on a count or a place.

type Row = Record<string, any>;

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
    if (key === 'tournamentId_teamId') return matches(row, cond);
    const value = row?.[key];
    if (cond === null) return value === null || value === undefined;
    if (cond instanceof Date || typeof cond !== 'object') return same(value, cond);
    if ('is' in cond) return !!value && matches(value, cond.is);
    if ('in' in cond) return cond.in.includes(value);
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

export class TournamentWorld {
  admins: Row[] = [];
  users: Row[] = [];
  teams: Row[] = [];
  tournaments: Row[] = [];
  areas: Row[] = [];
  stages: Row[] = [];
  entries: Row[] = [];
  logs: Row[] = [];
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
  addAdmin(id = 'admin-1') {
    this.admins.push({ id });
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
    this.stages.push({ id, tournamentId, name, scope: 'per_area', format: 'knockout', status: 'pending', position: p, ...extra });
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
    });
  }
  private restore(s: ReturnType<TournamentWorld['snapshot']>) {
    Object.assign(this, s);
  }

  prisma(): any {
    const table = (name: keyof TournamentWorld, hydrate: (r: Row) => Row, prefix: string, defaults: () => Row = () => ({})) => {
      const raw = () => this[name] as Row[];
      const list = () => raw().map(hydrate);
      return {
        findUnique: jest.fn(async ({ where }: any) => list().find((r) => matches(r, where)) ?? null),
        findFirst: jest.fn(async ({ where, orderBy }: any = {}) => sorted(list().filter((r) => matches(r, where)), orderBy)[0] ?? null),
        findMany: jest.fn(async ({ where, orderBy, take }: any = {}) => {
          const out = sorted(list().filter((r) => matches(r, where)), orderBy);
          return take !== undefined ? out.slice(0, take) : out;
        }),
        count: jest.fn(async ({ where }: any = {}) => list().filter((r) => matches(r, where)).length),
        create: jest.fn(async ({ data }: any) => {
          const { areas, stages, ...rest } = data;
          const row = { id: this.id(prefix), createdAt: this.stamp(), updatedAt: this.stamp(), ...defaults(), ...rest };
          raw().push(row);
          for (const a of areas?.create ?? []) this.areas.push({ id: this.id('area'), tournamentId: row.id, createdAt: this.stamp(), ...a });
          for (const s of stages?.create ?? []) this.stages.push({ id: this.id('stage'), tournamentId: row.id, status: 'pending', ...s });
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
      user: table('users', (u) => u, 'user'),
      grassrootsTeam: table('teams', (t) => this.team(t), 'team'),
      tournament: table('tournaments', (t) => this.tournament(t), 'tournament', () => ({
        status: 'draft',
        areaLabel: 'Area',
        regionName: null,
        startDate: null,
        registrationClosedAt: null,
        cancelledAt: null,
      })),
      tournamentArea: table('areas', (a) => a, 'area'),
      tournamentStage: table('stages', (s) => s, 'stage', () => ({ status: 'pending' })),
      tournamentEntry: table('entries', (e) => this.entry(e), 'entry', () => ({
        decidedByAdminId: null,
        decidedAt: null,
        decisionNote: null,
        submittedById: null,
      })),
      adminActionLog: table('logs', (l) => l, 'log'),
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
