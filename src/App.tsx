import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HomeView } from './components/HomeView';
import { MeaningPopover, type ActiveMeaningState } from './components/MeaningPopover';
import { ReaderView } from './components/ReaderView';
import { SimpleHeader } from './components/SimpleHeader';
import { SAMPLE_BOOKS } from './data/sampleBooks';
import { parseTextOrMarkdown, parseUploadedFile } from './services/bookParserService';
import { lookupLexicalWord } from './services/dictionaryService';
import { fetchPhraseMeaning, fetchWordContextInsight } from './services/geminiService';
import {
  deleteBookFromDb,
  getBookFromDb,
  listBookSummariesFromDb,
  loadAllProgress,
  loadSettings,
  saveBookProgress,
  saveBookToDb,
  saveSettings,
  seedSampleBooksIfNeeded,
} from './services/storageService';
import type { BookRecord, BookSummary, ReaderSettings, ReadingProgress } from './types';

export default function App() {
  const [settings, setSettings] = useState<ReaderSettings>(() => loadSettings());
  const [progressMap, setProgressMap] = useState<Record<string, ReadingProgress>>(() => loadAllProgress());
  const [bookSummaries, setBookSummaries] = useState<BookSummary[]>([]);
  const [activeBook, setActiveBook] = useState<BookRecord | null>(null);
  const [parsingStatus, setParsingStatus] = useState<string | null>(null);
  const [activeMeaning, setActiveMeaning] = useState<ActiveMeaningState | null>(null);
  const [liveScrollRatio, setLiveScrollRatio] = useState<number>(0);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const lookupAbortRef = useRef<AbortController | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((msg: string) => {
    setErrorToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setErrorToast(null), 4000);
  }, []);

  // Sync theme to document root
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = settings.theme;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveSettings(settings);
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<ReaderSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const refreshBooks = useCallback(async () => {
    const list = await listBookSummariesFromDb();
    setBookSummaries(list);
  }, []);

  const openBook = useCallback(
    async (bookId: string) => {
      const record = await getBookFromDb(bookId);
      if (!record) {
        showNotice('Could not open this document.');
        return;
      }
      lookupAbortRef.current?.abort();
      setActiveMeaning(null);
      setLiveScrollRatio(progressMap[bookId]?.scrollRatio ?? 0);
      setActiveBook(record);
    },
    [progressMap, showNotice]
  );

  // Seed 2 starter sample documents on first launch so user can test immediately
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await seedSampleBooksIfNeeded(SAMPLE_BOOKS.slice(0, 2));
        const list = await listBookSummariesFromDb();
        if (!mounted) return;
        setBookSummaries(list);

        const params = new URLSearchParams(window.location.search);
        if (params.get('autostart') === '1' && list.length > 0) {
          openBook(list[0].id);
        }
      } catch {
        if (mounted) {
          setBookSummaries(
            SAMPLE_BOOKS.slice(0, 2).map((b) => ({
              id: b.id,
              title: b.title,
              author: b.author,
              subtitle: b.subtitle,
              format: b.format,
              coverUrl: b.coverUrl,
              description: b.description,
              addedAt: b.addedAt,
              chapterCount: b.chapters.length,
              totalWords: b.totalWords,
              isSample: b.isSample,
            }))
          );
        }
      }
    })();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeProgress = activeBook ? progressMap[activeBook.id] : undefined;
  const chapterIndex = activeProgress?.chapterIndex ?? 0;
  const pdfViewMode = activeProgress?.pdfViewMode ?? 'reflow';

  const effectiveTargetLanguage =
    settings.targetLanguage === 'Custom'
      ? settings.customLanguage.trim() || 'Off'
      : settings.targetLanguage;

  const handleChangeChapter = useCallback(
    (nextIndex: number) => {
      if (!activeBook) return;
      const clamped = Math.max(0, Math.min(activeBook.chapters.length - 1, nextIndex));
      lookupAbortRef.current?.abort();
      setActiveMeaning(null);
      setLiveScrollRatio(0);
      const updated: ReadingProgress = {
        bookId: activeBook.id,
        chapterIndex: clamped,
        scrollRatio: 0,
        overallPercent: (clamped / Math.max(1, activeBook.chapters.length)) * 100,
        pdfViewMode,
        lastReadAt: Date.now(),
      };
      setProgressMap(saveBookProgress(updated));
    },
    [activeBook, pdfViewMode]
  );

  const handleScrollRatioChange = useCallback(
    (scrollRatio: number) => {
      if (!activeBook) return;
      setLiveScrollRatio(scrollRatio);
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = window.setTimeout(() => {
        const updated: ReadingProgress = {
          bookId: activeBook.id,
          chapterIndex,
          scrollRatio,
          overallPercent:
            ((chapterIndex + scrollRatio) / Math.max(1, activeBook.chapters.length)) * 100,
          pdfViewMode,
          lastReadAt: Date.now(),
        };
        setProgressMap(saveBookProgress(updated));
      }, 250);
    },
    [activeBook, chapterIndex, pdfViewMode]
  );

  // Instant single-word lookup (click OR single-word highlight)
  const handleWordLookup = useCallback(
    (
      word: string,
      sentence: string,
      rect: { top: number; bottom: number; left: number; right: number; width: number }
    ) => {
      lookupAbortRef.current?.abort();
      const controller = new AbortController();
      lookupAbortRef.current = controller;

      setActiveMeaning({
        kind: 'word',
        word,
        sentence,
        rect,
        lexical: null,
        lexicalLoading: true,
        context: null,
        contextLoading: true,
        contextError: null,
      });

      lookupLexicalWord(word, controller.signal)
        .then((lexical) => {
          if (controller.signal.aborted) return;
          setActiveMeaning((prev) =>
            prev && prev.kind === 'word' ? { ...prev, lexical, lexicalLoading: false } : prev
          );
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setActiveMeaning((prev) =>
            prev && prev.kind === 'word' ? { ...prev, lexical: null, lexicalLoading: false } : prev
          );
        });

      fetchWordContextInsight({
        word,
        sentence,
        bookTitle: activeBook?.title,
        targetLanguage: effectiveTargetLanguage,
        signal: controller.signal,
      })
        .then((context) => {
          if (controller.signal.aborted) return;
          setActiveMeaning((prev) =>
            prev && prev.kind === 'word'
              ? { ...prev, context, contextLoading: false, contextError: null }
              : prev
          );
        })
        .catch((err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setActiveMeaning((prev) =>
            prev && prev.kind === 'word'
              ? {
                  ...prev,
                  context: null,
                  contextLoading: false,
                  contextError: err instanceof Error ? err.message : 'Contextual meaning unavailable.',
                }
              : prev
          );
        });
    },
    [activeBook?.title, effectiveTargetLanguage]
  );

  // Instant highlighted phrase meaning
  const handlePhraseLookup = useCallback(
    (
      phrase: string,
      rect: { top: number; bottom: number; left: number; right: number; width: number },
      mode: 'explain' | 'translate' = 'explain'
    ) => {
      lookupAbortRef.current?.abort();
      const controller = new AbortController();
      lookupAbortRef.current = controller;

      setActiveMeaning({
        kind: 'phrase',
        phrase,
        rect,
        result: null,
        fallbackWords: undefined,
        loading: true,
        error: null,
        translatedOnly: mode === 'translate',
      });

      fetchPhraseMeaning({
        passage: phrase,
        mode,
        targetLanguage: effectiveTargetLanguage,
        bookTitle: activeBook?.title,
        signal: controller.signal,
      })
        .then((result) => {
          if (controller.signal.aborted) return;
          setActiveMeaning((prev) =>
            prev && prev.kind === 'phrase'
              ? { ...prev, result, loading: false, error: null }
              : prev
          );
        })
        .catch(async (err) => {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          // Gracefully fall back to dictionary definitions for key words in the highlighted phrase
          const stopWords = new Set([
            'the', 'and', 'for', 'that', 'this', 'with', 'from', 'into', 'onto', 'over',
            'under', 'about', 'after', 'before', 'between', 'through', 'during', 'without',
            'have', 'has', 'had', 'were', 'was', 'are', 'been', 'being', 'will', 'would',
            'could', 'should', 'their', 'there', 'they', 'them', 'then', 'than', 'when',
            'where', 'what', 'which', 'while', 'your', 'ours', 'some', 'such', 'very',
          ]);
          const uniqueTokens = Array.from(
            new Set(
              phrase
                .split(/\s+/)
                .map((t) => t.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '').toLowerCase())
                .filter((t) => t.length >= 3 && !stopWords.has(t))
            )
          ).slice(0, 4);

          try {
            const lookups = await Promise.all(
              uniqueTokens.map(async (token) => {
                const entry = await lookupLexicalWord(token, controller.signal);
                return entry && entry.meanings.length > 0 ? { word: token, entry } : null;
              })
            );
            if (controller.signal.aborted) return;
            const validEntries = lookups.filter(
              (item): item is { word: string; entry: NonNullable<typeof item>['entry'] } => item !== null
            );
            setActiveMeaning((prev) =>
              prev && prev.kind === 'phrase'
                ? {
                    ...prev,
                    loading: false,
                    fallbackWords: validEntries.length > 0 ? validEntries : undefined,
                    error:
                      validEntries.length > 0
                        ? null
                        : err instanceof Error
                          ? err.message
                          : 'Could not explain selected text.',
                  }
                : prev
            );
          } catch {
            if (controller.signal.aborted) return;
            setActiveMeaning((prev) =>
              prev && prev.kind === 'phrase'
                ? {
                    ...prev,
                    loading: false,
                    error: err instanceof Error ? err.message : 'Could not explain selected text.',
                  }
                : prev
            );
          }
        });
    },
    [activeBook?.title, effectiveTargetLanguage]
  );

  // File upload handler (PDF, EPUB, TXT, MD)
  const handleUploadFiles = useCallback(
    async (files: FileList | null) => {
      if (!files || files.length === 0) return;
      const file = files[0];
      setParsingStatus(`Opening "${file.name}"…`);
      try {
        const book = await parseUploadedFile(file, (msg) => setParsingStatus(msg));
        await saveBookToDb(book);
        await refreshBooks();
        setParsingStatus(null);
        setActiveMeaning(null);
        setActiveBook(book);
      } catch (err) {
        setParsingStatus(null);
        showNotice(err instanceof Error ? err.message : 'Could not read that file.');
      }
    },
    [refreshBooks, showNotice]
  );

  const handlePasteText = useCallback(
    async (title: string, text: string) => {
      try {
        const book = parseTextOrMarkdown(text, title, 'md', 'Pasted Text');
        await saveBookToDb(book);
        await refreshBooks();
        setActiveMeaning(null);
        setActiveBook(book);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'Could not open pasted text.');
      }
    },
    [refreshBooks, showNotice]
  );

  const handleDeleteBook = useCallback(
    async (bookId: string) => {
      await deleteBookFromDb(bookId);
      if (activeBook?.id === bookId) setActiveBook(null);
      await refreshBooks();
    },
    [activeBook?.id, refreshBooks]
  );

  // Simple keyboard shortcuts: Esc closes popover, Left/Right turn pages
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        lookupAbortRef.current?.abort();
        setActiveMeaning(null);
        window.getSelection()?.removeAllRanges();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (activeBook) {
        if (e.key === 'ArrowLeft' && chapterIndex > 0) {
          e.preventDefault();
          handleChangeChapter(chapterIndex - 1);
        } else if (e.key === 'ArrowRight' && chapterIndex < activeBook.chapters.length - 1) {
          e.preventDefault();
          handleChangeChapter(chapterIndex + 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeBook, chapterIndex, handleChangeChapter]);

  return (
    <div className="min-h-screen bg-[var(--lr-bg)] text-[var(--lr-ink)] transition-colors duration-150">
      <SimpleHeader
        activeBook={activeBook}
        chapterIndex={chapterIndex}
        scrollProgress={
          activeBook
            ? (chapterIndex + liveScrollRatio) / Math.max(1, activeBook.chapters.length)
            : 0
        }
        pdfViewMode={pdfViewMode}
        settings={settings}
        onBackHome={() => {
          lookupAbortRef.current?.abort();
          setActiveMeaning(null);
          setActiveBook(null);
        }}
        onChangeChapter={handleChangeChapter}
        onChangePdfViewMode={(mode) => {
          if (!activeBook) return;
          const updated: ReadingProgress = {
            bookId: activeBook.id,
            chapterIndex,
            scrollRatio: activeProgress?.scrollRatio ?? 0,
            overallPercent: activeProgress?.overallPercent ?? 0,
            pdfViewMode: mode,
            lastReadAt: Date.now(),
          };
          setProgressMap(saveBookProgress(updated));
        }}
        onUpdateSettings={updateSettings}
      />

      {activeBook ? (
        <ReaderView
          book={activeBook}
          chapterIndex={chapterIndex}
          initialScrollRatio={activeProgress?.scrollRatio ?? 0}
          settings={settings}
          pdfViewMode={pdfViewMode}
          hasActiveMeaning={Boolean(activeMeaning)}
          onChangeChapter={handleChangeChapter}
          onScrollRatioChange={handleScrollRatioChange}
          onWordLookup={handleWordLookup}
          onPhraseLookup={(phrase, rect) => handlePhraseLookup(phrase, rect, 'explain')}
          onClearMeaning={() => {
            lookupAbortRef.current?.abort();
            setActiveMeaning(null);
          }}
        />
      ) : (
        <HomeView
          books={bookSummaries}
          progressMap={progressMap}
          parsingStatus={parsingStatus}
          onOpenBook={openBook}
          onDeleteBook={handleDeleteBook}
          onUploadFiles={handleUploadFiles}
          onPasteText={handlePasteText}
        />
      )}

      <MeaningPopover
        meaning={activeMeaning}
        targetLanguage={effectiveTargetLanguage}
        onClose={() => {
          lookupAbortRef.current?.abort();
          setActiveMeaning(null);
          window.getSelection()?.removeAllRanges();
        }}
        onLookupSynonym={(syn) => {
          if (!activeMeaning || activeMeaning.kind !== 'word') return;
          handleWordLookup(syn, activeMeaning.sentence, activeMeaning.rect);
        }}
        onTranslatePhrase={() => {
          if (!activeMeaning || activeMeaning.kind !== 'phrase') return;
          handlePhraseLookup(activeMeaning.phrase, activeMeaning.rect, 'translate');
        }}
      />

      {errorToast && (
        <div
          role="alert"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[var(--lr-ink)] text-[var(--lr-bg)] text-xs font-medium shadow-lg"
        >
          {errorToast}
        </div>
      )}
    </div>
  );
}
