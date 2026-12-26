/*
 * Server list logic with no DOM: card state, power control, gauge readings
 * and the fleet tally. deepfield.js reads the page and calls these.
 */

/* Pelican's status icon (Tabler) and colour give the exact state live. */
export const ICON_STATES = {
    'heartbeat': () => 'running',
    'heart-up': (c) => (c === 'primary' ? 'restoring_backup' : 'starting'),
    'heart-plus': () => 'created',
    'heart-bolt': (c) => (c === 'primary' ? 'installing' : 'restarting'),
    'heart-exclamation': () => 'exited',
    'heart-pause': () => 'paused',
    'heart-x': () => 'offline',
    'heart-down': () => 'removing',
    'heart-search': () => 'missing',
    'heart-minus': () => 'stopping',
    'heart-cancel': () => 'suspended',
};

export const BUCKETS = {
    running: 'online',
    starting: 'busy', stopping: 'busy', restarting: 'busy', removing: 'busy', paused: 'busy', installing: 'busy', restoring_backup: 'busy',
    offline: 'offline', exited: 'offline', dead: 'offline', created: 'offline',
    suspended: 'unavailable', install_failed: 'unavailable', reinstall_failed: 'unavailable', missing: 'unavailable',
    unknown: 'unknown',
};
export const bucketOf = (state) => (Object.hasOwn(BUCKETS, state) ? BUCKETS[state] : 'busy');

/* Whether a card rises in when it first shows: not when the setting is off,
   and not when it loaded because the page was scrolled to it (#42). */
export const entrance = ({ on, scrolledTo }) => on && !scrolledTo;

export const STARTABLE = new Set(['offline', 'exited', 'dead', 'created']);
// heart-x covers offline, dead and both install failures: the server map tells them apart.
const HEART_X = new Set(['offline', 'dead', 'install_failed', 'reinstall_failed']);

/* The state behind a status icon, or null for an icon we do not know. */
export function stateFromIcon(icon, colour, knownState) {
    if (!icon || !Object.hasOwn(ICON_STATES, icon)) return null;
    const state = ICON_STATES[icon](colour);
    if (state === 'offline' && HEART_X.has(knownState)) return knownState;
    return state;
}

/* The state behind a status label (the icon's tooltip), using the panel's
   own names for each state, as sent with the fleet data. Case and spacing
   are ignored; null when no state has that name. Used when the icon cannot
   be read (some panels render it without its icon-tabler-* class). */
export function stateFromLabel(label, names) {
    const norm = (t) => String(t ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
    const want = norm(label);
    if (!want || !names) return null;
    for (const [state, name] of Object.entries(names)) {
        if (norm(name) === want) return state;
    }
    return null;
}

/* Which power control a card offers, if any. */
export function powerFor(entry, state, pending) {
    if (!entry || entry.conflict || !(entry.start || entry.stop)) return null;
    if (pending) return { action: null, busy: true };
    if (state === 'running') return entry.stop ? { action: 'stop' } : null;
    if (STARTABLE.has(state)) return entry.start ? { action: 'start' } : null;
    return { action: null, busy: false };
}

/* Amber from 75%, red from 90%, judged on the figure the card prints. */
export const WARN = 75;
export const CRIT = 90;
export function toneOf(percent) {
    if (percent == null) return 'normal';
    return percent >= CRIT ? 'critical' : percent >= WARN ? 'warning' : 'normal';
}

const BINARY = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
const DECIMAL = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/* Bytes as a short reading: MiB below 1 GiB, TiB from 1024 GiB. */
export function formatBytes(bytes, { binary = true, locale } = {}) {
    const units = binary ? BINARY : DECIMAL;
    const step = binary ? 1024 : 1000;
    let n = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
    let i = 2;
    n /= step ** 2;
    // Step up while the printed figure would reach the next unit (1023.97 MiB prints as 1 GiB).
    while (i < units.length - 1 && Math.round(n * 10) / 10 >= step) {
        n /= step;
        i++;
    }
    const digits = n < 100 ? 1 : 0;
    const value = new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n);
    return { value, unit: units[i] };
}

const SIZE_UNIT = /^(Bytes|[KMGTPEZY]i?B)$/;

/*
 * One gauge from Pelican's progressbar: aria-valuenow and aria-valuemax are
 * raw (CPU in percent of one core, memory and disk in bytes) and the label
 * is "used / limit", where a limit of ∞ means unlimited. Pelican prints
 * sizes in GiB always, so sizes are formatted here from the raw bytes.
 */
export function readGauge({ label = '', now, max, locale } = {}) {
    const [usedText = '', limitText = ''] = String(label).split(/\s+\/\s+/);
    const unlimited = /∞/.test(limitText) || limitText.trim() === '';
    const used = Number.isFinite(Number(now)) ? Math.max(0, Number(now)) : 0;
    const cap = Number(max);
    const m = usedText.trim().match(/^([-+]?[\d.,\s]*\d)\s*(.*)$/);
    const labelUnit = m ? m[2].trim() : '';
    const ratio = !unlimited && Number.isFinite(cap) && cap > 0 ? used / cap : null;
    // Short of full never prints as 100% (99.997% reads 99.9%).
    const percent = ratio == null ? null : ratio < 1 ? Math.min(99.9, Math.round(ratio * 1000) / 10) : Math.round(ratio * 1000) / 10;
    const fmt = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
    const base = {
        ratio,
        percent,
        percentText: percent == null ? '—' : `${fmt.format(percent)}%`,
        fill: ratio == null ? 0 : Math.min(100, Math.max(0, ratio * 100)),
        over: ratio != null && ratio > 1,
        tone: toneOf(percent),
    };

    if (SIZE_UNIT.test(labelUnit)) {
        const binary = /iB$/.test(labelUnit) || (labelUnit === 'Bytes' && !/\d\s*[KMGTPEZY]B\b/.test(limitText));
        const v = formatBytes(used, { binary, locale });
        const c = unlimited || !(cap > 0) ? null : formatBytes(cap, { binary, locale });
        return { ...base, value: v.value, unit: v.unit, capacity: c ? `${c.value} ${c.unit}` : null };
    }
    if (labelUnit === '%') {
        return {
            ...base,
            value: fmt.format(Math.round(used)),
            unit: '%',
            capacity: unlimited || !(cap > 0) ? null : `${fmt.format(Math.round(cap))}%`,
        };
    }
    // Anything else (a label we cannot read): show Pelican's own words.
    return { ...base, value: m ? m[1] : usedText.trim(), unit: labelUnit, capacity: unlimited ? null : limitText.trim() };
}

/* The ownership group the server list shows: Livewire's activeTab once the
   component is up; before that, the ?tab= it reads its tab from (else at
   boot a page opened on All Servers counted My Servers, found none, hid the
   fleet strip and showed it again a moment later: the list jumped 84px);
   then My Servers when the list has tabs, All when it has none. */
export function groupOf(livewireTab, search, hasTabs) {
    const ok = (t) => t === 'my' || t === 'other' || t === 'all';
    if (ok(livewireTab)) return livewireTab;
    const q = new URLSearchParams(search || '').get('tab');
    if (ok(q)) return q;
    return hasTabs ? 'my' : 'all';
}

/* Count the servers of one ownership group by bucket. `live` maps a server
   key to the bucket its card shows now and wins over the page-load bucket. */
export function tallyFleet(servers, group, live = new Map()) {
    const tally = { total: 0, online: 0, busy: 0, offline: 0, unavailable: 0 };
    const keys = Object.keys(servers || {});
    if (keys.length) {
        for (const key of keys) {
            const s = servers[key];
            if (group === 'my' && !s.mine) continue;
            if (group === 'other' && s.mine) continue;
            tally.total++;
            const b = live.get(key) || s.bucket;
            if (Object.hasOwn(tally, b) && b !== 'total') tally[b]++;
        }
        return tally;
    }
    for (const b of live.values()) {
        tally.total++;
        if (Object.hasOwn(tally, b) && b !== 'total') tally[b]++;
    }
    return tally;
}
