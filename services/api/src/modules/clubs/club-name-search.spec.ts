import { findClubIdsByName, foldClubName } from './club-name-search';

// The matching itself runs in Postgres: see test/clubs.e2e-spec.ts.
describe('club name search (Decision Log #662)', () => {
  it.each([
    ['Atlético Madrid', 'atletico madrid'],
    ['  BODØ/Glimt ', 'bodo glimt'],
    ['Łódź', 'lodz'],
    ["St. Pauli's", 'st pauli s'],
    ['%_', ''],
  ])('folds %p to %p', (input, folded) => {
    expect(foldClubName(input)).toBe(folded);
  });

  it('runs no query when nothing is left to search for', async () => {
    const prisma = { $queryRaw: jest.fn() };
    await expect(findClubIdsByName(prisma as never, ' %% ')).resolves.toEqual([]);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });
});
