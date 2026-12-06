import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAmount, parseReading, level } from '../../resources/js/lib/telemetry.js';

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
