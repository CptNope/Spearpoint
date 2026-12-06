// The simulation's random numbers (ADR 0037). Everything that changes the outcome of a match draws from this seeded
// generator, so the same seed and the same inputs play out the same way. Purely visual randomness (smoke, sparks,
// death poses, muzzle flash spin) keeps using Math.random, so drawing more or fewer frames can't shift the match.
// sfc32: small, fast, good statistical quality, and its whole state is four 32-bit numbers (easy to save)
let a = 0, b = 0, c = 0, d = 0, seed = 0;
export function seedRng(s) {
  seed = s >>> 0;
  a = 0x9e3779b9; b = 0x243f6a88; c = 0xb7e15162; d = seed;
  for (let i = 0; i < 15; i++) R();   // mix the seed in
}
export const rngSeed = () => seed;
export const rngState = () => [a, b, c, d];
export function setRngState(s) { [a, b, c, d] = s; }
export function R() {
  a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
  let t = (a + b) | 0;
  a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11);
  d = (d + 1) | 0; t = (t + d) | 0; c = (c + t) | 0;
  return (t >>> 0) / 4294967296;
}
export const rr = (lo, hi) => lo + R() * (hi - lo);
seedRng(1);
