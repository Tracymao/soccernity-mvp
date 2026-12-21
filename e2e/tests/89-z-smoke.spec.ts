import { expect, test } from '@playwright/test';
import { api } from '../support/helpers';
import {
  clearedPlayer, clearanceOf, createTournament, makeManager, playerOnEntry, scheduledMatch, superToken, teamInTournament, setPlayerNames,
  proofPdf, uploadAgeProof,
} from '../support/q2-tournaments';

test('Q2 harness smoke: a world builds', async () => {
  const t = await createTournament({ open: true });
  const a = await teamInTournament(t);
  const b = await teamInTournament(t);
  const adult = await clearedPlayer(a, { age: 25 });
  expect(await clearanceOf(a, adult.id)).toBe('cleared');
  const minor = await clearedPlayer(b, { age: 15 });
  expect(await clearanceOf(b, minor.id)).toBe('cleared');
  const m = await scheduledMatch(t, a.entryId, b.entryId);
  expect(m.id).toBeTruthy();
  const pub = await api('GET', `/public/tournaments/${t.id}`);
  expect(pub.status).toBe(200);
  const p2 = await playerOnEntry(a, { age: 22 });
  const bad = await uploadAgeProof(p2.account, p2.id, proofPdf(), 'x.pdf', 'application/pdf');
  expect(bad.status).toBe(400);
  console.log(JSON.stringify(bad.body));
  await setPlayerNames(t.id, true);
  void makeManager; void superToken;
});
