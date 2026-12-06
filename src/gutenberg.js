/**
 * Same-origin Project Gutenberg corpus loader with live random passage slicing
 * and bundled fallback support.
 */

import { buildHintData } from './hints.js';
import { extractPassage } from './textProcessor.js';
import { GENRES, getGenreConfig, pickFallbackRound } from './fallbackCorpus.js';

const GENRE_IDS = GENRES.filter((g) => g.id !== 'random').map((g) => g.id);
const genreCache = new Map();

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function loadGenreCatalog(genreId) {
  if (genreCache.has(genreId)) {
    return genreCache.get(genreId);
  }

  const url = new URL(`../corpus/${genreId}.json`, import.meta.url);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load corpus for ${genreId} (${response.status})`);
  }

  const payload = await response.json();
  const books = Array.isArray(payload?.books) ? payload.books : [];
  genreCache.set(genreId, books);
  return books;
}

/**
 * Draws a round from the same-origin Project Gutenberg static corpus and slices
 * a fresh random 100–130 character passage on the fly. Falls back cleanly to
 * the bundled excerpt array if fetch() is unavailable (e.g. file:// origin).
 * @param {string} genreId
 * @param {{ excludeIds?: Array<string|number>, onStatus?: (msg: string) => void }} [options]
 */
export async function fetchGutenbergRound(genreId = 'random', { excludeIds = [], onStatus } = {}) {
  const genreConfig = getGenreConfig(genreId);
  const excluded = new Set(excludeIds.map(String));

  const targetGenre =
    genreId === 'random'
      ? GENRE_IDS[Math.floor(Math.random() * GENRE_IDS.length)]
      : genreId;

  try {
    onStatus?.(`Opening ${genreConfig.label} shelf…`);
    const books = await loadGenreCatalog(targetGenre);
    if (books.length === 0) {
      throw new Error(`No books available in ${targetGenre}`);
    }

    const fresh = books.filter((b) => !excluded.has(String(b.gutenbergId)));
    const pool = shuffleInPlace([...(fresh.length > 0 ? fresh : books)]);

    for (const book of pool) {
      const passage = extractPassage(book.excerpt);
      if (!passage) continue;

      const bookMeta = {
        title: book.title,
        authors: [
          {
            name: book.author,
            birth_year: book.birthYear,
            death_year: book.deathYear,
          },
        ],
        bookshelves: book.bookshelves || [],
        subjects: [],
      };

      const hintData = buildHintData(bookMeta, genreConfig.label);

      return {
        id: `pg-${book.gutenbergId}-${Date.now()}`,
        gutenbergId: book.gutenbergId,
        genre: genreId,
        genreLabel: genreConfig.label,
        targetText: passage,
        hintData,
        revealData: {
          gutenbergId: book.gutenbergId,
          title: book.title,
          author: hintData.authorFullName,
          lifespan: hintData.lifespan,
          coverUrl: book.coverUrl || null,
          downloadCount: Number.isFinite(book.downloadCount) ? book.downloadCount : null,
          downloadRank: null,
          gutenbergUrl: `https://www.gutenberg.org/ebooks/${book.gutenbergId}`,
          sourceMode: 'corpus',
        },
        aiTrack: null,
      };
    }

    throw new Error(`Failed to extract passage from ${targetGenre}`);
  } catch {
    onStatus?.('Using archival Gutenberg edition…');
    return pickFallbackRound(genreId, excludeIds);
  }
}
