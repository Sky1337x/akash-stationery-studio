import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const DEFAULT_PORT = Number(process.env.PORT || 3001);
const DEFAULT_MODEL = process.env.GEMINI_DEFAULT_MODEL || 'gemini-3.1-flash-lite-image';

export function createApp({ distDir = DIST_DIR } = {}) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '25mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasServerApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    defaultModel: DEFAULT_MODEL,
  });
});

app.post('/api/gemini-edit', async (req, res) => {
  try {
    const headerKey = req.header('x-gemini-api-key');
    const bodyKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
    const apiKey = (bodyKey || headerKey || process.env.GEMINI_API_KEY || '').trim();

    if (!apiKey) {
      return res.status(400).json({
        error:
          'No Gemini API key provided. Enter your API key in Settings or configure GEMINI_API_KEY on the server.',
      });
    }

    const { imageBase64, mimeType, prompt, model } = req.body || {};

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Missing imageBase64 payload.' });
    }
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'Missing editing prompt.' });
    }

    const selectedModel = (typeof model === 'string' && model.trim()) || DEFAULT_MODEL;
    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
    const safeMimeType = typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/png';

    const ai = new GoogleGenAI({ apiKey });

    const systemInstruction = [
      'You are an expert studio photo editor for a professional passport and ID photo shop.',
      'Strictly preserve the person’s exact facial identity, facial proportions, skin tone accuracy, expression, eye color, and natural features.',
      'Do not distort or alter the subject’s identity. Apply only the requested photo correction cleanly and photorealistically.',
    ].join(' ');

    const response = await ai.models.generateContent({
      model: selectedModel,
      contents: [
        {
          role: 'user',
          parts: [
            { text: `${systemInstruction}\n\nUser request: ${prompt.trim()}` },
            {
              inlineData: {
                mimeType: safeMimeType,
                data: cleanBase64,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['IMAGE', 'TEXT'],
      },
    });

    const parts = response?.candidates?.[0]?.content?.parts || [];
    let outputImageBase64 = null;
    let outputMimeType = 'image/png';
    const textNotes = [];

    for (const part of parts) {
      if (part?.inlineData?.data) {
        outputImageBase64 = part.inlineData.data;
        outputMimeType = part.inlineData.mimeType || 'image/png';
      } else if (part?.text) {
        textNotes.push(part.text);
      }
    }

    if (!outputImageBase64) {
      const finishReason = response?.candidates?.[0]?.finishReason;
      return res.status(422).json({
        error:
          textNotes.join(' ') ||
          `Gemini did not return an edited image (finishReason: ${finishReason || 'unknown'}). Try a clearer prompt or another Gemini image model.`,
      });
    }

    return res.json({
      imageDataUrl: `data:${outputMimeType};base64,${outputImageBase64}`,
      mimeType: outputMimeType,
      note: textNotes.join('\n').trim(),
      modelUsed: selectedModel,
    });
  } catch (err) {
    console.error('[gemini-edit] error:', err);
    const message = err?.message || 'Gemini image editing request failed.';
    const status = typeof err?.status === 'number' && err.status >= 400 ? err.status : 500;
    return res.status(status).json({ error: message });
  }
});

  // Serve built frontend in production
  if (distDir && fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}

export function startServer({ port = DEFAULT_PORT, host = '0.0.0.0', distDir = DIST_DIR } = {}) {
  const app = createApp({ distDir });
  return new Promise((resolve, reject) => {
    const server = app.listen(port, host, () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({ server, port: boundPort, app });
    });
    server.on('error', (err) => reject(err));
  });
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectRun) {
  startServer({ port: DEFAULT_PORT }).then(({ port }) => {
    console.log(`Akash Stationery Studio server running at http://localhost:${port}`);
  });
}
