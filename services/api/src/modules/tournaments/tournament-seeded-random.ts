// TRN-4B. A small deterministic generator, so a random draw can be reproduced from its seed: the same seed and the same
// teams always give the same order. (xmur3 turns the seed text into a number, mulberry32 turns that into a stream.) It is not
// for anything secret: a seed is stored in the audit note on purpose.
import { randomBytes } from 'crypto';
import { SEED_MAX_LENGTH } from './tournament-stage.constants';

function xmur3(text: string): () => number {
  // The routes already cap a seed (SEED_MAX_LENGTH); the cap is repeated here so the loop below is bounded whoever calls it.
  if (text.length > SEED_MAX_LENGTH) throw new RangeError(`A draw seed is at most ${SEED_MAX_LENGTH} characters`);
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return h >>> 0;
  };
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomStream(seedText: string): () => number {
  return mulberry32(xmur3(seedText)());
}

/** Fisher-Yates over a copy: the input is not changed. The same seed and input always give the same output. */
export function seededShuffle<T>(items: readonly T[], seedText: string): T[] {
  const next = randomStream(seedText);
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const SEED_BYTES = 8;
/** A fresh seed for a draw that did not ask for one. */
export function newSeed(): string {
  return randomBytes(SEED_BYTES).toString('hex');
}
