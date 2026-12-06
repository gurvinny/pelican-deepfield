// Defects the fleet logic tests must catch. See scripts/mutate.mjs.
export const TARGET = 'resources/js/lib/fleet.js';
export const RUNNER = 'node';
export const TESTS = ['tests/js/fleet.test.js'];

const BUCKET = 'bucketOf maps every Pelican state and treats unknown states as busy';
const ICON = 'stateFromIcon reads the icon, its colour and the heart-x ambiguity';
const POWER = 'powerFor: permissions, conflicts, pending and each state';
const TONE = 'toneOf: thresholds at exactly 75 and 90';
const BYTES = 'formatBytes picks MiB, GiB, TiB and steps up at the rounding edge';
const CPU = 'readGauge: CPU at 0, the thresholds, 100 and over the limit';
const PRINTED = 'readGauge: the tone follows the printed percent, not the hidden decimals';
const NEARLY = 'readGauge: nearly full never prints 100%, full does';
const UNLIMITED = 'readGauge: unlimited limits (∞) show no ratio and no capacity';
const SIZES = 'readGauge: sizes reformatted from bytes (MiB, GiB, TiB)';
const LOCALE = 'readGauge: locale-formatted labels still parse';
const BAD = 'readGauge: bad attributes never produce NaN';
const TALLY = 'tallyFleet: counts the whole ownership group, live buckets win';
const LABEL = "stateFromLabel maps the tooltip back through the panel's own state names";

export const MUTATIONS = [
    ['unknown state counts as offline', "? BUCKETS[state] : 'busy')", "? BUCKETS[state] : 'offline')", BUCKET],
    ['created is not startable', "new Set(['offline', 'exited', 'dead', 'created'])", "new Set(['offline', 'exited', 'dead'])", POWER],
    ['heart-up ignores its colour', "(c === 'primary' ? 'restoring_backup' : 'starting')", "'starting'", ICON],
    ['heart-x ambiguity dropped', "if (state === 'offline' && HEART_X.has(knownState)) return knownState;", '', ICON],
    ['unknown icon reads as offline', 'if (!icon || !Object.hasOwn(ICON_STATES, icon)) return null;', "if (!icon) return null; if (!Object.hasOwn(ICON_STATES, icon)) return 'offline';", ICON],
    ['label match is case sensitive', "replace(/\\s+/g, ' ').toLowerCase();", "replace(/\\s+/g, ' ');", LABEL],
    ['conflict still offers power', 'if (!entry || entry.conflict || !(entry.start || entry.stop)) return null;', 'if (!entry || !(entry.start || entry.stop)) return null;', POWER],
    ['pending is not busy', 'if (pending) return { action: null, busy: true };', '', POWER],
    ['running offers stop without permission', "return entry.stop ? { action: 'stop' } : null;", "return { action: 'stop' };", POWER],
    ['warning from above 75', 'percent >= WARN ? ', 'percent > WARN ? ', TONE],
    ['critical from above 90', 'percent >= CRIT ? ', 'percent > CRIT ? ', TONE],
    ['no step up at the rounding edge', 'Math.round(n * 10) / 10 >= step', 'n >= step', BYTES],
    ['always one decimal', 'const digits = n < 100 ? 1 : 0;', 'const digits = 1;', BYTES],
    ['nearly full may print 100%', 'Math.min(99.9, Math.round(ratio * 1000) / 10)', 'Math.round(ratio * 1000) / 10', NEARLY],
    ['over the limit is not flagged', 'over: ratio != null && ratio > 1,', 'over: false,', CPU],
    ['fill not clamped at 100', 'fill: ratio == null ? 0 : Math.min(100, Math.max(0, ratio * 100)),', 'fill: ratio == null ? 0 : Math.max(0, ratio * 100),', CPU],
    ['tone from the unrounded ratio', 'tone: toneOf(percent),', 'tone: toneOf(ratio == null ? null : ratio * 100),', PRINTED],
    ['infinity limit read as a number', "const unlimited = /∞/.test(limitText) || limitText.trim() === '';", "const unlimited = limitText.trim() === '';", UNLIMITED],
    ['negative usage kept', 'Math.max(0, Number(now))', 'Number(now)', BAD],
    ['NaN usage kept', 'const used = Number.isFinite(Number(now)) ? Math.max(0, Number(now)) : 0;', 'const used = Math.max(0, Number(now));', BAD],
    ['sizes keep the label unit', "const binary = /iB$/.test(labelUnit) || (labelUnit === 'Bytes' && !/\\d\\s*[KMGTPEZY]B\\b/.test(limitText));", 'const binary = true;', SIZES],
    ['locale digits not parsed', "m = usedText.trim().match(/^([-+]?[\\d.,\\s]*\\d)\\s*(.*)$/)", "m = usedText.trim().match(/^([-+]?\\d+)\\s*(.*)$/)", LOCALE],
    ['tally ignores live buckets', 'const b = live.get(key) || s.bucket;', 'const b = s.bucket;', TALLY],
    ['tally ignores ownership', "if (group === 'my' && !s.mine) continue;", '', TALLY],
];

export const SURVIVORS = {};
