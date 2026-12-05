/**
 * Project Gutenberg text normalization, passage extraction, and playable track construction.
 */

const START_MARKER_RE = /\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i;
const START_FALLBACK_RE = /START OF (?:THE|THIS) PROJECT GUTENBERG[^\n]*/i;
const END_MARKER_RE = /\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i;
const END_FALLBACK_RE = /End of (?:the )?Project Gutenberg/i;

/**
 * Removes Project Gutenberg header and footer boilerplate.
 * @param {string} rawText
 * @returns {string}
 */
export function stripGutenbergBoilerplate(rawText) {
  const normalized = String(rawText ?? '').replace(/\r\n?/g, '\n');

  let startIdx = 0;
  const startMatch = normalized.match(START_MARKER_RE) || normalized.match(START_FALLBACK_RE);
  if (startMatch && startMatch.index !== undefined) {
    startIdx = startMatch.index + startMatch[0].length;
  }

  let body = normalized.slice(startIdx);
  const endMatch = body.match(END_MARKER_RE) || body.match(END_FALLBACK_RE);
  if (endMatch && endMatch.index !== undefined) {
    body = body.slice(0, endMatch.index);
  }

  return body.trim();
}

/**
 * Cleans annotations, italics underscores, and chapter headings from a Gutenberg body.
 * @param {string} text
 * @returns {string}
 */
export function cleanGutenbergBody(text) {
  let cleaned = String(text ?? '')
    .replace(/\[(?:Illustration|Footnote|Sidenote|Transcriber['’]?s Note)[^\]]*\]/gi, ' ')
    .replace(/_([A-Za-z][^_\n]{0,40})_/g, '$1');

  const paragraphs = cleaned.split(/\n\s*\n/);
  const kept = [];

  for (const para of paragraphs) {
    const collapsed = para.replace(/\s+/g, ' ').trim();
    if (!collapsed) continue;

    // Skip short headings, roman numerals, or table-of-contents lines.
    const isShortHeading =
      collapsed.length < 70 &&
      (/^(?:CHAPTER|BOOK|PART|ACT|SCENE|VOLUME|CANTO|LETTER|PREFACE|CONTENTS|TABLE OF CONTENTS)\b/i.test(collapsed) ||
        /^[IVXLCDM]+\.?$/.test(collapsed) ||
        (collapsed === collapsed.toUpperCase() && /[A-Z]/.test(collapsed) && !/[a-z]/.test(collapsed)));

    if (isShortHeading) continue;

    const digitCount = (collapsed.match(/\d/g) || []).length;
    if (digitCount > collapsed.length * 0.35) continue;

    kept.push(collapsed);
  }

  return kept.join('\n\n');
}

/**
 * Normalizes a single display character into the 27-symbol playable alphabet (A-Z, SPACE) or null.
 * @param {string} ch
 * @returns {string|null}
 */
export function normalizePlayableChar(ch) {
  if (ch === ' ') return ' ';
  if (!ch) return null;
  const folded = ch.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/^[A-Za-z]$/.test(folded)) {
    return folded.toUpperCase();
  }
  return null;
}

function isValidPassage(candidate, minLen, maxLen) {
  if (candidate.length < minLen || candidate.length > maxLen) return false;
  const letters = (candidate.match(/[A-Za-z\u00C0-\u024F]/g) || []).length;
  const digits = (candidate.match(/\d/g) || []).length;
  if (letters / candidate.length < 0.65) return false;
  if (digits > 4) return false;

  const upperLetters = (candidate.match(/[A-Z]/g) || []).length;
  if (letters > 0 && upperLetters / letters > 0.4) return false;

  // Ensure enough playable characters remain after warm-up context.
  const tracks = buildTracks(candidate);
  const remainingPlayable = tracks.slots.filter((s) => s.playable && !s.isContext).length;
  return remainingPlayable >= 35;
}

function sliceCandidateWindow(windowText, minLen, maxLen) {
  if (windowText.length < minLen) return null;
  const slice = windowText.slice(0, maxLen);

  // Prefer ending on a sentence terminator inside [minLen, maxLen].
  let bestEnd = -1;
  const sentenceEndRe = /[.!?]["”’)\]]*(?=\s|$)/g;
  let match;
  while ((match = sentenceEndRe.exec(slice)) !== null) {
    const endPos = match.index + match[0].length;
    if (endPos >= minLen && endPos <= maxLen) {
      bestEnd = endPos;
    }
  }

  if (bestEnd === -1) {
    // Fallback to the last word boundary inside [minLen, maxLen].
    for (let i = Math.min(maxLen, slice.length) - 1; i >= minLen; i -= 1) {
      if (slice[i] === ' ') {
        bestEnd = i;
        break;
      }
    }
    // Check exact maxLen boundary if next char in windowText is whitespace.
    if (bestEnd === -1 && windowText.length > maxLen && windowText[maxLen] === ' ') {
      bestEnd = maxLen;
    }
  }

  if (bestEnd < minLen) return null;
  return slice.slice(0, bestEnd).trim();
}

/**
 * Extracts a clean 100-130 character passage from a random 15%-85% offset,
 * snapped to the next sentence boundary.
 * @param {string} rawText
 * @param {{ minLen?: number, maxLen?: number, rng?: () => number }} [options]
 * @returns {string|null}
 */
export function extractPassage(rawText, { minLen = 100, maxLen = 130, rng = Math.random } = {}) {
  const stripped = stripGutenbergBoilerplate(rawText);
  const body = cleanGutenbergBody(stripped);
  if (body.length < minLen + 40) return null;

  const minOffset = Math.floor(body.length * 0.15);
  const maxOffset = Math.max(minOffset + 1, Math.floor(body.length * 0.85) - maxLen);

  for (let attempt = 0; attempt < 15; attempt += 1) {
    const startOffset = minOffset + Math.floor(rng() * Math.max(1, maxOffset - minOffset));
    const searchRegion = body.slice(startOffset, startOffset + 1400);

    // Snap forward to next sentence boundary or paragraph break.
    let snappedIdx = -1;
    const sentenceStartRe = /(?:[.!?]["”’)\]]*\s+|\n\n)(?=["“‘(]?[A-Z])/;
    const match = searchRegion.match(sentenceStartRe);
    if (match && match.index !== undefined) {
      snappedIdx = match.index + match[0].length;
    } else if (attempt > 8) {
      // Relaxed fallback on late attempts: snap to next word boundary.
      const ws = searchRegion.indexOf(' ');
      if (ws !== -1) snappedIdx = ws + 1;
    }

    if (snappedIdx === -1) continue;

    const flattened = searchRegion
      .slice(snappedIdx, snappedIdx + maxLen + 80)
      .replace(/\n\s*\n/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const candidate = sliceCandidateWindow(flattened, minLen, maxLen);
    if (candidate && isValidPassage(candidate, minLen, maxLen)) {
      return candidate;
    }
  }

  return null;
}

/**
 * Builds parallel display and playable slots with an initial warm-up context.
 * Contiguous non-playable punctuation right after context is auto-revealed so
 * the initial cursor always lands on a playable character.
 * @param {string} targetText
 * @param {{ minContext?: number, maxContext?: number }} [options]
 */
export function buildTracks(targetText, { minContext = 15, maxContext = 20 } = {}) {
  const chars = Array.from(targetText);
  const maxSafeContext = Math.max(1, chars.length - 1);
  const clampedMin = Math.min(minContext, maxSafeContext);
  const clampedMax = Math.min(maxContext, maxSafeContext);

  let contextEnd = Math.min(18, maxSafeContext);
  for (let i = clampedMax; i >= clampedMin; i -= 1) {
    if (chars[i - 1] === ' ') {
      contextEnd = i;
      break;
    }
  }

  const slots = chars.map((display, index) => {
    const target = normalizePlayableChar(display);
    const playable = target !== null;
    const isContext = index < contextEnd;

    return {
      index,
      display,
      target,
      playable,
      isContext,
      solved: isContext,
      attempts: 0,
      wrongGuesses: [],
    };
  });

  // Auto-reveal any leading punctuation immediately following the warm-up context.
  let firstPlayableIndex = null;
  for (let i = contextEnd; i < slots.length; i += 1) {
    if (slots[i].playable) {
      firstPlayableIndex = i;
      break;
    }
    slots[i].solved = true;
  }

  return {
    context: chars.slice(0, contextEnd).join(''),
    targetText,
    slots,
    firstPlayableIndex,
  };
}
