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

/* Aurora drift: the path the CSS keyframes took (95 s, ease-in-out each way,
   back and forth), as a transform set on a timer. A CSS animation makes the
   browser draw every frame, re-blurring every glass pane above the aurora;
   stepping it a few times a second looks the same and costs a fraction. */
export const AURORA_MS = 95000;
export const SKY_STEP_MS = 500;
const AURORA = [
    { at: 0, x: -5, y: -4, r: -8, s: 1 },
    { at: 0.45, x: 4, y: 6, r: 5, s: 1.06 },
    { at: 1, x: 7, y: -3, r: 15, s: 1.1 },
];
const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
const round = (v) => Math.round(v * 1e4) / 1e4;
export function auroraAt(ms) {
    const p = (((ms % (2 * AURORA_MS)) + 2 * AURORA_MS) % (2 * AURORA_MS)) / AURORA_MS;
    const f = p <= 1 ? p : 2 - p;
    const i = f < AURORA[1].at ? 0 : 1;
    const a = AURORA[i], b = AURORA[i + 1];
    const t = ease((f - a.at) / (b.at - a.at));
    const v = (k) => round(a[k] + (b[k] - a[k]) * t);
    return `translate(${v('x')}%, ${v('y')}%) rotate(${v('r')}deg) scale(${v('s')})`;
}

/* The stars and the aurora move together, once per SKY_STEP_MS: every glass
   pane is blurred again on each redraw under it, so two clocks cost twice.
   30 fps only while a meteor crosses. */
export function skyFrameMs(meteor) {
    return meteor ? 1000 / 30 : SKY_STEP_MS;
}

/* The aurora's five glows, as fractions of the layer: the same ellipses as the
   CSS gradients on #df-aurora, which stay as the look until the script runs.
   `hue` picks --df-aurora-N, `fade` is where the glow reaches nothing. */
export const GLOWS = [
    { hue: 2, x: 0.83, y: 0.21, rx: 0.34, ry: 0.42, a: 0.26, fade: 0.72 },
    { hue: 1, x: 0.18, y: 0.63, rx: 0.35, ry: 0.30, a: 0.23, fade: 0.72 },
    { hue: 3, x: 0.80, y: 0.86, rx: 0.29, ry: 0.40, a: 0.18, fade: 0.75 },
    { hue: 4, x: 0.24, y: 0.95, rx: 0.35, ry: 0.25, a: 0.11, fade: 0.75 },
    { hue: 5, x: 0.55, y: 0.15, rx: 0.38, ry: 0.15, a: 0.065, fade: 0.75 },
];

/* Soft glows need few pixels: the layer is drawn small and scaled up by the
   compositor. At full size it held over twice the screen in graphics memory. */
export const SOFT_SCALE = 1 / 6;
export function softSize(w, h) {
    return { w: Math.max(1, Math.round(w * SOFT_SCALE)), h: Math.max(1, Math.round(h * SOFT_SCALE)) };
}
