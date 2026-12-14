import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  Layers,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import type { BookRecord, ReaderSettings, ReaderTheme } from '../types';

const THEMES: { id: ReaderTheme; label: string; bg: string; fg: string; subFg: string; border: string }[] = [
  { id: 'light', label: 'Paper', bg: '#f8f6f1', fg: '#181614', subFg: '#524d47', border: 'rgba(24,22,20,0.14)' },
  { id: 'sepia', label: 'Sepia', bg: '#f3ead6', fg: '#35271a', subFg: '#6c543c', border: 'rgba(66,46,24,0.18)' },
  { id: 'dark', label: 'Night', bg: '#181614', fg: '#f4f2ec', subFg: '#a8a39b', border: 'rgba(255,255,255,0.14)' },
];

const LANGUAGE_OPTIONS: { value: string; label: string }[] = [
  { value: 'Off', label: 'Off' },
  { value: 'Hindi', label: 'Hindi (हिन्दी)' },
  { value: 'Urdu', label: 'Urdu (اردو)' },
  { value: 'Bengali', label: 'Bengali (বাংলা)' },
  { value: 'Spanish', label: 'Spanish (Español)' },
  { value: 'French', label: 'French (Français)' },
  { value: 'Arabic', label: 'Arabic (العربية)' },
  { value: 'German', label: 'German (Deutsch)' },
  { value: 'Japanese', label: 'Japanese (日本語)' },
  { value: 'Custom', label: 'Custom…' },
];

interface SimpleHeaderProps {
  activeBook: BookRecord | null;
  chapterIndex: number;
  scrollProgress: number;
  pdfViewMode: 'reflow' | 'original';
  settings: ReaderSettings;
  librarySearch: string;
  savedVocabCount: number;
  onLibrarySearchChange: (q: string) => void;
  onOpenVocabDrawer: () => void;
  onBackHome: () => void;
  onChangeChapter: (index: number) => void;
  onChangePdfViewMode: (mode: 'reflow' | 'original') => void;
  onUpdateSettings: (patch: Partial<ReaderSettings>) => void;
}

export const SimpleHeader: React.FC<SimpleHeaderProps> = ({
  activeBook,
  chapterIndex,
  scrollProgress,
  pdfViewMode,
  settings,
  librarySearch,
  savedVocabCount,
  onLibrarySearchChange,
  onOpenVocabDrawer,
  onBackHome,
  onChangeChapter,
  onChangePdfViewMode,
  onUpdateSettings,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const appearanceMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (appearanceMenuRef.current?.contains(target)) return;
      // Allow interacting with MeaningPopover while Reading Style stays open (dual floating popovers)
      if (target?.closest('[data-testid="meaning-popover"]')) return;
      setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  const presetValues = LANGUAGE_OPTIONS.slice(0, -1).map((l) => l.value);
  const isCustomLang = !presetValues.includes(settings.targetLanguage);
  const langSelectValue = isCustomLang ? 'Custom' : settings.targetLanguage;
  const isPdfWithBinary = activeBook?.format === 'pdf' && Boolean(activeBook.pdfData);
  const activeChapter = activeBook?.chapters[chapterIndex];
  const isSans = settings.fontFamily === 'inter';

  return (
    <header className="sticky top-0 z-30 h-15 bg-[var(--lr-chrome-bg)] backdrop-blur-md border-b border-[var(--lr-border)]">
      <div className="h-full max-w-5xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left Zone: Brand on Home, or Navigation Breadcrumb in Reader */}
        <div className="flex items-center gap-3 min-w-0">
          {activeBook ? (
            <>
              <button
                type="button"
                onClick={onBackHome}
                className="inline-flex items-center gap-1.5 h-9 px-2.5 -ml-2 rounded-lg text-sm font-medium text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)]/70 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lr-accent)]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Library</span>
              </button>

              <span aria-hidden="true" className="text-[var(--lr-border-strong)] select-none">
                /
              </span>

              <span className="font-display text-sm sm:text-base font-medium text-[var(--lr-ink)] truncate max-w-[140px] sm:max-w-[230px]">
                {activeBook.title}
              </span>

              {activeBook.chapters.length > 1 && (
                <div className="relative hidden md:block">
                  <button
                    type="button"
                    onClick={() => {
                      setChaptersOpen((v) => !v);
                      setMenuOpen(false);
                    }}
                    aria-label="Jump to page or section"
                    aria-expanded={chaptersOpen}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] bg-[var(--lr-surface-muted)]/60 hover:bg-[var(--lr-surface-muted)] border border-[var(--lr-border)] transition-colors max-w-[185px]"
                  >
                    <span className="truncate">
                      {activeChapter?.title ||
                        `${activeBook.format === 'pdf' ? 'Page' : 'Section'} ${chapterIndex + 1}`}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                  </button>

                  {chaptersOpen && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setChaptersOpen(false)}
                        aria-hidden="true"
                      />
                      <div
                        role="menu"
                        aria-label="Document sections"
                        className="lr-popover-enter absolute left-0 mt-2 z-50 w-64 max-h-80 overflow-y-auto rounded-xl bg-[var(--lr-surface)] border border-[var(--lr-border-strong)] p-1.5"
                        style={{ boxShadow: 'var(--lr-shadow-popover)' }}
                      >
                        {activeBook.chapters.map((ch) => {
                          const current = ch.index === chapterIndex;
                          return (
                            <button
                              key={ch.id}
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                onChangeChapter(ch.index);
                                setChaptersOpen(false);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-xs transition-colors ${
                                current
                                  ? 'bg-[var(--lr-accent-soft)] text-[var(--lr-accent)] font-medium'
                                  : 'text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)]/70'
                              }`}
                            >
                              <span className="truncate">{ch.title}</span>
                              {current && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
              <span className="w-8 h-8 rounded-lg bg-[var(--lr-accent)] text-[var(--lr-accent-fg)] flex items-center justify-center shadow-xs">
                <BookOpen className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="font-display text-xl font-semibold tracking-tight text-[var(--lr-ink)]">
                LexiRead
              </span>
            </div>
          )}
        </div>

        {/* Right Zone */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {/* Home Quick Library Search */}
          {!activeBook && (
            <div className="relative hidden sm:flex items-center">
              <Search
                className="w-3.5 h-3.5 text-[var(--lr-ink-muted)] absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                data-testid="library-search-input"
                value={librarySearch}
                onChange={(e) => onLibrarySearchChange(e.target.value)}
                placeholder="Search library…"
                aria-label="Search library documents"
                className="h-9 w-48 lg:w-56 pl-8.5 pr-7 rounded-lg text-xs bg-[var(--lr-surface)] border border-[var(--lr-border-strong)] text-[var(--lr-ink)] placeholder:text-[var(--lr-ink-muted)] focus:outline-none focus:border-[var(--lr-accent)] transition-colors"
              />
              {librarySearch && (
                <button
                  type="button"
                  onClick={() => onLibrarySearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2 p-0.5 rounded text-[var(--lr-ink-muted)] hover:text-[var(--lr-ink)]"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* PDF View Mode Toggle */}
          {isPdfWithBinary && (
            <div
              role="group"
              aria-label="PDF view mode"
              className="inline-flex items-center rounded-lg p-0.5 bg-[var(--lr-surface-muted)] border border-[var(--lr-border)]"
            >
              <button
                type="button"
                onClick={() => onChangePdfViewMode('reflow')}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  pdfViewMode === 'reflow'
                    ? 'bg-[var(--lr-surface)] text-[var(--lr-ink)] shadow-xs'
                    : 'text-[var(--lr-ink-muted)] hover:text-[var(--lr-ink)]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Text</span>
              </button>
              <button
                type="button"
                onClick={() => onChangePdfViewMode('original')}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  pdfViewMode === 'original'
                    ? 'bg-[var(--lr-surface)] text-[var(--lr-ink)] shadow-xs'
                    : 'text-[var(--lr-ink-muted)] hover:text-[var(--lr-ink)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Original PDF</span>
              </button>
            </div>
          )}

          {/* Reader Saved Vocabulary Drawer Trigger */}
          {activeBook && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                setChaptersOpen(false);
                onOpenVocabDrawer();
              }}
              data-testid="vocab-drawer-trigger"
              aria-label={`Saved vocabulary (${savedVocabCount})`}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-xs font-medium border border-[var(--lr-border-strong)] bg-[var(--lr-surface)] text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lr-accent)]"
            >
              <Bookmark className="w-3.5 h-3.5 text-[var(--lr-accent)]" aria-hidden="true" />
              <span className="hidden sm:inline">Vocab</span>
              <span className="tabular-nums text-[var(--lr-ink-secondary)]">
                {savedVocabCount}
              </span>
            </button>
          )}

          {/* Reading Appearance & Translation Popover */}
          <div ref={appearanceMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setMenuOpen((v) => !v);
                setChaptersOpen(false);
              }}
              data-testid="reading-style-trigger"
              aria-label="Reading settings"
              aria-expanded={menuOpen}
              className={`inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lr-accent)] ${
                menuOpen
                  ? 'border-[var(--lr-accent)] bg-[var(--lr-accent)] text-[var(--lr-accent-fg)] shadow-xs'
                  : 'border-[var(--lr-border-strong)] bg-[var(--lr-surface)] text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)]'
              }`}
            >
              <span className="font-display text-sm leading-none">Aa</span>
              <span className={`hidden sm:inline ${menuOpen ? 'text-[var(--lr-accent-fg)]' : 'text-[var(--lr-ink-secondary)]'}`}>
                Appearance
              </span>
            </button>

            {menuOpen && (
              <div
                role="dialog"
                data-testid="reading-style-popover"
                aria-label="Reading appearance and language"
                className="lr-popover-enter absolute right-0 mt-2.5 z-50 w-[304px] rounded-2xl bg-[var(--lr-surface)] border border-[var(--lr-border-strong)] p-5 space-y-5"
                style={{ boxShadow: 'var(--lr-shadow-popover)' }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-base font-medium text-[var(--lr-ink)]">
                    Reading Style
                  </span>
                  <button
                    type="button"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Close reading options"
                    className="p-1.5 -mr-1 rounded-lg text-[var(--lr-ink-muted)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Full-Bleed Paper Tone Swatches */}
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--lr-ink-muted)] mb-2">
                    Paper Tone
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {THEMES.map((t) => {
                      const active = settings.theme === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onUpdateSettings({ theme: t.id })}
                          style={{
                            backgroundColor: t.bg,
                            borderColor: active ? 'var(--lr-accent)' : t.border,
                          }}
                          className={`flex flex-col items-center justify-center gap-0.5 py-2.5 rounded-[10px] border transition-all ${
                            active ? 'ring-1 ring-[var(--lr-accent)]' : 'hover:opacity-95'
                          }`}
                        >
                          <span
                            className="font-display text-sm font-medium leading-tight"
                            style={{ color: t.fg }}
                          >
                            Aa
                          </span>
                          <span className="text-[11px] font-medium" style={{ color: t.subFg }}>
                            {t.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Typeface */}
                <div>
                  <span className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--lr-ink-muted)] mb-2">
                    Typeface
                  </span>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--lr-surface-muted)] border border-[var(--lr-border)]">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ fontFamily: 'lora' })}
                      className={`py-1.5 rounded-lg text-xs font-medium transition-colors reader-font-lora ${
                        !isSans
                          ? 'bg-[var(--lr-surface)] text-[var(--lr-ink)] shadow-xs'
                          : 'text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)]'
                      }`}
                    >
                      Book Serif
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ fontFamily: 'inter' })}
                      className={`py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        isSans
                          ? 'bg-[var(--lr-surface)] text-[var(--lr-ink)] shadow-xs'
                          : 'text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)]'
                      }`}
                    >
                      Clean Sans
                    </button>
                  </div>
                </div>

                {/* Text Size */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label
                      htmlFor="simple-font-size"
                      className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--lr-ink-muted)]"
                    >
                      Text Size
                    </label>
                    <span className="text-xs font-semibold tabular-nums text-[var(--lr-accent)]">
                      {settings.fontSize}px
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ fontSize: Math.max(15, settings.fontSize - 1) })
                      }
                      aria-label="Decrease text size"
                      className="w-8 h-8 rounded-lg border border-[var(--lr-border)] bg-[var(--lr-bg)] flex items-center justify-center text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors shrink-0"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <input
                      id="simple-font-size"
                      type="range"
                      min={15}
                      max={26}
                      step={1}
                      value={settings.fontSize}
                      onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
                      className="flex-1 accent-[var(--lr-accent)]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ fontSize: Math.min(26, settings.fontSize + 1) })
                      }
                      aria-label="Increase text size"
                      className="w-8 h-8 rounded-lg border border-[var(--lr-border)] bg-[var(--lr-bg)] flex items-center justify-center text-[var(--lr-ink-secondary)] hover:text-[var(--lr-ink)] hover:bg-[var(--lr-surface-muted)] transition-colors shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Optional Translation Language */}
                <div className="pt-1 border-t border-[var(--lr-border)]">
                  <label
                    htmlFor="simple-lang"
                    className="block text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--lr-ink-muted)] mb-2 mt-3"
                  >
                    Also Translate Meanings To
                  </label>
                  <select
                    id="simple-lang"
                    value={langSelectValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'Custom') {
                        onUpdateSettings({
                          targetLanguage: settings.customLanguage.trim() || 'Italian',
                          customLanguage: settings.customLanguage.trim() || 'Italian',
                        });
                      } else {
                        onUpdateSettings({ targetLanguage: val });
                      }
                    }}
                    className="w-full h-9 px-3 text-xs rounded-lg bg-[var(--lr-bg)] border border-[var(--lr-border-strong)] text-[var(--lr-ink)] focus:outline-none focus:border-[var(--lr-accent)]"
                  >
                    {LANGUAGE_OPTIONS.map((lang) => (
                      <option key={lang.value} value={lang.value}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                  {langSelectValue === 'Custom' && (
                    <input
                      type="text"
                      value={settings.customLanguage}
                      onChange={(e) =>
                        onUpdateSettings({
                          customLanguage: e.target.value,
                          targetLanguage: e.target.value.trim() || 'Off',
                        })
                      }
                      placeholder="Type language (e.g. Korean)"
                      aria-label="Custom translation language"
                      className="mt-2 w-full h-9 px-3 text-xs rounded-lg bg-[var(--lr-bg)] border border-[var(--lr-border-strong)] text-[var(--lr-ink)] focus:outline-none focus:border-[var(--lr-accent)]"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Subtle hairline reading progress indicator in Reader view */}
      {activeBook && (
        <div
          aria-hidden="true"
          className="absolute bottom-0 left-0 right-0 h-[2px] bg-transparent overflow-hidden"
        >
          <div
            className="h-full bg-[var(--lr-accent)] transition-transform duration-150 origin-left"
            style={{ transform: `scaleX(${Math.max(0.02, Math.min(1, scrollProgress))})` }}
          />
        </div>
      )}
    </header>
  );
};
