import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildHintData,
  formatAuthorName,
  formatLifespan,
  scrubSubjects,
} from '../src/hints.js';

test('formatAuthorName flips Last, First into First Last', () => {
  assert.equal(formatAuthorName('Shelley, Mary Wollstonecraft'), 'Mary Wollstonecraft Shelley');
  assert.equal(formatAuthorName('Jane Austen'), 'Jane Austen');
  assert.equal(formatAuthorName(''), 'Unknown Author');
});

test('formatLifespan formats birth and death years gracefully', () => {
  assert.equal(formatLifespan(1797, 1851), '1797–1851');
  assert.equal(formatLifespan(1859, null), 'b. 1859');
  assert.equal(formatLifespan(null, 1930), 'd. 1930');
  assert.equal(formatLifespan(null, null), 'Dates unknown');
});

test('scrubSubjects strips tags containing author surname or title keywords', () => {
  const subjects = [
    'Holmes, Sherlock (Fictitious character) -- Fiction',
    'Doyle, Arthur Conan -- Criticism',
    'Private investigators -- England -- Fiction',
    'Mystery and detective stories',
  ];

  const scrubbed = scrubSubjects(
    subjects,
    'The Adventures of Sherlock Holmes',
    [{ name: 'Doyle, Arthur Conan' }]
  );

  assert.deepEqual(scrubbed, [
    'Private investigators -- England -- Fiction',
    'Mystery and detective stories',
  ]);
});

test('buildHintData strips Browsing prefix and avoids title/author spoilers in shelves', () => {
  const hints = buildHintData(
    {
      title: 'Frankenstein; Or, The Modern Prometheus',
      authors: [{ name: 'Shelley, Mary Wollstonecraft', birth_year: 1797, death_year: 1851 }],
      bookshelves: ['Browsing: Gothic Fiction', 'Browsing: Frankenstein Classics'],
      subjects: ['Frankenstein (Fictitious character)', 'Scientists -- Fiction'],
    },
    'Gothic Horror'
  );

  assert.equal(hints.lifespan, '1797–1851');
  assert.equal(hints.bookshelf, 'Gothic Fiction');
  assert.deepEqual(hints.scrubbedSubjects, ['Scientists -- Fiction']);
  assert.equal(hints.authorFullName, 'Mary Wollstonecraft Shelley');
  assert.equal(hints.bookTitle, 'Frankenstein; Or, The Modern Prometheus');
});
