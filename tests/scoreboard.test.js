import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BENCHMARK_MODELS,
  MAX_STORED_SCORES,
  SCORES_STORAGE_KEY,
  buildLeaderboard,
  clearScores,
  getChallengeSummary,
  isEligibleForScoreboard,
  loadScores,
  saveScore,
} from '../src/scoreboard.js';

function createMockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('BENCHMARK_MODELS are ordered ascending by bpc with valid redundancies', () => {
  assert.equal(BENCHMARK_MODELS.length, 6);
  for (let i = 1; i < BENCHMARK_MODELS.length; i += 1) {
    assert.ok(BENCHMARK_MODELS[i - 1].bpc < BENCHMARK_MODELS[i].bpc);
  }
  for (const m of BENCHMARK_MODELS) {
    assert.ok(m.redundancy > 0 && m.redundancy < 100);
  }
});

test('isEligibleForScoreboard rejects forfeited or under-sampled rounds', () => {
  assert.equal(isEligibleForScoreboard({ completed: true, forfeited: true }, { n: 20, hMid: 1.0 }), false);
  assert.equal(isEligibleForScoreboard({ completed: true, forfeited: false }, { n: 4, hMid: 1.0 }), false);
  assert.equal(isEligibleForScoreboard({ completed: false, forfeited: false }, { n: 20, hMid: 1.0 }), false);
  assert.equal(isEligibleForScoreboard({ completed: true, forfeited: false }, { n: 5, hMid: 1.25 }), true);
});

test('saveScore, loadScores, and clearScores persist sorted deduplicated scores capped at MAX_STORED_SCORES', () => {
  const storage = createMockStorage();

  for (let i = 0; i < MAX_STORED_SCORES + 4; i += 1) {
    saveScore(
      {
        id: `run-${i}`,
        title: `Book ${i}`,
        genreLabel: 'Adventure',
        n: 40,
        firstTryRate: 70,
        hMid: 3.0 - i * 0.08,
        playedAt: 1000 + i,
      },
      storage
    );
  }

  // Update an existing id rather than duplicating
  saveScore(
    {
      id: 'run-0',
      title: 'Book 0 Updated',
      genreLabel: 'Adventure',
      n: 40,
      firstTryRate: 85,
      hMid: 0.55,
      playedAt: 9999,
    },
    storage
  );

  const loaded = loadScores(storage);
  assert.equal(loaded.length, MAX_STORED_SCORES);
  assert.equal(loaded[0].id, 'run-0');
  assert.equal(loaded[0].hMid, 0.55);
  assert.ok(loaded[0].hMid <= loaded[1].hMid);
  assert.ok(storage.getItem(SCORES_STORAGE_KEY));

  const cleared = clearScores(storage);
  assert.deepEqual(cleared, []);
  assert.deepEqual(loadScores(storage), []);
});

test('getChallengeSummary and buildLeaderboard compute beaten flags and nextRival accurately', () => {
  const scores = [
    { id: 'p1', title: 'The Time Machine', genreLabel: 'Science Fiction', n: 70, firstTryRate: 68, hMid: 1.30, playedAt: 10 },
  ];

  const summary = getChallengeSummary(scores);
  assert.equal(summary.beatenCount, 3); // Char-RNN (1.45), 5-gram (1.85), Trigram (2.60)
  assert.equal(summary.totalModels, 6);
  assert.equal(summary.nextRival.name, 'GPT-2 Small (124M)');

  const board = buildLeaderboard(scores);
  const playerRow = board.find((r) => r.isPlayer);
  assert.equal(playerRow.rank, 4); // Behind Frontier (0.70), Betty (0.95), GPT-2 (1.15)
  assert.equal(board.find((r) => r.id === 'model-gpt2').isNextRival, true);
  assert.equal(board.find((r) => r.id === 'model-charrnn').beaten, true);
  assert.equal(board.find((r) => r.id === 'model-5gram').beaten, true);
  assert.equal(board.find((r) => r.id === 'model-trigram').beaten, true);
  assert.equal(board.find((r) => r.id === 'model-frontier').beaten, false);
});

test('getChallengeSummary sets nextRival to null when all models are beaten', () => {
  const summary = getChallengeSummary([
    { id: 'champ', title: 'Walden', genreLabel: 'Philosophy', n: 80, firstTryRate: 90, hMid: 0.45, playedAt: 10 },
  ]);
  assert.equal(summary.beatenCount, 6);
  assert.equal(summary.nextRival, null);
});
