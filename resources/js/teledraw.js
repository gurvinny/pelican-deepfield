/* Live telemetry, drawn. Three ring gauges (CPU, memory, disk) on springs,
 * and three labelled bands on one two-minute timeline: CPU and memory,
 * network (in above the midline, out below) and disk I/O (read above, write
 * below). Everything here draws into the canvas it is given and keeps its
 * motion state in view.springs / view.scales, so the page owns the loop and
 * the data, and this file owns the look. */
import {
    springStep, levelMix, peakOf, teleLayout, bandBoxes, showTags, formatRate, niceScale, approach, valueAt,
    GAUGE_START, GAUGE_SWEEP,
} from './lib/telemetry.js';

const WINDOW = 120000;
const LEVEL_VAR = { ok: '--df-ok', warn: '--df-warn', bad: '--df-bad', idle: '--df-ink-3' };
const FALLBACK = {
    '--df-tele-mem': 'rgb(146 84 255)', '--df-tele-in': '#34d399', '--df-tele-out': '#38bdf8',
    '--df-tele-read': '#fbbf24', '--df-tele-write': '#f472b6',
};
const NOT_REPORTED = 'Not reported by this node';

const pct = (v) => (v == null ? '—' : `${Math.round(v * 100)}%`);
const lastValue = (h) => (h && h.length ? h[h.length - 1].v : null);
const angle = (f) => GAUGE_START + GAUGE_SWEEP * Math.max(0, Math.min(1, f));

export function drawTelemetry(ctx, size, model, view, css) {
    const W = size.w;
    const H = size.h;
    ctx.clearRect(0, 0, W, H);
    if (W < 120 || H < 120 || !model) return { plots: [] };
    const colour = (name) => css(name) || FALLBACK[name] || '#888';
    const d = {
        ctx, W, H, view, colour,
        mono: css('--df-font-mono') || 'monospace',
        ui: css('--df-font-ui') || 'sans-serif',
        fs: (k) => Math.max(10, Math.min(W, 520) * k),
        off: model.state === 'offline',
        now: view.now,
        plots: [],
    };
    const sp = view.springs;
    const aliveTarget = d.off ? 0.35 : 1;
    sp.alive = view.dt == null || sp.alive == null ? aliveTarget : approach(sp.alive, aliveTarget, view.dt, 400);
    d.alive = sp.alive;

    // Gauges: each follows its reading on a spring; coming up sweeps them to full first.
    const shown = {};
    for (const key of ['cpu', 'memory', 'disk']) {
        const fill = model.gauges[key].fill;
        const drains = d.off && key !== 'disk';
        const target = view.sweeping ? 1 : drains ? 0 : fill;
        const prev = sp[key] ?? { x: 0, v: 0 };
        sp[key] = view.dt == null ? { x: target ?? 0, v: 0 } : springStep(prev, target, view.dt);
        if (drains) shown[key] = sp[key].x < 0.02 ? null : Math.max(0, sp[key].x);
        else shown[key] = fill == null && !view.sweeping ? null : Math.max(0, sp[key].x);
    }

    const side = teleLayout(W, H) === 'side';
    const GW = side ? Math.min(W * 0.4, H * 1.45) : W;
    const BX = side ? GW + Math.max(16, W * 0.02) : 0;
    const BW = W - BX;
    const r = side
        ? Math.max(26, Math.min(GW / 6 - 18, H * 0.2, 60))
        : Math.max(22, Math.min(W / 6 - 18, H * 0.1, 60));
    const cy = side ? H / 2 - Math.max(8, r * 0.2) : r + Math.max(10, r * 0.3);
    // Small gauges put their name under the ring, where the ticks cannot touch it.
    const compact = r < 44;
    const nameY = compact ? cy + r * 1.05 + 6 : cy + r * 0.72;
    const subY = compact ? nameY + 13 : cy + r + Math.max(16, r * 0.36);
    const cellW = GW / 3 - 6;
    [['cpu', 'CPU'], ['memory', 'MEMORY'], ['disk', 'DISK']].forEach(([key, label], i) => {
        const g = model.gauges[key];
        const drained = d.off && key !== 'disk';
        gauge(d, GW / 6 * (2 * i + 1), cy, r, {
            f: shown[key],
            text: shown[key] == null && !drained ? g.number : null,
            label,
            sub: drained ? 'offline' : g.sub,
            peak: key === 'disk' || d.off ? null : peakOf(model.history[key], d.now, WINDOW),
            nameY, subY, cellW,
        });
    });

    // Bands.
    const top = side ? 0 : subY + 6 + Math.max(8, H * 0.02);
    const axis = 18;
    const gap = Math.max(10, H * 0.022);
    const [b1, b2, b3] = bandBoxes({ x: BX, y: top, w: BW, h: H - top - axis }, gap);
    const hv = view.hover;
    const tHover = hv && hv.y > top && hv.x > BX && hv.x <= W ? d.now - (1 - (hv.x - BX) / BW) * WINDOW : null;
    const h = model.history;
    const at = (key, fmt) => () => fmt(tHover == null ? lastValue(h[key]) : valueAt(h[key], tHover));

    const mem = colour('--df-tele-mem');
    const accent = colour('--df-accent');
    band(d, b1, 'CPU · Memory', [['CPU', at('cpu', pct), accent], ['MEM', at('memory', pct), mem]], tHover, (p) => {
        grid(d, p, [0.25, 0.5, 0.75]);
        if (!h.cpu.length && !h.memory.length && !d.off) note(d, p, 'Awaiting telemetry');
        area(d, points(d, h.memory, p, 1, -1), mem, p.y + p.h);
        area(d, points(d, h.cpu, p, 1, -1), accent, p.y + p.h);
        for (const [key, c] of [['cpu', accent], ['memory', mem]]) {
            const v = lastValue(h[key]);
            if (v != null) livePoint(d, p.x + p.w, p.y + p.h - Math.min(1, v) * p.h, c);
        }
        pill(d, p, '100%');
    });
    const none = () => '—';
    const nIn = colour('--df-tele-in');
    const nOut = colour('--df-tele-out');
    band(d, b2, 'Network', [['IN', model.absent.net ? none : at('rx', formatRate), nIn], ['OUT', model.absent.net ? none : at('tx', formatRate), nOut]], tHover,
        (p) => (model.absent.net ? note(d, p, NOT_REPORTED) : mirrored(d, p, h, ['rx', 'tx'], [nIn, nOut], 'net', ['IN', 'OUT'])));
    const rd = colour('--df-tele-read');
    const wr = colour('--df-tele-write');
    band(d, b3, 'Disk I/O', [['READ', model.absent.io ? none : at('read', formatRate), rd], ['WRITE', model.absent.io ? none : at('write', formatRate), wr]], tHover,
        (p) => (model.absent.io ? note(d, p, NOT_REPORTED) : mirrored(d, p, h, ['read', 'write'], [rd, wr], 'io', ['READ', 'WRITE'])));

    // Time axis.
    ctx.font = `500 ${d.fs(0.017)}px ${d.mono}`;
    ctx.fillStyle = colour('--df-ink-3');
    ctx.textBaseline = 'bottom';
    ctx.textAlign = 'left';
    ctx.fillText('−2 min', BX, H);
    ctx.textAlign = 'right';
    ctx.fillText(tHover != null ? `−${Math.round((d.now - tHover) / 1000)}s` : 'now', W, H);

    if (d.off) offlineCard(d, b1);
    return { plots: d.plots };
}

function levelColour(d, f) {
    const m = levelMix(f);
    const from = d.colour(LEVEL_VAR[m.from]);
    if (m.from === m.to) return from;
    return `color-mix(in oklab, ${d.colour(LEVEL_VAR[m.to])} ${Math.round(m.t * 100)}%, ${from})`;
}

function gauge(d, cx, cy, r, { f, text, label, sub, peak, nameY, subY, cellW }) {
    const { ctx, view } = d;
    const col = levelColour(d, f);
    const lw = Math.max(5, r * 0.13);
    const edge = d.colour('--df-glass-edge');
    // A slow breathing halo while the server runs (dark mode, motion allowed).
    if (f != null && !d.off && view.dark && view.motion) {
        const b = 0.5 + 0.5 * Math.sin(d.now / 900 + cx);
        const g = ctx.createRadialGradient(cx, cy, r * 0.3, cx, cy, r * 1.35);
        g.addColorStop(0, `color-mix(in oklab, ${col} ${(6 + b * 6).toFixed(1)}%, transparent)`);
        g.addColorStop(1, 'transparent');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
        ctx.fill();
    }
    // Track.
    ctx.lineCap = 'round';
    ctx.lineWidth = lw;
    ctx.strokeStyle = edge;
    ctx.beginPath();
    ctx.arc(cx, cy, r, GAUGE_START, GAUGE_START + GAUGE_SWEEP);
    ctx.stroke();
    // Tick ring: 36 segments, lit up to the value.
    const N = 36;
    const tr = r + lw * 0.5 + Math.max(4, r * 0.1);
    const tl = Math.max(3, r * 0.08);
    ctx.lineWidth = Math.max(1.2, r * 0.03);
    ctx.lineCap = 'butt';
    for (let i = 0; i <= N; i++) {
        const p = i / N;
        const a = angle(p);
        const on = f != null && p <= f + 1e-6;
        ctx.strokeStyle = on ? col : edge;
        ctx.globalAlpha = on ? 0.55 + 0.45 * (p / Math.max(f, 0.01)) : (i % 9 === 0 ? 0.9 : 0.5);
        const l = i % 9 === 0 ? tl * 1.7 : tl;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * tr, cy + Math.sin(a) * tr);
        ctx.lineTo(cx + Math.cos(a) * (tr + l), cy + Math.sin(a) * (tr + l));
        ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Value arc: accent into the level colour, then the head.
    if (f != null && f > 0.003) {
        const accent = d.colour('--df-accent');
        let g;
        if (typeof ctx.createConicGradient === 'function') {
            g = ctx.createConicGradient(GAUGE_START, cx, cy);
            g.addColorStop(0, accent);
            g.addColorStop(Math.min(1, f) * 0.75, col);
            g.addColorStop(1, col);
        } else {
            g = col;
        }
        ctx.strokeStyle = g;
        ctx.lineCap = 'round';
        ctx.lineWidth = lw;
        if (view.dark) { ctx.shadowColor = col; ctx.shadowBlur = 14; }
        ctx.beginPath();
        ctx.arc(cx, cy, r, GAUGE_START, angle(f));
        ctx.stroke();
        ctx.shadowBlur = 0;
        const a = angle(f);
        ctx.fillStyle = view.dark ? '#fff' : d.colour('--df-ink');
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, lw * 0.32, 0, Math.PI * 2);
        ctx.fill();
    }
    // Peak hold: the two-minute high.
    if (peak != null) {
        const a = angle(peak);
        ctx.strokeStyle = d.colour('--df-ink');
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - lw * 0.7), cy + Math.sin(a) * (r - lw * 0.7));
        ctx.lineTo(cx + Math.cos(a) * (r + lw * 0.7), cy + Math.sin(a) * (r + lw * 0.7));
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    // Readout: the number rides the spring, so it rolls instead of jumping.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (f != null) {
        const num = String(Math.min(100, Math.round(f * 100)));
        ctx.font = `500 ${Math.max(14, r * 0.5)}px ${d.mono}`;
        ctx.fillStyle = d.colour('--df-ink');
        const nw = ctx.measureText(num).width;
        ctx.fillText(num, cx - r * 0.09, cy - r * 0.04);
        ctx.font = `500 ${Math.max(10, r * 0.22)}px ${d.mono}`;
        ctx.fillStyle = d.colour('--df-ink-3');
        ctx.fillText('%', cx - r * 0.09 + nw / 2 + r * 0.14, cy - r * 0.02);
    } else {
        // No fill: an unlimited amount on the bare track, or a dash.
        const t = text && text !== '—' ? text : '—';
        ctx.font = `500 ${t === '—' ? Math.max(14, r * 0.5) : Math.max(11, r * 0.28)}px ${d.mono}`;
        ctx.fillStyle = d.colour(t === '—' ? '--df-ink-3' : '--df-ink');
        ctx.fillText(t, cx, cy - r * 0.04);
    }
    ctx.font = `650 ${Math.max(10, r * 0.2)}px ${d.ui}`;
    ctx.fillStyle = d.colour('--df-ink-2');
    ctx.fillText(label, cx, nameY, cellW);
    if (sub) {
        ctx.font = `500 ${Math.max(10, r * 0.19)}px ${d.mono}`;
        ctx.fillStyle = d.colour('--df-ink-3');
        ctx.fillText(sub, cx, subY, cellW);
    }
}

/* A band: title and value chips above, then the plot. */
function band(d, box, title, items, tHover, draw) {
    const { ctx } = d;
    const hh = Math.max(18, d.fs(0.026) + 8);
    const my = box.y + hh / 2;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `650 ${d.fs(0.02)}px ${d.ui}`;
    ctx.fillStyle = d.colour('--df-ink-2');
    ctx.fillText(title.toUpperCase(), box.x, my);
    let rx = box.x + box.w;
    ctx.textAlign = 'right';
    for (const [name, val, col] of [...items].reverse()) {
        const v = val();
        ctx.font = `500 ${d.fs(0.021)}px ${d.mono}`;
        ctx.fillStyle = d.colour('--df-ink');
        ctx.fillText(v, rx, my);
        rx -= ctx.measureText(v).width + 5;
        ctx.font = `600 ${d.fs(0.017)}px ${d.ui}`;
        ctx.fillStyle = col;
        ctx.fillText(name, rx, my);
        rx -= ctx.measureText(name).width + 6;
        ctx.beginPath();
        ctx.arc(rx - 2, my, 3, 0, Math.PI * 2);
        ctx.fill();
        rx -= 16;
    }
    const plot = { x: box.x, y: box.y + hh, w: box.w, h: Math.max(0, box.h - hh) };
    d.plots.push(plot.h);
    ctx.fillStyle = `color-mix(in oklab, ${d.colour('--df-ink')} ${d.view.dark ? 3 : 2.5}%, transparent)`;
    ctx.beginPath();
    ctx.roundRect(plot.x, plot.y, plot.w, plot.h, 6);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.rect(plot.x, plot.y, plot.w, plot.h);
    ctx.clip();
    draw(plot);
    ctx.restore();
    if (tHover != null) {
        const x = Math.round(plot.x + plot.w - ((d.now - tHover) / WINDOW) * plot.w) + 0.5;
        ctx.strokeStyle = d.colour('--df-ink-2');
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, plot.y);
        ctx.lineTo(x, plot.y + plot.h);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
}

function grid(d, box, lines) {
    const { ctx } = d;
    ctx.strokeStyle = d.colour('--df-glass-edge');
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    for (const p of lines) {
        const y = Math.round(box.y + box.h * p) + 0.5;
        ctx.beginPath();
        ctx.moveTo(box.x, y);
        ctx.lineTo(box.x + box.w, y);
        ctx.stroke();
    }
    ctx.setLineDash([]);
}

function note(d, p, text) {
    const { ctx } = d;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${d.fs(0.02)}px ${d.ui}`;
    ctx.fillStyle = d.colour('--df-ink-3');
    ctx.fillText(text, p.x + p.w / 2, p.y + p.h / 2, Math.max(10, p.w - 16));
}

/* Screen points of a series; null marks a break. dir -1 grows up from the
   bottom of the box, 1 grows down from its top. */
function points(d, history, box, max, dir) {
    const base = dir < 0 ? box.y + box.h : box.y;
    return history.map((s) => (s.v == null ? null : [
        box.x + box.w - ((d.now - s.t) / WINDOW) * box.w,
        base + dir * Math.min(1, Math.max(0, s.v) / max) * box.h,
    ]));
}

function trace(ctx, run) {
    ctx.moveTo(run[0][0], run[0][1]);
    for (let i = 1; i < run.length - 1; i++) {
        ctx.quadraticCurveTo(run[i][0], run[i][1], (run[i][0] + run[i + 1][0]) / 2, (run[i][1] + run[i + 1][1]) / 2);
    }
    ctx.lineTo(run[run.length - 1][0], run[run.length - 1][1]);
}

/* Line and soft fill toward base, one run per stretch without a gap. */
function area(d, P, colour, base) {
    const { ctx, view } = d;
    const runs = [];
    let run = [];
    for (const p of P) {
        if (!p) {
            if (run.length) runs.push(run);
            run = [];
        } else run.push(p);
    }
    if (run.length) runs.push(run);
    for (const r of runs) {
        if (r.length < 2) continue;
        const peak = r.reduce((m, p) => (Math.abs(p[1] - base) > Math.abs(m - base) ? p[1] : m), base);
        const g = ctx.createLinearGradient(0, peak, 0, base);
        g.addColorStop(0, `color-mix(in oklab, ${colour} ${view.dark ? 34 : 24}%, transparent)`);
        g.addColorStop(1, `color-mix(in oklab, ${colour} 0%, transparent)`);
        ctx.globalAlpha = d.alive;
        ctx.fillStyle = g;
        ctx.beginPath();
        trace(ctx, r);
        ctx.lineTo(r[r.length - 1][0], base);
        ctx.lineTo(r[0][0], base);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = colour;
        ctx.lineWidth = 1.6;
        ctx.lineJoin = 'round';
        if (view.dark) { ctx.shadowColor = colour; ctx.shadowBlur = 8; }
        ctx.beginPath();
        trace(ctx, r);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
    }
}

function livePoint(d, x, y, colour) {
    if (d.off) return;
    const { ctx } = d;
    ctx.fillStyle = colour;
    if (d.view.motion) {
        const p = 0.5 + 0.5 * Math.sin(d.now / 320);
        ctx.globalAlpha = 0.18 + 0.2 * p;
        ctx.beginPath();
        ctx.arc(x - 3, y, 4 + p * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.arc(x - 3, y, 2.4, 0, Math.PI * 2);
    ctx.fill();
}

/* The band's scale, on a small pill left of the live points. */
function pill(d, p, text) {
    const { ctx } = d;
    const size = d.fs(0.016);
    ctx.font = `500 ${size}px ${d.mono}`;
    const tw = ctx.measureText(text).width + 10;
    const th = size + 6;
    const x = p.x + p.w - tw - 14;
    const y = p.y + 3;
    ctx.fillStyle = d.view.dark ? 'rgb(12 18 32 / .78)' : 'rgb(255 255 255 / .82)';
    ctx.beginPath();
    ctx.roundRect(x, y, tw, th, 4);
    ctx.fill();
    ctx.fillStyle = d.colour('--df-ink-3');
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 5, y + th / 2);
}

/* In/out (read/write) mirrored about a midline, on one shared byte scale that
   eases between nice binary steps. */
function mirrored(d, p, h, keys, cols, sk, tags) {
    const { ctx, view } = d;
    let peak = 0;
    for (const k of keys) for (const s of h[k]) if (s.v != null && s.t >= d.now - WINDOW) peak = Math.max(peak, s.v);
    const target = niceScale(peak);
    const sc = view.scales;
    sc[sk] = view.dt == null || sc[sk] == null ? target : approach(sc[sk], target, view.dt, 600);
    const max = sc[sk];
    const mid = p.y + p.h / 2;
    grid(d, p, [0.5]);
    area(d, points(d, h[keys[0]], { ...p, h: p.h / 2 }, max, -1), cols[0], mid);
    area(d, points(d, h[keys[1]], { ...p, y: mid, h: p.h / 2 }, max, 1), cols[1], mid);
    const up = lastValue(h[keys[0]]);
    const down = lastValue(h[keys[1]]);
    if (up != null) livePoint(d, p.x + p.w, mid - Math.min(1, up / max) * p.h / 2, cols[0]);
    if (down != null) livePoint(d, p.x + p.w, mid + Math.min(1, down / max) * p.h / 2, cols[1]);
    if (showTags(p.h)) {
        ctx.font = `600 ${d.fs(0.016)}px ${d.ui}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = cols[0];
        ctx.fillText(`${tags[0]} ↑`, p.x + 6, p.y + 4);
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = cols[1];
        ctx.fillText(`${tags[1]} ↓`, p.x + 6, p.y + p.h - 4);
    }
    pill(d, p, `±${formatRate(max)}`);
}

function offlineCard(d, b) {
    const { ctx } = d;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2 + 8;
    const t1 = 'Server offline';
    const t2 = 'History stays; lines resume when it starts';
    ctx.font = `500 ${d.fs(0.02)}px ${d.ui}`;
    const w2 = Math.max(40, Math.min(b.w - 16, ctx.measureText(t2).width + 28));
    ctx.globalAlpha = Math.max(0, Math.min(1, (1 - d.alive) / 0.65));
    ctx.fillStyle = d.view.dark ? 'rgb(12 18 32 / .96)' : 'rgb(255 255 255 / .97)';
    ctx.beginPath();
    ctx.roundRect(cx - w2 / 2, cy - 24, w2, 48, 10);
    ctx.fill();
    ctx.strokeStyle = d.colour('--df-glass-edge');
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `650 ${d.fs(0.026)}px ${d.ui}`;
    ctx.fillStyle = d.colour('--df-bad');
    ctx.fillText(t1, cx, cy - 9);
    ctx.font = `500 ${d.fs(0.02)}px ${d.ui}`;
    ctx.fillStyle = d.colour('--df-ink-2');
    ctx.fillText(t2, cx, cy + 10, w2 - 16);
    ctx.globalAlpha = 1;
}
