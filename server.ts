import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface MusicProfileRequest {
  openedView?: string;
  lightingMood?: string;
  breezeOn?: boolean;
  interaction?: {
    kind?: string;
    title?: string;
    snippet?: string;
    detail?: string;
  };
}

export interface AdaptiveMusicProfile {
  moodLabel: string;
  targetVolume: number;
  lowpassHz: number;
  warmthDb: number;
  echoMix: number;
  playbackRate: number;
  reason: string;
}

const profileCache = new Map<string, AdaptiveMusicProfile>();
const MAX_CACHE_SIZE = 120;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return (min + max) / 2;
  return Math.min(max, Math.max(min, value));
}

function extractGeminiError(err: unknown, fallback: string): {
  status: number;
  message: string;
} {
  const raw = err instanceof Error ? err.message : fallback;
  if (/RESOURCE_EXHAUSTED|quota|429/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini daily free-tier limit reached. You can switch to a billing-enabled key in Settings > Secrets.',
    };
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|not configured/i.test(raw)) {
    return {
      status: 400,
      message:
        'Please check your GEMINI_API_KEY in the Settings > Secrets panel.',
    };
  }
  return {
    status: 500,
    message: raw.length > 180 ? fallback : raw,
  };
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.post('/api/ai/music-profile', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as MusicProfileRequest;
      const openedView = String(body.openedView || 'bouquet').slice(0, 40);
      const lightingMood = String(body.lightingMood || 'morning').slice(0, 30);
      const breezeOn = body.breezeOn !== false;
      const interaction = body.interaction || {};
      const kind = String(interaction.kind || 'view').slice(0, 40);
      const title = String(interaction.title || '').slice(0, 120);
      const snippet = String(interaction.snippet || '').slice(0, 220);
      const detail = String(interaction.detail || '').slice(0, 120);

      const cacheKey = JSON.stringify({
        openedView,
        lightingMood,
        breezeOn,
        kind,
        title,
        snippet,
        detail,
      });

      const cached = profileCache.get(cacheKey);
      if (cached) {
        res.json({ profile: cached, cached: true });
        return;
      }

      const ai = createGeminiClient();

      const promptLines = [
        `Active page / view opened: ${openedView}`,
        `Visual lighting mood: ${lightingMood}`,
        `Gentle breeze animation: ${breezeOn ? 'on' : 'still'}`,
        `Latest opened interaction kind: ${kind}`,
        title ? `Opened item title: "${title}"` : null,
        detail ? `Opened context detail: "${detail}"` : null,
        snippet ? `Opened message/caption excerpt: "${snippet}"` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptLines,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are an acoustic music director dynamically shaping playback of the indie ballad "love." by wave to earth inside a romantic blue-botanical web garden.
Output clean JSON matching the schema to steer real-time Web Audio filters, warmth EQ, ambient echo, playback tempo, and volume based on what the visitor just opened and the current lighting mood:
- envelope (sealed): intimate muffled sound as if heard softly through stationery paper (lowpassHz 1700-2600, targetVolume 0.34-0.46, echoMix 0.05-0.12, playbackRate 0.96-0.98).
- bouquet + morning: open sunlit bloom, clear crystalline highs (lowpassHz 13500-18500, targetVolume 0.65-0.78, warmthDb 0.5-2.0, echoMix 0.06-0.12, playbackRate 1.00-1.02).
- golden lighting: warm nostalgic late-afternoon glow (lowpassHz 6200-9500, warmthDb 2.5-4.5, echoMix 0.12-0.19, playbackRate 0.97-0.99).
- moonlight lighting: dreamy nocturnal shimmer (lowpassHz 3600-5800, warmthDb 1.5-3.2, echoMix 0.20-0.27, playbackRate 0.95-0.97, targetVolume 0.52-0.66).
- little-notes / sticky-notes (or an opened letter/note): warm gentle focus so reading feels peaceful, subtly adapted to the opened note title and excerpt (lowpassHz 4200-7500, targetVolume 0.44-0.58, warmthDb 1.8-3.5).
- cherish-tree (or opened photo/section): nostalgic airy garden breeze (echoMix 0.16-0.25, adjusted by lighting mood and photo caption).
Keep moodLabel to 2-4 plain words and reason to 1 concise warm sentence.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              moodLabel: {
                type: Type.STRING,
                description: '2 to 4 word poetic sound mood label.',
              },
              targetVolume: {
                type: Type.NUMBER,
                description: 'Output volume from 0.28 to 0.88.',
              },
              lowpassHz: {
                type: Type.NUMBER,
                description: 'Low-pass filter cutoff frequency in Hz from 1600 to 18500.',
              },
              warmthDb: {
                type: Type.NUMBER,
                description: 'Warmth low-mid EQ boost/cut in dB from -1.5 to 5.0.',
              },
              echoMix: {
                type: Type.NUMBER,
                description: 'Subtle garden reverb/echo wet level from 0.0 to 0.28.',
              },
              playbackRate: {
                type: Type.NUMBER,
                description: 'Playback speed multiplier from 0.94 to 1.03.',
              },
              reason: {
                type: Type.STRING,
                description: 'One short sentence describing how the song was shaped.',
              },
            },
            required: [
              'moodLabel',
              'targetVolume',
              'lowpassHz',
              'warmthDb',
              'echoMix',
              'playbackRate',
              'reason',
            ],
          },
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty music profile.');
      }

      const parsed = JSON.parse(rawText) as Partial<AdaptiveMusicProfile>;
      const profile: AdaptiveMusicProfile = {
        moodLabel: String(parsed.moodLabel || 'Blue Garden Breeze')
          .trim()
          .slice(0, 48),
        targetVolume: clamp(Number(parsed.targetVolume), 0.25, 0.9),
        lowpassHz: clamp(Number(parsed.lowpassHz), 1600, 18500),
        warmthDb: clamp(Number(parsed.warmthDb), -1.5, 5.0),
        echoMix: clamp(Number(parsed.echoMix), 0.0, 0.28),
        playbackRate: clamp(Number(parsed.playbackRate), 0.94, 1.03),
        reason: String(
          parsed.reason || 'Adjusted the song warmth and air for this moment.'
        )
          .trim()
          .slice(0, 180),
      };

      if (profileCache.size >= MAX_CACHE_SIZE) {
        const oldestKey = profileCache.keys().next().value;
        if (oldestKey) profileCache.delete(oldestKey);
      }
      profileCache.set(cacheKey, profile);

      res.json({ profile, cached: false });
    } catch (err) {
      const { status, message } = extractGeminiError(
        err,
        'Unable to tune song with Gemini.'
      );
      console.error('[api/ai/music-profile]', message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/flower-whisper', async (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as {
        flowerName?: string;
        baseNote?: string;
        previousText?: string;
        lightingMood?: string;
        isOpen?: boolean;
      };
      const flowerName = String(body.flowerName || 'Blue Tulip').slice(0, 80);
      const baseNote = String(body.baseNote || '').trim().slice(0, 240);
      const previousText = String(body.previousText || '').trim().slice(0, 240);
      const lightingMood = String(body.lightingMood || 'morning').slice(0, 30);
      const isOpen = body.isOpen !== false;

      if (!baseNote) {
        res.status(400).json({ error: 'baseNote is required.' });
        return;
      }

      const ai = createGeminiClient();

      const prompt = [
        `Flower: ${flowerName}`,
        `State: ${isOpen ? 'blooming open' : 'gently resting'}`,
        `Lighting mood: ${lightingMood}`,
        `Core meaning to preserve faithfully: "${baseNote}"`,
        previousText
          ? `Previously shown wording (choose different words while keeping the exact same meaning): "${previousText}"`
          : null,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Rephrase the short romantic flower note into fresh, natural, heartfelt English words while keeping the exact same emotional meaning and affection for Cherish. Keep it 1 short sentence (10 to 20 words), warm and personal, optionally ending with ♡ or ✿. Avoid clichés or robotic AI phrasing.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              note: {
                type: Type.STRING,
                description:
                  'A freshly worded 1-sentence note preserving the exact meaning of baseNote.',
              },
            },
            required: ['note'],
          },
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty flower note.');
      }
      const parsed = JSON.parse(rawText) as { note?: string };
      const note = String(parsed.note || baseNote).trim().slice(0, 180);
      res.json({ note });
    } catch (err) {
      const { status, message } = extractGeminiError(
        err,
        'Unable to rephrase flower note.'
      );
      console.error('[api/ai/flower-whisper]', message);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`For Cherish server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
