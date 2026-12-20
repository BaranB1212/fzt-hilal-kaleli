import crypto from 'node:crypto';

// Vercel Serverless Function: Secure Gemini AI Proxy (self-contained, zero relative imports!)
// GEMINI_API_KEY lives ONLY in Vercel Environment Variables — NEVER sent to browser!

const aiRateMap = new Map<string, { count: number; windowStart: number }>();

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifySignedToken(token: string, secret: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest('base64url');
    if (!timingSafeEqualStr(sig, expected)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof payload.exp === 'number' && Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Verify signed Admin Bearer token
  const authHeader = String(req.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const sessionSecret = process.env.SESSION_SECRET || process.env.SUPABASE_SECRET_KEY || '';

  if (sessionSecret) {
    const payload = verifySignedToken(token, sessionSecret);
    if (!payload || payload.role !== 'admin') {
      return res.status(401).json({ error: 'Yetkisiz erişim. Lütfen Fzt. Hilal paneline giriş yapın.' });
    }
  }

  // Per-IP abuse protection (max 20 AI analyses per 10 minutes)
  const ip = String(req.headers?.['x-forwarded-for'] || 'local').split(',')[0].trim();
  const now = Date.now();
  const cur = aiRateMap.get(ip) || { count: 0, windowStart: now };
  if (now - cur.windowStart > 10 * 60 * 1000) {
    cur.count = 0;
    cur.windowStart = now;
  }
  if (cur.count >= 20) {
    return res.status(429).json({ error: 'Çok fazla AI isteği yapıldı. Lütfen birkaç dakika bekleyin.' });
  }
  cur.count += 1;
  aiRateMap.set(ip, cur);

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY sunucu ortam değişkeni tanımlı değil.',
      code: 'NO_SERVER_KEY',
    });
  }

  const { prompt, images } = req.body || {};
  if (!prompt || typeof prompt !== 'string' || prompt.length > 45000) {
    return res.status(400).json({ error: 'Geçersiz analiz isteği.' });
  }

  // Multimodal Vision & PDF support for uploaded MR / X-ray / DICOM slices & e-Nabiz PDF reports (up to 10 files)
  const validImages: { mimeType: string; data: string }[] = Array.isArray(images)
    ? images
        .slice(0, 10)
        .filter(
          (img: any) =>
            img &&
            typeof img.mimeType === 'string' &&
            (img.mimeType.startsWith('image/') || img.mimeType === 'application/pdf') &&
            typeof img.data === 'string' &&
            img.data.length > 50 &&
            img.data.length < 3_600_000
        )
        .map((img: any) => ({ mimeType: img.mimeType, data: img.data }))
    : [];

  const parts: any[] = [{ text: prompt }];
  for (const img of validImages) {
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
  }

  const candidateModels = ['gemini-flash-latest', 'gemini-3.5-flash-lite', 'gemini-3.5-flash'];
  for (const model of candidateModels) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 18000);
    try {
      const upstream = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.25, maxOutputTokens: 4096 },
          }),
        }
      );
      clearTimeout(timer);

      if (!upstream.ok) continue;
      const data = await upstream.json();
      const rawText: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleanedText = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleanedText);
      return res.status(200).json({ ok: true, model, visionCount: validImages.length, result: parsed });
    } catch {
      clearTimeout(timer);
      // try next model
    }
  }

  return res.status(502).json({ error: 'Gemini AI servisine ulaşılamadı.' });
}
