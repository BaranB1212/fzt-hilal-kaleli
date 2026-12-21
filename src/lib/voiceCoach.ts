// Studio-Quality Fixed Turkish Female Voice Coach ("Kore" via /api/tts?v=3) + Warm Harmonic Chimes
// Mode 1: 'voice'  -> Fixed warm, calm Turkish female neural voice ("Kore")
// Mode 2: 'chimes' -> Warm MacFit/Apple Fitness harmonic Web Audio chords only
// Mode 3: 'mute'   -> Silent

export type CoachAudioMode = 'voice' | 'chimes' | 'mute';

// Shared canonical Turkish cues so PublicProgramPage & GuidedWorkoutPlayer always hit the exact same cache
export const WORKOUT_CORE_CUES = {
  start: 'Başlayın. Kontrollü ve nefesle uyumlu şekilde.',
  startHold: 'Başlayın. Pozisyonu kontrollü şekilde tutun, nefesinizi tutmayın.',
  rest: 'Harika! Şimdi kısa bir dinlenme.',
  allSetsDone: 'Tüm setler tamamlandı. Hareketi nasıl hissettiğinizi seçin.',
  newSet: 'Yeni set başlıyor. Hazırsanız devam edelim.',
  restOver: 'Dinlenme bitti, yeni sete başlayabilirsiniz.',
  exerciseDone: 'Hareket bitti. Zorluk durumunu seçin.',
};

export const buildNextExerciseCue = (name: string) =>
  `Sıradaki hareket: ${cleanSpokenText(name)}. Hazırlanın.`;

function cleanSpokenText(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, '') // drop English parenthetical names
    .replace(/^[\d•\-*.)\s]+/, '') // strip leading numbering / bullets
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateAtSentence(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen);
  const lastPeriod = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf('!'), sliced.lastIndexOf('?'));
  if (lastPeriod >= Math.floor(maxLen * 0.5)) {
    return sliced.slice(0, lastPeriod + 1).trim();
  }
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim() + '.';
}

/** Builds a natural, concise Set-1 spoken explanation of how to perform the exercise. */
export function buildExerciseIntroCue(ex: {
  exerciseName: string;
  instructions?: string[];
  customNote?: string;
}): string {
  const cleanName = cleanSpokenText(ex.exerciseName) || ex.exerciseName.trim();
  const parts: string[] = [`Sıradaki hareket: ${cleanName}.`];

  const instr = (ex.instructions || [])
    .map((s) => cleanSpokenText(s))
    .filter((s) => s.length >= 6)
    .slice(0, 2);

  for (const line of instr) {
    parts.push(line.endsWith('.') || line.endsWith('!') ? line : `${line}.`);
  }

  const note = cleanSpokenText(ex.customNote || '');
  if (note && note.length >= 6 && note.length <= 90) {
    const lowerJoined = parts.join(' ').toLowerCase();
    if (!lowerJoined.includes(note.slice(0, 18).toLowerCase())) {
      parts.push(note.endsWith('.') || note.endsWith('!') ? note : `${note}.`);
    }
  }

  return truncateAtSentence(parts.join(' '), 380);
}

// Tiny valid silent WAV to unlock a single persistent HTMLAudioElement on iOS Safari / Android Chrome
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const MAX_TEXT_LEN = 420;
const blobUrlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
let sharedAudio: HTMLAudioElement | null = null;
let speakSeq = 0;
let activeResolve: (() => void) | null = null;
let prefetchQueueRunning = false;
const prefetchQueue: string[] = [];

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
    sharedAudio.setAttribute('playsinline', 'true');
  }
  return sharedAudio;
}

async function fetchCueUrl(clean: string, retries = 1): Promise<string | null> {
  const hit = blobUrlCache.get(clean);
  if (hit) return hit;
  const pending = inflight.get(clean);
  if (pending) return pending;

  const p = (async () => {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(`/api/tts?v=3&text=${encodeURIComponent(clean)}`);
        if (res.ok && (res.headers.get('content-type') || '').includes('audio')) {
          const url = URL.createObjectURL(await res.blob());
          blobUrlCache.set(clean, url);
          return url;
        }
      } catch {
        // retry below
      }
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400));
      }
    }
    return null;
  })();

  inflight.set(clean, p);
  try {
    return await p;
  } finally {
    inflight.delete(clean);
  }
}

async function drainPrefetchQueue() {
  if (prefetchQueueRunning) return;
  prefetchQueueRunning = true;
  try {
    while (prefetchQueue.length > 0) {
      const next = prefetchQueue.shift();
      if (!next || blobUrlCache.has(next)) continue;
      await fetchCueUrl(next, 1);
      // Small breath between requests so serverless TTS never rate-limits or drops cues
      await new Promise((r) => setTimeout(r, 150));
    }
  } finally {
    prefetchQueueRunning = false;
  }
}

/** Pre-generates natural voice cues sequentially in the background so they never drop or cut out. */
export function prefetchCoachCues(texts: string[], mode: CoachAudioMode) {
  if (mode !== 'voice') return;
  texts
    .map((t) => t.trim().slice(0, MAX_TEXT_LEN))
    .filter((t) => Boolean(t) && !blobUrlCache.has(t) && !prefetchQueue.includes(t))
    .forEach((t) => prefetchQueue.push(t));
  void drainPrefetchQueue();
}

export function playStudioChime(kind: 'tick' | 'start' | 'rest' | 'complete', mode: CoachAudioMode) {
  if (mode === 'mute') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const note = (freq: number, startOffset: number, dur: number, vol = 0.09) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.linearRampToValueAtTime(vol, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + startOffset + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + dur + 0.02);
    };

    if (kind === 'tick') {
      note(523.25, 0, 0.11, 0.07);
    } else if (kind === 'start') {
      note(523.25, 0, 0.18, 0.09);
      note(659.25, 0.09, 0.22, 0.09);
      note(783.99, 0.18, 0.3, 0.1);
    } else if (kind === 'rest') {
      note(659.25, 0, 0.2, 0.08);
      note(523.25, 0.12, 0.28, 0.08);
    } else {
      note(523.25, 0, 0.16, 0.09);
      note(659.25, 0.1, 0.16, 0.09);
      note(783.99, 0.2, 0.18, 0.09);
      note(1046.5, 0.3, 0.38, 0.1);
    }
    setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch {
    // ignore autoplay restriction
  }
}

export function unlockCoachAudio() {
  try {
    const audio = getSharedAudio();
    if (audio && audio.paused) {
      audio.src = SILENT_WAV_DATA_URI;
      audio.volume = 0.01;
      const p = audio.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          audio.pause();
          audio.volume = 1;
        }).catch(() => {
          audio.volume = 1;
        });
      } else {
        audio.volume = 1;
      }
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      setTimeout(() => ctx.close().catch(() => {}), 200);
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }
  } catch {
    // ignore
  }
}

export function stopCoachAudio() {
  speakSeq += 1;
  try {
    if (activeResolve) {
      const r = activeResolve;
      activeResolve = null;
      r();
    }
    if (sharedAudio) {
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

function speakNaturalBrowserFallback(text: string, mySeq: number): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || mySeq !== speakSeq) {
      resolve();
      return;
    }
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safety);
      if (activeResolve === done) activeResolve = null;
      resolve();
    };
    const safety = window.setTimeout(done, Math.max(4000, text.length * 100));
    activeResolve = done;

    try {
      const voices = window.speechSynthesis.getVoices() || [];
      const trVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('tr'));
      const preferred =
        trVoices.find((v) => /natural|neural|emel|google|yelda|seda/i.test(v.name)) ||
        trVoices[0];
      if (!preferred) {
        done();
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = preferred;
      u.lang = 'tr-TR';
      u.rate = 0.96;
      u.pitch = 1.02;
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    } catch {
      done();
    }
  });
}

function playBlobUrlOnSharedAudio(url: string, text: string, mySeq: number): Promise<boolean> {
  return new Promise((resolve) => {
    const audio = getSharedAudio();
    if (!audio || mySeq !== speakSeq) {
      resolve(false);
      return;
    }
    let finished = false;
    const finish = (ok: boolean) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(safety);
      audio.onended = null;
      audio.onerror = null;
      if (activeResolve === cancel) activeResolve = null;
      resolve(ok);
    };
    const cancel = () => finish(true);
    const safety = window.setTimeout(() => finish(true), Math.max(6000, text.length * 125));
    activeResolve = cancel;

    try {
      audio.pause();
      audio.src = url;
      audio.volume = 1;
      audio.currentTime = 0;
      audio.onended = () => finish(true);
      audio.onerror = () => finish(false);
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => finish(false));
      }
    } catch {
      finish(false);
    }
  });
}

/** Plays a natural Turkish cue using the fixed "Kore" voice and awaits actual playback completion. */
export async function speakCoachCue(text: string, mode: CoachAudioMode): Promise<void> {
  if (mode !== 'voice') return;
  const clean = text.trim().slice(0, MAX_TEXT_LEN);
  if (!clean) return;
  stopCoachAudio();
  const mySeq = ++speakSeq;

  try {
    const url = await fetchCueUrl(clean, 1);
    if (mySeq !== speakSeq) return;
    if (url) {
      const ok = await playBlobUrlOnSharedAudio(url, clean, mySeq);
      if (ok || mySeq !== speakSeq) return;
    }
    await speakNaturalBrowserFallback(clean, mySeq);
  } catch {
    if (mySeq === speakSeq) {
      await speakNaturalBrowserFallback(clean, mySeq);
    }
  }
}
