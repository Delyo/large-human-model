/**
 * Decoupled round state machine (V1 Human gameplay, V2 aiTrack-ready).
 */

import { buildTracks, normalizePlayableChar } from './textProcessor.js';

/**
 * Creates a fresh decoupled round state object.
 * @param {{
 *   id: string|number,
 *   genre: string,
 *   targetText: string,
 *   hintData: object,
 *   revealData: object,
 *   aiTrack?: object|null
 * }} params
 */
export function createRoundState({ id, genre, targetText, hintData, revealData, aiTrack = null }) {
  const { context, slots, firstPlayableIndex } = buildTracks(targetText);
  const completed = firstPlayableIndex === null;

  return {
    id,
    genre,
    context,
    targetText,
    hintData,
    revealData,
    slots,
    cursor: firstPlayableIndex,
    hintsRevealed: 0,
    completed,
    forfeited: false,
    aiTrack,
    lastEvent: null,
  };
}

/**
 * Processes a single character guess (A-Z or SPACE, case-insensitive).
 * @param {ReturnType<typeof createRoundState>} state
 * @param {string} rawInput
 */
export function submitGuess(state, rawInput) {
  if (state.completed || state.cursor === null) {
    return { state, status: 'ignored', symbol: null };
  }

  const symbol = normalizePlayableChar(rawInput);
  if (!symbol) {
    return { state, status: 'ignored', symbol: null };
  }

  const slots = state.slots.map((s) => ({ ...s, wrongGuesses: [...s.wrongGuesses] }));
  const active = slots[state.cursor];

  if (!active || active.solved) {
    return { state, status: 'ignored', symbol };
  }

  if (active.wrongGuesses.includes(symbol)) {
    const nextState = {
      ...state,
      lastEvent: { type: 'duplicate', symbol },
    };
    return { state: nextState, status: 'duplicate', symbol };
  }

  if (symbol === active.target) {
    active.solved = true;
    active.attempts = active.wrongGuesses.length + 1;

    const autoRevealedPunctuation = [];
    let nextCursor = null;

    for (let i = state.cursor + 1; i < slots.length; i += 1) {
      if (slots[i].playable) {
        nextCursor = i;
        break;
      }
      slots[i].solved = true;
      autoRevealedPunctuation.push(slots[i].display);
    }

    const completed = nextCursor === null;
    const nextState = {
      ...state,
      slots,
      cursor: nextCursor,
      completed,
      lastEvent: {
        type: 'correct',
        symbol,
        attempts: active.attempts,
        autoRevealedPunctuation,
        completed,
      },
    };

    return {
      state: nextState,
      status: 'correct',
      symbol,
      attempts: active.attempts,
      autoRevealedPunctuation,
      completed,
    };
  }

  active.wrongGuesses.push(symbol);
  const nextState = {
    ...state,
    slots,
    lastEvent: {
      type: 'wrong',
      symbol,
      wrongCount: active.wrongGuesses.length,
    },
  };

  return {
    state: nextState,
    status: 'wrong',
    symbol,
    wrongCount: active.wrongGuesses.length,
  };
}

/**
 * Unseals the next hint in the 3-step progressive hint ladder.
 * @param {ReturnType<typeof createRoundState>} state
 */
export function revealNextHint(state) {
  if (state.hintsRevealed >= 3) return state;
  return {
    ...state,
    hintsRevealed: state.hintsRevealed + 1,
  };
}

/**
 * Reveals the rest of the passage without polluting entropy metrics with unguessed slots.
 * @param {ReturnType<typeof createRoundState>} state
 */
export function forfeitRound(state) {
  if (state.completed) return state;
  const slots = state.slots.map((s) => ({
    ...s,
    solved: true,
    wrongGuesses: [...s.wrongGuesses],
  }));

  return {
    ...state,
    slots,
    cursor: null,
    completed: true,
    forfeited: true,
    hintsRevealed: 3,
    lastEvent: { type: 'forfeit' },
  };
}

/**
 * Returns guess counts for all playable slots actually solved by the player.
 * @param {ReturnType<typeof createRoundState>} state
 * @returns {number[]}
 */
export function getCompletedAttempts(state) {
  return state.slots
    .filter((s) => s.playable && !s.isContext && s.solved && s.attempts > 0)
    .map((s) => s.attempts);
}
