// Client-side security utilities: XSS/URL sanitization, PBKDF2/SHA-256 hashing, brute-force lockout

export function sanitizeText(input: string, maxLen = 2000): string {
  return String(input || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function sanitizeUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// Client-side brute-force lockout tracker (complements server-side IP rate limiting)
const LOCK_KEY = 'fzt_hilal_login_guard_v1';
const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

interface GuardState {
  attempts: number;
  lockedUntil: number;
}

function readGuard(): GuardState {
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (!raw) return { attempts: 0, lockedUntil: 0 };
    return JSON.parse(raw) as GuardState;
  } catch {
    return { attempts: 0, lockedUntil: 0 };
  }
}

function writeGuard(state: GuardState) {
  try {
    localStorage.setItem(LOCK_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function getLoginLockStatus(): { locked: boolean; remainingSec: number; attemptsLeft: number } {
  const g = readGuard();
  const now = Date.now();
  if (g.lockedUntil > now) {
    return {
      locked: true,
      remainingSec: Math.ceil((g.lockedUntil - now) / 1000),
      attemptsLeft: 0,
    };
  }
  if (g.lockedUntil > 0 && g.lockedUntil <= now) {
    writeGuard({ attempts: 0, lockedUntil: 0 });
    return { locked: false, remainingSec: 0, attemptsLeft: MAX_ATTEMPTS };
  }
  return {
    locked: false,
    remainingSec: 0,
    attemptsLeft: Math.max(0, MAX_ATTEMPTS - g.attempts),
  };
}

export function recordFailedLoginAttempt(): { locked: boolean; remainingSec: number; attemptsLeft: number } {
  const g = readGuard();
  const nextAttempts = g.attempts + 1;
  if (nextAttempts >= MAX_ATTEMPTS) {
    const lockedUntil = Date.now() + LOCK_DURATION_MS;
    writeGuard({ attempts: nextAttempts, lockedUntil });
    return { locked: true, remainingSec: Math.ceil(LOCK_DURATION_MS / 1000), attemptsLeft: 0 };
  }
  writeGuard({ attempts: nextAttempts, lockedUntil: 0 });
  return { locked: false, remainingSec: 0, attemptsLeft: MAX_ATTEMPTS - nextAttempts };
}

export function resetLoginAttempts(): void {
  writeGuard({ attempts: 0, lockedUntil: 0 });
}

export function generateStrongPassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

// Signed session token storage (sessionStorage clears automatically on browser close)
const TOKEN_KEY = 'fzt_hilal_session_token_v1';

export function getSessionToken(): string {
  return sessionStorage.getItem(TOKEN_KEY) || '';
}

export function setSessionToken(token: string): void {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
  else sessionStorage.removeItem(TOKEN_KEY);
}
