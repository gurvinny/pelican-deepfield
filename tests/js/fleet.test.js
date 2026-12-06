import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    bucketOf, stateFromIcon, stateFromLabel, powerFor, toneOf, formatBytes, readGauge, tallyFleet, ICON_STATES, BUCKETS,
} from '../../resources/js/lib/fleet.js';

const GiB = 1024 ** 3;
const MiB = 1024 ** 2;

/* Pelican's own labels: sizes always in GiB with 2 decimals, CPU with 0. */
const mem = (used, limit) => `${used} / ${limit}`;

test('bucketOf maps every Pelican state and treats unknown states as busy', () => {
    assert.equal(bucketOf('running'), 'online');
    for (const s of ['starting', 'stopping', 'restarting', 'removing', 'paused', 'installing', 'restoring_backup']) assert.equal(bucketOf(s), 'busy', s);
    for (const s of ['offline', 'exited', 'dead', 'created']) assert.equal(bucketOf(s), 'offline', s);
    for (const s of ['suspended', 'install_failed', 'reinstall_failed', 'missing']) assert.equal(bucketOf(s), 'unavailable', s);
    assert.equal(bucketOf('unknown'), 'unknown');
    assert.equal(bucketOf('something_new'), 'busy');
    assert.equal(bucketOf('toString'), 'busy', 'prototype keys are not states');
});

test('every icon state lands in a bucket the strip counts', () => {
    for (const [icon, fn] of Object.entries(ICON_STATES)) {
        for (const colour of [undefined, 'primary', 'warning']) {
            const s = fn(colour);
            assert.ok(Object.hasOwn(BUCKETS, s), `${icon}/${colour} -> ${s}`);
        }
    }
});

test('stateFromIcon reads the icon, its colour and the heart-x ambiguity', () => {
    assert.equal(stateFromIcon('heartbeat', 'success'), 'running');
    assert.equal(stateFromIcon('heart-up', 'warning'), 'starting');
    assert.equal(stateFromIcon('heart-up', 'primary'), 'restoring_backup');
    assert.equal(stateFromIcon('heart-bolt', 'primary'), 'installing');
    assert.equal(stateFromIcon('heart-bolt', 'warning'), 'restarting');
    assert.equal(stateFromIcon('heart-cancel', 'danger'), 'suspended');
    assert.equal(stateFromIcon('heart-x', 'danger'), 'offline');
    assert.equal(stateFromIcon('heart-x', 'danger', 'install_failed'), 'install_failed');
    assert.equal(stateFromIcon('heart-x', 'danger', 'dead'), 'dead');
    assert.equal(stateFromIcon('heart-x', 'danger', 'running'), 'offline', 'a stale running entry does not override the icon');
    assert.equal(stateFromIcon('heartbeat', 'success', 'install_failed'), 'running', 'only heart-x defers to the map');
    assert.equal(stateFromIcon(undefined), null, 'lazy placeholder has no icon');
    assert.equal(stateFromIcon('heart-unknown'), null);
    assert.equal(stateFromIcon('constructor'), null);
});

test('powerFor: permissions, conflicts, pending and each state', () => {
    const both = { start: true, stop: true };
    assert.equal(powerFor(null, 'running'), null);
    assert.equal(powerFor({ ...both, conflict: true }, 'offline'), null, 'installing/suspended: console only');
    assert.equal(powerFor({ start: false, stop: false }, 'offline'), null, 'no power permission: no button');
    assert.deepEqual(powerFor(both, 'running'), { action: 'stop' });
    assert.deepEqual(powerFor(both, 'offline'), { action: 'start' });
    for (const s of ['exited', 'dead', 'created']) assert.deepEqual(powerFor(both, s), { action: 'start' }, s);
    assert.deepEqual(powerFor(both, 'starting'), { action: null, busy: false }, 'changing state: disabled');
    assert.deepEqual(powerFor(both, 'running', true), { action: null, busy: true }, 'pending wins');
    assert.equal(powerFor({ start: true, stop: false }, 'running'), null, 'start-only user cannot stop');
    assert.deepEqual(powerFor({ start: true, stop: false }, 'offline'), { action: 'start' });
    assert.equal(powerFor({ start: false, stop: true }, 'offline'), null, 'stop-only user cannot start');
    assert.deepEqual(powerFor({ start: false, stop: true }, 'running'), { action: 'stop' });
});

test('toneOf: thresholds at exactly 75 and 90', () => {
    assert.equal(toneOf(null), 'normal');
    assert.equal(toneOf(0), 'normal');
    assert.equal(toneOf(74.9), 'normal');
    assert.equal(toneOf(75), 'warning');
    assert.equal(toneOf(89.9), 'warning');
    assert.equal(toneOf(90), 'critical');
    assert.equal(toneOf(100), 'critical');
    assert.equal(toneOf(250), 'critical');
});

test('formatBytes picks MiB, GiB, TiB and steps up at the rounding edge', () => {
    const f = (b, o) => { const r = formatBytes(b, { locale: 'en', ...o }); return `${r.value} ${r.unit}`; };
    assert.equal(f(0), '0 MiB');
    assert.equal(f(-5), '0 MiB');
    assert.equal(f(NaN), '0 MiB');
    assert.equal(f(512 * 1024), '0.5 MiB');
    assert.equal(f(512 * MiB), '512 MiB');
    assert.equal(f(1023.97 * MiB), '1 GiB', 'never prints 1,024 MiB');
    assert.equal(f(1.5 * GiB), '1.5 GiB');
    assert.equal(f(99.94 * GiB), '99.9 GiB');
    assert.equal(f(512 * GiB), '512 GiB');
    assert.equal(f(512.3 * GiB), '512 GiB', 'no decimal from 100 up');
    assert.equal(f(1023 * GiB), '1,023 GiB');
    assert.equal(f(1024 * GiB), '1 TiB');
    assert.equal(f(2.5 * 1024 * GiB), '2.5 TiB');
    assert.equal(f(4 * 1024 ** 5), '4 PiB');
    assert.equal(f(5e9, { binary: false }), '5 GB');
    assert.equal(f(1.5e12, { binary: false }), '1.5 TB');
    assert.equal(f(1.5 * GiB, { locale: 'de' }), '1,5 GiB');
    assert.equal(f(1023 * GiB, { locale: 'de' }), '1.023 GiB');
});

test('readGauge: CPU at 0, the thresholds, 100 and over the limit', () => {
    const cpu = (now, max) => readGauge({ label: `${now}% / ${max}%`, now, max, locale: 'en' });
    let g = cpu(0, 200);
    assert.equal(g.value, '0'); assert.equal(g.unit, '%'); assert.equal(g.capacity, '200%');
    assert.equal(g.percentText, '0%'); assert.equal(g.fill, 0); assert.equal(g.tone, 'normal');
    assert.equal(cpu(149.8, 200).tone, 'normal', '74.9%');
    assert.equal(cpu(150, 200).tone, 'warning', '75%');
    assert.equal(cpu(179.8, 200).tone, 'warning', '89.9%');
    assert.equal(cpu(180, 200).tone, 'critical', '90%');
    g = cpu(200, 200);
    assert.equal(g.percentText, '100%'); assert.equal(g.fill, 100); assert.equal(g.over, false);
    g = cpu(300, 200);
    assert.equal(g.percentText, '150%'); assert.equal(g.fill, 100, 'bar clamps'); assert.equal(g.over, true); assert.equal(g.tone, 'critical');
    assert.equal(g.value, '300');
});

test('readGauge: the tone follows the printed percent, not the hidden decimals', () => {
    // 74.96% prints as 75%: it must not print 75% in the calm colour.
    const g = readGauge({ label: '1 / 2', now: 74.96, max: 100, locale: 'en' });
    assert.equal(g.percentText, '75%');
    assert.equal(g.tone, 'warning');
    const h = readGauge({ label: '1 / 2', now: 74.94, max: 100, locale: 'en' });
    assert.equal(h.percentText, '74.9%');
    assert.equal(h.tone, 'normal');
});

test('readGauge: nearly full never prints 100%, full does', () => {
    const g = readGauge({ label: '1 / 2', now: 99.997, max: 100, locale: 'en' });
    assert.equal(g.percentText, '99.9%'); assert.equal(g.tone, 'critical');
    assert.equal(readGauge({ label: '1 / 2', now: 100, max: 100, locale: 'en' }).percentText, '100%');
    assert.equal(readGauge({ label: '1 / 2', now: 100.04, max: 100, locale: 'en' }).percentText, '100%');
});

test('readGauge: unlimited limits (∞) show no ratio and no capacity', () => {
    // Pelican sets max to the node total when the limit is 0, and prints ∞.
    let g = readGauge({ label: '35% / ∞', now: 35, max: 800, locale: 'en' });
    assert.equal(g.ratio, null); assert.equal(g.capacity, null); assert.equal(g.percentText, '—');
    assert.equal(g.tone, 'normal'); assert.equal(g.fill, 0); assert.equal(g.value, '35');
    g = readGauge({ label: mem('3.00 GiB', '∞'), now: 3 * GiB, max: 64 * GiB, locale: 'en' });
    assert.equal(g.capacity, null); assert.equal(g.value, '3'); assert.equal(g.unit, 'GiB');
    g = readGauge({ label: '3.00 GiB', now: 3 * GiB, max: 64 * GiB, locale: 'en' });
    assert.equal(g.ratio, null, 'a label without a limit reads as unlimited');
});

test('readGauge: sizes reformatted from bytes (MiB, GiB, TiB)', () => {
    let g = readGauge({ label: mem('0 Bytes', '4.00 GiB'), now: 0, max: 4 * GiB, locale: 'en' });
    assert.equal(`${g.value} ${g.unit}`, '0 MiB'); assert.equal(g.capacity, '4 GiB'); assert.equal(g.percentText, '0%');
    g = readGauge({ label: mem('0.50 GiB', '4.00 GiB'), now: 512 * MiB, max: 4 * GiB, locale: 'en' });
    assert.equal(`${g.value} ${g.unit}`, '512 MiB'); assert.equal(g.percentText, '12.5%');
    g = readGauge({ label: mem('2,048.00 GiB', '4,096.00 GiB'), now: 2048 * GiB, max: 4096 * GiB, locale: 'en' });
    assert.equal(`${g.value} ${g.unit}`, '2 TiB'); assert.equal(g.capacity, '4 TiB'); assert.equal(g.percentText, '50%');
    g = readGauge({ label: mem('900.00 GiB', '1,536.00 GiB'), now: 900 * GiB, max: 1536 * GiB, locale: 'en' });
    assert.equal(`${g.value} ${g.unit}`, '900 GiB'); assert.equal(g.capacity, '1.5 TiB', 'value and capacity convert independently');
    g = readGauge({ label: mem('5.00 GB', '10.00 GB'), now: 5e9, max: 1e10, locale: 'en' });
    assert.equal(`${g.value} ${g.unit}`, '5 GB', 'decimal prefix kept when the panel uses it');
    assert.equal(g.capacity, '10 GB');
    g = readGauge({ label: mem('4.10 GiB', '4.00 GiB'), now: 4.1 * GiB, max: 4 * GiB, locale: 'en' });
    assert.equal(g.over, true); assert.equal(g.percentText, '102.5%'); assert.equal(g.tone, 'critical');
});

test('readGauge: locale-formatted labels still parse', () => {
    const g = readGauge({ label: '2.048,00 GiB / 4.096,00 GiB', now: 1536 * GiB, max: 4096 * GiB, locale: 'de' });
    assert.equal(`${g.value} ${g.unit}`, '1,5 TiB');
    assert.equal(g.percentText, '37,5%');
    const fr = readGauge({ label: '1 024,00 GiB / ∞', now: 1024 * GiB, max: 0, locale: 'fr' });
    assert.equal(fr.unit, 'TiB'); assert.equal(fr.capacity, null);
});

test('readGauge: bad attributes never produce NaN', () => {
    const g = readGauge({ label: '', now: 'abc', max: null });
    assert.equal(g.ratio, null); assert.equal(g.fill, 0);
    const junk = readGauge({ label: '1% / 100%', now: 'abc', max: 100, locale: 'en' });
    assert.equal(junk.percentText, '0%', 'unreadable usage reads as zero'); assert.equal(junk.fill, 0);
    const h = readGauge({ label: '5% / 0%', now: 5, max: 0, locale: 'en' });
    assert.equal(h.ratio, null, 'zero max is not a ratio'); assert.equal(h.capacity, null);
    const n = readGauge({ label: '-3% / 100%', now: -3, max: 100, locale: 'en' });
    assert.equal(n.percentText, '0%'); assert.equal(n.value, '0');
    const odd = readGauge({ label: 'n/a / soon', now: 1, max: 2, locale: 'en' });
    assert.equal(odd.value, 'n/a'); assert.equal(odd.capacity, 'soon', 'unknown labels pass through');
});

test('tallyFleet: counts the whole ownership group, live buckets win', () => {
    const servers = {
        a: { mine: true, bucket: 'online' },
        b: { mine: true, bucket: 'offline' },
        c: { mine: false, bucket: 'unavailable' },
        d: { mine: false, bucket: 'busy' },
    };
    assert.deepEqual(tallyFleet(servers, 'all'), { total: 4, online: 1, busy: 1, offline: 1, unavailable: 1 });
    assert.deepEqual(tallyFleet(servers, 'my'), { total: 2, online: 1, busy: 0, offline: 1, unavailable: 0 });
    assert.deepEqual(tallyFleet(servers, 'other'), { total: 2, online: 0, busy: 1, offline: 0, unavailable: 1 });
    const live = new Map([['b', 'busy']]);
    assert.deepEqual(tallyFleet(servers, 'my', live), { total: 2, online: 1, busy: 1, offline: 0, unavailable: 0 });
    assert.deepEqual(tallyFleet({ x: { mine: true, bucket: 'total' } }, 'all'), { total: 1, online: 0, busy: 0, offline: 0, unavailable: 0 }, 'a bucket named total cannot double count');
    assert.deepEqual(tallyFleet({}, 'all', new Map([['p', 'online'], ['q', 'unknown']])), { total: 2, online: 1, busy: 0, offline: 0, unavailable: 0 });
    assert.deepEqual(tallyFleet(null, 'all'), { total: 0, online: 0, busy: 0, offline: 0, unavailable: 0 });
});

test('stateFromLabel maps the tooltip back through the panel\'s own state names', () => {
    const names = { running: 'Running', offline: 'Offline', starting: 'Starting', install_failed: 'Install Failed', stopping: 'Stopping' };
    assert.equal(stateFromLabel('Offline', names), 'offline');
    assert.equal(stateFromLabel('  running ', names), 'running', 'spacing and case ignored');
    assert.equal(stateFromLabel('Install  Failed', names), 'install_failed');
    assert.equal(stateFromLabel('Läuft', { running: 'Läuft' }), 'running', 'any language the panel sends');
    assert.equal(stateFromLabel('Exploding', names), null);
    assert.equal(stateFromLabel('', names), null);
    assert.equal(stateFromLabel('Offline', null), null);
});
