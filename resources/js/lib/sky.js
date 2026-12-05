/* Geometry for the Observatory sky: a star chart drawn behind the panel.
   Kept free of the DOM so it can be tested.

   The chart turns slowly about a pole below the bottom edge, the way the
   night sky turns about the celestial pole. Its angle comes from the wall
   clock, so the sky keeps its place across navigations and reloads. */

export const DENSITY = Object.freeze({ off: 0, low: 160, medium: 320, high: 560 });

/* Radians per second. About 2px/s at mid-screen: seen if you watch, not
   while you read. */
export const ROTATION = 0.0016;

/* Visible stars scaled to the viewport so a phone and a 4K screen carry the
   same sky, capped so a huge canvas cannot cost more than 'high'. */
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

/* The sector of sky that can rotate into view: an annulus about the pole,
   wide enough that a star wrapping from one side to the other does so off
   screen. */
export function skyFrame(width, height) {
    const pole = { x: width * 0.5, y: height * 1.55 };
    const margin = 40;
    const rIn = Math.max(0, pole.y - height - margin);
    const rOut = Math.hypot(width / 2, pole.y) + margin;
    const span = Math.atan2(width / 2, pole.y - height) + 0.14;
    return { width, height, pole, rIn, rOut, span };
}

/* A few per cent of stars are "catalogued": brighter, ringed on the chart. */
export const CATALOGUED_SHARE = 0.04;
/* Share of extra stars laid along a faint band, a hint of the galaxy. */
export const BAND_SHARE = 0.45;

function star(theta, r, rng, band) {
    const mag = band ? rng() * 0.45 : rng();
    return {
        theta,
        r,
        size: 0.3 + mag * mag * 1.3,
        a: band ? 0.18 + mag * 0.4 : 0.22 + mag * 0.7,
        phase: rng() * Math.PI * 2,
        speed: 0.4 + rng() * 0.9,
        catalogued: !band && mag > 0.6 && rng() < CATALOGUED_SHARE * 2.5,
    };
}

/* `count` is the number meant to be on screen at once; the sector is larger
   than the screen, so more are made and the rest wait out of view. */
export function makeStars(count, frame, rng) {
    if (count <= 0) return [];
    const { rIn, rOut, span, width, height, pole } = frame;
    const sector = span * (rOut * rOut - rIn * rIn);
    const total = Math.round(count * Math.min(4, sector / (width * height)));
    const stars = [];
    for (let i = 0; i < total; i++) {
        const r = Math.sqrt(rIn * rIn + rng() * (rOut * rOut - rIn * rIn));
        stars.push(star((rng() * 2 - 1) * span, r, rng, false));
    }
    // The band: a soft diagonal drift of faint stars, placed on screen at
    // angle zero and carried round with the rest.
    const bandTotal = Math.round(total * BAND_SHARE);
    const ax = -0.1 * width, ay = 0.8 * height, bx = 1.1 * width, by = 0.1 * height;
    const len = Math.hypot(bx - ax, by - ay);
    const nx = -(by - ay) / len, ny = (bx - ax) / len;
    for (let i = 0; i < bandTotal; i++) {
        const t = rng();
        // Box-Muller: most stars near the spine, a few strays.
        const g = Math.sqrt(-2 * Math.log(rng() || 1e-9)) * Math.cos(2 * Math.PI * rng());
        const off = g * height * 0.07;
        const x = ax + (bx - ax) * t + nx * off;
        const y = ay + (by - ay) * t + ny * off;
        const dx = x - pole.x, dy = pole.y - y;
        stars.push(star(Math.atan2(dx, dy), Math.hypot(dx, dy), rng, true));
    }
    return stars;
}

/* Chart angle at a wall-clock time, in radians. */
export function rotationAt(ms) {
    return ((ms / 1000) * ROTATION) % (Math.PI * 2);
}

/* Wrap an angle into [-span, span). */
export function wrapAngle(theta, span) {
    const w = 2 * span;
    return ((((theta + span) % w) + w) % w) - span;
}

/* Screen position of a star at chart angle `rot`. */
export function place(s, frame, rot) {
    const t = wrapAngle(s.theta + rot, frame.span);
    return { x: frame.pole.x + Math.sin(t) * s.r, y: frame.pole.y - Math.cos(t) * s.r };
}

/* The chart: declination arcs (concentric, so rotation does not move them)
   and right-ascension spokes every 10 degrees, which turn with the sky. */
export function graticule(frame, rot = 0) {
    const { pole, height, span } = frame;
    const reach = frame.rOut + 200;
    const inner = Math.max(0, pole.y - height - 80);
    const arcs = [];
    const step = Math.max(80, Math.round(height / 7.5));
    let i = 0;
    for (let r = inner + step; r <= pole.y + step; r += step, i++) arcs.push({ r, major: i % 3 === 0 });
    const spokes = [];
    for (let deg = 0; deg < 360; deg += 10) {
        const t = wrapAngle((deg * Math.PI) / 180 + rot, Math.PI);
        if (Math.abs(t) > span) continue;
        spokes.push({
            x1: pole.x + Math.sin(t) * inner, y1: pole.y - Math.cos(t) * inner,
            x2: pole.x + Math.sin(t) * reach, y2: pole.y - Math.cos(t) * reach,
            major: deg % 30 === 0,
        });
    }
    return { pole, arcs, spokes };
}

/* Twinkle in [0.55, 1]: never fully off, so the chart does not flicker. */
export function twinkle(s, ms) {
    return 0.775 + 0.225 * Math.sin((ms / 1000) * s.speed + s.phase);
}

/* Shooting stars: rare, short, and all falling the same way, the way a
   shower shares a radiant. */
export function nextMeteorDelay(rng) {
    return 7000 + rng() * 9000;
}

export function makeMeteor(width, height, rng, now) {
    const angle = (28 + rng() * 14) * (Math.PI / 180);
    const travel = 260 + rng() * 220;
    return {
        x: width * (0.1 + rng() * 0.7),
        y: height * (0.02 + rng() * 0.4),
        dx: Math.cos(angle) * travel,
        dy: Math.sin(angle) * travel,
        tail: 0.32 + rng() * 0.12,
        start: now,
        dur: 650 + rng() * 450,
    };
}

/* Head position and brightness, or null once it has burnt out. */
export function meteorAt(m, now) {
    const p = (now - m.start) / m.dur;
    if (p < 0 || p >= 1) return null;
    const ease = 1 - (1 - p) * (1 - p);
    return {
        x: m.x + m.dx * ease,
        y: m.y + m.dy * ease,
        tx: m.x + m.dx * Math.max(0, ease - m.tail),
        ty: m.y + m.dy * Math.max(0, ease - m.tail),
        alpha: Math.sin(p * Math.PI),
    };
}

/* A satellite: one dim steady point crossing slowly, now and then. */
export function nextSatelliteDelay(rng) {
    return 35000 + rng() * 50000;
}

export function makeSatellite(width, height, rng, now) {
    const leftToRight = rng() < 0.5;
    const y0 = height * (0.05 + rng() * 0.5);
    const y1 = y0 + height * (rng() * 0.3 - 0.1);
    const x0 = leftToRight ? -10 : width + 10;
    const x1 = leftToRight ? width + 10 : -10;
    const speed = 22 + rng() * 14; // px/s
    return { x0, y0, x1, y1, start: now, dur: (Math.hypot(x1 - x0, y1 - y0) / speed) * 1000 };
}

export function satelliteAt(s, now) {
    const p = (now - s.start) / s.dur;
    if (p < 0 || p >= 1) return null;
    return {
        x: s.x0 + (s.x1 - s.x0) * p,
        y: s.y0 + (s.y1 - s.y0) * p,
        alpha: Math.min(1, p * 12, (1 - p) * 12),
    };
}
