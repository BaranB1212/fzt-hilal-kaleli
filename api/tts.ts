// Vercel Serverless Function: Natural Human-Like Turkish Voice Coach (/api/tts)
// Primary: Google Gemini native TTS (warm, natural female physiotherapist voice) using server-side GEMINI_API_KEY.
// Fallback: Google Translate TTS. Self-contained (zero relative imports). In-memory LRU cache + per-IP rate limit.

const ttsCache = new Map<string, { buf: Buffer; type: string }>();
const rateMap = new Map<string, { count: number; windowStart: number }>();

const VOICE_STYLE =
  'Sıcak, sakin, güven veren ve motive edici profesyonel bir Türk kadın fizyoterapist gibi, doğal konuşma temposunda ve net Türkçe telaffuzla seslendir. Robotik değil, gerçek bir insan koç gibi konuş:';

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

async function geminiTts(text: string, apiKey: string): Promise<{ buf: Buffer; type: string } | null> {
  const models: { model: string; voice: string }[] = [
    { model: 'gemini-3.8-flash-lite-tts', voice: 'Kore' },
    { model: 'gemini-3.8-flash-tts', voice: 'Kore' },
    { model: 'gemini-2.5-flash-preview-tts', voice: 'Aoede' },
  ];
  for (const { model, voice } of models) {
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
            contents: [{ parts: [{ text: `${VOICE_STYLE} ${text}` }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
            },
          }),
        }
      );
      clearTimeout(timer);
      if (!r.ok) continue;
      const j: any = await r.json();
      const part = (j?.candidates?.[0]?.content?.parts || []).find((p: any) => p?.inlineData?.data);
      if (!part) continue;
      const mime: string = String(part.inlineData.mimeType || '');
      const raw = Buffer.from(part.inlineData.data, 'base64');
      if (mime.includes('wav')) return { buf: raw, type: 'audio/wav' };
      if (mime.includes('mpeg') || mime.includes('mp3')) return { buf: raw, type: 'audio/mpeg' };
      const rateMatch = /rate=(\d+)/.exec(mime);
      return { buf: pcmToWav(raw, rateMatch ? Number(rateMatch[1]) : 24000), type: 'audio/wav' };
    } catch {
      clearTimeout(timer);
    }
  }
  return null;
}

async function translateTts(text: string): Promise<{ buf: Buffer; type: string } | null> {
  try {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=tr&q=${encodeURIComponent(text)}`;
    const upstream = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Referer: 'https://translate.google.com/',
      },
    });
    if (!upstream.ok) return null;
    return { buf: Buffer.from(await upstream.arrayBuffer()), type: 'audio/mpeg' };
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawText = String(req.method === 'POST' ? req.body?.text || '' : req.query?.text || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 180);

  if (!rawText) {
    return res.status(400).json({ error: 'Text required' });
  }

  const cached = ttsCache.get(rawText);
  if (cached) {
    res.setHeader('Content-Type', cached.type);
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    return res.status(200).send(cached.buf);
  }

  // Per-IP abuse protection (max 120 new phrases / 10 min)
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
  let audio: { buf: Buffer; type: string } | null = null;
  if (apiKey && cur.count <= 120) {
    audio = await geminiTts(rawText, apiKey);
  }
  if (!audio) audio = await translateTts(rawText);
  if (!audio) return res.status(502).json({ error: 'TTS failed' });

  if (ttsCache.size > 150) {
    const firstKey = ttsCache.keys().next().value;
    if (firstKey) ttsCache.delete(firstKey);
  }
  ttsCache.set(rawText, audio);
  res.setHeader('Content-Type', audio.type);
  res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
  return res.status(200).send(audio.buf);
}
