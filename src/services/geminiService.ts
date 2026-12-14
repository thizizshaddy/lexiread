import type { ContextInsight, PhraseMeaningResult } from '../types';
import { getCachedContext, setCachedContext } from './storageService';

export async function fetchWordContextInsight(params: {
  word: string;
  sentence: string;
  bookTitle?: string;
  targetLanguage?: string;
  signal?: AbortSignal;
}): Promise<ContextInsight> {
  const lang = params.targetLanguage || 'Off';
  const cacheKey = `${lang}::${params.sentence.slice(0, 90)}`;
  const cached = getCachedContext(params.word, cacheKey);
  if (cached) return cached;

  const res = await fetch('/api/gemini/word-context', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      word: params.word,
      sentence: params.sentence,
      bookTitle: params.bookTitle,
      targetLanguage: lang,
    }),
    signal: params.signal,
  });

  const data = await res.json();
  if (!res.ok || data.unavailable) {
    throw new Error(data.error || 'Unable to fetch contextual meaning.');
  }

  const insight: ContextInsight = {
    contextMeaning: data.contextMeaning || '',
    simpleSynonym: data.simpleSynonym || '',
    exampleSentence: data.exampleSentence || '',
    translation: data.translation || '',
    etymologyNote: data.etymologyNote || '',
  };

  setCachedContext(params.word, cacheKey, insight);
  return insight;
}

export async function fetchPhraseMeaning(params: {
  passage: string;
  mode?: 'explain' | 'simplify' | 'translate';
  targetLanguage?: string;
  bookTitle?: string;
  signal?: AbortSignal;
}): Promise<PhraseMeaningResult> {
  const res = await fetch('/api/gemini/passage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      mode: params.mode || 'explain',
      passage: params.passage,
      targetLanguage: params.targetLanguage || 'Off',
      bookTitle: params.bookTitle,
    }),
    signal: params.signal,
  });

  const data = await res.json();
  if (!res.ok || data.unavailable) {
    throw new Error(data.error || 'Unable to explain the selected text.');
  }

  return {
    meaning: data.meaning || '',
    simpleSummary: data.simpleSummary || '',
    translation: data.translation || '',
  };
}
