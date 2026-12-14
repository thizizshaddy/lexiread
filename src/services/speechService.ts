export interface VoiceCandidate {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export interface PronounceOptions {
  audioUrl?: string;
  lang?: string;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (reason: string) => void;
}

const PREFERRED_VOICE_PATTERNS = [
  /google us english/i,
  /samantha/i,
  /microsoft aria/i,
  /microsoft jenny/i,
  /microsoft guy/i,
  /allison/i,
  /ava/i,
  /daniel/i,
  /alex/i,
  /natural/i,
  /enhanced/i,
];

/**
 * Cleans a word or phrase so speech synthesis reads it naturally without
 * speaking stray quotation marks, brackets, or collapsed whitespace.
 */
export function cleanSpeakableText(raw: string): string {
  return raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'“”‘’()[\]{}.,;:!?—–-]+|[\s"'“”‘’()[\]{};:]+$/g, '')
    .trim();
}

/**
 * Selects the clearest available English voice from a browser voice list.
 */
export function pickBestEnglishVoice<T extends VoiceCandidate>(
  voices: readonly T[],
  preferredLang = 'en-US'
): T | null {
  if (!voices || voices.length === 0) return null;

  const targetLang = preferredLang.toLowerCase();
  const baseLang = targetLang.split('-')[0];

  const matchingLang = voices.filter((v) =>
    (v.lang || '').toLowerCase().startsWith(baseLang)
  );
  const pool = matchingLang.length > 0 ? matchingLang : voices;

  let best: T | null = null;
  let bestScore = -1;

  for (const voice of pool) {
    const lang = (voice.lang || '').toLowerCase();
    const name = voice.name || '';
    let score = 0;

    if (lang === targetLang) score += 40;
    else if (lang.startsWith('en-us')) score += 35;
    else if (lang.startsWith('en-gb')) score += 28;
    else if (lang.startsWith(baseLang)) score += 20;

    if (voice.localService) score += 10;
    if (voice.default) score += 5;

    for (let i = 0; i < PREFERRED_VOICE_PATTERNS.length; i++) {
      if (PREFERRED_VOICE_PATTERNS[i].test(name)) {
        score += 30 - i;
        break;
      }
    }

    // Avoid novelty / low-clarity novelty macOS voices
    if (/whisper|zarvox|trinoids|bubbles|boing|cellos|bad news|good news|bells/i.test(name)) {
      score -= 80;
    }

    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return best;
}

/**
 * Normalizes a protocol-relative or http audio URL to https when safe.
 * Skips broken dictionaryapi.dev pronunciation endpoints known to return 403/404.
 */
export function normalizeFallbackAudioUrl(audioUrl?: string): string | null {
  if (!audioUrl) return null;
  const trimmed = audioUrl.trim();
  if (!trimmed) return null;
  const normalized = trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  if (!/^https?:\/\//i.test(normalized)) return null;
  if (/api\.dictionaryapi\.dev\/media\/pronunciations\//i.test(normalized)) {
    return null;
  }
  return normalized;
}

// Module-level speech state so utterances are never garbage-collected mid-playback
// and previous speech is cleanly cancelled without races.
let cachedVoices: SpeechSynthesisVoice[] = [];
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeAudio: HTMLAudioElement | null = null;
let pendingSpeakTimer: number | null = null;
let safetyEndTimer: number | null = null;
let speechGeneration = 0;
let voicesBound = false;

function refreshVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      cachedVoices = list;
    }
    if (!voicesBound && typeof window.speechSynthesis.addEventListener === 'function') {
      voicesBound = true;
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        try {
          const updated = window.speechSynthesis.getVoices();
          if (updated && updated.length > 0) {
            cachedVoices = updated;
          }
        } catch {
          // Ignore voice refresh errors
        }
      });
    }
  } catch {
    // Ignore restricted environments
  }
  return cachedVoices;
}

// Eagerly warm up voice list on module load in browser environments
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  refreshVoices();
}

function clearTimers(): void {
  if (pendingSpeakTimer !== null) {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  if (safetyEndTimer !== null) {
    window.clearTimeout(safetyEndTimer);
    safetyEndTimer = null;
  }
}

export function stopPronunciation(): void {
  speechGeneration += 1;
  clearTimers();

  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore audio stop errors
    }
    activeAudio = null;
  }

  activeUtterance = null;

  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
    } catch {
      // Ignore cancel errors
    }
  }
}

/**
 * Pronounces a word or phrase aloud reliably across Chrome, Safari, Edge, Firefox,
 * and mobile browsers.
 *
 * Uses Web Speech API synchronously inside the click gesture (avoiding broken
 * third-party MP3 404s that expire user-gesture activation), fixes Chrome's
 * cancel()+speak() race and paused-queue bugs, and keeps a strong reference to
 * the active utterance so it is never garbage-collected mid-word.
 */
export function pronounceWord(
  rawText: string,
  optionsOrAudioUrl?: string | PronounceOptions
): boolean {
  const options: PronounceOptions =
    typeof optionsOrAudioUrl === 'string'
      ? { audioUrl: optionsOrAudioUrl }
      : optionsOrAudioUrl || {};

  const text = cleanSpeakableText(rawText);
  if (!text) {
    options.onEnd?.();
    return false;
  }

  const hasWebSpeech =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined';

  if (hasWebSpeech) {
    const synth = window.speechSynthesis;
    const gen = ++speechGeneration;
    clearTimers();

    if (activeAudio) {
      try {
        activeAudio.pause();
      } catch {
        // Ignore
      }
      activeAudio = null;
    }

    const voices = refreshVoices();
    const targetLang = options.lang || 'en-US';
    const voice = pickBestEnglishVoice(voices, targetLang);

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice?.lang || targetLang;
    if (voice) {
      utterance.voice = voice;
    }
    // Single words sound clearer slightly measured; phrases sound natural at ~0.96
    const wordCount = text.split(/\s+/).length;
    utterance.rate = options.rate ?? (wordCount <= 2 ? 0.92 : 0.96);
    utterance.pitch = 1;
    utterance.volume = 1;

    let finished = false;
    const finish = () => {
      if (finished || gen !== speechGeneration) return;
      finished = true;
      clearTimers();
      activeUtterance = null;
      options.onEnd?.();
    };

    utterance.onstart = () => {
      if (gen !== speechGeneration) return;
      options.onStart?.();
    };

    utterance.onend = () => {
      finish();
    };

    utterance.onerror = (event) => {
      if (gen !== speechGeneration) return;
      const errCode = (event as SpeechSynthesisErrorEvent)?.error;
      if (errCode === 'canceled' || errCode === 'interrupted') {
        finish();
        return;
      }
      finish();
      options.onError?.(errCode || 'Speech playback failed');
    };

    activeUtterance = utterance;
    options.onStart?.();

    const startSpeaking = () => {
      if (gen !== speechGeneration) return;
      try {
        // Chrome can get stuck in a paused synthesis state after tab switches
        if (synth.paused) {
          synth.resume();
        }
        synth.speak(utterance);

        // Safety watchdog in case a browser omits the onend event
        const estimatedMs = Math.min(25000, Math.max(2200, wordCount * 750 + 1800));
        safetyEndTimer = window.setTimeout(() => {
          if (gen === speechGeneration && !synth.speaking && !synth.pending) {
            finish();
          }
        }, estimatedMs);
      } catch {
        finish();
        options.onError?.('Unable to speak aloud in this browser.');
      }
    };

    // Only cancel when actually speaking/pending, with a short defer to dodge
    // Chrome's synchronous cancel()-eats-speak() race condition. When idle, call
    // speak() synchronously inside the click handler so iOS/Safari user-gesture
    // activation is preserved.
    if (synth.speaking || synth.pending) {
      try {
        synth.cancel();
      } catch {
        // Ignore
      }
      pendingSpeakTimer = window.setTimeout(startSpeaking, 45);
    } else {
      startSpeaking();
    }

    return true;
  }

  // Fallback to normalized external audio URL only if Web Speech is unavailable
  const fallbackUrl = normalizeFallbackAudioUrl(options.audioUrl);
  if (fallbackUrl && typeof Audio !== 'undefined') {
    const gen = ++speechGeneration;
    clearTimers();
    const audio = new Audio(fallbackUrl);
    activeAudio = audio;
    options.onStart?.();

    const cleanup = () => {
      if (gen !== speechGeneration) return;
      activeAudio = null;
      options.onEnd?.();
    };

    audio.onended = cleanup;
    audio.onerror = () => {
      cleanup();
      options.onError?.('Audio pronunciation is unavailable.');
    };

    audio.play().catch(() => {
      cleanup();
      options.onError?.('Audio pronunciation was blocked by the browser.');
    });
    return true;
  }

  options.onError?.('Speech playback is not supported in this browser.');
  options.onEnd?.();
  return false;
}
