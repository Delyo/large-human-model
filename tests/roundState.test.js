import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRoundState,
  forfeitRound,
  getCompletedAttempts,
  revealNextHint,
  submitGuess,
} from '../src/roundState.js';

function makeSampleRound(targetText = 'In the quiet room, tea!') {
  return createRoundState({
    id: 'test-1',
    genre: 'random',
    targetText,
    hintData: {
      lifespan: '1850–1900',
      bookshelf: 'Classic Fiction',
      scrubbedSubjects: ['Tea parties -- Fiction'],
      authorFullName: 'Ada Lovelace',
    },
    revealData: {
      title: 'Sample Book',
      author: 'Ada Lovelace',
      coverUrl: null,
      downloadCount: 100,
    },
  });
}

test('createRoundState exposes decoupled V2-ready fields', () => {
  const state = makeSampleRound();
  assert.equal(state.id, 'test-1');
  assert.equal(state.genre, 'random');
  assert.ok(state.context.length >= 15);
  assert.equal(state.targetText, 'In the quiet room, tea!');
  assert.ok(state.hintData);
  assert.ok(state.revealData);
  assert.equal(state.aiTrack, null);
  assert.equal(state.completed, false);
});

test('wrong guesses disable repeat penalties and increment attempts on solve', () => {
  let state = makeSampleRound('In the quiet room, tea!');
  const firstTarget = state.slots[state.cursor].target; // 'M' in 'room' (context ends at 'In the quiet roo')
  const wrongChar = firstTarget === 'X' ? 'Z' : 'X';

  const miss1 = submitGuess(state, wrongChar);
  assert.equal(miss1.status, 'wrong');
  assert.equal(miss1.wrongCount, 1);
  state = miss1.state;

  // Repeating the same wrong letter must not add another attempt
  const dup = submitGuess(state, wrongChar.toLowerCase());
  assert.equal(dup.status, 'duplicate');
  state = dup.state;
  assert.equal(state.slots[state.cursor].wrongGuesses.length, 1);

  // Solving on the correct letter records 2 attempts and auto-skips comma + space/etc.
  const hit = submitGuess(state, firstTarget.toLowerCase());
  assert.equal(hit.status, 'correct');
  assert.equal(hit.attempts, 2);
  state = hit.state;

  assert.deepEqual(getCompletedAttempts(state), [2]);
});

test('punctuation is auto-revealed for free (0 guesses) and round completes on last playable char', () => {
  let state = makeSampleRound('In the quiet room, dear friend, ok!');
  // Solve remaining playable chars automatically using their exact targets
  while (!state.completed) {
    const target = state.slots[state.cursor].target;
    const res = submitGuess(state, target);
    assert.equal(res.status, 'correct');
    state = res.state;
  }

  assert.equal(state.completed, true);
  assert.equal(state.cursor, null);
  const punctSlots = state.slots.filter((s) => !s.playable && !s.isContext);
  assert.ok(punctSlots.length >= 2);
  for (const p of punctSlots) {
    assert.equal(p.solved, true);
    assert.equal(p.attempts, 0);
  }
});

test('hint ladder advances 0 -> 1 -> 2 -> 3 and caps at 3', () => {
  let state = makeSampleRound();
  assert.equal(state.hintsRevealed, 0);
  state = revealNextHint(state);
  assert.equal(state.hintsRevealed, 1);
  state = revealNextHint(state);
  assert.equal(state.hintsRevealed, 2);
  state = revealNextHint(state);
  assert.equal(state.hintsRevealed, 3);
  state = revealNextHint(state);
  assert.equal(state.hintsRevealed, 3);
});

test('forfeitRound marks round completed without adding unguessed slots to metrics', () => {
  let state = makeSampleRound('In the quiet room, tea!');
  const firstTarget = state.slots[state.cursor].target;
  state = submitGuess(state, firstTarget).state;
  state = forfeitRound(state);

  assert.equal(state.completed, true);
  assert.equal(state.forfeited, true);
  assert.deepEqual(getCompletedAttempts(state), [1]);
});
