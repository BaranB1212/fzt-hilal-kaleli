import crypto from 'node:crypto';

// Vercel Serverless Function: Brute-force protected Admin & Patient Authentication
// Secrets live ONLY in Vercel Environment Variables (never exposed to browser JS!)

interface RateEntry {
  count: number;
  lockedUntil: number;
}

const rateStore = new Map<string, RateEntry>();
const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000; // 15 minutes

function getClientIp(req: any): string {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.length > 0) return xff.split(',')[0].trim();
  return req.socket?.remoteAddress || 'unknown';
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function signToken(payload: Record<string, unknown>, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifySignedToken(token: string, secret: string): Record<string, unknown> | null {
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

  const ip = getClientIp(req);
  const { action, username, password } = req.body || {};
  const cleanUser = String(username || '').trim().toLowerCase();
  const cleanPass = String(password || '').trim();

  if (!cleanUser || !cleanPass) {
    return res.status(400).json({ error: 'Kullanıcı adı ve şifre gereklidir.' });
  }

  const rateKey = `${ip}:${cleanUser}`;
  const now = Date.now();
  const entry = rateStore.get(rateKey) || { count: 0, lockedUntil: 0 };

  if (entry.lockedUntil > now) {
    const retryAfterSec = Math.ceil((entry.lockedUntil - now) / 1000);
    res.setHeader('Retry-After', String(retryAfterSec));
    return res.status(429).json({
      error: `Çok fazla hatalı deneme! Güvenlik nedeniyle ${Math.ceil(retryAfterSec / 60)} dakika kilitlendi.`,
      lockedUntil: entry.lockedUntil,
      retryAfterSec,
    });
  }

  const sessionSecret = process.env.SESSION_SECRET || process.env.SUPABASE_SECRET_KEY || '';

  if (action === 'admin_login') {
    const expectedUser = (process.env.ADMIN_USERNAME || 'hilalkaleli').trim().toLowerCase();
    const expectedHash = (process.env.ADMIN_PASSWORD_HASH || '').trim().toLowerCase();
    const expectedPlain = (process.env.ADMIN_PASSWORD || '').trim();

    if (!expectedHash && !expectedPlain) {
      return res.status(503).json({
        error: 'Sunucu güvenlik yapılandırması (ADMIN_PASSWORD_HASH) henüz tamamlanmadı.',
        fallbackAllowed: true,
      });
    }

    const userOk = timingSafeEqualStr(cleanUser, expectedUser);
    const passOk = expectedHash
      ? timingSafeEqualStr(sha256(cleanPass), expectedHash)
      : timingSafeEqualStr(cleanPass, expectedPlain);

    if (userOk && passOk) {
      rateStore.delete(rateKey);
      const token = signToken(
        {
          role: 'admin',
          sub: expectedUser,
          iat: now,
          exp: now + 14 * 24 * 60 * 60 * 1000, // 14 days (matches Remember-Me)
        },
        sessionSecret || sha256(expectedHash || expectedPlain)
      );
      return res.status(200).json({ ok: true, role: 'admin', token });
    }
  }

  // Record failed attempt + artificial anti-brute-force delay
  const nextCount = entry.count + 1;
  const lockedUntil = nextCount >= MAX_ATTEMPTS ? now + LOCK_MS : 0;
  rateStore.set(rateKey, { count: nextCount, lockedUntil });

  await new Promise((r) => setTimeout(r, 650));

  if (lockedUntil > 0) {
    return res.status(429).json({
      error: '5 hatalı deneme yapıldı. Hesap güvenliği için 15 dakika kilitlendi.',
      retryAfterSec: Math.ceil(LOCK_MS / 1000),
    });
  }

  return res.status(401).json({
    error: `Kullanıcı adı veya şifre hatalı. (Kalan deneme: ${MAX_ATTEMPTS - nextCount})`,
    attemptsLeft: MAX_ATTEMPTS - nextCount,
  });
}
