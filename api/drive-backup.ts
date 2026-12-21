// Vercel Serverless Function: Safe proxy for Google Apps Script Drive Backup Webhook
// Protects against SSRF by strictly allowing only https://script.google.com/macros/s/* URLs.

const ALLOWED_PREFIX = 'https://script.google.com/macros/s/';
const ALLOWED_ACTIONS = new Set(['ping', 'full_backup', 'patient_file']);

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Yalnızca POST isteği desteklenir.' });
  }

  const { webhookUrl, secret, action, payload } = req.body || {};
  const cleanUrl = typeof webhookUrl === 'string' ? webhookUrl.trim() : '';

  if (!cleanUrl.startsWith(ALLOWED_PREFIX)) {
    return res.status(400).json({
      ok: false,
      error:
        'Geçersiz Google Drive Web App URL. URL "https://script.google.com/macros/s/" ile başlamalıdır.',
    });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cleanUrl);
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'script.google.com') {
      throw new Error('invalid host');
    }
  } catch {
    return res.status(400).json({
      ok: false,
      error: 'Geçersiz Google Apps Script URL formatı.',
    });
  }

  if (!ALLOWED_ACTIONS.has(String(action || ''))) {
    return res.status(400).json({
      ok: false,
      error: 'Geçersiz yedekleme işlemi.',
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 50_000);

  try {
    const upstream = await fetch(parsedUrl.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      redirect: 'follow',
      signal: controller.signal,
      body: JSON.stringify({
        secret: typeof secret === 'string' ? secret.trim() : '',
        action,
        payload: payload ?? {},
      }),
    });

    const rawText = await upstream.text();
    let parsed: any = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      // Apps Script may return HTML on permission/login error
    }

    if (!upstream.ok) {
      return res.status(502).json({
        ok: false,
        error: `Google Drive servisi HTTP ${upstream.status} hatası döndürdü. Web App erişimini "Herkes (Anyone)" olarak ayarladığınızdan emin olun.`,
      });
    }

    if (!parsed) {
      return res.status(502).json({
        ok: false,
        error:
          'Google Apps Script geçerli JSON yanıtı döndürmedi. Deploy sırasında "Erişimi olan: Herkes" seçili olduğundan ve güncel URL kullandığınızdan emin olun.',
      });
    }

    if (parsed.ok === false) {
      return res.status(400).json({
        ok: false,
        error: parsed.error || 'Google Drive işlemi reddedildi.',
      });
    }

    return res.status(200).json({
      ok: true,
      ...parsed,
    });
  } catch (err: any) {
    const isAbort = err?.name === 'AbortError';
    return res.status(isAbort ? 504 : 502).json({
      ok: false,
      error: isAbort
        ? 'Google Drive bağlantısı zaman aşımına uğradı (50 sn). Tekrar deneyin.'
        : `Google Drive bağlantı hatası: ${err?.message || 'Bilinmeyen hata'}`,
    });
  } finally {
    clearTimeout(timeout);
  }
}
