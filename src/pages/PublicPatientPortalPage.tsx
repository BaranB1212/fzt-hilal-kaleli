import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ClipboardList,
  Dumbbell,
  Eye,
  EyeOff,
  FileText,
  HeartHandshake,
  Home,
  KeyRound,
  LogOut,
  MessageCircle,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { ClinicSettings, Patient, PatientMessage, ServicePackage } from '../types/clinic';
import {
  appendActivity,
  buildWhatsAppUrl,
  findPatientByToken,
  formatDateTr,
  generateId,
  getCachedPackages,
  getCachedPatientByToken,
  getCachedSettings,
  loadPackages,
  loadPatients,
  loadSettings,
  normalizeUsername,
  patchPatientFromPortal,
  recordPatientPresence,
} from '../lib/storage';
import { clearPatientSession, getRememberedPatient, setRememberedPatient } from '../lib/security';
import { triggerFreePushNotification } from '../lib/notifications';
import { BrandLogo } from '../components/BrandLogo';
import { AdherenceStreakCard } from '../components/AdherenceStreakCard';
import { PatientBottomNav } from '../components/PatientBottomNav';
import { NotificationPermissionBanner } from '../components/NotificationPermissionBanner';
import {
  mergePushSubscription,
  showLocalDeviceNotification,
  subscribeDeviceToWebPush,
} from '../lib/deviceNotifications';
import {
  getExerciseAccessState,
  getFollowUpAccessState,
  getSubscriptionStats,
  getSubscriptionTracking,
  resolveSubscriptionDisplay,
} from '../components/PatientPackagesSection';
import { getSupabaseClient } from '../lib/supabase';

export const PublicPatientPortalPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [msgText, setMsgText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Hesap bilgileri / iletişim / şifre düzenleme modalı
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [accountErr, setAccountErr] = useState('');
  const [accountSaved, setAccountSaved] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  // Bildirim merkezi (çan ikonu + geçmiş + onaylı temizleme)
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [confirmClearNotifs, setConfirmClearNotifs] = useState(false);
  const [clearingNotifs, setClearingNotifs] = useState(false);
  const [markingNotifs, setMarkingNotifs] = useState(false);

  // Guard polling/Realtime so background reads NEVER overwrite in-flight or just-completed user actions
  const inFlightWriteCountRef = React.useRef(0);
  const lastWriteAtRef = React.useRef(0);
  const canApplyBackgroundSync = () =>
    inFlightWriteCountRef.current === 0 && Date.now() - lastWriteAtRef.current >= 4500;

  const handleOpenAccount = () => {
    if (!patient) return;
    setNewFullName(patient.fullName || '');
    setNewPhone(patient.phone || patient.anamnesis?.contactPhone || '');
    setNewEmail(patient.email || '');
    setNewUsername(patient.username || '');
    setNewPassword(patient.password || '');
    setAccountErr('');
    setAccountSaved('');
    setShowAccountModal(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return;
    setAccountErr('');
    setAccountSaved('');
    const cleanName = newFullName.trim();
    const cleanPhone = newPhone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    const cleanEmail = newEmail.trim();
    const cleanUser = newUsername.trim();
    const cleanPass = newPassword.trim();
    if (cleanName.length < 2) {
      setAccountErr('Ad Soyad en az 2 karakter olmalıdır.');
      return;
    }
    if (phoneDigits.length < 10) {
      setAccountErr('Lütfen geçerli bir telefon numarası giriniz (en az 10 rakam).');
      return;
    }
    if (cleanEmail && !cleanEmail.startsWith('@') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAccountErr('Lütfen geçerli bir e-posta adresi giriniz (veya boş bırakabilirsiniz).');
      return;
    }
    if (cleanUser.length < 3) {
      setAccountErr('Kullanıcı adı en az 3 karakter olmalıdır.');
      return;
    }
    if (cleanPass.length < 4) {
      setAccountErr('Şifreniz en az 4 karakter olmalıdır.');
      return;
    }
    setSavingAccount(true);
    try {
      const allPts = await loadPatients();
      const normTarget = normalizeUsername(cleanUser);
      const conflict = allPts.find(
        (other) => other.id !== patient.id && normalizeUsername(other.username || '') === normTarget
      );
      if (conflict) {
        setAccountErr('Bu kullanıcı adı başka bir danışan tarafından kullanılıyor. Lütfen farklı bir kullanıcı adı seçin.');
        return;
      }
      const changedFields: string[] = [];
      if (cleanName !== patient.fullName) changedFields.push('Ad Soyad');
      if (cleanPhone !== (patient.phone || '')) changedFields.push('Telefon');
      if (cleanEmail !== (patient.email || '')) changedFields.push('E-posta');
      if (cleanUser !== (patient.username || '')) changedFields.push('Kullanıcı adı');
      if (cleanPass !== (patient.password || '')) changedFields.push('Şifre');
      const changeDetail = changedFields.length > 0 ? `Değişenler: ${changedFields.join(', ')}` : 'Bilgiler doğrulandı';

      const updated = await patchPatientFromPortal(patient.token, (latest) =>
        appendActivity(
          {
            ...latest,
            fullName: cleanName,
            phone: cleanPhone,
            email: cleanEmail,
            username: cleanUser,
            password: cleanPass,
            hasUnreadSubmission: true,
            anamnesis: latest.anamnesis
              ? { ...latest.anamnesis, contactPhone: cleanPhone }
              : latest.anamnesis,
          },
          'danisan',
          'Hesap ve iletişim bilgilerini güncelledi',
          changeDetail
        )
      );
      if (updated) {
        setPatient(updated);
        if (getRememberedPatient()?.token === updated.token) {
          setRememberedPatient({ token: updated.token, fullName: cleanName, username: cleanUser });
        }
        void triggerFreePushNotification(
          `👤 Hesap Bilgisi Güncellendi: ${cleanName}`,
          changeDetail,
          '/panel',
          'accountChange'
        );
      }
      setAccountSaved('Hesap ve iletişim bilgileriniz güvenle güncellendi ✓');
    } finally {
      setSavingAccount(false);
    }
  };

  const handleLogout = () => {
    clearPatientSession();
    navigate('/giris', { replace: true });
  };

  const refreshPortal = async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      const [p, pkgs, setts] = await Promise.all([
        findPatientByToken(token),
        loadPackages(),
        loadSettings(),
      ]);
      if (p) setPatient(p);
      setPackages(pkgs);
      setSettings(setts);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (searchParams.get('bildirim') === '1') {
      setConfirmClearNotifs(false);
      setShowNotifModal(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let active = true;
    const cached = token ? getCachedPatientByToken(token) : null;
    if (cached) {
      setPatient(cached);
      setPackages(getCachedPackages());
      setSettings(getCachedSettings());
      setLoading(false);
    }
    (async () => {
      try {
        const [p, pkgs, setts] = await Promise.all([
          token ? findPatientByToken(token) : Promise.resolve(null),
          loadPackages(),
          loadSettings(),
        ]);
        if (!active) return;
        if (p && canApplyBackgroundSync()) {
          setPatient(p);
          recordPatientPresence(p, 'Danışan portalını görüntüledi')
            .then((u) => {
              if (active && canApplyBackgroundSync()) setPatient(u);
            })
            .catch(() => {});
        }
        setPackages(pkgs);
        setSettings(setts);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  // Real-time auto-refresh (Supabase Realtime + 20s visible-tab fallback) + 90s live presence heartbeat
  useEffect(() => {
    if (!token) return;
    const sb = getSupabaseClient();
    let channel: ReturnType<NonNullable<typeof sb>['channel']> | null = null;
    if (sb) {
      try {
        channel = sb
          .channel(`patient-portal-${token}`)
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'patients', filter: `token=eq.${token}` },
            () => {
              if (!canApplyBackgroundSync()) return;
              findPatientByToken(token)
                .then((p) => {
                  if (p && canApplyBackgroundSync()) setPatient(p);
                })
                .catch(() => {});
            }
          )
          .subscribe();
      } catch {
        // Fallback polling continues safely on strict WebKit/iOS Safari
        channel = null;
      }
    }

    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible' && canApplyBackgroundSync()) {
        findPatientByToken(token)
          .then((p) => {
            if (p && canApplyBackgroundSync()) setPatient(p);
          })
          .catch(() => {});
      }
    }, 20_000);

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible' && canApplyBackgroundSync()) {
        findPatientByToken(token)
          .then((p) => {
            if (p && canApplyBackgroundSync()) {
              recordPatientPresence(p, 'Danışan portalında aktif').catch(() => {});
            }
          })
          .catch(() => {});
      }
    }, 90_000);

    const onVisible = () => {
      if (document.visibilityState === 'visible' && canApplyBackgroundSync()) {
        refreshPortal().catch(() => {});
      }
    };
    const onFocus = () => {
      if (canApplyBackgroundSync()) {
        refreshPortal().catch(() => {});
      }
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

  // Fire real device notification when a new unread notification arrives via Realtime/polling
  const seenNotifIdsRef = React.useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!patient) return;
    const list = patient.patientNotifications || [];
    if (seenNotifIdsRef.current === null) {
      seenNotifIdsRef.current = new Set(list.map((n) => n.id));
      return;
    }
    const seen = seenNotifIdsRef.current;
    for (const n of list) {
      if (seen.has(n.id)) continue;
      seen.add(n.id);
      if (!n.read) {
        void showLocalDeviceNotification(
          n.title,
          n.summary,
          `/danisan/${patient.token}`,
          `pat-ntf-${n.id}`
        );
      }
    }
  }, [patient]);

  const handlePatientPushSubscribed = async (
    sub: NonNullable<Awaited<ReturnType<typeof subscribeDeviceToWebPush>>>
  ) => {
    if (!token) return;
    const updated = await patchPatientFromPortal(token, (latest) => ({
      ...latest,
      pushSubscriptions: mergePushSubscription(latest.pushSubscriptions, sub),
    }));
    if (updated) setPatient(updated);
  };

  // Silently sync patient device Web Push subscription when permission is already granted
  useEffect(() => {
    if (!token || !patient) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    (async () => {
      const sub = await subscribeDeviceToWebPush();
      if (!sub) return;
      const existing = patient.pushSubscriptions || [];
      if (!existing.some((x) => x.endpoint === sub.endpoint)) {
        await handlePatientPushSubscribed(sub);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, Boolean(patient)]);

  const handleMarkNotificationsRead = async (notifId?: string) => {
    if (!patient || !patient.patientNotifications?.length || markingNotifs) return;
    setMarkingNotifs(true);
    // 0ms optimistic UI update so badge/cards react instantaneously with zero freeze
    setPatient((prev) =>
      prev
        ? {
            ...prev,
            patientNotifications: (prev.patientNotifications || []).map((n) =>
              !notifId || n.id === notifId ? { ...n, read: true } : n
            ),
          }
        : prev
    );
    inFlightWriteCountRef.current += 1;
    try {
      const updated = await patchPatientFromPortal(
        patient.token,
        (latest) => ({
          ...latest,
          patientNotifications: (latest.patientNotifications || []).map((n) =>
            !notifId || n.id === notifId ? { ...n, read: true } : n
          ),
        }),
        { forceFields: ['patientNotifications'] }
      );
      if (updated) setPatient(updated);
    } finally {
      lastWriteAtRef.current = Date.now();
      inFlightWriteCountRef.current = Math.max(0, inFlightWriteCountRef.current - 1);
      setMarkingNotifs(false);
    }
  };

  const handleDeleteSingleNotification = async (notifId: string) => {
    if (!patient) return;
    // 0ms optimistic removal
    setPatient((prev) =>
      prev
        ? {
            ...prev,
            patientNotifications: (prev.patientNotifications || []).filter((n) => n.id !== notifId),
          }
        : prev
    );
    inFlightWriteCountRef.current += 1;
    try {
      const updated = await patchPatientFromPortal(
        patient.token,
        (latest) => ({
          ...latest,
          patientNotifications: (latest.patientNotifications || []).filter((n) => n.id !== notifId),
        }),
        { forceFields: ['patientNotifications'] }
      );
      if (updated) setPatient(updated);
    } finally {
      lastWriteAtRef.current = Date.now();
      inFlightWriteCountRef.current = Math.max(0, inFlightWriteCountRef.current - 1);
    }
  };

  const handleClearAllNotifications = async () => {
    if (!patient || clearingNotifs) return;
    setClearingNotifs(true);
    setConfirmClearNotifs(false);
    // 0ms optimistic clear
    setPatient((prev) => (prev ? { ...prev, patientNotifications: [] } : prev));
    inFlightWriteCountRef.current += 1;
    try {
      const updated = await patchPatientFromPortal(
        patient.token,
        (latest) => ({
          ...latest,
          patientNotifications: [],
        }),
        { forceFields: ['patientNotifications'] }
      );
      if (updated) setPatient(updated);
    } finally {
      lastWriteAtRef.current = Date.now();
      inFlightWriteCountRef.current = Math.max(0, inFlightWriteCountRef.current - 1);
      setClearingNotifs(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !msgText.trim()) return;
    setSendingMsg(true);
    const newMsg: PatientMessage = {
      id: generateId('msg'),
      sender: 'danisan',
      text: msgText.trim(),
      timestamp: new Date().toISOString(),
      read: false,
    };
    const updated = await patchPatientFromPortal(patient.token, (latest) =>
      appendActivity(
        {
          ...latest,
          hasUnreadSubmission: true,
          messages: [...(latest.messages || []), newMsg],
        },
        'danisan',
        'Fzt. Hilal Kaleli’ye mesaj gönderdi',
        newMsg.text.slice(0, 80)
      )
    );
    if (updated) setPatient(updated);
    setMsgText('');
    setSendingMsg(false);
    triggerFreePushNotification(
      `Yeni Danışan Mesajı: ${patient.fullName}`,
      newMsg.text.slice(0, 120),
      '/panel',
      'message'
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-[#3B665B] font-medium">
        Danışan portalı yükleniyor...
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center max-w-md space-y-3">
          <div className="flex justify-center">
            <BrandLogo size="md" showText={false} />
          </div>
          <h1 className="font-editorial text-2xl font-bold">Danışan Bağlantısı Bulunamadı</h1>
          <p className="text-sm text-[#5C6763]">
            Lütfen Fzt. Hilal Kaleli ile iletişime geçerek size özel güncel bağlantınızı talep ediniz.
          </p>
        </div>
      </div>
    );
  }

  const hasAnamnesis = Boolean(patient.anamnesis);
  const activeProgram = patient.programs[0];
  const exerciseAccess = getExerciseAccessState(patient);
  const followUpAccess = getFollowUpAccessState(patient, packages);
  const isFemale = patient.anamnesis?.gender === 'Kadin';
  const homeServices = isFemale
    ? packages.filter((p) => p.active && p.category === 'evde_terapi')
    : [];
  const notifications = patient.patientNotifications || [];
  const unreadNotifs = notifications.filter((n) => !n.read);

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-24 md:pb-14 overflow-x-hidden">
      <header className="bg-gradient-to-r from-[#2B5046] to-[#1C352E] text-white px-4 sm:px-5 py-5 sm:py-6 shadow-sm">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <BrandLogo size="md" light subtitle="Kişiye Özel Online Fizyoterapi Portalı" />
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmClearNotifs(false);
                  setShowNotifModal(true);
                }}
                title="Bildirimler ve geçmiş bildirimler"
                aria-label="Bildirimler"
                className="relative inline-flex items-center justify-center min-h-[38px] min-w-[38px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifs.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D14334] text-white text-[10px] font-extrabold flex items-center justify-center animate-pulse">
                    {unreadNotifs.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => refreshPortal()}
                disabled={refreshing}
                title="Güncel programı ve bildirimleri yenile"
                className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Yenile
              </button>
              <button
                type="button"
                onClick={handleOpenAccount}
                className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" /> Hesabım
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-xl bg-[#D14334]/90 hover:bg-[#B01E14] text-white text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Çıkış
              </button>
            </div>
          </div>
          <div className="pt-2 border-t border-white/15 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-xs text-[#E7D3B0]">Hoş Geldiniz,</div>
              <h1 className="font-editorial text-3xl font-bold">{patient.fullName}</h1>
            </div>
            <span className="text-xs bg-white/15 px-3 py-1 rounded-full text-[#FAF8F5]">
              Tüm form ve egzersizleriniz tek yerde
            </span>
          </div>
        </div>
      </header>

      {/* Hesabım / İletişim & Şifre Düzenleme Modalı */}
      {showAccountModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAccount}
            className="bg-white rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">Hesap Bilgilerim</h2>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="p-1.5 rounded-xl hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#5C6763]">
              Ad soyad, telefon numarası, e-posta, kullanıcı adı ve şifrenizi buradan güncelleyebilirsiniz. Aynı kullanıcı adı başka bir danışanda varsa sistem sizi uyarır.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">Ad Soyad *</label>
                <input
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">Telefon Numarası (WhatsApp) *</label>
                <input
                  required
                  type="tel"
                  placeholder="05XX XXX XX XX"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">E-Posta Adresi</label>
                <input
                  type="text"
                  placeholder="ornek@mail.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">Kullanıcı Adı *</label>
                <input
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-base sm:text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">Yeni Şifre *</label>
                <div className="relative">
                  <input
                    required
                    type={showNewPass ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-base sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C7773] p-1 cursor-pointer"
                  >
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
            {accountErr && (
              <div className="text-xs font-semibold text-[#9E3223] bg-[#FDF4F2] border border-[#F2CFC9] rounded-xl p-3">
                {accountErr}
              </div>
            )}
            {accountSaved && (
              <div className="text-xs font-semibold text-[#1C5C3A] bg-[#EBF7F0] border border-[#A6D8BC] rounded-xl p-3">
                {accountSaved}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C6763] cursor-pointer"
              >
                Kapat
              </button>
              <button
                type="submit"
                disabled={savingAccount}
                className="px-5 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {savingAccount ? 'Kaydediliyor...' : 'Bilgileri Güncelle'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bildirim Geçmişi Modalı (Çan İkonundan Açılır) */}
      {showNotifModal && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-4"
          onClick={() => {
            setShowNotifModal(false);
            setConfirmClearNotifs(false);
          }}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#EFEAE0] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-[#2B5046] text-white flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-editorial text-xl font-bold text-[#1E2422]">
                    Bildirimler &amp; Geçmiş
                  </h2>
                  <p className="text-[11px] text-[#5C6763]">
                    {notifications.length > 0
                      ? `Toplam ${notifications.length} bildirim (${unreadNotifs.length} okunmamış)`
                      : 'Henüz kayıtlı bildirim yok'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowNotifModal(false);
                  setConfirmClearNotifs(false);
                }}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl hover:bg-[#F3F0EA] cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 pt-3">
              <NotificationPermissionBanner role="patient" compact showDeniedHint onSubscribed={handlePatientPushSubscribed} />
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {notifications.length === 0 ? (
                <div className="text-center py-10 space-y-2">
                  <Bell className="w-10 h-10 text-[#C8C2B8] mx-auto" />
                  <div className="text-sm font-bold text-[#4A5551]">Henüz bildiriminiz bulunmuyor.</div>
                  <p className="text-xs text-[#6C7773]">
                    Program güncellemeleri, paket başlangıcı ve seans kayıtları burada saklanır.
                  </p>
                </div>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-2xl border p-3.5 space-y-2 ${
                      n.read
                        ? 'bg-[#FAF8F5] border-[#EAE4DA]'
                        : 'bg-[#FFF9EE] border-[#E2C290] shadow-xs'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {!n.read && (
                            <span className="px-2 py-0.5 rounded-full bg-[#D14334] text-white text-[10px] font-bold">
                              YENİ
                            </span>
                          )}
                          <span className="text-xs font-bold text-[#1E2422]">{n.title}</span>
                        </div>
                        <div className="text-[11px] text-[#6C7773] mt-0.5">
                          {formatDateTr(n.createdAt)} • {n.summary}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!n.read && (
                          <button
                            type="button"
                            disabled={markingNotifs}
                            onClick={() => handleMarkNotificationsRead(n.id)}
                            className="text-[11px] font-bold text-[#3B665B] hover:underline cursor-pointer disabled:opacity-50"
                          >
                            Okundu ✓
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSingleNotification(n.id)}
                          title="Bu bildirimi sil"
                          aria-label="Bildirimi sil"
                          className="p-1.5 rounded-lg text-[#9E3223] hover:bg-[#FDF4F2] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {n.changes?.length > 0 && (
                      <ul className="space-y-1 pl-1 text-xs text-[#2B3D37] border-t border-[#F0EAE0] pt-2">
                        {n.changes.map((ch, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {ch}
                          </li>
                        ))}
                      </ul>
                    )}
                    {n.type === 'program_update' && exerciseAccess.hasAccess && (
                      <div className="pt-1">
                        <Link
                          to={`/program/${patient.token}`}
                          onClick={() => setShowNotifModal(false)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2B5046] hover:underline"
                        >
                          Programı Gör <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {(unreadNotifs.length > 0 || notifications.length > 0) && (
              <div className="p-4 border-t border-[#EFEAE0] bg-[#FAF8F5] space-y-2.5">
                {confirmClearNotifs ? (
                  <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#9E3223]">
                      Emin misiniz? Tüm geçmiş bildirimler silinecek.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmClearNotifs(false)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-[#DDD6CC] text-xs font-semibold text-[#4A5551] cursor-pointer"
                      >
                        Vazgeç
                      </button>
                      <button
                        type="button"
                        disabled={clearingNotifs}
                        onClick={handleClearAllNotifications}
                        className="px-3 py-1.5 rounded-xl bg-[#D14334] hover:bg-[#B01E14] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {clearingNotifs ? 'Siliniyor...' : 'Evet, Temizle'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {unreadNotifs.length > 0 ? (
                      <button
                        type="button"
                        disabled={markingNotifs}
                        onClick={() => handleMarkNotificationsRead()}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-2 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" /> Tümünü Okundu İşaretle
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#6C7773]">Tüm bildirimler okundu</span>
                    )}
                    {notifications.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setConfirmClearNotifs(true)}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-2 rounded-xl bg-white border border-[#F2CFC9] text-[#9E3223] hover:bg-[#FDF4F2] text-xs font-bold cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Geçmişi Temizle
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-5">
        <NotificationPermissionBanner role="patient" onSubscribed={handlePatientPushSubscribed} />
        {/* Kişiye Özel Okunmamış Bildirimler (Okundu deyince ana ekrandan kalkar, yukarıdaki Çan'da hep kalır) */}
        {unreadNotifs.length > 0 && (
          <section className="rounded-3xl border p-5 space-y-3 shadow-sm bg-gradient-to-br from-[#FFF9EE] to-[#FFFFFF] border-[#E0B77C]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="relative w-9 h-9 rounded-2xl bg-[#2B5046] text-white flex items-center justify-center">
                  <Bell className="w-4 h-4" />
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D14334] text-white text-[10px] font-extrabold flex items-center justify-center animate-pulse">
                    {unreadNotifs.length}
                  </span>
                </div>
                <div>
                  <h2 className="font-bold text-sm text-[#1E2422]">
                    {settings?.clinicianName || 'Fzt. Hilal Kaleli'}’den Yeni Bildirimler
                  </h2>
                  <p className="text-[11px] text-[#5C6763]">
                    {unreadNotifs.length} yeni güncellemeniz var • Okundu deyince yukarıdaki çan ikonunda saklanır.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={markingNotifs}
                onClick={() => handleMarkNotificationsRead()}
                className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1.5 rounded-full bg-[#2B5046] hover:bg-[#1C352E] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" /> Tümünü Okundu İşaretle
              </button>
            </div>

            <div className="space-y-2.5">
              {unreadNotifs.slice(0, 5).map((n) => (
                <div
                  key={n.id}
                  className="rounded-2xl border p-3.5 space-y-2 bg-white border-[#E2C290] shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded-full bg-[#D14334] text-white text-[10px] font-bold">
                          YENİ
                        </span>
                        <span className="text-xs font-bold text-[#1E2422]">{n.title}</span>
                      </div>
                      <div className="text-[11px] text-[#6C7773] mt-0.5">
                        {formatDateTr(n.createdAt)} • {n.summary}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleMarkNotificationsRead(n.id)}
                      className="shrink-0 text-[11px] font-bold text-[#3B665B] hover:underline cursor-pointer"
                    >
                      Okundu ✓
                    </button>
                  </div>
                  {n.changes?.length > 0 && (
                    <ul className="space-y-1 pl-1 text-xs text-[#2B3D37] border-t border-[#F0EAE0] pt-2">
                      {n.changes.map((ch, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {ch}
                        </li>
                      ))}
                    </ul>
                  )}
                  {n.type === 'program_update' && exerciseAccess.hasAccess && (
                    <div className="pt-1">
                      <Link
                        to={`/program/${patient.token}`}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2B5046] hover:underline"
                      >
                        Programı Gör <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Main Action Cards */}
        <div className={`grid grid-cols-1 ${followUpAccess.hasAnyTracking ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
          <Link
            to={`/form/anamnez/${patient.token}`}
            className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EBF2EF] text-[#2B5046] flex items-center justify-center">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-base text-[#1E2422]">1. Anamnez &amp; MR Formu</h2>
                <p className="text-xs text-[#5C6763] mt-1 leading-relaxed">
                  Sağlık geçmişinizi, ağrı haritanızı ve güncel MR/röntgen görsellerinizi doldurun veya güncelleyin.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-[#3B665B] pt-2 border-t border-[#F0ECE4]">
              <span className="inline-flex items-center gap-1">
                {hasAnamnesis ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#2E7D5B]" /> Dolduruldu (Güncelle)
                  </>
                ) : (
                  'Formu Doldur'
                )}
              </span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>

          {exerciseAccess.hasAccess ? (
            <Link
              to={`/program/${patient.token}`}
              className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#EBF2EF] text-[#2B5046] flex items-center justify-center">
                    <Dumbbell className="w-5 h-5" />
                  </div>
                  {exerciseAccess.remainingDays !== null && (
                    <span className="px-2.5 py-1 rounded-full bg-[#EBF7F0] text-[#1C5C3A] text-[10px] font-bold border border-[#A6D8BC]">
                      {exerciseAccess.remainingDays} gün kaldı
                    </span>
                  )}
                </div>
                <div>
                  <h2 className="font-bold text-base text-[#1E2422]">2. Egzersiz Programım</h2>
                  <p className="text-xs text-[#5C6763] mt-1 leading-relaxed">
                    {activeProgram
                      ? `${activeProgram.exercises.length} hareketlik canlı sesli & aynalı programınız hazır.`
                      : 'Anamneziniz incelendikten sonra programınız burada açılacaktır.'}
                  </p>
                  {activeProgram && (() => {
                    const dayMap = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
                    const todayLabel = dayMap[new Date().getDay()];
                    const withDays = activeProgram.exercises.filter(
                      (e) => Array.isArray(e.daysOfWeek) && e.daysOfWeek.length > 0
                    );
                    if (withDays.length === 0) return null;
                    const todayCount = withDays.filter((e) => e.daysOfWeek?.includes(todayLabel)).length;
                    return (
                      <div className="mt-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDF8F4] border border-[#E7D8C3] text-[10px] font-bold text-[#6B4A23]">
                        Bugün ({todayLabel}) planlı: {todayCount} hareket
                      </div>
                    );
                  })()}
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-[#3B665B] pt-2 border-t border-[#F0ECE4]">
                <span>{activeProgram ? 'Canlı Seansı Aç' : 'Bekleniyor'}</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          ) : (
            <div className="bg-[#FAF8F5] rounded-3xl border border-dashed border-[#D6CFC4] p-6 flex flex-col justify-between gap-4 opacity-90">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#ECE7DF] text-[#6E6A63] flex items-center justify-center">
                    <Dumbbell className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#FFF8EB] text-[#8A5A2B] text-[10px] font-bold border border-[#E5C9A8]">
                    {exerciseAccess.reason === 'paused'
                      ? 'Donduruldu / Durduruldu'
                      : exerciseAccess.reason === 'expired'
                        ? 'Süre Doldu'
                        : 'Kilitli'}
                  </span>
                </div>
                <div>
                  <h2 className="font-bold text-base text-[#4A4640]">2. Egzersiz Programım</h2>
                  <p className="text-xs text-[#6B655D] mt-1 leading-relaxed">
                    {exerciseAccess.reason === 'paused'
                      ? 'Paketiniz şu an dondurulmuş veya durdurulmuş durumda. Tekrar aktif edildiğinde programınız burada açılacaktır.'
                      : exerciseAccess.reason === 'expired'
                        ? 'Paket süreniz tamamlandı. Egzersizlerinize yeniden erişmek için Fzt. Hilal Kaleli ile iletişime geçebilirsiniz.'
                        : 'Paketiniz başlatıldığında egzersiz programınız burada açılacaktır.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-[#7C756C] pt-2 border-t border-[#E5E0D8]">
                <span>
                  {exerciseAccess.reason === 'paused'
                    ? 'Paket Durduruldu / Donduruldu'
                    : exerciseAccess.reason === 'expired'
                      ? 'Paket Yenileme Gerekli'
                      : 'Paket Başlatılması Bekleniyor'}
                </span>
              </div>
            </div>
          )}

          {exerciseAccess.hasAccess ? (
            <Link
              to={`/gunluk-yasam/${patient.token}`}
              className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#EEF5F2] text-[#2B5A4C] flex items-center justify-center">
                    <HeartHandshake className="w-5 h-5" />
                  </div>
                  {(patient.dailyLifePlan?.items.length || 0) > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-[#EBF7F0] text-[#1C5C3A] text-[10px] font-bold border border-[#A6D8BC]">
                      {patient.dailyLifePlan?.items.length} madde
                    </span>
                  )}
                </div>
                <div>
                  <h2 className="font-bold text-base text-[#1E2422]">Günlük Yaşam &amp; Ergonomi</h2>
                  <p className="text-xs text-[#5C6763] mt-1 leading-relaxed">
                    {(patient.dailyLifePlan?.items.length || 0) > 0
                      ? 'Mesleğinize ve günlük hayatınıza özel duruş, mouse/ekran, ev işi ve uyku videolarınız hazır.'
                      : 'Fzt. Hilal Kaleli size özel günlük yaşam ve ergonomi rehberinizi hazırladığında burada açılacaktır.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-[#3B665B] pt-2 border-t border-[#F0ECE4]">
                <span>{(patient.dailyLifePlan?.items.length || 0) > 0 ? 'Rehberi Aç' : 'Bekleniyor'}</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          ) : (
            <div className="bg-[#FAF8F5] rounded-3xl border border-dashed border-[#D6CFC4] p-6 flex flex-col justify-between gap-4 opacity-90">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-2xl bg-[#ECE7DF] text-[#6E6A63] flex items-center justify-center">
                    <HeartHandshake className="w-5 h-5" />
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-[#FFF8EB] text-[#8A5A2B] text-[10px] font-bold border border-[#E5C9A8]">
                    {exerciseAccess.reason === 'paused'
                      ? 'Donduruldu / Durduruldu'
                      : exerciseAccess.reason === 'expired'
                        ? 'Süre Doldu'
                        : 'Kilitli'}
                  </span>
                </div>
                <div>
                  <h2 className="font-bold text-base text-[#4A4640]">Günlük Yaşam &amp; Ergonomi</h2>
                  <p className="text-xs text-[#6B655D] mt-1 leading-relaxed">
                    Paketiniz aktif olduğunda kişiye özel günlük yaşam ve ergonomi videolarınız burada açılacaktır.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-[#7C756C] pt-2 border-t border-[#E5E0D8]">
                <span>Paket Aktivasyonu Gerekli</span>
              </div>
            </div>
          )}

          {followUpAccess.hasAnyTracking && (
            <Link
              to={`/form/takip/${patient.token}`}
              className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-[#FDF8F4] text-[#8A4F2B] flex items-center justify-center">
                  <Activity className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-base text-[#1E2422]">
                    {followUpAccess.canMonthly
                      ? '3. Haftalık / Aylık Kontrol'
                      : '3. Haftalık Kontrol'}
                  </h2>
                  <p className="text-xs text-[#5C6763] mt-1 leading-relaxed">
                    Güncel ağrı skorunuzu, egzersiz uyumunuzu ve isterseniz gelişim fotoğrafınızı paylaşın.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-bold text-[#8A4F2B] pt-2 border-t border-[#F0ECE4]">
                <span>Kontrol Gönder ({patient.followUps.length})</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          )}

          {/* Fizyoterapistime Danış (Mesaj + Dosya/Fotoğraf) */}
          {(() => {
            const unreadMsgs = (patient.messages || []).filter(
              (m) => m.sender === 'fizyoterapist' && !m.readByPatientAt
            ).length;
            return (
              <Link
                to={`/danis/${patient.token}`}
                className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-11 h-11 rounded-2xl bg-[#EBF2EF] text-[#2B5046] flex items-center justify-center">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    {unreadMsgs > 0 && (
                      <span className="px-2.5 py-1 rounded-full bg-[#D14334] text-white text-[10px] font-bold">
                        {unreadMsgs} Yeni Mesaj
                      </span>
                    )}
                  </div>
                  <div>
                    <h2 className="font-bold text-base text-[#1E2422]">Fizyoterapistime Danış</h2>
                    <p className="text-xs text-[#5C6763] mt-1 leading-relaxed">
                      Fzt. Hilal Kaleli’ye doğrudan mesaj, fotoğraf veya PDF/dosya gönderip yanıtlarını takip edin.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs font-bold text-[#2B5046] pt-2 border-t border-[#F0ECE4]">
                  <span>{unreadMsgs > 0 ? 'Yeni Mesajı Aç' : 'Mesajlaşmayı Aç'}</span>
                  <ArrowRight className="w-4 h-4" />
                </div>
              </Link>
            );
          })()}
        </div>

        {/* Danışan İlerleme Konumu & Aktif Paketlerim */}
        {(() => {
          const totalWorkouts = (patient.workoutLogs || []).length;
          const totalMinutes = (patient.workoutLogs || []).reduce((s, l) => s + (l.durationMinutes || 0), 0);
          const initialVas = patient.anamnesis?.vasPainActivity;
          const latestVas =
            patient.followUps[0]?.vasPainCurrent ??
            patient.workoutLogs?.[0]?.overallPainAfter ??
            initialVas;
          const vasDrop =
            typeof initialVas === 'number' && typeof latestVas === 'number'
              ? initialVas - latestVas
              : null;
          const activeSubs = (patient.subscriptions || []).filter((s) => s.status !== 'iptal');

          return (
            <section className="space-y-4">
              {/* Recovery Progress KPIs */}
              <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-editorial text-xl font-bold text-[#1E2422]">
                      İyileşme Yolculuğunuz &amp; İlerleme Konumunuz
                    </h2>
                    <p className="text-xs text-[#5C6763]">
                      Kayıt tarihiniz: <strong>{formatDateTr(patient.createdAt)}</strong> • Tüm seans ve ağrı ilerlemeniz burada otomatik takip edilir.
                    </p>
                  </div>
                  {vasDrop !== null && vasDrop > 0 && (
                    <span className="px-3 py-1 rounded-full bg-[#EBF7F0] text-[#1C5C3A] text-xs font-bold border border-[#A6D8BC]">
                      ↓ Ağrı Skoru {initialVas}/10 → {latestVas}/10 Düştü!
                    </span>
                  )}
                </div>

                <div
                  className={`grid grid-cols-2 ${
                    followUpAccess.hasAnyTracking || patient.followUps.length > 0
                      ? 'sm:grid-cols-4'
                      : 'sm:grid-cols-3'
                  } gap-3`}
                >
                  <div className="bg-[#F3F7F5] rounded-2xl p-3.5 border border-[#DDE7E2]">
                    <div className="text-[11px] font-semibold text-[#3B665B]">Tamamlanan Seans</div>
                    <div className="font-editorial text-2xl font-bold text-[#1C352E] mt-0.5">
                      {totalWorkouts} Seans
                    </div>
                  </div>
                  <div className="bg-[#FAF8F5] rounded-2xl p-3.5 border border-[#E5E0D8]">
                    <div className="text-[11px] font-semibold text-[#5C6763]">Toplam Egzersiz</div>
                    <div className="font-editorial text-2xl font-bold text-[#1E2422] mt-0.5">
                      {totalMinutes} dk
                    </div>
                  </div>
                  <div className="bg-[#FDF8F4] rounded-2xl p-3.5 border border-[#EEDACA]">
                    <div className="text-[11px] font-semibold text-[#8A4F2B]">Güncel Ağrı (VAS)</div>
                    <div className="font-editorial text-2xl font-bold text-[#8A4F2B] mt-0.5">
                      {typeof latestVas === 'number' ? `${latestVas} / 10` : '—'}
                    </div>
                  </div>
                  {(followUpAccess.hasAnyTracking || patient.followUps.length > 0) && (
                    <div className="bg-[#FAF8F5] rounded-2xl p-3.5 border border-[#E5E0D8]">
                      <div className="text-[11px] font-semibold text-[#5C6763]">Kontrol Sayısı</div>
                      <div className="font-editorial text-2xl font-bold text-[#1E2422] mt-0.5">
                        {patient.followUps.length} Kontrol
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Patient's Own Active Packages & Remaining Days/Sessions + 6-Month Validity + Session History */}
              {activeSubs.length > 0 && (
                <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-editorial text-xl font-bold text-[#1E2422]">
                      Aktif Paketlerim &amp; Kalan Haklarım
                    </h2>
                    <span className="text-[11px] font-semibold text-[#5C6763]">
                      Seanslı paketlerde 6 aylık kullanım süresi geçerlidir
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeSubs.map((sub) => {
                      const st = getSubscriptionStats(sub);
                      const progressPct =
                        typeof sub.totalSessions === 'number' && sub.totalSessions > 0
                          ? Math.min(100, Math.round((st.usedSessions / sub.totalSessions) * 100))
                          : null;
                      return (
                        <div
                          key={sub.id}
                          className={`rounded-2xl border p-4 space-y-2 ${
                            st.effectiveStatus === 'yandi'
                              ? 'border-[#E6A399] bg-[#FDF4F2]'
                              : sub.category === 'evde_terapi'
                                ? 'border-[#E6CBB5] bg-[#FDF9F5]'
                                : 'border-[#DDE7E2] bg-[#FAF8F5]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full text-white ${
                                sub.category === 'evde_terapi' ? 'bg-[#8A4F2B]' : 'bg-[#2B5046]'
                              }`}
                            >
                              {sub.category === 'evde_terapi' ? 'Evde Hizmet' : 'Online Paket'}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                st.effectiveStatus === 'yandi'
                                  ? 'bg-[#B42318] text-white'
                                  : st.effectiveStatus === 'aktif'
                                    ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                                    : st.effectiveStatus === 'donduruldu'
                                      ? 'bg-[#E0F2FE] text-[#075985]'
                                      : st.effectiveStatus === 'durduruldu'
                                        ? 'bg-[#FEE2E2] text-[#991B1B]'
                                        : st.effectiveStatus === 'tamamlandi'
                                          ? 'bg-[#E5E0D8] text-[#4A5551]'
                                          : 'bg-[#FFF8EB] text-[#8A5A2B]'
                              }`}
                            >
                              {st.effectiveStatus === 'yandi'
                                ? 'Kullanım Süresi Doldu'
                                : st.effectiveStatus === 'aktif'
                                  ? 'Aktif'
                                  : st.effectiveStatus === 'donduruldu'
                                    ? 'Donduruldu'
                                    : st.effectiveStatus === 'durduruldu'
                                      ? 'Durduruldu'
                                      : st.effectiveStatus === 'tamamlandi'
                                        ? 'Tamamlandı'
                                        : 'Başlatılacak'}
                            </span>
                          </div>
                          {(() => {
                            const disp = resolveSubscriptionDisplay(sub, packages);
                            const tr = getSubscriptionTracking(sub, packages);
                            return (
                              <>
                                <div className="font-bold text-sm text-[#1E2422]">{disp.name}</div>
                                {disp.content && (
                                  <p className="text-[11px] text-[#5C6763] leading-relaxed">{disp.content}</p>
                                )}
                                {typeof disp.finalPrice === 'number' && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                    {disp.basePrice && disp.basePrice > disp.finalPrice ? (
                                      <>
                                        <span className="line-through text-[#7A8480]">
                                          {disp.basePrice.toLocaleString('tr-TR')} {disp.currency}
                                        </span>
                                        <span className="font-bold text-[#1C5C3A] bg-[#EBF7F0] border border-[#A6D8BC] px-2 py-0.5 rounded-full">
                                          {disp.finalPrice.toLocaleString('tr-TR')} {disp.currency}
                                        </span>
                                        {disp.discountPercent > 0 && (
                                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E]">
                                            %{disp.discountPercent} İskonto
                                          </span>
                                        )}
                                        {disp.campaignLabel && (
                                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FCECF0] text-[#9D2B4C]">
                                            {disp.campaignLabel}
                                          </span>
                                        )}
                                      </>
                                    ) : (
                                      <span className="font-bold text-[#25423B]">
                                        {disp.finalPrice.toLocaleString('tr-TR')} {disp.currency}
                                      </span>
                                    )}
                                  </div>
                                )}
                                {(tr.includesWeeklyTracking || tr.includesMonthlyTracking) && (
                                  <div className="flex flex-wrap gap-1">
                                    <span
                                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                        tr.includesMonthlyTracking
                                          ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                                          : 'bg-[#EFF6FF] text-[#1D4ED8]'
                                      }`}
                                    >
                                      {tr.includesMonthlyTracking
                                        ? 'Aylık + Haftalık Takip Dahil'
                                        : 'Haftalık Takip Dahil'}
                                    </span>
                                  </div>
                                )}
                              </>
                            );
                          })()}
                          {st.remainingDays !== null && (
                            <div className="text-xs font-bold text-[#25423B]">
                              Kalan Süre: {st.remainingDays} Gün{' '}
                              {st.endDateIso ? `(Bitiş: ${formatDateTr(st.endDateIso)})` : ''}
                            </div>
                          )}
                          {st.remainingSessions !== null && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs font-bold">
                                <span className={st.isExpired ? 'text-[#B42318] line-through' : 'text-[#8A4F2B]'}>
                                  Kalan Hak: {st.remainingSessions} / {sub.totalSessions} Seans
                                </span>
                                <span className="text-[#5C6763] font-semibold">
                                  {st.usedSessions} tamamlandı
                                </span>
                              </div>
                              {progressPct !== null && (
                                <div className="w-full h-2 rounded-full bg-white border border-[#E6CBB5] overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${st.isExpired ? 'bg-[#B42318]' : 'bg-[#8A4F2B]'}`}
                                    style={{ width: `${progressPct}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          )}
                          {st.expiresAtIso && (
                            <div
                              className={`text-[11px] rounded-xl px-2.5 py-1.5 font-semibold ${
                                st.isExpired
                                  ? 'bg-[#FEE2E2] text-[#991B1B]'
                                  : st.isExpiringSoon
                                    ? 'bg-[#FEF3C7] text-[#92400E]'
                                    : 'bg-white text-[#4A5551] border border-[#EAE4DA]'
                              }`}
                            >
                              {st.isExpired
                                ? `6 aylık kullanım süresi (${formatDateTr(st.expiresAtIso)}) dolduğu için kalan seans hakkı sona ermiştir.`
                                : `Son Kullanım Tarihi: ${formatDateTr(st.expiresAtIso)} (${st.validityDaysLeft} gün kaldı)`}
                            </div>
                          )}
                          {sub.sessionLogs && sub.sessionLogs.length > 0 && (
                            <div className="pt-2 border-t border-[#EAE4DA] space-y-1">
                              <div className="text-[10px] font-bold uppercase text-[#5C6763]">
                                Tamamlanan Hizmet Tarihleriniz
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {sub.sessionLogs.map((log, i) => (
                                  <span
                                    key={log.id}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-[#E5E0D8] text-[10px] text-[#25423B]"
                                  >
                                    <strong className="text-[#8A4F2B]">#{sub.sessionLogs.length - i}</strong>
                                    <span>{formatDateTr(log.date)}</span>
                                    {log.note && <span className="text-[#5C6763]">• {log.note}</span>}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          );
        })()}

        {/* 30-Day Adherence Calendar & Streak */}
        <AdherenceStreakCard workoutLogs={patient.workoutLogs} />

        {/* Clinician Evaluation Note for Patient (if written) */}
        {patient.clinicianReport && (
          <div className="bg-white rounded-3xl border border-[#DDE7E2] p-6 sm:p-7 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-[#2B5046]">
              <FileText className="w-5 h-5" />
              <h2 className="font-editorial text-2xl font-bold">
                Fzt. Hilal Kaleli’nin Değerlendirme Notu
              </h2>
            </div>
            <div className="text-sm text-[#2E3834] leading-relaxed whitespace-pre-line">
              {patient.clinicianReport}
            </div>
            <div className="text-[11px] text-[#6C7773] pt-2 border-t border-[#F0ECE4]">
              Son güncelleme: {formatDateTr(patient.lastClinicianTouchAt)}
            </div>
          </div>
        )}

        {/* FEMALE-ONLY HOME THERAPY SERVICES SHOWCASE (Strictly hidden for Male patients!) */}
        {isFemale && homeServices.length > 0 && (
          <div className="bg-gradient-to-br from-[#FDF8F4] to-[#FAF3EB] rounded-3xl border border-[#E6CBB5] p-6 space-y-4 shadow-sm">
            <div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#8A4F2B] text-white text-[10px] font-bold">
                <Home className="w-3 h-3" /> Kadın Danışanlara Özel Evde Terapi Hizmetleri
              </span>
              <h2 className="font-editorial text-2xl font-bold text-[#4A2E1B] mt-1">
                Evde Manuel Terapi, TENS Elektroterapi &amp; Perküsif Masaj
              </h2>
              <p className="text-xs text-[#6E4429] mt-0.5">
                Online programınızı hızlandırmak için ev konforunda birebir manuel terapi, ağrı kesici TENS akımı ve profesyonel masaj tabancası seansları hakkında bilgi alabilirsiniz.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {homeServices.map((srv) => {
                const waMsg = `Merhaba Fzt. Hilal Kaleli, ben ${patient.fullName}. "${srv.name}" (${srv.price.toLocaleString('tr-TR')} ${srv.currency}) hizmeti hakkında detaylı bilgi ve randevu almak istiyorum.`;
                return (
                  <div
                    key={srv.id}
                    className="bg-white rounded-2xl border border-[#E6CBB5] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-[#8A4F2B]">
                          {srv.durationLabel}
                        </span>
                        <span className="font-editorial text-lg font-bold text-[#8A4F2B] shrink-0">
                          {srv.price.toLocaleString('tr-TR')} {srv.currency}
                        </span>
                      </div>
                      <h3 className="font-bold text-sm text-[#1E2422]">{srv.name}</h3>
                      <p className="text-[11px] text-[#5C6763] leading-relaxed">{srv.sessionsInfo}</p>
                    </div>
                    <a
                      href={buildWhatsAppUrl(settings?.phone || '', waMsg)}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => {
                        void patchPatientFromPortal(patient.token, (latest) =>
                          appendActivity(
                            { ...latest, hasUnreadSubmission: true },
                            'danisan',
                            `Evde hizmet hakkında bilgi talep etti: ${srv.name}`,
                            `${srv.price.toLocaleString('tr-TR')} ${srv.currency}`
                          )
                        ).then((u) => { if (u) setPatient(u); });
                        void triggerFreePushNotification(
                          `🏠 Evde Hizmet Bilgi Talebi: ${patient.fullName}`,
                          `${srv.name} (${srv.price.toLocaleString('tr-TR')} ${srv.currency}) için bilgi istedi.`,
                          '/panel',
                          'homeService'
                        );
                      }}
                      className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl bg-[#25D366] hover:bg-[#1EB958] text-white text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Detaylı Bilgi Al (WhatsApp)
                    </a>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick 2-Way Clinical Message Box */}
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl font-bold text-[#1E2422]">
                Fzt. Hilal Kaleli’ye Hızlı Soru / Mesaj
              </h2>
              <p className="text-xs text-[#5C6763]">
                Egzersizlerinizle ilgili aklınıza takılanları buradan doğrudan iletebilirsiniz.
              </p>
            </div>
          </div>

          {(patient.messages || []).length > 0 && (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {(patient.messages || []).map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-2xl text-xs max-w-[85%] ${
                    m.sender === 'danisan'
                      ? 'ml-auto bg-[#EBF2EF] text-[#1C352E]'
                      : 'mr-auto bg-[#FAF8F5] border border-[#E5E0D8] text-[#1E2422]'
                  }`}
                >
                  <div className="font-bold text-[10px] mb-0.5 opacity-75">
                    {m.sender === 'danisan' ? 'Siz' : 'Fzt. Hilal Kaleli'} • {formatDateTr(m.timestamp)}
                  </div>
                  <div className="leading-relaxed whitespace-pre-line">{m.text}</div>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleSendMessage} className="flex gap-2">
            <input
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="Örn. 3. egzersizde dizimde hafif çekme oldu, devam edeyim mi?"
              className="flex-1 px-4 py-2.5 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm outline-none focus:border-[#3B665B]"
            />
            <button
              type="submit"
              disabled={sendingMsg || !msgText.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> Gönder
            </button>
          </form>
        </div>
      </main>

      {/* Mobil Alt Sabit Uygulama Barı (iPhone / Android) */}
      <PatientBottomNav
        token={patient.token}
        patient={patient}
        packages={packages}
        activeTab={showNotifModal ? 'bildirim' : 'portal'}
        onOpenNotifications={() => {
          setConfirmClearNotifs(false);
          setShowNotifModal(true);
        }}
        onSelectTab={() => {
          setShowNotifModal(false);
          setConfirmClearNotifs(false);
        }}
      />
    </div>
  );
};
