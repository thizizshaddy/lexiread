import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPopoverPosition,
  cleanWordToken,
  estimateMinutesRemaining,
  extractWordAndSentenceAtOffset,
  formatVocabAsAnkiCsv,
  getWordLookupCandidates,
  markdownToHtml,
  scheduleNextReview,
  splitIntoSentences,
} from './textUtils';
import type { VocabEntry } from '../types';

test('cleanWordToken strips surrounding punctuation and possessive endings', () => {
  assert.equal(cleanWordToken('"ephemeral,"'), 'ephemeral');
  assert.equal(cleanWordToken("architect's"), 'architect');
  assert.equal(cleanWordToken('—labyrinthine!'), 'labyrinthine');
});

test('getWordLookupCandidates expands plurals, past tenses, and participles', () => {
  const candidates1 = getWordLookupCandidates('stories');
  assert.ok(candidates1.includes('stories'));
  assert.ok(candidates1.includes('story'));

  const candidates2 = getWordLookupCandidates('running');
  assert.ok(candidates2.includes('run'));

  const candidates3 = getWordLookupCandidates('smouldering');
  assert.ok(candidates3.includes('smoulder'));
});

test('extractWordAndSentenceAtOffset extracts exact clicked word and full sentence', () => {
  const text = 'The limestone absorbs glare. Modern software rarely asks whether an ephemeral notification matters! What follows is quiet.';
  const idx = text.indexOf('ephemeral') + 3;
  const result = extractWordAndSentenceAtOffset(text, idx);
  assert.ok(result);
  assert.equal(result.word, 'ephemeral');
  assert.equal(
    result.sentence,
    'Modern software rarely asks whether an ephemeral notification matters!'
  );
});

test('splitIntoSentences breaks prose into spoken sentences', () => {
  const sentences = splitIntoSentences('First sentence here. Second question? Third exclamation!');
  assert.deepEqual(sentences, [
    'First sentence here.',
    'Second question?',
    'Third exclamation!',
  ]);
});

test('estimateMinutesRemaining computes reading time accurately', () => {
  assert.equal(estimateMinutesRemaining(470, 0, 235), 2);
  assert.equal(estimateMinutesRemaining(470, 0.5, 235), 1);
  assert.equal(estimateMinutesRemaining(470, 1, 235), 0);
});

test('scheduleNextReview updates spaced-repetition intervals for Again, Good, and Mastered', () => {
  const now = 1_700_000_000_000;
  const base = { intervalDays: 0, reviewCount: 0, mastery: 'new' as const };

  const again = scheduleNextReview(base, 'again', now);
  assert.equal(again.mastery, 'learning');
  assert.equal(again.intervalDays, 0);
  assert.equal(again.reviewCount, 1);

  const good1 = scheduleNextReview(base, 'good', now);
  assert.equal(good1.intervalDays, 1);
  assert.equal(good1.mastery, 'learning');

  const mastered = scheduleNextReview(good1, 'mastered', now);
  assert.equal(mastered.mastery, 'mastered');
  assert.ok(mastered.intervalDays >= 7);
});

test('formatVocabAsAnkiCsv escapes quotes and commas cleanly', () => {
  const sample: VocabEntry[] = [
    {
      id: '1',
      word: 'perspicacious',
      phonetic: '/ˌpɜːspɪˈkeɪʃəs/',
      definition: 'Having a ready insight into, and understanding of, things.',
      contextMeaning: 'Sharp and discerning in a literary pause.',
      sourceSentence: 'It invited a brief, "perspicacious" pause.',
      bookId: 'b1',
      bookTitle: 'The Architecture of Quiet Attention',
      createdAt: 1,
      mastery: 'learning',
      intervalDays: 1,
      nextReviewAt: 2,
      reviewCount: 1,
    },
  ];
  const csv = formatVocabAsAnkiCsv(sample);
  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.ok(lines[0].startsWith('Word,Phonetic,Definition'));
  assert.ok(lines[1].includes('""perspicacious""'));
});

test('markdownToHtml escapes raw HTML tags and formats headings and paragraphs', () => {
  const html = markdownToHtml('# Title\n\nA **bold** line with <script>alert(1)</script>.');
  assert.ok(html.includes('<h1>Title</h1>'));
  assert.ok(html.includes('<strong>bold</strong>'));
  assert.ok(!html.includes('<script>'));
});

test('clampPopoverPosition keeps popover inside viewport bounds and clears top chrome', () => {
  const pos = clampPopoverPosition(
    { top: 820, bottom: 840, left: 1380, right: 1420, width: 40 },
    { width: 360, height: 320 },
    { width: 1440, height: 900 },
    16,
    96
  );
  assert.equal(pos.placement, 'above');
  assert.ok(pos.left <= 1440 - 360 - 16);
  assert.ok(pos.top >= 96);
  assert.ok(pos.maxHeight >= 180);

  const midPos = clampPopoverPosition(
    { top: 480, bottom: 505, left: 600, right: 690, width: 90 },
    { width: 380, height: 420 },
    { width: 1440, height: 900 },
    16,
    96
  );
  assert.equal(midPos.placement, 'below');
  assert.ok(midPos.top >= 515);
});

test('isPointNearRect accepts clicks inside or near word bounds and rejects distant margin clicks', async () => {
  const { isPointNearRect } = await import('./textUtils');
  const rect = { top: 200, bottom: 224, left: 300, right: 380 };
  assert.equal(isPointNearRect(340, 212, rect, 12), true);
  assert.equal(isPointNearRect(388, 212, rect, 12), true);
  assert.equal(isPointNearRect(520, 212, rect, 12), false);
});
