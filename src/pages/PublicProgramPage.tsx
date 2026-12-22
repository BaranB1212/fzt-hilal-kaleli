import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Dumbbell,
  HeartHandshake,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Timer,
  XCircle,
} from 'lucide-react';
import { Patient, ServicePackage, WorkoutExerciseLog, WorkoutSessionLog } from '../types/clinic';
import {
  appendActivity,
  findPatientByToken,
  formatDateTr,
  generateId,
  getCachedPackages,
  getCachedPatientByToken,
  loadPackages,
  patchPatientFromPortal,
  recordPatientPresence,
} from '../lib/storage';
import { triggerFreePushNotification } from '../lib/notifications';
import { BrandLogo } from '../components/BrandLogo';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { GuidedWorkoutPlayer } from '../components/GuidedWorkoutPlayer';
import { PatientBottomNav } from '../components/PatientBottomNav';
import { getExerciseAccessState } from '../components/PatientPackagesSection';
import { getSupabaseClient } from '../lib/supabase';
import {
  buildExerciseIntroCue,
  buildNextExerciseCue,
  prefetchCoachCues,
  unlockCoachAudio,
  WORKOUT_CORE_CUES,
} from '../lib/voiceCoach';

const DAYS_TR = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;
const JS_DAY_TO_TR = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'] as const;
const getTodayTrDay = () => JS_DAY_TO_TR[new Date().getDay()];

export const PublicProgramPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dayFilter, setDayFilter] = useState<'all' | string>('all');
  const todayTr = getTodayTrDay();

  // Live Workout Session State
  const [guidedOpen, setGuidedOpen] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statuses, setStatuses] = useState<
    Record<string, { status: 'yaptim' | 'zorlandim' | 'yapamadim'; note: string }>
  >({});
  const [painAfter, setPainAfter] = useState(2);
  const [sessionSavedMsg, setSessionSavedMsg] = useState('');

  const refreshProgram = async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      const p = await findPatientByToken(token);
      if (p) setPatient(p);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let active = true;
    const cachedP = token ? getCachedPatientByToken(token) : null;
    if (cachedP) {
      setPatient(cachedP);
      setPackages(getCachedPackages());
      setLoading(false);
    }
    loadPackages().then((pkgs) => { if (active) setPackages(pkgs); }).catch(() => {});
    (async () => {
      try {
        if (token) {
          const p = await findPatientByToken(token);
          if (active && p) {
            setPatient(p);
            recordPatientPresence(p, 'Egzersiz programını açtı').then((u) => { if (active) setPatient(u); }).catch(() => {});
            const prgEx = p.programs?.[0]?.exercises || [];
            if (prgEx.length > 0) {
              prefetchCoachCues(
                [
                  buildExerciseIntroCue(prgEx[0]),
                  WORKOUT_CORE_CUES.start,
                  WORKOUT_CORE_CUES.startHold,
                  WORKOUT_CORE_CUES.rest,
                  ...(prgEx[1] ? [buildNextExerciseCue(prgEx[1].exerciseName)] : []),
                ],
                'voice'
              );
            }
          }
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  // Real-time auto-refresh (Supabase Realtime + 8s visible-tab fallback) + 90s presence heartbeat
  useEffect(() => {
    if (!token) return;
    const sb = getSupabaseClient();
    let channel: ReturnType<NonNullable<typeof sb>['channel']> | null = null;
    if (sb) {
      try {
        channel = sb
          .channel(`patient-program-${token}`)
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'patients', filter: `token=eq.${token}` },
            () => {
              findPatientByToken(token).then((p) => { if (p) setPatient(p); }).catch(() => {});
            }
          )
          .subscribe();
      } catch {
        // Fallback polling continues safely on strict WebKit/iOS Safari
        channel = null;
      }
    }

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        findPatientByToken(token).then((p) => { if (p) setPatient(p); }).catch(() => {});
      }
    }, 20_000);

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        findPatientByToken(token).then((p) => {
          if (p) recordPatientPresence(p, 'Egzersiz programında aktif').catch(() => {});
        }).catch(() => {});
      }
    }, 90_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshProgram().catch(() => {});
      }
    };
    const onFocus = () => {
      refreshProgram().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocus);
      if (sb && channel) {
        try {
          sb.removeChannel(channel).catch(() => {});
        } catch {
          // ignore
        }
      }
    };
  }, [token]);

  useEffect(() => {
    if (!sessionActive) return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [sessionActive]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const startSession = async () => {
    const now = new Date().toISOString();
    setStartedAt(now);
    setElapsedSec(0);
    setSessionActive(true);
    setSessionSavedMsg('');
    if (patient) {
      const updated = await patchPatientFromPortal(patient.token, (latest) =>
        appendActivity(latest, 'danisan', 'Egzersiz seansını başlattı')
      );
      if (updated) setPatient(updated);
    }
  };

  const setExerciseStatus = (
    exId: string,
    status: 'yaptim' | 'zorlandim' | 'yapamadim'
  ) => {
    setStatuses((prev) => ({
      ...prev,
      [exId]: { status, note: prev[exId]?.note || '' },
    }));
  };

  const setExerciseNote = (exId: string, note: string) => {
    setStatuses((prev) => ({
      ...prev,
      [exId]: { status: prev[exId]?.status || 'zorlandim', note },
    }));
  };

  const finishSession = async () => {
    if (!patient || !patient.programs[0]) return;
    const prg = patient.programs[0];
    const items: WorkoutExerciseLog[] = prg.exercises.map((ex) => ({
      exerciseId: ex.id,
      exerciseName: ex.exerciseName,
      status: statuses[ex.id]?.status || 'yapamadim',
      note: statuses[ex.id]?.note || undefined,
    }));
    const doneCount = items.filter((i) => i.status === 'yaptim').length;
    const hardCount = items.filter((i) => i.status === 'zorlandim').length;
    const skippedCount = items.filter((i) => i.status === 'yapamadim').length;
    const durationMinutes = Math.max(1, Math.round(elapsedSec / 60));

    const log: WorkoutSessionLog = {
      id: generateId('ws'),
      patientId: patient.id,
      programId: prg.id,
      startedAt: startedAt || new Date().toISOString(),
      completedAt: new Date().toISOString(),
      durationMinutes,
      overallPainAfter: painAfter,
      items,
    };

    const cutoff35 = Date.now() - 35 * 86400000;
    const updated = await patchPatientFromPortal(patient.token, (latest) =>
      appendActivity(
        {
          ...latest,
          hasUnreadSubmission: true,
          workoutLogs: [log, ...(latest.workoutLogs || [])]
            .filter((w) => new Date(w.completedAt).getTime() >= cutoff35)
            .slice(0, 60),
        },
        'danisan',
        `Egzersiz seansını tamamladı (${durationMinutes} dk)`,
        `Yaptı: ${doneCount} • Zorlandı: ${hardCount} • Yapamadı: ${skippedCount} • Seans sonrası ağrı: ${painAfter}/10`
      )
    );
    if (updated) setPatient(updated);
    setSessionActive(false);
    setSessionSavedMsg(
      `Tebrikler! ${durationMinutes} dakikalık seansınız Fzt. Hilal Kaleli’ye kaydedildi.`
    );
    const problemNames = items
      .filter((i) => i.status === 'yapamadim' || i.status === 'zorlandim')
      .map((i) => i.exerciseName)
      .slice(0, 2);
    const hasSessionAlert = painAfter >= 7 || skippedCount > 0;
    triggerFreePushNotification(
      hasSessionAlert
        ? `⚠️ Ağrı/Zorlanma — Seans Tamamlandı: ${patient.fullName}`
        : `💪 Seans Tamamlandı: ${patient.fullName}`,
      `${durationMinutes} dk • Yaptı: ${doneCount}, Zorlandı: ${hardCount}, Yapamadı: ${skippedCount} • Ağrı: ${painAfter}/10${
        problemNames.length > 0 ? ` • Zorlandığı: ${problemNames.join(', ')}` : ''
      }`,
      '/panel',
      'workoutCompleted'
    );
  };

  const handleGuidedComplete = async (res: {
    durationMinutes: number;
    overallPainAfter: number;
    items: WorkoutExerciseLog[];
  }) => {
    if (!patient || !patient.programs[0]) return;
    const prg = patient.programs[0];
    const doneCount = res.items.filter((i) => i.status === 'yaptim').length;
    const hardCount = res.items.filter((i) => i.status === 'zorlandim').length;
    const skippedCount = res.items.filter((i) => i.status === 'yapamadim').length;

    const log: WorkoutSessionLog = {
      id: generateId('ws'),
      patientId: patient.id,
      programId: prg.id,
      startedAt: new Date(Date.now() - res.durationMinutes * 60000).toISOString(),
      completedAt: new Date().toISOString(),
      durationMinutes: res.durationMinutes,
      overallPainAfter: res.overallPainAfter,
      mode: 'guided',
      items: res.items,
    };

    const cutoff35 = Date.now() - 35 * 86400000;
    const updated = await patchPatientFromPortal(patient.token, (latest) =>
      appendActivity(
        {
          ...latest,
          hasUnreadSubmission: true,
          workoutLogs: [log, ...(latest.workoutLogs || [])]
            .filter((w) => new Date(w.completedAt).getTime() >= cutoff35)
            .slice(0, 60),
        },
        'danisan',
        `Canlı rehberli egzersiz seansını tamamladı (${res.durationMinutes} dk)`,
        `Yaptı: ${doneCount} • Zorlandı: ${hardCount} • Yapamadı: ${skippedCount} • Ağrı: ${res.overallPainAfter}/10`
      )
    );
    if (updated) setPatient(updated);
    setGuidedOpen(false);
    setSessionSavedMsg(
      `Harika! ${res.durationMinutes} dakikalık canlı rehberli seansınız Fzt. Hilal Kaleli’ye kaydedildi.`
    );
    const guidedProblemNames = res.items
      .filter((i) => i.status === 'yapamadim' || i.status === 'zorlandim')
      .map((i) => i.exerciseName)
      .slice(0, 2);
    const hasGuidedAlert = res.overallPainAfter >= 7 || skippedCount > 0;
    triggerFreePushNotification(
      hasGuidedAlert
        ? `⚠️ Ağrı/Zorlanma — Rehberli Seans: ${patient.fullName}`
        : `💪 Rehberli Seans Tamamlandı: ${patient.fullName}`,
      `${res.durationMinutes} dk • Yaptı: ${doneCount}, Zorlandı: ${hardCount}, Yapamadı: ${skippedCount} • Ağrı: ${res.overallPainAfter}/10${
        guidedProblemNames.length > 0 ? ` • Zorlandığı: ${guidedProblemNames.join(', ')}` : ''
      }`,
      '/panel',
      'workoutCompleted'
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-[#3B665B]">
        Program yükleniyor...
      </div>
    );
  }

  const latestProgram = patient?.programs?.[0];
  const exerciseAccess = getExerciseAccessState(patient);
  const unreadProgramNotifs = (patient?.patientNotifications || []).filter(
    (n) => !n.read && n.type === 'program_update'
  );

  const dismissProgramNotifs = async () => {
    if (!patient) return;
    const updated = await patchPatientFromPortal(patient.token, (latest) => ({
      ...latest,
      patientNotifications: (latest.patientNotifications || []).map((n) =>
        n.type === 'program_update' ? { ...n, read: true } : n
      ),
    }));
    if (updated) setPatient(updated);
  };

  if (!patient || !exerciseAccess.hasAccess) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6 pb-28 md:pb-6">
        <div className="bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center max-w-md space-y-4 shadow-sm">
          <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">
            {exerciseAccess.reason === 'paused'
              ? 'Paketiniz Şu An Durduruldu / Donduruldu'
              : exerciseAccess.reason === 'expired'
                ? 'Paket Süreniz Tamamlandı'
                : 'Egzersiz Programı Henüz Açılmadı'}
          </h1>
          <p className="text-sm text-[#5C6763] leading-relaxed">
            {exerciseAccess.reason === 'paused'
              ? 'Paketiniz şu an dondurulmuş veya durdurulmuş durumda. Tekrar aktif edildiğinde egzersiz programınız burada açılacaktır.'
              : exerciseAccess.reason === 'expired'
                ? 'Egzersiz programınıza yeniden erişim sağlamak ve yeni dönemi planlamak için Fzt. Hilal Kaleli ile iletişime geçebilirsiniz.'
                : 'Aktif paketiniz başlatıldığında egzersiz programınız burada açılacaktır.'}
          </p>
          {token && (
            <Link
              to={`/danisan/${token}`}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3B665B] text-white text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Danışan Portalına Dön
            </Link>
          )}
        </div>
        {token && <PatientBottomNav token={token} patient={patient} packages={packages} activeTab="program" />}
      </div>
    );
  }

  if (!latestProgram) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6 pb-28 md:pb-6">
        <div className="bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center max-w-md space-y-3">
          <h1 className="font-editorial text-2xl font-bold">Henüz Aktif Program Yok</h1>
          <p className="text-sm text-[#5C6763]">
            Fzt. Hilal Kaleli egzersiz programınızı hazırladığında buradan gerçek görseller ve videolarla takip edebileceksiniz.
          </p>
          {token && (
            <Link
              to={`/danisan/${token}`}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3B665B]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Danışan Portalına Dön
            </Link>
          )}
        </div>
        {token && <PatientBottomNav token={token} patient={patient} packages={packages} activeTab="program" />}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-28 md:pb-16 overflow-x-hidden">
      <header className="bg-gradient-to-r from-[#2B5046] to-[#1C352E] text-white px-4 sm:px-5 py-4 sm:py-5">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <Link to={`/danisan/${patient.token}`} className="inline-flex items-center">
            <BrandLogo size="sm" light subtitle="Kişiye Özel Egzersiz Programı" />
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="hidden sm:block text-right text-xs text-[#E4EEEB] mr-1">
              <div className="font-semibold text-white">{patient.fullName}</div>
              <div>Güncelleme: {formatDateTr(latestProgram.updatedAt)}</div>
            </div>
            <button
              type="button"
              onClick={() => refreshProgram()}
              disabled={refreshing}
              title="Programı yenile"
              className="inline-flex items-center justify-center gap-1 px-2.5 min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Yenile</span>
            </button>
            <Link
              to={`/danisan/${patient.token}`}
              className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Portalım
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-5 space-y-5">
        {/* Seamless Switcher: Egzersiz Programım <-> Günlük Yaşam Rehberim */}
        <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-[#E5E0D8] shadow-sm">
          <div className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold bg-[#3B665B] text-white">
            <Dumbbell className="w-4 h-4" /> Egzersiz Programım
          </div>
          <Link
            to={`/gunluk-yasam/${patient.token}`}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-[#4A5551] hover:bg-[#FAF8F5]"
          >
            <HeartHandshake className="w-4 h-4" /> Günlük Yaşam Rehberim
          </Link>
        </div>

        {unreadProgramNotifs.length > 0 && (
          <div className="rounded-3xl bg-[#FFF9EE] border-2 border-[#E0B77C] p-4 space-y-2 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#7C3E00]">
                ✨ {unreadProgramNotifs[0].title}
              </div>
              <button
                type="button"
                onClick={dismissProgramNotifs}
                className="text-[11px] font-bold px-3 py-1 rounded-full bg-[#2B5046] text-white cursor-pointer"
              >
                Anladım, Okundu ✓
              </button>
            </div>
            <ul className="space-y-1 text-xs text-[#4A2E1B]">
              {unreadProgramNotifs[0].changes.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}
        <Link
          to={`/danisan/${patient.token}`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3B665B] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Danışan Portalına Dön
        </Link>

        {/* Live Workout Session Control Bar */}
        <div className="bg-white rounded-3xl border-2 border-[#3B665B]/30 p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-block px-3 py-0.5 rounded-full bg-[#EBF2EF] text-[#2B5046] text-[11px] font-bold">
                  {latestProgram.phase} • {latestProgram.validWeeks} Hafta
                </span>
                {exerciseAccess.remainingDays !== null && (
                  <span className="inline-block px-3 py-0.5 rounded-full bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC] text-[11px] font-bold">
                    Aktif Paket • {exerciseAccess.remainingDays} gün kaldı
                  </span>
                )}
              </div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1E2422] mt-1">
                {latestProgram.title}
              </h1>
            </div>

            {!sessionActive ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    unlockCoachAudio();
                    setGuidedOpen(true);
                    if (patient) {
                      recordPatientPresence(
                        patient,
                        'Canlı rehberli egzersiz seansını başlattı',
                        latestProgram.title
                      )
                        .then(setPatient)
                        .catch(() => {});
                    }
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#2B5046] to-[#3B665B] hover:from-[#1C352E] hover:to-[#2B5046] text-white text-sm font-bold shadow-md cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#E7D3B0]" /> Canlı Rehberli Başlat (Sesli + Ayna)
                </button>
                <button
                  type="button"
                  onClick={startSession}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl border border-[#3B665B] text-[#2B5046] hover:bg-[#EBF2EF] text-xs font-bold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" /> Liste Modu
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#FDF8F4] border border-[#EEDACA] text-[#8A4F2B] font-mono font-bold text-sm">
                  <Timer className="w-4 h-4 animate-pulse" /> {formatTimer(elapsedSec)}
                </div>
                <button
                  type="button"
                  onClick={finishSession}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#C94A38] hover:bg-[#A63525] text-white text-xs font-bold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" /> Seansı Bitir &amp; Kaydet
                </button>
              </div>
            )}
          </div>

          {sessionActive && (
            <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-[#25423B]">
                Seans aktif! Her hareketi yaptıktan sonra aşağıdan <strong>Yaptım / Zorlandım / Yapamadım</strong> işaretleyin.
              </span>
              <div className="flex items-center gap-2">
                <span>Seans sonrası ağrı (0–10):</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  value={painAfter}
                  onChange={(e) => setPainAfter(Number(e.target.value))}
                  className="w-14 px-2 py-1 rounded-lg border border-[#CBD8D3] bg-white font-bold text-center"
                />
              </div>
            </div>
          )}

          {sessionSavedMsg && (
            <div className="bg-[#EBF2EF] border border-[#3B665B]/30 text-[#1C352E] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs font-bold">
              <span>✓ {sessionSavedMsg}</span>
              <Link
                to={`/danisan/${patient.token}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Danışan Portalına Dön
              </Link>
            </div>
          )}

          {latestProgram.generalNotes && (
            <p className="text-sm text-[#4A5551] leading-relaxed">{latestProgram.generalNotes}</p>
          )}
          {latestProgram.warnings && (
            <div className="flex items-start gap-2.5 bg-[#FDF4F2] border border-[#F2CFC9] text-[#8E2A1D] p-3.5 rounded-2xl text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Genel Uyarı:</strong> {latestProgram.warnings}
              </span>
            </div>
          )}
        </div>

        {/* Gün Filtresi (Planlanan Egzersiz Günleri) */}
        {(() => {
          const hasAnyDays = latestProgram.exercises.some(
            (e) => Array.isArray(e.daysOfWeek) && e.daysOfWeek.length > 0
          );
          if (!hasAnyDays) return null;
          const todayCount = latestProgram.exercises.filter((e) =>
            (e.daysOfWeek || []).includes(todayTr)
          ).length;
          return (
            <div className="bg-white rounded-3xl border border-[#E5E0D8] p-3.5 shadow-sm space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#25423B]">Haftalık Gün Planı</span>
                <span className="text-[11px] font-semibold text-[#5C6763]">
                  Bugün: <strong className="text-[#2B5046]">{todayTr}</strong> ({todayCount} hareket)
                </span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <button
                  type="button"
                  onClick={() => setDayFilter('all')}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer border transition-colors ${
                    dayFilter === 'all'
                      ? 'bg-[#2B5046] text-white border-[#2B5046]'
                      : 'bg-[#FAF8F5] text-[#4A5551] border-[#E5E0D8]'
                  }`}
                >
                  Tümü ({latestProgram.exercises.length})
                </button>
                <button
                  type="button"
                  onClick={() => setDayFilter(todayTr)}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer border transition-colors ${
                    dayFilter === todayTr
                      ? 'bg-[#8A5A2B] text-white border-[#8A5A2B]'
                      : 'bg-[#FFF8EB] text-[#7C3E00] border-[#EAD0B3]'
                  }`}
                >
                  Bugün: {todayTr} ({todayCount})
                </button>
                {DAYS_TR.filter((d) => d !== todayTr).map((d) => {
                  const cnt = latestProgram.exercises.filter((e) =>
                    (e.daysOfWeek || []).includes(d)
                  ).length;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDayFilter(d)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold shrink-0 cursor-pointer border transition-colors ${
                        dayFilter === d
                          ? 'bg-[#2B5046] text-white border-[#2B5046]'
                          : 'bg-[#FAF8F5] text-[#4A5551] border-[#E5E0D8]'
                      }`}
                    >
                      {d} ({cnt})
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Exercise Cards */}
        <div className="space-y-4">
          {latestProgram.exercises
            .filter(
              (ex) =>
                dayFilter === 'all' ||
                (Array.isArray(ex.daysOfWeek) && ex.daysOfWeek.includes(dayFilter))
            )
            .map((ex, idx) => {
            const st = statuses[ex.id]?.status;
            return (
              <div
                key={ex.id}
                className={`bg-white rounded-3xl border p-5 transition-all shadow-sm ${
                  st === 'yaptim'
                    ? 'border-[#3B665B] bg-[#F7FBF9]'
                    : st === 'yapamadim'
                      ? 'border-[#C94A38] bg-[#FDF8F7]'
                      : 'border-[#E5E0D8]'
                }`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                  <ExerciseVisual
                    exerciseId={ex.exerciseId}
                    videoUrl={ex.videoUrl}
                    gifUrl={ex.gifUrl}
                    photoFrames={ex.photoFrames}
                    svgAnimationType={ex.svgAnimationType}
                    name={ex.exerciseName}
                    className="w-full h-52"
                  />
                  <div className="sm:col-span-2 space-y-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase text-[#3B665B]">
                        Hareket {idx + 1} • {ex.region}
                      </span>
                      <h3 className="font-bold text-lg text-[#1E2422]">{ex.exerciseName}</h3>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-[#EBF2EF] text-[#25423B] font-semibold">
                        {ex.sets} Set × {ex.reps} Tekrar
                      </span>
                      {ex.holdSeconds && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E5E0D8] font-medium">
                          Tutma: {ex.holdSeconds}
                        </span>
                      )}
                      {ex.restSeconds && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E5E0D8] font-medium">
                          Dinlenme: {ex.restSeconds}
                        </span>
                      )}
                      {ex.tempo && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E5E0D8] font-medium">
                          Tempo: {ex.tempo}
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E5E0D8] font-medium">
                        {ex.frequency}
                      </span>
                    </div>

                    {Array.isArray(ex.daysOfWeek) && ex.daysOfWeek.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <span className="text-[10px] font-bold uppercase text-[#5C6763] mr-1">
                          Günler:
                        </span>
                        {DAYS_TR.map((d) => {
                          const assigned = ex.daysOfWeek?.includes(d);
                          const isToday = d === todayTr;
                          return (
                            <span
                              key={d}
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors ${
                                assigned
                                  ? isToday
                                    ? 'bg-[#2B5046] text-[#E7D3B0] ring-2 ring-[#C8A97E]'
                                    : 'bg-[#2B5046] text-white'
                                  : 'bg-[#F3F0EA] text-[#9B958C]'
                              }`}
                            >
                              {d}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {ex.instructions && ex.instructions.length > 0 && (
                      <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-xl p-3 space-y-1">
                        <div className="text-[11px] font-bold uppercase text-[#25423B]">
                          Yapılış Tarifi
                        </div>
                        <ol className="list-decimal list-inside text-xs text-[#2E3834] space-y-0.5 leading-relaxed">
                          {ex.instructions.map((stepTxt, sIdx) => (
                            <li key={sIdx}>{stepTxt}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {ex.cautions && (
                      <div className="flex items-start gap-2 bg-[#FDF4F2] border border-[#F2CFC9] rounded-xl p-3 text-xs text-[#8E2A1D]">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Dikkat Edilmesi Gerekenler:</strong> {ex.cautions}
                        </span>
                      </div>
                    )}

                    {ex.customNote && (
                      <div className="text-xs text-[#384742] bg-[#FAF8F5] border border-[#EAE5DC] rounded-xl p-3 leading-relaxed">
                        <strong className="text-[#3B665B]">Fzt. Hilal Kaleli Notu:</strong>{' '}
                        {ex.customNote}
                      </div>
                    )}

                    {/* Done / Struggled / Could Not Do Buttons */}
                    <div className="pt-2 border-t border-[#F0ECE4] space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setExerciseStatus(ex.id, 'yaptim')}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            st === 'yaptim'
                              ? 'bg-[#2B5046] text-white border-[#2B5046]'
                              : 'bg-[#FAF8F5] text-[#2B5046] border-[#CBD8D3]'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" /> Yaptım
                        </button>
                        <button
                          type="button"
                          onClick={() => setExerciseStatus(ex.id, 'zorlandim')}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            st === 'zorlandim'
                              ? 'bg-[#C97B4B] text-white border-[#C97B4B]'
                              : 'bg-[#FAF8F5] text-[#8A4F2B] border-[#EEDACA]'
                          }`}
                        >
                          <AlertTriangle className="w-4 h-4" /> Zorlandım / Ağrı Oldu
                        </button>
                        <button
                          type="button"
                          onClick={() => setExerciseStatus(ex.id, 'yapamadim')}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            st === 'yapamadim'
                              ? 'bg-[#C94A38] text-white border-[#C94A38]'
                              : 'bg-[#FAF8F5] text-[#9E3223] border-[#F2CFC9]'
                          }`}
                        >
                          <XCircle className="w-4 h-4" /> Yapamadım
                        </button>
                      </div>

                      {(st === 'zorlandim' || st === 'yapamadim') && (
                        <input
                          value={statuses[ex.id]?.note || ''}
                          onChange={(e) => setExerciseNote(ex.id, e.target.value)}
                          placeholder="Kısa not (örn. 2. sette dizimde hafif batma oldu)..."
                          className="w-full px-3 py-2 rounded-xl border border-[#F2CFC9] bg-[#FDF8F7] text-xs"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Finish Button at bottom too */}
        {sessionActive && (
          <button
            type="button"
            onClick={finishSession}
            className="w-full py-4 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white font-bold text-sm shadow-md cursor-pointer"
          >
            Seansı Tamamla ve Fzt. Hilal Kaleli’ye Gönder ({formatTimer(elapsedSec)})
          </button>
        )}
      </main>

      {guidedOpen && (
        <GuidedWorkoutPlayer
          program={latestProgram}
          patientName={patient.fullName}
          onClose={() => setGuidedOpen(false)}
          onComplete={handleGuidedComplete}
        />
      )}
      {!guidedOpen && token && (
        <PatientBottomNav token={token} patient={patient} packages={packages} activeTab="program" />
      )}
    </div>
  );
};
