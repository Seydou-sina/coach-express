// Hasard reproductible : le même point de départ (la « graine ») donne toujours la même suite.
// Jamais de Math.random() dans le cœur du jeu.

export interface Rng {
  s: number;
}

export const makeRng = (seed: number): Rng => ({ s: seed | 0 });

/** Nombre entre 0 (inclus) et 1 (exclu) — algorithme mulberry32. */
export function rnd(r: Rng): number {
  r.s = (r.s + 0x6d2b79f5) | 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rint = (r: Rng, min: number, max: number): number =>
  min + Math.floor(rnd(r) * (max - min + 1));

export const pick = <T>(r: Rng, arr: readonly T[]): T => arr[Math.floor(rnd(r) * arr.length)];

/** Loi normale approchée (moyenne 0, écart-type 1). */
export const gauss = (r: Rng): number => (rnd(r) + rnd(r) + rnd(r) + rnd(r) - 2) * 1.732;

export function shuffle<T>(r: Rng, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd(r) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Tire un indice selon des poids. */
export function weighted(r: Rng, weights: readonly number[]): number {
  let total = 0;
  for (const w of weights) total += w;
  let x = rnd(r) * total;
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i];
    if (x < 0) return i;
  }
  return weights.length - 1;
}

/** Fabrique une graine à partir de plusieurs nombres. */
export function hashSeed(...nums: number[]): number {
  let h = 0x811c9dc5;
  for (const n of nums) {
    h ^= n | 0;
    h = Math.imul(h, 0x01000193);
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h | 0;
}
