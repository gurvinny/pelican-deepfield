/*
 * Deepfield body module: the Observatory sky and small panel extras.
 *
 * Two canvases from the theme's body hook: #df-nebula holds the static chart
 * (graticule, optional haze) and is redrawn only on resize or mode change;
 * #df-starfield holds the stars, twinkling at ~30 fps, paused when the tab is
 * hidden and frozen when motion is reduced.
 */
import { parseSettings, motionAllowed, withSuffix } from './lib/settings.js';
import { starCount, makeStars, graticule, twinkle, mulberry32 } from './lib/sky.js';
import { stateOf } from './lib/consolelog.js';

const HAZE = { violet: '124,58,237', teal: '20,184,166', rose: '225,29,72' };
const FRAME_MS = 1000 / 30;

const sky = { stars: [], raf: 0, last: 0, w: 0, h: 0, dpr: 1, chart: null, stage: null, settings: null };

const isDark = () => document.documentElement.classList.contains('dark');
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

function fit(canvas) {
    sky.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(sky.w * sky.dpr);
    canvas.height = Math.floor(sky.h * sky.dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(sky.dpr, 0, 0, sky.dpr, 0, 0);
    return ctx;
}

function drawChart() {
    const ctx = sky.chart;
    if (!ctx) return;
    ctx.clearRect(0, 0, sky.w, sky.h);

    if (sky.settings.nebula_enabled) {
        const rgb = HAZE[sky.settings.nebula_hue] || HAZE.violet;
        const g = ctx.createRadialGradient(sky.w * 0.25, sky.h * 0.2, 0, sky.w * 0.25, sky.h * 0.2, Math.max(sky.w, sky.h) * 0.7);
        g.addColorStop(0, `rgba(${rgb},${isDark() ? 0.12 : 0.06})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, sky.w, sky.h);
    }

    const { pole, arcs, spokes } = graticule(sky.w, sky.h);
    const minor = css('--df-sky-grid');
    const major = css('--df-sky-major');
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

function drawStars(ms) {
    const ctx = sky.stage;
    if (!ctx) return;
    ctx.clearRect(0, 0, sky.w, sky.h);
    const rgb = css('--df-sky-star') || '226 233 255';
    const ring = css('--df-sky-ring') || '#4fd8ff';
    const still = !motionAllowed(sky.settings, matchMedia('(prefers-reduced-motion: reduce)').matches);
    for (const s of sky.stars) {
        const a = s.a * (still ? 1 : twinkle(s, ms));
        ctx.fillStyle = `rgb(${rgb} / ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.catalogued ? s.r + 0.6 : s.r, 0, Math.PI * 2);
        ctx.fill();
        if (s.catalogued) {
            ctx.strokeStyle = ring;
            ctx.globalAlpha = 0.45;
            ctx.beginPath();
            ctx.arc(s.x, s.y, 6.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }
}

function loop(ms) {
    sky.raf = requestAnimationFrame(loop);
    if (ms - sky.last < FRAME_MS) return;
    sky.last = ms;
    drawStars(ms);
}

function stop() {
    if (sky.raf) cancelAnimationFrame(sky.raf);
    sky.raf = 0;
}

function build() {
    stop();
    const chart = document.getElementById('df-nebula');
    const stage = document.getElementById('df-starfield');
    if (!chart || !stage) return;
    sky.settings = parseSettings(document.querySelector('meta[name="df-settings"]')?.content);
    sky.w = window.innerWidth;
    sky.h = window.innerHeight;
    sky.chart = fit(chart);
    sky.stage = fit(stage);
    // Seeded from the viewport so the same screen keeps the same sky.
    sky.stars = makeStars(starCount(sky.settings.star_density, sky.w, sky.h), sky.w, sky.h, mulberry32(sky.w * 7919 + sky.h));
    drawChart();
    drawStars(performance.now());
    const still = !motionAllowed(sky.settings, matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!still && sky.stars.length && !document.hidden) sky.raf = requestAnimationFrame(loop);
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

function boot() {
    const settings = parseSettings(document.querySelector('meta[name="df-settings"]')?.content);
    document.body.setAttribute('data-df-crt', settings.crt_bloom ? '1' : '0');
    document.body.setAttribute('data-df-motion', motionAllowed(settings, matchMedia('(prefers-reduced-motion: reduce)').matches) ? '1' : '0');
    build();
    tabTitle(settings);
    audioCues(settings);
    terminalRefit();
}

document.addEventListener('livewire:navigated', terminalRefit);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
