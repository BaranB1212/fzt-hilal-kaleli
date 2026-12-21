// Vercel Serverless Function: 100% Fixed Single-Voice Turkish Neural TTS (/api/tts?v=4)
// Strictly locked to ONE warm, calm female physiotherapist voice: Google Gemini TTS ("Kore").
// ZERO fallback to robotic or different voices (translate_tts completely removed).

const ttsCache = new Map<string, { buf: Buffer; type: string }>();
const rateMap = new Map<string, { count: number; windowStart: number }>();

const FIXED_VOICE = 'Kore';
const GEMINI_TTS_ATTEMPTS: { model: string; delayMs: number }[] = [
  { model: 'gemini-3.8-flash-tts', delayMs: 0 },
  { model: 'gemini-3.1-flash-tts-preview', delayMs: 0 },
  { model: 'gemini-3.8-flash-lite-tts', delayMs: 0 },
  { model: 'gemini-2.5-flash-preview-tts', delayMs: 0 },
];

function pcmToWav(pcm: Buffer, rate = 24000): Buffer {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write('WAVE', 8);
  h.write('fmt ', 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function sleep(ms: number) {
  if (ms > 0) await new Promise((r) => setTimeout(r, ms));
}

async function geminiKoreTts(
  text: string,
  apiKey: string
): Promise<{ audio: { buf: Buffer; type: string; model: string } | null; statuses: string[] }> {
  const statuses: string[] = [];
  for (const { model, delayMs } of GEMINI_TTS_ATTEMPTS) {
    if (delayMs > 0) await sleep(delayMs);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            // ONLY the exact phrase to speak — Gemini TTS reads contents verbatim
            contents: [{ parts: [{ text }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: FIXED_VOICE },
                },
              },
            },
          }),
        }
      );
      clearTimeout(timer);
      statuses.push(`${model}:${r.status}`);
      if (!r.ok) {
        if (r.status === 429) await sleep(1200);
        continue;
      }
      const j: any = await r.json();
      const part = (j?.candidates?.[0]?.content?.parts || []).find((p: any) => p?.inlineData?.data);
      if (!part) {
        statuses.push(`${model}:noaudio`);
        continue;
      }
      const mime: string = String(part.inlineData.mimeType || '');
      const raw = Buffer.from(part.inlineData.data, 'base64');
      if (raw.length < 100) continue;
      if (mime.includes('wav')) return { audio: { buf: raw, type: 'audio/wav', model }, statuses };
      if (mime.includes('mpeg') || mime.includes('mp3')) return { audio: { buf: raw, type: 'audio/mpeg', model }, statuses };
      const rateMatch = /rate=(\d+)/.exec(mime);
      return { audio: { buf: pcmToWav(raw, rateMatch ? Number(rateMatch[1]) : 24000), type: 'audio/wav', model }, statuses };
    } catch {
      clearTimeout(timer);
      statuses.push(`${model}:err`);
    }
  }
  return { audio: null, statuses };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawText = String(req.method === 'POST' ? req.body?.text || '' : req.query?.text || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 420);

  if (!rawText) {
    return res.status(400).json({ error: 'Text required' });
  }

  const cacheKey = `v4:${FIXED_VOICE}:${rawText}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', cached.type);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.setHeader('X-TTS-Engine', 'gemini-kore');
    return res.status(200).send(cached.buf);
  }

  // Per-IP abuse protection (max 160 new phrases / 10 min)
  const ip = String(req.headers?.['x-forwarded-for'] || 'local').split(',')[0].trim();
  const now = Date.now();
  const cur = rateMap.get(ip) || { count: 0, windowStart: now };
  if (now - cur.windowStart > 10 * 60 * 1000) {
    cur.count = 0;
    cur.windowStart = now;
  }
  cur.count += 1;
  rateMap.set(ip, cur);

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  let lastStatuses: string[] = [];
  if (apiKey && cur.count <= 160) {
    const result = await geminiKoreTts(rawText, apiKey);
    lastStatuses = result.statuses;
    if (result.audio) {
      if (ttsCache.size > 200) {
        const firstKey = ttsCache.keys().next().value;
        if (firstKey) ttsCache.delete(firstKey);
      }
      ttsCache.set(cacheKey, result.audio);
      res.setHeader('Content-Type', result.audio.type);
      res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
      res.setHeader('X-TTS-Engine', 'gemini-kore');
      res.setHeader('X-TTS-Model', result.audio.model);
      return res.status(200).send(result.audio.buf);
    }
  }

  // NEVER fall back to a different or robotic voice!
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-TTS-Engine', 'gemini-kore-unavailable');
  if (lastStatuses.length > 0) {
    res.setHeader('X-TTS-Statuses', lastStatuses.join(',').slice(0, 200));
  }
  return res.status(503).json({ error: 'Kore voice temporarily unavailable' });
}
