/**
 * Large Human Model (LHM) browser controller.
 */

import { H0, computeShannonMetrics, getSurpriseLevel } from './entropy.js';
import { GENRES } from './fallbackCorpus.js';
import { fetchGutenbergRound } from './gutenberg.js?v=2';
import {
  createRoundState,
  forfeitRound,
  getCompletedAttempts,
  revealNextHint,
  submitGuess,
} from './roundState.js';
import {
  BENCHMARK_MODELS,
  buildLeaderboard,
  clearScores,
  getChallengeSummary,
  isEligibleForScoreboard,
  loadScores,
  saveScore,
} from './scoreboard.js';

const INTRO_STORAGE_KEY = 'lhm_intro_seen';
const INTRO_EYEBROWS = [
  'SLIDE 1 OF 4 · MURRAY HILL, 1951',
  'SLIDE 2 OF 4 · INFORMATION THEORY',
  'SLIDE 3 OF 4 · 86 BILLION NEURONS',
  'SLIDE 4 OF 4 · HOW TO PLAY',
];

const METRIC_EXPLAINERS = Object.freeze({
  'hit-rate': {
    title: '1st-Try Hit Rate (q₁)',
    body: "How often you nailed the hidden character on your very first guess. Betty Shannon averaged 69–79%—higher means you're reading the author's mind.",
  },
  'h-mid': {
    title: 'Midpoint Entropy (H_mid)',
    body: 'Your overall score in bits per character—think of bits as yes/no questions needed to pinpoint the next letter. Lower is better: random guessing takes 4.75 bits, GPT-2 Small scores ~1.15, and Betty Shannon averaged ~0.95.',
  },
  'h-upper': {
    title: 'Upper Bound (H_upper)',
    body: 'The cautious ceiling on your surprise score—the highest your true entropy could reasonably be based on your guesses so far.',
  },
  'h-lower': {
    title: 'Lower Bound (H_lower)',
    body: 'The optimistic floor on your surprise score—the lowest your true entropy could be if every guess followed an optimal strategy. As you predict more letters, Lower and Upper tighten around your true score.',
  },
  redundancy: {
    title: 'English Redundancy (R)',
    body: "How much of the text you could predict from context alone without seeing it. At 75% redundancy, 3 out of every 4 characters' worth of information is already implied by spelling, grammar, and meaning.",
  },
  'entropy-scale': {
    title: 'Entropy Scale',
    body: "A visual ruler from 0.0 (perfect foresight) to 4.75 (blind random guessing). The red bar and pin mark your live score range against Betty Shannon's 1951 range (0.6–1.3) and modern LLMs (~0.7).",
  },
  'rank-distribution': {
    title: 'Guess-Rank Distribution',
    body: 'A running tally of how many characters took 1 guess, 2 guesses, 3 guesses, or more. Tall green bars at 1st mean strong predictions and low surprise.',
  },
});

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

const appState = {
  view: 'setup',
  returnView: 'setup',
  selectedGenre: 'random',
  round: null,
  loading: false,
  roundRequestId: 0,
  lastSavedRoundId: null,
  recentBookIds: [],
  keyButtons: new Map(),
  introSlideIndex: 0,
  activeMetricKey: null,
  activeAnchorEl: null,
  scores: loadScores(),
};

const els = {
  pageFrame: document.getElementById('page-frame'),
  siteHomeLink: document.getElementById('site-home-link'),
  newGameBtn: document.getElementById('new-game-btn'),
  setupView: document.getElementById('setup-view'),
  genreGrid: document.getElementById('genre-grid'),
  resumeGameBtn: document.getElementById('resume-game-btn'),
  challengeBanner: document.getElementById('challenge-banner'),
  scoreboardList: document.getElementById('scoreboard-list'),
  clearScoresBtn: document.getElementById('clear-scores-btn'),
  gameView: document.getElementById('game-view'),
  passageLoading: document.getElementById('passage-loading'),
  loadingStatusText: document.getElementById('loading-status-text'),
  passageDisplay: document.getElementById('passage-display'),
  statusLine: document.getElementById('status-line'),
  progressCounter: document.getElementById('progress-counter'),
  keyboardSection: document.getElementById('keyboard-section'),
  keyboardRows: document.getElementById('keyboard-rows'),
  unsealHintBtn: document.getElementById('unseal-hint-btn'),
  forfeitBtn: document.getElementById('forfeit-btn'),
  hintActions: document.getElementById('hint-actions'),
  coverFrame: document.getElementById('cover-frame'),
  revealCoverImg: document.getElementById('reveal-cover-img'),
  coverFallback: document.getElementById('cover-fallback'),
  coverFallbackTitle: document.getElementById('cover-fallback-title'),
  coverFallbackAuthor: document.getElementById('cover-fallback-author'),
  hintTitleSlot: document.getElementById('hint-title-slot'),
  hintTitleValue: document.getElementById('hint-title-value'),
  hintAuthorSlot: document.getElementById('hint-author-slot'),
  hintAuthorValue: document.getElementById('hint-author-value'),
  hintEraSlot: document.getElementById('hint-era-slot'),
  hintEraValue: document.getElementById('hint-era-value'),
  revealStats: document.getElementById('reveal-stats'),
  revealGutenbergLink: document.getElementById('reveal-gutenberg-link'),
  nextBookBar: document.getElementById('next-book-bar'),
  nextRoundBtn: document.getElementById('next-round-btn'),
  roundSummary: document.getElementById('round-summary'),
  heatmapPassage: document.getElementById('heatmap-passage'),
  verdictLine: document.getElementById('verdict-line'),
  metricN: document.getElementById('metric-n'),
  metricHitRate: document.getElementById('metric-hit-rate'),
  metricHUpper: document.getElementById('metric-h-upper'),
  metricHLower: document.getElementById('metric-h-lower'),
  metricHMid: document.getElementById('metric-h-mid'),
  metricRedundancy: document.getElementById('metric-redundancy'),
  explainableItems: Array.from(document.querySelectorAll('.ledger-explainable[data-metric]')),
  metricPopover: document.getElementById('metric-popover'),
  metricPopoverTitle: document.getElementById('metric-popover-title'),
  metricPopoverBody: document.getElementById('metric-popover-body'),
  metricPopoverClose: document.getElementById('metric-popover-close'),
  ledgerHelpBtn: document.getElementById('ledger-help-btn'),
  ledgerGuideModal: document.getElementById('ledger-guide-modal'),
  ledgerGuideCloseBtn: document.getElementById('ledger-guide-close-btn'),
  ledgerGuideDoneBtn: document.getElementById('ledger-guide-done-btn'),
  benchmarkReadout: document.getElementById('benchmark-readout'),
  playerInterval: document.getElementById('player-interval'),
  playerPin: document.getElementById('player-pin'),
  rankHistogram: document.getElementById('rank-histogram'),
  stabilityNote: document.getElementById('stability-note'),
  introView: document.getElementById('intro-view'),
  introOpenBtn: document.getElementById('intro-open-btn'),
  introSlideEyebrow: document.getElementById('intro-slide-eyebrow'),
  introSlides: Array.from(document.querySelectorAll('.intro-slide')),
  introDots: Array.from(document.querySelectorAll('.carousel-dot')),
  introPrevBtn: document.getElementById('intro-prev-btn'),
  introNextBtn: document.getElementById('intro-next-btn'),
};

function isLedgerGuideOpen() {
  return !els.ledgerGuideModal.hidden;
}

function closeMetricPopover() {
  appState.activeMetricKey = null;
  appState.activeAnchorEl = null;
  els.metricPopover.hidden = true;
  for (const item of els.explainableItems) {
    item.classList.remove('active');
    item.setAttribute('aria-expanded', 'false');
  }
}

function positionMetricPopover(anchorEl) {
  const rect = anchorEl.getBoundingClientRect();
  const popRect = els.metricPopover.getBoundingClientRect();
  const margin = 12;

  let left;
  let top;

  if (rect.left >= popRect.width + 20) {
    // Anchor directly to the left of the clicked ledger element on desktop.
    left = rect.left - popRect.width - 12;
    top = rect.top + rect.height / 2 - popRect.height / 2;
    top = Math.max(margin, Math.min(window.innerHeight - popRect.height - margin, top));
  } else {
    // Narrow viewport: center near element and place above or below.
    left = rect.left + rect.width / 2 - popRect.width / 2;
    left = Math.max(margin, Math.min(window.innerWidth - popRect.width - margin, left));
    top =
      rect.top >= popRect.height + 16
        ? rect.top - popRect.height - 10
        : Math.min(window.innerHeight - popRect.height - margin, rect.bottom + 10);
  }

  els.metricPopover.style.left = `${Math.round(left)}px`;
  els.metricPopover.style.top = `${Math.round(top)}px`;
}

function toggleMetricPopover(metricKey, anchorEl) {
  if (!metricKey || !anchorEl || appState.activeMetricKey === metricKey) {
    closeMetricPopover();
    return;
  }

  const info = METRIC_EXPLAINERS[metricKey];
  if (!info) return;

  appState.activeMetricKey = metricKey;
  appState.activeAnchorEl = anchorEl;
  els.metricPopoverTitle.textContent = info.title;
  els.metricPopoverBody.textContent = info.body;
  els.metricPopover.hidden = false;

  for (const item of els.explainableItems) {
    const active = item === anchorEl;
    item.classList.toggle('active', active);
    item.setAttribute('aria-expanded', active ? 'true' : 'false');
  }

  positionMetricPopover(anchorEl);
}

function openLedgerGuideModal() {
  closeMetricPopover();
  els.ledgerGuideModal.hidden = false;
  els.ledgerGuideDoneBtn.focus();
}

function closeLedgerGuideModal() {
  els.ledgerGuideModal.hidden = true;
  els.ledgerHelpBtn.blur();
}

function markIntroSeen() {
  try {
    localStorage.setItem(INTRO_STORAGE_KEY, 'true');
  } catch {
    // Ignore storage restrictions.
  }
}

function hasSeenIntro() {
  try {
    return localStorage.getItem(INTRO_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function canResumeActiveRound() {
  return Boolean(appState.returnView === 'game' && appState.round && !appState.round.completed);
}

function setIntroSlide(index) {
  const lastIdx = els.introSlides.length - 1;
  const clamped = Math.max(0, Math.min(lastIdx, index));
  appState.introSlideIndex = clamped;

  els.introSlideEyebrow.textContent = INTRO_EYEBROWS[clamped] || INTRO_EYEBROWS[0];

  els.introSlides.forEach((slideEl, idx) => {
    slideEl.classList.toggle('active', idx === clamped);
  });

  els.introDots.forEach((dotEl, idx) => {
    const active = idx === clamped;
    dotEl.classList.toggle('active', active);
    dotEl.setAttribute('aria-selected', active ? 'true' : 'false');
  });

  els.introPrevBtn.disabled = clamped === 0;
  const isLast = clamped === lastIdx;
  if (isLast) {
    els.introNextBtn.textContent = canResumeActiveRound()
      ? 'Resume Game \u2192'
      : 'Begin Experiment \u2192';
  } else {
    els.introNextBtn.textContent = 'Next \u2192';
  }
}

function showIntroView(returnView = 'setup') {
  closeMetricPopover();
  appState.returnView = returnView;
  appState.view = 'intro';
  els.introView.hidden = false;
  els.setupView.hidden = true;
  els.gameView.hidden = true;
  els.newGameBtn.hidden = false;
  els.introOpenBtn.classList.add('is-active');
  els.introOpenBtn.setAttribute('aria-current', 'page');
  els.pageFrame.classList.remove('in-game');
  els.pageFrame.classList.add('in-intro');

  setIntroSlide(0);
  window.scrollTo(0, 0);
}

function exitIntroView() {
  markIntroSeen();
  if (canResumeActiveRound()) {
    showGameView();
  } else {
    showSetupView();
  }
}

function initIntroView() {
  els.introOpenBtn.addEventListener('click', () => {
    if (appState.view === 'intro') {
      els.introOpenBtn.blur();
      return;
    }
    const returnTo =
      appState.view === 'game' && appState.round && !appState.round.completed
        ? 'game'
        : 'setup';
    showIntroView(returnTo);
    els.introOpenBtn.blur();
  });

  els.introPrevBtn.addEventListener('click', () => {
    if (appState.introSlideIndex > 0) {
      setIntroSlide(appState.introSlideIndex - 1);
    }
    els.introPrevBtn.blur();
  });

  els.introNextBtn.addEventListener('click', () => {
    els.introNextBtn.blur();
    if (appState.introSlideIndex < els.introSlides.length - 1) {
      setIntroSlide(appState.introSlideIndex + 1);
    } else {
      exitIntroView();
    }
  });

  els.introDots.forEach((dotEl) => {
    dotEl.addEventListener('click', () => {
      const target = Number(dotEl.dataset.slideTarget);
      if (Number.isFinite(target)) {
        setIntroSlide(target);
      }
      dotEl.blur();
    });
  });
}

function showSetupView() {
  appState.roundRequestId += 1;
  appState.loading = false;
  appState.view = 'setup';
  closeMetricPopover();
  els.introView.hidden = true;
  els.setupView.hidden = false;
  els.gameView.hidden = true;
  els.newGameBtn.hidden = true;
  els.introOpenBtn.classList.remove('is-active');
  els.introOpenBtn.removeAttribute('aria-current');
  els.pageFrame.classList.remove('in-game', 'in-intro');
  els.resumeGameBtn.hidden = !(appState.round && !appState.round.completed);
  renderScoreboard();
}

function renderScoreboard() {
  const summary = getChallengeSummary(appState.scores);
  els.clearScoresBtn.hidden = appState.scores.length === 0;

  if (!summary.bestScore) {
    els.challengeBanner.textContent = `Challenge: Complete a passage and beat ${summary.nextRival.name} (${summary.nextRival.bpc.toFixed(2)} bpc).`;
  } else if (!summary.nextRival) {
    els.challengeBanner.textContent = `Your Best: ${summary.bestScore.hMid.toFixed(2)} bpc · All ${summary.totalModels} benchmark models surpassed!`;
  } else {
    els.challengeBanner.textContent = `Your Best: ${summary.bestScore.hMid.toFixed(2)} bpc · Beat ${summary.beatenCount}/${summary.totalModels} models · Next Rival: ${summary.nextRival.name} (${summary.nextRival.bpc.toFixed(2)} bpc)`;
  }

  const rows = buildLeaderboard(appState.scores);
  els.scoreboardList.textContent = '';

  for (const entry of rows) {
    const li = document.createElement('li');
    const classes = ['score-row'];
    if (entry.isPlayer) classes.push('is-player');
    if (entry.beaten) classes.push('is-beaten');
    if (entry.isNextRival) classes.push('is-next-rival');
    li.className = classes.join(' ');

    const rankSpan = document.createElement('span');
    rankSpan.className = 'score-rank';
    rankSpan.textContent = `#${entry.rank}`;

    const identity = document.createElement('div');
    identity.className = 'score-identity';

    const nameLine = document.createElement('div');
    nameLine.className = 'score-name-line';

    const nameSpan = document.createElement('span');
    nameSpan.className = 'score-name';
    nameSpan.textContent = entry.name;
    nameLine.appendChild(nameSpan);

    if (entry.isPlayer) {
      const badge = document.createElement('span');
      badge.className = 'score-badge badge-you';
      badge.textContent = 'YOU';
      nameLine.appendChild(badge);
    } else if (entry.beaten) {
      const badge = document.createElement('span');
      badge.className = 'score-badge badge-beaten';
      badge.textContent = 'BEATEN \u2713';
      nameLine.appendChild(badge);
    } else if (entry.isNextRival) {
      const badge = document.createElement('span');
      badge.className = 'score-badge badge-rival';
      badge.textContent = 'NEXT TARGET';
      nameLine.appendChild(badge);
    }

    const subSpan = document.createElement('span');
    subSpan.className = 'score-sub';
    subSpan.textContent = entry.subtitle;

    identity.append(nameLine, subSpan);

    const bpcSpan = document.createElement('span');
    bpcSpan.className = 'score-bpc';
    bpcSpan.textContent = `${entry.bpc.toFixed(2)} bpc`;

    const redSpan = document.createElement('span');
    redSpan.className = 'score-red';
    redSpan.textContent = `${entry.redundancy.toFixed(1)}% R`;

    li.append(rankSpan, identity, bpcSpan, redSpan);
    els.scoreboardList.appendChild(li);
  }
}

function showGameView() {
  appState.view = 'game';
  els.introView.hidden = true;
  els.setupView.hidden = true;
  els.gameView.hidden = false;
  els.newGameBtn.hidden = false;
  els.introOpenBtn.classList.remove('is-active');
  els.introOpenBtn.removeAttribute('aria-current');
  els.pageFrame.classList.remove('in-intro');
  els.pageFrame.classList.add('in-game');
}

function renderGenreGrid() {
  els.genreGrid.textContent = '';
  for (const genre of GENRES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `genre-card${genre.id === 'random' ? ' featured' : ''}`;
    card.dataset.genre = genre.id;

    const body = document.createElement('span');
    body.className = 'genre-card-body';

    const title = document.createElement('span');
    title.className = 'genre-card-title';
    title.textContent = genre.label;

    const desc = document.createElement('span');
    desc.className = 'genre-card-desc';
    desc.textContent = genre.description || '';

    const arrow = document.createElement('span');
    arrow.className = 'genre-card-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '\u2192';

    body.append(title, desc);
    card.append(body, arrow);
    card.addEventListener('click', () => {
      appState.selectedGenre = genre.id;
      showGameView();
      startNewRound();
    });

    els.genreGrid.appendChild(card);
  }
}

function buildKeyboard() {
  els.keyboardRows.textContent = '';
  appState.keyButtons.clear();

  for (const row of KEYBOARD_ROWS) {
    const rowEl = document.createElement('div');
    rowEl.className = 'key-row';
    for (const letter of row) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key-btn';
      btn.textContent = letter;
      btn.dataset.symbol = letter;
      btn.addEventListener('click', () => handleGuess(letter));
      rowEl.appendChild(btn);
      appState.keyButtons.set(letter, btn);
    }
    els.keyboardRows.appendChild(rowEl);
  }

  const spaceRow = document.createElement('div');
  spaceRow.className = 'key-row';
  const spaceBtn = document.createElement('button');
  spaceBtn.type = 'button';
  spaceBtn.className = 'key-btn key-space';
  spaceBtn.textContent = 'SPACE';
  spaceBtn.dataset.symbol = ' ';
  spaceBtn.addEventListener('click', () => handleGuess(' '));
  spaceRow.appendChild(spaceBtn);
  els.keyboardRows.appendChild(spaceRow);
  appState.keyButtons.set(' ', spaceBtn);
}

function setStatusLine(message, tone = '') {
  els.statusLine.textContent = message;
  els.statusLine.className = `status-line${tone ? ` ${tone}` : ''}`;
}

function renderPassage() {
  const round = appState.round;
  if (!round) return;

  els.passageDisplay.textContent = '';
  const frag = document.createDocumentFragment();

  const playableSlots = round.slots.filter((s) => s.playable && !s.isContext);
  const solvedPlayable = playableSlots.filter((s) => s.solved).length;
  els.progressCounter.textContent = `${solvedPlayable} / ${playableSlots.length}`;

  for (const slot of round.slots) {
    if (slot.isContext) {
      const span = document.createElement('span');
      span.className = 'char-context';
      span.textContent = slot.display;
      frag.appendChild(span);
    } else if (slot.solved) {
      const span = document.createElement('span');
      span.className = slot.playable ? 'char-solved' : 'char-punct';
      span.textContent = slot.display;
      frag.appendChild(span);
    } else if (slot.index === round.cursor) {
      const cursor = document.createElement('span');
      cursor.className = 'active-cursor';
      const wrongCount = slot.wrongGuesses.length;
      cursor.textContent = wrongCount > 0 ? `${wrongCount + 1}` : '?';
      cursor.title =
        wrongCount > 0
          ? `Active slot (${wrongCount} wrong ${wrongCount === 1 ? 'try' : 'tries'})`
          : 'Active prediction slot';
      frag.appendChild(cursor);
    }
  }

  if (!round.completed && round.cursor !== null) {
    const remainingSlots = round.slots.filter(
      (s) => s.index > round.cursor && s.playable
    ).length;
    const mask = document.createElement('span');
    mask.className = 'remaining-mask';
    mask.textContent = remainingSlots > 0 ? `· · · (+${remainingSlots} hidden)` : '· · · (final)';
    frag.appendChild(mask);
  }

  els.passageDisplay.appendChild(frag);
}

function renderKeyboard() {
  const round = appState.round;
  const disabledAll = !round || round.completed || appState.loading;
  const activeWrong =
    !disabledAll && round.cursor !== null
      ? new Set(round.slots[round.cursor].wrongGuesses)
      : new Set();

  for (const [symbol, btn] of appState.keyButtons.entries()) {
    const eliminated = activeWrong.has(symbol);
    btn.disabled = disabledAll || eliminated;
    btn.classList.toggle('wrong-eliminated', eliminated);
    btn.setAttribute('aria-disabled', btn.disabled ? 'true' : 'false');
  }
}

function setHintSlotState(slotEl, valueEl, unlocked, text) {
  slotEl.classList.toggle('revealed', unlocked);
  slotEl.classList.toggle('locked', !unlocked);
  valueEl.textContent = unlocked ? text : '';
}

function resetHintsCardToLoading() {
  els.coverFrame.classList.add('is-blurred');
  els.revealCoverImg.hidden = true;
  els.revealCoverImg.alt = '';
  delete els.revealCoverImg.dataset.loadedSrc;
  els.revealCoverImg.removeAttribute('src');
  els.coverFallback.hidden = false;
  els.coverFallbackTitle.textContent = '';
  els.coverFallbackAuthor.textContent = '';

  setHintSlotState(els.hintTitleSlot, els.hintTitleValue, false, '');
  setHintSlotState(els.hintAuthorSlot, els.hintAuthorValue, false, '');
  setHintSlotState(els.hintEraSlot, els.hintEraValue, false, '');

  els.revealStats.hidden = true;
  els.revealStats.textContent = '';
  els.revealGutenbergLink.hidden = true;
  els.revealGutenbergLink.href = '#';

  els.hintActions.hidden = false;
  els.unsealHintBtn.hidden = false;
  els.unsealHintBtn.disabled = true;
  els.unsealHintBtn.textContent = 'Reveal Era & Genre';
  els.forfeitBtn.disabled = true;
  els.forfeitBtn.textContent = 'Reveal All';
}

function renderHints() {
  const round = appState.round;
  if (!round) return;

  const { hintData, revealData, hintsRevealed, completed } = round;
  const showEra = completed || hintsRevealed >= 1;
  const showAuthor = completed || hintsRevealed >= 2;
  const showTitle = completed || hintsRevealed >= 3;
  const isBookFullyRevealed = showTitle;

  setHintSlotState(
    els.hintEraSlot,
    els.hintEraValue,
    showEra,
    `${hintData.lifespan} · ${hintData.bookshelf}`
  );
  setHintSlotState(
    els.hintAuthorSlot,
    els.hintAuthorValue,
    showAuthor,
    hintData.authorFullName
  );
  setHintSlotState(
    els.hintTitleSlot,
    els.hintTitleValue,
    showTitle,
    hintData.bookTitle || revealData?.title || 'Untitled Work'
  );

  els.coverFrame.classList.toggle('is-blurred', !isBookFullyRevealed);

  if (revealData?.coverUrl) {
    if (els.revealCoverImg.dataset.loadedSrc !== revealData.coverUrl) {
      els.revealCoverImg.dataset.loadedSrc = revealData.coverUrl;
      els.revealCoverImg.hidden = false;
      els.coverFallback.hidden = true;
      els.revealCoverImg.onerror = () => {
        els.revealCoverImg.hidden = true;
        els.coverFallback.hidden = false;
      };
      els.revealCoverImg.src = revealData.coverUrl;
    }
    els.revealCoverImg.alt = isBookFullyRevealed
      ? `Book cover for ${revealData.title}`
      : '';
  } else {
    els.revealCoverImg.hidden = true;
    els.revealCoverImg.alt = '';
    els.coverFallback.hidden = false;
  }

  els.coverFallbackTitle.textContent = isBookFullyRevealed ? (revealData?.title || '') : '';
  els.coverFallbackAuthor.textContent = isBookFullyRevealed ? (revealData?.author || '') : '';

  if (isBookFullyRevealed && revealData) {
    const statParts = [];
    if (Number.isFinite(revealData.downloadCount)) {
      statParts.push(`${revealData.downloadCount.toLocaleString()} downloads`);
    }
    if (Number.isFinite(revealData.downloadRank)) {
      statParts.push(`Catalog rank #${revealData.downloadRank}`);
    }
    statParts.push(`Gutenberg #${revealData.gutenbergId}`);
    els.revealStats.textContent = statParts.join(' · ');
    els.revealStats.hidden = false;

    els.revealGutenbergLink.href = revealData.gutenbergUrl;
    els.revealGutenbergLink.hidden = false;
  } else {
    els.revealStats.hidden = true;
    els.revealStats.textContent = '';
    els.revealGutenbergLink.hidden = true;
    els.revealGutenbergLink.href = '#';
  }

  if (completed) {
    els.hintActions.hidden = true;
  } else {
    els.hintActions.hidden = false;
    const hintLabels = ['Reveal Era & Genre', 'Reveal Author', 'Reveal Title'];
    if (hintsRevealed >= 3) {
      els.unsealHintBtn.hidden = true;
      els.forfeitBtn.textContent = 'Reveal Passage';
    } else {
      els.unsealHintBtn.hidden = false;
      els.unsealHintBtn.disabled = false;
      els.unsealHintBtn.textContent = hintLabels[hintsRevealed];
      els.forfeitBtn.textContent = 'Reveal All';
    }
    els.forfeitBtn.disabled = false;
  }
}

function renderHistogram(metrics) {
  const buckets = [
    { label: '1st', count: metrics.counts[0] },
    { label: '2nd', count: metrics.counts[1] },
    { label: '3rd', count: metrics.counts[2] },
    { label: '4–5', count: metrics.counts[3] + metrics.counts[4] },
    { label: '6+', count: metrics.counts.slice(5).reduce((a, b) => a + b, 0) },
  ];

  const maxCount = Math.max(1, ...buckets.map((b) => b.count));
  els.rankHistogram.textContent = '';

  for (const bucket of buckets) {
    const row = document.createElement('div');
    row.className = 'hist-row';

    const label = document.createElement('span');
    label.className = 'hist-label';
    label.textContent = bucket.label;

    const bg = document.createElement('div');
    bg.className = 'hist-bar-bg';
    const fill = document.createElement('div');
    fill.className = 'hist-bar-fill';
    fill.style.width = metrics.n > 0 ? `${(bucket.count / maxCount) * 100}%` : '0%';
    bg.appendChild(fill);

    const count = document.createElement('span');
    count.className = 'hist-count';
    count.textContent = String(bucket.count);

    row.append(label, bg, count);
    els.rankHistogram.appendChild(row);
  }
}

function renderLedger() {
  const attempts = appState.round ? getCompletedAttempts(appState.round) : [];
  const metrics = computeShannonMetrics(attempts);

  els.metricN.textContent = String(metrics.n);

  if (metrics.n === 0) {
    els.metricHitRate.textContent = '—';
    els.metricHUpper.textContent = '—';
    els.metricHLower.textContent = '—';
    els.metricHMid.textContent = '—';
    els.metricRedundancy.textContent = '—';
    els.benchmarkReadout.textContent = 'Awaiting data';
    els.playerInterval.hidden = true;
    els.playerPin.hidden = true;
    els.stabilityNote.textContent = 'Entropy bounds stabilize after N ≥ 5 completed characters.';
  } else {
    els.metricHitRate.textContent = `${metrics.firstTryRate.toFixed(1)}%`;
    els.metricHUpper.textContent = `${metrics.hUpper.toFixed(2)} bpc`;
    els.metricHLower.textContent = `${metrics.hLower.toFixed(2)} bpc`;
    els.metricHMid.textContent = `${metrics.hMid.toFixed(2)} bpc`;
    els.metricRedundancy.textContent = `${metrics.redundancy.toFixed(1)}%`;
    els.benchmarkReadout.textContent = `You: ${metrics.hMid.toFixed(2)} bits`;

    const leftPct = Math.max(0, Math.min(100, (metrics.hLower / H0) * 100));
    const rightPct = Math.max(leftPct, Math.min(100, (metrics.hUpper / H0) * 100));
    const midPct = Math.max(0, Math.min(100, (metrics.hMid / H0) * 100));

    els.playerInterval.hidden = false;
    els.playerInterval.style.left = `${leftPct}%`;
    els.playerInterval.style.width = `${Math.max(1.2, rightPct - leftPct)}%`;

    els.playerPin.hidden = false;
    els.playerPin.style.left = `${midPct}%`;

    els.stabilityNote.textContent =
      metrics.n < 5
        ? `Early sample (N = ${metrics.n}): bounds tighten as more characters are predicted.`
        : `Sample N = ${metrics.n}: live bounds span [${metrics.hLower.toFixed(2)}, ${metrics.hUpper.toFixed(2)}] bits/char.`;
  }

  renderHistogram(metrics);
}

function renderRoundOutcome() {
  const round = appState.round;
  if (!round || !round.completed) {
    els.passageDisplay.hidden = appState.loading;
    els.heatmapPassage.hidden = true;
    els.roundSummary.hidden = true;
    els.keyboardSection.hidden = false;
    els.nextBookBar.hidden = true;
    return;
  }

  els.passageDisplay.hidden = true;
  els.heatmapPassage.hidden = false;
  els.roundSummary.hidden = false;
  els.keyboardSection.hidden = true;
  els.nextBookBar.hidden = false;

  // Render Character Surprise Heatmap directly on the book page (group non-space chars so words do not wrap mid-word)
  els.heatmapPassage.textContent = '';
  const frag = document.createDocumentFragment();
  let wordWrap = null;

  for (const slot of round.slots) {
    const span = document.createElement('span');
    if (slot.isContext) {
      span.className = 'hm-char hm-context';
      span.textContent = slot.display;
      span.title = 'Warm-up context';
    } else if (!slot.playable) {
      span.className = 'hm-char hm-punct';
      span.textContent = slot.display;
      span.title = 'Punctuation (auto-revealed, 0 guesses)';
    } else if (slot.attempts <= 0) {
      span.className = 'hm-char hm-context';
      span.textContent = slot.display === ' ' ? '␣' : slot.display;
      if (slot.display === ' ') span.classList.add('hm-space');
      span.title = 'Not guessed before reveal';
    } else {
      const tier = getSurpriseLevel(slot.attempts);
      span.className = `hm-char tier-${tier}`;
      if (slot.display === ' ') {
        span.classList.add('hm-space');
        span.textContent = '␣';
        span.title = `Space — ${slot.attempts} ${slot.attempts === 1 ? 'guess (1st try)' : 'guesses'}`;
      } else {
        span.textContent = slot.display;
        span.title = `"${slot.display}" — ${slot.attempts} ${slot.attempts === 1 ? 'guess (1st try)' : 'guesses'}`;
      }
    }

    if (slot.display === ' ') {
      wordWrap = null;
      frag.appendChild(span);
    } else {
      if (!wordWrap) {
        wordWrap = document.createElement('span');
        wordWrap.className = 'hm-word';
        frag.appendChild(wordWrap);
      }
      wordWrap.appendChild(span);
    }
  }

  els.heatmapPassage.appendChild(frag);

  const metrics = computeShannonMetrics(getCompletedAttempts(round));
  if (metrics.n === 0) {
    els.verdictLine.textContent = 'No playable guesses recorded before reveal.';
  } else {
    const baseVerdict =
      metrics.hMid <= 1.3
        ? `Bell Labs benchmark: ${metrics.hMid.toFixed(2)} bits/char (${metrics.firstTryRate.toFixed(1)}% 1st-try) — right alongside Betty Shannon (0.6–1.3 bits)!`
        : metrics.hMid <= 2.2
          ? `Bell Labs benchmark: ${metrics.hMid.toFixed(2)} bits/char (${metrics.firstTryRate.toFixed(1)}% 1st-try) — strong human context compression (${metrics.redundancy.toFixed(1)}% redundancy).`
          : `Bell Labs benchmark: ${metrics.hMid.toFixed(2)} bits/char (${metrics.firstTryRate.toFixed(1)}% 1st-try) — tricky prose with higher character surprise.`;

    if (round.forfeited) {
      els.verdictLine.textContent = `${baseVerdict} Complete a full passage without revealing early to record your score on the scoreboard.`;
    } else if (isEligibleForScoreboard(round, metrics)) {
      const beaten = BENCHMARK_MODELS.filter((m) => m.bpc > metrics.hMid);
      if (beaten.length === 0) {
        const easiest = BENCHMARK_MODELS[BENCHMARK_MODELS.length - 1];
        els.verdictLine.textContent = `${baseVerdict} Score logged! Keep practicing to beat ${easiest.name} (${easiest.bpc.toFixed(2)} bpc).`;
      } else if (beaten.length === 1) {
        els.verdictLine.textContent = `${baseVerdict} Score logged! This run beat ${beaten[0].name} (${beaten[0].bpc.toFixed(2)} bpc).`;
      } else {
        els.verdictLine.textContent = `${baseVerdict} Score logged! This run beat ${beaten[0].name} (${beaten[0].bpc.toFixed(2)} bpc) and ${beaten.length - 1} other benchmark${beaten.length - 1 === 1 ? '' : 's'}.`;
      }
    } else {
      els.verdictLine.textContent = baseVerdict;
    }
  }
}

function recordCompletedRoundIfEligible(round) {
  if (!round || appState.lastSavedRoundId === round.id) return;
  const metrics = computeShannonMetrics(getCompletedAttempts(round));
  if (!isEligibleForScoreboard(round, metrics)) return;

  const genreLabel = GENRES.find((g) => g.id === round.genre)?.label || 'Classic';
  appState.scores = saveScore({
    id: round.id,
    title: round.revealData.title,
    author: round.revealData.author,
    genreLabel,
    n: metrics.n,
    firstTryRate: metrics.firstTryRate,
    hMid: metrics.hMid,
    redundancy: metrics.redundancy,
    playedAt: Date.now(),
  });
  appState.lastSavedRoundId = round.id;
  renderScoreboard();
}

function renderAll() {
  renderPassage();
  renderKeyboard();
  renderHints();
  renderLedger();
  renderRoundOutcome();
}

function handleGuess(rawSymbol) {
  if (appState.loading || !appState.round || appState.round.completed) return;

  const result = submitGuess(appState.round, rawSymbol);
  appState.round = result.state;

  const label = result.symbol === ' ' ? 'SPACE' : result.symbol;
  if (result.status === 'correct') {
    const autoText =
      result.autoRevealedPunctuation.length > 0
        ? ` · Punctuation auto-revealed: ${result.autoRevealedPunctuation.join('')}`
        : '';
    if (result.completed) {
      recordCompletedRoundIfEligible(appState.round);
      setStatusLine(`Passage complete! Final character "${label}" solved.${autoText}`, 'status-complete');
    } else if (result.attempts === 1) {
      setStatusLine(`1st-try hit on "${label}"!${autoText}`, 'status-hit');
    } else {
      setStatusLine(`Solved "${label}" in ${result.attempts} tries.${autoText}`, 'status-hit');
    }
  } else if (result.status === 'wrong') {
    setStatusLine(`Not "${label}" — eliminated for this slot.`, 'status-miss');
  } else if (result.status === 'duplicate') {
    setStatusLine(`"${label}" was already eliminated for this slot.`);
  }

  renderAll();
}

async function startNewRound() {
  const requestId = ++appState.roundRequestId;
  appState.loading = true;
  appState.round = null;

  const genreObj = GENRES.find((g) => g.id === appState.selectedGenre) || GENRES[0];
  els.progressCounter.textContent = '0 / 0';
  els.passageLoading.hidden = false;
  els.passageDisplay.hidden = true;
  els.heatmapPassage.hidden = true;
  els.roundSummary.hidden = true;
  els.keyboardSection.hidden = false;
  els.nextBookBar.hidden = true;
  els.loadingStatusText.textContent = `Drawing a ${genreObj.label} passage…`;
  setStatusLine('Loading passage…');
  resetHintsCardToLoading();
  renderKeyboard();
  renderLedger();

  const payload = await fetchGutenbergRound(appState.selectedGenre, {
    excludeIds: appState.recentBookIds,
    onStatus: (msg) => {
      if (requestId === appState.roundRequestId) {
        els.loadingStatusText.textContent = msg;
      }
    },
  });

  if (requestId !== appState.roundRequestId) return;

  appState.recentBookIds = [...appState.recentBookIds.slice(-7), payload.gutenbergId];
  appState.round = createRoundState(payload);
  appState.loading = false;

  els.passageLoading.hidden = true;
  els.passageDisplay.hidden = false;

  setStatusLine('Type A–Z or Space to predict the next hidden character.');
  renderAll();
}

function bindEvents() {
  els.siteHomeLink.addEventListener('click', (event) => {
    event.preventDefault();
    markIntroSeen();
    showSetupView();
    els.siteHomeLink.blur();
  });
  els.newGameBtn.addEventListener('click', () => {
    markIntroSeen();
    showSetupView();
    els.newGameBtn.blur();
  });
  els.resumeGameBtn.addEventListener('click', showGameView);
  els.nextRoundBtn.addEventListener('click', () => {
    els.nextRoundBtn.blur();
    startNewRound();
  });
  els.clearScoresBtn.addEventListener('click', () => {
    appState.scores = clearScores();
    renderScoreboard();
  });

  for (const item of els.explainableItems) {
    item.addEventListener('click', () => {
      toggleMetricPopover(item.dataset.metric, item);
      // Release focus so pressing Space immediately predicts a space rather than re-toggling the item.
      item.blur();
    });

    if (item.tagName !== 'BUTTON') {
      item.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.stopPropagation();
          toggleMetricPopover(item.dataset.metric, item);
          item.blur();
        }
      });
    }
  }

  els.metricPopoverClose.addEventListener('click', () => {
    closeMetricPopover();
    els.metricPopoverClose.blur();
  });

  document.addEventListener('click', (event) => {
    if (els.metricPopover.hidden) return;
    if (els.metricPopover.contains(event.target)) return;
    if (event.target.closest('.ledger-explainable')) return;
    closeMetricPopover();
  });

  const syncPopoverOnViewportChange = () => {
    if (els.metricPopover.hidden || !appState.activeAnchorEl) return;
    const rect = appState.activeAnchorEl.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
      closeMetricPopover();
    } else {
      positionMetricPopover(appState.activeAnchorEl);
    }
  };

  window.addEventListener('scroll', syncPopoverOnViewportChange, { passive: true });
  window.addEventListener('resize', syncPopoverOnViewportChange);

  els.ledgerHelpBtn.addEventListener('click', openLedgerGuideModal);
  els.ledgerGuideCloseBtn.addEventListener('click', closeLedgerGuideModal);
  els.ledgerGuideDoneBtn.addEventListener('click', closeLedgerGuideModal);
  els.ledgerGuideModal.addEventListener('click', (event) => {
    if (event.target === els.ledgerGuideModal) {
      closeLedgerGuideModal();
    }
  });

  els.unsealHintBtn.addEventListener('click', () => {
    if (!appState.round) return;
    appState.round = revealNextHint(appState.round);
    renderHints();
    els.unsealHintBtn.blur();
  });

  els.forfeitBtn.addEventListener('click', () => {
    if (!appState.round || appState.round.completed) return;
    appState.round = forfeitRound(appState.round);
    setStatusLine('Book and full passage revealed.', 'status-complete');
    renderAll();
    els.forfeitBtn.blur();
  });

  document.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (isLedgerGuideOpen()) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeLedgerGuideModal();
      } else if ((event.key === ' ' || event.code === 'Space') && event.target.tagName !== 'BUTTON') {
        event.preventDefault();
      }
      return;
    }

    if (appState.view === 'intro') {
      if (event.key === 'Escape') {
        event.preventDefault();
        exitIntroView();
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (appState.introSlideIndex < els.introSlides.length - 1) {
          setIntroSlide(appState.introSlideIndex + 1);
        }
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (appState.introSlideIndex > 0) {
          setIntroSlide(appState.introSlideIndex - 1);
        }
      }
      return;
    }

    if (!els.metricPopover.hidden && event.key === 'Escape') {
      event.preventDefault();
      closeMetricPopover();
      return;
    }

    if (appState.view !== 'game' || appState.loading || !appState.round || appState.round.completed) {
      return;
    }

    if (event.key === ' ' || event.code === 'Space') {
      event.preventDefault();
      handleGuess(' ');
      return;
    }

    if (/^[a-zA-Z]$/.test(event.key)) {
      event.preventDefault();
      handleGuess(event.key);
    }
  });
}

function init() {
  initIntroView();
  renderGenreGrid();
  buildKeyboard();
  bindEvents();

  const hash = window.location.hash;
  if (hash === '#intro') {
    history.replaceState(null, '', window.location.pathname + window.location.search);
    showIntroView('setup');
  } else if (hash === '#play') {
    markIntroSeen();
    history.replaceState(null, '', window.location.pathname + window.location.search);
    showSetupView();
  } else if (!hasSeenIntro()) {
    showIntroView('setup');
  } else {
    showSetupView();
  }
}

init();
