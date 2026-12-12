/* The console page's live telemetry: readings parsed from Pelican's stat
   spans, a rolling history, and the geometry of the gauges and the stream
   chart. Kept free of the DOM so it can be tested. */

const UNITS = {
    b: 1,
    kb: 1e3, mb: 1e6, gb: 1e9, tb: 1e12,
    kib: 1024, mib: 1024 ** 2, gib: 1024 ** 3, tib: 1024 ** 4,
};

/* "1.5 GiB" -> bytes, "12.3 %" -> 12.3, "∞" -> Infinity; null when it is
   not a reading yet (Pelican shows a placeholder until the socket reports). */
export function parseAmount(text) {
    const t = String(text ?? '').trim().replace(/,/g, '');
    if (!t) return null;
    if (t === '∞') return Infinity;
    const m = t.match(/^(-?\d+(?:\.\d+)?)\s*(%|[kmgt]?i?b)?$/i);
    if (!m) return null;
    const n = parseFloat(m[1]);
    const unit = (m[2] || '').toLowerCase();
    if (unit === '%' || unit === '') return n;
    return UNITS[unit] != null ? n * UNITS[unit] : null;
}

/* "used / limit" -> { used, limit, fraction }. With no finite limit, a
   percentage still gives a fraction of one core (CPU); anything else has
   none. */
export function parseReading(text) {
    const raw = String(text ?? '');
    const [a, b] = raw.split('/');
    const used = parseAmount(a);
    const limit = b === undefined ? null : parseAmount(b);
    let fraction = null;
    if (used != null && limit != null && Number.isFinite(limit) && limit > 0) {
        fraction = used / limit;
    } else if (used != null && /%/.test(a ?? '')) {
        fraction = used / 100;
    }
    if (fraction != null) fraction = Math.max(0, Math.min(1, fraction));
    return { used, limit, fraction };
}

/* Same thresholds Pelican's server cards use. */
export function level(fraction, warn = 0.7, danger = 0.9) {
    if (fraction == null) return 'idle';
    if (fraction >= danger) return 'bad';
    if (fraction >= warn) return 'warn';
    return 'ok';
}

/* Rolling history: append a sample and drop what has scrolled out. */
export function pushSample(history, t, value, windowMs) {
    if (value != null && Number.isFinite(value)) history.push({ t, v: value });
    const cutoff = t - windowMs - 2000;
    while (history.length && history[0].t < cutoff) history.shift();
    return history;
}

/* Frame-rate independent easing toward a target. */
export function approach(current, target, dtMs, halfLifeMs = 220) {
    if (current == null || target == null) return target;
    return target + (current - target) * Math.pow(0.5, dtMs / halfLifeMs);
}

/* A 270-degree gauge opening at the bottom: start and end angles in canvas
   radians, and the angle a fraction reaches. */
export const GAUGE_START = Math.PI * 0.75;
export const GAUGE_SWEEP = Math.PI * 1.5;
export function gaugeAngle(fraction) {
    return GAUGE_START + GAUGE_SWEEP * Math.max(0, Math.min(1, fraction ?? 0));
}

/* Points of a series in a chart box, newest at the right edge. */
export function streamPoints(history, now, windowMs, box) {
    const { x, y, w, h } = box;
    return history.map((s) => ({
        x: x + w - ((now - s.t) / windowMs) * w,
        y: y + h - Math.max(0, Math.min(1, s.v)) * h,
    }));
}

/* ---- 2.1.0: network and disk I/O, springs, band layout ---- */

/* Wings reports rx/tx/read/write as running totals. Turn them into bytes per
   second between neighbouring samples. The first sample has no rate, and a
   total that goes backwards (a restart reset it) is a gap, never a negative
   spike. */
export function rates(samples) {
    return samples.map((s, i) => {
        const p = samples[i - 1];
        if (!p || s.v == null || p.v == null) return { t: s.t, v: null };
        const dt = s.t - p.t;
        const dv = s.v - p.v;
        if (dt <= 0 || dv < 0) return { t: s.t, v: null };
        return { t: s.t, v: (dv / dt) * 1000 };
    });
}

const BIN = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];

export function formatBytes(b) {
    if (b == null || !Number.isFinite(b)) return '—';
    let v = Math.max(0, b);
    let u = 0;
    while (v >= 1024 && u < BIN.length - 1) {
        v /= 1024;
        u++;
    }
    return (u > 0 && v < 10 ? v.toFixed(1) : String(Math.round(v))) + ' ' + BIN[u];
}

export function formatRate(bps) {
    return bps == null || !Number.isFinite(bps) ? '—' : formatBytes(bps) + '/s';
}

/* Scale for a byte band: the smallest power of two at or above the peak,
   never under 1 KiB, so the axis reads 1, 2, 4... of a binary unit. */
export function niceScale(peak) {
    let s = 1024;
    while (s < peak) s *= 2;
    return s;
}

/* Gauge springs: slightly underdamped, stepped at 240 Hz so the motion is the
   same at any frame rate. dt is capped so a tab that slept for minutes does
   not kick the spring when it wakes. */
const SPRING_K = 90;
const SPRING_ZETA = 0.62;
const SPRING_H = 1 / 240;
const SPRING_DT_CAP = 64;
export function springStep(s, target, dtMs) {
    const k = SPRING_K;
    const c = 2 * Math.sqrt(k) * SPRING_ZETA;
    const goal = target ?? 0;
    let { x, v } = s;
    let t = Math.min(dtMs, SPRING_DT_CAP) / 1000;
    while (t > 1e-12) {
        const h = Math.min(t, SPRING_H);
        v += (-k * (x - goal) - c * v) * h;
        x += v * h;
        t -= h;
    }
    return { x, v };
}

/* Gauge colour as a mix between two levels: ok below 60%, sliding to warn by
   78%, to bad by 92%. */
export function levelMix(f) {
    if (f == null) return { from: 'idle', to: 'idle', t: 0 };
    if (f < 0.6) return { from: 'ok', to: 'ok', t: 0 };
    if (f < 0.78) return { from: 'ok', to: 'warn', t: (f - 0.6) / 0.18 };
    if (f < 0.92) return { from: 'warn', to: 'bad', t: (f - 0.78) / 0.14 };
    return { from: 'bad', to: 'bad', t: 0 };
}

/* Highest value inside the window (the gauge's peak-hold mark). */
export function peakOf(history, now, windowMs) {
    let m = null;
    for (const s of history) {
        if (s.v == null || s.t < now - windowMs) continue;
        m = m == null ? s.v : Math.max(m, s.v);
    }
    return m;
}

/* Gauges beside the bands when the pane is wide and short, above them
   otherwise. */
export function teleLayout(w, h) {
    return w >= 600 && w / h > 1.6 ? 'side' : 'stack';
}

/* CPU and memory, network, disk I/O: one area split 38/31/31 with gaps,
   never shorter in total than a readable floor. */
const BAND_SHARE = [0.38, 0.31, 0.31];
const BAND_FLOOR = 150;
export function bandBoxes(area, gap) {
    const total = Math.max(area.h - 2 * gap, BAND_FLOOR);
    let y = area.y;
    return BAND_SHARE.map((share) => {
        const box = { x: area.x, y, w: area.w, h: total * share };
        y += box.h + gap;
        return box;
    });
}

/* IN/OUT and READ/WRITE labels inside a plot only when it has room. */
export function showTags(plotH) {
    return plotH >= 64;
}

/* What a gauge shows for a parsed reading. A limit lets it fill; with no limit
   (or a zero one) bytes show the amount on the track alone. CPU with no limit
   stays a share of one core, as Pelican reports it. */
export function gaugeModel(reading, unit) {
    const { used, limit, fraction } = reading ?? {};
    if (used == null) return { fill: null, number: '—', sub: '' };
    const limited = limit > 0 && Number.isFinite(limit);
    if (unit === 'pct') {
        const pct = Math.round(used) + '%';
        const number = limited ? Math.round(fraction * 100) + '%' : pct;
        return { fill: fraction ?? null, number, sub: pct + ' / ' + (limited ? Math.round(limit) + '%' : 'no limit') };
    }
    if (!limited) return { fill: null, number: formatBytes(used), sub: formatBytes(used) + ' / no limit' };
    return { fill: fraction, number: Math.round(fraction * 100) + '%', sub: formatBytes(used) + ' / ' + formatBytes(limit) };
}

/* Which I/O bands have data. Without Pelican's ServerStats (older panels)
   neither does; a frame whose disk_io is null comes from Wings before
   beta28. No frame yet (server just started, or offline) is not absence. */
export function ioAbsent(hasStats, latest) {
    if (!hasStats) return { net: true, io: true };
    return { net: false, io: latest != null && (latest.read == null || latest.write == null) };
}

/* The sample nearest a time (the crosshair's reading). Nothing within 3 s
   reads as no value, and a gap stays a gap. */
export function valueAt(history, t) {
    let best = null;
    let d = 3000;
    for (const s of history) {
        const dd = Math.abs(s.t - t);
        if (dd <= d) {
            d = dd;
            best = s;
        }
    }
    return best ? best.v : null;
}

const lastValue = (h) => (h && h.length ? h[h.length - 1].v : null);

/* The canvas's accessible name: what a sighted user reads off it. */
export function teleLabel(model) {
    if (!model) return 'Live telemetry: waiting for the server';
    const { gauges: g, history: h, absent } = model;
    const parts = [`CPU ${g.cpu.number}`, `memory ${g.memory.number}`, `disk ${g.disk.number}`];
    parts.push(absent.net ? 'network not reported' : `network in ${formatRate(lastValue(h.rx))} out ${formatRate(lastValue(h.tx))}`);
    parts.push(absent.io ? 'disk I/O not reported' : `disk read ${formatRate(lastValue(h.read))} write ${formatRate(lastValue(h.write))}`);
    return parts.join(', ');
}

/* A ServerStats frame worth a rate: new (not the one already used) and from
   after the last reset. After a Livewire navigate, ServerStats can still hold
   the previous server's last frame until the new socket reports; pairing it
   with the new server's first frame would draw one bogus spike. */
export function freshFrame(frame, prev, since) {
    if (!frame || !Number.isFinite(frame.t)) return false;
    if (prev && frame.t === prev.t) return false;
    return frame.t >= since;
}
