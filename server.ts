import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MODEL_FLASH = 'gemini-4-hydrogen';
const MODEL_FALLBACK = 'gemini-3.5-flash-lite';
let flashCooldownUntil = 0;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isRetryableQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE')
  );
}

async function generateJsonWithFallback(
  ai: GoogleGenAI,
  contents: string,
  responseSchema: Record<string, unknown>
): Promise<string> {
  if (Date.now() >= flashCooldownUntil) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_FLASH,
        contents,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema,
        },
      });
      return (response.text ?? '{}').trim();
    } catch (err) {
      if (!isRetryableQuotaError(err)) {
        throw err;
      }
      flashCooldownUntil = Date.now() + 5 * 60_000;
    }
  }

  const fallbackResponse = await ai.models.generateContent({
    model: MODEL_FALLBACK,
    contents,
    config: {
      responseMimeType: 'application/json',
      responseSchema,
    },
  });
  return (fallbackResponse.text ?? '{}').trim();
}

function handleGeminiError(res: Response, err: unknown) {
  const message = err instanceof Error ? err.message : '';
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
    res.status(200).json({
      unavailable: true,
      code: 'RATE_LIMITED',
      error: 'AI explanation is temporarily busy. Showing dictionary definitions instead.',
    });
    return;
  }
  if (
    message.includes('401') ||
    message.includes('403') ||
    message.includes('UNAUTHENTICATED') ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('API_KEY_INVALID')
  ) {
    res.status(200).json({
      unavailable: true,
      code: 'UNAVAILABLE',
      error: 'AI explanation is currently unavailable.',
    });
    return;
  }
  res.status(200).json({
    unavailable: true,
    code: 'ERROR',
    error: 'Could not load AI explanation right now.',
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(getAiClient()) });
  });

  // Contextual meaning for a clicked or highlighted single word
  app.post('/api/gemini/word-context', async (req: Request, res: Response) => {
    const word = typeof req.body?.word === 'string' ? req.body.word.trim().slice(0, 80) : '';
    const sentence = typeof req.body?.sentence === 'string' ? req.body.sentence.trim().slice(0, 1200) : '';
    const bookTitle = typeof req.body?.bookTitle === 'string' ? req.body.bookTitle.trim().slice(0, 200) : '';
    const targetLanguage = typeof req.body?.targetLanguage === 'string' ? req.body.targetLanguage.trim().slice(0, 60) : 'Off';

    if (!word) {
      res.status(400).json({ error: 'Word is required.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(200).json({ unavailable: true, code: 'UNAVAILABLE', error: 'AI explanation is not configured on this server.' });
      return;
    }

    try {
      const translateInstruction =
        targetLanguage && targetLanguage !== 'Off'
          ? `Provide a natural 1-line translation of "${word}" (as used in this sentence) into ${targetLanguage} in the "translation" field.`
          : `Leave the "translation" field as an empty string "".`;

      const prompt = [
        `Explain the word "${word}" in this exact reading context.`,
        bookTitle ? `Document: "${bookTitle}"` : '',
        sentence ? `Sentence: "${sentence}"` : '',
        `- "contextMeaning": 1 clear, plain-English sentence explaining exactly what "${word}" means here.`,
        `- "simpleSynonym": 1 to 3 simple everyday words that could replace "${word}" here.`,
        `- "exampleSentence": 1 short, natural example sentence using this meaning.`,
        `- "etymologyNote": 1 brief phrase (under 15 words) on origin or nuance, or empty string if trivial.`,
        translateInstruction,
      ]
        .filter(Boolean)
        .join('\n');

      const rawText = await generateJsonWithFallback(ai, prompt, {
        type: Type.OBJECT,
        properties: {
          contextMeaning: { type: Type.STRING },
          simpleSynonym: { type: Type.STRING },
          exampleSentence: { type: Type.STRING },
          translation: { type: Type.STRING },
          etymologyNote: { type: Type.STRING },
        },
        required: ['contextMeaning', 'simpleSynonym', 'exampleSentence', 'translation', 'etymologyNote'],
      });

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  // Meaning / simplification / translation for a highlighted multi-word phrase or sentence
  app.post('/api/gemini/passage', async (req: Request, res: Response) => {
    const mode =
      req.body?.mode === 'translate'
        ? 'translate'
        : req.body?.mode === 'simplify'
          ? 'simplify'
          : 'explain';
    const passage = typeof req.body?.passage === 'string' ? req.body.passage.trim().slice(0, 3500) : '';
    const targetLanguage = typeof req.body?.targetLanguage === 'string' ? req.body.targetLanguage.trim().slice(0, 60) : 'Off';
    const bookTitle = typeof req.body?.bookTitle === 'string' ? req.body.bookTitle.trim().slice(0, 200) : '';

    if (!passage) {
      res.status(400).json({ error: 'Selected text is required.' });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(200).json({ unavailable: true, code: 'UNAVAILABLE', error: 'AI explanation is not configured on this server.' });
      return;
    }

    try {
      const translateLine =
        targetLanguage && targetLanguage !== 'Off'
          ? `Also include a smooth translation into ${targetLanguage} inside "translation".`
          : `Leave "translation" as an empty string "".`;

      const prompt =
        mode === 'translate'
          ? `Translate this highlighted text smoothly into ${targetLanguage && targetLanguage !== 'Off' ? targetLanguage : 'Spanish'}. Put the translation in "meaning", leave "translation" empty, and put 1 brief phrasing note (if helpful) in "simpleSummary".\n\nText:\n"${passage}"`
          : mode === 'simplify'
            ? [
                `Rewrite and simplify this highlighted phrase or passage into very easy, everyday English (like explaining it clearly to a bright 12-year-old).`,
                bookTitle ? `Document: "${bookTitle}"` : '',
                `Highlighted text: "${passage}"`,
                `- "meaning": 1 to 2 ultra-simple, jargon-free sentences expressing the exact idea.`,
                `- "simpleSummary": 1 tiny takeaway (under 10 words).`,
                translateLine,
              ]
                .filter(Boolean)
                .join('\n')
            : [
                `Explain the meaning of this highlighted phrase or passage in clear, simple English.`,
                bookTitle ? `Document: "${bookTitle}"` : '',
                `Highlighted text: "${passage}"`,
                `- "meaning": 1 to 3 clear sentences explaining what this phrase/passage means in plain English.`,
                `- "simpleSummary": 1 short plain-English takeaway (under 15 words).`,
                translateLine,
              ]
                .filter(Boolean)
                .join('\n');

      const rawText = await generateJsonWithFallback(ai, prompt, {
        type: Type.OBJECT,
        properties: {
          meaning: { type: Type.STRING },
          simpleSummary: { type: Type.STRING },
          translation: { type: Type.STRING },
        },
        required: ['meaning', 'simpleSummary', 'translation'],
      });

      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LexiRead server running on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start LexiRead server:', err);
  process.exit(1);
});
