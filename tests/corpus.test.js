import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GENRES } from '../src/fallbackCorpus.js';
import { extractPassage } from '../src/textProcessor.js';
import { buildHintData } from '../src/hints.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORPUS_DIR = path.resolve(__dirname, '../corpus');

function makeDeterministicRng(seedInit = 1337) {
  let state = seedInit >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

test('all 6 static genre corpus files contain >= 6 valid Project Gutenberg books', async () => {
  const genreIds = GENRES.filter((g) => g.id !== 'random').map((g) => g.id);

  for (const genreId of genreIds) {
    const raw = await readFile(path.join(CORPUS_DIR, `${genreId}.json`), 'utf8');
    const data = JSON.parse(raw);

    assert.equal(data.genre, genreId);
    assert.ok(Array.isArray(data.books) && data.books.length >= 6, `${genreId} has too few books`);

    for (const book of data.books) {
      assert.ok(Number.isFinite(book.gutenbergId), 'Missing gutenbergId');
      assert.ok(book.title && book.author, `Missing title/author for #${book.gutenbergId}`);
      assert.ok(book.excerpt && book.excerpt.length >= 4000, `Short excerpt for #${book.gutenbergId}`);

      const passage = extractPassage(book.excerpt, { rng: makeDeterministicRng(book.gutenbergId) });
      assert.ok(
        passage && passage.length >= 100 && passage.length <= 130,
        `extractPassage failed for #${book.gutenbergId} (${book.title})`
      );

      const hints = buildHintData(
        {
          title: book.title,
          authors: [{ name: book.author, birth_year: book.birthYear, death_year: book.deathYear }],
          bookshelves: book.bookshelves,
        },
        genreId
      );
      assert.ok(hints.authorFullName && hints.bookTitle && hints.lifespan);
    }
  }
});
