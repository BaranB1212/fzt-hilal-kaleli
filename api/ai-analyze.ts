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
    const effectiveExp =
      typeof payload.iat === 'number'
        ? Math.max(Number(payload.exp || 0), payload.iat + 14 * 24 * 60 * 60 * 1000)
        : Number(payload.exp || 0);
    if (effectiveExp > 0 && Date.now() > effectiveExp) return null;
    return payload;
  } catch {
    return null;
  }
}

const ALLOWED_MODELS = new Set([
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
]);

function extractJsonObject(rawText: string): any {
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Geçersiz JSON yanıtı');
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  // Lightweight health check for Settings page (never reveals the key itself)
  if (req.method === 'GET') {
    const k = (process.env.GEMINI_API_KEY || '').trim();
    return res.status(200).json({
      ok: true,
      hasServerKey: Boolean(k),
      keyHint: k ? `${k.slice(0, 4)}…${k.slice(-4)}` : '',
      primaryModel: 'gemini-3.5-flash',
    });
  }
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

  const { prompt, images, preferredModel } = req.body || {};
  if (!prompt || typeof prompt !== 'string' || prompt.length > 120000) {
    return res.status(400).json({ error: 'Geçersiz analiz isteği.' });
  }

  // Multimodal Vision & PDF support for uploaded MR / X-ray / DICOM contact-sheets & e-Nabiz PDF reports (up to 16 attachments)
  const validImages: { name: string; label?: string; mimeType: string; data: string }[] = Array.isArray(images)
    ? images
        .slice(0, 16)
        .filter(
          (img: any) =>
            img &&
            typeof img.mimeType === 'string' &&
            (img.mimeType.startsWith('image/') || img.mimeType === 'application/pdf') &&
            typeof img.data === 'string' &&
            img.data.length > 50 &&
            img.data.length < 3_600_000
        )
        .map((img: any, idx: number) => ({
          name: typeof img.name === 'string' && img.name.trim() ? img.name.trim().slice(0, 140) : `dosya_${idx + 1}`,
          label: typeof img.label === 'string' ? img.label.slice(0, 180) : undefined,
          mimeType: img.mimeType,
          data: img.data,
        }))
    : [];

  const parts: any[] = [{ text: prompt }];
  validImages.forEach((img, idx) => {
    const kind = img.mimeType === 'application/pdf' ? 'PDF Belge' : 'Görsel';
    parts.push({
      text: `\n--- EKLİ DOSYA #${idx + 1}: "${img.name}" (${kind}${img.label ? ` • ${img.label}` : ''}) ---\nBu dosyayı bağımsız olarak incele; gerçek bir tıbbi görüntü/rapor mu yoksa ilgisiz/sahte bir belge mi olduğunu kesin olarak doğrula ve fileVerifications dizisine ekle.`,
    });
    parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
  });

  // When client retry loop specifies preferredModel, devote up to 54s to that single model (safely inside Vercel 60s limit).
  // Otherwise run the ordered fallback sequence.
  const startedAt = Date.now();
  const TOTAL_BUDGET_MS = 57_000;
  const reqModel = typeof preferredModel === 'string' && ALLOWED_MODELS.has(preferredModel) ? preferredModel : '';
  const candidateModels: {
    model: string;
    timeoutMs: number;
    thinkingLevel?: 'minimal' | 'low';
  }[] = reqModel
    ? [
        {
          model: reqModel,
          timeoutMs: 54_000,
          ...(reqModel.includes('lite') ? {} : { thinkingLevel: 'minimal' as const }),
        },
      ]
    : [
        { model: 'gemini-3.5-flash', timeoutMs: 34_000, thinkingLevel: 'minimal' },
        { model: 'gemini-3-flash-preview', timeoutMs: 22_000, thinkingLevel: 'minimal' },
        { model: 'gemini-3.5-flash-lite', timeoutMs: 14_000 },
      ];
  let lastError = '';
  const errors: string[] = [];
  for (const { model, timeoutMs, thinkingLevel } of candidateModels) {
    const remaining = TOTAL_BUDGET_MS - (Date.now() - startedAt);
    if (remaining < 4_000) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(timeoutMs, remaining));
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
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.15,
              maxOutputTokens: 16384,
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          }),
        }
      );
      clearTimeout(timer);

      if (!upstream.ok) {
        let detail = '';
        try {
          const errJson: any = await upstream.json();
          detail = String(errJson?.error?.message || '').slice(0, 160);
        } catch {
          /* ignore */
        }
        lastError = `${model}: HTTP ${upstream.status}${detail ? ` — ${detail}` : ''}`;
        errors.push(lastError);
        continue;
      }
      const data = await upstream.json();
      const partsOut: any[] = data?.candidates?.[0]?.content?.parts || [];
      const rawText: string = partsOut.map((p: any) => (typeof p?.text === 'string' && !p?.thought ? p.text : '')).join('');
      const parsed = extractJsonObject(rawText);
      return res.status(200).json({
        ok: true,
        model,
        visionCount: validImages.length,
        elapsedSec: Math.round((Date.now() - startedAt) / 100) / 10,
        result: parsed,
      });
    } catch (err: any) {
      clearTimeout(timer);
      lastError = `${model}: ${err?.name === 'AbortError' ? `Zaman aşımı (${Math.round(timeoutMs / 1000)} sn)` : err?.message || 'Hata'}`;
      errors.push(lastError);
      // try next model
    }
  }

  return res
    .status(502)
    .json({ error: `Gemini AI servisine ulaşılamadı (${errors.join(' | ') || lastError || 'bilinmeyen hata'}).` });
}
