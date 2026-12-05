/**
 * Gutendex catalog query + CORS-proxied Project Gutenberg plain text retrieval.
 */

import { buildHintData } from './hints.js';
import { extractPassage } from './textProcessor.js';
import { getGenreConfig, pickFallbackRound } from './fallbackCorpus.js';

const GUTENDEX_BASE = 'https://gutendex.com/books';
const FETCH_TIMEOUT_MS = 7000;

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Selects the best non-zip plain-text URL from Gutendex formats.
 * @param {Record<string, string>} formats
 * @returns {string|null}
 */
export function selectPlainTextUrl(formats = {}) {
  const preferredKeys = [
    'text/plain; charset=utf-8',
    'text/plain; charset=us-ascii',
    'text/plain; charset=iso-8859-1',
    'text/plain',
  ];

  for (const key of preferredKeys) {
    const url = formats[key];
    if (url && !url.endsWith('.zip')) return url;
  }

  for (const [mime, url] of Object.entries(formats)) {
    if (mime.startsWith('text/plain') && url && !url.endsWith('.zip')) {
      return url;
    }
  }

  return null;
}

function buildProxyUrls(rawUrl) {
  const encoded = encodeURIComponent(rawUrl);
  return [
    `https://api.allorigins.win/raw?url=${encoded}`,
    `https://api.codetabs.com/v1/proxy?quest=${encoded}`,
  ];
}

async function fetchRawBookText(txtUrl) {
  for (const proxyUrl of buildProxyUrls(txtUrl)) {
    try {
      const response = await fetchWithTimeout(proxyUrl, { method: 'GET' });
      if (!response.ok) continue;
      const text = await response.text();
      if (!text || text.length < 1500) continue;
      if (/^\s*(?:<!DOCTYPE|<html)/i.test(text)) continue;
      return text;
    } catch {
      // Try next proxy.
    }
  }
  return null;
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function fetchCatalogPage(genreConfig, page) {
  const params = new URLSearchParams({
    languages: 'en',
    page: String(page),
  });
  if (genreConfig.topic) {
    params.set('topic', genreConfig.topic);
  }

  const url = `${GUTENDEX_BASE}?${params.toString()}`;
  const res = await fetchWithTimeout(url, { method: 'GET' });
  if (!res.ok) return null;
  return res.json();
}

/**
 * Fetches a live Project Gutenberg round via Gutendex + CORS proxy, falling back
 * cleanly to the bundled public-domain corpus on any network/CORS/extraction error.
 * @param {string} genreId
 * @param {{ excludeIds?: Array<string|number>, onStatus?: (msg: string) => void }} [options]
 */
export async function fetchGutenbergRound(genreId = 'random', { excludeIds = [], onStatus } = {}) {
  const genreConfig = getGenreConfig(genreId);
  const excluded = new Set(excludeIds.map(String));

  try {
    onStatus?.(`Searching ${genreConfig.label} catalog…`);
    const randomPage = 1 + Math.floor(Math.random() * 5);
    let data = await fetchCatalogPage(genreConfig, randomPage);
    let activePage = randomPage;

    if (!data?.results?.length && randomPage !== 1) {
      activePage = 1;
      data = await fetchCatalogPage(genreConfig, 1);
    }

    const results = data?.results || [];
    const eligible = results
      .map((book, index) => ({
        book,
        txtUrl: selectPlainTextUrl(book.formats),
        downloadRank: (activePage - 1) * 32 + index + 1,
      }))
      .filter((item) => item.txtUrl && !excluded.has(String(item.book.id)));

    if (eligible.length === 0) {
      throw new Error('No eligible plain-text books on catalog page.');
    }

    shuffleInPlace(eligible);

    // Try up to 2 candidates in case one book lacks a clean extractable passage.
    for (const candidate of eligible.slice(0, 2)) {
      onStatus?.('Retrieving passage from Project Gutenberg…');
      const rawText = await fetchRawBookText(candidate.txtUrl);
      if (!rawText) continue;

      const passage = extractPassage(rawText);
      if (!passage) continue;

      const { book, downloadRank } = candidate;
      const hintData = buildHintData(book, genreConfig.label);
      const coverUrl = book.formats?.['image/jpeg'] || null;

      return {
        id: `pg-${book.id}-${Date.now()}`,
        gutenbergId: book.id,
        genre: genreId,
        genreLabel: genreConfig.label,
        targetText: passage,
        hintData,
        revealData: {
          gutenbergId: book.id,
          title: book.title || 'Untitled Work',
          author: hintData.authorFullName,
          lifespan: hintData.lifespan,
          coverUrl,
          downloadCount: Number.isFinite(book.download_count) ? book.download_count : null,
          downloadRank,
          gutenbergUrl: `https://www.gutenberg.org/ebooks/${book.id}`,
          sourceMode: 'live',
        },
        aiTrack: null,
      };
    }

    throw new Error('Failed to extract clean passage from live candidates.');
  } catch {
    onStatus?.('Using archival Gutenberg edition…');
    return pickFallbackRound(genreId, excludeIds);
  }
}
