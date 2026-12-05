/**
 * Genre catalog and bundled public-domain fallback corpus from Project Gutenberg.
 */

import { buildHintData } from './hints.js';

export const GENRES = Object.freeze([
  { id: 'random', label: 'Random Classic', topic: '', description: 'Any public-domain classic' },
  { id: 'science-fiction', label: 'Science Fiction', topic: 'science fiction', description: 'Wells, Verne & future worlds' },
  { id: 'detective', label: 'Detective Fiction', topic: 'detective', description: 'Sleuths, clues & mysteries' },
  { id: 'philosophy', label: 'Philosophy', topic: 'philosophy', description: 'Ideas, ethics & essays' },
  { id: 'gothic', label: 'Gothic Horror', topic: 'gothic', description: 'Shadows, castles & dread' },
  { id: 'adventure', label: 'Adventure', topic: 'adventure', description: 'Voyages, quests & peril' },
  { id: 'poetry', label: 'Poetry', topic: 'poetry', description: 'Verse, meter & imagery' },
]);

export function getGenreConfig(genreId) {
  return GENRES.find((g) => g.id === genreId) || GENRES[0];
}

export const FALLBACK_PASSAGES = Object.freeze([
  {
    gutenbergId: 35,
    genre: 'science-fiction',
    title: 'The Time Machine',
    author: 'Wells, H. G.',
    birthYear: 1866,
    deathYear: 1946,
    bookshelves: ['Science Fiction', 'Classic Literature'],
    subjects: ['Time travel -- Fiction', 'Dystopias -- Fiction', 'Future life -- Fiction'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/35/pg35.cover.medium.jpg',
    downloadCount: 24500,
    passage: 'There are really four dimensions, three which we call the three planes of Space, and a fourth, Time.',
  },
  {
    gutenbergId: 164,
    genre: 'science-fiction',
    title: 'Twenty Thousand Leagues Under the Seas',
    author: 'Verne, Jules',
    birthYear: 1828,
    deathYear: 1905,
    bookshelves: ['Science Fiction', 'Adventure'],
    subjects: ['Submarines (Ships) -- Fiction', 'Sea stories', 'Underwater exploration -- Fiction'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/164/pg164.cover.medium.jpg',
    downloadCount: 18200,
    passage: 'The sea is everything. It covers seven tenths of the terrestrial globe. Its breath is pure and healthy.',
  },
  {
    gutenbergId: 1661,
    genre: 'detective',
    title: 'The Adventures of Sherlock Holmes',
    author: 'Doyle, Arthur Conan',
    birthYear: 1859,
    deathYear: 1930,
    bookshelves: ['Detective Fiction', 'Mystery'],
    subjects: ['Private investigators -- England -- Fiction', 'Mystery and detective stories', 'London (England) -- Fiction'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/1661/pg1661.cover.medium.jpg',
    downloadCount: 41000,
    passage: 'You see, but you do not observe. The distinction is clear. For example, you have frequently seen the steps.',
  },
  {
    gutenbergId: 155,
    genre: 'detective',
    title: 'The Moonstone',
    author: 'Collins, Wilkie',
    birthYear: 1824,
    deathYear: 1889,
    bookshelves: ['Detective Fiction', 'Mystery'],
    subjects: ['Jewelry theft -- Fiction', 'Country homes -- England -- Fiction', 'Mystery fiction'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/155/pg155.cover.medium.jpg',
    downloadCount: 11400,
    passage: 'Here is the clue that points directly to the truth, though none of us had eyes sharp enough to read it then.',
  },
  {
    gutenbergId: 4363,
    genre: 'philosophy',
    title: 'Beyond Good and Evil',
    author: 'Nietzsche, Friedrich Wilhelm',
    birthYear: 1844,
    deathYear: 1900,
    bookshelves: ['Philosophy', 'German Literature'],
    subjects: ['Ethics', 'Philosophy, Modern -- 19th century', 'Moral philosophy'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/4363/pg4363.cover.medium.jpg',
    downloadCount: 22100,
    passage: 'The thought of suicide is a great consolation: by means of it one gets successfully through many a bad night.',
  },
  {
    gutenbergId: 205,
    genre: 'philosophy',
    title: 'Walden, and On The Duty Of Civil Disobedience',
    author: 'Thoreau, Henry David',
    birthYear: 1817,
    deathYear: 1862,
    bookshelves: ['Philosophy', 'American Literature'],
    subjects: ['Solitude', 'Natural history -- Massachusetts', 'Transcendentalism (New England)'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/205/pg205.cover.medium.jpg',
    downloadCount: 19800,
    passage: 'I went to the woods because I wished to live deliberately, to front only the essential facts of life.',
  },
  {
    gutenbergId: 84,
    genre: 'gothic',
    title: 'Frankenstein; Or, The Modern Prometheus',
    author: 'Shelley, Mary Wollstonecraft',
    birthYear: 1797,
    deathYear: 1851,
    bookshelves: ['Gothic Fiction', 'Science Fiction'],
    subjects: ['Scientists -- Fiction', 'Monsters -- Fiction', 'Horror tales'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/84/pg84.cover.medium.jpg',
    downloadCount: 72000,
    passage: 'It was on a dreary night of November that I beheld the accomplishment of my toils with an anxiety like agony.',
  },
  {
    gutenbergId: 345,
    genre: 'gothic',
    title: 'Dracula',
    author: 'Stoker, Bram',
    birthYear: 1847,
    deathYear: 1912,
    bookshelves: ['Gothic Fiction', 'Horror'],
    subjects: ['Vampires -- Fiction', 'Epistolary fiction', 'Transylvania (Romania) -- Fiction'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/345/pg345.cover.medium.jpg',
    downloadCount: 38900,
    passage: 'Listen to them, the children of the night. What music they make! I saw him smile as the wolves howled.',
  },
  {
    gutenbergId: 120,
    genre: 'adventure',
    title: 'Treasure Island',
    author: 'Stevenson, Robert Louis',
    birthYear: 1850,
    deathYear: 1894,
    bookshelves: ['Adventure', 'Children\'s Literature'],
    subjects: ['Pirates -- Fiction', 'Buried treasure -- Fiction', 'Sea stories'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/120/pg120.cover.medium.jpg',
    downloadCount: 28500,
    passage: 'Fifteen men on the dead man\'s chest, yo-ho-ho, and a bottle of rum! Drink and the devil had done for the rest.',
  },
  {
    gutenbergId: 1184,
    genre: 'adventure',
    title: 'The Count of Monte Cristo',
    author: 'Dumas, Alexandre',
    birthYear: 1802,
    deathYear: 1870,
    bookshelves: ['Adventure', 'Historical Fiction'],
    subjects: ['Revenge -- Fiction', 'Prisoners -- France -- Fiction', 'Pirates -- Mediterranean Sea -- Fiction'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/1184/pg1184.cover.medium.jpg',
    downloadCount: 31400,
    passage: 'All human wisdom is contained in these two words, Wait and Hope, until the appointed hour arrives at last.',
  },
  {
    gutenbergId: 1322,
    genre: 'poetry',
    title: 'Leaves of Grass',
    author: 'Whitman, Walt',
    birthYear: 1819,
    deathYear: 1892,
    bookshelves: ['Poetry', 'American Literature'],
    subjects: ['American poetry -- 19th century', 'Nature -- Poetry', 'Democracy -- Poetry'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/1322/pg1322.cover.medium.jpg',
    downloadCount: 16200,
    passage: 'I celebrate myself, and sing myself, and what I assume you shall assume, for every atom belongs to you.',
  },
  {
    gutenbergId: 151,
    genre: 'poetry',
    title: 'The Rime of the Ancient Mariner',
    author: 'Coleridge, Samuel Taylor',
    birthYear: 1772,
    deathYear: 1834,
    bookshelves: ['Poetry', 'British Literature'],
    subjects: ['Albatrosses -- Poetry', 'Sailors -- Poetry', 'Sea poetry'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/151/pg151.cover.medium.jpg',
    downloadCount: 9800,
    passage: 'Water, water, every where, and all the boards did shrink; water, water, every where, nor any drop to drink.',
  },
  {
    gutenbergId: 1342,
    genre: 'random',
    title: 'Pride and Prejudice',
    author: 'Austen, Jane',
    birthYear: 1775,
    deathYear: 1817,
    bookshelves: ['Best Books Ever Listings', 'Classic Fiction'],
    subjects: ['Courtship -- Fiction', 'Social classes -- England -- Fiction', 'Sisters -- Fiction'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/1342/pg1342.cover.medium.jpg',
    downloadCount: 64500,
    passage: 'It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.',
  },
  {
    gutenbergId: 2701,
    genre: 'random',
    title: 'Moby-Dick; or, The Whale',
    author: 'Melville, Herman',
    birthYear: 1819,
    deathYear: 1891,
    bookshelves: ['Adventure', 'Best Books Ever Listings'],
    subjects: ['Whaling -- Fiction', 'Ship captains -- Fiction', 'Sea stories'],
    coverUrl: 'https://www.gutenberg.org/cache/epub/2701/pg2701.cover.medium.jpg',
    downloadCount: 44100,
    passage: 'Whenever I find myself growing grim about the mouth, I account it high time to get to sea as soon as I can.',
  },
]);

/**
 * Picks a random fallback round for the chosen genre, avoiding recently played IDs.
 * @param {string} genreId
 * @param {Array<string|number>} [excludeIds]
 */
export function pickFallbackRound(genreId = 'random', excludeIds = []) {
  const genreConfig = getGenreConfig(genreId);
  const excluded = new Set(excludeIds.map(String));

  let pool =
    genreId === 'random'
      ? [...FALLBACK_PASSAGES]
      : FALLBACK_PASSAGES.filter((entry) => entry.genre === genreId);

  if (pool.length === 0) {
    pool = [...FALLBACK_PASSAGES];
  }

  const fresh = pool.filter((entry) => !excluded.has(String(entry.gutenbergId)));
  const candidates = fresh.length > 0 ? fresh : pool;
  const chosen = candidates[Math.floor(Math.random() * candidates.length)];

  const bookMeta = {
    title: chosen.title,
    authors: [
      {
        name: chosen.author,
        birth_year: chosen.birthYear,
        death_year: chosen.deathYear,
      },
    ],
    bookshelves: chosen.bookshelves,
    subjects: chosen.subjects,
  };

  const hintData = buildHintData(bookMeta, genreConfig.label);

  return {
    id: `pg-${chosen.gutenbergId}-${Date.now()}`,
    gutenbergId: chosen.gutenbergId,
    genre: genreId,
    genreLabel: genreConfig.label,
    targetText: chosen.passage,
    hintData,
    revealData: {
      gutenbergId: chosen.gutenbergId,
      title: chosen.title,
      author: hintData.authorFullName,
      lifespan: hintData.lifespan,
      coverUrl: chosen.coverUrl,
      downloadCount: chosen.downloadCount,
      downloadRank: null,
      gutenbergUrl: `https://www.gutenberg.org/ebooks/${chosen.gutenbergId}`,
      sourceMode: 'fallback',
    },
    aiTrack: null,
  };
}
