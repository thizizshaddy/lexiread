import type {
  BookRecord,
  BookSummary,
  ContextInsight,
  LexicalEntry,
  PassageHighlight,
  ReaderSettings,
  ReadingProgress,
  VocabEntry,
} from '../types';

const DB_NAME = 'lexiread_books_db';
const DB_VERSION = 1;
const BOOKS_STORE = 'books';

const KEYS = {
  SETTINGS: 'lexiread_simple_settings_v1',
  PROGRESS: 'lexiread_progress_v1',
  DICT_CACHE: 'lexiread_dict_cache_v1',
  VOCAB: 'lexiread_vocab_v1',
  HIGHLIGHTS: 'lexiread_highlights_v1',
  SEEDED: 'lexiread_seeded_v1',
};

export const DEFAULT_SETTINGS: ReaderSettings = {
  theme: 'light',
  fontFamily: 'lora',
  fontSize: 19,
  targetLanguage: 'Off',
  customLanguage: '',
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openBooksDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(BOOKS_STORE)) {
        const store = db.createObjectStore(BOOKS_STORE, { keyPath: 'id' });
        store.createIndex('addedAt', 'addedAt', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB.'));
  });
  return dbPromise;
}

export async function saveBookToDb(book: BookRecord): Promise<void> {
  const db = await openBooksDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BOOKS_STORE, 'readwrite');
    tx.objectStore(BOOKS_STORE).put(book);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save file.'));
  });
}

export async function getBookFromDb(id: string): Promise<BookRecord | null> {
  const db = await openBooksDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BOOKS_STORE, 'readonly');
    const req = tx.objectStore(BOOKS_STORE).get(id);
    req.onsuccess = () => resolve((req.result as BookRecord | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to load file.'));
  });
}

export async function deleteBookFromDb(id: string): Promise<void> {
  const db = await openBooksDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BOOKS_STORE, 'readwrite');
    tx.objectStore(BOOKS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete file.'));
  });
}

export async function listBookSummariesFromDb(): Promise<BookSummary[]> {
  const db = await openBooksDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(BOOKS_STORE, 'readonly');
    const req = tx.objectStore(BOOKS_STORE).getAll();
    req.onsuccess = () => {
      const records = (req.result as BookRecord[] | undefined) ?? [];
      const summaries: BookSummary[] = records
        .map((b) => ({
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
        .sort((a, b) => b.addedAt - a.addedAt);
      resolve(summaries);
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list files.'));
  });
}

export async function seedSampleBooksIfNeeded(samples: BookRecord[]): Promise<void> {
  const existing = await listBookSummariesFromDb();
  const existingIds = new Set(existing.map((b) => b.id));
  const alreadySeeded = localStorage.getItem(KEYS.SEEDED) === '1';

  if (!alreadySeeded || existing.length === 0) {
    for (const sample of samples) {
      if (!existingIds.has(sample.id)) {
        await saveBookToDb(sample);
      }
    }
    localStorage.setItem(KEYS.SEEDED, '1');
  }
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    if (key !== KEYS.DICT_CACHE) {
      localStorage.removeItem(KEYS.DICT_CACHE);
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Ignore if still full
      }
    }
  }
}

export function loadSettings(): ReaderSettings {
  return { ...DEFAULT_SETTINGS, ...safeReadJson<Partial<ReaderSettings>>(KEYS.SETTINGS, {}) };
}

export function saveSettings(settings: ReaderSettings): void {
  safeWriteJson(KEYS.SETTINGS, settings);
}

export function loadAllProgress(): Record<string, ReadingProgress> {
  return safeReadJson<Record<string, ReadingProgress>>(KEYS.PROGRESS, {});
}

export function saveBookProgress(progress: ReadingProgress): Record<string, ReadingProgress> {
  const all = loadAllProgress();
  all[progress.bookId] = progress;
  safeWriteJson(KEYS.PROGRESS, all);
  return all;
}

export function loadSavedVocab(): VocabEntry[] {
  return safeReadJson<VocabEntry[]>(KEYS.VOCAB, []);
}

export function saveVocabItem(entry: VocabEntry): VocabEntry[] {
  const list = loadSavedVocab();
  const normalized = entry.word.trim().toLowerCase();
  const existingIdx = list.findIndex(
    (item) => item.word.trim().toLowerCase() === normalized && item.bookId === entry.bookId
  );
  const next =
    existingIdx >= 0
      ? list.map((item, idx) => (idx === existingIdx ? { ...item, ...entry, id: item.id } : item))
      : [entry, ...list];
  safeWriteJson(KEYS.VOCAB, next);
  return next;
}

export function removeVocabItem(id: string): VocabEntry[] {
  const next = loadSavedVocab().filter((item) => item.id !== id);
  safeWriteJson(KEYS.VOCAB, next);
  return next;
}

export function loadHighlights(): PassageHighlight[] {
  return safeReadJson<PassageHighlight[]>(KEYS.HIGHLIGHTS, []);
}

export function saveHighlight(highlight: PassageHighlight): PassageHighlight[] {
  const list = loadHighlights();
  const normalized = highlight.text.replace(/\s+/g, ' ').trim().toLowerCase();
  const existingIdx = list.findIndex(
    (h) =>
      h.bookId === highlight.bookId &&
      h.chapterIndex === highlight.chapterIndex &&
      h.text.replace(/\s+/g, ' ').trim().toLowerCase() === normalized
  );
  const next =
    existingIdx >= 0
      ? list.map((h, idx) => (idx === existingIdx ? { ...h, ...highlight, id: h.id } : h))
      : [highlight, ...list];
  safeWriteJson(KEYS.HIGHLIGHTS, next);
  return next;
}

export function removeHighlight(id: string): PassageHighlight[] {
  const next = loadHighlights().filter((h) => h.id !== id);
  safeWriteJson(KEYS.HIGHLIGHTS, next);
  return next;
}

interface DictCacheRecord {
  lexical?: LexicalEntry | null;
  contextByKey?: Record<string, ContextInsight>;
  cachedAt: number;
}

const MAX_CACHE_WORDS = 120;

export function getCachedLexical(word: string): LexicalEntry | null | undefined {
  const cache = safeReadJson<Record<string, DictCacheRecord>>(KEYS.DICT_CACHE, {});
  const rec = cache[word.toLowerCase()];
  if (!rec) return undefined;
  return rec.lexical;
}

export function setCachedLexical(word: string, lexical: LexicalEntry | null): void {
  const key = word.toLowerCase();
  const cache = safeReadJson<Record<string, DictCacheRecord>>(KEYS.DICT_CACHE, {});
  cache[key] = {
    ...(cache[key] ?? { cachedAt: Date.now() }),
    lexical,
    cachedAt: Date.now(),
  };
  pruneCacheAndSave(cache);
}

export function getCachedContext(word: string, sentenceKey: string): ContextInsight | undefined {
  const cache = safeReadJson<Record<string, DictCacheRecord>>(KEYS.DICT_CACHE, {});
  return cache[word.toLowerCase()]?.contextByKey?.[sentenceKey];
}

export function setCachedContext(word: string, sentenceKey: string, insight: ContextInsight): void {
  const key = word.toLowerCase();
  const cache = safeReadJson<Record<string, DictCacheRecord>>(KEYS.DICT_CACHE, {});
  const existing = cache[key] ?? { cachedAt: Date.now() };
  cache[key] = {
    ...existing,
    contextByKey: {
      ...(existing.contextByKey ?? {}),
      [sentenceKey]: insight,
    },
    cachedAt: Date.now(),
  };
  pruneCacheAndSave(cache);
}

function pruneCacheAndSave(cache: Record<string, DictCacheRecord>) {
  const keys = Object.keys(cache);
  if (keys.length > MAX_CACHE_WORDS) {
    keys
      .sort((a, b) => cache[a].cachedAt - cache[b].cachedAt)
      .slice(0, keys.length - MAX_CACHE_WORDS)
      .forEach((k) => delete cache[k]);
  }
  safeWriteJson(KEYS.DICT_CACHE, cache);
}
