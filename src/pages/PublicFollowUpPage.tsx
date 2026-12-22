import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Lock,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react';
import { FollowUpEntry, Patient, ServicePackage, UploadedImage } from '../types/clinic';
import {
  appendActivity,
  compressImageFile,
  findPatientByToken,
  formatDateTr,
  generateId,
  getCachedPackages,
  getCachedPatientByToken,
  loadPackages,
  patchPatientFromPortal,
} from '../lib/storage';
import { BrandLogo } from '../components/BrandLogo';
import { PatientBottomNav } from '../components/PatientBottomNav';
import { getFollowUpAccessState } from '../components/PatientPackagesSection';
import { MediaPreviewModal, PreviewableMedia } from '../components/MediaPreviewModal';
import { triggerFreePushNotification } from '../lib/notifications';

/** Local-time Monday-start ISO week key (e.g. "2026-W52") */
function getIsoWeekKey(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : new Date(input.getTime());
  const local = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = local.getDay() || 7; // Monday=1 .. Sunday=7
  local.setDate(local.getDate() + 4 - day);
  const yearStart = new Date(local.getFullYear(), 0, 1);
  const weekNo = Math.ceil(((local.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${local.getFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/** Local-time month key (e.g. "2026-12") */
function getMonthKey(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const PublicFollowUpPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [submittedMode, setSubmittedMode] = useState<'new' | 'edit' | null>(null);
  const [type, setType] = useState<'haftalik' | 'aylik'>('haftalik');
  const [historyTab, setHistoryTab] = useState<'haftalik' | 'aylik'>('haftalik');
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [vasPain, setVasPain] = useState(3);
  const [adherence, setAdherence] = useState(85);
  const [energy, setEnergy] = useState(4);
  const [difficultExercises, setDifficultExercises] = useState('');
  const [patientFeedback, setPatientFeedback] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [photos, setPhotos] = useState<UploadedImage[]>([]);
  const [saving, setSaving] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<PreviewableMedia | null>(null);

  const currentWeekKey = useMemo(() => getIsoWeekKey(new Date()), []);
  const currentMonthKey = useMemo(() => getMonthKey(new Date()), []);

  useEffect(() => {
    let active = true;
    const cachedP = token ? getCachedPatientByToken(token) : null;
    if (cachedP) {
      setPatient(cachedP);
      setPackages(getCachedPackages());
      setLoading(false);
    }
    (async () => {
      try {
        const [p, pkgs] = await Promise.all([
          token ? findPatientByToken(token) : Promise.resolve(null),
          loadPackages(),
        ]);
        if (!active) return;
        if (p) setPatient(p);
        setPackages(pkgs);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const followUpAccess = useMemo(
    () => getFollowUpAccessState(patient, packages),
    [patient, packages]
  );

  useEffect(() => {
    if (!followUpAccess.hasAnyTracking) return;
    if (type === 'haftalik' && !followUpAccess.canWeekly && followUpAccess.canMonthly) {
      setType('aylik');
      setHistoryTab('aylik');
    } else if (type === 'aylik' && !followUpAccess.canMonthly && followUpAccess.canWeekly) {
      setType('haftalik');
      setHistoryTab('haftalik');
    }
  }, [followUpAccess.hasAnyTracking, followUpAccess.canWeekly, followUpAccess.canMonthly, type]);

  const weeklyHistory = useMemo(() => {
    if (!patient) return [];
    return [...(patient.followUps || [])]
      .filter((f) => f.type === 'haftalik')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5);
  }, [patient]);

  const monthlyHistory = useMemo(() => {
    if (!patient) return [];
    return [...(patient.followUps || [])]
      .filter((f) => f.type === 'aylik')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 5);
  }, [patient]);

  const currentWeekEntry = useMemo(
    () =>
      (patient?.followUps || []).find(
        (f) => f.type === 'haftalik' && getIsoWeekKey(f.date) === currentWeekKey
      ) || null,
    [patient, currentWeekKey]
  );

  const currentMonthEntry = useMemo(
    () =>
      (patient?.followUps || []).find(
        (f) => f.type === 'aylik' && getMonthKey(f.date) === currentMonthKey
      ) || null,
    [patient, currentMonthKey]
  );

  const activePeriodEntry = type === 'haftalik' ? currentWeekEntry : currentMonthEntry;

  const isEntryEditable = (entry: FollowUpEntry) => {
    if (entry.type === 'haftalik') return getIsoWeekKey(entry.date) === currentWeekKey;
    return getMonthKey(entry.date) === currentMonthKey;
  };

  const resetFormFields = () => {
    setVasPain(3);
    setAdherence(85);
    setEnergy(4);
    setDifficultExercises('');
    setPatientFeedback('');
    setWeightKg('');
    setPhotos([]);
    setEditingEntryId(null);
  };

  const startEditing = (entry: FollowUpEntry) => {
    if (!isEntryEditable(entry)) return;
    setType(entry.type);
    setEditingEntryId(entry.id);
    setVasPain(entry.vasPainCurrent ?? 3);
    setAdherence(entry.adherencePercent ?? 85);
    setEnergy(entry.energyLevel ?? 4);
    setDifficultExercises(entry.difficultExercises || '');
    setPatientFeedback(entry.patientFeedback || '');
    setWeightKg(entry.measurements?.weightKg ? String(entry.measurements.weightKg) : '');
    setPhotos(entry.photos || []);
    setSubmittedMode(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSwitchType = (nextType: 'haftalik' | 'aylik') => {
    setType(nextType);
    setHistoryTab(nextType);
    setEditingEntryId(null);
    setSubmittedMode(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    const added: UploadedImage[] = [];
    for (const f of Array.from(files)) {
      const dataUrl = await compressImageFile(f);
      added.push({
        id: generateId('img'),
        name: f.name,
        type: 'postur',
        dataUrl,
        uploadedAt: new Date().toISOString(),
      });
    }
    setPhotos((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !token) return;
    if (type === 'haftalik' && !followUpAccess.canWeekly) return;
    if (type === 'aylik' && !followUpAccess.canMonthly) return;
    setSaving(true);
    try {
      const isEdit = Boolean(editingEntryId);
      const updated = await patchPatientFromPortal(token, (latest) => {
        const list = latest.followUps || [];
        if (isEdit && editingEntryId) {
          const nextFollowUps = list.map((f) => {
            if (f.id !== editingEntryId) return f;
            return {
              ...f,
              vasPainCurrent: vasPain,
              adherencePercent: adherence,
              energyLevel: energy,
              difficultExercises,
              patientFeedback,
              measurements: weightKg ? { ...f.measurements, weightKg: Number(weightKg) } : undefined,
              photos,
            };
          });
          return appendActivity(
            { ...latest, hasUnreadSubmission: true, followUps: nextFollowUps },
            'danisan',
            type === 'aylik'
              ? 'Bu ayki değerlendirme formunu güncelledi'
              : 'Bu haftaki kontrol formunu güncelledi',
            `Ağrı: ${vasPain}/10 • Uyum: %${adherence}`
          );
        }

        // Prevent duplicate submissions in the same week/month
        const alreadyExists = list.some((f) =>
          type === 'haftalik'
            ? f.type === 'haftalik' && getIsoWeekKey(f.date) === currentWeekKey
            : f.type === 'aylik' && getMonthKey(f.date) === currentMonthKey
        );
        if (alreadyExists) return latest;

        const entry: FollowUpEntry = {
          id: generateId('fu'),
          patientId: latest.id,
          type,
          date: new Date().toISOString(),
          submittedBy: 'danisan',
          vasPainCurrent: vasPain,
          adherencePercent: adherence,
          energyLevel: energy,
          difficultExercises,
          patientFeedback,
          clinicianEvaluation: '',
          measurements: weightKg ? { weightKg: Number(weightKg) } : undefined,
          photos,
        };
        return appendActivity(
          { ...latest, hasUnreadSubmission: true, followUps: [...list, entry] },
          'danisan',
          type === 'aylik'
            ? 'Aylık değerlendirme formunu gönderdi'
            : 'Haftalık kontrol formunu gönderdi',
          `Ağrı: ${vasPain}/10 • Uyum: %${adherence}`
        );
      });

      if (updated) setPatient(updated);
      const isFollowUpAlert = vasPain >= 7 || adherence <= 30;
      void triggerFreePushNotification(
        isFollowUpAlert
          ? `🚨 ${vasPain >= 7 ? 'Yüksek Ağrı' : 'Düşük Uyum'} — ${type === 'aylik' ? 'Aylık' : 'Haftalık'} Kontrol: ${patient.fullName}`
          : `📝 ${isEdit ? 'Güncellenen' : 'Yeni'} ${type === 'aylik' ? 'Aylık' : 'Haftalık'} Kontrol: ${patient.fullName}`,
        `Güncel Ağrı: ${vasPain}/10 • Uyum: %${adherence}${
          difficultExercises ? ' • Zorlayan: ' + difficultExercises.slice(0, 60) : ''
        }${patientFeedback ? ' • Not: ' + patientFeedback.slice(0, 70) : ''}`,
        '/panel',
        'followUp'
      );
      setSubmittedMode(isEdit ? 'edit' : 'new');
      setEditingEntryId(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-[#3B665B]">
        Yükleniyor...
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center max-w-md space-y-4">
          <h1 className="font-editorial text-2xl font-bold">Takip Linki Bulunamadı</h1>
          <p className="text-sm text-[#5C6763]">
            Lütfen Fzt. Hilal Kaleli’den güncel link talep ediniz.
          </p>
          <Link
            to="/giris"
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Giriş Sayfasına Dön
          </Link>
        </div>
      </div>
    );
  }

  if (submittedMode) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6 pb-28 md:pb-6">
        <div className="bg-white rounded-3xl p-8 border border-[#DDE7E2] text-center max-w-md w-full space-y-4 shadow-sm">
          <CheckCircle2 className="w-12 h-12 text-[#3B665B] mx-auto" />
          <h1 className="font-editorial text-2xl font-bold">
            {submittedMode === 'edit' ? 'Kontrolünüz Güncellendi!' : 'Kontrolünüz Alındı!'}
          </h1>
          <p className="text-sm text-[#4A5551]">
            Geri bildiriminiz Fzt. Hilal Kaleli’ye iletildi. Bu {type === 'aylik' ? 'ay' : 'hafta'}{' '}
            bitene kadar formunuzu dilediğiniz zaman düzenleyebilirsiniz.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <Link
              to={`/danisan/${patient.token}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-bold shadow-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Danışan Portalına Dön
            </Link>
            <button
              type="button"
              onClick={() => setSubmittedMode(null)}
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] hover:bg-[#F3F0EA] text-[#4A5551] text-xs font-bold cursor-pointer"
            >
              Geçmiş &amp; Düzenleme Ekranı
            </button>
          </div>
        </div>
        <PatientBottomNav token={patient.token} patient={patient} packages={packages} activeTab="takip" />
      </div>
    );
  }

  if (!followUpAccess.hasAnyTracking) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] pb-28 md:pb-16 overflow-x-hidden">
        <header className="bg-[#3B665B] text-white px-4 sm:px-5 py-4 sm:py-5">
          <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <Link to={`/danisan/${patient.token}`} className="inline-flex items-center">
              <BrandLogo size="sm" light subtitle="Danışan Gelişim & Kontrol Formu" />
            </Link>
            <Link
              to={`/danisan/${patient.token}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Portalıma Dön
            </Link>
          </div>
        </header>
        <div className="max-w-md mx-auto px-4 pt-12">
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-7 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FFF8EB] text-[#8A5A2B] flex items-center justify-center">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">
              Takip Formu Paketinizde Tanımlı Değil
            </h1>
            <p className="text-xs text-[#5C6763] leading-relaxed">
              {followUpAccess.reason === 'no_tracking_in_package'
                ? 'Aktif paketinizde haftalık veya aylık takip formu özelliği bulunmamaktadır. Takip eklemek isterseniz Fzt. Hilal Kaleli ile iletişime geçebilirsiniz.'
                : 'Haftalık veya aylık kontrol formunu kullanabilmek için takip içeren aktif ve başlatılmış bir paketinizin olması gerekir.'}
            </p>
            <Link
              to={`/danisan/${patient.token}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" /> Danışan Portalına Dön
            </Link>
          </div>
        </div>
        <PatientBottomNav token={patient.token} patient={patient} packages={packages} />
      </div>
    );
  }

  const displayedHistory = historyTab === 'haftalik' ? weeklyHistory : monthlyHistory;
  const formLockedByExisting = Boolean(activePeriodEntry && !editingEntryId);

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-28 md:pb-16 overflow-x-hidden">
      <header className="bg-[#3B665B] text-white px-4 sm:px-5 py-4 sm:py-5">
        <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <Link to={`/danisan/${patient.token}`} className="inline-flex items-center">
            <BrandLogo size="sm" light subtitle="Danışan Gelişim & Kontrol Formu" />
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs font-semibold text-[#E8DFD1]">
              {patient.fullName}
            </span>
            <Link
              to={`/danisan/${patient.token}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Portalıma Dön
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 pt-6 space-y-6">
        {/* Form Type Selector + Period Lock OR Editor */}
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 sm:p-6 space-y-5 shadow-sm">
          {followUpAccess.canWeekly && followUpAccess.canMonthly ? (
            <div className="flex gap-2">
              {(['haftalik', 'aylik'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleSwitchType(t)}
                  className={`flex-1 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                    type === t
                      ? 'bg-[#3B665B] text-white border-[#3B665B]'
                      : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC]'
                  }`}
                >
                  {t === 'haftalik' ? 'Haftalık Hızlı Kontrol' : 'Aylık Kapsamlı Değerlendirme'}
                </button>
              ))}
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#EBF2EF] text-[#25423B] text-xs font-bold">
              <CalendarClock className="w-4 h-4" />
              {followUpAccess.canMonthly
                ? 'Aylık Kapsamlı Değerlendirme'
                : 'Haftalık Hızlı Kontrol'}
            </div>
          )}

          {formLockedByExisting && activePeriodEntry ? (
            <div className="rounded-2xl bg-[#F2F7F4] border border-[#C6DFD2] p-5 text-center space-y-3">
              <div className="w-11 h-11 mx-auto rounded-2xl bg-[#E0EFE7] text-[#25423B] flex items-center justify-center">
                <CalendarClock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="font-bold text-base text-[#1E2422]">
                  {type === 'haftalik'
                    ? 'Bu Haftaki Kontrolünüz Gönderildi'
                    : 'Bu Ayki Değerlendirmeniz Gönderildi'}
                </h2>
                <p className="text-xs text-[#4A5551] leading-relaxed">
                  Gönderim tarihi: <strong>{formatDateTr(activePeriodEntry.date)}</strong> • Ağrı:{' '}
                  <strong>{activePeriodEntry.vasPainCurrent}/10</strong> • Uyum:{' '}
                  <strong>%{activePeriodEntry.adherencePercent}</strong>.
                  <br />
                  {type === 'haftalik'
                    ? 'Bu hafta bitmeden yeni form açılmaz; dilerseniz mevcut kaydınızı düzenleyebilirsiniz. Yeni hafta başladığında yeni kontrol formu otomatik açılır.'
                    : 'Bu ay bitmeden yeni form açılmaz; dilerseniz mevcut kaydınızı düzenleyebilirsiniz. Yeni ay başladığında yeni değerlendirme formu otomatik açılır.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => startEditing(activePeriodEntry)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold shadow-sm cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                {type === 'haftalik'
                  ? 'Bu Haftaki Kontrolümü Düzenle'
                  : 'Bu Ayki Kontrolümü Düzenle'}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {editingEntryId && (
                <div className="rounded-2xl bg-[#FFF8EB] border border-[#EAD0B3] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#7C3E00]">
                  <span className="font-bold">
                    {type === 'haftalik'
                      ? 'Bu haftaki kontrol kaydınızı düzenliyorsunuz.'
                      : 'Bu ayki değerlendirme kaydınızı düzenliyorsunuz.'}
                  </span>
                  <button
                    type="button"
                    onClick={resetFormFields}
                    className="text-[11px] font-bold underline cursor-pointer shrink-0"
                  >
                    Vazgeç
                  </button>
                </div>
              )}

              <div className="bg-[#FDF4F2] p-4 rounded-2xl border border-[#F2CFC9]">
                <div className="flex justify-between text-xs font-semibold mb-2">
                  <span>Bu Dönemdeki Güncel Ağrı Seviyeniz (VAS)</span>
                  <strong className="text-[#9E3223]">{vasPain} / 10</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={vasPain}
                  onChange={(e) => setVasPain(Number(e.target.value))}
                  className="w-full accent-[#C94A38]"
                />
              </div>

              <div className="bg-[#F3F7F5] p-4 rounded-2xl border border-[#DDE7E2]">
                <div className="flex justify-between text-xs font-semibold mb-2">
                  <span>Egzersiz Programına Uyum Oranınız</span>
                  <strong className="text-[#25423B]">%{adherence}</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={adherence}
                  onChange={(e) => setAdherence(Number(e.target.value))}
                  className="w-full accent-[#3B665B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                    Enerji / Genel His (1–5)
                  </label>
                  <select
                    value={energy}
                    onChange={(e) => setEnergy(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  >
                    <option value={1}>1 — Çok Yorgun</option>
                    <option value={2}>2 — Düşük</option>
                    <option value={3}>3 — Orta</option>
                    <option value={4}>4 — İyi</option>
                    <option value={5}>5 — Çok İyi</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                    Güncel Kilo (kg — İsteğe Bağlı)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="Örn. 64.5"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                  Zorlandığınız veya Ağrı Yapan Hareketler
                </label>
                <input
                  placeholder="Yoksa boş bırakabilirsiniz..."
                  value={difficultExercises}
                  onChange={(e) => setDifficultExercises(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                  Genel Yorum &amp; Fzt. Hilal Kaleli’ye Notunuz
                </label>
                <textarea
                  rows={3}
                  placeholder="Bu dönem kendinizi nasıl hissettiniz, günlük yaşamınızda neler değişti?"
                  value={patientFeedback}
                  onChange={(e) => setPatientFeedback(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#4A5551]">
                    Postür / Gelişim veya Yeni Rapor Fotoğrafı (İsteğe Bağlı)
                  </span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EBF2EF] text-[#3B665B] text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Fotoğraf Ekle
                    <input
                      type="file"
                      accept="image/*,.heic,.heif,image/heic,image/heif"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                {photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2">
                    {photos.map((ph) => (
                      <div
                        key={ph.id}
                        className="relative rounded-xl overflow-hidden border border-[#DDD6CC]"
                      >
                        <img
                          src={ph.dataUrl}
                          alt={ph.name}
                          onClick={() => setPreviewMedia(ph)}
                          className="w-full h-24 object-cover cursor-zoom-in"
                        />
                        <button
                          type="button"
                          onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== ph.id))}
                          className="absolute top-1 right-1 p-1 rounded-lg bg-[#C94A38] text-white cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white font-bold text-sm shadow-sm cursor-pointer disabled:opacity-60"
              >
                {saving
                  ? 'Kaydediliyor...'
                  : editingEntryId
                    ? 'Değişiklikleri Kaydet'
                    : 'Kontrol Formunu Gönder'}
              </button>
            </form>
          )}
        </div>

        {/* Last 5 Weekly & Last 5 Monthly History */}
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl font-bold text-[#1E2422]">
                Son Kontrollerim
              </h2>
              <p className="text-[11px] text-[#5C6763]">
                Son 5 haftalık ve son 5 aylık kayıtlarınız (yalnızca içinde bulunduğunuz dönem düzenlenebilir).
              </p>
            </div>
            <div className="flex gap-1 bg-[#F3F0EA] p-1 rounded-xl text-[11px] font-bold">
              {(followUpAccess.canWeekly || weeklyHistory.length > 0) && (
                <button
                  type="button"
                  onClick={() => setHistoryTab('haftalik')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                    historyTab === 'haftalik' ? 'bg-[#3B665B] text-white' : 'text-[#5C6763]'
                  }`}
                >
                  Haftalık ({weeklyHistory.length}/5)
                </button>
              )}
              {(followUpAccess.canMonthly || monthlyHistory.length > 0) && (
                <button
                  type="button"
                  onClick={() => setHistoryTab('aylik')}
                  className={`px-3 py-1.5 rounded-lg cursor-pointer ${
                    historyTab === 'aylik' ? 'bg-[#3B665B] text-white' : 'text-[#5C6763]'
                  }`}
                >
                  Aylık ({monthlyHistory.length}/5)
                </button>
              )}
            </div>
          </div>

          {displayedHistory.length === 0 ? (
            <p className="text-xs text-[#6C7773] text-center py-6">
              Henüz gönderilmiş {historyTab === 'haftalik' ? 'haftalık' : 'aylık'} kontrol kaydınız yok.
            </p>
          ) : (
            <div className="space-y-3">
              {displayedHistory.map((item) => {
                const editable = isEntryEditable(item);
                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border p-4 space-y-2 ${
                      editable
                        ? 'bg-[#F7FBF9] border-[#B6D4C5]'
                        : 'bg-[#FAF8F5] border-[#EAE5DC]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-[#1E2422]">
                        {formatDateTr(item.date)}
                      </div>
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => startEditing(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#2B5046] text-white text-[10px] font-bold cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> Düzenle
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECE8E0] text-[#6C7773] text-[10px] font-semibold">
                          <Lock className="w-2.5 h-2.5" /> Geçmiş Dönem
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px]">
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#F2CFC9] text-[#9E3223] font-semibold">
                        Ağrı: {item.vasPainCurrent}/10
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#DDE7E2] text-[#25423B] font-semibold">
                        Uyum: %{item.adherencePercent}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5E0D8] text-[#4A5551] font-medium">
                        Enerji: {item.energyLevel}/5
                      </span>
                      {item.measurements?.weightKg && (
                        <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5E0D8] text-[#4A5551] font-medium">
                          {item.measurements.weightKg} kg
                        </span>
                      )}
                    </div>

                    {item.difficultExercises && (
                      <div className="text-[11px] text-[#6B4A23]">
                        <strong>Zorlanılan:</strong> {item.difficultExercises}
                      </div>
                    )}
                    {item.patientFeedback && (
                      <p className="text-xs text-[#384742] leading-relaxed">
                        {item.patientFeedback}
                      </p>
                    )}
                    {item.photos && item.photos.length > 0 && (
                      <div className="flex gap-1.5 overflow-x-auto pt-1">
                        {item.photos.map((ph) => (
                          <img
                            key={ph.id}
                            src={ph.dataUrl}
                            alt={ph.name}
                            onClick={() => setPreviewMedia(ph)}
                            className="w-14 h-14 object-cover rounded-lg border border-[#DDD6CC] shrink-0 cursor-zoom-in"
                          />
                        ))}
                      </div>
                    )}
                    {item.clinicianEvaluation && (
                      <div className="rounded-xl bg-white border border-[#CFE0D9] p-2.5 text-[11px] text-[#1C352E]">
                        <strong className="text-[#2B5046]">Fzt. Hilal Kaleli Notu:</strong>{' '}
                        {item.clinicianEvaluation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <PatientBottomNav token={patient.token} patient={patient} packages={packages} activeTab="takip" />
      <MediaPreviewModal item={previewMedia} onClose={() => setPreviewMedia(null)} />
    </div>
  );
};
