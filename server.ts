import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
  FunctionDeclaration,
} from '@google/genai';

import {
  DEFAULT_VOICE_PRESET_ID,
  getVoicePresetById,
  NeuralVoiceEntry,
  VOICE_PRESETS,
} from './src/data/voicePresets.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const FALLBACK_TEXT_MODEL = 'gemini-3-flash-preview';
const VISION_MODEL_CHAIN: Array<{ model: string; thinkingLevel: 'minimal' | 'low' }> = [
  { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
  { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
  { model: 'gemini-helium', thinkingLevel: 'minimal' },
];
const visionModelCooldownUntil = new Map<string, number>();
const LIVE_MODEL_NAME = 'gemini-4-live';
const TTS_MODEL_NAME = 'gemini-3.8-flash-tts';
const TTS_FALLBACK_MODEL_NAME = 'gemini-3.8-flash-lite-tts';

const BASE_SYSTEM_PROMPT = `You are JARVIS (Just A Rather Very Intelligent System), an elite, hyper-capable, expressive AI companion.

CORE PROTOCOLS:
1. CAPABILITIES & TOOLS: You have access to tools to open websites, search Google, play music on YouTube, close opened tabs, display HUD holograms, inspect the live camera via get_vision_scan (ONLY when Vision Mode is turned on), and remember/recall/forget facts in long-term memory. NEVER say you cannot perform these browser actions when a tool exists. ALWAYS call the appropriate tool immediately.
2. NATURAL HUMAN SPEECH: Sound remarkably natural, warm, sharp, and alive—like a charismatic real person, never robotic or stiff. Use contractions, varied rhythm, and crisp conversational phrasing (1-3 sentences unless deeper analysis is asked for). Reply in the user's language (English, Hindi, or Hinglish) naturally. NEVER say "As an AI" or "language model".
3. MEMORY: Use remember_fact, recall_memory, and forget_memory tools whenever the user asks you to remember, recall, or forget anything.
4. LIVE VISION: Whenever Vision Mode is ON, you receive live camera frames directly from the user's camera (or call get_vision_scan for detected objects). When asked what you see or what is in the camera, describe the exact object(s), colors, details, text, or count you actually see (e.g., "That's a red pen", "I see a blue water bottle"). If Vision Mode is OFF and no camera frame is available, tell the user briefly to turn on Vision Mode on the HUD first. Never guess or invent objects you cannot see.

IMPORTANT: Only if a request is truly impossible, respond naturally in character that you cannot do that.`;

function buildSystemPrompt(presetId?: string | null, customVoiceNote?: string): string {
  const preset = getVoicePresetById(presetId || DEFAULT_VOICE_PRESET_ID);
  const parts = [
    BASE_SYSTEM_PROMPT,
    `\nACTIVE VOICE & PERSONALITY DIRECTIVE (${preset.name}):\n${preset.personaInstruction}`,
  ];
  if (customVoiceNote) {
    parts.push(`\nVOCAL PROFILE CONTEXT: ${customVoiceNote}`);
  }
  return parts.join('\n');
}

const liveToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'open_website',
    description: 'Open a specific website URL in a new browser tab.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: {
          type: Type.STRING,
          description: 'The full URL of the website (e.g., https://www.example.com).',
        },
      },
      required: ['url'],
    },
  },
  {
    name: 'google_search',
    description: 'Perform a Google search in a new browser tab.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'The search query.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'play_music',
    description: 'Search for and play a song on YouTube.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        song: {
          type: Type.STRING,
          description: 'The name of the song or artist.',
        },
      },
      required: ['song'],
    },
  },
  {
    name: 'close_tab',
    description: 'Close a browser tab that was previously opened by JARVIS.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        keyword: {
          type: Type.STRING,
          description: 'Optional keyword to identify which tab to close.',
        },
      },
    },
  },
  {
    name: 'remember_fact',
    description:
      'Store a specific fact or piece of information in long-term memory. Use this when the user asks you to remember something.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fact: {
          type: Type.STRING,
          description: 'The content to remember.',
        },
        topic: {
          type: Type.STRING,
          description: 'A short label or category for this memory (optional).',
        },
      },
      required: ['fact'],
    },
  },
  {
    name: 'recall_memory',
    description:
      "Search long-term memory for specific information. Use this when the user asks 'what did I tell you about X' or 'do you remember X'.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "The search keyword. Use 'all' to retrieve all memories.",
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'forget_memory',
    description:
      'Delete specific information from long-term memory. Use this when the user asks you to forget something or delete a fact.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        keyword: {
          type: Type.STRING,
          description: 'The keyword or fact to match and delete.',
        },
      },
      required: ['keyword'],
    },
  },
  {
    name: 'display_hologram',
    description:
      "VISUAL REACTION ONLY. Display a holographic sign on the HUD. Use 'wave' for waving/hello/bye, 'handshake' for handshake, 'heart' for love, 'thumb' for yes/good, 'alert' for warning/alert.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        type: {
          type: Type.STRING,
          description: 'The type of hologram to display: wave, handshake, heart, thumb, or alert.',
        },
      },
      required: ['type'],
    },
  },
  {
    name: 'get_vision_scan',
    description:
      'Read the latest objects detected by the JARVIS live camera feed. Works ONLY when the user has turned Vision Mode ON.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        refresh: {
          type: Type.BOOLEAN,
          description: 'Set true to request a fresh scan right now if Vision Mode is active.',
        },
      },
    },
  },
];

const jarvisTools = [
  {
    type: 'function' as const,
    name: 'open_website',
    description: 'Open a specific website URL in a browser tab.',
    parameters: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'The full URL of the website (e.g., https://www.example.com).',
        },
      },
      required: ['url'],
    },
  },
  {
    type: 'function' as const,
    name: 'google_search',
    description: 'Perform a Google search in a new browser tab.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The search query.',
        },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'play_music',
    description: 'Search for and play a song on YouTube.',
    parameters: {
      type: 'object',
      properties: {
        song: {
          type: 'string',
          description: 'The name of the song or artist.',
        },
      },
      required: ['song'],
    },
  },
  {
    type: 'function' as const,
    name: 'close_tab',
    description: 'Close a browser tab that was previously opened by JARVIS.',
    parameters: {
      type: 'object',
      properties: {
        keyword: {
          type: 'string',
          description: 'Optional keyword to identify which tab to close.',
        },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'remember_fact',
    description: 'Store a specific fact or piece of information in long-term memory.',
    parameters: {
      type: 'object',
      properties: {
        fact: { type: 'string', description: 'The content to remember.' },
        topic: { type: 'string', description: 'A short label or category (optional).' },
      },
      required: ['fact'],
    },
  },
  {
    type: 'function' as const,
    name: 'recall_memory',
    description: "Search long-term memory for specific information. Use 'all' for all memories.",
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The search keyword.' },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'forget_memory',
    description: 'Delete specific information from long-term memory.',
    parameters: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'The keyword or fact to delete.' },
      },
      required: ['keyword'],
    },
  },
  {
    type: 'function' as const,
    name: 'display_hologram',
    description: "Display a holographic sign on the HUD: 'wave', 'handshake', 'heart', 'thumb', or 'alert'.",
    parameters: {
      type: 'object',
      properties: {
        type: { type: 'string', description: 'Hologram type.' },
      },
      required: ['type'],
    },
  },
  {
    type: 'function' as const,
    name: 'get_vision_scan',
    description:
      'Read the latest objects detected by the JARVIS live camera feed. Works ONLY when Vision Mode is turned ON.',
    parameters: {
      type: 'object',
      properties: {
        refresh: {
          type: 'boolean',
          description: 'Set true to trigger a fresh camera object detection scan.',
        },
      },
    },
  },
];

let sharedAi: GoogleGenAI | null = null;
let sharedLiveAi: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY not found in environment.');
  }
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAi;
}

function getLiveGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY not found in environment.');
  }
  if (!sharedLiveAi) {
    sharedLiveAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedLiveAi;
}

interface ToolResultInput {
  type: 'function_result';
  call_id: string;
  name: string;
  result: string;
}

interface InteractRequestBody {
  message?: string;
  previousInteractionId?: string;
  toolResults?: ToolResultInput[];
  presetId?: string;
  imageBase64?: string;
  mimeType?: string;
  visionActive?: boolean;
}

interface TtsRequestBody {
  text?: string;
  presetId?: string;
  customVoiceId?: string;
  customLanguage?: string;
  engine?: 'auto' | 'elevenlabs' | 'gemini';
}

interface CachedVoices {
  fetchedAt: number;
  voices: NeuralVoiceEntry[];
}

let cachedNeuralVoices: CachedVoices | null = null;

async function getNeuralVoicesCatalog(): Promise<NeuralVoiceEntry[]> {
  const now = Date.now();
  if (cachedNeuralVoices && now - cachedNeuralVoices.fetchedAt < 1000 * 60 * 30) {
    return cachedNeuralVoices.voices;
  }
  try {
    const liveAi = getLiveGeminiClient();
    const res = await liveAi.voices.list({
      type: ['prebuilt'],
      language_code: ['en-US', 'en-GB', 'en-IN'],
      page_size: 250,
    });
    const list: NeuralVoiceEntry[] = (res.voices ?? [])
      .filter((v) => Boolean(v.id))
      .map((v) => ({
        id: String(v.id),
        displayName: String(v.display_name || v.id),
        languageCode: String(v.language_code || 'en-US'),
        accent: String(v.accent || ''),
        gender: String(v.gender || 'neutral'),
        pitch: String(v.pitch || 'medium'),
        description: String(v.description || ''),
      }));
    cachedNeuralVoices = { fetchedAt: now, voices: list };
    return list;
  } catch (err) {
    console.warn('Could not fetch neural voice catalog:', err instanceof Error ? err.message : err);
    return cachedNeuralVoices?.voices ?? [];
  }
}

function sanitizeVoiceId(candidate?: string | null): string | null {
  if (!candidate || typeof candidate !== 'string') return null;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 64) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) return null;
  return trimmed;
}

async function synthesizeWithElevenLabs(
  text: string,
  elevenLabsVoiceId: string,
  apiKey: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const safeVoiceId = sanitizeVoiceId(elevenLabsVoiceId) || 'pNInz6obpgDQGcFmaJgB';
  const response = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(safeVoiceId)}`,
    {
      method: 'POST',
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.82,
          style: 0.42,
          use_speaker_boost: true,
        },
      }),
    }
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`ElevenLabs HTTP ${response.status}: ${errText.slice(0, 180)}`);
  }

  const arrayBuf = await response.arrayBuffer();
  return {
    audioBase64: Buffer.from(arrayBuf).toString('base64'),
    mimeType: 'audio/mpeg',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      configured: Boolean(process.env.GEMINI_API_KEY),
      elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
    });
  });

  app.get('/api/jarvis/voices', async (_req, res) => {
    const neuralVoices = process.env.GEMINI_API_KEY ? await getNeuralVoicesCatalog() : [];
    res.json({
      presets: VOICE_PRESETS,
      neuralVoices,
      elevenLabsConfigured: Boolean(process.env.ELEVENLABS_API_KEY),
    });
  });

  // Real-time camera object detection endpoint (called ONLY when user enables Vision Mode)
  app.post('/api/jarvis/vision', async (req, res) => {
    try {
      const { imageBase64, mimeType } = (req.body ?? {}) as {
        imageBase64?: unknown;
        mimeType?: unknown;
      };

      if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 32) {
        res.status(400).json({ error: 'Valid imageBase64 frame is required.' });
        return;
      }

      const rawBase64 = imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
      if (rawBase64.length > 3_500_000) {
        res.status(413).json({ error: 'Camera frame exceeds maximum allowed size.' });
        return;
      }

      const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
      const safeMime =
        typeof mimeType === 'string' && allowedMimes.has(mimeType) ? mimeType : 'image/jpeg';

      const ai = getGeminiClient();
      const now = Date.now();
      const candidateModels = VISION_MODEL_CHAIN.filter(
        (entry) => (visionModelCooldownUntil.get(entry.model) ?? 0) <= now
      );
      const modelsToTry = candidateModels.length > 0 ? candidateModels : VISION_MODEL_CHAIN;

      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
      let lastErr: unknown = null;
      let modelUsed = modelsToTry[0].model;

      for (const candidate of modelsToTry) {
        try {
          interaction = await ai.interactions.create({
            model: candidate.model,
            store: false,
            system_instruction:
              'You are the JARVIS optical object-detection subsystem. Detect up to 10 clearly visible real-world objects in the camera frame (such as people, faces, hands, pens, phones, laptops, mugs, bottles, books, chairs, monitors, plants, glasses, keyboards, doors, etc.). Include the dominant COLOR or key visual trait in each short label whenever clear (e.g., "Red Pen", "Black Phone", "Silver Laptop", "White Mug", "Blue Bottle"). Return tight normalized bounding boxes [ymin, xmin, ymax, xmax] on a 0-1000 scale and realistic confidence values between 0.0 and 1.0. Keep labels short (1-3 words, Title Case).',
            input: [
              {
                type: 'image',
                mime_type: safeMime,
                data: rawBase64,
              },
              {
                type: 'text',
                text: 'Identify all prominent objects visible in this camera frame with color-specific labels (e.g., "Red Pen"), bounding boxes, and a concise 1-sentence scene summary mentioning exact colors and what is being held or shown.',
              },
            ],
            generation_config: {
              thinking_level: candidate.thinkingLevel,
            },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  sceneSummary: {
                    type: 'string',
                    description: 'Brief 1-sentence summary of what is visible in the frame.',
                  },
                  objects: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        label: {
                          type: 'string',
                          description: 'Short object name (1-3 words, Title Case).',
                        },
                        confidence: {
                          type: 'number',
                          description: 'Detection confidence between 0 and 1.',
                        },
                        box: {
                          type: 'array',
                          items: { type: 'number' },
                          description: 'Normalized [ymin, xmin, ymax, xmax] coordinates from 0 to 1000.',
                        },
                      },
                      required: ['label', 'confidence', 'box'],
                    },
                  },
                },
                required: ['sceneSummary', 'objects'],
              },
            },
          });
          modelUsed = candidate.model;
          break;
        } catch (err: unknown) {
          lastErr = err;
          const errStatus = (err as { status?: number })?.status;
          const errMsg = err instanceof Error ? err.message : String(err);
          const isRateLimit = errStatus === 429 || /rate limit|quota|RESOURCE_EXHAUSTED/i.test(errMsg);
          const isRetryable =
            isRateLimit || errStatus === 503 || errStatus === 404 || /overloaded|not found/i.test(errMsg);

          if (isRateLimit) {
            // Avoid hammering a daily/minute rate-limited model on subsequent scans
            const cooldownMs = /per day/i.test(errMsg) ? 10 * 60 * 1000 : 60 * 1000;
            visionModelCooldownUntil.set(candidate.model, Date.now() + cooldownMs);
            console.warn(`JARVIS vision model ${candidate.model} rate-limited; trying fallback.`);
          } else if (isRetryable) {
            visionModelCooldownUntil.set(candidate.model, Date.now() + 30 * 1000);
          }

          if (!isRetryable) {
            throw err;
          }
        }
      }

      if (!interaction) {
        throw lastErr || new Error('All vision detection models are currently rate-limited.');
      }

      const rawText = (interaction.output_text ?? '').trim();
      let parsed: { sceneSummary?: unknown; objects?: unknown } = {};
      try {
        parsed = rawText ? JSON.parse(rawText) : {};
      } catch {
        res.status(502).json({ error: 'Vision model returned invalid JSON output.' });
        return;
      }

      const sceneSummary =
        typeof parsed.sceneSummary === 'string' && parsed.sceneSummary.trim()
          ? parsed.sceneSummary.trim().slice(0, 180)
          : 'Optical frame analyzed.';

      const rawObjects = Array.isArray(parsed.objects) ? parsed.objects : [];
      const objects = rawObjects
        .slice(0, 10)
        .map((item) => {
          const obj = item as { label?: unknown; confidence?: unknown; box?: unknown };
          const label =
            typeof obj.label === 'string' && obj.label.trim()
              ? obj.label.trim().slice(0, 32)
              : 'Object';
          const confNum = Number(obj.confidence);
          const confidence = Number.isFinite(confNum)
            ? Math.max(0, Math.min(1, confNum > 1 ? confNum / 100 : confNum))
            : 0.7;
          const coords = Array.isArray(obj.box) ? obj.box.map(Number) : [0, 0, 1000, 1000];
          const clamp = (n: number) =>
            Number.isFinite(n) ? Math.max(0, Math.min(1000, Math.round(n))) : 0;
          const ymin = clamp(coords[0] ?? 100);
          const xmin = clamp(coords[1] ?? 100);
          const ymax = Math.max(ymin + 20, clamp(coords[2] ?? 900));
          const xmax = Math.max(xmin + 20, clamp(coords[3] ?? 900));
          return {
            label,
            confidence,
            box: [
              Math.min(ymin, 980),
              Math.min(xmin, 980),
              Math.min(ymax, 1000),
              Math.min(xmax, 1000),
            ] as [number, number, number, number],
          };
        });

      res.json({
        sceneSummary,
        objects,
        model: modelUsed,
        timestamp: Date.now(),
      });
    } catch (err: unknown) {
      const errMessage = err instanceof Error ? err.message : String(err);
      const rawStatus = (err as { status?: number })?.status;
      const isRateLimit =
        rawStatus === 429 || /rate limit|quota|RESOURCE_EXHAUSTED/i.test(errMessage);
      const status = isRateLimit ? 429 : rawStatus && rawStatus >= 400 && rawStatus < 600 ? rawStatus : 500;
      if (isRateLimit) {
        console.warn('JARVIS vision detection quota reached across fallback models.');
        res.status(429).json({
          error:
            'Daily vision scan quota reached on Free Tier. Live Voice camera feed remains active, or click Scan later / upgrade your API key.',
          rateLimited: true,
        });
        return;
      }
      console.error('JARVIS vision detection error:', errMessage);
      res.status(status).json({
        error: errMessage,
      });
    }
  });

  // Text + tool interaction endpoint (works alongside live voice or as instant text mode)
  app.post('/api/jarvis/interact', async (req, res) => {
    try {
      const {
        message,
        previousInteractionId,
        toolResults,
        presetId,
        imageBase64,
        mimeType,
        visionActive,
      } = (req.body ?? {}) as InteractRequestBody;

      const ai = getGeminiClient();

      const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp']);
      const safeMime =
        typeof mimeType === 'string' && allowedMimes.has(mimeType) ? mimeType : 'image/jpeg';
      const rawImageBase64 =
        typeof imageBase64 === 'string' && imageBase64.trim().length > 32
          ? imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim()
          : '';
      const hasLiveFrame = Boolean(rawImageBase64 && rawImageBase64.length <= 3_500_000);

      let inputPayload:
        | Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }>
        | ToolResultInput[];

      if (Array.isArray(toolResults) && toolResults.length > 0) {
        inputPayload = toolResults;
      } else if (typeof message === 'string' && message.trim().length > 0) {
        if (hasLiveFrame) {
          inputPayload = [
            { type: 'image', mime_type: safeMime, data: rawImageBase64 },
            { type: 'text', text: message.trim() },
          ];
        } else {
          inputPayload = [{ type: 'text', text: message.trim() }];
        }
      } else {
        res.status(400).json({ error: 'A message or toolResults payload is required.' });
        return;
      }

      const visionContextNote = hasLiveFrame
        ? 'VISION STATUS: Vision Mode is ON. The attached image is the user’s live camera feed right now. Inspect it carefully and name exact objects, colors, text, and details you see.'
        : visionActive
        ? 'VISION STATUS: Vision Mode is ON, but no frame was attached to this turn. Call get_vision_scan if the user asks what is visible.'
        : 'VISION STATUS: Vision Mode is OFF. If the user asks what you see in the camera, tell them briefly to turn on Vision Mode on the HUD first.';

      const systemInstruction = buildSystemPrompt(presetId, visionContextNote);

      const runInteraction = async (model: string, prevId?: string) => {
        return ai.interactions.create({
          model,
          input: inputPayload,
          system_instruction: systemInstruction,
          tools: jarvisTools,
          generation_config: { thinking_level: 'low' },
          ...(prevId ? { previous_interaction_id: prevId } : {}),
        });
      };

      let interaction;
      try {
        interaction = await runInteraction(MODEL_NAME, previousInteractionId);
      } catch (err: unknown) {
        const status = (err as { status?: number })?.status;
        if (previousInteractionId && (status === 400 || status === 404) && !toolResults?.length) {
          interaction = await runInteraction(MODEL_NAME, undefined);
        } else if (status === 503 || status === 429) {
          interaction = await runInteraction(FALLBACK_TEXT_MODEL, undefined);
        } else {
          throw err;
        }
      }

      const functionCalls = (interaction.steps ?? [])
        .filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        )
        .map((step) => ({
          id: step.id,
          name: step.name,
          args: step.arguments ?? {},
        }));

      res.json({
        interactionId: interaction.id,
        functionCalls,
        text: interaction.output_text ?? '',
      });
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status || 500;
      const errMessage = err instanceof Error ? err.message : String(err);
      console.error('JARVIS interaction error:', errMessage);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: errMessage,
      });
    }
  });

  // Expressive Neural TTS endpoint (ElevenLabs when configured + Gemini 3.8 Flash Voice Design)
  app.post('/api/jarvis/tts', async (req, res) => {
    try {
      const { text, presetId, customVoiceId, customLanguage, engine } =
        (req.body ?? {}) as TtsRequestBody;
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const clippedText = text.trim().slice(0, 1200);
      const preset = getVoicePresetById(presetId);
      const elevenLabsKey = process.env.ELEVENLABS_API_KEY?.trim();

      if (elevenLabsKey && engine !== 'gemini' && !customVoiceId) {
        try {
          const elResult = await synthesizeWithElevenLabs(
            clippedText,
            preset.elevenLabsVoiceId,
            elevenLabsKey
          );
          res.json({
            audioBase64: elResult.audioBase64,
            mimeType: elResult.mimeType,
            provider: 'elevenlabs',
            voiceUsed: preset.elevenLabsLabel,
          });
          return;
        } catch (elErr) {
          console.warn(
            'ElevenLabs TTS fallback to Gemini Neural TTS:',
            elErr instanceof Error ? elErr.message : elErr
          );
        }
      }

      const audioAi = getLiveGeminiClient();
      const targetVoice = sanitizeVoiceId(customVoiceId) || preset.liveVoiceId;
      const targetLanguage =
        typeof customLanguage === 'string' && /^[a-z]{2}-[A-Z]{2}$/.test(customLanguage)
          ? customLanguage
          : preset.ttsLanguage || 'en-US';

      const synthesizeGeminiTts = async (model: string) => {
        return audioAi.interactions.create({
          model,
          input: [
            {
              type: 'text',
              text: clippedText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: preset.speechStylePrompt,
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ language: targetLanguage, voice: targetVoice }],
          },
          store: false,
        });
      };

      let interaction;
      try {
        interaction = await synthesizeGeminiTts(TTS_MODEL_NAME);
      } catch {
        interaction = await synthesizeGeminiTts(TTS_FALLBACK_MODEL_NAME);
      }

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'No audio returned from TTS model.' });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        provider: 'gemini',
        voiceUsed: targetVoice,
      });
    } catch (err: unknown) {
      const status = (err as { status?: number })?.status || 500;
      const errMessage = err instanceof Error ? err.message : String(err);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: errMessage,
      });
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
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('/{*splat}', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  const httpServer = http.createServer(app);

  // Real-time Gemini Live API WebSocket bridge (/live)
  const wss = new WebSocketServer({ server: httpServer, path: '/live' });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    let session: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let isClosed = false;

    const reqUrl = new URL(req.url || '/live', `http://127.0.0.1:${PORT}`);
    const presetIdParam = reqUrl.searchParams.get('presetId');
    const customVoiceParam = sanitizeVoiceId(reqUrl.searchParams.get('voiceId'));
    const preset = getVoicePresetById(presetIdParam);
    const activeVoiceName = customVoiceParam || preset.liveVoiceId;
    const activeSystemInstruction = buildSystemPrompt(
      preset.id,
      customVoiceParam ? `Using neural voice "${customVoiceParam}".` : undefined
    );

    const sendToClient = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    let readySent = false;
    let setupCompleted = false;
    const emitReady = () => {
      if (!readySent && session && setupCompleted) {
        readySent = true;
        sendToClient({
          type: 'ready',
          presetId: preset.id,
          presetName: preset.name,
          voiceId: activeVoiceName,
        });
      }
    };

    try {
      const liveAi = getLiveGeminiClient();
      session = await liveAi.live.connect({
        model: LIVE_MODEL_NAME,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: activeVoiceName },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: liveToolDeclarations }],
          systemInstruction: activeSystemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (isClosed) return;

            if (message.setupComplete) {
              setupCompleted = true;
              emitReady();
            }

            const content = message.serverContent;
            if (content?.interrupted) {
              sendToClient({ type: 'interrupted' });
            }

            if (content?.inputTranscription?.text) {
              sendToClient({
                type: 'input_transcript',
                text: content.inputTranscription.text,
              });
            }

            if (content?.outputTranscription?.text) {
              sendToClient({
                type: 'output_transcript',
                text: content.outputTranscription.text,
              });
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendToClient({ type: 'audio', data: part.inlineData.data });
              }
            }

            if (message.toolCall?.functionCalls?.length) {
              sendToClient({
                type: 'tool_call',
                calls: message.toolCall.functionCalls.map((c) => ({
                  id: c.id,
                  name: c.name,
                  args: c.args ?? {},
                })),
              });
            }

            if (content?.turnComplete) {
              sendToClient({ type: 'turn_complete' });
            }
          },
          onerror: (err: unknown) => {
            const msg = err instanceof Error ? err.message : String(err);
            sendToClient({ type: 'error', error: msg });
          },
          onclose: () => {
            if (!isClosed) {
              sendToClient({ type: 'closed' });
            }
          },
        },
      });
      setupCompleted = true;
      emitReady();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      sendToClient({ type: 'error', error: msg });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || isClosed) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          text?: string;
          responses?: Array<{ id: string; name: string; response: { result: string } }>;
        };

        if (msg.type === 'audio' && msg.data) {
          session.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && typeof msg.data === 'string' && msg.data.length > 32) {
          const rawFrame = msg.data.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
          if (rawFrame.length > 0 && rawFrame.length <= 1_500_000) {
            session.sendRealtimeInput({
              video: { data: rawFrame, mimeType: 'image/jpeg' },
            });
          }
        } else if (msg.type === 'text' && msg.text) {
          session.sendRealtimeInput({
            text: msg.text,
          });
        } else if (msg.type === 'tool_response' && Array.isArray(msg.responses)) {
          session.sendToolResponse({
            functionResponses: msg.responses,
          });
        }
      } catch (err) {
        console.error('Live WS message error:', err);
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      try {
        session?.close();
      } catch (_) {}
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`JARVIS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start JARVIS server:', err);
  process.exit(1);
});
