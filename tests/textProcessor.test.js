import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTracks,
  extractPassage,
  normalizePlayableChar,
  stripGutenbergBoilerplate,
} from '../src/textProcessor.js';
import { FALLBACK_PASSAGES } from '../src/fallbackCorpus.js';

test('stripGutenbergBoilerplate removes header and footer markers', () => {
  const raw = [
    'Project Gutenberg Header Noise',
    '*** START OF THE PROJECT GUTENBERG EBOOK TEST BOOK ***',
    'Actual story content begins here.',
    '*** END OF THE PROJECT GUTENBERG EBOOK TEST BOOK ***',
    'License footer noise.',
  ].join('\n');

  const stripped = stripGutenbergBoilerplate(raw);
  assert.equal(stripped, 'Actual story content begins here.');
});

test('normalizePlayableChar handles A-Z, SPACE, diacritics, and skips punctuation', () => {
  assert.equal(normalizePlayableChar('t'), 'T');
  assert.equal(normalizePlayableChar('T'), 'T');
  assert.equal(normalizePlayableChar(' '), ' ');
  assert.equal(normalizePlayableChar('é'), 'E');
  assert.equal(normalizePlayableChar(','), null);
  assert.equal(normalizePlayableChar('—'), null);
  assert.equal(normalizePlayableChar("'"), null);
  assert.equal(normalizePlayableChar('7'), null);
});

test('extractPassage pulls a clean 100-130 char passage snapped to sentence start', () => {
  const sentence =
    'In the quiet study at Murray Hill, the paper notebook lay open beside the hardcover novel as evening fell across the garden. ';
  const body = Array(20).fill(sentence).join('\n\n');
  const raw = `*** START OF THE PROJECT GUTENBERG EBOOK SAMPLE ***\n${body}\n*** END OF THE PROJECT GUTENBERG EBOOK SAMPLE ***`;

  const passage = extractPassage(raw, { rng: () => 0.4 });
  assert.ok(passage);
  assert.ok(passage.length >= 100 && passage.length <= 130, `got length ${passage.length}`);
  assert.match(passage, /^[A-Z]/);
});

test('buildTracks sets 15-20 char warm-up context and auto-reveals leading punctuation', () => {
  const text = 'It was a dark, stormy night in London—and quiet.';
  const tracks = buildTracks(text);

  assert.ok(tracks.context.length >= 15 && tracks.context.length <= 20);
  assert.ok(tracks.firstPlayableIndex >= tracks.context.length);
  assert.equal(tracks.slots[tracks.firstPlayableIndex].playable, true);

  // Check punctuation slots are marked non-playable with 0 attempts
  const commaSlot = tracks.slots.find((s) => s.display === ',');
  assert.equal(commaSlot.playable, false);
  assert.equal(commaSlot.attempts, 0);
});

test('all bundled fallback passages meet length (100-130) and playable count criteria', () => {
  assert.ok(FALLBACK_PASSAGES.length >= 14);
  for (const item of FALLBACK_PASSAGES) {
    assert.ok(
      item.passage.length >= 100 && item.passage.length <= 130,
      `Fallback #${item.gutenbergId} has length ${item.passage.length}`
    );
    const tracks = buildTracks(item.passage);
    const remainingPlayable = tracks.slots.filter((s) => s.playable && !s.isContext).length;
    assert.ok(remainingPlayable >= 35, `Fallback #${item.gutenbergId} has only ${remainingPlayable} playable slots`);
  }
});
