import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Home,
  MessageCircle,
  Package,
  Pause,
  Pencil,
  Play,
  Plus,
  SlidersHorizontal,
  Square,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  Patient,
  PatientNotification,
  PatientPackageSubscription,
  ServicePackage,
} from '../types/clinic';
import { appendActivity, buildWhatsAppUrl, formatDateTr, generateId } from '../lib/storage';
import { sendWebPush } from '../lib/deviceNotifications';

export const DEFAULT_SESSION_VALIDITY_DAYS = 180; // 6 ay kullanım hakkı

export function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return baseIso;
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function inferPackageMetrics(pkg?: ServicePackage): {
  category: 'online' | 'evde_terapi';
  durationDays?: number;
  totalSessions?: number;
  validityDays?: number;
} {
  if (!pkg) return { category: 'online', durationDays: 30 };
  const cat = pkg.category || 'online';
  const text = `${pkg.name} ${pkg.durationLabel} ${pkg.sessionsInfo}`.toLocaleLowerCase('tr-TR');

  if (cat === 'evde_terapi') {
    let sessions = pkg.totalSessions || pkg.sessionCount;
    if (!sessions) {
      const m = text.match(/(\d+)\s*(?:['’]?l[iıuü]|seans)/i);
      if (m) sessions = Math.max(1, Number(m[1]));
      else sessions = 1;
    }
    return {
      category: 'evde_terapi',
      totalSessions: sessions,
      validityDays: pkg.validityDays || DEFAULT_SESSION_VALIDITY_DAYS,
    };
  }

  let days = pkg.durationDays;
  if (!days) {
    const ay = text.match(/(\d+)\s*ay/i);
    const hafta = text.match(/(\d+)\s*hafta/i);
    const gun = text.match(/(\d+)\s*g[üu]n/i);
    if (ay) days = Number(ay[1]) * 30;
    else if (hafta) days = Number(hafta[1]) * 7;
    else if (gun) days = Number(gun[1]);
    else days = 30;
  }
  return {
    category: 'online',
    durationDays: days,
    totalSessions: pkg.totalSessions,
    validityDays: pkg.validityDays,
  };
}

/**
 * Bir paketin haftalık / aylık takip yetkilerini döndürür.
 * Kural: Aylık takip açıksa haftalık takip de otomatik açıktır.
 */
export function inferPackageTracking(pkg?: ServicePackage): {
  includesWeeklyTracking: boolean;
  includesMonthlyTracking: boolean;
} {
  if (!pkg) return { includesWeeklyTracking: true, includesMonthlyTracking: false };
  if (
    typeof pkg.includesWeeklyTracking === 'boolean' ||
    typeof pkg.includesMonthlyTracking === 'boolean'
  ) {
    const monthly = Boolean(pkg.includesMonthlyTracking);
    const weekly = Boolean(pkg.includesWeeklyTracking) || monthly;
    return { includesWeeklyTracking: weekly, includesMonthlyTracking: monthly };
  }
  const m = inferPackageMetrics(pkg);
  if (m.category === 'evde_terapi') {
    const sessions = m.totalSessions || 1;
    if (sessions >= 8) return { includesWeeklyTracking: true, includesMonthlyTracking: true };
    if (sessions >= 4) return { includesWeeklyTracking: true, includesMonthlyTracking: false };
    return { includesWeeklyTracking: false, includesMonthlyTracking: false };
  }
  const days = m.durationDays || 30;
  if (days >= 28) return { includesWeeklyTracking: true, includesMonthlyTracking: true };
  return { includesWeeklyTracking: true, includesMonthlyTracking: false };
}

export interface FollowUpAccessState {
  canWeekly: boolean;
  canMonthly: boolean;
  hasAnyTracking: boolean;
  reason: 'active' | 'no_tracking_in_package' | 'pending_start' | 'paused' | 'expired' | 'no_package';
}

/** Danışanın aktif paketlerine göre Haftalık / Aylık takip formu yetkilerini hesaplar. */
export function getFollowUpAccessState(
  patient?: Patient | null,
  packages?: ServicePackage[]
): FollowUpAccessState {
  const subs = patient?.subscriptions || [];
  if (subs.length === 0) {
    return { canWeekly: false, canMonthly: false, hasAnyTracking: false, reason: 'no_package' };
  }

  let hasActive = false;
  let hasPending = false;
  let hasPaused = false;
  let hasEnded = false;
  let canWeekly = false;
  let canMonthly = false;

  for (const sub of subs) {
    const st = getSubscriptionStats(sub);
    if (st.effectiveStatus === 'aktif' && Boolean(sub.startedAt)) {
      hasActive = true;
      let w = false;
      let m = false;
      if (
        typeof sub.includesWeeklyTracking === 'boolean' ||
        typeof sub.includesMonthlyTracking === 'boolean'
      ) {
        m = Boolean(sub.includesMonthlyTracking);
        w = Boolean(sub.includesWeeklyTracking) || m;
      } else {
        const catalogPkg = packages?.find((p) => p.id === sub.packageId);
        if (catalogPkg) {
          const inferred = inferPackageTracking(catalogPkg);
          w = inferred.includesWeeklyTracking;
          m = inferred.includesMonthlyTracking;
        } else if (sub.category === 'evde_terapi') {
          const sessions = sub.totalSessions || 1;
          m = sessions >= 8;
          w = sessions >= 4 || m;
        } else {
          const days = sub.durationDays || 30;
          m = days >= 28;
          w = true;
        }
      }
      if (m) canMonthly = true;
      if (w || m) canWeekly = true;
    } else if (st.effectiveStatus === 'donduruldu' || st.effectiveStatus === 'durduruldu') {
      hasPaused = true;
    } else if (st.effectiveStatus === 'bekliyor' || (!sub.startedAt && sub.status !== 'iptal')) {
      hasPending = true;
    } else if (st.effectiveStatus === 'tamamlandi' || st.effectiveStatus === 'yandi') {
      hasEnded = true;
    }
  }

  if (canMonthly) canWeekly = true;
  const hasAnyTracking = canWeekly || canMonthly;
  return {
    canWeekly,
    canMonthly,
    hasAnyTracking,
    reason: hasActive
      ? hasAnyTracking
        ? 'active'
        : 'no_tracking_in_package'
      : hasPaused
        ? 'paused'
        : hasPending
          ? 'pending_start'
          : hasEnded
            ? 'expired'
            : 'no_package',
  };
}

export function computeDiscountedPrice(
  basePrice: number,
  discountPercent?: number,
  discountAmount?: number
): number {
  const safeBase = Math.max(0, Number(basePrice) || 0);
  const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const amt = Math.max(0, Number(discountAmount) || 0);
  return Math.max(0, Math.round(safeBase - (safeBase * pct) / 100 - amt));
}

export interface ResolvedSubscriptionDisplay {
  name: string;
  content: string;
  basePrice?: number;
  finalPrice?: number;
  currency: 'TL' | 'EUR' | 'USD';
  discountPercent: number;
  discountAmount: number;
  campaignLabel?: string;
  isLinkedToCatalog: boolean;
}

/**
 * Genel katalog paket güncellemesini özelleştirilmemiş danışanlara anında yansıtır;
 * kişiye özel fiyat / iskonto / içerik düzenlemelerini ise sadece o danışanda tutar.
 */
export function resolveSubscriptionDisplay(
  sub: PatientPackageSubscription,
  packages?: ServicePackage[]
): ResolvedSubscriptionDisplay {
  const catalogPkg = sub.packageId ? packages?.find((p) => p.id === sub.packageId) : undefined;
  if (!sub.isCustomized && catalogPkg) {
    return {
      name: catalogPkg.name,
      content: catalogPkg.sessionsInfo || catalogPkg.description || '',
      basePrice: catalogPkg.price,
      finalPrice: catalogPkg.price,
      currency: catalogPkg.currency || 'TL',
      discountPercent: 0,
      discountAmount: 0,
      campaignLabel: undefined,
      isLinkedToCatalog: true,
    };
  }
  const currency = sub.currency || catalogPkg?.currency || 'TL';
  const basePrice =
    typeof sub.basePrice === 'number'
      ? sub.basePrice
      : catalogPkg?.price ?? sub.finalPrice;
  const finalPrice =
    typeof sub.finalPrice === 'number'
      ? sub.finalPrice
      : typeof basePrice === 'number'
        ? computeDiscountedPrice(basePrice, sub.discountPercent, sub.discountAmount)
        : undefined;
  const content =
    sub.customContent?.trim() || catalogPkg?.sessionsInfo || catalogPkg?.description || '';
  return {
    name: sub.packageName,
    content,
    basePrice,
    finalPrice,
    currency,
    discountPercent: sub.discountPercent || 0,
    discountAmount: sub.discountAmount || 0,
    campaignLabel: sub.campaignLabel,
    isLinkedToCatalog: false,
  };
}

export function getSubscriptionTracking(
  sub: PatientPackageSubscription,
  packages?: ServicePackage[]
): { includesWeeklyTracking: boolean; includesMonthlyTracking: boolean } {
  const catalogPkg = sub.packageId ? packages?.find((p) => p.id === sub.packageId) : undefined;
  // Özelleştirilmemiş ve genel kataloğa bağlı paketlerde güncel katalog yetkisini kullan
  if (!sub.isCustomized && catalogPkg) {
    return inferPackageTracking(catalogPkg);
  }
  if (
    typeof sub.includesWeeklyTracking === 'boolean' ||
    typeof sub.includesMonthlyTracking === 'boolean'
  ) {
    const monthly = Boolean(sub.includesMonthlyTracking);
    return { includesWeeklyTracking: Boolean(sub.includesWeeklyTracking) || monthly, includesMonthlyTracking: monthly };
  }
  if (catalogPkg) return inferPackageTracking(catalogPkg);
  if (sub.category === 'evde_terapi') {
    const s = sub.totalSessions || 1;
    return { includesWeeklyTracking: s >= 4, includesMonthlyTracking: s >= 8 };
  }
  const d = sub.durationDays || 30;
  return { includesWeeklyTracking: true, includesMonthlyTracking: d >= 28 };
}

export function getSubscriptionStats(sub: PatientPackageSubscription) {
  const usedSessions = sub.sessionLogs?.length || 0;
  const remainingSessions =
    typeof sub.totalSessions === 'number'
      ? Math.max(0, sub.totalSessions - usedSessions)
      : null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const effectiveToday =
    sub.status === 'donduruldu' && sub.pausedAt
      ? (() => {
          const p = new Date(`${sub.pausedAt}T00:00:00`);
          p.setHours(0, 0, 0, 0);
          return Number.isNaN(p.getTime()) ? today : p;
        })()
      : today;

  let remainingDays: number | null = null;
  let endDateIso: string | null = null;
  if (sub.startedAt && typeof sub.durationDays === 'number' && sub.durationDays > 0) {
    endDateIso = addDaysIso(sub.startedAt, sub.durationDays);
    const end = new Date(`${endDateIso}T00:00:00`);
    remainingDays = Math.max(0, Math.ceil((end.getTime() - effectiveToday.getTime()) / 86400000));
  }

  // 6-month (or custom) validity deadline for session-based packages (and optional custom expiry on any package)
  let expiresAtIso: string | null = null;
  let validityDaysLeft: number | null = null;
  if (sub.expiresAt) {
    expiresAtIso = sub.expiresAt;
  } else if (sub.category === 'evde_terapi' || typeof sub.totalSessions === 'number') {
    const vDays = sub.validityDays || DEFAULT_SESSION_VALIDITY_DAYS;
    const anchor = sub.startedAt || sub.purchasedAt;
    if (anchor) {
      expiresAtIso = addDaysIso(anchor, vDays);
    }
  }

  if (expiresAtIso) {
    const expDate = new Date(`${expiresAtIso}T00:00:00`);
    validityDaysLeft = Math.ceil((expDate.getTime() - today.getTime()) / 86400000);
  }

  const hasRemainingSessions = remainingSessions === null || remainingSessions > 0;
  const isCompletedBySessions = remainingSessions !== null && remainingSessions === 0;
  const isCompletedByDays = remainingDays !== null && remainingDays === 0 && sub.category === 'online';

  // Expired ("yandi"): 6-month (or custom) validity passed while unused sessions still remain
  const isPausedOrStopped = sub.status === 'donduruldu' || sub.status === 'durduruldu';
  const isExpired =
    sub.status !== 'iptal' &&
    !isPausedOrStopped &&
    !isCompletedBySessions &&
    validityDaysLeft !== null &&
    validityDaysLeft < 0 &&
    hasRemainingSessions;

  const isExpiringSoon =
    !isExpired &&
    !isPausedOrStopped &&
    !isCompletedBySessions &&
    validityDaysLeft !== null &&
    validityDaysLeft >= 0 &&
    validityDaysLeft <= 30 &&
    hasRemainingSessions;

  const effectiveStatus: 'yandi' | 'tamamlandi' | 'aktif' | 'donduruldu' | 'durduruldu' | 'bekliyor' | 'iptal' =
    sub.status === 'iptal'
      ? 'iptal'
      : sub.status === 'donduruldu'
        ? 'donduruldu'
        : sub.status === 'durduruldu'
          ? 'durduruldu'
          : isCompletedBySessions || isCompletedByDays || sub.status === 'tamamlandi'
            ? 'tamamlandi'
            : isExpired
              ? 'yandi'
              : sub.status;

  return {
    usedSessions,
    remainingSessions,
    remainingDays,
    endDateIso,
    expiresAtIso,
    validityDaysLeft,
    isExpired,
    isExpiringSoon,
    effectiveStatus,
  };
}

export interface ExerciseAccessState {
  hasAccess: boolean;
  reason: 'active' | 'pending_start' | 'paused' | 'expired' | 'no_package';
  activeSub?: PatientPackageSubscription;
  packageName?: string;
  remainingDays: number | null;
  remainingSessions: number | null;
}

/** Danışanın egzersiz programını görüp göremeyeceğini belirler: aktif & başlatılmış paket şarttır. */
export function getExerciseAccessState(patient?: Patient | null): ExerciseAccessState {
  const subs = patient?.subscriptions || [];
  if (subs.length === 0) {
    return { hasAccess: false, reason: 'no_package', remainingDays: null, remainingSessions: null };
  }

  let hasPending = false;
  let hasPaused = false;
  let hasEnded = false;

  for (const sub of subs) {
    const st = getSubscriptionStats(sub);
    if (st.effectiveStatus === 'aktif' && Boolean(sub.startedAt)) {
      return {
        hasAccess: true,
        reason: 'active',
        activeSub: sub,
        packageName: sub.packageName,
        remainingDays: st.remainingDays,
        remainingSessions: st.remainingSessions,
      };
    }
    if (st.effectiveStatus === 'donduruldu' || st.effectiveStatus === 'durduruldu') {
      hasPaused = true;
    } else if (st.effectiveStatus === 'bekliyor' || (!sub.startedAt && sub.status !== 'iptal')) {
      hasPending = true;
    } else if (st.effectiveStatus === 'tamamlandi' || st.effectiveStatus === 'yandi') {
      hasEnded = true;
    }
  }

  return {
    hasAccess: false,
    reason: hasPaused ? 'paused' : hasPending ? 'pending_start' : hasEnded ? 'expired' : 'no_package',
    remainingDays: null,
    remainingSessions: null,
  };
}

interface PatientPackagesSectionProps {
  patient: Patient;
  packages: ServicePackage[];
  onUpdatePatient: (next: Patient) => Promise<void>;
}

const todayIso = () => new Date().toISOString().slice(0, 10);

export const PatientPackagesSection: React.FC<PatientPackagesSectionProps> = ({
  patient,
  packages,
  onUpdatePatient,
}) => {
  const subs = patient.subscriptions || [];
  const activeCatalogPackages = useMemo(
    () => packages.filter((p) => p.active !== false),
    [packages]
  );
  const selectablePackages = activeCatalogPackages.length > 0 ? activeCatalogPackages : packages;

  const [selectedPkgId, setSelectedPkgId] = useState(selectablePackages[0]?.id || 'custom');
  const [purchasedAt, setPurchasedAt] = useState(todayIso());
  const [startNow, setStartNow] = useState(false);
  const [subNote, setSubNote] = useState('');
  const [showCustomOverride, setShowCustomOverride] = useState(false);

  // Custom / override fields (only shown if "Özel Paket" selected or user toggles override)
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<'online' | 'evde_terapi'>('online');
  const [overrideDurationDays, setOverrideDurationDays] = useState('');
  const [overrideTotalSessions, setOverrideTotalSessions] = useState('');
  const [overrideValidityDays, setOverrideValidityDays] = useState(String(DEFAULT_SESSION_VALIDITY_DAYS));
  const initialTracking = inferPackageTracking(selectablePackages[0]);
  const initialCatalogPkg = selectablePackages[0];
  const [overrideName, setOverrideName] = useState(initialCatalogPkg?.name || '');
  const [overrideBasePrice, setOverrideBasePrice] = useState(
    initialCatalogPkg ? String(initialCatalogPkg.price) : ''
  );
  const [overrideDiscountPercent, setOverrideDiscountPercent] = useState('');
  const [overrideDiscountAmount, setOverrideDiscountAmount] = useState('');
  const [overrideFinalPrice, setOverrideFinalPrice] = useState(
    initialCatalogPkg ? String(initialCatalogPkg.price) : ''
  );
  const [overrideCampaignLabel, setOverrideCampaignLabel] = useState('');
  const [overrideContent, setOverrideContent] = useState(
    initialCatalogPkg?.sessionsInfo || initialCatalogPkg?.description || ''
  );
  const [overrideCurrency, setOverrideCurrency] = useState<'TL' | 'EUR' | 'USD'>(
    initialCatalogPkg?.currency || 'TL'
  );
  const [overrideWeeklyTracking, setOverrideWeeklyTracking] = useState(
    initialTracking.includesWeeklyTracking
  );
  const [overrideMonthlyTracking, setOverrideMonthlyTracking] = useState(
    initialTracking.includesMonthlyTracking
  );

  // Inline start-date & session-log pickers
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startDateInput, setStartDateInput] = useState(todayIso());
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [logDateInput, setLogDateInput] = useState(todayIso());
  const [logNoteInput, setLogNoteInput] = useState('');

  // Inline edit session log
  const [editingLog, setEditingLog] = useState<{
    subId: string;
    logId: string;
    date: string;
    note: string;
  } | null>(null);

  // Inline edit subscription (expiry / validity / sessions / dates)
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [editSubForm, setEditSubForm] = useState<{
    packageName: string;
    purchasedAt: string;
    startedAt: string;
    durationDays: string;
    totalSessions: string;
    usedSessions: string;
    validityDays: string;
    expiresAt: string;
    includesWeeklyTracking: boolean;
    includesMonthlyTracking: boolean;
    basePrice: string;
    discountPercent: string;
    discountAmount: string;
    finalPrice: string;
    campaignLabel: string;
    customContent: string;
    currency: 'TL' | 'EUR' | 'USD';
    isCustomized: boolean;
    status: PatientPackageSubscription['status'];
    note: string;
  } | null>(null);

  const selectedCatalogPkg = useMemo(
    () => packages.find((p) => p.id === selectedPkgId),
    [packages, selectedPkgId]
  );
  const selectedMetrics = useMemo(
    () => inferPackageMetrics(selectedCatalogPkg),
    [selectedCatalogPkg]
  );
  const selectedTracking = useMemo(
    () => inferPackageTracking(selectedCatalogPkg),
    [selectedCatalogPkg]
  );
  const liveExerciseAccess = useMemo(() => getExerciseAccessState(patient), [patient]);
  const liveFollowUpAccess = useMemo(
    () => getFollowUpAccessState(patient, packages),
    [patient, packages]
  );

  const handleSelectCatalogPkg = (id: string) => {
    setSelectedPkgId(id);
    setShowCustomOverride(false);
    if (id === 'custom') {
      setOverrideName('');
      setOverrideBasePrice('');
      setOverrideDiscountPercent('');
      setOverrideDiscountAmount('');
      setOverrideFinalPrice('');
      setOverrideCampaignLabel('');
      setOverrideContent('');
      setOverrideCurrency('TL');
      setOverrideWeeklyTracking(customCategory === 'online');
      setOverrideMonthlyTracking(customCategory === 'online');
      return;
    }
    const found = packages.find((p) => p.id === id);
    if (!found) return;
    const m = inferPackageMetrics(found);
    const t = inferPackageTracking(found);
    setOverrideName(found.name);
    setOverrideBasePrice(String(found.price));
    setOverrideDiscountPercent('');
    setOverrideDiscountAmount('');
    setOverrideFinalPrice(String(found.price));
    setOverrideCampaignLabel('');
    setOverrideContent(found.sessionsInfo || found.description || '');
    setOverrideCurrency(found.currency || 'TL');
    setOverrideDurationDays(m.durationDays ? String(m.durationDays) : '');
    setOverrideTotalSessions(m.totalSessions ? String(m.totalSessions) : '');
    setOverrideValidityDays(String(m.validityDays || DEFAULT_SESSION_VALIDITY_DAYS));
    setOverrideWeeklyTracking(t.includesWeeklyTracking);
    setOverrideMonthlyTracking(t.includesMonthlyTracking);
  };

  const recalcOverrideFinal = (baseStr: string, pctStr: string, amtStr: string) => {
    const baseNum = Number(baseStr);
    if (!baseStr || Number.isNaN(baseNum)) {
      setOverrideFinalPrice('');
      return;
    }
    setOverrideFinalPrice(
      String(computeDiscountedPrice(baseNum, Number(pctStr) || 0, Number(amtStr) || 0))
    );
  };

  const handleAssignPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const isCustom = selectedPkgId === 'custom';
    const isCustomizedSub = isCustom || showCustomOverride;
    const name = isCustom
      ? customName.trim()
      : showCustomOverride && overrideName.trim()
        ? overrideName.trim()
        : selectedCatalogPkg?.name || 'Kişiye Özel Paket';
    if (!name) return;

    const cat: 'online' | 'evde_terapi' = isCustom ? customCategory : selectedMetrics.category;
    const buyDate = purchasedAt || todayIso();

    const finalDurationDays =
      cat === 'online'
        ? (showCustomOverride || isCustom) && Number(overrideDurationDays) > 0
          ? Number(overrideDurationDays)
          : selectedMetrics.durationDays || 30
        : undefined;

    const finalTotalSessions =
      cat === 'evde_terapi'
        ? (showCustomOverride || isCustom) && Number(overrideTotalSessions) > 0
          ? Number(overrideTotalSessions)
          : selectedMetrics.totalSessions || 1
        : undefined;

    const finalValidityDays =
      cat === 'evde_terapi'
        ? (showCustomOverride || isCustom) && Number(overrideValidityDays) > 0
          ? Number(overrideValidityDays)
          : selectedMetrics.validityDays || DEFAULT_SESSION_VALIDITY_DAYS
        : undefined;

    const expiresAt =
      finalValidityDays && finalValidityDays > 0
        ? addDaysIso(buyDate, finalValidityDays)
        : undefined;

    const finalMonthlyTracking =
      showCustomOverride || isCustom
        ? overrideMonthlyTracking
        : selectedTracking.includesMonthlyTracking;
    const finalWeeklyTracking =
      finalMonthlyTracking ||
      (showCustomOverride || isCustom
        ? overrideWeeklyTracking
        : selectedTracking.includesWeeklyTracking);

    const parsedBase =
      overrideBasePrice !== '' ? Number(overrideBasePrice) : selectedCatalogPkg?.price;
    const parsedPct = Number(overrideDiscountPercent) || 0;
    const parsedAmt = Number(overrideDiscountAmount) || 0;
    const parsedFinal =
      overrideFinalPrice !== ''
        ? Math.max(0, Number(overrideFinalPrice))
        : typeof parsedBase === 'number'
          ? computeDiscountedPrice(parsedBase, parsedPct, parsedAmt)
          : undefined;

    const newSub: PatientPackageSubscription = {
      id: generateId('sub'),
      packageId: isCustom ? undefined : selectedCatalogPkg?.id,
      packageName: name,
      category: cat,
      purchasedAt: buyDate,
      startedAt: startNow ? buyDate : undefined,
      durationDays: finalDurationDays,
      totalSessions: finalTotalSessions,
      validityDays: finalValidityDays,
      expiresAt,
      includesWeeklyTracking: finalWeeklyTracking,
      includesMonthlyTracking: finalMonthlyTracking,
      isCustomized: isCustomizedSub,
      ...(isCustomizedSub
        ? {
            basePrice: typeof parsedBase === 'number' && !Number.isNaN(parsedBase) ? parsedBase : undefined,
            discountPercent: parsedPct > 0 ? parsedPct : undefined,
            discountAmount: parsedAmt > 0 ? parsedAmt : undefined,
            campaignLabel: overrideCampaignLabel.trim() || undefined,
            finalPrice: typeof parsedFinal === 'number' && !Number.isNaN(parsedFinal) ? parsedFinal : undefined,
            currency: overrideCurrency,
            customContent: overrideContent.trim() || undefined,
          }
        : {}),
      sessionLogs: [],
      status: startNow ? 'aktif' : 'bekliyor',
      note: subNote.trim() || undefined,
    };

    const nextNotifs = startNow
      ? [
          {
            id: generateId('ntf'),
            createdAt: new Date().toISOString(),
            type: 'package_update' as const,
            title: `Paketiniz başlatıldı: ${name}`,
            summary:
              cat === 'evde_terapi'
                ? `${finalTotalSessions} seanslık paketiniz başlatıldı (Son kullanım: ${expiresAt ? formatDateTr(expiresAt) : '6 Ay'}).`
                : `${finalDurationDays} günlük online paketiniz başlatıldı.`,
            changes: [
              cat === 'evde_terapi'
                ? `Toplam Hak: ${finalTotalSessions} Seans • Geçerlilik: ${Math.round((finalValidityDays || 180) / 30)} Ay (${expiresAt ? formatDateTr(expiresAt) : ''})`
                : `Online Takip Süresi: ${finalDurationDays} Gün`,
            ],
            read: false,
          },
          ...(patient.patientNotifications || []),
        ].slice(0, 30)
      : patient.patientNotifications || [];

    const next = appendActivity(
      {
        ...patient,
        subscriptions: [newSub, ...subs],
        patientNotifications: nextNotifs,
      },
      'fizyoterapist',
      `Paket tanımlandı: ${name}`,
      cat === 'evde_terapi'
        ? `${finalTotalSessions} seans • Son kullanım: ${expiresAt ? formatDateTr(expiresAt) : '-'}`
        : `${finalDurationDays} gün • ${startNow ? `Başlatıldı (${formatDateTr(buyDate)})` : 'Başlatılmayı bekliyor'}`
    );
    await onUpdatePatient(next);
    setCustomName('');
    setSubNote('');
    setShowCustomOverride(false);
  };

  const handleStartSubscription = async (sub: PatientPackageSubscription) => {
    const startDt = startDateInput || todayIso();
    const nextExpires =
      sub.category === 'evde_terapi' && !sub.expiresAt
        ? addDaysIso(startDt, sub.validityDays || DEFAULT_SESSION_VALIDITY_DAYS)
        : sub.expiresAt;
    const updated = subs.map((s) =>
      s.id === sub.id
        ? { ...s, startedAt: startDt, pausedAt: undefined, expiresAt: nextExpires, status: 'aktif' as const }
        : s
    );
    const notif: PatientNotification = {
      id: generateId('ntf'),
      createdAt: new Date().toISOString(),
      type: 'package_update',
      title: `Paketiniz başlatıldı: ${sub.packageName}`,
      summary: `${formatDateTr(startDt)} tarihi itibarıyla paketiniz aktif edildi.`,
      changes: [
        typeof sub.totalSessions === 'number'
          ? `Toplam Hak: ${sub.totalSessions} Seans${nextExpires ? ` • Son kullanım: ${formatDateTr(nextExpires)}` : ''}`
          : `Online Takip Süresi: ${sub.durationDays || 30} Gün`,
      ],
      read: false,
    };
    const next = appendActivity(
      {
        ...patient,
        subscriptions: updated,
        patientNotifications: [notif, ...(patient.patientNotifications || [])].slice(0, 30),
      },
      'fizyoterapist',
      `Paket başlatıldı: ${sub.packageName}`,
      `Başlangıç tarihi: ${formatDateTr(startDt)}`
    );
    await onUpdatePatient(next);
    void sendWebPush(patient.pushSubscriptions, {
      title: notif.title,
      body: notif.summary,
      url: `/danisan/${patient.token}?bildirim=1`,
      tag: notif.id,
    });
    setStartingId(null);
  };

  // Sessiz dondurma / durdurma / devam ettirme (danışana gereksiz bildirim gitmez)
  const handleFreezeSubscription = async (sub: PatientPackageSubscription) => {
    const pauseDate = todayIso();
    const updated = subs.map((s) =>
      s.id === sub.id ? { ...s, status: 'donduruldu' as const, pausedAt: pauseDate } : s
    );
    const next = appendActivity(
      { ...patient, subscriptions: updated },
      'fizyoterapist',
      `Paket donduruldu: ${sub.packageName}`,
      `Dondurma tarihi: ${formatDateTr(pauseDate)}`
    );
    await onUpdatePatient(next);
  };

  const handleStopSubscription = async (sub: PatientPackageSubscription) => {
    if (!window.confirm(`"${sub.packageName}" paketini durdurmak istediğinize emin misiniz?\nDilediğiniz zaman tekrar "Devam Ettir" diyebilirsiniz.`)) {
      return;
    }
    const updated = subs.map((s) =>
      s.id === sub.id ? { ...s, status: 'durduruldu' as const, pausedAt: undefined } : s
    );
    const next = appendActivity(
      { ...patient, subscriptions: updated },
      'fizyoterapist',
      `Paket durduruldu: ${sub.packageName}`
    );
    await onUpdatePatient(next);
  };

  const handleResumeSubscription = async (sub: PatientPackageSubscription) => {
    let pausedDays = 0;
    if (sub.status === 'donduruldu' && sub.pausedAt) {
      const p = new Date(`${sub.pausedAt}T00:00:00`);
      const now = new Date(`${todayIso()}T00:00:00`);
      if (!Number.isNaN(p.getTime())) {
        pausedDays = Math.max(0, Math.floor((now.getTime() - p.getTime()) / 86400000));
      }
    }
    const updated = subs.map((s) => {
      if (s.id !== sub.id) return s;
      const nextDuration =
        s.category === 'online' && typeof s.durationDays === 'number'
          ? s.durationDays + pausedDays
          : s.durationDays;
      const nextExpires =
        s.expiresAt && pausedDays > 0 ? addDaysIso(s.expiresAt, pausedDays) : s.expiresAt;
      return {
        ...s,
        startedAt: s.startedAt || todayIso(),
        durationDays: nextDuration,
        expiresAt: nextExpires,
        pausedAt: undefined,
        status: 'aktif' as const,
      };
    });
    const next = appendActivity(
      { ...patient, subscriptions: updated },
      'fizyoterapist',
      `Paket tekrar aktif edildi: ${sub.packageName}`,
      pausedDays > 0 ? `Dondurulmuş ${pausedDays} gün süreye eklendi.` : undefined
    );
    await onUpdatePatient(next);
  };

  // Yanlışlıkla basılan "Hizmet Verildi" kaydını sessizce geri al (bildirim gitmez)
  const handleUndoLastSession = async (sub: PatientPackageSubscription) => {
    const logs = sub.sessionLogs || [];
    if (logs.length === 0) return;
    const nextLogs = logs.slice(1);
    const nextStatus =
      sub.status === 'tamamlandi' &&
      typeof sub.totalSessions === 'number' &&
      nextLogs.length < sub.totalSessions
        ? ('aktif' as const)
        : sub.status;
    const updated = subs.map((s) =>
      s.id === sub.id ? { ...s, sessionLogs: nextLogs, status: nextStatus } : s
    );
    await onUpdatePatient({ ...patient, subscriptions: updated });
  };

  const handleAddSessionLog = async (sub: PatientPackageSubscription) => {
    const logDate = logDateInput || todayIso();
    const newLog = {
      id: generateId('sl'),
      date: logDate,
      note: logNoteInput.trim() || 'Hizmet / seans uygulandı',
    };
    const nextLogs = [newLog, ...(sub.sessionLogs || [])].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const reachedEnd =
      typeof sub.totalSessions === 'number' && nextLogs.length >= sub.totalSessions;
    const remainingAfter =
      typeof sub.totalSessions === 'number'
        ? Math.max(0, sub.totalSessions - nextLogs.length)
        : null;

    const updated = subs.map((s) =>
      s.id === sub.id
        ? {
            ...s,
            startedAt: s.startedAt || logDate,
            sessionLogs: nextLogs,
            status: reachedEnd ? ('tamamlandi' as const) : ('aktif' as const),
          }
        : s
    );

    const notif: PatientNotification = {
      id: generateId('ntf'),
      createdAt: new Date().toISOString(),
      type: 'package_update',
      title: `Hizmet işlendi: ${sub.packageName}`,
      summary: `${formatDateTr(logDate)} tarihinde 1 seans tamamlandı.${
        remainingAfter !== null ? ` Kalan hakkınız: ${remainingAfter} / ${sub.totalSessions} Seans.` : ''
      }`,
      changes: [`${formatDateTr(logDate)} — ${newLog.note}`],
      read: false,
    };

    const next = appendActivity(
      {
        ...patient,
        subscriptions: updated,
        patientNotifications: [notif, ...(patient.patientNotifications || [])].slice(0, 30),
      },
      'fizyoterapist',
      `Hizmet verildi (-1 Seans): ${sub.packageName}`,
      `${formatDateTr(logDate)} • ${newLog.note}${
        remainingAfter !== null ? ` • Kalan: ${remainingAfter}/${sub.totalSessions}` : ''
      }`
    );
    await onUpdatePatient(next);
    void sendWebPush(patient.pushSubscriptions, {
      title: notif.title,
      body: notif.summary,
      url: `/danisan/${patient.token}?bildirim=1`,
      tag: notif.id,
    });
    setLoggingId(null);
    setLogNoteInput('');
  };

  const handleSaveEditedLog = async () => {
    if (!editingLog) return;
    const updated = subs.map((s) => {
      if (s.id !== editingLog.subId) return s;
      const nextLogs = (s.sessionLogs || [])
        .map((l) =>
          l.id === editingLog.logId
            ? { ...l, date: editingLog.date || l.date, note: editingLog.note.trim() || 'Hizmet uygulandı' }
            : l
        )
        .sort((a, b) => b.date.localeCompare(a.date));
      return { ...s, sessionLogs: nextLogs };
    });
    const next = appendActivity(
      { ...patient, subscriptions: updated },
      'fizyoterapist',
      'Seans hizmet tarihi/notu güncellendi',
      `${formatDateTr(editingLog.date)} • ${editingLog.note}`
    );
    await onUpdatePatient(next);
    setEditingLog(null);
  };

  const handleDeleteSessionLog = async (subId: string, logId: string) => {
    const updated = subs.map((s) => {
      if (s.id !== subId) return s;
      const nextLogs = (s.sessionLogs || []).filter((l) => l.id !== logId);
      const nextStatus =
        s.status === 'tamamlandi' &&
        typeof s.totalSessions === 'number' &&
        nextLogs.length < s.totalSessions
          ? ('aktif' as const)
          : s.status;
      return { ...s, sessionLogs: nextLogs, status: nextStatus };
    });
    await onUpdatePatient({ ...patient, subscriptions: updated });
  };

  const openEditSub = (sub: PatientPackageSubscription) => {
    const st = getSubscriptionStats(sub);
    const tr = getSubscriptionTracking(sub, packages);
    const disp = resolveSubscriptionDisplay(sub, packages);
    setEditingSubId(sub.id);
    setEditSubForm({
      packageName: disp.name,
      purchasedAt: sub.purchasedAt || todayIso(),
      startedAt: sub.startedAt || '',
      durationDays: sub.durationDays ? String(sub.durationDays) : '',
      totalSessions: sub.totalSessions ? String(sub.totalSessions) : '',
      usedSessions: String(sub.sessionLogs?.length || 0),
      validityDays: String(sub.validityDays || DEFAULT_SESSION_VALIDITY_DAYS),
      expiresAt: sub.expiresAt || st.expiresAtIso || '',
      includesWeeklyTracking: tr.includesWeeklyTracking,
      includesMonthlyTracking: tr.includesMonthlyTracking,
      basePrice: typeof disp.basePrice === 'number' ? String(disp.basePrice) : '',
      discountPercent: disp.discountPercent > 0 ? String(disp.discountPercent) : '',
      discountAmount: disp.discountAmount > 0 ? String(disp.discountAmount) : '',
      finalPrice: typeof disp.finalPrice === 'number' ? String(disp.finalPrice) : '',
      campaignLabel: disp.campaignLabel || '',
      customContent: disp.content || '',
      currency: disp.currency || 'TL',
      isCustomized: Boolean(sub.isCustomized),
      status: sub.status,
      note: sub.note || '',
    });
  };

  const handleResetSubToCatalog = async (sub: PatientPackageSubscription) => {
    const catalogPkg = sub.packageId ? packages.find((p) => p.id === sub.packageId) : undefined;
    if (!catalogPkg) return;
    const m = inferPackageMetrics(catalogPkg);
    const tr = inferPackageTracking(catalogPkg);
    const updated = subs.map((s) =>
      s.id === sub.id
        ? {
            ...s,
            packageName: catalogPkg.name,
            durationDays: s.category === 'online' ? m.durationDays || 30 : s.durationDays,
            totalSessions: s.category === 'evde_terapi' ? m.totalSessions || 1 : s.totalSessions,
            validityDays: s.category === 'evde_terapi' ? m.validityDays || DEFAULT_SESSION_VALIDITY_DAYS : s.validityDays,
            includesWeeklyTracking: tr.includesWeeklyTracking,
            includesMonthlyTracking: tr.includesMonthlyTracking,
            isCustomized: false,
            basePrice: undefined,
            discountPercent: undefined,
            discountAmount: undefined,
            campaignLabel: undefined,
            finalPrice: undefined,
            currency: undefined,
            customContent: undefined,
          }
        : s
    );
    const next = appendActivity(
      { ...patient, subscriptions: updated },
      'fizyoterapist',
      `Paket genel kataloğa sıfırlandı: ${catalogPkg.name}`
    );
    await onUpdatePatient(next);
    setEditingSubId(null);
    setEditSubForm(null);
  };

  const handleSaveEditedSub = async (sub: PatientPackageSubscription) => {
    if (!editSubForm) return;
    const nextSessions =
      Number(editSubForm.totalSessions) > 0 ? Number(editSubForm.totalSessions) : undefined;
    const nextDuration =
      Number(editSubForm.durationDays) > 0 ? Number(editSubForm.durationDays) : undefined;
    const nextValidity =
      Number(editSubForm.validityDays) > 0 ? Number(editSubForm.validityDays) : undefined;

    // Reconcile used session count silently (no notification spam on manual corrections)
    let nextLogs = [...(sub.sessionLogs || [])];
    if (sub.category === 'evde_terapi' || typeof nextSessions === 'number') {
      const targetUsed = Math.max(0, Number(editSubForm.usedSessions) || 0);
      if (targetUsed < nextLogs.length) {
        nextLogs = nextLogs.slice(nextLogs.length - targetUsed);
      } else if (targetUsed > nextLogs.length) {
        const toAdd = targetUsed - nextLogs.length;
        const extras = Array.from({ length: toAdd }, () => ({
          id: generateId('sl'),
          date: todayIso(),
          note: 'Elle düzenlendi',
        }));
        nextLogs = [...extras, ...nextLogs];
      }
    }

    const used = nextLogs.length;
    let nextStatus = editSubForm.status;
    if (nextStatus === 'tamamlandi' && nextSessions && used < nextSessions) {
      nextStatus = 'aktif';
    }
    if (nextStatus === 'aktif' && nextSessions && used >= nextSessions) {
      nextStatus = 'tamamlandi';
    }

    const editBaseNum = editSubForm.basePrice !== '' ? Number(editSubForm.basePrice) : undefined;
    const editPctNum = Number(editSubForm.discountPercent) || 0;
    const editAmtNum = Number(editSubForm.discountAmount) || 0;
    const editFinalNum =
      editSubForm.finalPrice !== ''
        ? Math.max(0, Number(editSubForm.finalPrice))
        : typeof editBaseNum === 'number'
          ? computeDiscountedPrice(editBaseNum, editPctNum, editAmtNum)
          : undefined;

    const updated = subs.map((s) =>
      s.id === sub.id
        ? {
            ...s,
            packageName: editSubForm.packageName.trim() || s.packageName,
            purchasedAt: editSubForm.purchasedAt || s.purchasedAt,
            startedAt: editSubForm.startedAt || (nextStatus === 'aktif' ? todayIso() : undefined),
            pausedAt: nextStatus === 'donduruldu' ? s.pausedAt || todayIso() : undefined,
            durationDays: s.category === 'online' ? nextDuration || 30 : nextDuration,
            totalSessions: s.category === 'evde_terapi' ? nextSessions || 1 : nextSessions,
            sessionLogs: nextLogs,
            validityDays: nextValidity,
            expiresAt: editSubForm.expiresAt || undefined,
            includesWeeklyTracking:
              editSubForm.includesMonthlyTracking || editSubForm.includesWeeklyTracking,
            includesMonthlyTracking: editSubForm.includesMonthlyTracking,
            isCustomized: true,
            basePrice: typeof editBaseNum === 'number' && !Number.isNaN(editBaseNum) ? editBaseNum : undefined,
            discountPercent: editPctNum > 0 ? editPctNum : undefined,
            discountAmount: editAmtNum > 0 ? editAmtNum : undefined,
            campaignLabel: editSubForm.campaignLabel.trim() || undefined,
            finalPrice: typeof editFinalNum === 'number' && !Number.isNaN(editFinalNum) ? editFinalNum : undefined,
            currency: editSubForm.currency,
            customContent: editSubForm.customContent.trim() || undefined,
            status: nextStatus,
            note: editSubForm.note.trim() || undefined,
          }
        : s
    );
    // Silent update: portal reflects changes immediately without sending a notification
    const next = appendActivity(
      { ...patient, subscriptions: updated },
      'fizyoterapist',
      `Paket detayları güncellendi: ${editSubForm.packageName}`,
      editSubForm.expiresAt ? `Son kullanım: ${formatDateTr(editSubForm.expiresAt)}` : undefined
    );
    await onUpdatePatient(next);
    setEditingSubId(null);
    setEditSubForm(null);
  };

  const handleDeleteSubscription = async (subId: string) => {
    if (!confirm('Bu paket tanımını ve seans kayıtlarını silmek istiyor musunuz?')) return;
    await onUpdatePatient({
      ...patient,
      subscriptions: subs.filter((s) => s.id !== subId),
    });
  };

  return (
    <div className="space-y-4 min-w-0">
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-4 sm:p-6 space-y-4 shadow-sm overflow-hidden min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-editorial text-xl font-bold text-[#1E2422] flex items-center gap-2">
              <Package className="w-5 h-5 text-[#3B665B] shrink-0" />
              <span className="break-words">Danışan Paketleri, 6 Ay Kullanım Hakkı &amp; Seans Takibi</span>
            </h3>
            <p className="text-xs text-[#5C6763] mt-0.5 leading-relaxed">
              Danışan kayıt tarihi: <strong>{formatDateTr(patient.createdAt)}</strong> • Hazır paket seçtiğinizde seans adedi, süre, 6 ay geçerlilik ve takip formu yetkisi otomatik uygulanır.
            </p>
          </div>
        </div>

        {/* Live Portal Access Summary Bar */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F6F9F7] border border-[#DDE7E2] px-3.5 py-2.5 text-[11px]">
          <span className="font-bold text-[#25423B] mr-1">Canlı Portal Erişimi:</span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-bold ${
              liveExerciseAccess.hasAccess
                ? 'bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC]'
                : 'bg-[#ECE8E0] text-[#6C7773]'
            }`}
          >
            Egzersiz Programı: {liveExerciseAccess.hasAccess ? 'Açık' : 'Gizli'}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-bold ${
              liveFollowUpAccess.canWeekly
                ? 'bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC]'
                : 'bg-[#ECE8E0] text-[#6C7773]'
            }`}
          >
            Haftalık Takip: {liveFollowUpAccess.canWeekly ? 'Açık' : 'Gizli'}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full font-bold ${
              liveFollowUpAccess.canMonthly
                ? 'bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC]'
                : 'bg-[#ECE8E0] text-[#6C7773]'
            }`}
          >
            Aylık Takip: {liveFollowUpAccess.canMonthly ? 'Açık' : 'Gizli'}
          </span>
        </div>

        {/* Streamlined Assign Package Form */}
        <form
          onSubmit={handleAssignPackage}
          className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-3.5 sm:p-4 space-y-3 min-w-0 overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#25423B]">+ Danışana Paket / Evde Hizmet Tanımla</div>
            {selectedPkgId !== 'custom' && (
              <button
                type="button"
                onClick={() => setShowCustomOverride((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3B665B] hover:underline cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                {showCustomOverride ? 'Özel Ayarları Gizle' : 'Süre / Seans / Takip Ayarlarını Özelleştir'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-2 lg:col-span-6 min-w-0">
              <label className="block text-[11px] font-semibold text-[#5C6763] mb-1">
                Hazır Paket Seçin (Seans/Süre Otomatik Gelir)
              </label>
              <select
                value={selectedPkgId}
                onChange={(e) => handleSelectCatalogPkg(e.target.value)}
                className="w-full max-w-full min-w-0 truncate min-h-[42px] px-3 py-2.5 rounded-xl border border-[#DDD6CC] bg-white text-sm font-medium"
              >
                {selectablePackages.filter((p) => (p.category || 'online') === 'online').length > 0 && (
                  <optgroup label="Online Danışmanlık Paketleri">
                    {selectablePackages
                      .filter((p) => (p.category || 'online') === 'online')
                      .map((p) => {
                        const m = inferPackageMetrics(p);
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name} ({m.durationDays} Gün • {p.price.toLocaleString('tr-TR')} {p.currency})
                          </option>
                        );
                      })}
                  </optgroup>
                )}
                {selectablePackages.filter((p) => p.category === 'evde_terapi').length > 0 && (
                  <optgroup label="Evde Hizmet & Manuel Terapi Paketleri (6 Ay Geçerli)">
                    {selectablePackages
                      .filter((p) => p.category === 'evde_terapi')
                      .map((p) => {
                        const m = inferPackageMetrics(p);
                        return (
                          <option key={p.id} value={p.id}>
                            {p.name} ({m.totalSessions} Seans • {Math.round((m.validityDays || 180) / 30)} Ay • {p.price.toLocaleString('tr-TR')} {p.currency})
                          </option>
                        );
                      })}
                  </optgroup>
                )}
                <option value="custom">+ Özel (Tek Seferlik) Paket Oluştur</option>
              </select>
            </div>

            <div className="lg:col-span-3 min-w-0">
              <label className="block text-[11px] font-semibold text-[#5C6763] mb-1">Satın Alma Tarihi</label>
              <input
                type="date"
                value={purchasedAt}
                onChange={(e) => setPurchasedAt(e.target.value)}
                className="w-full max-w-full min-w-0 appearance-none block min-h-[42px] px-3 py-2.5 rounded-xl border border-[#DDD6CC] bg-white text-sm"
              />
            </div>

            <div className="lg:col-span-3 min-w-0">
              <button
                type="submit"
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Paketi Tanımla
              </button>
            </div>
          </div>

          {/* Automatic Package Summary Pill (Zero redundant inputs!) */}
          {selectedPkgId !== 'custom' && selectedCatalogPkg && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#DDE7E2] rounded-xl px-3.5 py-2 text-xs min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[#1E2422] min-w-0">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    selectedMetrics.category === 'evde_terapi'
                      ? 'bg-[#FDF4EC] text-[#8A4F2B]'
                      : 'bg-[#EBF2EF] text-[#25423B]'
                  }`}
                >
                  {selectedMetrics.category === 'evde_terapi' ? 'Evde Hizmet • Seanslı' : 'Online • Süreli'}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    selectedTracking.includesMonthlyTracking
                      ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                      : selectedTracking.includesWeeklyTracking
                        ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                        : 'bg-[#F3F0EA] text-[#6C7773]'
                  }`}
                >
                  {selectedTracking.includesMonthlyTracking
                    ? 'Aylık + Haftalık Takip'
                    : selectedTracking.includesWeeklyTracking
                      ? 'Haftalık Takip'
                      : 'Takip Formu Yok'}
                </span>
                {selectedMetrics.category === 'evde_terapi' ? (
                  <span>
                    <strong>{selectedMetrics.totalSessions} Seans</strong> • Kullanım Hakkı:{' '}
                    <strong>{selectedMetrics.validityDays || 180} Gün</strong> (Son:{' '}
                    <strong>{formatDateTr(addDaysIso(purchasedAt || todayIso(), selectedMetrics.validityDays || 180))}</strong>)
                  </span>
                ) : (
                  <span>
                    Süre: <strong>{selectedMetrics.durationDays} Gün</strong> ({selectedCatalogPkg.durationLabel})
                  </span>
                )}
              </div>
              <span className="font-bold text-[#25423B] shrink-0">
                {selectedCatalogPkg.price.toLocaleString('tr-TR')} {selectedCatalogPkg.currency}
              </span>
            </div>
          )}

          {/* Custom Package OR Full Flexible Override Inputs (Only for THIS patient!) */}
          {(selectedPkgId === 'custom' || showCustomOverride) && (
            <div className="space-y-3 bg-white border-2 border-[#3B665B]/30 rounded-2xl p-3.5 sm:p-4 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#25423B]">
                  Kişiye Özel Paket Ayarları (Yalnızca {patient.fullName} için geçerlidir — genel katalog değişmez)
                </div>
                {selectedPkgId !== 'custom' && selectedCatalogPkg && (
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectCatalogPkg(selectedPkgId);
                      setShowCustomOverride(true);
                    }}
                    className="text-[11px] font-bold text-[#8A4F2B] hover:underline cursor-pointer"
                  >
                    Katalog Değerlerine Dön
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {selectedPkgId === 'custom' ? (
                  <>
                    <div className="min-w-0">
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Özel Paket Adı *</label>
                      <input
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Örn. 6 Haftalık Özel Menisküs"
                        required
                        className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Kategori</label>
                      <select
                        value={customCategory}
                        onChange={(e) => {
                          const nextCat = e.target.value as 'online' | 'evde_terapi';
                          setCustomCategory(nextCat);
                          setOverrideWeeklyTracking(nextCat === 'online');
                          setOverrideMonthlyTracking(nextCat === 'online');
                        }}
                        className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                      >
                        <option value="online">Online Süreli Paket</option>
                        <option value="evde_terapi">Evde Hizmet / Seanslı Paket</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2 min-w-0">
                    <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">
                      Kişiye Özel Paket Adı
                    </label>
                    <input
                      value={overrideName}
                      onChange={(e) => setOverrideName(e.target.value)}
                      placeholder={selectedCatalogPkg?.name}
                      className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                    />
                  </div>
                )}

                {(selectedPkgId === 'custom' ? customCategory : selectedMetrics.category) === 'online' ? (
                  <div className="min-w-0">
                    <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Özel Süre (Gün)</label>
                    <input
                      type="number"
                      min={1}
                      value={overrideDurationDays}
                      onChange={(e) => setOverrideDurationDays(e.target.value)}
                      placeholder={String(selectedMetrics.durationDays || 30)}
                      className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                    />
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Özel Seans Adedi</label>
                      <input
                        type="number"
                        min={1}
                        value={overrideTotalSessions}
                        onChange={(e) => setOverrideTotalSessions(e.target.value)}
                        placeholder={String(selectedMetrics.totalSessions || 5)}
                        className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">
                        Kullanım Hakkı (Gün — 180 = 6 Ay)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={overrideValidityDays}
                        onChange={(e) => setOverrideValidityDays(e.target.value)}
                        placeholder="180"
                        className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Pricing, Discount % / Amount & Campaign */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-[#F0ECE4]">
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Ana Fiyat</label>
                  <input
                    type="number"
                    min={0}
                    value={overrideBasePrice}
                    onChange={(e) => {
                      setOverrideBasePrice(e.target.value);
                      recalcOverrideFinal(e.target.value, overrideDiscountPercent, overrideDiscountAmount);
                    }}
                    placeholder="Örn. 4500"
                    className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-semibold"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">İskonto (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={overrideDiscountPercent}
                    onChange={(e) => {
                      setOverrideDiscountPercent(e.target.value);
                      recalcOverrideFinal(overrideBasePrice, e.target.value, overrideDiscountAmount);
                    }}
                    placeholder="Örn. 15"
                    className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Sabit İndirim ({overrideCurrency})</label>
                  <input
                    type="number"
                    min={0}
                    value={overrideDiscountAmount}
                    onChange={(e) => {
                      setOverrideDiscountAmount(e.target.value);
                      recalcOverrideFinal(overrideBasePrice, overrideDiscountPercent, e.target.value);
                    }}
                    placeholder="Örn. 500"
                    className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold text-[#1C5C3A] mb-0.5">Net Kişiye Özel Fiyat</label>
                  <input
                    type="number"
                    min={0}
                    value={overrideFinalPrice}
                    onChange={(e) => setOverrideFinalPrice(e.target.value)}
                    placeholder="Net fiyat"
                    className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#A6D8BC] bg-[#EBF7F0] text-sm font-bold text-[#1C5C3A]"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Kampanya Etiketi</label>
                  <input
                    value={overrideCampaignLabel}
                    onChange={(e) => setOverrideCampaignLabel(e.target.value)}
                    placeholder="Örn. Hoş Geldin İndirimi"
                    className="w-full max-w-full min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
              </div>

              {Number(overrideBasePrice) > 0 && Number(overrideFinalPrice) >= 0 && Number(overrideFinalPrice) < Number(overrideBasePrice) && (
                <div className="rounded-xl bg-[#EBF7F0] border border-[#A6D8BC] px-3 py-2 text-xs text-[#1C5C3A] flex flex-wrap items-center gap-2">
                  <span>Fiyat Önizleme:</span>
                  <span className="line-through text-[#6C7773]">
                    {Number(overrideBasePrice).toLocaleString('tr-TR')} {overrideCurrency}
                  </span>
                  <strong>→ {Number(overrideFinalPrice).toLocaleString('tr-TR')} {overrideCurrency}</strong>
                  <span className="px-2 py-0.5 rounded-full bg-white text-[10px] font-bold">
                    Tasarruf: {(Number(overrideBasePrice) - Number(overrideFinalPrice)).toLocaleString('tr-TR')} {overrideCurrency}
                    {Number(overrideDiscountPercent) > 0 ? ` (%${Number(overrideDiscountPercent)} İskonto)` : ''}
                  </span>
                </div>
              )}

              <div className="min-w-0">
                <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">
                  Kişiye Özel Paket İçeriği
                </label>
                <textarea
                  rows={2}
                  value={overrideContent}
                  onChange={(e) => setOverrideContent(e.target.value)}
                  placeholder="Örn. 5 Seans Manuel Terapi + TENS + Kişiye Özel Haftalık Takip..."
                  className="w-full max-w-full min-w-0 px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>

              <div className="pt-2 border-t border-[#F0ECE4] flex flex-wrap items-center gap-4 text-xs">
                <span className="text-[10px] font-bold uppercase text-[#5C6763]">Danışan Takip Formları:</span>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#1D4ED8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideWeeklyTracking || overrideMonthlyTracking}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setOverrideWeeklyTracking(checked);
                      if (!checked) setOverrideMonthlyTracking(false);
                    }}
                    className="accent-[#1D4ED8]"
                  />
                  Haftalık Takip Dahil
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#1C5C3A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overrideMonthlyTracking}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setOverrideMonthlyTracking(checked);
                      if (checked) setOverrideWeeklyTracking(true);
                    }}
                    className="accent-[#1C5C3A]"
                  />
                  Aylık Takip Dahil (Haftalık Takibi de açar)
                </label>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 items-center pt-1">
            <label className="inline-flex items-center gap-2 text-xs text-[#25423B] font-semibold cursor-pointer min-w-0">
              <input
                type="checkbox"
                checked={startNow}
                onChange={(e) => setStartNow(e.target.checked)}
                className="accent-[#3B665B] shrink-0"
              />
              <span>Paketi hemen başlat (Seçili değilse &quot;Bekliyor&quot; olarak tanımlanır)</span>
            </label>
            <input
              value={subNote}
              onChange={(e) => setSubNote(e.target.value)}
              placeholder="Opsiyonel not (örn: Manuel terapi + TENS, özel anlaşma...)"
              className="w-full max-w-full min-w-0 min-h-[40px] px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-xs"
            />
          </div>
        </form>

        {/* Subscriptions List */}
        {subs.length === 0 ? (
          <div className="text-xs text-[#5C6763] bg-[#FAF8F5] border border-dashed border-[#DDD6CC] rounded-2xl p-5 text-center">
            Bu danışana henüz aktif paket tanımlanmamış. Yukarıdan hazır bir paket seçip tek tıkla tanımlayabilirsiniz.
          </div>
        ) : (
          <div className="space-y-3">
            {subs.map((sub) => {
              const st = getSubscriptionStats(sub);
              const subTr = getSubscriptionTracking(sub, packages);
              const disp = resolveSubscriptionDisplay(sub, packages);
              const isHome = sub.category === 'evde_terapi';
              const isEditingThis = editingSubId === sub.id && editSubForm;
              const progressPct =
                typeof sub.totalSessions === 'number' && sub.totalSessions > 0
                  ? Math.min(100, Math.round((st.usedSessions / sub.totalSessions) * 100))
                  : null;

              const waReminderMsg = isHome
                ? `Merhaba ${patient.fullName}, Fzt. Hilal Kaleli'den bilgilendirme: "${sub.packageName}" paketinizde ${st.remainingSessions} seans hakkınız kaldı.${
                    st.expiresAtIso ? ` 6 aylık kullanım son tarihiniz: ${formatDateTr(st.expiresAtIso)}.` : ''
                  } Randevu planlamak için dönüş yapabilirsiniz.`
                : `Merhaba ${patient.fullName}, "${sub.packageName}" paketinizin bitişine ${st.remainingDays} gün kaldı. Kesintisiz devam etmek için paket yenileme planlayabiliriz.`;

              return (
                <div
                  key={sub.id}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    st.effectiveStatus === 'yandi'
                      ? 'border-[#E6A399] bg-[#FDF4F2]'
                      : isHome
                        ? 'border-[#E6CBB5] bg-[#FDF9F5]'
                        : 'border-[#DDE7E2] bg-[#F7FAF8]'
                  }`}
                >
                  {/* Top Row (stacked cleanly on mobile & tablet) */}
                  <div className="space-y-2.5 min-w-0">
                    <div className="space-y-1 min-w-0 break-words">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                            isHome ? 'bg-[#8A4F2B] text-white' : 'bg-[#2B5046] text-white'
                          }`}
                        >
                          {isHome ? <Home className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {isHome ? 'Evde Hizmet' : 'Online Paket'}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            subTr.includesMonthlyTracking
                              ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                              : subTr.includesWeeklyTracking
                                ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                : 'bg-[#F3F0EA] text-[#6C7773]'
                          }`}
                        >
                          {subTr.includesMonthlyTracking
                            ? 'Aylık + Haftalık Takip'
                            : subTr.includesWeeklyTracking
                              ? 'Haftalık Takip'
                              : 'Takip Formu Yok'}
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
                            ? '✕ Kullanım Süresi Doldu (Hak Yandı)'
                            : st.effectiveStatus === 'aktif'
                              ? 'Aktif'
                              : st.effectiveStatus === 'donduruldu'
                                ? `❄ Donduruldu${sub.pausedAt ? ` (${formatDateTr(sub.pausedAt)})` : ''}`
                                : st.effectiveStatus === 'durduruldu'
                                  ? '■ Durduruldu'
                                  : st.effectiveStatus === 'tamamlandi'
                                    ? 'Tamamlandı'
                                    : 'Başlatılmayı Bekliyor'}
                        </span>
                        {st.isExpiringSoon && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E]">
                            <AlertTriangle className="w-3 h-3" /> Son {st.validityDaysLeft} Gün!
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-base text-[#1E2422] break-words">{disp.name}</span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            disp.isLinkedToCatalog
                              ? 'bg-[#EBF2EF] text-[#25423B]'
                              : 'bg-[#FFF3E0] text-[#8A4F2B] border border-[#E6CBB5]'
                          }`}
                        >
                          {disp.isLinkedToCatalog ? 'Genel Katalog' : 'Kişiye Özel'}
                        </span>
                      </div>
                      {disp.content && (
                        <div className="text-xs text-[#4A5551] leading-relaxed break-words">{disp.content}</div>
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
                            <span className="font-bold text-[#25423B] bg-white border border-[#DDE7E2] px-2 py-0.5 rounded-full">
                              {disp.finalPrice.toLocaleString('tr-TR')} {disp.currency}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="text-[11px] text-[#5C6763] flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>Alım: <strong>{formatDateTr(sub.purchasedAt)}</strong></span>
                        {sub.startedAt && <span>Başlangıç: <strong>{formatDateTr(sub.startedAt)}</strong></span>}
                        {st.endDateIso && <span>Online Bitiş: <strong>{formatDateTr(st.endDateIso)}</strong></span>}
                        {st.expiresAtIso && (
                          <span className={st.isExpired ? 'text-[#B42318] font-bold' : ''}>
                            Son Kullanım (6 Ay): <strong>{formatDateTr(st.expiresAtIso)}</strong>
                            {st.validityDaysLeft !== null && !st.isExpired && ` (${st.validityDaysLeft} gün kaldı)`}
                          </span>
                        )}
                      </div>
                      {sub.note && <div className="text-xs text-[#4A5551] italic break-words">{sub.note}</div>}
                    </div>

                    {/* Action Buttons — Full-width clean bar for Mobile/iPad/Tablet/Desktop */}
                    <div className="w-full flex flex-wrap items-center gap-2 pt-2.5 border-t border-black/5">
                      {!sub.startedAt && st.effectiveStatus === 'bekliyor' && (
                        <button
                          type="button"
                          onClick={() => {
                            setStartingId(startingId === sub.id ? null : sub.id);
                            setStartDateInput(todayIso());
                          }}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer flex-1 sm:flex-none"
                        >
                          <Play className="w-3.5 h-3.5" /> Paketi Başlat
                        </button>
                      )}
                      {st.effectiveStatus === 'aktif' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleFreezeSubscription(sub)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl bg-[#E0F2FE] hover:bg-[#BAE6FD] text-[#075985] border border-[#7DD3FC] text-xs font-bold cursor-pointer"
                            title="Paketi dondur (kalan günler durur, devam ettirince eklenir)"
                          >
                            <Pause className="w-3.5 h-3.5" /> Dondur
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStopSubscription(sub)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-[#FDF4F2] text-[#9E3223] border border-[#F2CFC9] text-xs font-bold cursor-pointer"
                            title="Paketi durdur"
                          >
                            <Square className="w-3 h-3" /> Durdur
                          </button>
                        </>
                      )}
                      {(st.effectiveStatus === 'donduruldu' || st.effectiveStatus === 'durduruldu') && (
                        <button
                          type="button"
                          onClick={() => handleResumeSubscription(sub)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer flex-1 sm:flex-none"
                        >
                          <Play className="w-3.5 h-3.5" /> Devam Ettir
                        </button>
                      )}
                      {typeof sub.totalSessions === 'number' &&
                        st.remainingSessions !== null &&
                        st.remainingSessions > 0 &&
                        st.effectiveStatus !== 'yandi' &&
                        st.effectiveStatus !== 'donduruldu' &&
                        st.effectiveStatus !== 'durduruldu' && (
                          <button
                            type="button"
                            onClick={() => {
                              setLoggingId(loggingId === sub.id ? null : sub.id);
                              setLogDateInput(todayIso());
                              setLogNoteInput('');
                            }}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-2 rounded-xl bg-[#8A4F2B] hover:bg-[#6E3C1E] text-white text-xs font-bold cursor-pointer flex-1 sm:flex-none"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Hizmet Verildi (-1 Seans)
                          </button>
                        )}
                      {typeof sub.totalSessions === 'number' && st.usedSessions > 0 && (
                        <button
                          type="button"
                          onClick={() => handleUndoLastSession(sub)}
                          className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-2 rounded-xl bg-white hover:bg-[#FFF9EE] text-[#8A4F2B] border border-[#E6CBB5] text-xs font-bold cursor-pointer"
                          title="Yanlışlıkla işaretlenen son seansı sessizce geri al"
                        >
                          <Undo2 className="w-3.5 h-3.5" /> Son Seansı Geri Al (+1)
                        </button>
                      )}
                      {patient.phone && (st.isExpiringSoon || (st.remainingSessions !== null && st.remainingSessions === 1) || (st.remainingDays !== null && st.remainingDays <= 7 && st.remainingDays > 0)) && (
                        <a
                          href={buildWhatsAppUrl(patient.phone, waReminderMsg)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-2 rounded-xl bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC] text-[11px] font-bold"
                          title="Danışana WhatsApp'tan kalan hak / süre hatırlatması gönder"
                        >
                          <MessageCircle className="w-3.5 h-3.5" /> Hatırlat
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => (isEditingThis ? setEditingSubId(null) : openEditSub(sub))}
                        className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-2 rounded-xl bg-white border border-[#DDD6CC] text-[#25423B] hover:bg-[#FAF8F5] text-xs font-bold cursor-pointer"
                        title="Paket süresi, seans sayısı veya 6 aylık kullanım hakkını elle düzenle"
                      >
                        <Pencil className="w-3.5 h-3.5" /> Düzenle
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubscription(sub.id)}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center p-2 rounded-xl text-[#9E3223] hover:bg-[#FDF4F2] cursor-pointer"
                        title="Paketi Sil"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Visual Counters + Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2.5">
                      {typeof sub.durationDays === 'number' && (
                        <div className="px-3 py-1.5 rounded-xl bg-white border border-[#DDE7E2] text-xs">
                          <span className="text-[#5C6763]">Online Kalan Süre: </span>
                          <strong className="text-[#25423B]">
                            {sub.startedAt ? `${st.remainingDays} / ${sub.durationDays} Gün` : `Başlatılmadı (${sub.durationDays} Gün)`}
                          </strong>
                        </div>
                      )}
                      {typeof sub.totalSessions === 'number' && (
                        <div className="px-3 py-1.5 rounded-xl bg-white border border-[#E6CBB5] text-xs">
                          <span className="text-[#6E4429]">Kalan Seans: </span>
                          <strong className={st.isExpired ? 'text-[#B42318] line-through' : 'text-[#8A4F2B]'}>
                            {st.remainingSessions} / {sub.totalSessions} Seans
                          </strong>
                          <span className="text-[#6E4429] ml-1">({st.usedSessions} kullanıldı)</span>
                        </div>
                      )}
                      {st.expiresAtIso && (
                        <div
                          className={`px-3 py-1.5 rounded-xl border text-xs ${
                            st.isExpired
                              ? 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B] font-bold'
                              : st.isExpiringSoon
                                ? 'bg-[#FEF3C7] border-[#FCD34D] text-[#92400E] font-bold'
                                : 'bg-white border-[#E5E0D8] text-[#4A5551]'
                          }`}
                        >
                          {st.isExpired
                            ? `6 Ay Süresi Doldu (${formatDateTr(st.expiresAtIso)}) — Düzenle ile uzatabilirsiniz`
                            : `Kullanım Hakkı Sonu: ${formatDateTr(st.expiresAtIso)} (${st.validityDaysLeft} gün)`}
                        </div>
                      )}
                    </div>

                    {progressPct !== null && (
                      <div className="w-full h-2 rounded-full bg-white border border-[#E6CBB5] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            st.isExpired ? 'bg-[#B42318]' : 'bg-[#8A4F2B]'
                          }`}
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    )}
                  </div>

                  {/* Inline Edit Subscription Panel (Manual override of 6-month expiry, sessions, dates!) */}
                  {isEditingThis && (
                    <div className="bg-white border-2 border-[#3B665B]/40 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="text-xs font-bold text-[#25423B]">
                          Paket &amp; Kullanım Hakkını Elle Düzenle
                        </div>
                        <button
                          type="button"
                          onClick={() => setEditingSubId(null)}
                          className="p-1 text-[#5C6763] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                        <div className="min-w-0">
                          <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Paket Adı</label>
                          <input
                            value={editSubForm.packageName}
                            onChange={(e) => setEditSubForm({ ...editSubForm, packageName: e.target.value })}
                            className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC]"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Satın Alma Tarihi</label>
                          <input
                            type="date"
                            value={editSubForm.purchasedAt}
                            onChange={(e) => setEditSubForm({ ...editSubForm, purchasedAt: e.target.value })}
                            className="w-full max-w-full min-w-0 appearance-none block min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC]"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Başlangıç Tarihi</label>
                          <input
                            type="date"
                            value={editSubForm.startedAt}
                            onChange={(e) => setEditSubForm({ ...editSubForm, startedAt: e.target.value })}
                            className="w-full max-w-full min-w-0 appearance-none block min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC]"
                          />
                        </div>
                        {isHome ? (
                          <>
                            <div className="min-w-0">
                              <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Toplam Seans Hakkı</label>
                              <input
                                type="number"
                                min={1}
                                value={editSubForm.totalSessions}
                                onChange={(e) => setEditSubForm({ ...editSubForm, totalSessions: e.target.value })}
                                className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC]"
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">
                                Verilen (Kullanılan) Seans{' '}
                                <span className="text-[#8A4F2B]">
                                  (Kalan: {Math.max(0, (Number(editSubForm.totalSessions) || 0) - (Number(editSubForm.usedSessions) || 0))})
                                </span>
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={editSubForm.usedSessions}
                                onChange={(e) => setEditSubForm({ ...editSubForm, usedSessions: e.target.value })}
                                className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC]"
                              />
                            </div>
                            <div className="min-w-0">
                              <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">
                                Son Kullanım Tarihi (6 Ay Sınırı)
                              </label>
                              <input
                                type="date"
                                value={editSubForm.expiresAt}
                                onChange={(e) => setEditSubForm({ ...editSubForm, expiresAt: e.target.value })}
                                className="w-full max-w-full min-w-0 appearance-none block min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC]"
                              />
                            </div>
                            <div className="flex flex-col justify-end gap-1 min-w-0">
                              <span className="text-[10px] font-bold text-[#5C6763]">Hızlı Süre Uzat</span>
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditSubForm({
                                      ...editSubForm,
                                      expiresAt: addDaysIso(editSubForm.expiresAt || todayIso(), 30),
                                    })
                                  }
                                  className="flex-1 min-h-[40px] py-2 rounded-lg bg-[#EBF2EF] text-[#25423B] font-bold text-[11px] cursor-pointer"
                                >
                                  +30 Gün
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditSubForm({
                                      ...editSubForm,
                                      expiresAt: addDaysIso(todayIso(), 180),
                                      validityDays: '180',
                                    })
                                  }
                                  className="flex-1 min-h-[40px] py-2 rounded-lg bg-[#EBF2EF] text-[#25423B] font-bold text-[11px] cursor-pointer"
                                >
                                  Bugünden +6 Ay
                                </button>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="min-w-0">
                            <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Online Süre (Gün)</label>
                            <input
                              type="number"
                              min={1}
                              value={editSubForm.durationDays}
                              onChange={(e) => setEditSubForm({ ...editSubForm, durationDays: e.target.value })}
                              className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC]"
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Paket Durumu</label>
                          <select
                            value={editSubForm.status}
                            onChange={(e) =>
                              setEditSubForm({
                                ...editSubForm,
                                status: e.target.value as PatientPackageSubscription['status'],
                              })
                            }
                            className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC] bg-white"
                          >
                            <option value="bekliyor">Bekliyor</option>
                            <option value="aktif">Aktif</option>
                            <option value="donduruldu">Donduruldu</option>
                            <option value="durduruldu">Durduruldu</option>
                            <option value="tamamlandi">Tamamlandı</option>
                          </select>
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F5] border border-[#E5E0D8] p-3 space-y-2.5 text-xs">
                        <div className="text-[10px] font-bold uppercase text-[#25423B]">
                          Kişiye Özel Fiyat, İskonto &amp; İçerik (Yalnızca Bu Danışanda Geçerlidir)
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                          <div className="min-w-0">
                            <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Ana Fiyat</label>
                            <input
                              type="number"
                              min={0}
                              value={editSubForm.basePrice}
                              onChange={(e) => {
                                const b = e.target.value;
                                setEditSubForm({
                                  ...editSubForm,
                                  basePrice: b,
                                  finalPrice: b
                                    ? String(
                                        computeDiscountedPrice(
                                          Number(b),
                                          Number(editSubForm.discountPercent) || 0,
                                          Number(editSubForm.discountAmount) || 0
                                        )
                                      )
                                    : '',
                                });
                              }}
                              className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC] bg-white"
                            />
                          </div>
                          <div className="min-w-0">
                            <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">İskonto (%)</label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={editSubForm.discountPercent}
                              onChange={(e) => {
                                const p = e.target.value;
                                setEditSubForm({
                                  ...editSubForm,
                                  discountPercent: p,
                                  finalPrice: editSubForm.basePrice
                                    ? String(
                                        computeDiscountedPrice(
                                          Number(editSubForm.basePrice),
                                          Number(p) || 0,
                                          Number(editSubForm.discountAmount) || 0
                                        )
                                      )
                                    : editSubForm.finalPrice,
                                });
                              }}
                              className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC] bg-white"
                            />
                          </div>
                          <div className="min-w-0">
                            <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Sabit İndirim ({editSubForm.currency})</label>
                            <input
                              type="number"
                              min={0}
                              value={editSubForm.discountAmount}
                              onChange={(e) => {
                                const a = e.target.value;
                                setEditSubForm({
                                  ...editSubForm,
                                  discountAmount: a,
                                  finalPrice: editSubForm.basePrice
                                    ? String(
                                        computeDiscountedPrice(
                                          Number(editSubForm.basePrice),
                                          Number(editSubForm.discountPercent) || 0,
                                          Number(a) || 0
                                        )
                                      )
                                    : editSubForm.finalPrice,
                                });
                              }}
                              className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC] bg-white"
                            />
                          </div>
                          <div className="min-w-0">
                            <label className="block text-[10px] font-bold text-[#1C5C3A] mb-0.5">Net Fiyat ({editSubForm.currency})</label>
                            <input
                              type="number"
                              min={0}
                              value={editSubForm.finalPrice}
                              onChange={(e) => setEditSubForm({ ...editSubForm, finalPrice: e.target.value })}
                              className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#A6D8BC] bg-[#EBF7F0] font-bold text-[#1C5C3A]"
                            />
                          </div>
                          <div className="min-w-0">
                            <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Kampanya Etiketi</label>
                            <input
                              value={editSubForm.campaignLabel}
                              onChange={(e) => setEditSubForm({ ...editSubForm, campaignLabel: e.target.value })}
                              placeholder="Kampanya adı"
                              className="w-full max-w-full min-w-0 min-h-[40px] px-2.5 py-2 rounded-lg border border-[#DDD6CC] bg-white"
                            />
                          </div>
                        </div>
                        <div className="min-w-0">
                          <label className="block text-[10px] font-bold text-[#5C6763] mb-0.5">Kişiye Özel Paket İçeriği</label>
                          <textarea
                            rows={2}
                            value={editSubForm.customContent}
                            onChange={(e) => setEditSubForm({ ...editSubForm, customContent: e.target.value })}
                            className="w-full max-w-full min-w-0 px-2.5 py-2 rounded-lg border border-[#DDD6CC] bg-white"
                          />
                        </div>
                      </div>
                      <div className="rounded-xl bg-[#FAF8F5] border border-[#E5E0D8] p-3 flex flex-wrap items-center gap-4 text-xs">
                        <span className="text-[10px] font-bold uppercase text-[#5C6763]">Takip Formu Yetkileri:</span>
                        <label className="inline-flex items-center gap-1.5 font-semibold text-[#1D4ED8] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editSubForm.includesWeeklyTracking || editSubForm.includesMonthlyTracking}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setEditSubForm({
                                ...editSubForm,
                                includesWeeklyTracking: checked,
                                includesMonthlyTracking: checked ? editSubForm.includesMonthlyTracking : false,
                              });
                            }}
                            className="accent-[#1D4ED8]"
                          />
                          Haftalık Takip Dahil
                        </label>
                        <label className="inline-flex items-center gap-1.5 font-semibold text-[#1C5C3A] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={editSubForm.includesMonthlyTracking}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setEditSubForm({
                                ...editSubForm,
                                includesMonthlyTracking: checked,
                                includesWeeklyTracking: checked ? true : editSubForm.includesWeeklyTracking,
                              });
                            }}
                            className="accent-[#1C5C3A]"
                          />
                          Aylık Takip Dahil (Haftalık Takibi de açar)
                        </label>
                      </div>
                      <p className="text-[11px] text-[#6C7773]">
                        Not: Buradan yapılan düzenlemeler danışan portalına sessizce yansır (bildirim gönderilmez).
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        {sub.packageId && packages.some((p) => p.id === sub.packageId) ? (
                          <button
                            type="button"
                            onClick={() => handleResetSubToCatalog(sub)}
                            className="px-3 py-1.5 rounded-xl border border-[#E6CBB5] bg-[#FDF8F4] text-[#8A4F2B] text-xs font-bold cursor-pointer"
                          >
                            Genel Kataloga Sıfırla
                          </button>
                        ) : <span />}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingSubId(null)}
                            className="px-3 py-1.5 rounded-xl border border-[#DDD6CC] text-xs font-semibold cursor-pointer"
                          >
                            Vazgeç
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEditedSub(sub)}
                            className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-[#3B665B] text-white text-xs font-bold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" /> Değişiklikleri Kaydet
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Inline Start Date Picker */}
                  {startingId === sub.id && (
                    <div className="bg-white border border-[#3B665B] rounded-xl p-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 min-w-0">
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <Calendar className="w-4 h-4 text-[#3B665B]" />
                        <span className="text-xs font-bold text-[#25423B]">Başlangıç Tarihi:</span>
                      </div>
                      <input
                        type="date"
                        value={startDateInput}
                        onChange={(e) => setStartDateInput(e.target.value)}
                        className="w-full sm:w-auto max-w-full min-w-0 appearance-none block min-h-[40px] px-3 py-2 rounded-lg border border-[#DDD6CC] text-xs"
                      />
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => handleStartSubscription(sub)}
                          className="flex-1 sm:flex-none min-h-[40px] px-4 py-2 rounded-lg bg-[#3B665B] text-white text-xs font-bold cursor-pointer"
                        >
                          Onayla &amp; Başlat
                        </button>
                        <button
                          type="button"
                          onClick={() => setStartingId(null)}
                          className="p-2 text-[#5C6763] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Log Session Form (defaults to active today date, editable!) */}
                  {loggingId === sub.id && (
                    <div className="bg-white border border-[#8A4F2B] rounded-xl p-3 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 min-w-0">
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <Calendar className="w-4 h-4 text-[#8A4F2B]" />
                        <span className="text-xs font-bold text-[#4A2E1B]">Hizmet Tarihi:</span>
                      </div>
                      <input
                        type="date"
                        value={logDateInput}
                        onChange={(e) => setLogDateInput(e.target.value)}
                        className="w-full sm:w-auto max-w-full min-w-0 appearance-none block min-h-[40px] px-3 py-2 rounded-lg border border-[#DDD6CC] text-xs"
                      />
                      <input
                        value={logNoteInput}
                        onChange={(e) => setLogNoteInput(e.target.value)}
                        placeholder="Not (örn: Manuel terapi + TENS 45 dk)"
                        className="w-full sm:flex-1 min-w-0 max-w-full min-h-[40px] px-3 py-2 rounded-lg border border-[#DDD6CC] text-xs"
                      />
                      <div className="flex items-center gap-2 w-full sm:w-auto">
                        <button
                          type="button"
                          onClick={() => handleAddSessionLog(sub)}
                          className="flex-1 sm:flex-none min-h-[40px] px-3.5 py-2 rounded-lg bg-[#8A4F2B] text-white text-xs font-bold cursor-pointer"
                        >
                          Kaydet (-1 Seans)
                        </button>
                        <button
                          type="button"
                          onClick={() => setLoggingId(null)}
                          className="p-2 text-[#5C6763] cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Permanent Editable Session History Log */}
                  {sub.sessionLogs && sub.sessionLogs.length > 0 && (
                    <div className="pt-2 border-t border-black/5 space-y-1.5 min-w-0">
                      <div className="text-[11px] font-bold text-[#5C6763]">
                        Verilen Hizmet Tarihleri ({sub.sessionLogs.length} Seans):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {sub.sessionLogs.map((log, idx) => {
                          const isEditingThisLog =
                            editingLog && editingLog.subId === sub.id && editingLog.logId === log.id;
                          return isEditingThisLog ? (
                            <div
                              key={log.id}
                              className="w-full flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 bg-white border border-[#3B665B] rounded-lg px-2.5 py-2 text-xs min-w-0"
                            >
                              <input
                                type="date"
                                value={editingLog.date}
                                onChange={(e) => setEditingLog({ ...editingLog, date: e.target.value })}
                                className="w-full sm:w-auto max-w-full min-w-0 appearance-none block min-h-[38px] px-2.5 py-1.5 rounded border border-[#DDD6CC] text-xs"
                              />
                              <input
                                value={editingLog.note}
                                onChange={(e) => setEditingLog({ ...editingLog, note: e.target.value })}
                                className="w-full sm:flex-1 min-w-0 max-w-full min-h-[38px] px-2.5 py-1.5 rounded border border-[#DDD6CC] text-xs"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={handleSaveEditedLog}
                                  className="min-h-[36px] px-3 py-1 rounded bg-[#3B665B] text-white text-[11px] font-bold cursor-pointer"
                                >
                                  Kaydet
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingLog(null)}
                                  className="p-1.5 text-[#5C6763] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div
                              key={log.id}
                              className="inline-flex flex-wrap items-center gap-1.5 max-w-full break-words px-2.5 py-1 rounded-lg bg-white border border-[#E5E0D8] text-[11px] text-[#25423B]"
                            >
                              <span className="font-bold text-[#8A4F2B]">#{sub.sessionLogs.length - idx}</span>
                              <span className="font-bold">{formatDateTr(log.date)}</span>
                              {log.note && <span className="text-[#5C6763]">• {log.note}</span>}
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingLog({
                                    subId: sub.id,
                                    logId: log.id,
                                    date: log.date,
                                    note: log.note || '',
                                  })
                                }
                                className="inline-flex items-center justify-center min-h-[30px] min-w-[30px] rounded-md text-[#3B665B] hover:bg-[#EBF2EF] ml-1 cursor-pointer"
                                title="Seans tarihini veya notunu düzenle"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteSessionLog(sub.id, log.id)}
                                className="inline-flex items-center justify-center min-h-[30px] min-w-[30px] rounded-md text-[#9E3223] hover:bg-[#FDF4F2] cursor-pointer"
                                title="Bu seans kaydını sil"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
