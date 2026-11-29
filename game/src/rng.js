// Seeded random numbers, so a screenshot scene always builds the same way.
// Mulberry32: small, fast, and good enough for scatter, speckle and scene layout.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a value in [min, max) from a seeded random function. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one item from an array with a seeded random function. */
export function pick(random, items) {
  return items[Math.floor(random() * items.length)];
}
