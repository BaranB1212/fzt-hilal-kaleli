import {
  AdminNotificationCategory,
  AdminNotificationPrefs,
  ClinicSettings,
  Patient,
  RedFlags,
} from '../types/clinic';
import { getExerciseAccessState, getSubscriptionStats } from '../components/PatientPackagesSection';
import { getTrashRemainingDays } from './storage';

export const DEFAULT_ADMIN_NOTIFICATION_PREFS: AdminNotificationPrefs = {
  newLead: true,
  anamnesis: true,
  followUp: true,
  message: true,
  workoutCompleted: true,
  homeService: true,
  accountChange: false,
  dailyClinicalSummary: false,
};

export const ADMIN_NOTIFICATION_OPTIONS: {
  key: AdminNotificationCategory;
  label: string;
  description: string;
}[] = [
  {
    key: 'newLead',
    label: 'Yeni Web Sitesi Talebi',
    description: 'Ana siteden yeni ön değerlendirme formu doldurulduğunda.',
  },
  {
    key: 'anamnesis',
    label: 'Yeni Anamnez Formu',
    description: 'Danışan anamnez gönderdiğinde (kırmızı bayrak / şiddetli ağrı öncelikli).',
  },
  {
    key: 'followUp',
    label: 'Haftalık / Aylık Kontrol Formu',
    description: 'Kontrol formu geldiğinde veya güncellendiğinde (yüksek ağrı / düşük uyum uyarılı).',
  },
  {
    key: 'message',
    label: 'Danışan Mesajları',
    description: 'Danışan portal üzerinden size yeni mesaj yazdığında.',
  },
  {
    key: 'workoutCompleted',
    label: 'Tamamlanan Egzersiz Seansları',
    description: 'Danışan bir egzersiz seansını bitirdiğinde (ağrı veya yapılamayan hareket bilgisiyle).',
  },
  {
    key: 'homeService',
    label: 'Evde Hizmet Bilgi Talebi',
    description: 'Kadın danışan evde manuel terapi / TENS / masaj için WhatsApp bilgisi istediğinde.',
  },
  {
    key: 'accountChange',
    label: 'Hesap & İletişim Değişiklikleri',
    description: 'Danışan telefon, e-posta, kullanıcı adı veya şifresini değiştirdiğinde.',
  },
  {
    key: 'dailyClinicalSummary',
    label: 'Günlük Acil Klinik Özeti',
    description: 'Paneli açtığınızda günde 1 kez acil uyarı/paket özet bildirimi göster (kapalıysa yalnızca Zil panelinde görünür).',
  },
];

export function isAdminNotifEnabled(
  settings: ClinicSettings | null | undefined,
  category?: AdminNotificationCategory
): boolean {
  if (!category) return true;
  return settings?.adminNotificationPrefs?.[category] ?? DEFAULT_ADMIN_NOTIFICATION_PREFS[category];
}

export interface AdminClinicalAlert {
  id: string;
  patientId?: string;
  patientName: string;
  severity: 'urgent' | 'warning' | 'info';
  category: 'clinical' | 'package' | 'finance' | 'inactivity' | 'trash';
  title: string;
  detail: string;
}

const PASSIVE_ACTIONS = new Set([
  'Danışan portalını görüntüledi',
  'Danışan portalında aktif',
  'Danışan portalına giriş yaptı',
  'Egzersiz programını açtı',
  'Egzersiz programında aktif',
  'Egzersiz seansını başlattı',
  'Canlı rehberli egzersiz seansını başlattı',
]);

/** Passive presence heartbeats that should NOT spam admin push/device notifications. */
export function isPassivePresenceAction(action?: string): boolean {
  if (!action) return true;
  return PASSIVE_ACTIONS.has(action.trim());
}

/**
 * Strict allowlist mapping a patient activity action string to a configurable
 * AdminNotificationCategory. Returns null for app entry, browsing, heartbeats,
 * workout start, etc. so zero unwanted notifications can ever fire.
 */
export function classifyPatientActivityForNotification(
  action?: string
): AdminNotificationCategory | null {
  if (!action) return null;
  const a = action.toLowerCase();
  if (a.includes('ön değerlendirme talebi')) return 'newLead';
  if (a.includes('anamnez formunu')) return 'anamnesis';
  if (a.includes('kontrol formunu') || a.includes('değerlendirme formunu')) return 'followUp';
  if (a.includes('mesaj gönderdi')) return 'message';
  if (a.includes('seansını tamamladı')) return 'workoutCompleted';
  if (a.includes('evde hizmet hakkında bilgi')) return 'homeService';
  if (a.includes('hesap ve iletişim bilgilerini güncelledi')) return 'accountChange';
  return null;
}

const RED_FLAG_LABELS: Record<keyof RedFlags, string> = {
  geceAgrisi: 'Gece ağrısı',
  uyusmaKarincalanma: 'Uyuşma / karıncalanma',
  gucKaybi: 'Güç kaybı',
  idrarDiskiKontrolKaybi: 'İdrar/dışkı kontrol kaybı',
  dengeKaybiBasDonmesi: 'Denge kaybı / baş dönmesi',
  aciklanamayanKiloKaybi: 'Açıklanamayan kilo kaybı',
  atesEnfeksiyon: 'Ateş / enfeksiyon',
  travmaDusme: 'Travma / düşme',
};

export function getActiveRedFlagLabels(redFlags?: RedFlags): string[] {
  if (!redFlags) return [];
  return (Object.keys(RED_FLAG_LABELS) as (keyof RedFlags)[])
    .filter((k) => Boolean(redFlags[k]))
    .map((k) => RED_FLAG_LABELS[k]);
}

function daysAgo(iso?: string): number {
  if (!iso) return Infinity;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return Infinity;
  return (Date.now() - ms) / 86400000;
}

/** Computes proactive clinical, package, finance, inactivity and trash alerts for Admin. */
export function computeAdminClinicalAlerts(
  activePatients: Patient[],
  trashedPatients: Patient[]
): AdminClinicalAlert[] {
  const alerts: AdminClinicalAlert[] = [];

  for (const p of activePatients) {
    // 1. Clinical red flags in unread anamnesis
    if (p.hasUnreadSubmission && p.anamnesis) {
      const flags = getActiveRedFlagLabels(p.anamnesis.redFlags);
      if (flags.length > 0) {
        alerts.push({
          id: `rf-${p.id}`,
          patientId: p.id,
          patientName: p.fullName,
          severity: 'urgent',
          category: 'clinical',
          title: `Kırmızı bayrak (${flags.length} bulgu)`,
          detail: flags.slice(0, 3).join(', ') + (flags.length > 3 ? ` +${flags.length - 3}` : ''),
        });
      }
    }

    // 1b. High pain in recent follow-up (≤ 7 days)
    const latestFollowUp = [...(p.followUps || [])]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
    if (latestFollowUp && daysAgo(latestFollowUp.date) <= 7 && latestFollowUp.vasPainCurrent >= 7) {
      alerts.push({
        id: `fu-pain-${latestFollowUp.id}`,
        patientId: p.id,
        patientName: p.fullName,
        severity: 'urgent',
        category: 'clinical',
        title: `Kontrolde yüksek ağrı (${latestFollowUp.vasPainCurrent}/10)`,
        detail: `${latestFollowUp.type === 'aylik' ? 'Aylık' : 'Haftalık'} kontrol • Uyum: %${latestFollowUp.adherencePercent}`,
      });
    }

    // 1c. High pain in recent workout session (≤ 3 days)
    const latestWorkout = [...(p.workoutLogs || [])]
      .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())[0];
    if (
      latestWorkout &&
      daysAgo(latestWorkout.completedAt) <= 3 &&
      typeof latestWorkout.overallPainAfter === 'number' &&
      latestWorkout.overallPainAfter >= 7
    ) {
      alerts.push({
        id: `wk-pain-${latestWorkout.id}`,
        patientId: p.id,
        patientName: p.fullName,
        severity: 'urgent',
        category: 'clinical',
        title: `Seans sonrası yüksek ağrı (${latestWorkout.overallPainAfter}/10)`,
        detail: `${latestWorkout.durationMinutes} dk egzersiz sonrası ağrı artışı`,
      });
    }

    // 2. Package expiry / remaining sessions
    for (const sub of p.subscriptions || []) {
      const st = getSubscriptionStats(sub);
      if (sub.status === 'iptal' || sub.status === 'donduruldu' || sub.status === 'durduruldu') {
        continue;
      }

      if (sub.status === 'aktif' && typeof st.remainingDays === 'number' && st.remainingDays <= 3) {
        alerts.push({
          id: `pkg-days-${sub.id}`,
          patientId: p.id,
          patientName: p.fullName,
          severity: st.remainingDays <= 1 ? 'urgent' : 'warning',
          category: 'package',
          title:
            st.remainingDays === 0
              ? `Paket süresi bugün doldu`
              : `Paket bitimine ${st.remainingDays} gün kaldı`,
          detail: sub.packageName,
        });
      }

      if (
        (sub.status === 'aktif' || sub.status === 'bekliyor') &&
        typeof st.remainingSessions === 'number' &&
        st.remainingSessions <= 1 &&
        st.effectiveStatus !== 'yandi'
      ) {
        alerts.push({
          id: `pkg-ses-${sub.id}`,
          patientId: p.id,
          patientName: p.fullName,
          severity: st.remainingSessions === 0 ? 'urgent' : 'warning',
          category: 'package',
          title:
            st.remainingSessions === 0
              ? 'Tüm seans hakları tamamlandı'
              : 'Son 1 seans hakkı kaldı',
          detail: sub.packageName,
        });
      } else if (
        sub.status === 'aktif' &&
        typeof st.validityDaysLeft === 'number' &&
        st.validityDaysLeft >= 0 &&
        st.validityDaysLeft <= 14 &&
        (st.remainingSessions ?? 0) > 0
      ) {
        alerts.push({
          id: `pkg-val-${sub.id}`,
          patientId: p.id,
          patientName: p.fullName,
          severity: st.validityDaysLeft <= 3 ? 'urgent' : 'warning',
          category: 'package',
          title: `6 ay kullanım sonuna ${st.validityDaysLeft} gün`,
          detail: `${sub.packageName} • Kalan: ${st.remainingSessions} seans`,
        });
      }
    }

    // 3. Active patient with 7+ days inactivity (no workout and no follow-up)
    const access = getExerciseAccessState(p);
    if (access.hasAccess && access.activeSub?.startedAt) {
      const startedDays = daysAgo(`${access.activeSub.startedAt}T00:00:00`);
      const lastWkDays = latestWorkout ? daysAgo(latestWorkout.completedAt) : Infinity;
      const lastFuDays = latestFollowUp ? daysAgo(latestFollowUp.date) : Infinity;
      const inactiveDays = Math.min(lastWkDays, lastFuDays);
      if (startedDays >= 5 && inactiveDays >= 7) {
        const displayDays = Number.isFinite(inactiveDays)
          ? Math.floor(inactiveDays)
          : Math.floor(startedDays);
        alerts.push({
          id: `inact-${p.id}`,
          patientId: p.id,
          patientName: p.fullName,
          severity: 'warning',
          category: 'inactivity',
          title: `${displayDays} gündür egzersiz/kontrol yok`,
          detail: 'Aktif paketli danışan — takip mesajı önerilir',
        });
      }
    }

    // 4. Unpaid balance
    const totalAgreedFromPayments = (p.payments || []).reduce((acc, r) => acc + (r.agreedAmount || 0), 0);
    const totalPaid = (p.payments || []).reduce((acc, r) => acc + (r.paidAmount || 0), 0);
    const totalDue = Math.max(p.agreedFee || 0, totalAgreedFromPayments);
    const balance = totalDue - totalPaid;
    if (balance > 0) {
      const currency = p.payments?.[0]?.currency || 'TL';
      alerts.push({
        id: `bal-${p.id}`,
        patientId: p.id,
        patientName: p.fullName,
        severity: 'info',
        category: 'finance',
        title: `Kalan ödeme: ${balance.toLocaleString('tr-TR')} ${currency}`,
        detail: `Toplam: ${totalDue.toLocaleString('tr-TR')} ${currency} • Alınan: ${totalPaid.toLocaleString('tr-TR')} ${currency}`,
      });
    }
  }

  // 5. Trash items about to be permanently deleted (<= 1 day left)
  for (const tp of trashedPatients) {
    const daysLeft = getTrashRemainingDays(tp.deletedAt);
    if (daysLeft <= 1) {
      alerts.push({
        id: `trash-${tp.id}`,
        patientName: tp.fullName,
        severity: 'warning',
        category: 'trash',
        title:
          daysLeft === 0
            ? 'Çöp kutusunda bugün kalıcı silinecek'
            : 'Çöp kutusunda 1 gün sonra silinecek',
        detail: 'Gerekirse Danışanlar → Çöp Kutusu bölümünden geri alabilirsiniz',
      });
    }
  }

  const rank = { urgent: 0, warning: 1, info: 2 };
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity]);
}
