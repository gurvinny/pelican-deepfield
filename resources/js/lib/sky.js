/* Geometry for the Observatory sky: a radar-style star chart behind the panel.
   Kept free of the DOM so it can be tested.

   The chart is centred on the viewport: concentric rings and twelve radials,
   drawn faintly, turning slowly about the centre. The stars turn about the
   same centre a little faster than the grid, so the sky drifts across its
   own chart. Angles come from the wall clock, so the sky keeps its place
   across navigations and reloads. */

/* Stars in the pool, per density, on a wide screen. Stars are spread over a
   disc that reaches past the corners, so fewer are on screen at once. */
export const DENSITY = Object.freeze({ off: 0, low: 280, medium: 560, high: 840 });

/* Below this width the pool and the ring spacing both shrink. */
export const NARROW = 600;

/* Radians per second for the grid. About 2px/s at mid-screen: seen if you
   watch, not while you read. */
export const ROTATION = 0.0016;

/* Stars turn this much faster than the grid. */
export const STAR_SPEED = 1.35;

/* Share of stars that are "catalogued": marked with a faint ring. */
export const CATALOGUED_SHARE = 0.04;

/* Radials around the chart. */
export const SPOKES = 12;

/* Stars in the pool for a density and viewport width. */
export function starCount(density, width) {
    const base = DENSITY[density] ?? DENSITY.medium;
    if (!base || width <= 0) return 0;
    return width < NARROW ? Math.round(base * (320 / 560)) : base;
}

/* Deterministic PRNG so the sky does not reshuffle on every navigation. */
export function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/* Stars as fractions of the viewport's half-diagonal, uniform over the disc
   (sqrt of the radius), so they never bunch at the centre. */
export function makeStars(count, rng) {
    const stars = [];
    for (let i = 0; i < count; i++) {
        stars.push({
            r: Math.sqrt(rng()) * 0.76,
            a: rng() * Math.PI * 2,
            size: 0.35 + rng() * 0.8,
            opacity: 0.18 + rng() * 0.48,
            phase: rng() * Math.PI * 2,
            ring: rng() < CATALOGUED_SHARE,
        });
    }
    return stars;
}

/* Grid angle at a wall-clock time, in radians. */
export function rotationAt(ms) {
    return ((ms / 1000) * ROTATION) % (Math.PI * 2);
}

/* Screen position of a star with the grid at angle `rot`. */
export function place(s, width, height, rot) {
    const radius = Math.hypot(width, height);
    const a = s.a + rot * STAR_SPEED;
    const r = s.r * radius;
    return { x: width / 2 + Math.cos(a) * r, y: height / 2 + Math.sin(a) * r };
}

/* The chart: rings every `step` px out past the corners (every second ring
   brighter), and SPOKES radials (every third brighter). Ring spacing is wide
   on purpose so the wheel reads as a hint, not a target. */
export function chart(width, height) {
    const step = width < NARROW ? 280 : 420;
    const reach = Math.hypot(width, height);
    const rings = [];
    for (let r = step, i = 1; r < reach; r += step, i++) rings.push({ r, major: i % 2 === 0 });
    const spokes = [];
    for (let i = 0; i < SPOKES; i++) spokes.push({ a: (i * Math.PI * 2) / SPOKES, major: i % 3 === 0 });
    return { cx: width / 2, cy: height / 2, step, reach, rings, spokes };
}

/* Brightness factor in [0.7, 1]: a gentle shimmer, never fully off. */
export function twinkle(s, ms) {
    return 0.85 + 0.15 * Math.sin(ms / 2300 + s.phase);
}

/* Shooting stars: short, faint, all falling the same way. The first comes
   a few seconds in, then one every 10 to 22 seconds. */
export const FIRST_METEOR_MS = 7000;
export const METEOR_MS = 1300;

export function nextMeteorDelay(rng) {
    return 10000 + rng() * 12000;
}

export function makeMeteor(width, height, rng, now) {
    return {
        x: width * (0.1 + rng() * 0.7),
        y: height * (0.06 + rng() * 0.5),
        length: 65 + rng() * 45,
        start: now,
    };
}

/* Head, tail and brightness at `now`, or null once it has burnt out. */
export function meteorAt(m, now) {
    const p = (now - m.start) / METEOR_MS;
    if (p < 0 || p >= 1) return null;
    const x = m.x + p * 170;
    const y = m.y + p * 95;
    return { x, y, tx: x - m.length, ty: y - m.length * 0.56, alpha: Math.sin(p * Math.PI) * 0.32 };
}
