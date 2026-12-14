import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  ClipboardPaste,
  FileUp,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import type { BookSummary, ReadingProgress } from '../types';
import { estimateMinutesRemaining } from '../utils/textUtils';

interface HomeViewProps {
  books: BookSummary[];
  progressMap: Record<string, ReadingProgress>;
  parsingStatus: string | null;
  onOpenBook: (bookId: string) => void;
  onDeleteBook: (bookId: string) => void;
  onUploadFiles: (files: FileList | null) => void;
  onPasteText: (title: string, text: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  books,
  progressMap,
  parsingStatus,
  onOpenBook,
  onDeleteBook,
  onUploadFiles,
  onPasteText,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteBody, setPasteBody] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [brokenCovers, setBrokenCovers] = useState<Record<string, boolean>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      onUploadFiles(e.dataTransfer.files);
    }
  };

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pasteBody.trim().length < 10) {
      setPasteError('Please paste at least a short sentence or paragraph.');
      return;
    }
    setPasteError(null);
    onPasteText(pasteTitle.trim() || 'Pasted Text', pasteBody.trim());
    setPasteTitle('');
    setPasteBody('');
    setPasteOpen(false);
  };

  const useTwoColCards = books.length <= 2;

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-10 pb-16 sm:pt-14 sm:pb-24">
      {/* Asymmetric Editorial Hero + Sculpted Import Folio */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left: Editorial Copy & Quiet Reading Specimen */}
        <div className="lg:col-span-7 flex flex-col justify-center">
          <h1 className="font-display text-4xl sm:text-[2.85rem] font-medium tracking-tight leading-[1.1] text-[var(--lr-ink)]">
            Read anything. Understand every word.
          </h1>
          <p className="mt-4 text-base sm:text-[1.0625rem] text-[var(--lr-ink-secondary)] leading-relaxed max-w-xl">
            Open any PDF, EPUB, text file, or pasted essay. Click a word or drag across a phrase to see its exact meaning right in context.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--lr-ink-muted)]">
            <span>PDF &amp; Original Page View</span>
            <span aria-hidden="true">·</span>
            <span>EPUB, TXT &amp; Markdown</span>
            <span aria-hidden="true">·</span>
            <span>Stored privately in your browser</span>
          </div>
        </div>

        {/* Right: Single Dominant Import Folio Card */}
        <div className="lg:col-span-5 flex">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`w-full rounded-2xl bg-[var(--lr-surface)] border transition-all duration-150 p-6 sm:p-7 flex flex-col justify-between ${
              isDragging
                ? 'border-[var(--lr-accent)] ring-2 ring-[var(--lr-accent)]/25'
                : 'border-[var(--lr-border)]'
            }`}
            style={{ boxShadow: 'var(--lr-shadow-card)' }}
          >
            {parsingStatus ? (
              <div className="py-10 flex flex-col items-center justify-center text-center gap-3">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--lr-accent)]" aria-hidden="true" />
                <p className="text-sm font-medium text-[var(--lr-ink)]">{parsingStatus}</p>
              </div>
            ) : (
              <>
                <div
                  className={`rounded-xl border border-dashed px-5 py-6 text-center transition-colors ${
                    isDragging
                      ? 'border-[var(--lr-accent)] bg-[var(--lr-accent-soft)]'
                      : 'border-[var(--lr-border-strong)] bg-[var(--lr-surface-subtle)]'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-[var(--lr-surface-muted)] text-[var(--lr-ink-secondary)] mx-auto flex items-center justify-center mb-3">
                    <FileUp className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-medium text-[var(--lr-ink)]">
                    Drop a PDF or e-book here
                  </p>
                  <p className="text-xs text-[var(--lr-ink-muted)] mt-1">
                    Or choose a file from your device
                  </p>
                </div>

                <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="sm:flex-1 w-full sm:w-auto inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl text-sm font-medium bg-[var(--lr-accent)] text-[var(--lr-accent-fg)] hover:bg-[var(--lr-accent-hover)] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lr-accent)] focus-visible:ring-offset-2"
                  >
                    <FileUp className="w-4 h-4" aria-hidden="true" />
                    <span>Import File</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasteOpen(true)}
                    className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl text-sm font-medium border border-[var(--lr-border-strong)] bg-[var(--lr-surface)] text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lr-accent)]"
                  >
                    <ClipboardPaste className="w-4 h-4 text-[var(--lr-ink-secondary)]" aria-hidden="true" />
                    <span>Paste Text</span>
                  </button>
                </div>
              </>
            )}

            <input
              ref={fileInputRef}
              data-testid="home-file-input"
              type="file"
              accept=".pdf,.epub,.txt,.md,.markdown"
              className="hidden"
              onChange={(e) => {
                onUploadFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </section>

      {/* Curated Library Shelf */}
      <section className="mt-14 pt-10 border-t border-[var(--lr-border)]" aria-labelledby="docs-heading">
        <div className="flex items-baseline justify-between mb-6">
          <h2 id="docs-heading" className="font-display text-2xl font-medium tracking-tight text-[var(--lr-ink)]">
            Your Library
          </h2>
          <span className="text-xs text-[var(--lr-ink-muted)] tabular-nums">
            {books.length} {books.length === 1 ? 'document' : 'documents'}
          </span>
        </div>

        <div
          className={`grid gap-6 ${
            useTwoColCards
              ? 'grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {books.map((book) => {
            const prog = progressMap[book.id];
            const pct = prog ? Math.round(prog.overallPercent) : 0;
            const hasCover = Boolean(book.coverUrl) && !brokenCovers[book.id];
            const formatLabel =
              book.format === 'sample' ? 'Sample' : book.format.toUpperCase();
            const readMins = estimateMinutesRemaining(book.totalWords, 0);
            const sectionUnit =
              book.format === 'pdf'
                ? book.chapterCount === 1
                  ? 'page'
                  : 'pages'
                : book.chapterCount === 1
                  ? 'section'
                  : 'sections';

            return (
              <article
                key={book.id}
                className="group relative rounded-2xl bg-[var(--lr-surface)] border border-[var(--lr-border)] overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--lr-border-strong)]"
                style={{ boxShadow: 'var(--lr-shadow-sm)' }}
              >
                <button
                  type="button"
                  onClick={() => onOpenBook(book.id)}
                  className={`w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--lr-accent)] ${
                    useTwoColCards ? 'flex flex-col sm:flex-row items-stretch' : 'flex flex-col'
                  }`}
                >
                  {/* Book Cover Artwork or Bespoke Typographic Folio Cover */}
                  <div
                    className={`relative bg-[var(--lr-surface-muted)] overflow-hidden shrink-0 ${
                      useTwoColCards
                        ? 'aspect-[16/10] sm:aspect-auto sm:w-40 md:w-44 border-b sm:border-b-0 sm:border-r border-[var(--lr-border)]'
                        : 'aspect-[16/10] w-full border-b border-[var(--lr-border)]'
                    }`}
                  >
                    {hasCover ? (
                      <img
                        src={book.coverUrl}
                        alt={`Cover for ${book.title}`}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenCovers((prev) => ({ ...prev, [book.id]: true }))}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full p-5 flex flex-col justify-between bg-[var(--lr-surface-muted)]">
                        <div className="flex items-center justify-between">
                          <span className="font-mono-code text-[11px] font-medium tracking-wider text-[var(--lr-ink-muted)]">
                            {formatLabel}
                          </span>
                          <span className="text-[11px] text-[var(--lr-ink-muted)] tabular-nums">
                            {book.chapterCount} {sectionUnit}
                          </span>
                        </div>
                        <div className="pt-4 border-t border-[var(--lr-border-strong)]">
                          <p className="font-display text-sm font-medium text-[var(--lr-ink)] leading-snug line-clamp-3">
                            {book.title}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Document Details */}
                  <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <p className="text-xs text-[var(--lr-ink-muted)] tabular-nums">
                        {formatLabel}
                        <span aria-hidden="true"> · </span>
                        {book.chapterCount} {sectionUnit}
                        {readMins > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            {readMins} min read
                          </>
                        )}
                      </p>

                      <h3 className="mt-1.5 font-display text-lg font-medium leading-snug text-[var(--lr-ink)] group-hover:text-[var(--lr-accent)] transition-colors line-clamp-2">
                        {book.title}
                      </h3>

                      {book.author &&
                        !['Pasted Text', 'PDF Document', 'Local Document', 'Unknown Author'].includes(
                          book.author
                        ) && (
                          <p className="mt-1 text-xs text-[var(--lr-ink-secondary)] truncate">
                            {book.author}
                          </p>
                        )}

                      {book.description && useTwoColCards && (
                        <p className="mt-2.5 text-xs text-[var(--lr-ink-muted)] leading-relaxed line-clamp-2">
                          {book.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-5 pt-3 border-t border-[var(--lr-border)]">
                      {pct > 0 && (
                        <div className="mb-2.5">
                          <div className="h-1 w-full rounded-full bg-[var(--lr-surface-muted)] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--lr-accent)]"
                              style={{ width: `${Math.min(100, Math.max(4, pct))}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--lr-accent)]">
                          <span>{pct > 0 ? `Continue reading (${pct}%)` : 'Read now'}</span>
                          <ArrowRight
                            className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                            aria-hidden="true"
                          />
                        </span>
                      </div>
                    </div>
                  </div>
                </button>

                {!book.isSample && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteBook(book.id);
                    }}
                    aria-label={`Delete ${book.title}`}
                    className="absolute top-3 right-3 z-10 w-8 h-8 rounded-lg bg-[var(--lr-surface)]/90 backdrop-blur-xs border border-[var(--lr-border)] flex items-center justify-center text-[var(--lr-ink-muted)] hover:text-red-600 hover:border-red-300 transition-colors opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Clean Paste Text Modal */}
      {pasteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setPasteOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handlePasteSubmit}
            role="dialog"
            aria-label="Paste text to read"
            className="lr-popover-enter relative z-10 w-full max-w-lg rounded-2xl bg-[var(--lr-surface)] border border-[var(--lr-border-strong)] p-6 space-y-4"
            style={{ boxShadow: 'var(--lr-shadow-popover)' }}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-medium text-[var(--lr-ink)]">
                  Paste Text
                </h2>
                <p className="text-xs text-[var(--lr-ink-muted)] mt-0.5">
                  Paste any article, notes, or book excerpt to read with instant meanings.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                aria-label="Close paste dialog"
                className="p-1.5 rounded-lg text-[var(--lr-ink-muted)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label htmlFor="paste-doc-title" className="block text-xs font-medium text-[var(--lr-ink-secondary)] mb-1.5">
                Title (optional)
              </label>
              <input
                id="paste-doc-title"
                type="text"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
                placeholder="e.g., Chapter 1 Notes"
                className="w-full h-10 px-3.5 text-sm rounded-xl bg-[var(--lr-bg)] border border-[var(--lr-border-strong)] text-[var(--lr-ink)] focus:outline-none focus:border-[var(--lr-accent)]"
              />
            </div>

            <div>
              <label htmlFor="paste-doc-body" className="block text-xs font-medium text-[var(--lr-ink-secondary)] mb-1.5">
                Text
              </label>
              <textarea
                id="paste-doc-body"
                rows={8}
                value={pasteBody}
                onChange={(e) => setPasteBody(e.target.value)}
                placeholder="Paste any paragraph, essay, or chapter here..."
                className="w-full p-3.5 text-sm rounded-xl bg-[var(--lr-bg)] border border-[var(--lr-border-strong)] text-[var(--lr-ink)] focus:outline-none focus:border-[var(--lr-accent)] resize-y leading-relaxed"
              />
              {pasteError && <p className="text-xs text-red-600 mt-1.5">{pasteError}</p>}
            </div>

            <div className="pt-1 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="h-10 px-4 rounded-xl text-xs font-medium text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-10 px-5 rounded-xl bg-[var(--lr-accent)] text-[var(--lr-accent-fg)] text-xs font-medium hover:bg-[var(--lr-accent-hover)] transition-colors"
              >
                Open Reader
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};
