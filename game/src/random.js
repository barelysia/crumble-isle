// A small seeded random source (mulberry32) plus the smooth noise the island's outline and its
// surface roll are built from. The same seed always grows the same island, which keeps the
// staged screenshot scenes repeatable tooling: `chance` and `pick` keep the generators readable,
// and `hash3` gives the mesher a stable, seedless speckle for a block's corners.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random float in [min, max). */
export function between(random, min, max) {
  return min + random() * (max - min);
}

/** A random integer in [min, max]. */
export function intBetween(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/**
 * True with probability p. Callers use it for the branching decisions that shape the island — a
 * tree here, a slate step there — so a seed has to funnel it exactly the same way every run.
 */
export function chance(random, p) {
  return random() < p;
}

/** One element of a non-empty array, chosen with the seeded source. */
export function pick(random, values) {
  return values[Math.min(values.length - 1, Math.floor(random() * values.length))];
}

/**
 * A stable 0..1 hash of three integers and a salt, with no random source: the same cell corner
 * always gets the same speckle, whichever seed grew the island. The salt keeps two passes over the
 * same cell — the mesher's shade and a crack pattern — from drawing the same number.
 */
export function hash3(x, y, z, salt = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647) ^ Math.imul(salt | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth 2D value noise in [-1, 1], cheap enough to call per column at generation time. */
export function createNoise2D(random) {
  const perm = new Uint8Array(512);
  for (let i = 0; i < 256; i += 1) perm[i] = i;
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const temp = perm[i];
    perm[i] = perm[j];
    perm[j] = temp;
  }
  for (let i = 0; i < 256; i += 1) perm[i + 256] = perm[i];

  const lattice = () => random() * 2 - 1;
  const values = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) values[i] = lattice();

  const fade = (t) => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;

  return function noise(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = fade(x - xi);
    const yf = fade(y - yi);
    const a = values[perm[(xi & 255) + perm[yi & 255]]];
    const b = values[perm[((xi + 1) & 255) + perm[yi & 255]]];
    const c = values[perm[(xi & 255) + perm[(yi + 1) & 255]]];
    const d = values[perm[((xi + 1) & 255) + perm[(yi + 1) & 255]]];
    return lerp(lerp(a, b, xf), lerp(c, d, yf), yf);
  };
}
