/*
 * Deepfield body module: the Observatory sky and small panel extras.
 *
 * Two canvases from the theme's body hook: #df-nebula holds the optional haze
 * and is redrawn only on resize or mode change; #df-starfield holds the chart
 * and its stars, turning slowly about a pole below the screen at ~30 fps, with
 * a shooting star every several seconds and a satellite now and then (dark
 * mode only: in light mode they read as rendering faults). Paused while the
 * tab is hidden, frozen when motion is reduced.
 */
import { parseSettings, motionAllowed, withSuffix } from './lib/settings.js';
import {
    starCount, makeStars, skyFrame, graticule, twinkle, mulberry32, place, rotationAt,
    nextMeteorDelay, makeMeteor, meteorAt, nextSatelliteDelay, makeSatellite, satelliteAt,
} from './lib/sky.js';
import { stateOf } from './lib/consolelog.js';
import { parseReading, level, pushSample, approach, GAUGE_START, gaugeAngle, streamPoints } from './lib/telemetry.js';

const HAZE = { violet: '124,58,237', teal: '20,184,166', rose: '225,29,72' };
const FRAME_MS = 1000 / 30;

const sky = {
    stars: [], raf: 0, last: 0, w: 0, h: 0, dpr: 1, frame: null, haze: null, stage: null, settings: null,
    meteors: [], nextMeteor: 0, satellite: null, nextSatellite: 0, rng: Math.random, colours: null,
};

const isDark = () => document.documentElement.classList.contains('dark');
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const still = () => !motionAllowed(sky.settings, matchMedia('(prefers-reduced-motion: reduce)').matches);

function fit(canvas) {
    sky.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(sky.w * sky.dpr);
    canvas.height = Math.floor(sky.h * sky.dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(sky.dpr, 0, 0, sky.dpr, 0, 0);
    return ctx;
}

/* Aurora: a few soft curtains of colour held to the edges, never behind the
   content column. Colours from --df-aurora-1..5 (rgb triplets), strength
   from --df-aurora-alpha; the canvas itself drifts slowly in CSS. */
function drawAurora(ctx) {
    const alpha = parseFloat(css('--df-aurora-alpha')) || 0;
    if (!alpha) return;
    const c = [1, 2, 3, 4, 5].map((i) => css(`--df-aurora-${i}`));
    const { w, h } = sky;
    const big = Math.max(w, h);
    // [x, y, radius, colour, strength, squash]. Overlapping curtains of
    // different hues blend into one gradient at each edge.
    const blobs = [
        // Top-right corner: violet into azure, magenta at the tip, a thin
        // green ribbon along the very top.
        [w * 1.04, -h * 0.1, big * 0.58, c[1], 1, 0.42],
        [w * 0.84, -h * 0.05, big * 0.38, c[0], 0.8, 0.46],
        [w * 0.62, -h * 0.07, big * 0.28, c[2], 0.75, 0.4],
        [w * 0.92, -h * 0.12, big * 0.3, c[4], 0.35, 0.22],
        // Left edge, low: azure rising into violet, rose at the foot.
        [-w * 0.08, h * 0.84, big * 0.46, c[0], 0.85, 0.62],
        [-w * 0.04, h * 0.58, big * 0.3, c[1], 0.7, 0.7],
        [w * 0.06, h * 1.06, big * 0.26, c[3], 0.5, 0.5],
        // Bottom-right: magenta and rose.
        [w * 0.98, h * 1.08, big * 0.36, c[2], 0.75, 0.5],
        [w * 0.78, h * 1.1, big * 0.24, c[3], 0.55, 0.45],
    ];
    for (const [x, y, r, rgb, k, squash] of blobs) {
        if (!rgb) continue;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, squash);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, `rgb(${rgb} / ${(alpha * k).toFixed(3)})`);
        g.addColorStop(0.45, `rgb(${rgb} / ${(alpha * k * 0.4).toFixed(3)})`);
        g.addColorStop(1, `rgb(${rgb} / 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(-r, -r, r * 2, r * 2);
        ctx.restore();
    }
}

function drawHaze() {
    const ctx = sky.haze;
    if (!ctx) return;
    ctx.clearRect(0, 0, sky.w, sky.h);
    drawAurora(ctx);
    if (!sky.settings.nebula_enabled) return;
    const rgb = HAZE[sky.settings.nebula_hue] || HAZE.violet;
    const g = ctx.createRadialGradient(sky.w * 0.25, sky.h * 0.2, 0, sky.w * 0.25, sky.h * 0.2, Math.max(sky.w, sky.h) * 0.7);
    g.addColorStop(0, `rgba(${rgb},${isDark() ? 0.12 : 0.06})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, sky.w, sky.h);
}

function drawChart(ctx, rot) {
    const { pole, arcs, spokes } = graticule(sky.frame, rot);
    const { minor, major } = sky.colours;
    ctx.lineWidth = 1;
    for (const a of arcs) {
        ctx.strokeStyle = a.major ? major : minor;
        ctx.beginPath();
        ctx.arc(pole.x, pole.y, a.r, Math.PI, 2 * Math.PI);
        ctx.stroke();
    }
    for (const s of spokes) {
        ctx.strokeStyle = s.major ? major : minor;
        ctx.beginPath();
        ctx.moveTo(s.x1, s.y1);
        ctx.lineTo(s.x2, s.y2);
        ctx.stroke();
    }
}

function drawTransients(ctx, now) {
    const { star } = sky.colours;
    if (now >= sky.nextMeteor) {
        sky.meteors.push(makeMeteor(sky.w, sky.h, sky.rng, now));
        sky.nextMeteor = now + nextMeteorDelay(sky.rng);
    }
    sky.meteors = sky.meteors.filter((m) => {
        const p = meteorAt(m, now);
        if (!p) return false;
        const g = ctx.createLinearGradient(p.tx, p.ty, p.x, p.y);
        g.addColorStop(0, `rgb(${star} / 0)`);
        g.addColorStop(1, `rgb(${star} / ${(p.alpha * 0.85).toFixed(3)})`);
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.tx, p.ty);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.fillStyle = `rgb(${star} / ${p.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
        ctx.fill();
        return true;
    });

    if (!sky.satellite && now >= sky.nextSatellite) sky.satellite = makeSatellite(sky.w, sky.h, sky.rng, now);
    if (sky.satellite) {
        const p = satelliteAt(sky.satellite, now);
        if (!p) {
            sky.satellite = null;
            sky.nextSatellite = now + nextSatelliteDelay(sky.rng);
        } else {
            ctx.fillStyle = `rgb(${star} / ${(p.alpha * 0.55).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 1, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

function draw(now) {
    const ctx = sky.stage;
    if (!ctx) return;
    ctx.clearRect(0, 0, sky.w, sky.h);
    const frozen = still();
    const rot = rotationAt(Date.now());
    drawChart(ctx, rot);
    const { star, ring } = sky.colours;
    for (const s of sky.stars) {
        const { x, y } = place(s, sky.frame, rot);
        if (x < -8 || y < -8 || x > sky.w + 8 || y > sky.h + 8) continue;
        const a = s.a * (frozen ? 1 : twinkle(s, now));
        ctx.fillStyle = `rgb(${star} / ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, s.catalogued ? s.size + 0.5 : s.size, 0, Math.PI * 2);
        ctx.fill();
        if (s.catalogued) {
            ctx.strokeStyle = ring;
            ctx.globalAlpha = 0.4;
            ctx.beginPath();
            ctx.arc(x, y, 6, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }
    if (!frozen && isDark()) drawTransients(ctx, now);
}

function loop(ms) {
    sky.raf = requestAnimationFrame(loop);
    if (ms - sky.last < FRAME_MS) return;
    sky.last = ms;
    draw(ms);
}

function stop() {
    if (sky.raf) cancelAnimationFrame(sky.raf);
    sky.raf = 0;
}

function build() {
    stop();
    const haze = document.getElementById('df-nebula');
    const stage = document.getElementById('df-starfield');
    if (!haze || !stage) return;
    sky.settings = parseSettings(document.querySelector('meta[name="df-settings"]')?.content);
    sky.w = window.innerWidth;
    sky.h = window.innerHeight;
    sky.haze = fit(haze);
    sky.stage = fit(stage);
    sky.frame = skyFrame(sky.w, sky.h);
    sky.colours = {
        minor: css('--df-sky-grid'),
        major: css('--df-sky-major'),
        star: css('--df-sky-star') || '226 233 255',
        ring: css('--df-sky-ring') || '#4fd8ff',
    };
    // Seeded from the viewport so the same screen keeps the same sky.
    sky.stars = makeStars(starCount(sky.settings.star_density, sky.w, sky.h), sky.frame, mulberry32(sky.w * 7919 + sky.h));
    const now = performance.now();
    sky.meteors = [];
    sky.satellite = null;
    sky.nextMeteor = now + 2500 + Math.random() * 4000;
    sky.nextSatellite = now + nextSatelliteDelay(sky.rng) * 0.4;
    drawHaze();
    draw(now);
    if (!still() && !document.hidden) sky.raf = requestAnimationFrame(loop);
}

let resizeTimer;
window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        // The terminal refit below emits synthetic resizes; skip those.
        if (window.innerWidth !== sky.w || window.innerHeight !== sky.h) build();
    }, 150);
}, { passive: true });
document.addEventListener('visibilitychange', () => (document.hidden ? stop() : build()));
document.addEventListener('livewire:navigated', build);

// The theme switcher flips .dark without navigating; repaint only on a real flip.
let wasDark = isDark();
new MutationObserver(() => {
    if (isDark() === wasDark) return;
    wasDark = isDark();
    build();
}).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

/* ---- Fleet summary (server list hero) ------------------------------
 * The theme's hook puts an empty #df-fleet on the server list; this counts the
 * cards by the state class on Pelican's status strip. Cards poll on their own,
 * so one observer on the table keeps the numbers live. */
const FLEET_STATES = { success: 'online', warning: 'busy', info: 'busy', primary: 'busy', danger: 'offline', gray: 'offline' };

function fleet() {
    const el = document.getElementById('df-fleet');
    if (!el) return;
    const count = () => {
        const tally = { online: 0, busy: 0, offline: 0 };
        let total = 0;
        document.querySelectorAll('.fi-ta-record .relative.cursor-pointer > .fi-color').forEach((strip) => {
            const cls = [...strip.classList].find((c) => c.startsWith('fi-color-'));
            const bucket = FLEET_STATES[cls?.slice(9)] || 'offline';
            tally[bucket]++;
            total++;
        });
        el.hidden = total === 0;
        el.dataset.state = tally.online === total ? 'all' : tally.online ? 'some' : 'none';
        for (const k of ['online', 'busy', 'offline']) {
            const n = el.querySelector(`[data-df-n="${k}"]`);
            if (n) n.textContent = String(tally[k]);
        }
        const t = el.querySelector('[data-df-n="total"]');
        if (t) t.textContent = String(total);
        el.querySelector('[data-df-word="one"]')?.toggleAttribute('hidden', total !== 1);
        el.querySelector('[data-df-word="many"]')?.toggleAttribute('hidden', total === 1);
    };
    count();
    if (el.__dfObserved) return;
    el.__dfObserved = true;
    let pending = 0;
    new MutationObserver(() => {
        if (pending) return;
        pending = requestAnimationFrame(() => { pending = 0; count(); });
    }).observe(el.closest('.fi-page') || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}

/* ---- Server cards: reflection under the pointer ----------------------
 * One delegated listener, so it survives Livewire re-rendering the list.
 * Writes the pointer's position inside the card's glass into --df-mx/--df-my
 * once per frame; the CSS draws the light there. */
const CARD_GLASS = '.fi-ta-record .relative.cursor-pointer > .flex-1';
let glassPending = null;
document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const pane = e.target instanceof Element ? e.target.closest(CARD_GLASS) : null;
    if (!pane) return;
    const first = !glassPending;
    glassPending = { pane, x: e.clientX, y: e.clientY };
    if (!first) return;
    requestAnimationFrame(() => {
        const { pane: p, x, y } = glassPending;
        glassPending = null;
        const r = p.getBoundingClientRect();
        p.style.setProperty('--df-mx', `${(x - r.left).toFixed(0)}px`);
        p.style.setProperty('--df-my', `${(y - r.top).toFixed(0)}px`);
    });
}, { passive: true });

/* ---- Live telemetry (server console) --------------------------------
 * Beside the console: three ring gauges (CPU, memory, disk) that glide to
 * each new reading, over a streaming chart of CPU and memory for the last
 * two minutes that scrolls continuously. Readings come from the stat spans
 * Pelican's console script keeps current (#server-stat-*), sampled once a
 * second. With motion reduced it redraws once per sample instead. */
const tele = {
    el: null, canvas: null, ctx: null, raf: 0, last: 0, read: 0, w: 0, h: 0, dpr: 1, poll: 0,
    shown: { cpu: null, memory: null, disk: null },
    target: { cpu: null, memory: null, disk: null },
    readings: {}, history: { cpu: [], memory: [] }, state: null,
};
const WINDOW_MS = 120000;
const GAUGES = [['cpu', 'CPU'], ['memory', 'Memory'], ['disk', 'Disk']];
const LEVEL_VAR = { ok: '--df-ok', warn: '--df-warn', bad: '--df-bad', idle: '--df-ink-3' };

/* Anything above the deck that changes height after the fill was measured
   (a connection banner, a wrapping header) moves the deck's top edge: refit
   when it does. Checked once a second with the readings. */
function recheckDeck() {
    const pc = tele.el?.parentElement;
    if (!pc || !matchMedia('(min-width: 1280px)').matches) return;
    const at = `${Math.round(pc.getBoundingClientRect().top + window.scrollY)}:${window.innerHeight}`;
    if (at === tele.deckAt) return;
    fillDeck();
    fitTele();
}

function sample(now) {
    recheckDeck();
    const text = (id) => document.getElementById(id)?.textContent ?? '';
    for (const [key] of GAUGES) {
        const r = parseReading(text(`server-stat-${key}`));
        tele.readings[key] = r;
        tele.target[key] = r.fraction;
    }
    const wall = Date.now();
    pushSample(tele.history.cpu, wall, tele.target.cpu, WINDOW_MS);
    pushSample(tele.history.memory, wall, tele.target.memory, WINDOW_MS);
    document.querySelector('.console-wrapper > .df-term-bar')?.__dfUpdate?.();
    const status = text('server-stat-status').trim();
    tele.state = stateOf(status) || null;
    const label = tele.el?.querySelector('[data-df-tele-state]');
    if (label) {
        label.textContent = status || 'Standby';
        label.dataset.state = tele.state || 'idle';
    }
}

/* What the page lays out under an element: each ancestor's bottom padding
   and border, plus the siblings that sit below it (the footer). Free space a
   min-height layout leaves at the bottom is not counted, unlike scrollHeight,
   which includes it when the page is shorter than the window. */
function spaceBelow(el) {
    let below = 0;
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
        const cs = getComputedStyle(node);
        below += parseFloat(cs.marginBottom) || 0;
        const bottom = node.getBoundingClientRect().bottom;
        for (let sib = node.nextElementSibling; sib; sib = sib.nextElementSibling) {
            const ss = getComputedStyle(sib);
            if (ss.display === 'none' || ss.position === 'fixed' || ss.position === 'absolute') continue;
            const sr = sib.getBoundingClientRect();
            if (sr.top < bottom - 1) continue; // beside, not below (a sidebar)
            below += sr.height + (parseFloat(ss.marginTop) || 0) + (parseFloat(ss.marginBottom) || 0);
        }
        const parent = node.parentElement;
        if (parent) {
            const ps = getComputedStyle(parent);
            below += (parseFloat(ps.paddingBottom) || 0) + (parseFloat(ps.borderBottomWidth) || 0);
        }
    }
    return below;
}

/* The console deck (>=1280px) fills the window down to the footer, so a
   connected console never leaves an empty band under it. Measures what sits
   below the page content with the fill off, then sets the content's
   min-height to the rest of the window. */
function fillDeck() {
    const pc = tele.el?.parentElement;
    if (!pc) return;
    pc.style.removeProperty('--df-deck-fill');
    if (!matchMedia('(min-width: 1280px)').matches) return;
    const r = pc.getBoundingClientRect();
    tele.deckAt = `${Math.round(r.top + window.scrollY)}:${window.innerHeight}`;
    const fill = Math.floor(window.innerHeight - (r.top + window.scrollY) - spaceBelow(pc));
    if (fill > r.height) pc.style.setProperty('--df-deck-fill', `${fill}px`);
}

function fitTele() {
    const c = tele.canvas;
    tele.w = c.clientWidth;
    tele.dpr = Math.min(window.devicePixelRatio || 1, 2);
    // In the deck the pane is stretched by the grid and the canvas takes the
    // pane's spare height (CSS flex); elsewhere it keeps its own proportion.
    const deck = getComputedStyle(c).flexGrow === '1';
    tele.h = deck
        ? Math.max(260, Math.round(c.clientHeight))
        : Math.round(Math.min(340, Math.max(260, tele.w * 0.86)));
    if (!deck) c.style.height = `${tele.h}px`;
    else c.style.removeProperty('height');
    c.width = Math.floor(tele.w * tele.dpr);
    c.height = Math.floor(tele.h * tele.dpr);
    tele.ctx = c.getContext('2d');
    tele.ctx.setTransform(tele.dpr, 0, 0, tele.dpr, 0, 0);
}

const fmtPct = (f) => (f == null ? '—' : `${Math.round(f * 100)}`);

function drawGauge(ctx, cx, cy, r, key, name, mono, ui) {
    const f = tele.shown[key];
    const lv = level(f);
    const colour = css(LEVEL_VAR[lv]);
    const accent = css('--df-accent');
    ctx.lineCap = 'round';
    // Track.
    ctx.lineWidth = 7;
    ctx.strokeStyle = css('--df-glass-edge') || 'rgba(128,128,128,.2)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, GAUGE_START, gaugeAngle(1));
    ctx.stroke();
    // Value: accent into the level colour, with a soft glow in dark mode.
    if (f != null && f > 0.002) {
        const g = ctx.createLinearGradient(cx - r, cy + r, cx + r, cy - r);
        g.addColorStop(0, accent);
        g.addColorStop(1, colour);
        ctx.strokeStyle = g;
        if (isDark()) { ctx.shadowColor = colour; ctx.shadowBlur = 12; }
        ctx.beginPath();
        ctx.arc(cx, cy, r, GAUGE_START, gaugeAngle(f));
        ctx.stroke();
        ctx.shadowBlur = 0;
        // Head.
        const a = gaugeAngle(f);
        ctx.fillStyle = css('--df-ink');
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.2, 0, Math.PI * 2);
        ctx.fill();
    }
    // Scale ticks at 0/25/50/75/100.
    ctx.lineWidth = 1;
    ctx.strokeStyle = css('--df-ink-3');
    for (let i = 0; i <= 4; i++) {
        const a = gaugeAngle(i / 4);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r + 6), cy + Math.sin(a) * (r + 6));
        ctx.lineTo(cx + Math.cos(a) * (r + 9), cy + Math.sin(a) * (r + 9));
        ctx.stroke();
    }
    // Readout.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = f == null ? css('--df-ink-3') : css('--df-ink');
    ctx.font = `600 ${Math.round(r * 0.52)}px ${mono}`;
    const num = fmtPct(f);
    ctx.fillText(num, cx - (f == null ? 0 : r * 0.12), cy + r * 0.16);
    if (f != null) {
        ctx.font = `500 ${Math.round(r * 0.26)}px ${mono}`;
        ctx.fillStyle = css('--df-ink-3');
        ctx.fillText('%', cx + ctx.measureText(num).width * 0 + r * 0.42, cy + r * 0.16);
    }
    ctx.font = `600 10px ${ui}`;
    ctx.fillStyle = css('--df-ink-2');
    ctx.fillText(name.toUpperCase(), cx, cy + r + 4);
}

function drawStream(ctx, box, now, mono, ui) {
    const { x, y, w, h } = box;
    const line = css('--df-glass-edge') || 'rgba(128,128,128,.2)';
    // Grid.
    ctx.lineWidth = 1;
    ctx.strokeStyle = line;
    ctx.setLineDash([2, 4]);
    for (const p of [0.25, 0.5, 0.75]) {
        ctx.beginPath();
        ctx.moveTo(x, y + h - p * h);
        ctx.lineTo(x + w, y + h - p * h);
        ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x + w, y + h);
    ctx.stroke();
    ctx.font = `500 9px ${mono}`;
    ctx.fillStyle = css('--df-ink-3');
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('2 min', x, y + h + 10);
    ctx.textAlign = 'right';
    ctx.fillText('now', x + w, y + h + 10);

    const series = [
        ['cpu', 'CPU', css('--df-accent')],
        ['memory', 'MEM', `rgb(${css('--df-aurora-2') || '124 92 230'})`],
    ];
    let any = false;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y - 4, w, h + 8);
    ctx.clip();
    for (const [key, , colour] of series) {
        const pts = streamPoints(tele.history[key], now, WINDOW_MS, box);
        if (pts.length < 2) continue;
        any = true;
        // Smooth path through midpoints.
        const path = new Path2D();
        path.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
            const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
            path.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        const lastPt = pts[pts.length - 1];
        // Carry the line to the right edge at the latest value so it never lags.
        path.lineTo(x + w, lastPt.y);
        const fill = new Path2D(path);
        fill.lineTo(x + w, y + h);
        fill.lineTo(pts[0].x, y + h);
        fill.closePath();
        const g = ctx.createLinearGradient(0, y, 0, y + h);
        g.addColorStop(0, `color-mix(in oklab, ${colour} 32%, transparent)`);
        g.addColorStop(1, `color-mix(in oklab, ${colour} 0%, transparent)`);
        ctx.fillStyle = g;
        ctx.fill(fill);
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1.75;
        if (isDark()) { ctx.shadowColor = colour; ctx.shadowBlur = 8; }
        ctx.stroke(path);
        ctx.shadowBlur = 0;
        // Live point.
        const pulse = 0.5 + 0.5 * Math.sin(now / 300);
        ctx.fillStyle = colour;
        ctx.globalAlpha = 0.25 + 0.25 * pulse;
        ctx.beginPath();
        ctx.arc(x + w, lastPt.y, 5 + pulse * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(x + w, lastPt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
    // Scale labels last, at the left so the live points never cover them.
    ctx.font = `500 9px ${mono}`;
    ctx.fillStyle = css('--df-ink-3');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const p of [50, 100]) ctx.fillText(String(p), x + 2, y + h - (p / 100) * h + 7);
    if (!any) {
        ctx.textAlign = 'center';
        ctx.font = `500 11px ${ui}`;
        ctx.fillStyle = css('--df-ink-3');
        ctx.fillText('Awaiting telemetry', x + w / 2, y + h / 2);
    }
    // Legend.
    let lx = x;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (const [key, name, colour] of series) {
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.arc(lx + 4, y - 12, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = `600 10px ${ui}`;
        ctx.fillStyle = css('--df-ink-2');
        const label = `${name} ${fmtPct(tele.target[key])}${tele.target[key] == null ? '' : '%'}`;
        ctx.fillText(label, lx + 12, y - 12);
        lx += ctx.measureText(label).width + 28;
    }
}

function drawTele(now, dt) {
    const ctx = tele.ctx;
    if (!ctx) return;
    for (const [key] of GAUGES) tele.shown[key] = dt == null ? tele.target[key] : approach(tele.shown[key], tele.target[key], dt);
    const { w, h } = tele;
    ctx.clearRect(0, 0, w, h);
    const mono = css('--df-font-mono') || 'monospace';
    const ui = css('--df-font-ui') || 'sans-serif';
    const cell = w / 3;
    const r = Math.min(cell / 2 - 14, 44);
    const gy = 14 + r + 6;
    GAUGES.forEach(([key, name], i) => drawGauge(ctx, cell * i + cell / 2, gy, r, key, name, mono, ui));
    const top = gy + r + 46;
    drawStream(ctx, { x: 4, y: top, w: w - 8, h: h - top - 18 }, Date.now(), mono, ui);
}

function teleLoop(ms) {
    tele.raf = requestAnimationFrame(teleLoop);
    if (ms - tele.last < FRAME_MS) return;
    const dt = tele.last ? ms - tele.last : null;
    tele.last = ms;
    if (ms - tele.read > 1000) { tele.read = ms; sample(ms); }
    drawTele(ms, dt);
}

function stopTele() {
    if (tele.raf) cancelAnimationFrame(tele.raf);
    tele.raf = 0;
    tele.last = 0;
    clearInterval(tele.poll);
    tele.poll = 0;
}

function startTele() {
    stopTele();
    const el = document.getElementById('df-telemetry');
    if (el !== tele.el) tele.history = { cpu: [], memory: [] };
    tele.el = el;
    tele.canvas = el?.querySelector('canvas');
    if (!tele.canvas || document.hidden) return;
    fillDeck();
    fitTele();
    if (window.ResizeObserver && !tele.el.__dfRO) {
        tele.el.__dfRO = new ResizeObserver(() => {
            if (!tele.canvas?.isConnected) return;
            fitTele();
            drawTele(performance.now(), null);
        });
        tele.el.__dfRO.observe(tele.el);
    }
    sample(performance.now());
    drawTele(performance.now(), null);
    const settings = parseSettings(document.querySelector('meta[name="df-settings"]')?.content);
    if (!motionAllowed(settings, matchMedia('(prefers-reduced-motion: reduce)').matches)) {
        tele.poll = setInterval(() => { sample(performance.now()); drawTele(performance.now(), null); }, 1000);
        return;
    }
    tele.raf = requestAnimationFrame(teleLoop);
}

if (window.ResizeObserver) {
    new ResizeObserver(() => {
        if (!tele.canvas || !tele.canvas.isConnected) return;
        fillDeck();
        fitTele();
        drawTele(performance.now(), null);
    }).observe(document.documentElement);
}
// A window made shorter does not resize <html> while the deck holds its
// fill, so the observer above misses it: refit on the window too, and once
// more after the terminal has refit its rows.
let deckTimer = 0;
window.addEventListener('resize', () => {
    if (!tele.canvas?.isConnected) return;
    clearTimeout(deckTimer);
    deckTimer = setTimeout(() => {
        fillDeck();
        fitTele();
        drawTele(performance.now(), null);
    }, 120);
}, { passive: true });
document.addEventListener('visibilitychange', () => (document.hidden ? stopTele() : startTele()));
document.addEventListener('livewire:navigated', startTele);
// The light/dark flip changes the colours the canvas reads.
new MutationObserver(() => tele.canvas?.isConnected && drawTele(performance.now(), null))
    .observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

/* ---- Console title bar: name and live metrics -----------------------
 * The console wrapper is wire:ignore, so a bar added to it survives
 * Livewire's re-renders. Left: the server's name. Right, before the
 * copy/download tools: CPU, memory and disk, each with a hairline meter,
 * refreshed every second from the same stat spans as the telemetry panel. */
function termBar() {
    const wrapper = document.querySelector('.console-wrapper');
    if (!wrapper) return;
    let bar = wrapper.querySelector(':scope > .df-term-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.className = 'df-term-bar';
        bar.setAttribute('aria-hidden', 'true');
        const name = document.createElement('span');
        name.className = 'df-term-name';
        const metrics = document.createElement('span');
        metrics.className = 'df-term-metrics';
        for (const [key, label] of [['cpu', 'CPU'], ['memory', 'MEM'], ['disk', 'DISK']]) {
            const m = document.createElement('span');
            m.className = 'df-metric';
            m.dataset.key = key;
            const k = document.createElement('span');
            k.className = 'df-metric-k';
            k.textContent = label;
            const v = document.createElement('span');
            v.className = 'df-metric-v';
            v.textContent = '—';
            const meter = document.createElement('span');
            meter.className = 'df-metric-bar';
            meter.appendChild(document.createElement('i'));
            m.append(k, v, meter);
            metrics.appendChild(m);
        }
        bar.append(name, metrics);
        wrapper.prepend(bar);
    }
    const update = () => {
        if (!bar.isConnected) { clearInterval(bar.__dfTimer); return; }
        const nameEl = document.querySelector('.fi-small-stat-block > span > span:last-child');
        bar.querySelector('.df-term-name').textContent = nameEl?.textContent.trim() || '';
        for (const m of bar.querySelectorAll('.df-metric')) {
            const r = parseReading(document.getElementById(`server-stat-${m.dataset.key}`)?.textContent);
            m.querySelector('.df-metric-v').textContent = r.fraction == null ? '—' : `${Math.round(r.fraction * 100)}%`;
            m.style.setProperty('--f', String(r.fraction ?? 0));
            m.dataset.level = level(r.fraction);
        }
    };
    bar.__dfUpdate = update;
    update();
    clearInterval(bar.__dfTimer);
    bar.__dfTimer = setInterval(update, 1000);
}
document.addEventListener('livewire:navigated', termBar);

/* ---- Extras -------------------------------------------------------- */

// Tab title suffix: one observer on <title>, installed once.
function tabTitle(settings) {
    const el = document.querySelector('title');
    if (!settings.tab_title_suffix || !el || el.__dfObserved) return;
    el.__dfObserved = true;
    const apply = () => {
        const next = withSuffix(document.title);
        if (next !== document.title) document.title = next;
    };
    apply();
    new MutationObserver(apply).observe(el, { childList: true });
}

// Audio cues on server state change (opt-in). Tones are synthesised, no files.
let audio;
function audioCues(settings) {
    if (!settings.audio_cues || audio) return;
    let ctx;
    const tone = (freq, dur, type = 'sine', gain = 0.05) => {
        try {
            ctx ||= new (window.AudioContext || window.webkitAudioContext)();
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = type;
            o.frequency.value = freq;
            g.gain.value = 0;
            o.connect(g).connect(ctx.destination);
            const t = ctx.currentTime;
            g.gain.linearRampToValueAtTime(gain, t + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            o.start(t);
            o.stop(t + dur);
        } catch { /* audio is optional */ }
    };
    const SOUNDS = {
        running: () => { tone(440, 0.15); setTimeout(() => tone(660, 0.2), 90); },
        starting: () => tone(520, 0.12, 'triangle'),
        offline: () => { tone(300, 0.18, 'sawtooth'); setTimeout(() => tone(220, 0.2, 'sawtooth'), 120); },
    };
    const seen = new WeakMap();
    // One document-level observer for the page's lifetime, never re-added on
    // navigation (1.x added a new body observer per navigation and leaked them).
    audio = new MutationObserver((mutations) => {
        for (const m of mutations) {
            const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
            const badge = el?.closest?.('.fi-badge');
            if (!badge) continue;
            const state = stateOf(badge.textContent);
            const prev = seen.get(badge);
            seen.set(badge, state);
            if (state && prev && prev !== state) SOUNDS[state]?.();
        }
    });
    audio.observe(document.body, { childList: true, characterData: true, subtree: true });
}

/* Pelican refits xterm on window resize but not when its container changes
   size (sidebar collapse, font load). Re-emit a resize when it does. */
function terminalRefit() {
    const el = document.getElementById('terminal');
    if (!el || el.__dfRefit || !window.ResizeObserver) return;
    el.__dfRefit = true;
    new ResizeObserver(() => window.dispatchEvent(new Event('resize'))).observe(el);
}

/* "/" focuses the table search, as the hint in the field says. */
document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.closest?.('#terminal, .xterm')) return;
    const field = document.querySelector('.fi-ta-search-field input');
    if (!field) return;
    e.preventDefault();
    field.focus();
});

function boot() {
    const settings = parseSettings(document.querySelector('meta[name="df-settings"]')?.content);
    document.body.setAttribute('data-df-crt', settings.crt_bloom ? '1' : '0');
    document.body.setAttribute('data-df-motion', motionAllowed(settings, matchMedia('(prefers-reduced-motion: reduce)').matches) ? '1' : '0');
    build();
    tabTitle(settings);
    audioCues(settings);
    terminalRefit();
    fleet();
    startTele();
    termBar();
}

document.addEventListener('livewire:navigated', terminalRefit);
document.addEventListener('livewire:navigated', fleet);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
