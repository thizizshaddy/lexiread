import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import type { BookRecord, PassageHighlight, ReaderSettings } from '../types';
import { pdfjsLib, sanitizeReaderHtml } from '../services/bookParserService';
import { applyHighlightsToHtml } from '../utils/highlightUtils';
import {
  cleanWordToken,
  estimateMinutesRemaining,
  extractWordAndSentenceAtOffset,
  isPointNearRect,
} from '../utils/textUtils';

interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height?: number;
}

interface ReaderViewProps {
  book: BookRecord;
  chapterIndex: number;
  initialScrollRatio: number;
  settings: ReaderSettings;
  pdfViewMode: 'reflow' | 'original';
  hasActiveMeaning: boolean;
  chapterHighlights: PassageHighlight[];
  onChangeChapter: (index: number) => void;
  onScrollRatioChange: (ratio: number) => void;
  onWordLookup: (word: string, sentence: string, rect: AnchorRect) => void;
  onPhraseLookup: (phrase: string, rect: AnchorRect) => void;
  onClickSavedHighlight: (highlight: PassageHighlight, rect: AnchorRect) => void;
  onClearMeaning: () => void;
}

function getCaretPoint(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };

  let rawNode: Node | null = null;
  let rawOffset = 0;

  if (typeof doc.caretRangeFromPoint === 'function') {
    const range = doc.caretRangeFromPoint(x, y);
    if (range) {
      rawNode = range.startContainer;
      rawOffset = range.startOffset;
    }
  } else if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(x, y);
    if (pos) {
      rawNode = pos.offsetNode;
      rawOffset = pos.offset;
    }
  }

  if (!rawNode) return null;

  if (rawNode.nodeType !== Node.TEXT_NODE) {
    const children = rawNode.childNodes;
    const candidate = children[Math.min(rawOffset, Math.max(0, children.length - 1))];
    if (candidate && candidate.nodeType === Node.TEXT_NODE) {
      return { node: candidate, offset: 0 };
    }
    const walker = document.createTreeWalker(rawNode, NodeFilter.SHOW_TEXT);
    const firstText = walker.nextNode();
    if (firstText) return { node: firstText, offset: 0 };
    return null;
  }

  return { node: rawNode, offset: rawOffset };
}

function extractSentenceForNodeOffset(
  node: Node,
  offset: number,
  fallbackContainer: HTMLElement | null,
  fallbackText: string
): string {
  const parentEl = node.nodeType === Node.TEXT_NODE ? node.parentElement : (node as HTMLElement | null);
  const blockEl =
    (parentEl?.closest('p, li, blockquote, h1, h2, h3, h4') as HTMLElement | null) ||
    fallbackContainer;

  if (!blockEl) return fallbackText;

  try {
    const preRange = document.createRange();
    preRange.selectNodeContents(blockEl);
    preRange.setEnd(node, offset);
    const offsetInBlock = preRange.toString().length;
    const blockText = blockEl.textContent || '';
    const extracted = extractWordAndSentenceAtOffset(blockText, offsetInBlock);
    return extracted?.sentence || blockText.slice(0, 260).trim() || fallbackText;
  } catch {
    return (blockEl.textContent || fallbackText).slice(0, 260).trim();
  }
}

// ---------------- PDF Original Page Canvas + Official PDF.js TextLayer ----------------

interface PdfOriginalPageProps {
  pdfData: ArrayBuffer;
  pageNumber: number;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

const PdfOriginalPage: React.FC<PdfOriginalPageProps> = ({
  pdfData,
  pageNumber,
  containerRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pageDims, setPageDims] = useState({ width: 640, height: 840 });

  useEffect(() => {
    let cancelled = false;
    let activeRenderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    let activeTextLayer: { cancel: () => void; render: () => Promise<void> } | null = null;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        const copy = pdfData.slice(0);
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(copy) }).promise;
        if (cancelled) return;
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const baseTargetWidth = Math.min(760, Math.max(320, window.innerWidth - 64));
        const scale = (baseTargetWidth / baseViewport.width) * zoom;
        const viewport = page.getViewport({ scale });
        setPageDims({ width: viewport.width, height: viewport.height });

        const canvas = canvasRef.current;
        if (canvas) {
          const dpr = window.devicePixelRatio || 1;
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            const task = page.render({ canvasContext: ctx, viewport, canvas });
            activeRenderTask = task;
            await task.promise;
          }
        }

        const textContent = await page.getTextContent();
        if (cancelled || !containerRef.current) return;

        const layer = containerRef.current;
        layer.innerHTML = '';
        layer.style.setProperty('--scale-factor', String(viewport.scale));
        layer.style.setProperty('--total-scale-factor', String(viewport.scale));

        const textLayer = new pdfjsLib.TextLayer({
          textContentSource: textContent,
          container: layer,
          viewport,
        });
        activeTextLayer = textLayer;
        await textLayer.render();

        if (!cancelled) setLoading(false);
      } catch (err) {
        if (cancelled) return;
        const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: string }).name) : '';
        if (name === 'RenderingCancelledException' || name === 'AbortException') return;
        setError(err instanceof Error ? err.message : 'Unable to render this PDF page.');
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      try {
        activeRenderTask?.cancel();
      } catch {
        // Ignore
      }
      try {
        activeTextLayer?.cancel();
      } catch {
        // Ignore
      }
    };
  }, [pdfData, pageNumber, zoom, containerRef]);

  return (
    <div className="flex flex-col items-center my-2">
      {/* Subtle PDF Zoom Bar */}
      <div className="mb-4 inline-flex items-center gap-1 rounded-xl p-1 bg-[var(--lr-surface)] border border-[var(--lr-border)]">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
          aria-label="Zoom out PDF"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors"
        >
          <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          aria-label="Reset PDF zoom"
          className="px-2.5 h-8 rounded-lg text-xs font-medium tabular-nums text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.6, Math.round((z + 0.15) * 100) / 100))}
          aria-label="Zoom in PDF"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors"
        >
          <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {error ? (
        <div className="p-6 rounded-xl border border-[var(--lr-border)] bg-[var(--lr-surface)] text-sm text-red-600">
          {error}
        </div>
      ) : (
        <div className="w-full overflow-x-auto flex justify-center py-2">
          <div
            className="relative rounded-xl overflow-hidden border border-[var(--lr-border-strong)] bg-white shrink-0"
            style={{
              width: `${pageDims.width}px`,
              height: `${pageDims.height}px`,
              boxShadow: 'var(--lr-shadow-card)',
            }}
          >
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-[var(--lr-surface)]/80 z-20">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--lr-accent)]" aria-hidden="true" />
              </div>
            )}
            <canvas ref={canvasRef} data-testid="pdf-canvas" className="block" />
            <div
              ref={containerRef}
              data-testid="pdf-text-layer"
              className="textLayer"
            />
          </div>
        </div>
      )}
    </div>
  );
};

// ---------------- Main ReaderView Component ----------------

export const ReaderView: React.FC<ReaderViewProps> = ({
  book,
  chapterIndex,
  initialScrollRatio,
  settings,
  pdfViewMode,
  hasActiveMeaning,
  chapterHighlights,
  onChangeChapter,
  onScrollRatioChange,
  onWordLookup,
  onPhraseLookup,
  onClickSavedHighlight,
  onClearMeaning,
}) => {
  const articleRef = useRef<HTMLDivElement | null>(null);
  const pdfTextLayerRef = useRef<HTMLDivElement | null>(null);
  const [clickedHighlight, setClickedHighlight] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  const pointerDownRef = useRef<{ x: number; y: number; insideContent: boolean } | null>(null);
  const isPointerDownRef = useRef(false);
  const lastLookupSignatureRef = useRef<string>('');
  const selectionDebounceRef = useRef<number | null>(null);

  const chapter = book.chapters[chapterIndex] ?? book.chapters[0];
  const isPdfWithBinary = book.format === 'pdf' && Boolean(book.pdfData);
  const isOriginalPdf = isPdfWithBinary && pdfViewMode === 'original';

  // Clear visual clicked-word highlight whenever popover closes or typography reflows text
  useEffect(() => {
    if (!hasActiveMeaning) {
      setClickedHighlight(null);
      lastLookupSignatureRef.current = '';
    }
  }, [hasActiveMeaning]);

  useEffect(() => {
    setClickedHighlight(null);
  }, [settings.theme, settings.fontSize, settings.fontFamily]);

  // Restore saved scroll position when opening or switching sections
  useEffect(() => {
    setClickedHighlight(null);
    const timer = requestAnimationFrame(() => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const targetY = initialScrollRatio > 0.01 ? Math.round(maxScroll * initialScrollRatio) : 0;
      window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
    });
    return () => cancelAnimationFrame(timer);
  }, [book.id, chapterIndex, initialScrollRatio]);

  // Save reading scroll progress quietly & clear clicked word highlight box on scroll
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      setClickedHighlight(null);
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
        onScrollRatioChange(ratio);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [onScrollRatioChange]);

  const getActiveContentContainer = useCallback((): HTMLElement | null => {
    return isOriginalPdf ? pdfTextLayerRef.current : articleRef.current;
  }, [isOriginalPdf]);

  // Inspect current browser text selection and trigger single-word OR phrase lookup
  const processActiveSelection = useCallback((): boolean => {
    const container = getActiveContentContainer();
    if (!container) return false;

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return false;

    const rawSelected = sel.toString().replace(/\s+/g, ' ').trim();
    if (!rawSelected || rawSelected.length < 2) return false;

    const range = sel.getRangeAt(0);
    const startInside = container.contains(range.startContainer);
    const endInside = container.contains(range.endContainer);
    if (!startInside && !endInside) return false;

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;

    const box: AnchorRect = {
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      right: rect.right,
      width: rect.width,
      height: rect.height,
    };

    const words = rawSelected.split(/\s+/).filter(Boolean);
    const sig = `sel::${rawSelected.toLowerCase()}::${Math.round(rect.top)}::${Math.round(rect.left)}`;
    if (lastLookupSignatureRef.current === sig && hasActiveMeaning) {
      return true;
    }
    lastLookupSignatureRef.current = sig;
    setClickedHighlight(null); // Native highlight is already visible

    if (words.length === 1) {
      const cleaned = cleanWordToken(words[0]);
      if (cleaned.length >= 2) {
        const sentence = extractSentenceForNodeOffset(
          range.startContainer,
          range.startOffset,
          container,
          rawSelected
        );
        onWordLookup(cleaned, sentence, box);
        return true;
      }
      return false;
    }

    onPhraseLookup(rawSelected, box);
    return true;
  }, [getActiveContentContainer, hasActiveMeaning, onWordLookup, onPhraseLookup]);

  // Inspect single click / tap at viewport (clientX, clientY)
  const processSingleClickAt = useCallback(
    (clientX: number, clientY: number, target: EventTarget | null) => {
      const container = getActiveContentContainer();
      if (!container) return;

      const el = target as HTMLElement | null;
      if (el?.closest('a, button, input, select, textarea, [data-testid="meaning-popover"], header')) {
        return;
      }

      if (!el || !container.contains(el)) {
        onClearMeaning();
        return;
      }

      // Clicking a saved inline passage highlight opens its saved Highlighted Meaning popover
      const savedMark = el.closest('mark[data-highlight-id]') as HTMLElement | null;
      if (savedMark) {
        const hlId = savedMark.getAttribute('data-highlight-id');
        const found = chapterHighlights.find((h) => h.id === hlId);
        if (found) {
          const r = savedMark.getBoundingClientRect();
          setClickedHighlight(null);
          onClickSavedHighlight(found, {
            top: r.top,
            bottom: r.bottom,
            left: r.left,
            right: r.right,
            width: r.width,
            height: r.height,
          });
          return;
        }
      }

      const caret = getCaretPoint(clientX, clientY);
      if (!caret || !container.contains(caret.node)) {
        onClearMeaning();
        return;
      }

      // Extract word directly from the clicked text node first for exact bounding-box verification
      const nodeValue = caret.node.nodeValue || '';
      const localExtract = extractWordAndSentenceAtOffset(nodeValue, caret.offset);
      if (!localExtract) {
        onClearMeaning();
        return;
      }

      // Verify click actually hit this word (prevents clicking empty margin at end of line)
      let anchorRect: AnchorRect = {
        top: clientY - 12,
        bottom: clientY + 12,
        left: clientX - 24,
        right: clientX + 24,
        width: 48,
        height: 24,
      };

      try {
        const wordRange = document.createRange();
        wordRange.setStart(caret.node, localExtract.start);
        wordRange.setEnd(caret.node, localExtract.end);
        const r = wordRange.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          if (!isPointNearRect(clientX, clientY, r, 12)) {
            onClearMeaning();
            return;
          }
          anchorRect = {
            top: r.top,
            bottom: r.bottom,
            left: r.left,
            right: r.right,
            width: r.width,
            height: r.height,
          };
          setClickedHighlight({
            top: r.top,
            left: r.left,
            width: r.width,
            height: r.height,
          });
        }
      } catch {
        // Keep fallback anchorRect
      }

      const sentence = extractSentenceForNodeOffset(
        caret.node,
        caret.offset,
        container,
        localExtract.sentence
      );

      lastLookupSignatureRef.current = `click::${localExtract.word.toLowerCase()}::${Math.round(anchorRect.top)}::${Math.round(anchorRect.left)}`;
      onWordLookup(localExtract.word, sentence, anchorRect);
    },
    [getActiveContentContainer, chapterHighlights, onClickSavedHighlight, onWordLookup, onClearMeaning]
  );

  // Global mouse & selection lifecycle listeners (handles drag-outside-column, double-click, single-click, and mobile touch selection)
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="meaning-popover"], header, [role="dialog"]')) {
        pointerDownRef.current = null;
        return;
      }
      isPointerDownRef.current = true;
      const container = getActiveContentContainer();
      const insideContent = Boolean(container && target && container.contains(target));
      pointerDownRef.current = { x: e.clientX, y: e.clientY, insideContent };
    };

    const handleMouseUp = (e: MouseEvent) => {
      isPointerDownRef.current = false;
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-testid="meaning-popover"], header, [role="dialog"]')) {
        pointerDownRef.current = null;
        return;
      }

      const down = pointerDownRef.current;
      pointerDownRef.current = null;
      const clientX = e.clientX;
      const clientY = e.clientY;
      const movedDist = down ? Math.hypot(clientX - down.x, clientY - down.y) : 0;

      // Defer slightly (15ms) so browser finalizes double-click selection or clears stale selection on single click
      window.setTimeout(() => {
        // 1. Check if there is an active highlight/selection inside the reading content
        if (processActiveSelection()) {
          return;
        }

        // 2. If user dragged without producing a valid selection, don't trigger a random click
        if (movedDist > 6) {
          if (!down?.insideContent) onClearMeaning();
          return;
        }

        // 3. Single click: look up exact word under cursor (or close popover if empty space)
        if (down?.insideContent) {
          processSingleClickAt(clientX, clientY, target);
        } else {
          // Clicked outside reading content & outside popover -> close popover
          if (!target?.closest('button, a, input, select, nav')) {
            onClearMeaning();
          }
        }
      }, 15);
    };

    // Touch / keyboard / mobile selection handle support
    const handleSelectionChange = () => {
      if (isPointerDownRef.current) return;
      if (selectionDebounceRef.current) {
        window.clearTimeout(selectionDebounceRef.current);
      }
      selectionDebounceRef.current = window.setTimeout(() => {
        processActiveSelection();
      }, 320);
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('mouseup', handleMouseUp);
    document.addEventListener('selectionchange', handleSelectionChange);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('mouseup', handleMouseUp);
      document.removeEventListener('selectionchange', handleSelectionChange);
      if (selectionDebounceRef.current) window.clearTimeout(selectionDebounceRef.current);
    };
  }, [getActiveContentContainer, processActiveSelection, processSingleClickAt, onClearMeaning]);

  // Memoize sanitized + highlighted HTML so opening/updating MeaningPopover NEVER wipes native text selection!
  const safeHtmlObj = useMemo(
    () => ({
      __html: applyHighlightsToHtml(sanitizeReaderHtml(chapter?.html || ''), chapterHighlights),
    }),
    [chapter?.html, chapterHighlights]
  );

  const fontClass = settings.fontFamily === 'inter' ? 'reader-font-sans' : 'reader-font-lora';
  const useDropCap = book.format !== 'pdf' && (chapter?.wordCount || 0) > 60;
  const chapterMins = estimateMinutesRemaining(chapter?.wordCount || 0, 0);
  const prevChapter = chapterIndex > 0 ? book.chapters[chapterIndex - 1] : null;
  const nextChapter =
    chapterIndex < book.chapters.length - 1 ? book.chapters[chapterIndex + 1] : null;

  return (
    <main className="min-h-[calc(100vh-3.75rem)] py-10 sm:py-16 px-4 sm:px-6">
      {/* Subtle non-destructive highlight box under the clicked word */}
      {clickedHighlight && (
        <div
          data-testid="clicked-word-highlight"
          aria-hidden="true"
          className="fixed pointer-events-none z-20 rounded-[4px] bg-amber-300/45 ring-1 ring-amber-400/50 transition-opacity duration-150"
          style={{
            top: `${clickedHighlight.top - 1}px`,
            left: `${clickedHighlight.left - 2}px`,
            width: `${clickedHighlight.width + 4}px`,
            height: `${clickedHighlight.height + 2}px`,
          }}
        />
      )}

      <div className={isOriginalPdf ? 'max-w-4xl mx-auto' : 'max-w-[680px] mx-auto'}>
        <header
          className={`pb-7 mb-9 border-b border-[var(--lr-border)] ${
            isOriginalPdf ? 'max-w-[760px] mx-auto' : ''
          }`}
        >
          <p className="text-xs text-[var(--lr-ink-muted)] tabular-nums">
            {book.format === 'pdf' ? 'Page' : 'Section'} {chapterIndex + 1} of {book.chapters.length}
            {chapterMins > 0 && !isOriginalPdf && (
              <>
                <span aria-hidden="true"> · </span>
                {chapterMins} min read
              </>
            )}
            <span aria-hidden="true"> · </span>
            Click any word or highlight a phrase for its meaning
          </p>
          <h1 className="font-display text-3xl sm:text-[2.25rem] font-medium tracking-tight leading-[1.16] text-[var(--lr-ink)] mt-2.5">
            {chapter?.title || book.title}
          </h1>
          {book.author &&
            !['Pasted Text', 'PDF Document', 'Local Document', 'Unknown Author'].includes(
              book.author
            ) &&
            chapterIndex === 0 && (
              <p className="mt-2 text-sm text-[var(--lr-ink-secondary)]">
                By {book.author}
              </p>
            )}
        </header>

        {isOriginalPdf && book.pdfData ? (
          <PdfOriginalPage
            pdfData={book.pdfData}
            pageNumber={chapter?.pageNumber || chapterIndex + 1}
            containerRef={pdfTextLayerRef}
          />
        ) : (
          <article
            ref={articleRef}
            data-testid="reader-prose"
            className={`lexiread-prose ${fontClass} ${useDropCap ? 'lexiread-dropcap' : ''} text-left`}
            style={{
              fontSize: `${settings.fontSize}px`,
              lineHeight: 1.82,
            }}
            dangerouslySetInnerHTML={safeHtmlObj}
          />
        )}

        {book.chapters.length > 1 && (
          <nav
            aria-label="Page navigation"
            className={`mt-16 pt-7 border-t border-[var(--lr-border)] flex items-center justify-between gap-4 ${
              isOriginalPdf ? 'max-w-[760px] mx-auto' : ''
            }`}
          >
            <button
              type="button"
              disabled={!prevChapter}
              onClick={() => onChangeChapter(chapterIndex - 1)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[var(--lr-border-strong)] bg-[var(--lr-surface)] text-sm font-medium text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] disabled:opacity-35 disabled:pointer-events-none transition-colors max-w-[44%]"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {prevChapter ? prevChapter.title : 'Previous'}
              </span>
            </button>

            <span className="text-xs text-[var(--lr-ink-muted)] tabular-nums shrink-0">
              {chapterIndex + 1} / {book.chapters.length}
            </span>

            <button
              type="button"
              disabled={!nextChapter}
              onClick={() => onChangeChapter(chapterIndex + 1)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[var(--lr-accent)] text-[var(--lr-accent-fg)] text-sm font-medium hover:bg-[var(--lr-accent-hover)] disabled:opacity-35 disabled:pointer-events-none transition-colors max-w-[44%]"
            >
              <span className="truncate">
                {nextChapter ? nextChapter.title : 'Next'}
              </span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>
    </main>
  );
};
