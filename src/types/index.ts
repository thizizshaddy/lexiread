export type ReaderTheme = 'light' | 'sepia' | 'dark';

export type BookFormat = 'pdf' | 'epub' | 'txt' | 'md' | 'sample';

export type MasteryRating = 'again' | 'good' | 'mastered';

export interface Chapter {
  id: string;
  index: number;
  title: string;
  html: string;
  plainText: string;
  wordCount: number;
  pageNumber?: number;
}

export interface BookRecord {
  id: string;
  title: string;
  author: string;
  subtitle?: string;
  format: BookFormat;
  coverUrl?: string;
  description?: string;
  addedAt: number;
  chapters: Chapter[];
  totalWords: number;
  pdfData?: ArrayBuffer;
  isSample?: boolean;
}

export interface BookSummary {
  id: string;
  title: string;
  author: string;
  subtitle?: string;
  format: BookFormat;
  coverUrl?: string;
  description?: string;
  addedAt: number;
  chapterCount: number;
  totalWords: number;
  isSample?: boolean;
}

export interface ReadingProgress {
  bookId: string;
  chapterIndex: number;
  scrollRatio: number;
  overallPercent: number;
  pdfViewMode?: 'reflow' | 'original';
  lastReadAt: number;
}

export interface LexicalMeaning {
  partOfSpeech: string;
  definitions: {
    definition: string;
    example?: string;
  }[];
  synonyms: string[];
}

export interface LexicalEntry {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  meanings: LexicalMeaning[];
}

export interface ContextInsight {
  contextMeaning: string;
  simpleSynonym: string;
  exampleSentence: string;
  translation: string;
  etymologyNote: string;
}

export interface PhraseMeaningResult {
  meaning: string;
  simpleSummary: string;
  translation: string;
}

export interface ReaderSettings {
  theme: ReaderTheme;
  fontFamily: 'lora' | 'inter';
  fontSize: number;
  targetLanguage: string;
  customLanguage: string;
}

export interface VocabEntry {
  id: string;
  word: string;
  phonetic?: string;
  definition: string;
  contextMeaning?: string;
  sourceSentence: string;
  bookId: string;
  bookTitle: string;
  translation?: string;
  createdAt: number;
  mastery: 'new' | 'learning' | 'mastered';
  intervalDays: number;
  nextReviewAt: number;
  reviewCount: number;
  lastReviewedAt?: number;
}

export interface PassageHighlight {
  id: string;
  bookId: string;
  chapterIndex: number;
  text: string;
  meaning: string;
  simpleSummary?: string;
  translation?: string;
  createdAt: number;
}
