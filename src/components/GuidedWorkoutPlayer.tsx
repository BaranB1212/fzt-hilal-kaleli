import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CameraOff,
  CheckCircle2,
  ChevronRight,
  Grid,
  MessageSquareOff,
  Pause,
  Play,
  Plus,
  SkipForward,
  Sparkles,
  Timer,
  Volume2,
  VolumeX,
  Wind,
  X,
  XCircle,
} from 'lucide-react';
import { ExerciseProgram, WorkoutExerciseLog } from '../types/clinic';
import { ExerciseVisual } from './ExerciseVisual';
import {
  buildExerciseIntroCue,
  buildNextExerciseCue,
  CoachAudioMode,
  playStudioChime,
  prefetchCoachCues,
  speakCoachCue,
  stopCoachAudio,
  unlockCoachAudio,
  WORKOUT_CORE_CUES,
} from '../lib/voiceCoach';

interface GuidedWorkoutPlayerProps {
  program: ExerciseProgram;
  patientName: string;
  onClose: () => void;
  onComplete: (result: {
    durationMinutes: number;
    overallPainAfter: number;
    items: WorkoutExerciseLog[];
  }) => Promise<void>;
}

type Phase = 'countdown' | 'active' | 'rest' | 'feedback' | 'summary';

// 5 sn hazırlık: doğal sesli koçun hareket adını rahatça söylemesine zaman tanır
const COUNTDOWN_SEC = 5;

// Paylaşılan kanonik ifadeler: program açılır açılmaz önbelleğe alınır ve 0 gecikmeyle çalar
const CUE = WORKOUT_CORE_CUES;
const nextCue = buildNextExerciseCue;

function parseFirstNumber(text?: string, fallback = 0): number {
  if (!text) return fallback;
  const m = text.match(/\d+/);
  return m ? Math.max(1, parseInt(m[0], 10)) : fallback;
}

export const GuidedWorkoutPlayer: React.FC<GuidedWorkoutPlayerProps> = ({
  program,
  patientName,
  onClose,
  onComplete,
}) => {
  const exercises = program.exercises;
  const [exIndex, setExIndex] = useState(0);
  const [currentSet, setCurrentSet] = useState(1);
  const [phase, setPhase] = useState<Phase>('countdown');
  const [paused, setPaused] = useState(false);

  // Timers
  const [totalElapsedSec, setTotalElapsedSec] = useState(0);
  const [phaseSec, setPhaseSec] = useState(COUNTDOWN_SEC);
  const [breathStep, setBreathStep] = useState<'al' | 'tut' | 'ver'>('al');

  // Voice coach & Sound (3 modes: Natural Turkish Studio Voice / Studio Chimes Only / Mute)
  const [audioMode, setAudioMode] = useState<CoachAudioMode>('voice');
  const audioModeRef = useRef<CoachAudioMode>('voice');
  useEffect(() => {
    audioModeRef.current = audioMode;
    if (audioMode !== 'voice') {
      stopCoachAudio();
      setIsExplaining(false);
    }
  }, [audioMode]);

  // Exercise how-to narration toggle (Set 1 only — persisted per device)
  const [narrationOn, setNarrationOn] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('fzt_workout_narration_v1');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const narrationOnRef = useRef(narrationOn);
  const [isExplaining, setIsExplaining] = useState(false);
  const introRunIdRef = useRef(0);
  useEffect(() => {
    narrationOnRef.current = narrationOn;
    try {
      localStorage.setItem('fzt_workout_narration_v1', narrationOn ? '1' : '0');
    } catch {
      // ignore
    }
  }, [narrationOn]);

  // Live Mirror Camera (100% local, never uploaded)
  const [mirrorOn, setMirrorOn] = useState(false);
  const [mirrorGrid, setMirrorGrid] = useState(true);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Exercise completion logs & per-exercise duration telemetry
  const [logs, setLogs] = useState<Record<string, { status: 'yaptim' | 'zorlandim' | 'yapamadim'; note: string }>>({});
  const exerciseElapsedRef = useRef<Record<string, number>>({});
  const setsCompletedRef = useRef<Record<string, number>>({});
  const [currentNote, setCurrentNote] = useState('');
  const [painAfter, setPainAfter] = useState(2);
  const [saving, setSaving] = useState(false);

  const currentEx = exercises[exIndex];
  const totalSets = useMemo(() => parseFirstNumber(currentEx?.sets, 3), [currentEx]);
  const holdSeconds = useMemo(() => {
    const raw = parseFirstNumber(currentEx?.holdSeconds, 0);
    return raw >= 5 ? raw : 0; // Use automatic hold timer when hold >= 5s
  }, [currentEx]);
  const restSeconds = useMemo(() => parseFirstNumber(currentEx?.restSeconds, 25), [currentEx]);

  const speak = (text: string) => {
    speakCoachCue(text, audioModeRef.current);
  };

  // Doğal sesli koç (sabit Kore sesi): ilk hareketin anlatımı + temel komutlar + sonraki hareket sıralı önbelleklenir
  useEffect(() => {
    const first = exercises[0];
    const second = exercises[1];
    prefetchCoachCues(
      [
        ...(first
          ? [narrationOnRef.current ? buildExerciseIntroCue(first) : nextCue(first.exerciseName)]
          : []),
        ...Object.values(CUE),
        ...(second
          ? [narrationOnRef.current ? buildExerciseIntroCue(second) : nextCue(second.exerciseName)]
          : []),
      ],
      audioModeRef.current
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const upcoming = exercises[exIndex + 1];
    if (upcoming) {
      prefetchCoachCues(
        [narrationOnRef.current ? buildExerciseIntroCue(upcoming) : nextCue(upcoming.exerciseName)],
        audioModeRef.current
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exIndex]);

  // Unlock mobile/desktop audio on mount & cleanup on unmount
  useEffect(() => {
    unlockCoachAudio();
    return () => {
      stopCoachAudio();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Camera Mirror toggle
  useEffect(() => {
    let cancelled = false;
    if (!mirrorOn) {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      setCameraError('');
      return;
    }

    (async () => {
      try {
        setCameraError('');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setCameraError('Kamera erişimi verilmedi veya bu cihazda kamera bulunamadı.');
        setMirrorOn(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mirrorOn]);

  // Attach stream if video element mounts after stream ready
  useEffect(() => {
    if (mirrorOn && videoRef.current && streamRef.current && !videoRef.current.srcObject) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [mirrorOn, phase]);

  // Announce exercise on countdown start (Set 1 reads full how-to narration if enabled; waits before ticking 5-4-3-2-1!)
  useEffect(() => {
    if (phase !== 'countdown' || !currentEx) return;
    const myRun = ++introRunIdRef.current;
    setPhaseSec(COUNTDOWN_SEC);

    if (currentSet === 1 && audioModeRef.current === 'voice' && narrationOnRef.current) {
      setIsExplaining(true);
      const introText = buildExerciseIntroCue(currentEx);
      void speakCoachCue(introText, 'voice').then(() => {
        if (introRunIdRef.current !== myRun) return;
        setIsExplaining(false);
        playStudioChime('tick', audioModeRef.current);
      });
    } else {
      setIsExplaining(false);
      void speakCoachCue(nextCue(currentEx.exerciseName), audioModeRef.current);
      playStudioChime('tick', audioModeRef.current);
    }

    return () => {
      if (introRunIdRef.current === myRun) {
        introRunIdRef.current += 1;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exIndex, phase]);

  // Total elapsed timer + per-exercise active seconds tracker
  useEffect(() => {
    if (paused || phase === 'summary') return;
    const t = window.setInterval(() => {
      setTotalElapsedSec((s) => s + 1);
      if (currentEx && (phase === 'active' || phase === 'countdown' || phase === 'rest')) {
        exerciseElapsedRef.current[currentEx.id] =
          (exerciseElapsedRef.current[currentEx.id] || 0) + 1;
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [paused, phase, currentEx]);

  // Breathing rhythm guide during active phase (2s inhale -> 2s hold -> 3s exhale)
  useEffect(() => {
    if (phase !== 'active' || paused) return;
    let tick = 0;
    const t = window.setInterval(() => {
      tick = (tick + 1) % 7;
      if (tick < 2) setBreathStep('al');
      else if (tick < 4) setBreathStep('tut');
      else setBreathStep('ver');
    }, 1000);
    return () => window.clearInterval(t);
  }, [phase, paused]);

  // Pure 1-second countdown tick (paused while physiotherapist voice explains Set 1!)
  useEffect(() => {
    if (paused || isExplaining) return;
    const timed =
      phase === 'countdown' ||
      phase === 'rest' ||
      (phase === 'active' && holdSeconds > 0);
    if (!timed || phaseSec <= 0) return;

    const timer = window.setTimeout(() => {
      const next = phaseSec - 1;
      if (next > 0 && next <= 3) {
        playStudioChime('tick', audioModeRef.current);
      }
      setPhaseSec(next);
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [paused, isExplaining, phase, phaseSec, holdSeconds]);

  // Clean phase transitions when timer reaches 0
  useEffect(() => {
    if (paused || isExplaining || phaseSec !== 0) return;

    if (phase === 'countdown') {
      playStudioChime('start', audioModeRef.current);
      setPhase('active');
      if (holdSeconds > 0) {
        setPhaseSec(holdSeconds);
        speak(CUE.startHold);
      } else {
        speak(CUE.start);
      }
      return;
    }

    if (phase === 'active' && holdSeconds > 0) {
      playStudioChime('rest', audioModeRef.current);
      if (currentSet < totalSets) {
        setPhase('rest');
        setPhaseSec(restSeconds);
        speak(CUE.rest);
      } else {
        setPhase('feedback');
        speak(CUE.allSetsDone);
      }
      return;
    }

    if (phase === 'rest') {
      playStudioChime('start', audioModeRef.current);
      setCurrentSet((s) => s + 1);
      setPhase('active');
      if (holdSeconds > 0) {
        setPhaseSec(holdSeconds);
        speak(CUE.newSet);
      } else {
        speak(CUE.restOver);
      }
    }
  }, [phaseSec, phase, paused, holdSeconds, currentSet, totalSets, restSeconds, currentEx]);

  const handleSkipCountdown = () => {
    unlockCoachAudio();
    introRunIdRef.current += 1;
    setIsExplaining(false);
    playStudioChime('start', audioModeRef.current);
    setPhase('active');
    setPhaseSec(holdSeconds);
    if (holdSeconds > 0) {
      speak(CUE.startHold);
    } else {
      speak(CUE.start);
    }
  };

  const handleFinishSet = () => {
    playStudioChime('rest', audioModeRef.current);
    if (currentSet < totalSets) {
      setPhase('rest');
      setPhaseSec(restSeconds);
      speak(CUE.rest);
    } else {
      setPhase('feedback');
      speak(CUE.exerciseDone);
    }
  };

  const handleSkipRest = () => {
    playStudioChime('start', audioModeRef.current);
    setCurrentSet((s) => s + 1);
    setPhase('active');
    setPhaseSec(holdSeconds);
  };

  const handleRateExercise = (status: 'yaptim' | 'zorlandim' | 'yapamadim') => {
    if (!currentEx) return;
    setsCompletedRef.current[currentEx.id] = Math.max(
      setsCompletedRef.current[currentEx.id] || 0,
      status === 'yapamadim' ? Math.max(0, currentSet - 1) : currentSet
    );
    setLogs((prev) => ({
      ...prev,
      [currentEx.id]: { status, note: currentNote.trim() },
    }));
    setCurrentNote('');

    if (exIndex + 1 < exercises.length) {
      setExIndex((i) => i + 1);
      setCurrentSet(1);
      setPhase('countdown');
      setPhaseSec(COUNTDOWN_SEC);
    } else {
      playStudioChime('complete', audioModeRef.current);
      setPhase('summary');
      speak(`Tebrikler ${patientName}! Tüm egzersiz seansını başarıyla tamamladınız.`);
    }
  };

  const handleSaveSession = async () => {
    setSaving(true);
    const items: WorkoutExerciseLog[] = exercises.map((ex) => {
      const targetSets = parseFirstNumber(ex.sets, 3);
      return {
        exerciseId: ex.id,
        exerciseName: ex.exerciseName,
        status: logs[ex.id]?.status || 'yapamadim',
        durationSeconds: exerciseElapsedRef.current[ex.id] || 0,
        setsCompleted: setsCompletedRef.current[ex.id] || 0,
        totalSets: targetSets,
        note: logs[ex.id]?.note || undefined,
      };
    });
    await onComplete({
      durationMinutes: Math.max(1, Math.round(totalElapsedSec / 60)),
      overallPainAfter: painAfter,
      items,
    });
    setSaving(false);
  };

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const progressPct =
    phase === 'summary'
      ? 100
      : Math.round(((exIndex + (currentSet - 1) / Math.max(1, totalSets)) / Math.max(1, exercises.length)) * 100);

  return (
    <div className="fixed inset-0 z-50 bg-[#0F1B18] text-white flex flex-col overflow-y-auto">
      {/* Top Studio Header */}
      <div className="sticky top-0 z-10 bg-[#0F1B18]/95 backdrop-blur border-b border-white/10 px-4 sm:px-6 py-3">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-full bg-[#2B5046] text-[#E7D3B0] text-xs font-bold">
              Canlı Rehberli Seans
            </span>
            <span className="text-xs text-[#C6D5D0] font-semibold">
              Hareket {Math.min(exIndex + 1, exercises.length)} / {exercises.length}
            </span>
            <span className="inline-flex items-center gap-1 text-xs font-mono text-[#E7D3B0]">
              <Timer className="w-3.5 h-3.5" /> {formatClock(totalElapsedSec)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMirrorOn((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                mirrorOn
                  ? 'bg-[#3B665B] border-[#6FA898] text-white'
                  : 'bg-white/10 border-white/15 text-[#DCE7E3] hover:bg-white/15'
              }`}
              title="Kameranızı yan ekranda açarak hareket formunuzu canlı görün (görüntü kaydedilmez)"
            >
              {mirrorOn ? <Camera className="w-3.5 h-3.5" /> : <CameraOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{mirrorOn ? 'Ayna Açık' : 'Ayna Modu (Kamera)'}</span>
            </button>

            {mirrorOn && (
              <button
                type="button"
                onClick={() => setMirrorGrid((g) => !g)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                  mirrorGrid
                    ? 'bg-[#C8A97E]/25 border-[#C8A97E] text-[#E7D3B0]'
                    : 'bg-white/10 border-white/15 text-[#DCE7E3]'
                }`}
                title="Postür hizalama ızgarası"
              >
                <Grid className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                unlockCoachAudio();
                setNarrationOn((prev) => {
                  const next = !prev;
                  if (!next && isExplaining) {
                    introRunIdRef.current += 1;
                    stopCoachAudio();
                    setIsExplaining(false);
                  }
                  return next;
                });
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                narrationOn
                  ? 'bg-[#2B5046] border-[#6FA898] text-[#E7D3B0]'
                  : 'bg-white/5 border-white/15 text-white/60'
              }`}
              title="Her hareketin ilk setinde sesli yapılış anlatımını aç veya kapat"
            >
              {narrationOn ? (
                <BookOpen className="w-3.5 h-3.5" />
              ) : (
                <MessageSquareOff className="w-3.5 h-3.5" />
              )}
              <span className="text-[11px] sm:text-xs">
                {narrationOn ? 'Anlatım Açık' : 'Anlatım Kapalı'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                unlockCoachAudio();
                setAudioMode((m) => (m === 'voice' ? 'chimes' : m === 'chimes' ? 'mute' : 'voice'));
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                audioMode !== 'mute'
                  ? 'bg-white/15 border-white/25 text-white'
                  : 'bg-white/5 border-white/10 text-white/50'
              }`}
              title="Ses Modu: Doğal Sesli Koç / Sadece Stüdyo Zil Sesi / Sessiz"
            >
              {audioMode === 'mute' ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">
                {audioMode === 'voice' ? 'Doğal Ses' : audioMode === 'chimes' ? 'Zil Sesi' : 'Sessiz'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                unlockCoachAudio();
                setPaused((p) => !p);
              }}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              title={paused ? 'Devam Et' : 'Duraklat'}
            >
              {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-[#C94A38] flex items-center justify-center cursor-pointer"
              title="Kapat"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="max-w-5xl mx-auto mt-2.5 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#58A38E] to-[#C8A97E] transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {cameraError && (
        <div className="max-w-5xl mx-auto w-full px-4 pt-3">
          <div className="bg-[#C94A38]/20 border border-[#C94A38]/50 text-[#FFD8D2] rounded-xl px-4 py-2 text-xs">
            {cameraError}
          </div>
        </div>
      )}

      {/* Main Stage */}
      <div className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 py-3 sm:py-5 flex flex-col justify-center">
        {phase === 'summary' ? (
          <div className="max-w-xl mx-auto w-full bg-[#172924] border border-white/15 rounded-3xl p-7 text-center space-y-5 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-[#2B5046] text-[#E7D3B0] flex items-center justify-center mx-auto">
              <Sparkles className="w-8 h-8" />
            </div>
            <div>
              <h2 className="font-editorial text-3xl font-bold">Harika İş Çıkardınız!</h2>
              <p className="text-sm text-[#C6D5D0] mt-1">
                {formatClock(totalElapsedSec)} süren rehberli egzersiz seansınız tamamlandı.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="bg-white/5 rounded-2xl p-3 border border-white/10">
                <div className="text-2xl font-bold text-[#6BD1AE]">
                  {Object.values(logs).filter((l) => l.status === 'yaptim').length}
                </div>
                <div className="text-[11px] text-[#C6D5D0]">Rahat Yaptım</div>
              </div>
              <div className="bg-white/5 rounded-2xl p-3 border border-white/10">
                <div className="text-2xl font-bold text-[#E7D3B0]">
                  {Object.values(logs).filter((l) => l.status === 'zorlandim').length}
                </div>
                <div className="text-[11px] text-[#C6D5D0]">Zorlandım</div>
              </div>
              <div className="bg-white/5 rounded-2xl p-3 border border-white/10">
                <div className="text-2xl font-bold text-[#F28C7D]">
                  {Object.values(logs).filter((l) => l.status === 'yapamadim').length}
                </div>
                <div className="text-[11px] text-[#C6D5D0]">Ağrı / Atlandı</div>
              </div>
            </div>

            <div className="bg-white/5 rounded-2xl p-4 border border-white/10 text-left space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Seans Sonrası Ağrı Düzeyiniz (VAS 0–10)</span>
                <span className="text-base font-bold text-[#E7D3B0]">{painAfter} / 10</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                value={painAfter}
                onChange={(e) => setPainAfter(Number(e.target.value))}
                className="w-full accent-[#C8A97E]"
              />
              <div className="flex justify-between text-[10px] text-[#9FB4AD]">
                <span>0 — Hiç Ağrı Yok</span>
                <span>5 — Orta</span>
                <span>10 — Şiddetli</span>
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={handleSaveSession}
              className="w-full py-3.5 rounded-2xl bg-[#3B665B] hover:bg-[#497B6E] text-white font-bold text-sm shadow-lg cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Kaydediliyor...' : '✓ Seansı Kaydet & Fzt. Hilal Kaleli’ye Gönder'}
            </button>
          </div>
        ) : currentEx ? (
          <div className="space-y-5">
            {/* Title & Set Badge */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-[#C8A97E]">
                  {currentEx.region} • Set {currentSet} / {totalSets}
                </div>
                <h2 className="font-editorial text-2xl sm:text-4xl font-bold mt-0.5">
                  {currentEx.exerciseName}
                </h2>
              </div>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="px-3 py-1.5 rounded-xl bg-white/10 font-bold">
                  {currentEx.sets} Set × {currentEx.reps}
                </span>
                {currentEx.holdSeconds && (
                  <span className="px-3 py-1.5 rounded-xl bg-[#C8A97E]/20 text-[#E7D3B0] font-bold">
                    Tutma: {currentEx.holdSeconds}
                  </span>
                )}
                {currentEx.tempo && (
                  <span className="px-3 py-1.5 rounded-xl bg-white/10 text-[#DCE7E3]">
                    Tempo: {currentEx.tempo}
                  </span>
                )}
                {currentEx.daysOfWeek && currentEx.daysOfWeek.length > 0 && (
                  <span className="px-3 py-1.5 rounded-xl bg-[#2B5046] border border-[#6FA898]/50 text-[#E7D3B0] font-bold">
                    Günler: {currentEx.daysOfWeek.join(', ')}
                  </span>
                )}
              </div>
            </div>

            {/* Visual Stage (Exercise Visual + Optional Live Camera Mirror Side-by-Side) */}
            <div className={`grid gap-4 ${mirrorOn ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
              <div className="relative rounded-3xl overflow-hidden border border-white/15 bg-white">
                <ExerciseVisual
                  exerciseId={currentEx.exerciseId}
                  videoUrl={currentEx.videoUrl}
                  gifUrl={currentEx.gifUrl}
                  photoFrames={currentEx.photoFrames}
                  svgAnimationType={currentEx.svgAnimationType}
                  name={currentEx.exerciseName}
                  autoPlayVideo
                  className="w-full h-[32vh] sm:h-[40vh] min-h-[210px] max-h-[390px]"
                />

                {/* Semi-transparent Countdown / Set-1 Physiotherapist Explanation */}
                {phase === 'countdown' && (
                  <div className="absolute inset-0 bg-[#0F1B18]/45 flex flex-col items-center justify-center text-center p-3">
                    <div className="bg-[#0F1B18]/85 backdrop-blur-md border border-white/20 rounded-3xl px-6 py-4 shadow-2xl space-y-2 max-w-xs">
                      <div className="text-[11px] uppercase tracking-widest text-[#E7D3B0] font-bold">
                        {isExplaining ? 'HAREKET ANLATILIYOR' : 'HAZIRLANIN'}
                      </div>
                      {isExplaining ? (
                        <div className="py-1 space-y-1.5">
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#2B5046] text-[#E7D3B0] text-xs font-semibold">
                            <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                            Fizyoterapist anlatıyor...
                          </div>
                          <p className="text-[11px] text-[#C6D5D0] leading-snug">
                            Anlatım bitince geri sayım otomatik başlayacak.
                          </p>
                        </div>
                      ) : (
                        <div className="text-6xl sm:text-7xl font-editorial font-bold text-white leading-none">
                          {phaseSec}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleSkipCountdown}
                        className="mt-1 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#3B665B] hover:bg-[#497B6E] text-white text-xs font-bold cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        {isExplaining ? 'Anlatımı Geç & Başla' : 'Hemen Başla'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Overlay for Rest Phase */}
                {phase === 'rest' && (
                  <div className="absolute inset-0 bg-[#13241F]/90 backdrop-blur-sm flex flex-col items-center justify-center text-center p-6 space-y-4">
                    <div className="text-xs uppercase tracking-widest text-[#6BD1AE] font-bold">
                      DİNLENME ZAMANI • SONRAKİ SET: {currentSet + 1} / {totalSets}
                    </div>
                    <div className="text-7xl font-mono font-bold text-white">{phaseSec} sn</div>
                    <p className="text-xs text-[#C6D5D0]">
                      Derin bir nefes alın, kaslarınızı gevşetin.
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setPhaseSec((s) => s + 15)}
                        className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> +15 sn
                      </button>
                      <button
                        type="button"
                        onClick={handleSkipRest}
                        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#3B665B] hover:bg-[#497B6E] text-xs font-bold cursor-pointer"
                      >
                        <SkipForward className="w-3.5 h-3.5" /> Dinlenmeyi Atla
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Live Camera Mirror with Posture Alignment Grid */}
              {mirrorOn && (
                <div className="relative rounded-3xl overflow-hidden border border-[#6FA898]/50 bg-black h-72 sm:h-96 flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  {mirrorGrid && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
                    >
                      <line x1="50" y1="0" x2="50" y2="100" stroke="#C8A97E" strokeWidth="0.6" strokeDasharray="2 2" />
                      <line x1="0" y1="33" x2="100" y2="33" stroke="#6BD1AE" strokeWidth="0.4" strokeDasharray="2 2" />
                      <line x1="0" y1="66" x2="100" y2="66" stroke="#6BD1AE" strokeWidth="0.4" strokeDasharray="2 2" />
                    </svg>
                  )}
                  <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/70 text-[#E7D3B0] text-[10px] font-bold">
                    Canlı Ayna (Cihazınızda Kalır • Kaydedilmez)
                  </span>
                </div>
              )}
            </div>

            {/* Active Phase Controls + Breathing Guide OR Feedback Phase */}
            {phase === 'feedback' ? (
              <div className="bg-[#172924] border border-white/15 rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="text-center">
                  <div className="text-xs font-bold uppercase text-[#C8A97E]">Hareket Tamamlandı</div>
                  <h3 className="text-lg font-bold mt-0.5">
                    "{currentEx.exerciseName}" nasıl hissettirdi?
                  </h3>
                </div>

                <input
                  value={currentNote}
                  onChange={(e) => setCurrentNote(e.target.value)}
                  placeholder="İsteğe bağlı kısa not (örn. sol dizde hafif çekme oldu)..."
                  className="w-full px-4 py-2.5 rounded-2xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/45"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => handleRateExercise('yaptim')}
                    className="py-3.5 px-4 rounded-2xl bg-[#2E7D5B] hover:bg-[#38946D] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Rahat Yaptım
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateExercise('zorlandim')}
                    className="py-3.5 px-4 rounded-2xl bg-[#B66A36] hover:bg-[#CA7A44] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4" /> Zorlandım
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRateExercise('yapamadim')}
                    className="py-3.5 px-4 rounded-2xl bg-[#C94A38] hover:bg-[#DD5845] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <XCircle className="w-4 h-4" /> Ağrı Oldu / Atla
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                {/* Breathing & Tempo Cue */}
                <div className="bg-[#172924] border border-white/10 rounded-3xl p-4 flex items-center gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 transition-all duration-700 ${
                      breathStep === 'al'
                        ? 'bg-[#3B665B] scale-110'
                        : breathStep === 'tut'
                          ? 'bg-[#C8A97E] text-[#14231F] scale-100'
                          : 'bg-[#223B34] scale-90'
                    }`}
                  >
                    <Wind className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#9FB4AD] font-bold">
                      Nefes &amp; Tempo Rehberi
                    </div>
                    <div className="text-base font-bold text-white">
                      {breathStep === 'al'
                        ? 'Nefes Al (Hazırlan)'
                        : breathStep === 'tut'
                          ? 'Kontrollü Tut / Sık'
                          : 'Yavaşça Nefes Ver'}
                    </div>
                  </div>
                </div>

                {/* Primary Action / Hold Timer */}
                <div className="md:col-span-2 bg-[#172924] border border-white/15 rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
                  {holdSeconds > 0 && phase === 'active' ? (
                    <div className="flex items-center gap-4">
                      <div className="w-16 h-16 rounded-full border-4 border-[#C8A97E] flex items-center justify-center font-mono text-2xl font-bold text-[#E7D3B0]">
                        {phaseSec}
                      </div>
                      <div>
                        <div className="text-xs text-[#C6D5D0]">Otomatik Tutma Sayacı</div>
                        <div className="text-sm font-bold">Pozisyonu sabit ve ağrısız koruyun</div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <div className="text-xs text-[#C6D5D0]">
                        Set {currentSet} / {totalSets}
                      </div>
                      <div className="text-base font-bold">
                        {currentEx.reps} tekrar yaptıktan sonra devam edin
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleFinishSet}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#3B665B] hover:bg-[#497B6E] text-white font-bold text-sm cursor-pointer shadow-md"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {currentSet < totalSets ? 'Seti Bitir (Dinlen)' : 'Hareketi Bitir'}
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Clinical Caution & Step-by-step Instructions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {currentEx.cautions && (
                <div className="bg-[#C94A38]/15 border border-[#C94A38]/40 rounded-2xl p-3.5 text-[#FFE2DD] flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F28C7D]" />
                  <div>
                    <div className="font-bold text-[#FFB8AE] mb-0.5">Dikkat Edilmesi Gerekenler</div>
                    <p className="leading-relaxed">{currentEx.cautions}</p>
                  </div>
                </div>
              )}
              {(currentEx.instructions?.length || currentEx.customNote) && (
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 text-[#DCE7E3] space-y-1">
                  <div className="font-bold text-[#E7D3B0]">Nasıl Yapılır?</div>
                  {currentEx.instructions?.slice(0, 3).map((step, i) => (
                    <div key={i} className="leading-relaxed">
                      {i + 1}. {step}
                    </div>
                  ))}
                  {currentEx.customNote && (
                    <div className="text-[#9EE0CA] font-semibold pt-1">
                      Fzt. Hilal Notu: {currentEx.customNote}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
