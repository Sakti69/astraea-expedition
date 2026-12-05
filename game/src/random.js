// A tiny deterministic generator: the same seed always gives the same sequence, so the
// starfield, the craters and every seeded mark stay put between frames and between runs.
export function createRandom(seed) {
  let value = seed >>> 0;
  return function random() {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
