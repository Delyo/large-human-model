/**
 * Shannon (1951) entropy and redundancy calculations for 27-symbol printed English.
 */

export const ALPHABET_SIZE = 27;
export const H0 = Math.log2(ALPHABET_SIZE);

export const BENCHMARKS = Object.freeze({
  random: H0,
  bettyLow: 0.6,
  bettyHigh: 1.3,
  frontierLLM: 0.7,
  bettyHitLow: 69,
  bettyHitHigh: 79,
});

/**
 * Computes live Shannon entropy bounds and redundancy from completed guess counts.
 * @param {number[]} attemptCounts Array of guess counts (1..27) for completed playable slots.
 * @returns {{
 *   n: number,
 *   counts: number[],
 *   q: number[],
 *   firstTryRate: number|null,
 *   hUpper: number|null,
 *   hLower: number|null,
 *   hMid: number|null,
 *   redundancy: number|null
 * }}
 */
export function computeShannonMetrics(attemptCounts = []) {
  const counts = Array(ALPHABET_SIZE).fill(0);
  let n = 0;

  for (const raw of attemptCounts) {
    if (!Number.isFinite(raw)) continue;
    const clamped = Math.max(1, Math.min(ALPHABET_SIZE, Math.round(raw)));
    counts[clamped - 1] += 1;
    n += 1;
  }

  if (n === 0) {
    return {
      n: 0,
      counts,
      q: Array(ALPHABET_SIZE).fill(0),
      firstTryRate: null,
      hUpper: null,
      hLower: null,
      hMid: null,
      redundancy: null,
    };
  }

  const q = counts.map((c) => c / n);
  const firstTryRate = q[0] * 100;

  let hUpper = 0;
  for (const qi of q) {
    if (qi > 0) {
      hUpper -= qi * Math.log2(qi);
    }
  }

  // Shannon's lower bound requires descending-ordered rank probabilities p_1 >= p_2 >= ... >= p_27, with p_28 = 0.
  const sorted = [...q].sort((a, b) => b - a);
  let hLower = 0;
  for (let i = 1; i <= ALPHABET_SIZE; i += 1) {
    const pCurr = sorted[i - 1];
    const pNext = i < ALPHABET_SIZE ? sorted[i] : 0;
    const diff = pCurr - pNext;
    if (diff > 0 && i > 1) {
      hLower += i * diff * Math.log2(i);
    }
  }

  // Guard tiny floating-point overshoot against theoretical bounds.
  hLower = Math.max(0, Math.min(hLower, hUpper));
  const hMid = (hUpper + hLower) / 2;
  const redundancy = Math.max(0, Math.min(100, (1 - hMid / H0) * 100));

  return {
    n,
    counts,
    q,
    firstTryRate,
    hUpper,
    hLower,
    hMid,
    redundancy,
  };
}

/**
 * Maps a character's guess count to a heatmap surprise tier.
 * @param {number} attempts
 * @returns {'cool'|'mild'|'warm'|'hot'|'burn'}
 */
export function getSurpriseLevel(attempts) {
  if (attempts <= 1) return 'cool';
  if (attempts === 2) return 'mild';
  if (attempts <= 4) return 'warm';
  if (attempts <= 8) return 'hot';
  return 'burn';
}
