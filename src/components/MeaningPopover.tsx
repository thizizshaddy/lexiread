import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Languages,
  Loader2,
  Sparkles,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import type { ContextInsight, LexicalEntry, PhraseMeaningResult } from '../types';
import { pronounceWord, stopPronunciation } from '../services/speechService';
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
      mode: 'explain' | 'simplify' | 'translate';
    };

interface MeaningPopoverProps {
  meaning: ActiveMeaningState | null;
  targetLanguage: string;
  isSaved: boolean;
  onClose: () => void;
  onSaveToVocab: () => void;
  onLookupSynonym: (word: string) => void;
  onSimplifyPhrase: () => void;
  onTranslatePhrase: () => void;
}

export const MeaningPopover: React.FC<MeaningPopoverProps> = ({
  meaning,
  targetLanguage,
  isSaved,
  onClose,
  onSaveToVocab,
  onLookupSynonym,
  onSimplifyPhrase,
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
    { width: 396, height: meaning.kind === 'word' ? 440 : 350 },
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
            ? { boxShadow: '0 -10px 36px rgba(24, 22, 20, 0.16)' }
            : {
                position: 'fixed',
                top: `${pos.top}px`,
                left: `${pos.left}px`,
                width: '396px',
                maxHeight: `${pos.maxHeight}px`,
                boxShadow: 'var(--lr-shadow-popover)',
              }
        }
        className={
          isMobile
            ? 'lr-sheet-enter fixed bottom-0 left-0 right-0 z-50 max-h-[82vh] flex flex-col overflow-hidden rounded-t-[24px] bg-[var(--lr-surface)] border-t border-[var(--lr-border-strong)] pt-3'
            : 'lr-popover-enter z-50 flex flex-col overflow-hidden rounded-2xl bg-[var(--lr-surface)] border border-[var(--lr-border-strong)]'
        }
      >
        {isMobile && (
          <div className="shrink-0 w-10 h-1 rounded-full bg-[var(--lr-border-strong)] mx-auto mb-2.5" aria-hidden="true" />
        )}

        {meaning.kind === 'word' ? (
          <WordMeaningContent
            meaning={meaning}
            targetLanguage={targetLanguage}
            isSaved={isSaved}
            onClose={onClose}
            onSaveToVocab={onSaveToVocab}
            onLookupSynonym={onLookupSynonym}
          />
        ) : (
          <PhraseMeaningContent
            meaning={meaning}
            targetLanguage={targetLanguage}
            isSaved={isSaved}
            onClose={onClose}
            onSaveToVocab={onSaveToVocab}
            onSimplifyPhrase={onSimplifyPhrase}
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
  isSaved: boolean;
  onClose: () => void;
  onSaveToVocab: () => void;
  onLookupSynonym: (word: string) => void;
}> = ({ meaning, targetLanguage, isSaved, onClose, onSaveToVocab, onLookupSynonym }) => {
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);

  const displayWord = meaning.lexical?.word || meaning.word;
  const phonetic = meaning.lexical?.phonetic || '';
  const primaryPos = meaning.lexical?.meanings[0]?.partOfSpeech || '';
  const hasLexical = Boolean(meaning.lexical && meaning.lexical.meanings.length > 0);
  const showContextCard =
    meaning.contextLoading || Boolean(meaning.context) || (!hasLexical && !meaning.lexicalLoading);

  useEffect(() => {
    setSpeaking(false);
    return () => {
      stopPronunciation();
    };
  }, [displayWord]);

  const handlePronounce = () => {
    if (speaking) {
      stopPronunciation();
      setSpeaking(false);
      return;
    }
    pronounceWord(displayWord, {
      audioUrl: meaning.lexical?.audioUrl,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  const handleCopy = async () => {
    const defText =
      meaning.context?.contextMeaning ||
      meaning.lexical?.meanings[0]?.definitions[0]?.definition ||
      '';
    const text = defText ? `${displayWord} — ${defText}` : displayWord;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  return (
    <>
      {/* Fixed Header */}
      <div className="shrink-0 px-5 pt-4 pb-3 border-b border-[var(--lr-border)] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="font-display text-[1.4rem] leading-tight font-semibold text-[var(--lr-ink)] capitalize break-words">
              {displayWord}
            </h3>
            <button
              type="button"
              onClick={handlePronounce}
              data-testid="pronounce-word-btn"
              aria-label={speaking ? `Stop speaking ${displayWord}` : `Pronounce ${displayWord}`}
              aria-pressed={speaking}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                speaking
                  ? 'bg-[var(--lr-accent)] text-[var(--lr-accent-fg)]'
                  : 'bg-[var(--lr-surface-muted)] text-[var(--lr-ink-secondary)] hover:text-[var(--lr-accent)] hover:bg-[var(--lr-accent-soft)]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {(phonetic || primaryPos || (meaning.context?.translation && targetLanguage !== 'Off')) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--lr-ink-muted)]">
              {phonetic && <span className="font-mono-code">{phonetic}</span>}
              {phonetic && primaryPos && <span aria-hidden="true">·</span>}
              {primaryPos && <span className="italic font-display">{primaryPos}</span>}
              {meaning.context?.translation && targetLanguage !== 'Off' && (
                <>
                  {(phonetic || primaryPos) && <span aria-hidden="true">·</span>}
                  <span className="text-[var(--lr-accent)] font-medium">
                    {targetLanguage}: {meaning.context.translation}
                  </span>
                </>
              )}
            </div>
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

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
        {/* Contextual Meaning Block */}
        {showContextCard && (
          <div className="p-3.5 rounded-xl bg-[var(--lr-accent-soft)] border border-[var(--lr-border)]">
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
              {meaning.context.simpleSynonym && (
                <div className="pt-1.5 border-t border-[var(--lr-border)] text-xs text-[var(--lr-ink-secondary)]">
                  Simpler:{' '}
                  <strong className="font-medium text-[var(--lr-ink)]">
                    {meaning.context.simpleSynonym}
                  </strong>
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
        <div className="space-y-3.5">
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
      </div>

      {/* Fixed Action Footer: Save to Vocab + Copy */}
      <div className="shrink-0 px-5 py-3.5 border-t border-[var(--lr-border)] bg-[var(--lr-surface)] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onSaveToVocab}
          data-testid="save-vocab-btn"
          className={`inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
            isSaved
              ? 'bg-[var(--lr-surface-muted)] text-[var(--lr-ink)] border border-[var(--lr-border-strong)]'
              : 'bg-[var(--lr-accent)] text-[var(--lr-accent-fg)] hover:bg-[var(--lr-accent-hover)]'
          }`}
        >
          {isSaved ? (
            <>
              <Check className="w-3.5 h-3.5 text-[var(--lr-accent)]" aria-hidden="true" />
              <span>Saved in Vocab</span>
            </>
          ) : (
            <>
              <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save to Vocab</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-xs font-medium text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors whitespace-nowrap"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[var(--lr-accent)]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
    </>
  );
};

const PhraseMeaningContent: React.FC<{
  meaning: Extract<ActiveMeaningState, { kind: 'phrase' }>;
  targetLanguage: string;
  isSaved: boolean;
  onClose: () => void;
  onSaveToVocab: () => void;
  onSimplifyPhrase: () => void;
  onTranslatePhrase: () => void;
}> = ({
  meaning,
  targetLanguage,
  isSaved,
  onClose,
  onSaveToVocab,
  onSimplifyPhrase,
  onTranslatePhrase,
}) => {
  const [speaking, setSpeaking] = useState(false);
  const hasFallbackWords = Boolean(meaning.fallbackWords && meaning.fallbackWords.length > 0);
  const headingLabel =
    meaning.mode === 'translate'
      ? 'Translation'
      : meaning.mode === 'simplify'
        ? 'Simpler Phrasing'
        : 'Highlighted Meaning';

  useEffect(() => {
    setSpeaking(false);
    return () => {
      stopPronunciation();
    };
  }, [meaning.phrase]);

  const handlePronouncePhrase = () => {
    if (speaking) {
      stopPronunciation();
      setSpeaking(false);
      return;
    }
    pronounceWord(meaning.phrase, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
  };

  return (
    <>
      {/* Fixed Header */}
      <div className="shrink-0 px-5 pt-4 pb-3 border-b border-[var(--lr-border)] flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[var(--lr-accent)]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{headingLabel}</span>
            </div>
            <button
              type="button"
              onClick={handlePronouncePhrase}
              data-testid="pronounce-phrase-btn"
              aria-label={speaking ? 'Stop reading phrase aloud' : 'Read phrase aloud'}
              aria-pressed={speaking}
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-colors ${
                speaking
                  ? 'bg-[var(--lr-accent)] text-[var(--lr-accent-fg)]'
                  : 'bg-[var(--lr-surface-muted)] text-[var(--lr-ink-secondary)] hover:text-[var(--lr-accent)] hover:bg-[var(--lr-accent-soft)]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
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

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
        {meaning.loading ? (
          <div className="flex items-center gap-2.5 py-3 text-xs text-[var(--lr-ink-secondary)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--lr-accent)]" aria-hidden="true" />
            <span>
              {meaning.mode === 'simplify'
                ? 'Simplifying passage…'
                : meaning.mode === 'translate'
                  ? 'Translating…'
                  : 'Finding meaning…'}
            </span>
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

      {/* Fixed Phrase Action Footer: Simpler phrasing + Save highlight + Translate */}
      <div className="shrink-0 px-5 py-3.5 border-t border-[var(--lr-border)] bg-[var(--lr-surface)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {meaning.mode !== 'simplify' && (
            <button
              type="button"
              onClick={onSimplifyPhrase}
              data-testid="simpler-phrasing-btn"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium bg-[var(--lr-surface-muted)] text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-hover)] transition-colors whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
              <span>Simpler phrasing</span>
            </button>
          )}
          <button
            type="button"
            onClick={onSaveToVocab}
            data-testid="save-note-btn"
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              isSaved
                ? 'bg-[var(--lr-accent)] text-[var(--lr-accent-fg)] hover:bg-[var(--lr-accent-hover)]'
                : 'bg-[var(--lr-accent-soft)] text-[var(--lr-accent)] hover:bg-[var(--lr-accent)] hover:text-[var(--lr-accent-fg)]'
            }`}
          >
            {isSaved ? (
              <>
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Highlight saved</span>
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Save highlight</span>
              </>
            )}
          </button>
        </div>

        {meaning.mode !== 'translate' && (
          <button
            type="button"
            onClick={onTranslatePhrase}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors whitespace-nowrap"
          >
            <Languages className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {targetLanguage !== 'Off' ? `Translate (${targetLanguage})` : 'Translate'}
            </span>
          </button>
        )}
      </div>
    </>
  );
};
