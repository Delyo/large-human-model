import test from 'node:test';
import assert from 'node:assert/strict';
import { ALPHABET_SIZE, H0, computeShannonMetrics, getSurpriseLevel } from '../src/entropy.js';

test('computeShannonMetrics returns nulls when N = 0', () => {
  const res = computeShannonMetrics([]);
  assert.equal(res.n, 0);
  assert.equal(res.counts.length, ALPHABET_SIZE);
  assert.equal(res.firstTryRate, null);
  assert.equal(res.hUpper, null);
  assert.equal(res.hLower, null);
  assert.equal(res.hMid, null);
  assert.equal(res.redundancy, null);
});

test('all 1st-try guesses yield 0 entropy and 100% redundancy', () => {
  const res = computeShannonMetrics(Array(20).fill(1));
  assert.equal(res.n, 20);
  assert.equal(res.firstTryRate, 100);
  assert.equal(res.hUpper, 0);
  assert.equal(res.hLower, 0);
  assert.equal(res.hMid, 0);
  assert.equal(res.redundancy, 100);
});

test('uniform 27-rank distribution yields H_upper = H_lower = log2(27) and 0% redundancy', () => {
  const uniform = Array.from({ length: ALPHABET_SIZE }, (_, i) => i + 1);
  const res = computeShannonMetrics(uniform);
  assert.equal(res.n, 27);
  assert.ok(Math.abs(res.hUpper - H0) < 1e-9);
  assert.ok(Math.abs(res.hLower - H0) < 1e-9);
  assert.ok(Math.abs(res.hMid - H0) < 1e-9);
  assert.ok(Math.abs(res.redundancy) < 1e-9);
});

test('non-monotone q sorts descending for H_lower while keeping firstTryRate strictly q_1 * 100', () => {
  // 2 on 1st try (20%), 8 on 5th try (80%) -> non-monotone q
  const attempts = [1, 1, 5, 5, 5, 5, 5, 5, 5, 5];
  const res = computeShannonMetrics(attempts);
  assert.equal(res.n, 10);
  assert.ok(Math.abs(res.firstTryRate - 20) < 1e-9);
  // Sorted p = [0.8, 0.2, 0...], so H_lower = 2 * (0.2 - 0) * log2(2) = 0.4
  assert.ok(Math.abs(res.hLower - 0.4) < 1e-9);
  // H_upper = -(0.2*log2(0.2) + 0.8*log2(0.8)) ≈ 0.721928
  assert.ok(res.hLower <= res.hUpper);
  assert.ok(Math.abs(res.hUpper - 0.7219280948873623) < 1e-9);
});

test('realistic Betty Shannon distribution (70% 1st-try) stays within valid bounds', () => {
  const attempts = [
    ...Array(70).fill(1),
    ...Array(15).fill(2),
    ...Array(8).fill(3),
    ...Array(4).fill(4),
    ...Array(3).fill(6),
  ];
  const res = computeShannonMetrics(attempts);
  assert.equal(res.n, 100);
  assert.equal(res.firstTryRate, 70);
  assert.ok(res.hLower <= res.hMid && res.hMid <= res.hUpper);
  assert.ok(res.hMid >= 0.6 && res.hMid <= 2.2);
  assert.ok(res.redundancy > 50 && res.redundancy < 90);
});

test('getSurpriseLevel assigns expected tiers', () => {
  assert.equal(getSurpriseLevel(1), 'cool');
  assert.equal(getSurpriseLevel(2), 'mild');
  assert.equal(getSurpriseLevel(3), 'warm');
  assert.equal(getSurpriseLevel(4), 'warm');
  assert.equal(getSurpriseLevel(5), 'hot');
  assert.equal(getSurpriseLevel(8), 'hot');
  assert.equal(getSurpriseLevel(9), 'burn');
});
