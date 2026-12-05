/**
 * Progressive Literary Hint Ladder formatting and spoiler scrubbing.
 */

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'into', 'onto', 'upon', 'over', 'under',
  'that', 'this', 'these', 'those', 'his', 'her', 'its', 'their', 'our', 'your',
  'are', 'was', 'were', 'been', 'have', 'has', 'had', 'not', 'but', 'all', 'any',
  'one', 'two', 'new', 'old', 'tale', 'story', 'book', 'novel', 'works', 'volume',
  'part', 'life', 'adventures', 'complete', 'edition', 'selected', 'great',
]);

/**
 * Converts Gutendex "Last, First" author names into "First Last".
 * @param {string} rawName
 * @returns {string}
 */
export function formatAuthorName(rawName) {
  const cleaned = String(rawName ?? '').trim();
  if (!cleaned) return 'Unknown Author';

  const commaParts = cleaned.split(',').map((p) => p.trim()).filter(Boolean);
  if (commaParts.length >= 2) {
    const [last, ...rest] = commaParts;
    return `${rest.join(' ')} ${last}`.replace(/\s+/g, ' ').trim();
  }
  return cleaned;
}

/**
 * Formats an author's birth/death lifespan string.
 * @param {number|null|undefined} birthYear
 * @param {number|null|undefined} deathYear
 * @returns {string}
 */
export function formatLifespan(birthYear, deathYear) {
  const hasBirth = Number.isFinite(birthYear);
  const hasDeath = Number.isFinite(deathYear);

  if (hasBirth && hasDeath) return `${birthYear}–${deathYear}`;
  if (hasBirth) return `b. ${birthYear}`;
  if (hasDeath) return `d. ${deathYear}`;
  return 'Dates unknown';
}

function tokenizeAlpha(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/['’]s\b/g, '')
    .match(/[a-z]{3,}/g) || [];
}

/**
 * Extracts spoiler tokens (title words and author name parts) to scrub from hints.
 * @param {string} title
 * @param {Array<{ name?: string }|string>} authors
 * @returns {Set<string>}
 */
export function extractSpoilerTokens(title, authors = []) {
  const tokens = new Set();

  for (const tok of tokenizeAlpha(title)) {
    if (!STOP_WORDS.has(tok)) {
      tokens.add(tok);
    }
  }

  for (const author of authors) {
    const name = typeof author === 'string' ? author : author?.name || '';
    for (const tok of tokenizeAlpha(name)) {
      if (!STOP_WORDS.has(tok)) {
        tokens.add(tok);
      }
    }
  }

  return tokens;
}

function containsSpoiler(text, spoilerTokens) {
  if (!spoilerTokens || spoilerTokens.size === 0) return false;
  const words = tokenizeAlpha(text);
  return words.some((word) => spoilerTokens.has(word));
}

/**
 * Scrubs subject tags of any words matching author names or book title.
 * @param {string[]} subjects
 * @param {string} title
 * @param {Array<{ name?: string }|string>} authors
 * @returns {string[]}
 */
export function scrubSubjects(subjects = [], title = '', authors = []) {
  const spoilers = extractSpoilerTokens(title, authors);
  const seen = new Set();
  const scrubbed = [];

  for (const raw of subjects) {
    const tag = String(raw ?? '').trim();
    if (!tag) continue;
    if (containsSpoiler(tag, spoilers)) continue;

    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    scrubbed.push(tag);

    if (scrubbed.length >= 5) break;
  }

  return scrubbed.length > 0 ? scrubbed : ['Classic English literature'];
}

/**
 * Constructs the 3-step hint payload for a round.
 * @param {{
 *   title?: string,
 *   authors?: Array<{ name?: string, birth_year?: number|null, death_year?: number|null }>,
 *   bookshelves?: string[],
 *   subjects?: string[]
 * }} bookMeta
 * @param {string} genreLabel
 */
export function buildHintData(bookMeta, genreLabel = 'Classic Literature') {
  const authors = Array.isArray(bookMeta?.authors) ? bookMeta.authors : [];
  const primary = authors[0] || {};
  const title = bookMeta?.title || '';
  const spoilers = extractSpoilerTokens(title, authors);

  const cleanedShelves = (bookMeta?.bookshelves || [])
    .map((s) => String(s ?? '').replace(/^Browsing:\s*/i, '').trim())
    .filter((s) => s && !containsSpoiler(s, spoilers));

  const uniqueShelves = [...new Set(cleanedShelves)].slice(0, 2);
  const bookshelf = uniqueShelves.length > 0 ? uniqueShelves.join(' · ') : genreLabel;

  return {
    lifespan: formatLifespan(primary.birth_year, primary.death_year),
    bookshelf,
    scrubbedSubjects: scrubSubjects(bookMeta?.subjects || [], title, authors),
    authorFullName: formatAuthorName(primary.name),
    bookTitle: title || 'Untitled Work',
  };
}
