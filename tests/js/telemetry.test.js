import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    parseAmount, parseReading, level, pushSample, approach, gaugeAngle, streamPoints, GAUGE_START, GAUGE_SWEEP,
} from '../../resources/js/lib/telemetry.js';

test('parseAmount reads Pelican units, both prefixes, and the unknown placeholder', () => {
    assert.equal(parseAmount('0.77 GB'), 0.77e9);
    assert.equal(parseAmount('12.00 GB'), 12e9);
    assert.equal(parseAmount('1.5 GiB'), 1.5 * 1024 ** 3);
    assert.equal(parseAmount('1,024.00 MiB'), 1024 * 1024 ** 2);
    assert.equal(parseAmount('35 %'), 35);
    assert.equal(parseAmount('∞'), Infinity);
    assert.equal(parseAmount('—'), null);
    assert.equal(parseAmount(''), null);
    assert.equal(parseAmount('12 parsecs'), null);
});

test('parseReading: disk as Pelican lays it out (span text plus the trailing " / limit")', () => {
    const r = parseReading('0.77 GB / 12.00 GB');
    assert.ok(Math.abs(r.fraction - 0.77 / 12) < 1e-9);
    assert.equal(parseReading('0.77 GB').fraction, null, 'without the limit there is no fraction');
    assert.equal(parseReading('10.72 GB / ∞').fraction, null, 'unlimited disk has no fraction');
    assert.equal(parseReading('1 GB / 0 B').fraction, null, 'a zero limit has no fraction');
});

test('parseReading: CPU and memory, clamped to the gauge', () => {
    assert.equal(parseReading('200 % / 400 %').fraction, 0.5);
    assert.equal(parseReading('35 % / ∞').fraction, 0.35, 'unlimited CPU reads as a share of one core');
    assert.equal(parseReading('5 GB / 4.10 GB').fraction, 1, 'over the limit clamps to full');
    assert.equal(parseReading('— / 4.10 GB').fraction, null, 'placeholder before the socket reports');
});

test('level: Pelican card thresholds', () => {
    assert.equal(level(null), 'idle');
    assert.equal(level(0.69), 'ok');
    assert.equal(level(0.7), 'warn');
    assert.equal(level(0.9), 'bad');
});

test('pushSample keeps the window and skips readings that are not numbers', () => {
    const h = [];
    pushSample(h, 0, 1, 10_000);
    pushSample(h, 1000, NaN, 10_000);
    pushSample(h, 2000, null, 10_000);
    pushSample(h, 3000, Infinity, 10_000);
    assert.deepEqual(h, [{ t: 0, v: 1 }], 'only finite readings are kept');
    pushSample(h, 12_000, 2, 10_000);
    assert.equal(h.length, 2, 'a sample just inside the window plus its 2s margin stays');
    pushSample(h, 12_001, 3, 10_000);
    assert.deepEqual(h.map((s) => s.v), [2, 3], 'older samples scroll out');
});

test('approach halves the distance every half-life, whatever the frame rate', () => {
    assert.equal(approach(0, 100, 220, 220), 50);
    assert.equal(approach(0, 100, 440, 220), 75);
    // Two half frames land where one whole frame does.
    const split = approach(approach(0, 100, 110, 220), 100, 110, 220);
    assert.ok(Math.abs(split - 50) < 1e-9);
    assert.equal(approach(null, 40, 16), 40, 'no current value jumps to the target');
    assert.equal(approach(10, null, 16), null);
});

test('gaugeAngle spans 270 degrees and clamps', () => {
    assert.equal(gaugeAngle(0), GAUGE_START);
    assert.equal(gaugeAngle(1), GAUGE_START + GAUGE_SWEEP);
    assert.equal(gaugeAngle(0.5), GAUGE_START + GAUGE_SWEEP / 2);
    assert.equal(gaugeAngle(1.5), GAUGE_START + GAUGE_SWEEP, 'over full stays at the end');
    assert.equal(gaugeAngle(-1), GAUGE_START);
    assert.equal(gaugeAngle(null), GAUGE_START);
    assert.ok(Math.abs(GAUGE_SWEEP - (3 * Math.PI) / 2) < 1e-12);
});

test('streamPoints puts the newest sample at the right edge and clamps height', () => {
    const box = { x: 10, y: 20, w: 100, h: 50 };
    const pts = streamPoints([{ t: 0, v: 0 }, { t: 500, v: 0.5 }, { t: 1000, v: 1.4 }], 1000, 1000, box);
    assert.deepEqual(pts[2], { x: 110, y: 20 }, 'newest at the right edge, over 1 clamps to the top');
    assert.deepEqual(pts[1], { x: 60, y: 45 });
    assert.deepEqual(pts[0], { x: 10, y: 70 }, 'oldest at the left edge, on the floor');
    assert.equal(streamPoints([{ t: 1000, v: -1 }], 1000, 1000, box)[0].y, 70, 'below 0 clamps to the floor');
});
