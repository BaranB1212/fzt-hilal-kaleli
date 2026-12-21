// Vercel Serverless Function: Real Closed-App Web Push Sender (iOS 16.4+ PWA, Android, Chrome, Desktop)
// Requires VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel Environment Variables (NEVER hardcoded in git).

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();

  if (req.method === 'GET') {
    return res.status(200).json({
      enabled: Boolean(publicKey && privateKey),
      publicKey: publicKey || '',
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!publicKey || !privateKey) {
    return res.status(200).json({
      ok: false,
      reason: 'VAPID keys not configured',
      sent: 0,
      expiredEndpoints: [],
    });
  }

  const body = req.body || {};
  const subscriptions: any[] = Array.isArray(body.subscriptions)
    ? body.subscriptions.slice(0, 12)
    : [];
  const title = String(body.title || 'Fzt. Hilal Kaleli').slice(0, 120);
  const message = String(body.body || 'Yeni bir güncellemeniz var.').slice(0, 240);
  const url = String(body.url || '/').slice(0, 200);
  const tag = String(body.tag || `fzt-${Date.now()}`).slice(0, 80);

  if (subscriptions.length === 0) {
    return res.status(200).json({ ok: true, sent: 0, expiredEndpoints: [] });
  }

  let webpush: any;
  try {
    const mod: any = await import('web-push');
    webpush = mod?.default || mod;
    webpush.setVapidDetails('mailto:info@fzt-hilal-kaleli.vercel.app', publicKey, privateKey);
  } catch (e: any) {
    return res.status(500).json({ ok: false, error: e?.message || 'VAPID init failed' });
  }

  const payload = JSON.stringify({ title, body: message, url, tag });
  let sent = 0;
  const expiredEndpoints: string[] = [];

  await Promise.all(
    subscriptions.map(async (sub) => {
      if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return;
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
          payload
        );
        sent += 1;
      } catch (err: any) {
        const statusCode = err?.statusCode || err?.status;
        if (statusCode === 404 || statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        }
      }
    })
  );

  return res.status(200).json({ ok: true, sent, expiredEndpoints });
}
