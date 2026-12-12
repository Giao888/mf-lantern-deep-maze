// Deterministic seeded randomness: the same seed always carves the
// same descent, which is what makes screenshot staging and fair
// replays possible. A tiny mulberry32 generator is plenty here.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Integer in [0, n).
export function randInt(rng, n) {
  return Math.floor(rng() * n);
}

// Pick one element, or undefined for an empty list.
export function pick(rng, list) {
  return list.length ? list[randInt(rng, list.length)] : undefined;
}

// In-place Fisher–Yates shuffle driven by the seeded rng.
export function shuffle(rng, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

// A fresh seed for a normal (non-staged) run, from the clock.
export function freshSeed() {
  return (Date.now() % 2147483647) + 1;
}
