// Defects the console telemetry tests must catch. See scripts/mutate.mjs.
export const TARGET = 'resources/js/lib/telemetry.js';
export const RUNNER = 'node';
export const TESTS = ['tests/js/telemetry.test.js'];

const AMOUNT = 'parseAmount reads Pelican units, both prefixes, and the unknown placeholder';
const DISK = 'parseReading: disk as Pelican lays it out (span text plus the trailing " / limit")';
const CPU = 'parseReading: CPU and memory, clamped to the gauge';
const LEVEL = 'level: Pelican card thresholds';
const HISTORY = 'pushSample keeps the window and skips readings that are not numbers';
const EASE = 'approach halves the distance every half-life, whatever the frame rate';
const GAUGE = 'gaugeAngle spans 270 degrees and clamps';
const STREAM = 'streamPoints puts the newest sample at the right edge and clamps height';

export const MUTATIONS = [
    ['thousands separators not stripped', ".trim().replace(/,/g, '');", '.trim();', AMOUNT],
    ['infinity not recognised', "if (t === '∞') return Infinity;", '', AMOUNT],
    ['binary prefix read as decimal', 'mib: 1024 ** 2,', 'mib: 1e6,', AMOUNT],
    ['zero limit gives a fraction', 'Number.isFinite(limit) && limit > 0', 'Number.isFinite(limit) && limit >= 0', DISK],
    ['infinite limit gives a fraction', 'limit != null && Number.isFinite(limit) && limit > 0', 'limit != null && limit > 0', DISK],
    ['percent without a limit has no fraction', "} else if (used != null && /%/.test(a ?? '')) {", '} else if (false) {', CPU],
    ['fraction not clamped', 'if (fraction != null) fraction = Math.max(0, Math.min(1, fraction));', '', CPU],
    ['warn above the threshold only', 'if (fraction >= warn) return', 'if (fraction > warn) return', LEVEL],
    ['bad from above the threshold only', 'if (fraction >= danger) return', 'if (fraction > danger) return', LEVEL],
    ['history keeps NaN', 'if (value != null && Number.isFinite(value)) history.push', 'if (value != null) history.push', HISTORY],
    ['history never trims', 'while (history.length && history[0].t < cutoff) history.shift();', '', HISTORY],
    ['easing ignores the frame time', 'Math.pow(0.5, dtMs / halfLifeMs)', 'Math.pow(0.5, 16 / halfLifeMs)', EASE],
    ['easing jumps from nothing to zero', 'if (current == null || target == null) return target;', 'if (current == null || target == null) return 0;', EASE],
    ['gauge not clamped', 'GAUGE_SWEEP * Math.max(0, Math.min(1, fraction ?? 0))', 'GAUGE_SWEEP * (fraction ?? 0)', GAUGE],
    ['stream newest at the left', 'x: x + w - ((now - s.t) / windowMs) * w,', 'x: x + ((now - s.t) / windowMs) * w,', STREAM],
    ['stream height not clamped', 'y: y + h - Math.max(0, Math.min(1, s.v)) * h,', 'y: y + h - s.v * h,', STREAM],
];

export const SURVIVORS = {};
