import assert from 'node:assert/strict';
import test from 'node:test';
import { applyHighlightsToHtml } from './highlightUtils.ts';
import type { PassageHighlight } from '../types/index.ts';

function makeHighlight(id: string, text: string): PassageHighlight {
  return {
    id,
    bookId: 'book-1',
    chapterIndex: 0,
    text,
    meaning: 'Test meaning',
    createdAt: Date.now(),
  };
}

test('applyHighlightsToHtml wraps matching passage text in a mark element', () => {
  const html =
    '<p>Modern lexicography is moving beyond static alphabetical lists. A word carries different weight inside a legal brief, a nineteenth-century novel, or a technical essay—and readers remember it best.</p>';
  const out = applyHighlightsToHtml(html, [
    makeHighlight(
      'hl-1',
      'A word carries different weight inside a legal brief, a nineteenth-century novel, or a technical essay'
    ),
  ]);

  assert.match(
    out,
    /<mark class="lr-saved-highlight" data-highlight-id="hl-1">A word carries different weight inside a legal brief, a nineteenth-century novel, or a technical essay<\/mark>/
  );
});

test('applyHighlightsToHtml never corrupts HTML tag attributes that match highlight text', () => {
  const html = '<p class="quiet" data-note="quiet courtyard">Walk into a sunlit courtyard.</p>';
  const out = applyHighlightsToHtml(html, [makeHighlight('hl-2', 'sunlit courtyard')]);

  assert.ok(out.includes('class="quiet" data-note="quiet courtyard"'));
  assert.ok(
    out.includes('<mark class="lr-saved-highlight" data-highlight-id="hl-2">sunlit courtyard</mark>')
  );
});

test('applyHighlightsToHtml handles passages spanning inline emphasis tags', () => {
  const html = '<p>A word carries <em>different weight</em> inside a legal brief.</p>';
  const out = applyHighlightsToHtml(html, [
    makeHighlight('hl-3', 'A word carries different weight inside a legal brief'),
  ]);

  assert.ok(
    out.includes(
      '<mark class="lr-saved-highlight" data-highlight-id="hl-3">A word carries <em>different weight</em> inside a legal brief</mark>'
    )
  );
});
