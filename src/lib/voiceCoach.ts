// Studio-Quality Turkish Voice Coach + Warm Harmonic Chimes (100% Free)
// Mode 1: 'voice'  -> Natural Turkish female MP3 via /api/tts (with browser natural voice fallback)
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

export const buildNextExerciseCue = (name: string) => `Sıradaki hareket: ${name}. Hazırlanın.`;

const blobUrlCache = new Map<string, string>();
const inflight = new Map<string, Promise<string | null>>();
let activeAudio: HTMLAudioElement | null = null;
let speakSeq = 0;

function fetchCueUrl(clean: string): Promise<string | null> {
  const hit = blobUrlCache.get(clean);
  if (hit) return Promise.resolve(hit);
  const pending = inflight.get(clean);
  if (pending) return pending;
  const p = (async () => {
    try {
      const res = await fetch(`/api/tts?v=2&text=${encodeURIComponent(clean)}`);
      if (!res.ok || !(res.headers.get('content-type') || '').includes('audio')) return null;
      const url = URL.createObjectURL(await res.blob());
      blobUrlCache.set(clean, url);
      return url;
    } catch {
      return null;
    } finally {
      inflight.delete(clean);
    }
  })();
  inflight.set(clean, p);
  return p;
}

/** Pre-generates natural voice cues in the background so they play instantly later. */
export function prefetchCoachCues(texts: string[], mode: CoachAudioMode) {
  if (mode !== 'voice') return;
  texts
    .map((t) => t.trim().slice(0, 175))
    .filter(Boolean)
    .forEach((t) => {
      void fetchCueUrl(t);
    });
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
      note(523.25, 0, 0.11, 0.07); // soft C5
    } else if (kind === 'start') {
      note(523.25, 0, 0.18, 0.09); // C5
      note(659.25, 0.09, 0.22, 0.09); // E5
      note(783.99, 0.18, 0.3, 0.1); // G5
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
  try {
    if (activeAudio) {
      activeAudio.pause();
      activeAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

function speakNaturalBrowserFallback(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    const trVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('tr'));
    // Prefer natural/neural/Google/Apple voices only; avoid harsh robotic SAPI voices
    const preferred =
      trVoices.find((v) => /natural|neural|emel|google|yelda|seda/i.test(v.name)) ||
      trVoices[0];
    if (!preferred) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = preferred;
    u.lang = 'tr-TR';
    u.rate = 0.96;
    u.pitch = 1.02;
    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
}

export async function speakCoachCue(text: string, mode: CoachAudioMode) {
  if (mode !== 'voice') return;
  const clean = text.trim().slice(0, 175);
  if (!clean) return;
  stopCoachAudio();
  const mySeq = ++speakSeq;

  try {
    const url = await fetchCueUrl(clean);
    if (mySeq !== speakSeq) return; // a newer cue superseded this one
    if (!url) {
      speakNaturalBrowserFallback(clean);
      return;
    }
    const audio = new Audio(url);
    activeAudio = audio;
    await audio.play().catch(() => {
      speakNaturalBrowserFallback(clean);
    });
  } catch {
    speakNaturalBrowserFallback(clean);
  }
}
