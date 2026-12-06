/**
 * Fetches verified public-domain plain texts directly from Project Gutenberg
 * and compiles compact static per-genre JSON files into ./corpus/.
 *
 * Usage: node scripts/buildCorpus.mjs
 */

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanGutenbergBody, extractPassage, stripGutenbergBoilerplate } from '../src/textProcessor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CORPUS_DIR = path.resolve(__dirname, '../corpus');
const TARGET_EXCERPT_LEN = 12000;

const CATALOG = [
  // Science Fiction
  { gutenbergId: 35, genre: 'science-fiction', title: 'The Time Machine', author: 'Wells, H. G.', birthYear: 1866, deathYear: 1946, bookshelves: ['Science Fiction', 'Classic Literature'], downloadCount: 24500 },
  { gutenbergId: 36, genre: 'science-fiction', title: 'The War of the Worlds', author: 'Wells, H. G.', birthYear: 1866, deathYear: 1946, bookshelves: ['Science Fiction', 'Classic Literature'], downloadCount: 21800 },
  { gutenbergId: 164, genre: 'science-fiction', title: 'Twenty Thousand Leagues Under the Seas', author: 'Verne, Jules', birthYear: 1828, deathYear: 1905, bookshelves: ['Science Fiction', 'Adventure'], downloadCount: 18200 },
  { gutenbergId: 18857, genre: 'science-fiction', title: 'A Journey to the Centre of the Earth', author: 'Verne, Jules', birthYear: 1828, deathYear: 1905, bookshelves: ['Science Fiction', 'Adventure'], downloadCount: 12900 },
  { gutenbergId: 159, genre: 'science-fiction', title: 'The Island of Doctor Moreau', author: 'Wells, H. G.', birthYear: 1866, deathYear: 1946, bookshelves: ['Science Fiction', 'Horror'], downloadCount: 10400 },
  { gutenbergId: 5230, genre: 'science-fiction', title: 'The Invisible Man: A Grotesque Romance', author: 'Wells, H. G.', birthYear: 1866, deathYear: 1946, bookshelves: ['Science Fiction', 'Classic Literature'], downloadCount: 11700 },
  { gutenbergId: 62, genre: 'science-fiction', title: 'A Princess of Mars', author: 'Burroughs, Edgar Rice', birthYear: 1875, deathYear: 1950, bookshelves: ['Science Fiction', 'Adventure'], downloadCount: 9600 },

  // Detective Fiction
  { gutenbergId: 1661, genre: 'detective', title: 'The Adventures of Sherlock Holmes', author: 'Doyle, Arthur Conan', birthYear: 1859, deathYear: 1930, bookshelves: ['Detective Fiction', 'Mystery'], downloadCount: 41000 },
  { gutenbergId: 2852, genre: 'detective', title: 'The Hound of the Baskervilles', author: 'Doyle, Arthur Conan', birthYear: 1859, deathYear: 1930, bookshelves: ['Detective Fiction', 'Gothic Fiction'], downloadCount: 25400 },
  { gutenbergId: 244, genre: 'detective', title: 'A Study in Scarlet', author: 'Doyle, Arthur Conan', birthYear: 1859, deathYear: 1930, bookshelves: ['Detective Fiction', 'Mystery'], downloadCount: 22300 },
  { gutenbergId: 155, genre: 'detective', title: 'The Moonstone', author: 'Collins, Wilkie', birthYear: 1824, deathYear: 1889, bookshelves: ['Detective Fiction', 'Mystery'], downloadCount: 11400 },
  { gutenbergId: 583, genre: 'detective', title: 'The Woman in White', author: 'Collins, Wilkie', birthYear: 1824, deathYear: 1889, bookshelves: ['Detective Fiction', 'Gothic Fiction'], downloadCount: 13200 },
  { gutenbergId: 204, genre: 'detective', title: 'The Innocence of Father Brown', author: 'Chesterton, G. K.', birthYear: 1874, deathYear: 1936, bookshelves: ['Detective Fiction', 'Short Stories'], downloadCount: 8900 },
  { gutenbergId: 863, genre: 'detective', title: 'The Mysterious Affair at Styles', author: 'Christie, Agatha', birthYear: 1890, deathYear: 1976, bookshelves: ['Detective Fiction', 'Mystery'], downloadCount: 19500 },

  // Philosophy
  { gutenbergId: 4363, genre: 'philosophy', title: 'Beyond Good and Evil', author: 'Nietzsche, Friedrich Wilhelm', birthYear: 1844, deathYear: 1900, bookshelves: ['Philosophy', 'German Literature'], downloadCount: 22100 },
  { gutenbergId: 205, genre: 'philosophy', title: 'Walden, and On The Duty Of Civil Disobedience', author: 'Thoreau, Henry David', birthYear: 1817, deathYear: 1862, bookshelves: ['Philosophy', 'American Literature'], downloadCount: 19800 },
  { gutenbergId: 2680, genre: 'philosophy', title: 'Meditations', author: 'Marcus Aurelius, Emperor of Rome', birthYear: 121, deathYear: 180, bookshelves: ['Philosophy', 'Classical Antiquity'], downloadCount: 29400 },
  { gutenbergId: 1497, genre: 'philosophy', title: 'The Republic', author: 'Plato', birthYear: -428, deathYear: -348, bookshelves: ['Philosophy', 'Classical Antiquity'], downloadCount: 26700 },
  { gutenbergId: 1232, genre: 'philosophy', title: 'The Prince', author: 'Machiavelli, Niccolò', birthYear: 1469, deathYear: 1527, bookshelves: ['Philosophy', 'Politics'], downloadCount: 31200 },
  { gutenbergId: 2944, genre: 'philosophy', title: 'Essays: First Series', author: 'Emerson, Ralph Waldo', birthYear: 1803, deathYear: 1882, bookshelves: ['Philosophy', 'American Literature'], downloadCount: 11200 },
  { gutenbergId: 5827, genre: 'philosophy', title: 'The Problems of Philosophy', author: 'Russell, Bertrand', birthYear: 1872, deathYear: 1970, bookshelves: ['Philosophy', 'British Literature'], downloadCount: 12600 },

  // Gothic Horror
  { gutenbergId: 84, genre: 'gothic', title: 'Frankenstein; Or, The Modern Prometheus', author: 'Shelley, Mary Wollstonecraft', birthYear: 1797, deathYear: 1851, bookshelves: ['Gothic Fiction', 'Science Fiction'], downloadCount: 72000 },
  { gutenbergId: 345, genre: 'gothic', title: 'Dracula', author: 'Stoker, Bram', birthYear: 1847, deathYear: 1912, bookshelves: ['Gothic Fiction', 'Horror'], downloadCount: 38900 },
  { gutenbergId: 43, genre: 'gothic', title: 'The Strange Case of Dr. Jekyll and Mr. Hyde', author: 'Stevenson, Robert Louis', birthYear: 1850, deathYear: 1894, bookshelves: ['Gothic Fiction', 'Horror'], downloadCount: 35600 },
  { gutenbergId: 174, genre: 'gothic', title: 'The Picture of Dorian Gray', author: 'Wilde, Oscar', birthYear: 1854, deathYear: 1900, bookshelves: ['Gothic Fiction', 'Classic Literature'], downloadCount: 42800 },
  { gutenbergId: 209, genre: 'gothic', title: 'The Turn of the Screw', author: 'James, Henry', birthYear: 1843, deathYear: 1916, bookshelves: ['Gothic Fiction', 'Horror'], downloadCount: 14700 },
  { gutenbergId: 2148, genre: 'gothic', title: 'The Works of Edgar Allan Poe — Volume 2', author: 'Poe, Edgar Allan', birthYear: 1809, deathYear: 1849, bookshelves: ['Gothic Fiction', 'Horror'], downloadCount: 17300 },
  { gutenbergId: 10007, genre: 'gothic', title: 'Carmilla', author: 'Le Fanu, Joseph Sheridan', birthYear: 1814, deathYear: 1873, bookshelves: ['Gothic Fiction', 'Horror'], downloadCount: 15800 },

  // Adventure
  { gutenbergId: 120, genre: 'adventure', title: 'Treasure Island', author: 'Stevenson, Robert Louis', birthYear: 1850, deathYear: 1894, bookshelves: ['Adventure', "Children's Literature"], downloadCount: 28500 },
  { gutenbergId: 1184, genre: 'adventure', title: 'The Count of Monte Cristo', author: 'Dumas, Alexandre', birthYear: 1802, deathYear: 1870, bookshelves: ['Adventure', 'Historical Fiction'], downloadCount: 31400 },
  { gutenbergId: 2701, genre: 'adventure', title: 'Moby-Dick; or, The Whale', author: 'Melville, Herman', birthYear: 1819, deathYear: 1891, bookshelves: ['Adventure', 'Best Books Ever Listings'], downloadCount: 44100 },
  { gutenbergId: 1257, genre: 'adventure', title: 'The Three Musketeers', author: 'Dumas, Alexandre', birthYear: 1802, deathYear: 1870, bookshelves: ['Adventure', 'Historical Fiction'], downloadCount: 20600 },
  { gutenbergId: 215, genre: 'adventure', title: 'The Call of the Wild', author: 'London, Jack', birthYear: 1876, deathYear: 1916, bookshelves: ['Adventure', 'American Literature'], downloadCount: 23900 },
  { gutenbergId: 16, genre: 'adventure', title: 'Peter Pan', author: 'Barrie, J. M.', birthYear: 1860, deathYear: 1937, bookshelves: ['Adventure', "Children's Literature"], downloadCount: 26100 },
  { gutenbergId: 521, genre: 'adventure', title: 'The Life and Adventures of Robinson Crusoe', author: 'Defoe, Daniel', birthYear: 1661, deathYear: 1731, bookshelves: ['Adventure', 'British Literature'], downloadCount: 19200 },

  // Poetry
  { gutenbergId: 1322, genre: 'poetry', title: 'Leaves of Grass', author: 'Whitman, Walt', birthYear: 1819, deathYear: 1892, bookshelves: ['Poetry', 'American Literature'], downloadCount: 16200 },
  { gutenbergId: 151, genre: 'poetry', title: 'The Rime of the Ancient Mariner', author: 'Coleridge, Samuel Taylor', birthYear: 1772, deathYear: 1834, bookshelves: ['Poetry', 'British Literature'], downloadCount: 9800 },
  { gutenbergId: 26, genre: 'poetry', title: 'Paradise Lost', author: 'Milton, John', birthYear: 1608, deathYear: 1674, bookshelves: ['Poetry', 'Epic Poetry'], downloadCount: 17500 },
  { gutenbergId: 8800, genre: 'poetry', title: 'The Divine Comedy', author: 'Dante Alighieri', birthYear: 1265, deathYear: 1321, bookshelves: ['Poetry', 'Italian Literature'], downloadCount: 21400 },
  { gutenbergId: 1934, genre: 'poetry', title: 'Songs of Innocence and of Experience', author: 'Blake, William', birthYear: 1757, deathYear: 1827, bookshelves: ['Poetry', 'British Literature'], downloadCount: 11800 },
  { gutenbergId: 12242, genre: 'poetry', title: 'Poems', author: 'Dickinson, Emily', birthYear: 1830, deathYear: 1886, bookshelves: ['Poetry', 'American Literature'], downloadCount: 10900 },
  { gutenbergId: 6130, genre: 'poetry', title: 'The Iliad', author: 'Homer', birthYear: -800, deathYear: -700, bookshelves: ['Poetry', 'Classical Antiquity'], downloadCount: 18700 },
];

async function fetchBookText(id) {
  const urls = [
    `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`,
    `https://www.gutenberg.org/files/${id}/${id}-0.txt`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const txt = await res.text();
      if (txt && txt.length > 5000) return txt;
    } catch {
      // Try next URL.
    }
  }
  return null;
}

function buildCleanExcerpt(rawText) {
  const stripped = stripGutenbergBoilerplate(rawText);
  const body = cleanGutenbergBody(stripped);
  if (body.length < 4000) return null;

  // Start ~22% into the book to skip front-matter/prefaces, snapping to paragraph start.
  let start = Math.floor(body.length * 0.22);
  const paraBreak = body.indexOf('\n\n', start);
  if (paraBreak !== -1 && paraBreak < body.length - 5000) {
    start = paraBreak + 2;
  }

  let end = Math.min(body.length, start + TARGET_EXCERPT_LEN);
  const endPara = body.lastIndexOf('\n\n', end);
  if (endPara > start + 5000) {
    end = endPara;
  }

  const excerpt = body.slice(start, end).trim();
  if (excerpt.length < 4000) return null;

  // Verify extractPassage succeeds reliably across several sample offsets.
  let successes = 0;
  for (const seed of [0.2, 0.4, 0.6, 0.75]) {
    if (extractPassage(excerpt, { rng: () => seed })) {
      successes += 1;
    }
  }
  return successes >= 2 ? excerpt : null;
}

async function main() {
  await mkdir(CORPUS_DIR, { recursive: true });
  const byGenre = new Map();

  for (const entry of CATALOG) {
    process.stdout.write(`Fetching #${entry.gutenbergId} (${entry.title})... `);
    const raw = await fetchBookText(entry.gutenbergId);
    if (!raw) {
      console.log('FAILED (download)');
      continue;
    }

    const excerpt = buildCleanExcerpt(raw);
    if (!excerpt) {
      console.log('FAILED (excerpt validation)');
      continue;
    }

    const list = byGenre.get(entry.genre) || [];
    list.push({
      gutenbergId: entry.gutenbergId,
      genre: entry.genre,
      title: entry.title,
      author: entry.author,
      birthYear: entry.birthYear,
      deathYear: entry.deathYear,
      bookshelves: entry.bookshelves,
      downloadCount: entry.downloadCount,
      coverUrl: `https://www.gutenberg.org/cache/epub/${entry.gutenbergId}/pg${entry.gutenbergId}.cover.medium.jpg`,
      excerpt,
    });
    byGenre.set(entry.genre, list);
    console.log(`OK (${excerpt.length} chars)`);
  }

  for (const [genre, books] of byGenre.entries()) {
    const outPath = path.join(CORPUS_DIR, `${genre}.json`);
    const payload = { genre, count: books.length, books };
    await writeFile(outPath, JSON.stringify(payload), 'utf8');
    console.log(`Wrote ${outPath} (${books.length} books)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
