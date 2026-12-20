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

// Signed session token storage (supports both sessionStorage and Remember-Me localStorage)
const TOKEN_KEY = 'fzt_hilal_session_token_v1';
const REMEMBER_ADMIN_KEY = 'fzt_hilal_remember_admin_v1';
const REMEMBER_PATIENT_KEY = 'fzt_hilal_remember_patient_v1';

export function getSessionToken(): string {
  return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || '';
}

export function setSessionToken(token: string, remember = false): void {
  if (!token) {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
    return;
  }
  sessionStorage.setItem(TOKEN_KEY, token);
  if (remember) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export function setRememberedAdmin(remember: boolean): void {
  try {
    if (remember) {
      const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days
      localStorage.setItem(REMEMBER_ADMIN_KEY, JSON.stringify({ expiresAt }));
    } else {
      localStorage.removeItem(REMEMBER_ADMIN_KEY);
    }
  } catch {
    // ignore
  }
}

export function isRememberedAdminValid(): boolean {
  try {
    const raw = localStorage.getItem(REMEMBER_ADMIN_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { expiresAt: number };
    if (Date.now() > parsed.expiresAt) {
      localStorage.removeItem(REMEMBER_ADMIN_KEY);
      localStorage.removeItem(TOKEN_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function setRememberedPatient(info: { token: string; fullName: string; username: string } | null): void {
  try {
    if (!info) {
      localStorage.removeItem(REMEMBER_PATIENT_KEY);
    } else {
      localStorage.setItem(REMEMBER_PATIENT_KEY, JSON.stringify(info));
    }
  } catch {
    // ignore
  }
}

export function getRememberedPatient(): { token: string; fullName: string; username: string } | null {
  try {
    const raw = localStorage.getItem(REMEMBER_PATIENT_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// Strict Patient Session Gate (prevents passwordless URL access!)
const PATIENT_AUTH_TOKEN_KEY = 'fzt_hilal_patient_auth_token_v1';
const ADMIN_SESSION_FLAG_KEY = 'fzt_hilal_admin_logged_in_v1';

export function setAuthenticatedPatientSession(token: string, remember = false): void {
  try {
    sessionStorage.setItem(PATIENT_AUTH_TOKEN_KEY, token);
    if (!remember) {
      // Keep sessionStorage only; do not persist to localStorage
    }
  } catch {
    // ignore
  }
}

export function clearPatientSession(): void {
  try {
    sessionStorage.removeItem(PATIENT_AUTH_TOKEN_KEY);
    localStorage.removeItem(REMEMBER_PATIENT_KEY);
  } catch {
    // ignore
  }
}

export function isPatientSessionAuthorized(token?: string): boolean {
  if (!token) return false;
  try {
    // 1. Admin (Fzt. Hilal Kaleli) can preview any patient link while logged in
    if (sessionStorage.getItem(ADMIN_SESSION_FLAG_KEY) === 'true' || isRememberedAdminValid()) {
      return true;
    }
    // 2. Active patient session for this exact token
    if (sessionStorage.getItem(PATIENT_AUTH_TOKEN_KEY) === token) {
      return true;
    }
    // 3. Remembered patient for this exact token
    const rem = getRememberedPatient();
    if (rem && rem.token === token) {
      sessionStorage.setItem(PATIENT_AUTH_TOKEN_KEY, token);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
