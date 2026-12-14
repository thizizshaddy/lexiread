import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, Download, Trash2, Volume2, X } from 'lucide-react';
import type { VocabEntry } from '../types';
import { pronounceWord, stopPronunciation } from '../services/speechService';
import { formatVocabAsAnkiCsv } from '../utils/textUtils';

interface VocabDrawerProps {
  open: boolean;
  activeBookId: string | null;
  activeBookTitle: string | null;
  entries: VocabEntry[];
  onClose: () => void;
  onRemove: (id: string) => void;
}

export const VocabDrawer: React.FC<VocabDrawerProps> = ({
  open,
  activeBookId,
  activeBookTitle,
  entries,
  onClose,
  onRemove,
}) => {
  const [scope, setScope] = useState<'book' | 'all'>('book');
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      stopPronunciation();
      setSpeakingId(null);
    }
    return () => {
      stopPronunciation();
    };
  }, [open]);

  const bookEntries = useMemo(
    () => (activeBookId ? entries.filter((e) => e.bookId === activeBookId) : entries),
    [activeBookId, entries]
  );

  const visibleEntries = scope === 'book' && activeBookId ? bookEntries : entries;

  if (!open) return null;

  const handleToggleSpeak = (item: VocabEntry) => {
    if (speakingId === item.id) {
      stopPronunciation();
      setSpeakingId(null);
      return;
    }
    pronounceWord(item.word, {
      onStart: () => setSpeakingId(item.id),
      onEnd: () => setSpeakingId((cur) => (cur === item.id ? null : cur)),
      onError: () => setSpeakingId((cur) => (cur === item.id ? null : cur)),
    });
  };

  const handleExportCsv = () => {
    if (visibleEntries.length === 0) return;
    const csv = formatVocabAsAnkiCsv(visibleEntries);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'lexiread-vocabulary.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-label="Saved vocabulary and notes"
        data-testid="vocab-drawer"
        className="relative z-10 w-full max-w-md h-full bg-[var(--lr-surface)] border-l border-[var(--lr-border-strong)] flex flex-col"
        style={{ boxShadow: 'var(--lr-shadow-popover)' }}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[var(--lr-border)] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-medium text-[var(--lr-ink)]">
              Saved Vocabulary
            </h2>
            <p className="text-xs text-[var(--lr-ink-muted)] mt-0.5 truncate">
              {scope === 'book' && activeBookTitle
                ? activeBookTitle
                : `${entries.length} ${entries.length === 1 ? 'item' : 'items'} saved across your library`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved vocabulary"
            className="p-1.5 -mr-1 rounded-lg text-[var(--lr-ink-muted)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scope Toggle + Export */}
        <div className="px-6 py-3 border-b border-[var(--lr-border)] flex items-center justify-between gap-3 bg-[var(--lr-surface-subtle)]">
          {activeBookId ? (
            <div
              role="group"
              aria-label="Vocabulary scope"
              className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--lr-surface-muted)] border border-[var(--lr-border)]"
            >
              <button
                type="button"
                onClick={() => setScope('book')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  scope === 'book'
                    ? 'bg-[var(--lr-surface)] text-[var(--lr-ink)] shadow-xs'
                    : 'text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)]'
                }`}
              >
                This Book ({bookEntries.length})
              </button>
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  scope === 'all'
                    ? 'bg-[var(--lr-surface)] text-[var(--lr-ink)] shadow-xs'
                    : 'text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)]'
                }`}
              >
                All ({entries.length})
              </button>
            </div>
          ) : (
            <span className="text-xs text-[var(--lr-ink-muted)] tabular-nums">
              {entries.length} saved
            </span>
          )}

          {visibleEntries.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          )}
        </div>

        {/* Entries List */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {visibleEntries.length === 0 ? (
            <div className="py-16 text-center">
              <div className="w-10 h-10 rounded-full bg-[var(--lr-surface-muted)] text-[var(--lr-ink-muted)] mx-auto flex items-center justify-center mb-3">
                <Bookmark className="w-4 h-4" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-[var(--lr-ink)]">No saved words yet</p>
              <p className="mt-1 text-xs text-[var(--lr-ink-muted)] max-w-[240px] mx-auto leading-relaxed">
                Click any word or highlight a phrase while reading, then tap “Save to Vocab” to build your personal list.
              </p>
            </div>
          ) : (
            visibleEntries.map((item) => {
              return (
                <article
                  key={item.id}
                  className="p-4 rounded-xl bg-[var(--lr-surface-subtle)] border border-[var(--lr-border)] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-display text-base font-semibold text-[var(--lr-ink)] break-words">
                          {item.word}
                        </h3>
                        <button
                          type="button"
                          onClick={() => handleToggleSpeak(item)}
                          aria-label={
                            speakingId === item.id
                              ? `Stop speaking ${item.word}`
                              : `Pronounce ${item.word}`
                          }
                          aria-pressed={speakingId === item.id}
                          className={`p-1 rounded-md transition-colors ${
                            speakingId === item.id
                              ? 'bg-[var(--lr-accent)] text-[var(--lr-accent-fg)]'
                              : 'text-[var(--lr-ink-muted)] hover:text-[var(--lr-accent)] hover:bg-[var(--lr-surface-muted)]'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      {item.phonetic && (
                        <p className="font-mono-code text-[11px] text-[var(--lr-ink-muted)]">
                          {item.phonetic}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      aria-label={`Remove ${item.word} from saved vocabulary`}
                      className="p-1 rounded-md text-[var(--lr-ink-muted)] hover:text-red-600 hover:bg-[var(--lr-surface-muted)] transition-colors shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <p className="text-xs text-[var(--lr-ink)] leading-relaxed">
                    {item.contextMeaning || item.definition}
                  </p>

                  {item.translation && (
                    <p className="text-xs text-[var(--lr-accent)] font-medium">
                      {item.translation}
                    </p>
                  )}

                  {item.sourceSentence && item.sourceSentence !== item.word && (
                    <p className="pt-2 border-t border-[var(--lr-border)] text-[11px] italic reader-font-lora text-[var(--lr-ink-muted)] line-clamp-2">
                      “{item.sourceSentence}”
                    </p>
                  )}

                  {scope === 'all' && item.bookTitle && (
                    <p className="text-[11px] text-[var(--lr-ink-muted)] truncate">
                      {item.bookTitle}
                    </p>
                  )}
                </article>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
