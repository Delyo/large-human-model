/**
 * Benchmark Scoreboard: persists completed human rounds and compares them against
 * historic & smaller language models in bits per character (lower is better).
 */

import { H0 } from './entropy.js';

export const SCORES_STORAGE_KEY = 'lhm_scores_v1';
export const MAX_STORED_SCORES = 20;

const RAW_BENCHMARK_MODELS = [
  { id: 'model-frontier', name: 'Frontier LLM', era: 'Modern', kind: 'model', bpc: 0.70, note: 'Modern frontier transformer' },
  { id: 'model-betty', name: 'Betty Shannon', era: '1951 Human', kind: 'human-benchmark', bpc: 0.95, note: 'Shannon 1951 midpoint (0.6–1.3)' },
  { id: 'model-gpt2', name: 'GPT-2 Small (124M)', era: '2019', kind: 'model', bpc: 1.15, note: 'OpenAI 124M transformer' },
  { id: 'model-charrnn', name: 'Char-RNN / LSTM', era: '2015', kind: 'model', bpc: 1.45, note: 'Early neural character LM' },
  { id: 'model-5gram', name: '5-gram Markov', era: '1995', kind: 'model', bpc: 1.85, note: 'Kneser-Ney statistical n-gram' },
  { id: 'model-trigram', name: 'Trigram Model', era: '1951', kind: 'model', bpc: 2.60, note: '3rd-order English letter model' },
];

export const BENCHMARK_MODELS = Object.freeze(
  RAW_BENCHMARK_MODELS.map((m) =>
    Object.freeze({
      ...m,
      redundancy: Math.max(0, Math.min(100, (1 - m.bpc / H0) * 100)),
    })
  )
);

function getDefaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function normalizeScoreEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (!Number.isFinite(raw.hMid)) return null;

  return {
    id: String(raw.id ?? `score-${Date.now()}`),
    title: String(raw.title || 'Classic Passage'),
    author: String(raw.author || 'Unknown Author'),
    genreLabel: String(raw.genreLabel || 'Classic'),
    n: Number.isFinite(raw.n) ? raw.n : 0,
    firstTryRate: Number.isFinite(raw.firstTryRate) ? raw.firstTryRate : 0,
    hMid: raw.hMid,
    redundancy: Number.isFinite(raw.redundancy)
      ? raw.redundancy
      : Math.max(0, Math.min(100, (1 - raw.hMid / H0) * 100)),
    playedAt: Number.isFinite(raw.playedAt) ? raw.playedAt : 0,
  };
}

function sortPlayerScores(scores) {
  return [...scores].sort((a, b) => {
    if (a.hMid !== b.hMid) return a.hMid - b.hMid;
    return b.playedAt - a.playedAt;
  });
}

/**
 * Only naturally completed rounds with at least 5 predicted characters qualify.
 * @param {object|null} round
 * @param {object|null} metrics
 * @returns {boolean}
 */
export function isEligibleForScoreboard(round, metrics) {
  return Boolean(
    round &&
      round.completed &&
      !round.forfeited &&
      metrics &&
      metrics.n >= 5 &&
      Number.isFinite(metrics.hMid)
  );
}

/**
 * Loads saved human scores from storage, sorted ascending by hMid (best first).
 * @param {Storage|null} [storage]
 */
export function loadScores(storage = getDefaultStorage()) {
  if (!storage) return [];
  try {
    const raw = storage.getItem(SCORES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortPlayerScores(parsed.map(normalizeScoreEntry).filter(Boolean));
  } catch {
    return [];
  }
}

/**
 * Saves or updates a player round score in storage, keeping top MAX_STORED_SCORES.
 * @param {object} entry
 * @param {Storage|null} [storage]
 */
export function saveScore(entry, storage = getDefaultStorage()) {
  const normalized = normalizeScoreEntry(entry);
  if (!normalized) return loadScores(storage);

  const existing = loadScores(storage).filter((item) => item.id !== normalized.id);
  const next = sortPlayerScores([normalized, ...existing]).slice(0, MAX_STORED_SCORES);

  if (storage) {
    try {
      storage.setItem(SCORES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota or storage restriction errors.
    }
  }
  return next;
}

/**
 * Clears all stored human scores.
 * @param {Storage|null} [storage]
 */
export function clearScores(storage = getDefaultStorage()) {
  if (storage) {
    try {
      storage.removeItem(SCORES_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  return [];
}

/**
 * Summarizes the player's personal best, beaten models, and immediate next rival.
 * @param {Array<ReturnType<typeof normalizeScoreEntry>>} playerScores
 */
export function getChallengeSummary(playerScores = []) {
  const sorted = sortPlayerScores(playerScores.map(normalizeScoreEntry).filter(Boolean));
  const bestScore = sorted[0] || null;
  const totalModels = BENCHMARK_MODELS.length;

  if (!bestScore) {
    const easiest = BENCHMARK_MODELS[BENCHMARK_MODELS.length - 1];
    return {
      bestScore: null,
      beatenModels: [],
      beatenCount: 0,
      totalModels,
      nextRival: easiest,
    };
  }

  const beatenModels = BENCHMARK_MODELS.filter((m) => m.bpc > bestScore.hMid);
  // Models are ordered hardest -> easiest; the easiest unbeaten model is the last one with bpc <= bestScore.hMid.
  const unbeaten = BENCHMARK_MODELS.filter((m) => m.bpc <= bestScore.hMid);
  const nextRival = unbeaten.length > 0 ? unbeaten[unbeaten.length - 1] : null;

  return {
    bestScore,
    beatenModels,
    beatenCount: beatenModels.length,
    totalModels,
    nextRival,
  };
}

/**
 * Merges top player runs with all benchmark models, sorted ascending by bpc.
 * @param {Array} playerScores
 * @param {{ maxPlayerRows?: number }} [options]
 */
export function buildLeaderboard(playerScores = [], { maxPlayerRows = 5 } = {}) {
  const { bestScore, nextRival } = getChallengeSummary(playerScores);
  const topPlayer = sortPlayerScores(playerScores.map(normalizeScoreEntry).filter(Boolean))
    .slice(0, maxPlayerRows)
    .map((entry) => ({
      id: entry.id,
      name: entry.title,
      subtitle: `${entry.genreLabel} · ${entry.firstTryRate.toFixed(0)}% 1st-try (${entry.n} chars)`,
      bpc: entry.hMid,
      redundancy: entry.redundancy,
      isPlayer: true,
      beaten: false,
      isNextRival: false,
      kind: 'player',
    }));

  const benchmarks = BENCHMARK_MODELS.map((model) => ({
    id: model.id,
    name: model.name,
    subtitle: `${model.era} · ${model.note}`,
    bpc: model.bpc,
    redundancy: model.redundancy,
    isPlayer: false,
    beaten: Boolean(bestScore && model.bpc > bestScore.hMid),
    isNextRival: Boolean(nextRival && nextRival.id === model.id),
    kind: model.kind,
  }));

  const merged = [...topPlayer, ...benchmarks].sort((a, b) => {
    if (a.bpc !== b.bpc) return a.bpc - b.bpc;
    if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
    return 0;
  });

  return merged.map((row, index) => ({
    ...row,
    rank: index + 1,
  }));
}
