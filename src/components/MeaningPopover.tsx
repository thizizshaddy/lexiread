import React, { useEffect, useState } from 'react';
import { Languages, Loader2, Sparkles, Volume2, X } from 'lucide-react';
import type { ContextInsight, LexicalEntry, PhraseMeaningResult } from '../types';
import { pronounceWord } from '../services/dictionaryService';
import { clampPopoverPosition } from '../utils/textUtils';

export type ActiveMeaningState =
  | {
      kind: 'word';
      word: string;
      sentence: string;
      rect: { top: number; bottom: number; left: number; right: number; width: number };
      lexical: LexicalEntry | null;
      lexicalLoading: boolean;
      context: ContextInsight | null;
      contextLoading: boolean;
      contextError: string | null;
    }
  | {
      kind: 'phrase';
      phrase: string;
      rect: { top: number; bottom: number; left: number; right: number; width: number };
      result: PhraseMeaningResult | null;
      fallbackWords?: Array<{ word: string; entry: LexicalEntry }>;
      loading: boolean;
      error: string | null;
      translatedOnly: boolean;
    };

interface MeaningPopoverProps {
  meaning: ActiveMeaningState | null;
  targetLanguage: string;
  onClose: () => void;
  onLookupSynonym: (word: string) => void;
  onTranslatePhrase: () => void;
}

export const MeaningPopover: React.FC<MeaningPopoverProps> = ({
  meaning,
  targetLanguage,
  onClose,
  onLookupSynonym,
  onTranslatePhrase,
}) => {
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!meaning) return null;

  const viewport =
    typeof window !== 'undefined'
      ? { width: window.innerWidth, height: window.innerHeight }
      : { width: 1280, height: 800 };

  const pos = clampPopoverPosition(
    meaning.rect,
    { width: 392, height: meaning.kind === 'word' ? 420 : 330 },
    viewport,
    16,
    72
  );

  return (
    <>
      {isMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px]"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <div
        role="dialog"
        aria-label={
          meaning.kind === 'word'
            ? `Meaning of ${meaning.lexical?.word || meaning.word}`
            : 'Meaning of highlighted text'
        }
        data-testid="meaning-popover"
        onClick={(e) => e.stopPropagation()}
        style={
          isMobile
            ? { boxShadow: 'var(--lr-shadow-popover)' }
            : {
                position: 'fixed',
                top: `${pos.top}px`,
                left: `${pos.left}px`,
                width: '392px',
                maxHeight: `${pos.maxHeight}px`,
                boxShadow: 'var(--lr-shadow-popover)',
              }
        }
        className={
          isMobile
            ? 'lr-sheet-enter fixed bottom-0 left-0 right-0 z-50 max-h-[82vh] overflow-y-auto rounded-t-2xl bg-[var(--lr-surface)] border-t border-[var(--lr-border-strong)] p-5 pb-7'
            : 'lr-popover-enter z-50 overflow-y-auto rounded-2xl bg-[var(--lr-surface)] border border-[var(--lr-border-strong)] p-5'
        }
      >
        {isMobile && (
          <div className="w-10 h-1 rounded-full bg-[var(--lr-border-strong)] mx-auto mb-4" aria-hidden="true" />
        )}

        {meaning.kind === 'word' ? (
          <WordMeaningContent
            meaning={meaning}
            targetLanguage={targetLanguage}
            onClose={onClose}
            onLookupSynonym={onLookupSynonym}
          />
        ) : (
          <PhraseMeaningContent
            meaning={meaning}
            targetLanguage={targetLanguage}
            onClose={onClose}
            onTranslatePhrase={onTranslatePhrase}
          />
        )}
      </div>
    </>
  );
};

const WordMeaningContent: React.FC<{
  meaning: Extract<ActiveMeaningState, { kind: 'word' }>;
  targetLanguage: string;
  onClose: () => void;
  onLookupSynonym: (word: string) => void;
}> = ({ meaning, targetLanguage, onClose, onLookupSynonym }) => {
  const [speaking, setSpeaking] = useState(false);
  const displayWord = meaning.lexical?.word || meaning.word;
  const phonetic = meaning.lexical?.phonetic || '';
  const hasLexical = Boolean(meaning.lexical && meaning.lexical.meanings.length > 0);
  const showContextCard =
    meaning.contextLoading || Boolean(meaning.context) || (!hasLexical && !meaning.lexicalLoading);

  const handlePronounce = () => {
    setSpeaking(true);
    pronounceWord(displayWord, meaning.lexical?.audioUrl);
    window.setTimeout(() => setSpeaking(false), 700);
  };

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-[1.35rem] leading-tight font-semibold text-[var(--lr-ink)] capitalize break-words">
              {displayWord}
            </h3>
            <button
              type="button"
              onClick={handlePronounce}
              aria-label={`Pronounce ${displayWord}`}
              className={`p-1.5 rounded-lg transition-colors ${
                speaking
                  ? 'bg-[var(--lr-accent-soft)] text-[var(--lr-accent)]'
                  : 'text-[var(--lr-ink-secondary)] hover:text-[var(--lr-accent)] hover:bg-[var(--lr-surface-muted)]'
              }`}
            >
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          {phonetic && (
            <p className="font-mono-code text-xs text-[var(--lr-ink-muted)] mt-1">{phonetic}</p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close meaning popover"
          className="p-1.5 -mr-1 -mt-0.5 rounded-lg text-[var(--lr-ink-muted)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Contextual Meaning Block */}
      {showContextCard && (
        <div className="mt-4 p-3.5 rounded-xl bg-[var(--lr-accent-soft)] border border-[var(--lr-border)]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[var(--lr-accent)] mb-1.5">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>In this sentence</span>
          </div>

          {meaning.contextLoading ? (
            <div className="space-y-2 py-0.5" aria-label="Loading meaning">
              <div className="h-3.5 w-full rounded bg-[var(--lr-border)] animate-pulse" />
              <div className="h-3.5 w-4/5 rounded bg-[var(--lr-border)] animate-pulse" />
            </div>
          ) : meaning.context ? (
            <div className="space-y-2">
              <p className="text-[13.5px] text-[var(--lr-ink)] leading-relaxed">
                {meaning.context.contextMeaning}
              </p>
              {(meaning.context.simpleSynonym ||
                (meaning.context.translation && targetLanguage !== 'Off')) && (
                <div className="pt-1.5 border-t border-[var(--lr-border)] flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--lr-ink-secondary)]">
                  {meaning.context.simpleSynonym && (
                    <span>
                      Simpler:{' '}
                      <strong className="font-medium text-[var(--lr-ink)]">
                        {meaning.context.simpleSynonym}
                      </strong>
                    </span>
                  )}
                  {meaning.context.translation && targetLanguage !== 'Off' && (
                    <>
                      {meaning.context.simpleSynonym && <span aria-hidden="true">·</span>}
                      <span>
                        {targetLanguage}:{' '}
                        <strong className="font-medium text-[var(--lr-ink)]">
                          {meaning.context.translation}
                        </strong>
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[var(--lr-ink-muted)]">
              {meaning.contextError || 'Contextual explanation is temporarily unavailable.'}
            </p>
          )}
        </div>
      )}

      {/* Dictionary Definitions */}
      <div className="mt-4 space-y-3.5">
        {meaning.lexicalLoading ? (
          <div className="space-y-2">
            <div className="h-3 w-16 rounded bg-[var(--lr-surface-muted)] animate-pulse" />
            <div className="h-3.5 w-full rounded bg-[var(--lr-surface-muted)] animate-pulse" />
          </div>
        ) : hasLexical && meaning.lexical ? (
          meaning.lexical.meanings.map((m, idx) => (
            <div
              key={`${m.partOfSpeech}-${idx}`}
              className={idx > 0 ? 'pt-3 border-t border-[var(--lr-border)] space-y-1.5' : 'space-y-1.5'}
            >
              <p className="font-display text-xs italic font-medium text-[var(--lr-ink-muted)]">
                {m.partOfSpeech}
              </p>
              <ol className="space-y-1.5 text-[13.5px] text-[var(--lr-ink)] leading-relaxed pl-4 list-decimal marker:text-[var(--lr-ink-muted)]">
                {m.definitions.map((d, dIdx) => (
                  <li key={dIdx} className="pl-1">
                    {d.definition}
                  </li>
                ))}
              </ol>
              {m.synonyms.length > 0 && (
                <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className="text-[var(--lr-ink-muted)]">Similar:</span>
                  {m.synonyms.map((syn) => (
                    <button
                      key={syn}
                      type="button"
                      onClick={() => onLookupSynonym(syn)}
                      className="text-[var(--lr-accent)] hover:underline underline-offset-3 font-medium"
                    >
                      {syn}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))
        ) : (
          !meaning.context && (
            <p className="text-xs text-[var(--lr-ink-muted)]">
              No dictionary entry found for this word.
            </p>
          )
        )}
      </div>
    </>
  );
};

const PhraseMeaningContent: React.FC<{
  meaning: Extract<ActiveMeaningState, { kind: 'phrase' }>;
  targetLanguage: string;
  onClose: () => void;
  onTranslatePhrase: () => void;
}> = ({ meaning, targetLanguage, onClose, onTranslatePhrase }) => {
  const hasFallbackWords = Boolean(meaning.fallbackWords && meaning.fallbackWords.length > 0);

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[var(--lr-accent)]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{meaning.translatedOnly ? 'Translation' : 'Highlighted Meaning'}</span>
          </div>
          <p className="mt-1.5 text-xs italic reader-font-lora text-[var(--lr-ink-secondary)] line-clamp-2">
            “{meaning.phrase}”
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close meaning popover"
          className="p-1.5 -mr-1 -mt-0.5 rounded-lg text-[var(--lr-ink-muted)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 pt-3.5 border-t border-[var(--lr-border)]">
        {meaning.loading ? (
          <div className="flex items-center gap-2.5 py-3 text-xs text-[var(--lr-ink-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--lr-accent)]" aria-hidden="true" />
            <span>Finding meaning…</span>
          </div>
        ) : meaning.result ? (
          <div className="space-y-3">
            <p className="text-[13.5px] text-[var(--lr-ink)] leading-relaxed">
              {meaning.result.meaning}
            </p>

            {meaning.result.simpleSummary && (
              <p className="text-xs text-[var(--lr-ink-secondary)] pt-2.5 border-t border-[var(--lr-border)] leading-relaxed">
                <strong className="font-medium text-[var(--lr-ink)]">In short:</strong>{' '}
                {meaning.result.simpleSummary}
              </p>
            )}

            {meaning.result.translation && targetLanguage !== 'Off' && (
              <div className="p-3 rounded-xl bg-[var(--lr-accent-soft)] border border-[var(--lr-border)] text-xs text-[var(--lr-ink)] leading-relaxed">
                <span className="font-semibold text-[var(--lr-accent)] mr-1.5">
                  {targetLanguage}:
                </span>
                <span>{meaning.result.translation}</span>
              </div>
            )}

            {!meaning.translatedOnly && targetLanguage === 'Off' && (
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={onTranslatePhrase}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors"
                >
                  <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Translate to Spanish</span>
                </button>
              </div>
            )}
          </div>
        ) : hasFallbackWords && meaning.fallbackWords ? (
          <div className="space-y-3">
            <p className="text-xs text-[var(--lr-ink-muted)]">
              Key word definitions in your highlight:
            </p>
            <div className="space-y-2.5">
              {meaning.fallbackWords.map(({ word, entry }) => {
                const firstMeaning = entry.meanings[0];
                const firstDef = firstMeaning?.definitions[0]?.definition;
                return (
                  <div
                    key={word}
                    className="pb-2.5 border-b border-[var(--lr-border)] last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-baseline gap-2">
                      <span className="font-display text-sm font-semibold text-[var(--lr-ink)] capitalize">
                        {entry.word || word}
                      </span>
                      {firstMeaning?.partOfSpeech && (
                        <span className="font-display text-xs italic text-[var(--lr-ink-muted)]">
                          {firstMeaning.partOfSpeech}
                        </span>
                      )}
                    </div>
                    {firstDef && (
                      <p className="mt-0.5 text-[13.5px] text-[var(--lr-ink)] leading-snug">
                        {firstDef}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : meaning.error ? (
          <p className="text-xs text-[var(--lr-ink-secondary)] py-2">{meaning.error}</p>
        ) : null}
      </div>
    </>
  );
};
