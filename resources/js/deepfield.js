/*
 * Deepfield body module: the Observatory sky and small panel extras.
 *
 * The theme's body hook places #df-aurora (a CSS field of colour that roams
 * slowly behind everything), #df-nebula (an optional static haze) and
 * #df-starfield: a radar-style chart centred on the viewport, its rings and
 * radials turning slowly by the wall clock, stars turning a little faster,
 * and a faint shooting star now and then (dark mode only: in light mode they
 * read as rendering faults). ~30 fps, paused while the tab is hidden, frozen
 * when motion is reduced.
 */
import { parseSettings, motionAllowed, withSuffix } from './lib/settings.js';
import {
    starCount, makeStars, mulberry32, place, rotationAt, chart, twinkle,
    FIRST_METEOR_MS, nextMeteorDelay, makeMeteor, meteorAt,
} from './lib/sky.js';
import { stateOf } from './lib/consolelog.js';
import { bucketOf, stateFromIcon, stateFromLabel, powerFor, readGauge, tallyFleet, groupOf } from './lib/fleet.js';
import { parseReading, level, pushSample, approach, GAUGE_START, gaugeAngle, streamPoints, rates, gaugeModel, ioAbsent } from './lib/telemetry.js';
import { selectionCheckbox, tabScrollLeft, tabsTail } from './lib/touch.js';

const HAZE = { violet: '124,58,237', teal: '20,184,166', rose: '225,29,72' };
const FRAME_MS = 1000 / 30;

const sky = {
    stars: [], raf: 0, last: 0, w: 0, h: 0, dpr: 1, haze: null, stage: null, settings: null,
    meteor: null, nextMeteor: 0, rng: Math.random, colours: null,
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

/* Optional haze (setting, off by default): one soft glow, drawn once. */
function drawHaze() {
    const ctx = sky.haze;
    if (!ctx) return;
    ctx.clearRect(0, 0, sky.w, sky.h);
    if (!sky.settings.nebula_enabled) return;
    const rgb = HAZE[sky.settings.nebula_hue] || HAZE.violet;
    const g = ctx.createRadialGradient(sky.w * 0.25, sky.h * 0.2, 0, sky.w * 0.25, sky.h * 0.2, Math.max(sky.w, sky.h) * 0.7);
    g.addColorStop(0, `rgba(${rgb},${isDark() ? 0.12 : 0.06})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, sky.w, sky.h);
}

function drawChart(ctx, rot) {
    const { cx, cy, reach, rings, spokes } = chart(sky.w, sky.h);
    const { minor, major } = sky.colours;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.lineWidth = 0.65;
    ctx.globalAlpha = 0.38;
    for (const ring of rings) {
        ctx.strokeStyle = ring.major ? major : minor;
        ctx.beginPath();
        ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
        ctx.stroke();
    }
    for (const s of spokes) {
        ctx.strokeStyle = s.major ? major : minor;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(s.a) * reach, Math.sin(s.a) * reach);
        ctx.stroke();
    }
    ctx.restore();
}

function drawMeteor(ctx, now) {
    if (!sky.meteor && now >= sky.nextMeteor) {
        sky.meteor = makeMeteor(sky.w, sky.h, sky.rng, now);
        sky.nextMeteor = now + nextMeteorDelay(sky.rng);
    }
    if (!sky.meteor) return;
    const p = meteorAt(sky.meteor, now);
    if (!p) {
        sky.meteor = null;
        return;
    }
    const { star } = sky.colours;
    const g = ctx.createLinearGradient(p.tx, p.ty, p.x, p.y);
    g.addColorStop(0, `rgb(${star} / 0)`);
    g.addColorStop(1, `rgb(${star} / ${p.alpha.toFixed(3)})`);
    ctx.strokeStyle = g;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.tx, p.ty);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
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
        const { x, y } = place(s, sky.w, sky.h, rot);
        if (x < 0 || y < 0 || x > sky.w || y > sky.h) continue;
        const a = s.opacity * (frozen ? 1 : twinkle(s, now));
        ctx.fillStyle = `rgb(${star} / ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, s.size, 0, Math.PI * 2);
        ctx.fill();
        if (s.ring) {
            ctx.strokeStyle = ring;
            ctx.globalAlpha = 0.28;
            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
        }
    }
    if (!frozen && isDark()) drawMeteor(ctx, now);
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
    sky.colours = {
        minor: css('--df-sky-grid'),
        major: css('--df-sky-major'),
        star: css('--df-sky-star') || '226 233 255',
        ring: css('--df-sky-ring') || '#4fd8ff',
    };
    // Fixed seed: the same sky on every page and every screen.
    sky.stars = makeStars(starCount(sky.settings.star_density, sky.w), mulberry32(47));
    const now = performance.now();
    sky.meteor = null;
    sky.nextMeteor = now + FIRST_METEOR_MS;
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
// Hidden tab: stop the canvas, and pause the CSS aurora and status lights.
document.addEventListener('visibilitychange', () => {
    document.documentElement.toggleAttribute('data-df-paused', document.hidden);
    if (document.hidden) stop();
    else build();
});
document.addEventListener('livewire:navigated', build);

// The theme switcher flips .dark without navigating; repaint only on a real flip.
let wasDark = isDark();
new MutationObserver(() => {
    if (isDark() === wasDark) return;
    wasDark = isDark();
    build();
}).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

/* ---- Server list: fleet strip, cards, power -------------------------
 * The theme's hook puts #df-fleet on the server list with a JSON map of every
 * server the viewer can open (#df-fleet-data, keyed by the short id in each
 * card's console URL). This module:
 *   - counts the active ownership group (My / Others / All) into the strip,
 *     letting each card on the page override its entry with its live state;
 *   - dresses each Pelican card: egg and address under the name, a status
 *     label, the gauges as instruments, and a Console + Start/Stop row;
 *   - sends power through Pelican's own `powerAction` listener on the list
 *     page, which checks the permission and the server's state again.
 * Pelican re-renders a card every 15s and Livewire's morph drops what this
 * added, so decoration is idempotent and re-runs on every change. */
const CARD_SEL = '.fi-ta-record .relative.cursor-pointer';
const fleetState = { data: null, pending: new Map(), observer: null, frame: 0, shown: new Set(), lastState: new Map() };

/* Entrance: a card stays transparent (CSS) until it is dressed, then rises
   into place, a few at a time. Once per server per visit, so Pelican's 15s
   re-render never replays it; a new page of results or another tab does.
   Reduced motion: a short fade, no travel, no stagger. Motion off: none. */
const PENDING_MS = 20000;
const ENTER_MS = 420;
const ENTER_STEP_MS = 45;
const ENTER_MAX_DELAY_MS = 360;
function enter(card, i) {
    if (typeof card.animate !== 'function') return;
    // data-df-motion is 0 for the OS setting and for the theme's own switch alike.
    const reduced = document.body.getAttribute('data-df-motion') === '0'
        || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frames = reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: 'translateY(10px) scale(0.99)' }, { opacity: 1, transform: 'none' }];
    card.animate(frames, {
        duration: reduced ? 160 : ENTER_MS,
        delay: reduced ? 0 : Math.min(i * ENTER_STEP_MS, ENTER_MAX_DELAY_MS),
        easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
        fill: 'backwards',
    });
}
/* Pelican reloads the page once it accepts a power signal. The cards'
   memory rides across that one reload in sessionStorage (15s at most), so
   the grid does not replay its entrance, the state change still rings and
   the key keeps sending until the server moves. */
const CARRY_KEY = 'df-fleet-carry';
const CARRY_MS = 15000;
function carryFleet() {
    try {
        sessionStorage.setItem(CARRY_KEY, JSON.stringify({
            path: location.pathname + location.search,
            at: Date.now(),
            shown: [...fleetState.shown],
            last: [...fleetState.lastState],
            pending: [...fleetState.pending],
        }));
    } catch { /* storage full or blocked: the reload just starts fresh */ }
}
(() => {
    let carried = null;
    try {
        carried = JSON.parse(sessionStorage.getItem(CARRY_KEY) || 'null');
        sessionStorage.removeItem(CARRY_KEY);
    } catch { carried = null; }
    if (!carried || carried.path !== location.pathname + location.search || !(Date.now() - carried.at < CARRY_MS)) return;
    for (const k of carried.shown || []) fleetState.shown.add(k);
    for (const [k, v] of carried.last || []) fleetState.lastState.set(k, v);
    for (const [k, v] of carried.pending || []) fleetState.pending.set(k, v);
})();

/* A new page or tab starts fresh. Pelican also re-navigates to the same URL
   after a power signal: that keeps the cards' memory, so the grid does not
   replay its entrance and the state change still rings. */
fleetState.path = location.pathname + location.search;
document.addEventListener('livewire:navigated', () => {
    const path = location.pathname + location.search;
    if (path === fleetState.path) return;
    fleetState.path = path;
    fleetState.shown.clear();
    fleetState.lastState.clear();
});

/* State change on a card: one soft ring from the status dot, and the new
   power button settles in. Web Animations, so a re-render cannot replay them. */
const moving = () => document.body.getAttribute('data-df-motion') !== '0'
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
function ping(dot) {
    if (!dot || !moving() || typeof dot.animate !== 'function') return;
    dot.animate([
        { boxShadow: '0 0 0 0 color-mix(in oklab, currentColor 55%, transparent)', transform: 'scale(1.35)' },
        { boxShadow: '0 0 0 9px color-mix(in oklab, currentColor 0%, transparent)', transform: 'scale(1)' },
    ], { duration: 900, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
}
function settle(btn) {
    if (!btn || !moving() || typeof btn.animate !== 'function') return;
    btn.animate([{ opacity: 0.4, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }],
        { duration: 320, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' });
}

const ICONS = {
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4"/>',
    memory: '<rect x="3" y="6" width="18" height="11" rx="2"/><path d="M7 10h3v3H7zm7 0h3v3h-3zM6 17v3m4-3v3m4-3v3m4-3v3"/>',
    disk: '<path d="m5 4-3 12v4h20v-4L19 4Z"/><path d="M2 15h20m-5 3h2"/>',
    console: '<path d="m5 7 5 5-5 5m8 0h6"/>',
    start: '<path d="m8 5 11 7-11 7Z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
};
const svg = (key, cls) => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function readFleetData() {
    const el = document.getElementById('df-fleet-data');
    if (!el) return null;
    try {
        const data = JSON.parse(el.textContent || '{}');
        return data && typeof data === 'object' ? data : null;
    } catch {
        return null;
    }
}

const cardKey = (card) => card.getAttribute('x-on:click')?.match(/\/server\/([^/'"\s]+)\//)?.[1] || null;
const consoleUrl = (card) => card.getAttribute('x-on:click')?.match(/(https?:\/\/[^'"\s]+|\/server\/[^'"\s]+)/)?.[1] || null;

/* The state a card shows now, from Pelican's status icon; null while the
   card is still its lazy placeholder. */
function liveState(card, entry, labels) {
    const btn = card.querySelector(':scope > .flex-1 .fi-icon-btn');
    const icon = [...(btn?.querySelector('svg')?.classList || [])].find((c) => c.startsWith('icon-tabler-'))?.slice(12);
    const colour = [...(btn?.classList || [])].find((c) => /^fi-color-[a-z]+$/.test(c))?.slice(9);
    const fromIcon = stateFromIcon(icon, colour, entry?.state);
    if (fromIcon) return fromIcon;
    // No readable icon: the tooltip names the state in the panel's language.
    const tip = btn?.getAttribute('x-tooltip') || '';
    const m = tip.match(/content:\s*'((?:[^'\\]|\\.)*)'/);
    return m ? stateFromLabel(m[1].replace(/\\(.)/g, '$1'), labels?.states) : null;
}

function liveLabel(card, state, labels) {
    const tip = card.querySelector(':scope > .flex-1 .fi-icon-btn')?.getAttribute('x-tooltip') || '';
    const m = tip.match(/content:\s*'((?:[^'\\]|\\.)*)'/);
    return m ? m[1].replace(/\\(.)/g, '$1') : (labels?.states?.[state] || state);
}

function activeGroup() {
    const root = document.querySelector('.fi-page')?.closest('[wire\\:id]');
    let tab = null;
    try {
        tab = root && window.Livewire?.find(root.getAttribute('wire:id'))?.activeTab;
    } catch {
        tab = null;
    }
    return groupOf(tab, location.search, !!document.querySelector('.fi-page .fi-tabs'));
}

function dressGauges(card, labels) {
    const locale = document.documentElement.lang || undefined;
    const names = [['cpu', labels.cpu], ['memory', labels.memory], ['disk', labels.disk]];
    const bars = card.querySelectorAll(':scope > .flex-1 [role="progressbar"]');
    bars.forEach((bar, i) => {
        const [key, name] = names[i] || names[2];
        const g = readGauge({
            label: bar.getAttribute('aria-label'),
            now: bar.getAttribute('aria-valuenow'),
            max: bar.getAttribute('aria-valuemax'),
            locale,
        });
        const pct = g.percentText;
        const head = `<span class="df-meter-name">${svg(key, 'df-meter-icon')}${esc(name)}</span><span class="df-meter-pct" title="${esc(labels.share)}">${esc(pct)}</span>`;
        const value = `<span class="df-reading">${esc(g.value)}</span><span class="df-reading-unit">${esc(g.unit)}</span>`;
        const cap = `${esc(labels.of)} <strong>${esc(g.capacity ?? labels.unlimited)}</strong>`;
        const col = bar.parentElement;
        const sig = head + value + cap;
        bar.dataset.dfTone = g.tone;
        bar.toggleAttribute('data-df-unlimited', g.ratio == null);
        if (col.__dfSig === sig && col.querySelector(':scope > .df-meter-head')) return;
        col.__dfSig = sig;
        col.querySelectorAll(':scope > .df-meter-head, :scope > .df-value, :scope > .df-meter-cap').forEach((n) => n.remove());
        bar.insertAdjacentHTML('beforebegin', `<div class="df-meter-head">${head}</div><div class="df-value">${value}</div>`);
        bar.insertAdjacentHTML('afterend', `<div class="df-meter-cap">${cap}</div>`);
    });
}

function dressCard(card, data) {
    const pane = card.querySelector(':scope > .flex-1');
    if (!pane || !pane.querySelector('[role="progressbar"]')) return null; // lazy placeholder
    const key = cardKey(card);
    const entry = key ? data?.servers?.[key] : null;
    const labels = data?.labels || {};
    const state = liveState(card, entry, data?.labels) || entry?.state || 'unknown';
    const bucket = bucketOf(state);
    // Morph drops data-df-state, so the last state seen lives here, by server.
    const before = key ? fleetState.lastState.get(key) : undefined;
    if (key) fleetState.lastState.set(key, state);
    const changed = before !== undefined && before !== state;
    card.dataset.dfState = state;
    card.dataset.dfBucket = bucket;

    // Pending clears once the state moves, or after 15s (a failed send).
    const pending = key ? fleetState.pending.get(key) : null;
    if (pending && (pending.from !== state || Date.now() - pending.at > PENDING_MS)) fleetState.pending.delete(key);
    const pendingAt = key && fleetState.pending.has(key);
    const pendingAction = key ? fleetState.pending.get(key)?.action : null;

    // Head: egg and address under the name, the state on the right.
    const head = pane.querySelector(':scope > .flex.items-center:not(.justify-between)');
    const name = head?.querySelector('h2');
    if (head && name) {
        const address = pane.querySelector('.sm\\:block p:last-child')?.textContent.trim() || '';
        const uptime = name.querySelector('span')?.textContent.trim().replace(/^\(|\)$/g, '') || '';
        const kind = [entry?.egg, address].filter(Boolean).join(' · ');
        const label = liveLabel(card, state, labels);
        const sig = `${kind}|${label}|${uptime}`;
        if (head.__dfSig !== sig || !head.querySelector(':scope > .df-status')) {
            head.__dfSig = sig;
            head.querySelectorAll(':scope > .df-kind, :scope > .df-status').forEach((n) => n.remove());
            if (kind) name.insertAdjacentHTML('afterend', `<p class="df-kind">${esc(kind)}</p>`);
            head.insertAdjacentHTML('beforeend', `<span class="df-status"${state === 'running' && uptime ? ` title="${esc(uptime)}"` : ''}><i class="df-status-dot" aria-hidden="true"></i>${esc(label)}</span>`);
        }
    }

    dressGauges(card, labels);

    // Actions: Console, and Start or Stop when the viewer may send it.
    const url = consoleUrl(card);
    const power = powerFor(entry, state, pendingAt);
    let powerHtml = '';
    if (power) {
        const action = power.action;
        const text = power.busy ? labels.sending : action ? labels[action] : liveLabel(card, state, labels);
        const sending = power.busy ? ` aria-busy="true" data-df-sending="${esc(pendingAction || '')}"` : '';
        powerHtml = `<button type="button" class="df-act df-act-power" data-df-power="${action || ''}"${action ? '' : ' disabled'}${sending}>${svg((action || pendingAction) === 'stop' || state === 'stopping' ? 'stop' : 'start', 'df-act-icon')}<span>${esc(text)}</span></button>`;
    }
    const consoleHtml = url ? `<a class="df-act df-act-console" href="${esc(url)}" wire:navigate>${svg('console', 'df-act-icon')}<span>${esc(labels.console || 'Console')}</span></a>` : '';
    const sig = consoleHtml + powerHtml;
    if (pane.__dfActSig !== sig || !pane.querySelector(':scope > .df-actions')) {
        pane.__dfActSig = sig;
        pane.querySelector(':scope > .df-actions')?.remove();
        pane.insertAdjacentHTML('beforeend', `<div class="df-actions" data-df-key="${esc(key || '')}">${sig}</div>`);
        if (changed) settle(pane.querySelector(':scope > .df-actions .df-act-power'));
    }
    if (changed) ping(pane.querySelector('.df-status-dot'));
    return key ? { key, bucket } : null;
}

function countFleet(el, data, live) {
    const tally = tallyFleet(data?.servers, activeGroup(), live);
    // The lede stays; the strip goes when the group is empty.
    el.hidden = false;
    el.querySelector('.df-fleet-strip')?.toggleAttribute('hidden', tally.total === 0);
    for (const k of Object.keys(tally)) {
        const n = el.querySelector(`[data-df-n="${k}"]`);
        if (n && n.textContent !== String(tally[k])) n.textContent = String(tally[k]);
    }
    el.querySelector('[data-df-cell="unavailable"]')?.toggleAttribute('hidden', tally.unavailable === 0);
}

function serverList() {
    const el = document.getElementById('df-fleet');
    if (!el) return;
    if (!fleetState.data || !fleetState.data.__el?.isConnected) {
        fleetState.data = readFleetData() || { servers: {}, labels: {} };
        fleetState.data.__el = document.getElementById('df-fleet-data');
    }
    const run = () => {
        const live = new Map();
        let fresh = 0;
        document.querySelectorAll(CARD_SEL).forEach((card) => {
            if (!card.querySelector(':scope > .fi-color')) return;
            // A lazy placeholder (not scrolled to yet) carries zero readings:
            // leave it undressed and hidden until Livewire loads the real card.
            const lazy = !!card.closest('[x-intersect*="__lazyLoad"]');
            card.toggleAttribute('data-df-lazy', lazy);
            if (lazy) return;
            const r = dressCard(card, fleetState.data);
            if (!r) return;
            live.set(r.key, r.bucket);
            if (!fleetState.shown.has(r.key)) {
                fleetState.shown.add(r.key);
                enter(card, fresh++);
            }
        });
        countFleet(el, fleetState.data, live);
        // Lazy placeholders reserve a real card's height (--df-card-h).
        if (document.querySelector(`${CARD_SEL}[data-df-lazy]`)) {
            let tallest = 0;
            document.querySelectorAll(`${CARD_SEL}[data-df-state]:not([data-df-lazy])`).forEach((c) => { tallest = Math.max(tallest, c.offsetHeight); });
            const h = tallest ? `${tallest}px` : '';
            // On <html>, which Livewire never morphs.
            const root = document.documentElement.style;
            if (h && root.getPropertyValue('--df-card-h') !== h) root.setProperty('--df-card-h', h);
        }
    };
    run();
    fleetState.observer?.disconnect();
    // Run straight from the observer (a microtask after Livewire's morph), so
    // a card it just re-rendered is dressed again before the next paint. The
    // pass is idempotent: our own writes come back here and change nothing.
    fleetState.observer = new MutationObserver((mutations) => {
        if (fleetState.frame) return;
        if (mutations.every((m) => m.target instanceof Element && m.target.closest('.df-actions, .df-meter-head, .df-value, .df-meter-cap, .df-status, .df-kind, #df-fleet'))) return;
        fleetState.frame = 1;
        try { run(); } finally { fleetState.frame = 0; }
    });
    fleetState.observer.observe(el.closest('.fi-page') || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-valuenow', 'aria-label'] });
}

/* Stop asks first. One native dialog, outside anything Livewire morphs. */
function confirmStop(name, labels) {
    let dlg = document.getElementById('df-confirm');
    if (!dlg) {
        dlg = document.createElement('dialog');
        dlg.id = 'df-confirm';
        dlg.className = 'df-confirm';
        dlg.innerHTML = '<form method="dialog"><h2 class="df-confirm-title"></h2><p class="df-confirm-body"></p>'
            + '<div class="df-confirm-actions"><button value="cancel" class="df-act df-confirm-cancel"></button>'
            + '<button value="stop" class="df-act df-confirm-stop"></button></div></form>';
        document.body.append(dlg);
    }
    dlg.querySelector('.df-confirm-title').textContent = (labels.confirm_title || 'Stop :name?').replace(':name', name);
    dlg.querySelector('.df-confirm-body').textContent = labels.confirm_body || '';
    dlg.querySelector('.df-confirm-cancel').textContent = labels.cancel || 'Cancel';
    dlg.querySelector('.df-confirm-stop').textContent = labels.stop || 'Stop';
    return new Promise((resolve) => {
        dlg.returnValue = '';
        dlg.addEventListener('close', () => resolve(dlg.returnValue === 'stop'), { once: true });
        dlg.showModal();
        dlg.querySelector('.df-confirm-cancel').focus();
    });
}

async function sendPower(btn) {
    const action = btn.dataset.dfPower;
    const card = btn.closest(CARD_SEL);
    const key = btn.closest('.df-actions')?.dataset.dfKey;
    const data = fleetState.data;
    const entry = key && data?.servers?.[key];
    if (!action || !card || !entry || fleetState.pending.has(key) || !window.Livewire) return;
    if (action === 'stop') {
        const name = card.querySelector('h2')?.firstChild?.textContent.trim() || '';
        if (!(await confirmStop(name, data.labels || {}))) return;
    }
    hookPowerReplies();
    fleetState.pending.set(key, { at: Date.now(), from: card.dataset.dfState, action });
    carryFleet();
    serverList();
    window.Livewire.dispatch('powerAction', { server: entry.id, action });
    // If the state never moves, the button comes back after PENDING_MS.
    setTimeout(() => document.getElementById('df-fleet') && serverList(), PENDING_MS + 500);
}

/* Pelican answers a power signal with a notification. A refused or failed
   request brings the button back at once; an accepted one keeps it sending
   until the card's state moves (Pelican polls every 15s), PENDING_MS at most. */
let powerHooked = false;
function hookPowerReplies() {
    if (powerHooked || !window.Livewire?.hook) return;
    powerHooked = true;
    window.Livewire.hook('commit', ({ commit, succeed, fail }) => {
        const calls = commit?.calls || [];
        if (!calls.some((c) => c?.method === '__dispatch' && c?.params?.[0] === 'powerAction')) return;
        const done = (clear) => setTimeout(() => {
            if (clear) fleetState.pending.clear();
            if (document.getElementById('df-fleet')) serverList();
        }, 0);
        succeed?.(() => done(false));
        fail?.(() => {
            try { sessionStorage.removeItem(CARRY_KEY); } catch { /* nothing carried */ }
            done(true);
        });
    });
}

/* Capture phase, so the card's own click (open the console) never sees it. */
document.addEventListener('click', (e) => {
    const act = e.target instanceof Element ? e.target.closest('.df-actions .df-act') : null;
    if (!act) return;
    e.stopPropagation();
    if (act.matches('.df-act-power')) {
        e.preventDefault();
        sendPower(act);
    }
}, true);
document.addEventListener('auxclick', (e) => {
    if (e.target instanceof Element && e.target.closest('.df-actions')) e.stopPropagation();
}, true);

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

/* Tabs and card buttons: the same light, smaller, at --df-gx/--df-gy. */
document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || !(e.target instanceof Element)) return;
    const el = e.target.closest('.df-act, .fi-tabs-item');
    if (!el || el.disabled) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--df-gx', `${(e.clientX - r.left).toFixed(0)}px`);
    el.style.setProperty('--df-gy', `${(e.clientY - r.top).toFixed(0)}px`);
}, { passive: true });

/* ---- Live telemetry (server console) --------------------------------
 * Beside the console: three ring gauges (CPU, memory, disk) that glide to
 * each new reading, over a streaming chart of CPU and memory for the last
 * two minutes that scrolls continuously. Readings come from the stat spans
 * Pelican's console script keeps current (#server-stat-*), sampled once a
 * second. With motion reduced it redraws once per sample instead.
 * Network and disk I/O come from Pelican's window.ServerStats (rc.4 and
 * later): there is no public accessor for its stored history, so each second
 * the newest raw frame is read with latest() and its running totals turned
 * into rates here. Without ServerStats both bands read "not reported". */
const IO_KEYS = ['rx', 'tx', 'read', 'write'];
const freshHistory = () => ({ cpu: [], memory: [], rx: [], tx: [], read: [], write: [] });
const tele = {
    el: null, canvas: null, ctx: null, raf: 0, last: 0, read: 0, w: 0, h: 0, dpr: 1, poll: 0,
    shown: { cpu: null, memory: null, disk: null },
    target: { cpu: null, memory: null, disk: null },
    readings: {}, history: freshHistory(), state: null,
    frame: null, absent: { net: true, io: true }, springs: {}, scales: {}, model: null,
};
const WINDOW_MS = 120000;
const GAUGES = [['cpu', 'CPU'], ['memory', 'Memory'], ['disk', 'Disk']];
const LEVEL_VAR = { ok: '--df-ok', warn: '--df-warn', bad: '--df-bad', idle: '--df-ink-3' };

/* Anything above the deck that changes height after the fill was measured
   (a connection banner, a wrapping header) moves the deck's top edge: refit
   when it does. Checked once a second with the readings. */
function recheckDeck() {
    const pc = tele.el?.parentElement;
    if (!pc || !matchMedia('(min-width: 80rem)').matches) return;
    const at = `${Math.round(pc.getBoundingClientRect().top + window.scrollY)}:${window.innerHeight}`;
    if (at === tele.deckAt) return;
    fillDeck();
    fitTele();
}

/* A readout's "used / limit". CPU and memory keep both inside their span;
   Pelican puts disk's " / limit" in a text node right after it. */
function statText(el) {
    if (!el) return '';
    const own = el.textContent ?? '';
    if (own.includes('/')) return own;
    const next = el.nextSibling;
    return next && next.nodeType === Node.TEXT_NODE ? own + next.textContent : own;
}

function sample(now) {
    recheckDeck();
    const text = (id) => document.getElementById(id)?.textContent ?? '';
    for (const [key] of GAUGES) {
        const r = parseReading(statText(document.getElementById(`server-stat-${key}`)));
        tele.readings[key] = r;
        tele.target[key] = r.fraction;
    }
    const wall = Date.now();
    pushSample(tele.history.cpu, wall, tele.target.cpu, WINDOW_MS);
    pushSample(tele.history.memory, wall, tele.target.memory, WINDOW_MS);
    sampleIO(wall);
    document.querySelector('.console-wrapper > .df-term-bar')?.__dfUpdate?.();
    const status = text('server-stat-status').trim();
    tele.state = stateOf(status) || null;
    const label = tele.el?.querySelector('[data-df-tele-state]');
    if (label) {
        label.textContent = status || 'Standby';
        label.dataset.state = tele.state || 'idle';
    }
    tele.model = {
        state: tele.state,
        gauges: {
            cpu: gaugeModel(tele.readings.cpu, 'pct'),
            memory: gaugeModel(tele.readings.memory, 'bytes'),
            disk: gaugeModel(tele.readings.disk, 'bytes'),
        },
        history: tele.history,
        absent: tele.absent,
    };
}

/* One rate point per new Wings frame. A total that went backwards is kept as
   a null point so the line breaks there instead of joining across it. */
function sampleIO(wall) {
    const stats = window.ServerStats;
    const has = typeof stats?.latest === 'function';
    let latest = null;
    try { latest = has ? stats.latest() : null; } catch { latest = null; }
    tele.absent = ioAbsent(has, latest);
    if (latest && Number.isFinite(latest.t) && latest.t !== tele.frame?.t) {
        const prev = tele.frame;
        tele.frame = latest;
        if (prev) {
            for (const key of IO_KEYS) {
                const { v } = rates([{ t: prev.t, v: prev[key] }, { t: latest.t, v: latest[key] }])[1];
                if (v == null) tele.history[key].push({ t: latest.t, v: null });
                pushSample(tele.history[key], latest.t, v, WINDOW_MS);
            }
        }
    }
    for (const key of IO_KEYS) pushSample(tele.history[key], wall, null, WINDOW_MS);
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
    if (!matchMedia('(min-width: 80rem)').matches) return;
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
    ctx.font = `500 ${Math.round(r * 0.52)}px ${mono}`;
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
    // The deck is hidden below 1280px, where the canvas can measure too
    // small to hold a gauge: nothing to draw then.
    if (w < 120 || h < 120) return;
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
    if (el !== tele.el) {
        // Another server (Livewire navigate): nothing from the last one carries over.
        tele.history = freshHistory();
        tele.frame = null;
        tele.springs = {};
        tele.scales = {};
        tele.model = null;
    }
    tele.el = el;
    // Read-only handle for the bench (no global).
    if (el) el.__dfTele = tele;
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
            const r = parseReading(statText(document.getElementById(`server-stat-${m.dataset.key}`)));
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
    serverList();
    startTele();
    termBar();
}

document.addEventListener('livewire:navigated', terminalRefit);
document.addEventListener('livewire:navigated', serverList);
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

/* ---- Touch: a tap beside a table's selection checkbox toggles it ---------
 * Capture phase, so the row's own click (open the record) never sees it. */
const coarsePointer = matchMedia('(pointer: coarse)');
document.addEventListener('click', (e) => {
    const box = selectionCheckbox(e.target, coarsePointer.matches);
    if (!box) return;
    e.preventDefault();
    e.stopPropagation();
    box.click();
}, true);

/* ---- Phone tab bars: whole tabs at both ends, open tab in view -----------
 * On a phone a tab bar scrolls sideways and snaps to tab starts (see the CSS).
 * Each bar gets --df-tabs-tail, room after the last tab so the far end is a
 * snap place too. A page opened on a tab past the edge (?tab=, a remembered
 * tab) scrolls the bar to it, and so does a tap on a half-shown tab. */
const phoneWidth = matchMedia('(max-width: 39.9375rem)');
function tabBar(bar, centre) {
    if (bar.closest('.fi-page:has(#df-fleet)')) return;
    const tabs = [...bar.querySelectorAll('.fi-tabs-item')];
    if (!tabs.length) return;
    if (!phoneWidth.matches) {
        bar.style.removeProperty('--df-tabs-tail');
        bar.style.removeProperty('--df-tabs-pad');
        bar.style.removeProperty('--df-tabs-max');
        return;
    }
    const pad = parseFloat(getComputedStyle(bar).paddingLeft) || 0;
    if (bar.style.getPropertyValue('--df-tabs-pad') !== `${pad}px`) bar.style.setProperty('--df-tabs-pad', `${pad}px`);
    // No tab wider than the bar (a long label at larger text): it could never sit whole.
    const max = `${Math.max(0, Math.floor(bar.clientWidth - 2 * pad))}px`;
    if (bar.style.getPropertyValue('--df-tabs-max') !== max) bar.style.setProperty('--df-tabs-max', max);
    const origin = bar.getBoundingClientRect().left + bar.clientLeft - bar.scrollLeft;
    const starts = tabs.map((t) => t.getBoundingClientRect().left - origin);
    const lastEnd = tabs.at(-1).getBoundingClientRect().right - origin;
    const tail = tabsTail(starts, lastEnd, pad, bar.clientWidth);
    if (bar.style.getPropertyValue('--df-tabs-tail') !== `${tail}px`) bar.style.setProperty('--df-tabs-tail', `${tail}px`);
    const open = centre && (typeof centre === 'object' ? centre : bar.querySelector('.fi-tabs-item.fi-active'));
    if (open && bar.scrollWidth > bar.clientWidth) {
        const at = open.getBoundingClientRect().left - origin;
        bar.scrollTo({ left: tabScrollLeft(at, open.offsetWidth, bar.clientWidth, bar.scrollWidth), behavior: centre === true ? 'instant' : 'smooth' });
    }
}
function tabBars(centre) {
    for (const bar of document.querySelectorAll('.fi-tabs')) tabBar(bar, centre);
}
// Filament marks the open tab once Alpine has run: measure after that.
const tabBarsSoon = (centre) => requestAnimationFrame(() => requestAnimationFrame(() => tabBars(centre)));
document.addEventListener('alpine:initialized', () => tabBarsSoon(true));
window.addEventListener('load', () => tabBarsSoon(true));
document.addEventListener('livewire:navigated', () => tabBarsSoon(true));
phoneWidth.addEventListener('change', () => tabBarsSoon(true));
let tabResize = 0;
window.addEventListener('resize', () => {
    clearTimeout(tabResize);
    tabResize = setTimeout(() => tabBars(false), 150);
}, { passive: true });
document.addEventListener('click', (e) => {
    const tab = e.target.closest?.('.fi-tabs-item');
    const bar = tab?.closest('.fi-tabs');
    if (bar) requestAnimationFrame(() => tabBar(bar, tab));
});
// A Livewire update can re-render a bar (list tabs, a saved form): measure again.
document.addEventListener('livewire:init', () => {
    window.Livewire?.hook?.('commit', ({ succeed }) => succeed(() => tabBarsSoon(false)));
});
if (window.Livewire?.hook) window.Livewire.hook('commit', ({ succeed }) => succeed(() => tabBarsSoon(false)));
