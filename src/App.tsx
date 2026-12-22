import React, { useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Route, Routes, useNavigate } from 'react-router-dom';
import {
  Bell,
  Cloud,
  Dumbbell,
  LayoutDashboard,
  LogOut,
  MessageCircle,
  RefreshCw,
  Settings,
  Users,
  Wallet,
} from 'lucide-react';
import {
  ClinicSettings,
  DailyLifeItem,
  DailyLifePlan,
  ExerciseItem,
  ExerciseProgram,
  Patient,
  ServicePackage,
} from './types/clinic';
import {
  appendActivity,
  daysSince,
  deleteCustomDailyLifeItem,
  deleteCustomExercise,
  deletePatientById,
  exportFullBackup,
  generateId,
  getLastBackupAt,
  loadCustomDailyLifeItems,
  loadCustomExercises,
  loadPackages,
  loadPatients,
  loadSettings,
  restorePatientById,
  saveCustomDailyLifeItem,
  saveCustomExercise,
  savePackages,
  savePatient,
  savePatientWithStatus,
  saveSettings,
  softDeletePatientById,
} from './lib/storage';
import {
  mergePushSubscription,
  registerNotificationSW,
  showLocalDeviceNotification,
  subscribeDeviceToWebPush,
} from './lib/deviceNotifications';
import { NotificationPermissionBanner } from './components/NotificationPermissionBanner';
import {
  classifyPatientActivityForNotification,
  computeAdminClinicalAlerts,
  isAdminNotifEnabled,
  isPassivePresenceAction,
} from './lib/adminAlerts';
import { uploadFullBackupToDrive } from './lib/driveBackup';
import { DEFAULT_CLINIC_SETTINGS } from './data/demoData';
import { PHYSIO_EXERCISES } from './data/physioExercises';
import { DAILY_LIFE_CATALOG } from './data/dailyLifeCatalog';
import { BrandLogo } from './components/BrandLogo';
import { PatientAuthGuard } from './components/PatientAuthGuard';
import { PrintableReport, ReportMode } from './components/PrintableReport';
import { InstallAppGuide } from './components/InstallAppGuide';
import { PwaReinstallPrompt } from './components/PwaReinstallPrompt';
import { isRememberedAdminValid, setRememberedAdmin, setSessionToken } from './lib/security';
import { DashboardPage } from './pages/DashboardPage';
import { PatientsListPage } from './pages/PatientsListPage';
import { PatientDetailPage } from './pages/PatientDetailPage';
import { ExerciseCatalogPage } from './pages/ExerciseCatalogPage';
import { PackagesFinancePage } from './pages/PackagesFinancePage';
import { SettingsPage } from './pages/SettingsPage';
import { PublicAnamnesisPage } from './pages/PublicAnamnesisPage';
import { PublicFollowUpPage } from './pages/PublicFollowUpPage';
import { PublicProgramPage } from './pages/PublicProgramPage';
import { PublicDailyLifePage } from './pages/PublicDailyLifePage';
import { PublicPatientPortalPage } from './pages/PublicPatientPortalPage';
import { PublicConsultPage } from './pages/PublicConsultPage';
import { AdminMessagesPage } from './pages/AdminMessagesPage';
import { LoginPage } from './pages/LoginPage';
import { LandingPage } from './pages/LandingPage';
import { getSupabaseClient, isCloudEnabled } from './lib/supabase';
import { formatRelativeTr } from './lib/storage';

type NavTab = 'dashboard' | 'patients' | 'messages' | 'exercises' | 'packages' | 'settings';

const ADMIN_SESSION_KEY = 'fzt_hilal_admin_logged_in_v1';

const ClinicianApp: React.FC = () => {
  const navigate = useNavigate();
  const [nav, setNav] = useState<NavTab>('dashboard');
  const [patients, setPatients] = useState<Patient[]>([]);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [settings, setSettings] = useState<ClinicSettings>(DEFAULT_CLINIC_SETTINGS);
  const [exerciseDbAnimated, setExerciseDbAnimated] = useState<ExerciseItem[]>([]);
  const [customExercises, setCustomExercises] = useState<ExerciseItem[]>([]);
  const [customDailyLifeItems, setCustomDailyLifeItems] = useState<DailyLifeItem[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [chatTargetPatientId, setChatTargetPatientId] = useState<string | null>(null);
  const [openNewPatientModal, setOpenNewPatientModal] = useState(false);
  const [showNotifDropdown, setShowNotifDropdown] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Admin auth state (supports both Remember-Me 7-day localStorage and standard sessionStorage)
  const [isAdminAuth, setIsAdminAuth] = useState<boolean>(() => {
    try {
      return (
        sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true' ||
        isRememberedAdminValid()
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!isAdminAuth || isRememberedAdminValid()) return;
    const expire = () => {
      try {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
        localStorage.removeItem(ADMIN_SESSION_KEY);
      } catch {
        // ignore
      }
      setSessionToken('');
      setIsAdminAuth(false);
    };
    let timer = window.setTimeout(expire, 45 * 60 * 1000);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(expire, 45 * 60 * 1000);
    };
    const events = ['mousemove', 'keydown', 'touchstart', 'click'];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [isAdminAuth]);

  // Report print modal
  const [reportState, setReportState] = useState<{
    mode: ReportMode;
    patient?: Patient;
    program?: ExerciseProgram;
  } | null>(null);

  const refreshAll = async () => {
    const [pts, pkgs, st, cust, custDaily] = await Promise.all([
      loadPatients(),
      loadPackages(),
      loadSettings(),
      loadCustomExercises(),
      loadCustomDailyLifeItems(),
    ]);
    setPatients(pts);
    setPackages(pkgs);
    setSettings(st);
    setCustomExercises(cust);
    setCustomDailyLifeItems(custDaily);
  };

  useEffect(() => {
    refreshAll();
    // Load 118 real-human HD MP4 videos (Wger + YMove) + 1,500 smooth animated ExerciseDB GIFs (0 two-photo slideshows!)
    fetch('/data/exercisedb-gifs.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((data: ExerciseItem[]) => setExerciseDbAnimated(data))
      .catch(() => setExerciseDbAnimated([]));
  }, []);

  // Register network-only Service Worker once for real device notifications
  useEffect(() => {
    void registerNotificationSW();
  }, []);

  const handleAdminPushSubscribed = async (sub: NonNullable<Awaited<ReturnType<typeof subscribeDeviceToWebPush>>>) => {
    const latest = await loadSettings();
    const nextSubs = mergePushSubscription(latest.adminPushSubscriptions, sub);
    const updated = { ...latest, adminPushSubscriptions: nextSubs };
    await saveSettings(updated);
    setSettings(updated);
  };

  // Silently sync Admin device Web Push subscription once Admin logs in & permission is already granted
  useEffect(() => {
    if (!isAdminAuth) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    (async () => {
      const sub = await subscribeDeviceToWebPush();
      if (!sub) return;
      const latest = await loadSettings();
      const existing = latest.adminPushSubscriptions || [];
      if (!existing.some((x) => x.endpoint === sub.endpoint)) {
        const updated = { ...latest, adminPushSubscriptions: mergePushSubscription(existing, sub) };
        await saveSettings(updated);
        setSettings(updated);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminAuth]);

  // Real-time auto-sync (Supabase Realtime + 6s visible-tab fallback) while Admin panel is open
  useEffect(() => {
    if (!isAdminAuth) return;
    const sb = getSupabaseClient();
    let channel: ReturnType<NonNullable<typeof sb>['channel']> | null = null;
    if (sb) {
      try {
        channel = sb
          .channel('admin-patients-live')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'patients' },
            () => {
              refreshAll().catch(() => {});
            }
          )
          .subscribe();
      } catch {
        // Realtime unavailable (e.g. strict WebKit CSP); 6s polling fallback handles sync
        channel = null;
      }
    }

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshAll().catch(() => {});
      }
    }, 6000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshAll().catch(() => {});
      }
    };
    const onFocus = () => {
      refreshAll().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocus);

    return () => {
      window.clearInterval(poll);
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
  }, [isAdminAuth]);

  // Automatic weekly Google Drive backup (once per session when Admin logs in and backup is overdue)
  useEffect(() => {
    if (!isAdminAuth) return;
    if (!settings.driveAutoBackupEnabled || !settings.driveWebhookUrl?.trim()) return;
    const lastIso = settings.lastDriveBackupAt || getLastBackupAt();
    if (lastIso && daysSince(lastIso) < 7) return;
    const guardKey = 'fzt_auto_drive_backup_attempted';
    try {
      if (sessionStorage.getItem(guardKey)) return;
      sessionStorage.setItem(guardKey, '1');
    } catch {
      return;
    }
    (async () => {
      try {
        const json = await exportFullBackup();
        const res = await uploadFullBackupToDrive(settings, json);
        if (res.ok) {
          const updated = { ...settings, lastDriveBackupAt: new Date().toISOString() };
          await saveSettings(updated);
          setSettings(updated);
        }
      } catch {
        // silent fail; manual button remains available on Dashboard/Settings
      }
    })();
  }, [isAdminAuth, settings.driveAutoBackupEnabled, settings.driveWebhookUrl, settings.lastDriveBackupAt]);

  const allDailyLifeItems = useMemo(() => {
    const map = new Map<string, DailyLifeItem>();
    for (const item of DAILY_LIFE_CATALOG) map.set(item.id, item);
    for (const item of customDailyLifeItems) map.set(item.id, item);
    return Array.from(map.values());
  }, [customDailyLifeItems]);

  const allExercises = useMemo(() => {
    // Deduplicate by id so editing any built-in or custom exercise overrides it cleanly everywhere
    const map = new Map<string, ExerciseItem>();
    for (const ex of exerciseDbAnimated) map.set(ex.id, ex);
    for (const ex of PHYSIO_EXERCISES) map.set(ex.id, ex);
    for (const ex of customExercises) map.set(ex.id, ex);
    const merged = Array.from(map.values());
    // Keep custom & real HD MP4 videos prioritized at the top, followed by smooth animated GIFs
    return merged.sort((a, b) => {
      const score = (e: ExerciseItem) => (e.isCustom ? 4 : e.videoUrl ? 3 : e.id.startsWith('physio_') ? 2 : 1);
      return score(b) - score(a);
    });
  }, [customExercises, exerciseDbAnimated]);

  const activePatients = useMemo(
    () => patients.filter((p) => !p.deletedAt),
    [patients]
  );

  const { totalUnreadMessages, latestUnreadPatient } = useMemo(() => {
    let total = 0;
    let latestPat: Patient | null = null;
    let latestTs = 0;
    for (const p of activePatients) {
      const unreadMsgs = (p.messages || []).filter(
        (m) => m.sender === 'danisan' && !m.readByClinicianAt
      );
      if (unreadMsgs.length > 0) {
        total += unreadMsgs.length;
        const maxTs = Math.max(...unreadMsgs.map((m) => new Date(m.timestamp).getTime() || 0));
        if (maxTs >= latestTs) {
          latestTs = maxTs;
          latestPat = p;
        }
      }
    }
    return { totalUnreadMessages: total, latestUnreadPatient: latestPat };
  }, [activePatients]);

  const trashedPatients = useMemo(
    () => patients.filter((p) => Boolean(p.deletedAt)),
    [patients]
  );

  const selectedPatient = useMemo(
    () => activePatients.find((p) => p.id === selectedPatientId) || null,
    [activePatients, selectedPatientId]
  );

  const unreadPatients = useMemo(
    () => activePatients.filter((p) => p.hasUnreadSubmission),
    [activePatients]
  );

  const adminAlerts = useMemo(
    () => computeAdminClinicalAlerts(activePatients, trashedPatients),
    [activePatients, trashedPatients]
  );

  const urgentAlertCount = useMemo(
    () => adminAlerts.filter((a) => a.severity === 'urgent').length,
    [adminAlerts]
  );

  const totalBellBadge = unreadPatients.length + urgentAlertCount;

  // Fire real device notification ONLY for allowlisted & enabled patient events while Admin panel is open
  const seenActivityIdsRef = React.useRef<Set<string> | null>(null);
  const settingsRef = React.useRef(settings);
  settingsRef.current = settings;
  useEffect(() => {
    if (!isAdminAuth || activePatients.length === 0) return;
    if (seenActivityIdsRef.current === null) {
      const initial = new Set<string>();
      for (const p of activePatients) {
        for (const a of p.activities || []) initial.add(a.id);
      }
      seenActivityIdsRef.current = initial;
      return;
    }
    const seen = seenActivityIdsRef.current;
    for (const p of activePatients) {
      const unseenMeaningful = (p.activities || [])
        .filter((a) => !seen.has(a.id) && a.actor === 'danisan' && !isPassivePresenceAction(a.action))
        .slice(0, 3);
      for (const a of p.activities || []) seen.add(a.id);
      for (const act of unseenMeaningful) {
        const cat = classifyPatientActivityForNotification(act.action);
        if (!cat || !isAdminNotifEnabled(settingsRef.current, cat)) continue;
        void showLocalDeviceNotification(
          `${p.fullName}`,
          act.action + (act.detail ? ` — ${act.detail}` : ''),
          '/panel',
          `adm-act-${act.id}`
        );
      }
    }
  }, [isAdminAuth, activePatients]);

  // Once-daily urgent clinical/package summary notification (only if explicitly enabled in Settings)
  useEffect(() => {
    if (!isAdminAuth || urgentAlertCount === 0) return;
    if (!isAdminNotifEnabled(settings, 'dailyClinicalSummary')) return;
    const todayKey = new Date().toISOString().slice(0, 10);
    const urgentList = adminAlerts.filter((a) => a.severity === 'urgent');
    const preview = urgentList
      .slice(0, 2)
      .map((a) => `${a.patientName}: ${a.title}`)
      .join(' • ');
    void showLocalDeviceNotification(
      `🚨 ${urgentAlertCount} Acil Klinik Hatırlatma`,
      preview + (urgentList.length > 2 ? ` (+${urgentList.length - 2} diğer)` : ''),
      '/panel',
      `fzt-adm-daily-${todayKey}`
    );
  }, [isAdminAuth, urgentAlertCount, adminAlerts, settings]);

  const markAllUnreadRead = async () => {
    const targets = unreadPatients;
    if (targets.length === 0) return;
    for (const t of targets) {
      await savePatient({ ...t, hasUnreadSubmission: false });
    }
    await refreshAll();
  };

  const openPatientAndClearUnread = async (patientId: string) => {
    setSelectedPatientId(patientId);
    setShowNotifDropdown(false);
    const target = patients.find((p) => p.id === patientId);
    if (target?.hasUnreadSubmission) {
      const updated = { ...target, hasUnreadSubmission: false };
      const list = await savePatient(updated);
      setPatients(list);
    }
  };

  // Mandatory Dual-Role Login Gate: Patients NEVER see Admin panel
  if (!isAdminAuth) {
    return (
      <LoginPage
        settings={settings}
        onAdminLogin={(rememberMe) => {
          sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
          setRememberedAdmin(rememberMe);
          setIsAdminAuth(true);
        }}
        onPatientLogin={(p) => {
          navigate(`/danisan/${p.token}`);
        }}
      />
    );
  }

  const handleUpdatePatient = async (
    next: Patient,
    options?: { forceFields?: (keyof Patient)[] }
  ): Promise<boolean> => {
    const res = await savePatientWithStatus(next, options);
    setPatients(res.patients);
    return res.cloudSaved;
  };

  const handleDeletePatient = async (id: string) => {
    const list = await softDeletePatientById(id);
    setPatients(list);
    setSelectedPatientId(null);
  };

  const handleRestorePatient = async (id: string) => {
    const list = await restorePatientById(id);
    setPatients(list);
  };

  const handlePermanentDeletePatient = async (id: string) => {
    const list = await deletePatientById(id);
    setPatients(list);
    if (selectedPatientId === id) setSelectedPatientId(null);
  };

  const handleQuickAssignDailyLifeToPatient = async (patientId: string, item: DailyLifeItem) => {
    const p = patients.find((x) => x.id === patientId);
    if (!p) return;
    const now = new Date().toISOString();
    const basePlan: DailyLifePlan = p.draftDailyLifePlan || p.dailyLifePlan || {
      id: generateId('dlp'),
      patientId: p.id,
      title: `${p.fullName} — Günlük Yaşam & Ergonomi Rehberi`,
      generalNotes: '',
      warnings: '',
      createdAt: now,
      updatedAt: now,
      items: [],
    };
    if (basePlan.items.some((e) => e.sourceType === 'daily_life' && e.sourceId === item.id)) return;
    const nextPlan: DailyLifePlan = {
      ...basePlan,
      updatedAt: now,
      items: [
        ...basePlan.items,
        {
          id: generateId('dle'),
          sourceType: 'daily_life',
          sourceId: item.id,
          title: item.title,
          category: item.category,
          videoUrl: item.videoUrl,
          gifUrl: item.gifUrl,
          svgAnimationType: item.svgAnimationType,
          summary: item.summary,
          steps: item.steps,
          doList: item.doList,
          dontList: item.dontList,
          cautions: item.cautions,
          frequencyHint: item.frequencyHint,
          customNote: item.clinicianNote || '',
          priority: 'normal',
        },
      ],
    };
    await handleUpdatePatient(
      appendActivity({ ...p, draftDailyLifePlan: nextPlan }, 'fizyoterapist', 'Günlük Yaşam taslağına madde ekledi', item.title),
      { forceFields: ['draftDailyLifePlan'] }
    );
  };

  const handleQuickAssignExerciseToDailyLife = async (patientId: string, ex: ExerciseItem) => {
    const p = patients.find((x) => x.id === patientId);
    if (!p) return;
    const now = new Date().toISOString();
    const basePlan: DailyLifePlan = p.draftDailyLifePlan || p.dailyLifePlan || {
      id: generateId('dlp'),
      patientId: p.id,
      title: `${p.fullName} — Günlük Yaşam & Ergonomi Rehberi`,
      generalNotes: '',
      warnings: '',
      createdAt: now,
      updatedAt: now,
      items: [],
    };
    if (basePlan.items.some((e) => e.sourceType === 'exercise' && e.sourceId === ex.id)) return;
    const nextPlan: DailyLifePlan = {
      ...basePlan,
      updatedAt: now,
      items: [
        ...basePlan.items,
        {
          id: generateId('dle'),
          sourceType: 'exercise',
          sourceId: ex.id,
          title: ex.name,
          category: 'gunluk_alis',
          videoUrl: ex.videoUrl,
          gifUrl: ex.gifUrl,
          svgAnimationType: ex.svgAnimationType,
          summary: `${ex.region} • ${ex.muscle} için günlük yaşam destek videosu.`,
          steps: ex.instructions,
          cautions: ex.cautions,
          frequencyHint: 'Gün içinde ihtiyaç duyuldukça',
          customNote: ex.clinicianNote || '',
          priority: 'normal',
        },
      ],
    };
    await handleUpdatePatient(
      appendActivity({ ...p, draftDailyLifePlan: nextPlan }, 'fizyoterapist', 'Egzersiz videosunu Günlük Yaşam taslağına ekledi', ex.name),
      { forceFields: ['draftDailyLifePlan'] }
    );
  };

  const handleQuickAssignDailyLifeToProgram = async (patientId: string, item: DailyLifeItem) => {
    await handleQuickAssignExercise(patientId, {
      id: item.id,
      name: item.title,
      domain: item.category === 'hamilelik_anne' ? 'hamilelik' : 'postur',
      region: (item.targetRegions || [])[0] || 'Omurga & Ergonomi',
      muscle: (item.targetRegions || []).join(', ') || 'Günlük Yaşam',
      equipment: 'Günlük Ekipman',
      difficulty: 'Başlangıç',
      videoUrl: item.videoUrl,
      gifUrl: item.gifUrl,
      svgAnimationType: item.svgAnimationType,
      instructions: item.steps,
      cautions: item.cautions || '',
      clinicianNote: item.clinicianNote,
      pregnancySafe: Boolean(item.safeFor?.includes('hamilelik')),
      safeFor: item.safeFor,
      source: item.source,
    });
  };

  const handleQuickAssignExercise = async (patientId: string, ex: ExerciseItem) => {
    const p = patients.find((x) => x.id === patientId);
    if (!p) return;
    const now = new Date().toISOString();
    const existing = p.programs[0];
    if (existing?.exercises.some((r) => r.exerciseId === ex.id)) {
      return;
    }
    const row = {
      id: generateId('pe'),
      exerciseId: ex.id,
      exerciseName: ex.name,
      region: ex.region,
      videoUrl: ex.videoUrl,
      gifUrl: ex.gifUrl,
      photoFrames: ex.photoFrames,
      svgAnimationType: ex.svgAnimationType,
      block: 'ana' as const,
      sets: '3',
      reps: '12',
      holdSeconds: '3 sn',
      restSeconds: '45 sn',
      tempo: '2-2-3',
      rpe: 'RPE 6/10',
      daysOfWeek: ['Pzt', 'Çar', 'Cum', 'Paz'],
      frequency: 'Haftada 4 gün',
      instructions: ex.instructions,
      cautions: ex.cautions,
      customNote: ex.instructions[0] || ex.cautions || '',
    };
    const nextProgram: ExerciseProgram = existing
      ? { ...existing, updatedAt: now, exercises: [...existing.exercises, row] }
      : {
          id: generateId('prg'),
          patientId: p.id,
          title: `${p.fullName} — Egzersiz Programı`,
          phase: 'Faz 1',
          createdAt: now,
          updatedAt: now,
          validWeeks: 4,
          generalNotes: 'Hareketler ağrısız aralıkta yapılmalıdır.',
          warnings: p.anamnesis?.doctorRestrictions || '',
          exercises: [row],
        };
    const nextPrograms = existing
      ? [nextProgram, ...p.programs.slice(1)]
      : [nextProgram];
    const nextPatient = appendActivity(
      { ...p, programs: nextPrograms },
      'fizyoterapist',
      `Katalogdan egzersiz eklendi: ${ex.name}`
    );
    await handleUpdatePatient(nextPatient);
  };

  const NAV_ITEMS: { id: NavTab; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: 'dashboard', label: 'Genel Bakış', icon: LayoutDashboard },
    { id: 'patients', label: 'Danışanlar', icon: Users },
    { id: 'messages', label: 'Mesajlar', icon: MessageCircle, badge: totalUnreadMessages },
    { id: 'exercises', label: 'Egzersiz Kataloğu', icon: Dumbbell },
    { id: 'packages', label: 'Paket & Ücret', icon: Wallet },
    { id: 'settings', label: 'Ayarlar', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col md:flex-row">
      {/* iPad / Desktop Sidebar */}
      <aside className="no-print hidden md:flex md:w-64 lg:w-72 shrink-0 bg-white border-r border-[#E5E0D8] flex-col justify-between p-5 sticky top-0 h-screen">
        <div className="space-y-8">
          <BrandLogo size="md" subtitle="Fizyoterapi & Danışmanlık" />

          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = nav === item.id && !selectedPatientId;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSelectedPatientId(null);
                    setOpenNewPatientModal(false);
                    setNav(item.id);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-2xl text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#3B665B] text-white shadow-sm'
                      : 'text-[#4A5551] hover:bg-[#F3F7F5] hover:text-[#25423B]'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#D14334] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-4 text-xs text-[#384742] space-y-1">
          <div className="font-bold text-[#25423B]">iPad Uygulama İpucu</div>
          <p className="text-[11px] leading-relaxed">
            Safari’de <strong>Paylaş → Ana Ekrana Ekle</strong> seçeneğiyle iPad’e tam ekran uygulama olarak kurabilirsiniz.
          </p>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="no-print md:hidden bg-white border-b border-[#E5E0D8] px-3.5 py-2.5 flex items-center justify-between gap-2 sticky top-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          <BrandLogo size="sm" subtitle="Online Danışmanlık" />
          {isCloudEnabled() && (
            <span
              title="Canlı bağlantı aktif"
              className="w-2.5 h-2.5 rounded-full bg-[#16A34A] animate-pulse shrink-0"
            />
          )}
        </div>
        <div className="flex items-center gap-1.5 relative shrink-0">
          <button
            onClick={() => setShowNotifDropdown((s) => !s)}
            aria-label="Bildirimler"
            className="relative p-2 rounded-xl bg-[#FAF8F5] border border-[#E5E0D8] text-[#25423B] cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {totalBellBadge > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D14334] text-white text-[10px] font-bold flex items-center justify-center">
                {totalBellBadge}
              </span>
            )}
          </button>
          <button
            onClick={() => {
              sessionStorage.removeItem(ADMIN_SESSION_KEY);
              localStorage.removeItem(ADMIN_SESSION_KEY);
              setRememberedAdmin(false);
              setSessionToken('');
              setIsAdminAuth(false);
            }}
            aria-label="Çıkış Yap"
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-[#FDF4F2] border border-[#F2CFC9] text-[11px] font-bold text-[#9E3223] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Çıkış
          </button>
        </div>
      </header>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop / iPad Top Utility Bar */}
        <div className="no-print hidden md:flex items-center justify-between gap-4 px-8 py-3.5 bg-white/80 backdrop-blur-md border-b border-[#EAE5DC] sticky top-0 z-20">
          <div className="flex items-center gap-2 text-xs text-[#5C6763]">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-semibold ${
                isCloudEnabled()
                  ? 'bg-[#EBF2EF] text-[#25423B]'
                  : 'bg-[#FAF8F5] border border-[#E5E0D8] text-[#6C7773]'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              {isCloudEnabled() ? 'Bulut Aktif (Online Linkler Hazır)' : 'Yerel Mod (Ayarlar’dan Bulut Bağlanabilir)'}
            </span>
            {isCloudEnabled() && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#166534] text-[11px] font-bold">
                <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
                Canlı
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 relative">
            <button
              onClick={async () => {
                setRefreshing(true);
                await refreshAll();
                setTimeout(() => setRefreshing(false), 400);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#E5E0D8] text-xs font-semibold text-[#3B665B] cursor-pointer"
              title="Yeni gelen formları kontrol et"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Yenile
            </button>

            <button
              onClick={() => setShowNotifDropdown((s) => !s)}
              className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#E5E0D8] text-xs font-semibold text-[#1E2422] cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[#3B665B]" />
              Bildirimler
              {totalBellBadge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-[#D14334] text-white text-[10px] font-bold">
                  {totalBellBadge}
                </span>
              )}
            </button>

            <button
              onClick={() => {
                sessionStorage.removeItem(ADMIN_SESSION_KEY);
                localStorage.removeItem(ADMIN_SESSION_KEY);
                setRememberedAdmin(false);
                setSessionToken('');
                setIsAdminAuth(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FDF4F2] hover:bg-[#FCE2DC] border border-[#F2CFC9] text-xs font-semibold text-[#9E3223] cursor-pointer"
              title="Güvenli Çıkış"
            >
              <LogOut className="w-3.5 h-3.5" /> Çıkış
            </button>
          </div>
        </div>

        {/* Responsive Notifications Popover (works on iPhone, Android, iPad & Desktop!) */}
        {showNotifDropdown && (
          <>
            <div
              className="no-print fixed inset-0 z-40 bg-black/15 md:bg-transparent"
              onClick={() => setShowNotifDropdown(false)}
            />
            <div className="no-print fixed top-14 inset-x-3 md:inset-x-auto md:right-8 md:w-96 bg-white rounded-3xl border border-[#E5E0D8] shadow-2xl p-4 space-y-3 z-50 max-h-[78vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1E2422]">Gelen Danışan Bildirimleri</span>
                <div className="flex items-center gap-2">
                  {unreadPatients.length > 0 && (
                    <button
                      type="button"
                      onClick={() => { void markAllUnreadRead(); }}
                      className="text-[10px] font-bold text-[#3B665B] hover:underline cursor-pointer"
                    >
                      Tümünü Okundu İşaretle
                    </button>
                  )}
                  <span className="text-[11px] text-[#5C6763]">{unreadPatients.length} yeni</span>
                </div>
              </div>
              <NotificationPermissionBanner role="admin" compact showDeniedHint onSubscribed={handleAdminPushSubscribed} />
              {unreadPatients.length === 0 ? (
                <p className="text-xs text-[#6C7773] py-2 text-center">
                  Okunmamış yeni form bildirimi yok.
                </p>
              ) : (
                <div className="space-y-2 max-h-52 overflow-y-auto">
                  {unreadPatients.map((p) => {
                    const latestAct =
                      (p.activities || []).find(
                        (a) => a.actor === 'danisan' && !isPassivePresenceAction(a.action)
                      ) || p.activities?.[0];
                    return (
                      <div
                        key={p.id}
                        onClick={() => openPatientAndClearUnread(p.id)}
                        className="p-3 rounded-2xl bg-[#FDF4F2] border border-[#F2CFC9] hover:border-[#D14334] cursor-pointer space-y-0.5"
                      >
                        <div className="flex items-center justify-between text-xs gap-2">
                          <strong className="text-[#9E3223] truncate">{p.fullName}</strong>
                          <span className="text-[10px] text-[#6C7773] shrink-0">
                            {formatRelativeTr(p.lastPatientActivityAt)}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-[#4A2520]">
                          {latestAct?.action || 'Yeni form gönderdi'}
                        </div>
                        {latestAct?.detail && (
                          <div className="text-[10px] text-[#6E4429] line-clamp-2">
                            {latestAct.detail}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Proactive Clinical Reminders */}
              <div className="pt-2 border-t border-[#EAE5DC] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#1E2422]">Klinik Hatırlatmalar</span>
                  <span className="text-[11px] text-[#5C6763]">{adminAlerts.length} kayıt</span>
                </div>
                {adminAlerts.length === 0 ? (
                  <p className="text-xs text-[#6C7773] py-2 text-center">
                    Bekleyen klinik uyarı veya hatırlatma yok.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {adminAlerts.map((alert) => {
                      const cls =
                        alert.severity === 'urgent'
                          ? 'bg-[#FEF2F2] border-[#FECACA] hover:border-[#DC2626] text-[#991B1B]'
                          : alert.severity === 'warning'
                            ? 'bg-[#FFFBEB] border-[#FDE68A] hover:border-[#D97706] text-[#92400E]'
                            : 'bg-[#F0F7F5] border-[#CDE0D8] hover:border-[#3B665B] text-[#25423B]';
                      return (
                        <button
                          key={alert.id}
                          type="button"
                          onClick={() => {
                            if (alert.category === 'trash') {
                              setSelectedPatientId(null);
                              setNav('patients');
                              setShowNotifDropdown(false);
                            } else if (alert.patientId) {
                              void openPatientAndClearUnread(alert.patientId);
                            }
                          }}
                          className={`w-full text-left p-2.5 rounded-2xl border cursor-pointer transition-colors space-y-0.5 ${cls}`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <strong className="truncate">{alert.patientName}</strong>
                            <span className="text-[9px] font-bold uppercase shrink-0 opacity-80">
                              {alert.severity === 'urgent'
                                ? 'Acil'
                                : alert.severity === 'warning'
                                  ? 'Uyarı'
                                  : 'Bilgi'}
                            </span>
                          </div>
                          <div className="text-[11px] font-semibold">{alert.title}</div>
                          <div className="text-[10px] opacity-85 line-clamp-2">{alert.detail}</div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#EAE5DC] flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPatientId(null);
                    setNav('settings');
                    setShowNotifDropdown(false);
                  }}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#3B665B] hover:underline cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" /> Bildirim Tercihleri
                </button>
              </div>
            </div>
          </>
        )}

      <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-10 max-w-6xl w-full mx-auto overflow-x-hidden">
        {selectedPatient ? (
          <PatientDetailPage
            patient={selectedPatient}
            packages={packages}
            exercises={allExercises}
            dailyLifeItems={allDailyLifeItems}
            settings={settings}
            onUpdatePatient={handleUpdatePatient}
            onDeletePatient={handleDeletePatient}
            onBack={() => setSelectedPatientId(null)}
            onOpenReport={(mode, patient, program) =>
              setReportState({ mode, patient, program })
            }
          />
        ) : (
          <>
            {nav === 'dashboard' && (
              <div className="space-y-4">
                <NotificationPermissionBanner role="admin" onSubscribed={handleAdminPushSubscribed} />
                <DashboardPage
                  patients={activePatients}
                  settings={settings}
                  onSelectPatient={(id) => openPatientAndClearUnread(id)}
                  onUpdatePatient={async (p) => { await handleUpdatePatient(p); }}
                  onOpenSettings={() => {
                    setSelectedPatientId(null);
                    setNav('settings');
                  }}
                  onActivateLead={async (lead) => {
                    const activated = appendActivity(
                      { ...lead, status: 'aktif', hasUnreadSubmission: false },
                      'fizyoterapist',
                      'Ön talep onaylandı ve aktif danışan olarak başlatıldı'
                    );
                    await handleUpdatePatient(activated);
                    setSelectedPatientId(activated.id);
                  }}
                  onNewPatient={() => {
                    setNav('patients');
                    setOpenNewPatientModal(true);
                  }}
                  onPrintBlankAnamnesis={() => setReportState({ mode: 'anamnez_bos' })}
                />
              </div>
            )}
            {nav === 'patients' && (
              <PatientsListPage
                patients={activePatients}
                trashedPatients={trashedPatients}
                packages={packages}
                onSelectPatient={(id) => openPatientAndClearUnread(id)}
                onCreatePatient={async (p) => { await handleUpdatePatient(p); }}
                onRestorePatient={handleRestorePatient}
                onPermanentDeletePatient={handlePermanentDeletePatient}
                openNewModalInitially={openNewPatientModal}
                onCloseNewModal={() => setOpenNewPatientModal(false)}
              />
            )}
            {nav === 'messages' && (
              <AdminMessagesPage
                patients={activePatients}
                settings={settings}
                initialPatientId={chatTargetPatientId}
                onUpdatePatient={handleUpdatePatient}
                onOpenPatientFile={(id) => openPatientAndClearUnread(id)}
              />
            )}
            {nav === 'exercises' && (
              <ExerciseCatalogPage
                exercises={allExercises}
                dailyLifeItems={allDailyLifeItems}
                patients={activePatients}
                onSaveExercise={async (ex) => {
                  const next = await saveCustomExercise(ex);
                  setCustomExercises(next);
                }}
                onDeleteCustomExercise={async (id) => {
                  const next = await deleteCustomExercise(id);
                  setCustomExercises(next);
                }}
                onQuickAssignToPatient={handleQuickAssignExercise}
                onSaveDailyLifeItem={async (it) => {
                  const next = await saveCustomDailyLifeItem(it);
                  setCustomDailyLifeItems(next);
                }}
                onDeleteCustomDailyLifeItem={async (id) => {
                  const next = await deleteCustomDailyLifeItem(id);
                  setCustomDailyLifeItems(next);
                }}
                onQuickAssignDailyLifeToPatient={handleQuickAssignDailyLifeToPatient}
                onQuickAssignExerciseToDailyLife={handleQuickAssignExerciseToDailyLife}
                onQuickAssignDailyLifeToProgram={handleQuickAssignDailyLifeToProgram}
              />
            )}
            {nav === 'packages' && (
              <PackagesFinancePage
                packages={packages}
                patients={activePatients}
                onSavePackages={async (next) => {
                  await savePackages(next);
                  setPackages(next);
                }}
                onSelectPatient={(id) => openPatientAndClearUnread(id)}
              />
            )}
            {nav === 'settings' && (
              <SettingsPage
                settings={settings}
                packages={packages}
                patients={patients}
                onUpdatePatient={async (p) => { await handleUpdatePatient(p); }}
                onSaveSettings={async (next) => {
                  await saveSettings(next);
                  setSettings(next);
                }}
                onSavePackages={async (next) => {
                  await savePackages(next);
                  setPackages(next);
                }}
                onRefreshAll={refreshAll}
              />
            )}
          </>
        )}
      </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="no-print md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-[#E5E0D8] px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-6 gap-0.5 z-40 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = nav === item.id && !selectedPatientId;
          return (
            <button
              key={item.id}
              onClick={() => {
                setSelectedPatientId(null);
                setNav(item.id);
              }}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-0.5 py-1.5 min-h-[48px] rounded-xl text-[9.5px] sm:text-[10px] cursor-pointer transition-colors ${
                active ? 'bg-[#EBF2EF] text-[#1C352E] font-extrabold' : 'text-[#5C6763] font-semibold'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.badge && item.badge > 0 ? (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#D14334] text-white text-[9px] font-extrabold flex items-center justify-center">
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                ) : null}
              </div>
              <span className="truncate max-w-full">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating Unread Message Bubble */}
      {totalUnreadMessages > 0 && !(nav === 'messages' && !selectedPatient) && (
        <button
          type="button"
          onClick={() => {
            setSelectedPatientId(null);
            setChatTargetPatientId(latestUnreadPatient?.id || null);
            setNav('messages');
          }}
          className="no-print fixed z-40 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 md:bottom-6 md:right-6 inline-flex items-center gap-2.5 pl-3 pr-4 py-2.5 rounded-full bg-[#2B5046] hover:bg-[#1C352E] text-white shadow-xl border border-white/15 cursor-pointer transition-all max-w-[calc(100vw-1.5rem)]"
        >
          <span className="relative w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
            <MessageCircle className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D14334] text-white text-[10px] font-extrabold flex items-center justify-center">
              {totalUnreadMessages > 99 ? '99+' : totalUnreadMessages}
            </span>
          </span>
          <span className="text-left min-w-0 leading-tight">
            <span className="block text-xs font-extrabold whitespace-nowrap">
              {totalUnreadMessages} Yeni Mesaj
            </span>
            {latestUnreadPatient && (
              <span className="block text-[10px] text-[#DCE8E4] truncate max-w-[150px]">
                {latestUnreadPatient.fullName}
              </span>
            )}
          </span>
        </button>
      )}

      {/* Unified A4 Printable Report Modal */}
      {reportState && (
        <PrintableReport
          mode={reportState.mode}
          patient={
            reportState.patient
              ? activePatients.find((p) => p.id === reportState.patient?.id) || reportState.patient
              : undefined
          }
          program={reportState.program}
          exercises={allExercises}
          settings={settings}
          onUpdatePatient={async (p) => { await handleUpdatePatient(p); }}
          onClose={() => setReportState(null)}
        />
      )}
    </div>
  );
};

// Automatically detects newly deployed web bundles and reloads iPhone/Android Home Screen PWAs cleanly
const AppAutoUpdater: React.FC = () => {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') return;

    const getCurrentBundle = () => {
      const scripts = Array.from(document.querySelectorAll('script[src]'));
      for (const s of scripts) {
        const src = s.getAttribute('src') || '';
        const m = src.match(/\/assets\/index-[^"']+\.js/);
        if (m) return m[0];
      }
      return '';
    };

    const currentBundle = getCurrentBundle();
    if (!currentBundle) return;

    const checkForUpdate = async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      try {
        const res = await fetch(`/?_v=${Date.now()}`, { cache: 'no-store' });
        if (!res.ok) return;
        const html = await res.text();
        const m = html.match(/\/assets\/index-[^"']+\.js/);
        const liveBundle = m?.[0];
        if (!liveBundle || liveBundle === currentBundle) return;
        try {
          if (sessionStorage.getItem('fzt_reloaded_bundle') === liveBundle) return;
          sessionStorage.setItem('fzt_reloaded_bundle', liveBundle);
        } catch {
          return;
        }
        if ('caches' in window) {
          try {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          } catch {
            // ignore
          }
        }
        window.location.reload();
      } catch {
        // offline or transient network error
      }
    };

    const initTimer = window.setTimeout(() => {
      checkForUpdate().catch(() => {});
    }, 8000);
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        checkForUpdate().catch(() => {});
      }
    }, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate().catch(() => {});
      }
    };
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) {
        checkForUpdate().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  return null;
};

class GlobalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || '' };
  }

  componentDidCatch(error: Error) {
    console.error('Uygulama hatası:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-8 max-w-md w-full text-center space-y-4 shadow-sm">
            <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">
              Beklenmeyen bir hata oluştu
            </h1>
            <p className="text-xs text-[#5C6763] leading-relaxed">
              Bağlantı veya tarayıcı önbelleği kaynaklı geçici bir sorun oluştu. Verileriniz güvendedir; sayfayı yenileyerek devam edebilirsiniz.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-bold cursor-pointer"
            >
              Sayfayı Yenile
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  return (
    <GlobalErrorBoundary>
      <BrowserRouter>
        <AppAutoUpdater />
        <PwaReinstallPrompt />
        <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/giris" element={<ClinicianApp />} />
        <Route path="/panel" element={<ClinicianApp />} />
        <Route
          path="/danisan/:token"
          element={
            <PatientAuthGuard>
              <PublicPatientPortalPage />
            </PatientAuthGuard>
          }
        />
        <Route
          path="/form/anamnez/:token"
          element={
            <PatientAuthGuard>
              <PublicAnamnesisPage />
            </PatientAuthGuard>
          }
        />
        <Route
          path="/form/takip/:token"
          element={
            <PatientAuthGuard>
              <PublicFollowUpPage />
            </PatientAuthGuard>
          }
        />
        <Route
          path="/program/:token"
          element={
            <PatientAuthGuard>
              <PublicProgramPage />
            </PatientAuthGuard>
          }
        />
        <Route
          path="/gunluk-yasam/:token"
          element={
            <PatientAuthGuard>
              <PublicDailyLifePage />
            </PatientAuthGuard>
          }
        />
        <Route
          path="/danis/:token"
          element={
            <PatientAuthGuard>
              <PublicConsultPage />
            </PatientAuthGuard>
          }
        />
        <Route path="*" element={<LandingPage />} />
      </Routes>
      <InstallAppGuide />
    </BrowserRouter>
    </GlobalErrorBoundary>
  );
}

export default App;
