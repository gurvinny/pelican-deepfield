/* Geometry for the Observatory sky: a star chart drawn behind the panel.
   Kept free of the DOM so it can be tested. */

export const DENSITY = Object.freeze({ off: 0, low: 70, medium: 140, high: 260 });

/* Stars per megapixel-ish: scaled to the viewport so a phone and a 4K screen
   carry the same sky, capped so a huge canvas cannot cost more than 'high'. */
export function starCount(density, width, height) {
    const base = DENSITY[density] ?? DENSITY.medium;
    if (!base || width <= 0 || height <= 0) return 0;
    const scale = Math.min(1.6, Math.max(0.35, (width * height) / (1440 * 900)));
    return Math.round(base * scale);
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

/* A few per cent of stars are "catalogued": brighter, ringed on the chart. */
export const CATALOGUED_SHARE = 0.05;

export function makeStars(count, width, height, rng) {
    const stars = [];
    for (let i = 0; i < count; i++) {
        const mag = rng();
        stars.push({
            x: rng() * width,
            y: rng() * height,
            r: 0.35 + mag * mag * 1.25,
            a: 0.25 + mag * 0.65,
            phase: rng() * Math.PI * 2,
            speed: 0.4 + rng() * 0.9,
            catalogued: rng() < CATALOGUED_SHARE,
        });
    }
    return stars;
}

/* The chart: declination arcs and right-ascension spokes around a pole below
   the bottom edge, so the grid curves gently across the screen. */
export function graticule(width, height) {
    const pole = { x: width * 0.5, y: height * 1.55 };
    const reach = Math.hypot(width, height) * 1.3;
    const arcs = [];
    const step = Math.max(80, Math.round(height / 7.5));
    const inner = Math.max(0, pole.y - height - step);
    let i = 0;
    for (let r = inner + step; r <= pole.y + step; r += step, i++) arcs.push({ r, major: i % 3 === 0 });
    const spokes = [];
    for (let deg = -60; deg <= 60; deg += 10) {
        const t = (deg * Math.PI) / 180;
        spokes.push({
            x1: pole.x + Math.sin(t) * inner, y1: pole.y - Math.cos(t) * inner,
            x2: pole.x + Math.sin(t) * reach, y2: pole.y - Math.cos(t) * reach,
            major: deg % 30 === 0,
        });
    }
    return { pole, arcs, spokes };
}

/* Twinkle in [0.55, 1]: never fully off, so the chart does not flicker. */
export function twinkle(star, ms) {
    return 0.775 + 0.225 * Math.sin((ms / 1000) * star.speed + star.phase);
}
