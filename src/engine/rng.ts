// Small deterministic RNG + helpers. Seeds come from crypto so nobody can predict a roll.

export type Rng = () => number;

export function makeSeed(): string {
  const a = new Uint32Array(4);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, (x) => x.toString(36)).join('');
}

function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return h >>> 0;
}

export function rngFrom(seed: string = makeSeed()): Rng {
  let a = hashSeed(seed);
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: Rng, arr: T[]): T {
  if (!arr.length) throw new Error('Nothing left to choose from');
  return arr[Math.floor(rng() * arr.length)];
}

export function shuffle<T>(rng: Rng, arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function shortCode(len = 6, rng: Rng = rngFrom()): string {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHA[Math.floor(rng() * ALPHA.length)];
  return s;
}

export function uid(prefix = ''): string {
  return prefix + makeSeed().slice(0, 12);
}
