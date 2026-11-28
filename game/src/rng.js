// A tiny deterministic random source for Lullock: the night sky is laid out
// once from a fixed seed, so every load (and every screenshot) shows the
// same stars in the same places. Mulberry32 is small, fast and good enough
// for placing dots; nothing here needs cryptographic randomness.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, low, high) {
  return low + (high - low) * rng();
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
