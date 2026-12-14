import type { MasteryRating, VocabEntry } from '../types';

/**
 * Strip leading/trailing punctuation while preserving internal hyphens or apostrophes.
 */
export function cleanWordToken(raw: string): string {
  return raw
    .trim()
    .replace(/^[^a-zA-Z\u00C0-\u024F]+|[^a-zA-Z\u00C0-\u024F]+$/g, '')
    .replace(/['’]s$/i, '');
}

/**
 * Generate candidate lookup forms for basic plurals, past tenses, and participles
 * when an exact dictionary lookup returns 404.
 */
export function getWordLookupCandidates(rawWord: string): string[] {
  const cleaned = cleanWordToken(rawWord).toLowerCase();
  if (!cleaned) return [];

  const candidates = new Set<string>([cleaned]);

  if (cleaned.length > 4 && cleaned.endsWith('ies')) {
    candidates.add(cleaned.slice(0, -3) + 'y');
  }
  if (cleaned.length > 4 && (cleaned.endsWith('es') || cleaned.endsWith('ed'))) {
    candidates.add(cleaned.slice(0, -2));
    candidates.add(cleaned.slice(0, -1));
  }
  if (cleaned.length > 3 && cleaned.endsWith('s') && !cleaned.endsWith('ss')) {
    candidates.add(cleaned.slice(0, -1));
  }
  if (cleaned.length > 5 && cleaned.endsWith('ing')) {
    const stem = cleaned.slice(0, -3);
    candidates.add(stem);
    candidates.add(stem + 'e');
    // Doubled consonant (e.g. "running" -> "run")
    if (stem.length >= 3 && stem[stem.length - 1] === stem[stem.length - 2]) {
      candidates.add(stem.slice(0, -1));
    }
  }
  if (cleaned.length > 5 && cleaned.endsWith('ied')) {
    candidates.add(cleaned.slice(0, -3) + 'y');
  }
  if (cleaned.length > 4 && cleaned.endsWith('ly')) {
    candidates.add(cleaned.slice(0, -2));
  }
  if (cleaned.includes('-')) {
    for (const part of cleaned.split('-')) {
      if (part.length > 2) candidates.add(part);
    }
  }

  return Array.from(candidates);
}

/**
 * Given a text string and character offset inside it, return the exact word
 * at that offset and the full surrounding sentence.
 */
export function extractWordAndSentenceAtOffset(
  text: string,
  offset: number
): { word: string; sentence: string; start: number; end: number } | null {
  if (!text || offset < 0 || offset > text.length) return null;

  const isWordChar = (ch: string) => /[a-zA-Z\u00C0-\u024F'-]/.test(ch);

  let idx = offset;
  if (idx === text.length && idx > 0) idx -= 1;
  if (!isWordChar(text[idx])) {
    if (idx > 0 && isWordChar(text[idx - 1])) {
      idx -= 1;
    } else if (idx + 1 < text.length && isWordChar(text[idx + 1])) {
      idx += 1;
    } else {
      return null;
    }
  }

  let start = idx;
  while (start > 0 && isWordChar(text[start - 1])) {
    start--;
  }
  let end = idx + 1;
  while (end < text.length && isWordChar(text[end])) {
    end++;
  }

  const rawWord = text.slice(start, end);
  const word = cleanWordToken(rawWord);
  if (!word || word.length < 2) return null;

  // Find surrounding sentence bounds
  const sentenceBoundary = /[.!?…\n]/;
  let sStart = start;
  while (sStart > 0) {
    const ch = text[sStart - 1];
    if (sentenceBoundary.test(ch)) {
      // Avoid breaking on common abbreviations like Mr., Mrs., Dr., St.
      const preceding = text.slice(Math.max(0, sStart - 5), sStart);
      if (!/\b(Mr|Mrs|Ms|Dr|St|vs|etc)\.$/.test(preceding)) {
        break;
      }
    }
    sStart--;
  }

  let sEnd = end;
  while (sEnd < text.length) {
    const ch = text[sEnd];
    if (sentenceBoundary.test(ch)) {
      sEnd++;
      // Include closing quote if immediately following punctuation
      if (sEnd < text.length && /["”’')]/.test(text[sEnd])) {
        sEnd++;
      }
      break;
    }
    sEnd++;
  }

  const sentence = text.slice(sStart, sEnd).replace(/\s+/g, ' ').trim();
  return { word, sentence, start, end };
}

/**
 * Split chapter plain text into spoken sentences for Read-Aloud TTS.
 */
export function splitIntoSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  const matches = normalized.match(/[^.!?…]+(?:[.!?…]+["”’']?|$)/g);
  if (!matches) return [normalized];

  return matches
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

/**
 * Estimate reading time in minutes given word count and reading progress ratio (0..1).
 */
export function estimateMinutesRemaining(
  wordCount: number,
  scrollRatio: number,
  wordsPerMinute = 235
): number {
  const clampedRatio = Math.max(0, Math.min(1, scrollRatio));
  const remainingWords = Math.max(0, Math.round(wordCount * (1 - clampedRatio)));
  if (remainingWords === 0) return 0;
  return Math.max(1, Math.ceil(remainingWords / wordsPerMinute));
}

/**
 * Count words in plain text.
 */
export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Lightweight spaced-repetition scheduler for Vocabulary Vault flashcards.
 */
export function scheduleNextReview(
  entry: Pick<VocabEntry, 'intervalDays' | 'reviewCount' | 'mastery'>,
  rating: MasteryRating,
  nowMs = Date.now()
): {
  mastery: VocabEntry['mastery'];
  intervalDays: number;
  nextReviewAt: number;
  reviewCount: number;
  lastReviewedAt: number;
} {
  const DAY_MS = 24 * 60 * 60 * 1000;
  const reviewCount = entry.reviewCount + 1;

  if (rating === 'again') {
    return {
      mastery: 'learning',
      intervalDays: 0,
      nextReviewAt: nowMs + 10 * 60 * 1000, // 10 minutes
      reviewCount,
      lastReviewedAt: nowMs,
    };
  }

  if (rating === 'good') {
    const nextInterval = entry.intervalDays < 1 ? 1 : Math.min(14, Math.round(entry.intervalDays * 2));
    return {
      mastery: nextInterval >= 6 ? 'mastered' : 'learning',
      intervalDays: nextInterval,
      nextReviewAt: nowMs + nextInterval * DAY_MS,
      reviewCount,
      lastReviewedAt: nowMs,
    };
  }

  // 'mastered'
  const nextInterval = Math.max(7, Math.round((entry.intervalDays || 3) * 2.5));
  return {
    mastery: 'mastered',
    intervalDays: nextInterval,
    nextReviewAt: nowMs + nextInterval * DAY_MS,
    reviewCount,
    lastReviewedAt: nowMs,
  };
}

/**
 * Format saved vocabulary as Anki-ready CSV (RFC 4180 escaping).
 */
export function formatVocabAsAnkiCsv(entries: VocabEntry[]): string {
  const escapeCsv = (value: string) => {
    const safe = value.replace(/\r?\n/g, ' ').trim();
    if (/[",]/.test(safe)) {
      return `"${safe.replace(/"/g, '""')}"`;
    }
    return safe;
  };

  const header = ['Word', 'Phonetic', 'Definition', 'In Context', 'Source Sentence', 'Book', 'Translation', 'Mastery'];
  const rows = entries.map((e) => [
    escapeCsv(e.word),
    escapeCsv(e.phonetic ?? ''),
    escapeCsv(e.definition),
    escapeCsv(e.contextMeaning ?? ''),
    escapeCsv(e.sourceSentence),
    escapeCsv(e.bookTitle),
    escapeCsv(e.translation ?? ''),
    escapeCsv(e.mastery),
  ]);

  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

/**
 * Convert simple Markdown or plain text into clean structural HTML blocks.
 * Escapes raw HTML tags before applying lightweight markdown formatting.
 */
export function markdownToHtml(input: string): string {
  const escaped = input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  const lines = escaped.split(/\r?\n/);
  const blocks: string[] = [];
  let paragraphBuffer: string[] = [];
  let listItems: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length > 0) {
      const joined = applyInlineMarkdown(paragraphBuffer.join(' ').trim());
      if (joined) blocks.push(`<p>${joined}</p>`);
      paragraphBuffer = [];
    }
  };

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push(`<ul>${listItems.map((li) => `<li>${applyInlineMarkdown(li)}</li>`).join('')}</ul>`);
      listItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length;
      blocks.push(`<h${level}>${applyInlineMarkdown(headingMatch[2])}</h${level}>`);
      continue;
    }

    if (line.startsWith('&gt; ')) {
      flushParagraph();
      flushList();
      blocks.push(`<blockquote><p>${applyInlineMarkdown(line.slice(5))}</p></blockquote>`);
      continue;
    }

    if (/^[-*+]\s+/.test(line)) {
      flushParagraph();
      listItems.push(line.replace(/^[-*+]\s+/, ''));
      continue;
    }

    if (/^[-*_]{3,}$/.test(line)) {
      flushParagraph();
      flushList();
      blocks.push('<hr />');
      continue;
    }

    flushList();
    paragraphBuffer.push(line);
  }

  flushParagraph();
  flushList();
  return blocks.join('\n');
}

function applyInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>');
}

/**
 * Clamp a popover coordinate rectangle strictly inside viewport bounds
 * while keeping the anchored word visible and respecting top chrome clearance.
 */
export function clampPopoverPosition(
  anchorRect: { top: number; bottom: number; left: number; right: number; width: number },
  popoverSize: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 16,
  topMargin = 16
): { top: number; left: number; placement: 'above' | 'below'; maxHeight: number } {
  const centerX = anchorRect.left + anchorRect.width / 2;
  let left = centerX - popoverSize.width / 2;
  left = Math.max(margin, Math.min(viewport.width - popoverSize.width - margin, left));

  const gap = 10;
  const spaceBelow = viewport.height - anchorRect.bottom - margin - gap;
  const spaceAbove = anchorRect.top - topMargin - gap;

  let placement: 'above' | 'below' = 'below';
  let top = anchorRect.bottom + gap;
  let maxHeight = popoverSize.height;

  if (spaceBelow >= Math.min(popoverSize.height, 260) || spaceBelow >= spaceAbove) {
    placement = 'below';
    maxHeight = Math.max(180, Math.min(popoverSize.height, spaceBelow));
    top = Math.min(viewport.height - maxHeight - margin, Math.max(topMargin, anchorRect.bottom + gap));
  } else {
    placement = 'above';
    maxHeight = Math.max(180, Math.min(popoverSize.height, spaceAbove));
    top = Math.max(topMargin, anchorRect.top - maxHeight - gap);
  }

  return { top, left, placement, maxHeight };
}

export function isPointNearRect(
  x: number,
  y: number,
  rect: { top: number; bottom: number; left: number; right: number },
  tolerance = 10
): boolean {
  return (
    x >= rect.left - tolerance &&
    x <= rect.right + tolerance &&
    y >= rect.top - tolerance &&
    y <= rect.bottom + tolerance
  );
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
