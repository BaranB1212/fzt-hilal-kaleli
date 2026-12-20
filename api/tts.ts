// Vercel Serverless Function: Free Natural Turkish Studio Voice Coach (/api/tts)
// Returns natural Turkish female audio/mpeg with in-memory LRU cache (0 TL, zero API keys).

const ttsCache = new Map<string, Buffer>();

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const rawText = String(req.method === 'POST' ? req.body?.text || '' : req.query?.text || '')
    .trim()
    .slice(0, 180);

  if (!rawText) {
    return res.status(400).json({ error: 'Text required' });
  }

  const cached = ttsCache.get(rawText);
  if (cached) {
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).send(cached);
  }

  try {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl=tr&q=${encodeURIComponent(
      rawText
    )}`;
    const upstream = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Referer: 'https://translate.google.com/',
      },
    });
    if (!upstream.ok) {
      return res.status(502).json({ error: 'TTS upstream unavailable' });
    }
    const buf = Buffer.from(await upstream.arrayBuffer());
    if (ttsCache.size > 80) {
      const firstKey = ttsCache.keys().next().value;
      if (firstKey) ttsCache.delete(firstKey);
    }
    ttsCache.set(rawText, buf);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.status(200).send(buf);
  } catch {
    return res.status(502).json({ error: 'TTS failed' });
  }
}
