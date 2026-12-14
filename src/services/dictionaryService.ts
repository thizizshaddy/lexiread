import type { LexicalEntry, LexicalMeaning } from '../types';
import { getWordLookupCandidates } from '../utils/textUtils';
import { getCachedLexical, setCachedLexical } from './storageService';

interface FreeDictApiResponse {
  word: string;
  phonetic?: string;
  phonetics?: { text?: string; audio?: string }[];
  meanings?: {
    partOfSpeech?: string;
    definitions?: { definition: string; example?: string }[];
    synonyms?: string[];
  }[];
}

export async function lookupLexicalWord(
  rawWord: string,
  signal?: AbortSignal
): Promise<LexicalEntry | null> {
  const candidates = getWordLookupCandidates(rawWord);
  if (candidates.length === 0) return null;

  const primaryKey = candidates[0];
  const cached = getCachedLexical(primaryKey);
  if (cached !== undefined) {
    return cached;
  }

  for (const candidate of candidates) {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    try {
      const response = await fetch(
        `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(candidate)}`,
        { signal }
      );

      if (!response.ok) {
        continue;
      }

      const data = (await response.json()) as FreeDictApiResponse[];
      if (!Array.isArray(data) || data.length === 0) {
        continue;
      }

      const first = data[0];
      const phonetic =
        first.phonetic ||
        first.phonetics?.find((p) => p.text)?.text ||
        '';
      const audioUrl =
        first.phonetics?.find((p) => p.audio && p.audio.length > 0)?.audio ||
        '';

      const meanings: LexicalMeaning[] = (first.meanings ?? []).slice(0, 3).map((m) => ({
        partOfSpeech: m.partOfSpeech || 'word',
        definitions: (m.definitions ?? []).slice(0, 2).map((d) => ({
          definition: d.definition,
          example: d.example,
        })),
        synonyms: Array.from(new Set(m.synonyms ?? [])).slice(0, 6),
      }));

      const entry: LexicalEntry = {
        word: first.word || candidate,
        phonetic,
        audioUrl,
        meanings,
      };

      setCachedLexical(primaryKey, entry);
      return entry;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
      // Network error or offline: continue gracefully
      return null;
    }
  }

  setCachedLexical(primaryKey, null);
  return null;
}

export function pronounceWord(word: string, audioUrl?: string): void {
  if (audioUrl) {
    const audio = new Audio(audioUrl);
    audio.play().catch(() => {
      speakWithWebSpeech(word);
    });
    return;
  }
  speakWithWebSpeech(word);
}

function speakWithWebSpeech(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted environments
  }
}
