import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cleanSpeakableText,
  normalizeFallbackAudioUrl,
  pickBestEnglishVoice,
} from './speechService.ts';

test('cleanSpeakableText strips surrounding quotes and normalizes whitespace', () => {
  assert.equal(cleanSpeakableText('  “ephemeral”  '), 'ephemeral');
  assert.equal(cleanSpeakableText('sunlit\n\tcourtyard;'), 'sunlit courtyard');
  assert.equal(cleanSpeakableText('(architecture)'), 'architecture');
  assert.equal(cleanSpeakableText('   '), '');
});

test('pickBestEnglishVoice prefers high-clarity English voices over novelty or non-English voices', () => {
  const voices = [
    { name: 'Zarvox', lang: 'en-US', localService: true, default: false },
    { name: 'Amelie', lang: 'fr-CA', localService: true, default: false },
    { name: 'Samantha', lang: 'en-US', localService: true, default: false },
    { name: 'Fred', lang: 'en-US', localService: true, default: true },
  ];

  const picked = pickBestEnglishVoice(voices, 'en-US');
  assert.equal(picked?.name, 'Samantha');
});

test('pickBestEnglishVoice falls back gracefully to any en-* voice when en-US is absent', () => {
  const voices = [
    { name: 'Yuna', lang: 'ko-KR', localService: true, default: true },
    { name: 'Daniel', lang: 'en-GB', localService: true, default: false },
  ];

  const picked = pickBestEnglishVoice(voices, 'en-US');
  assert.equal(picked?.name, 'Daniel');
});

test('normalizeFallbackAudioUrl skips broken dictionaryapi.dev MP3 URLs and normalizes protocol-relative URLs', () => {
  assert.equal(
    normalizeFallbackAudioUrl(
      'https://api.dictionaryapi.dev/media/pronunciations/en/ephemeral-us.mp3'
    ),
    null
  );
  assert.equal(
    normalizeFallbackAudioUrl('//example.com/audio/word.mp3'),
    'https://example.com/audio/word.mp3'
  );
  assert.equal(normalizeFallbackAudioUrl(''), null);
});
