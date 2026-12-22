import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  CheckCircle2,
  Dumbbell,
  HeartHandshake,
  Plus,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ClinicSettings,
  DAILY_LIFE_CATEGORY_META,
  DailyLifeCategory,
  DailyLifeItem,
  DailyLifePlan,
  ExerciseItem,
  Patient,
  PatientDailyLifeEntry,
  PatientNotification,
} from '../types/clinic';
import { OCCUPATION_PROFILES, detectOccupationProfile } from '../data/dailyLifeCatalog';
import { appendActivity, generateId } from '../lib/storage';
import { sendWebPush } from '../lib/deviceNotifications';
import { ExerciseVisual } from './ExerciseVisual';

interface PatientDailyLifeTabProps {
  patient: Patient;
  dailyLifeItems: DailyLifeItem[];
  exercises: ExerciseItem[];
  settings: ClinicSettings;
  onUpdatePatient: (next: Patient, options?: { forceFields?: (keyof Patient)[] }) => Promise<boolean | void>;
}

export const PatientDailyLifeTab: React.FC<PatientDailyLifeTabProps> = ({
  patient,
  dailyLifeItems,
  exercises,
  settings,
  onUpdatePatient,
}) => {
  const isMale = patient.anamnesis?.gender === 'Erkek';
  const isPregOrPost = Boolean(
    patient.anamnesis?.pregnancy?.isApplicable &&
      (patient.anamnesis.pregnancy.status === 'hamile' ||
        patient.anamnesis.pregnancy.status === 'dogum_sonrasi')
  );

  const detectedOcc = useMemo(
    () =>
      detectOccupationProfile(
        patient.anamnesis?.occupation,
        patient.anamnesis?.dailySittingHours,
        isPregOrPost,
        patient.anamnesis?.gender
      ),
    [
      patient.anamnesis?.occupation,
      patient.anamnesis?.dailySittingHours,
      isPregOrPost,
      patient.anamnesis?.gender,
    ]
  );

  const basePlan: DailyLifePlan = useMemo(() => {
    const source = patient.draftDailyLifePlan || patient.dailyLifePlan;
    if (source) return source;
    const now = new Date().toISOString();
    return {
      id: generateId('dlp'),
      patientId: patient.id,
      title: `${patient.fullName} — Günlük Yaşam & Ergonomi Rehberi`,
      occupationProfileId: detectedOcc?.id,
      occupationSummary: detectedOcc?.label || patient.anamnesis?.occupation || '',
      generalNotes: '',
      warnings: '',
      createdAt: now,
      updatedAt: now,
      items: [],
    };
  }, [patient.draftDailyLifePlan, patient.dailyLifePlan, patient.id, patient.fullName, patient.anamnesis?.occupation, detectedOcc]);

  const [plan, setPlan] = useState<DailyLifePlan>(basePlan);
  const [dirty, setDirty] = useState(false);

  // Bulut / danışan "Okudum" güncellemelerinde yerel düzenleme yoksa sessizce senkronla
  useEffect(() => {
    if (!dirty) {
      setPlan(basePlan);
    }
  }, [basePlan, dirty]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [selectedOccId, setSelectedOccId] = useState<string>(
    basePlan.occupationProfileId || detectedOcc?.id || 'ofis'
  );

  // Bidirectional picker state
  const [pickerSource, setPickerSource] = useState<'daily_life' | 'exercise'>('daily_life');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerCat, setPickerCat] = useState<'all' | DailyLifeCategory>('all');

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  const visibleOccProfiles = useMemo(
    () => OCCUPATION_PROFILES.filter((o) => !(isMale && o.onlyForFemale)),
    [isMale]
  );

  const activeOccProfile = useMemo(
    () => visibleOccProfiles.find((o) => o.id === selectedOccId) || detectedOcc || visibleOccProfiles[0],
    [visibleOccProfiles, selectedOccId, detectedOcc]
  );

  const hasUnsentDraft = Boolean(patient.draftDailyLifePlan);

  const addDailyLifeItem = (item: DailyLifeItem) => {
    if (plan.items.some((e) => e.sourceType === 'daily_life' && e.sourceId === item.id)) {
      flash('Bu madde zaten listede mevcut.');
      return;
    }
    const entry: PatientDailyLifeEntry = {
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
    };
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      items: [...prev.items, entry],
    }));
    setDirty(true);
  };

  const addExerciseAsDailyLife = (ex: ExerciseItem) => {
    if (plan.items.some((e) => e.sourceType === 'exercise' && e.sourceId === ex.id)) {
      flash('Bu egzersiz videosu zaten listede mevcut.');
      return;
    }
    const entry: PatientDailyLifeEntry = {
      id: generateId('dle'),
      sourceType: 'exercise',
      sourceId: ex.id,
      title: ex.name,
      category: 'gunluk_alis',
      videoUrl: ex.videoUrl,
      gifUrl: ex.gifUrl,
      svgAnimationType: ex.svgAnimationType,
      summary: `${ex.region} • ${ex.muscle} için günlük hayat içinde uygulanabilecek destekleyici video.`,
      steps: ex.instructions,
      cautions: ex.cautions,
      frequencyHint: 'Gün içinde ihtiyaç duyuldukça',
      customNote: ex.clinicianNote || '',
      priority: 'normal',
    };
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      items: [...prev.items, entry],
    }));
    setDirty(true);
    flash('Egzersiz videosu Günlük Yaşam listesine eklendi.');
  };

  const applyOccupationPreset = () => {
    if (!activeOccProfile) return;
    let added = 0;
    const nextItems = [...plan.items];
    for (const id of activeOccProfile.recommendedItemIds) {
      const found = dailyLifeItems.find((d) => d.id === id);
      if (!found) continue;
      if (isMale && found.onlyForFemale) continue;
      if (nextItems.some((e) => e.sourceType === 'daily_life' && e.sourceId === found.id)) continue;
      nextItems.push({
        id: generateId('dle'),
        sourceType: 'daily_life',
        sourceId: found.id,
        title: found.title,
        category: found.category,
        videoUrl: found.videoUrl,
        gifUrl: found.gifUrl,
        svgAnimationType: found.svgAnimationType,
        summary: found.summary,
        steps: found.steps,
        doList: found.doList,
        dontList: found.dontList,
        cautions: found.cautions,
        frequencyHint: found.frequencyHint,
        customNote: found.clinicianNote || '',
        priority: 'yuksek',
      });
      added += 1;
    }
    setPlan((prev) => ({
      ...prev,
      occupationProfileId: activeOccProfile.id,
      occupationSummary: activeOccProfile.label,
      updatedAt: new Date().toISOString(),
      items: nextItems,
    }));
    setDirty(true);
    flash(added > 0 ? `${added} mesleğe özel öneri eklendi.` : 'Bu mesleğin önerilen tüm maddeleri zaten listede.');
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= plan.items.length) return;
    const copy = [...plan.items];
    const [removed] = copy.splice(idx, 1);
    copy.splice(target, 0, removed);
    setPlan((prev) => ({ ...prev, items: copy, updatedAt: new Date().toISOString() }));
    setDirty(true);
  };

  const updateItem = (id: string, patch: Partial<PatientDailyLifeEntry>) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
    setDirty(true);
  };

  const removeItem = (id: string) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      items: prev.items.filter((it) => it.id !== id),
    }));
    setDirty(true);
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const nextPlan: DailyLifePlan = {
        ...plan,
        occupationProfileId: activeOccProfile?.id,
        occupationSummary: activeOccProfile?.label || plan.occupationSummary,
        updatedAt: new Date().toISOString(),
      };
      const updated = appendActivity(
        { ...patient, draftDailyLifePlan: nextPlan },
        'fizyoterapist',
        'Günlük Yaşam rehberini taslak olarak kaydetti',
        `${nextPlan.items.length} madde (henüz danışana gönderilmedi)`
      );
      await onUpdatePatient(updated, { forceFields: ['draftDailyLifePlan'] });
      setPlan(nextPlan);
      setDirty(false);
      flash('Taslak kaydedildi (danışana bildirim gitmedi).');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishAndSend = async () => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const nextPlan: DailyLifePlan = {
        ...plan,
        occupationProfileId: activeOccProfile?.id,
        occupationSummary: activeOccProfile?.label || plan.occupationSummary,
        updatedAt: now,
      };
      const notif: PatientNotification = {
        id: generateId('pn'),
        createdAt: now,
        type: 'daily_life_update',
        title: `${settings.clinicianName || 'Fzt. Hilal Kaleli'} Günlük Yaşam Rehberinizi Güncelledi`,
        summary: `${nextPlan.items.length} maddelik kişiye özel ergonomi ve günlük yaşam öneriniz hazır.`,
        changes: nextPlan.items.slice(0, 5).map((i) => i.title),
        read: false,
      };
      const nextPatient = appendActivity(
        {
          ...patient,
          dailyLifePlan: nextPlan,
          draftDailyLifePlan: undefined,
          patientNotifications: [notif, ...(patient.patientNotifications || [])].slice(0, 40),
        },
        'fizyoterapist',
        'Günlük Yaşam & Ergonomi Rehberini danışana gönderdi',
        `${nextPlan.items.length} madde yayınlandı`
      );
      await onUpdatePatient(nextPatient, { forceFields: ['dailyLifePlan', 'draftDailyLifePlan'] });
      setPlan(nextPlan);
      setDirty(false);
      if ((patient.pushSubscriptions || []).length > 0) {
        sendWebPush(patient.pushSubscriptions || [], {
          title: 'Günlük Yaşam Rehberiniz Hazır',
          body: `${settings.clinicianName || 'Fzt. Hilal Kaleli'} size özel ${nextPlan.items.length} maddelik ergonomi rehberi paylaştı.`,
          url: `/gunluk-yasam/${patient.token}`,
          tag: `daily-life-${patient.id}`,
        }).catch(() => {});
      }
      flash('Günlük Yaşam Rehberi kaydedildi ve danışana gönderildi!');
    } finally {
      setSaving(false);
    }
  };

  const filteredDailyPicker = useMemo(() => {
    const q = pickerQuery.trim().toLocaleLowerCase('tr-TR');
    return dailyLifeItems.filter((it) => {
      if (isMale && it.onlyForFemale) return false;
      if (pickerCat !== 'all' && it.category !== pickerCat) return false;
      if (!q) return true;
      return [it.title, it.summary, ...(it.occupations || []), ...(it.targetRegions || [])]
        .join(' ')
        .toLocaleLowerCase('tr-TR')
        .includes(q);
    });
  }, [dailyLifeItems, isMale, pickerCat, pickerQuery]);

  const filteredExercisePicker = useMemo(() => {
    const q = pickerQuery.trim().toLocaleLowerCase('tr-TR');
    return exercises
      .filter((ex) => {
        if (isMale && ex.domain === 'hamilelik') return false;
        if (!q) return true;
        return [ex.name, ex.region, ex.muscle, ex.englishName || '']
          .join(' ')
          .toLocaleLowerCase('tr-TR')
          .includes(q);
      })
      .slice(0, 30);
  }, [exercises, isMale, pickerQuery]);

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl bg-[#1C352E] text-white text-xs font-bold shadow-xl">
          {toast}
        </div>
      )}

      {/* Occupational Analysis Card */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-[#3B665B]" />
              <h2 className="font-editorial text-xl font-bold text-[#1E2422]">
                Mesleki Analiz &amp; Günlük Yaşam Öneri Motoru
              </h2>
            </div>
            <p className="text-xs text-[#5C6763]">
              Anamnez Meslek Bilgisi:{' '}
              <strong className="text-[#1E2422]">
                {patient.anamnesis?.occupation || 'Belirtilmemiş'}
              </strong>
              {typeof patient.anamnesis?.dailySittingHours === 'number' && (
                <> • Günlük Oturma: <strong>{patient.anamnesis.dailySittingHours} saat</strong></>
              )}
              {detectedOcc && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-[#EBF2EF] text-[#25423B] text-[10px] font-bold">
                  Otomatik Öneri: {detectedOcc.shortLabel}
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedOccId}
              onChange={(e) => setSelectedOccId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#CBD8D3] bg-[#FAF8F5] text-xs font-bold text-[#1E2422]"
            >
              {visibleOccProfiles.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={applyOccupationPreset}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-4 h-4" /> Bu Mesleğin Önerilen Rehberini Ekle
            </button>
          </div>
        </div>

        {activeOccProfile && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-2xl bg-[#FDF2F0] border border-[#F2CFC9] space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#9E3223]">
                <XCircle className="w-4 h-4" /> Biyomekanik Riskler ({activeOccProfile.shortLabel})
              </div>
              <ul className="space-y-1 text-xs text-[#6B271D]">
                {activeOccProfile.biomechanicalRisks.map((r, i) => (
                  <li key={i}>• {r}</li>
                ))}
              </ul>
            </div>
            <div className="p-3.5 rounded-2xl bg-[#EEF7F2] border border-[#C6E4D4] space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E5C3A]">
                <CheckCircle2 className="w-4 h-4" /> Günlük Mikro Alışkanlıklar
              </div>
              <ul className="space-y-1 text-xs text-[#234734]">
                {activeOccProfile.dailyMicroHabits.map((h, i) => (
                  <li key={i}>• {h}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Save / Publish Bar */}
      <div className="bg-[#F3F7F5] rounded-2xl border border-[#DDE7E2] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#25423B] space-y-0.5">
          <div className="font-extrabold">
            {dirty
              ? '⚠ Kaydedilmemiş değişiklikleriniz var.'
              : hasUnsentDraft
                ? 'Taslak kaydedildi — henüz danışana gönderilmedi.'
                : patient.dailyLifePlan
                  ? `Yayında • ${patient.dailyLifePlan.items.length} madde (Yalnızca aktif paketi olan danışanda görünür)`
                  : 'Henüz danışana gönderilmiş bir Günlük Yaşam Rehberi yok.'}
          </div>
          <div className="text-[11px] text-[#4A5551]">
            <strong>Taslağa Kaydet</strong> sessizce saklar; <strong>Kaydet ve Danışana Gönder</strong> danışan portalında yayınlar ve bildirim gönderir.
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveDraft}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-[#EBF2EF] border border-[#3B665B] text-[#25423B] text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" /> Taslağa Kaydet
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handlePublishAndSend}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <Send className="w-4 h-4" /> Kaydet ve Danışana Gönder
          </button>
        </div>
      </div>

      {/* Main 2-column Editor + Bidirectional Picker */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Assigned Items */}
        <div className="xl:col-span-7 space-y-4">
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-4 shadow-sm space-y-3">
            <h3 className="font-bold text-sm text-[#1E2422]">Genel Not &amp; Uyarılar</h3>
            <input
              value={plan.title}
              onChange={(e) => { setPlan((p) => ({ ...p, title: e.target.value })); setDirty(true); }}
              placeholder="Plan başlığı"
              className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm font-semibold"
            />
            <textarea
              rows={2}
              value={plan.generalNotes}
              onChange={(e) => { setPlan((p) => ({ ...p, generalNotes: e.target.value })); setDirty(true); }}
              placeholder="Danışanın mesleğine ve yaşamına özel genel öneri notunuz..."
              className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-xs"
            />
            <input
              value={plan.warnings}
              onChange={(e) => { setPlan((p) => ({ ...p, warnings: e.target.value })); setDirty(true); }}
              placeholder="Kırmızı çizgi / kaçınılması gereken kritik uyarı..."
              className="w-full px-3 py-2 rounded-xl border border-[#F2CFC9] bg-[#FDF9F8] text-xs"
            />
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#1E2422]">
                Danışana Eklenen Maddeler ({plan.items.length})
              </h3>
            </div>
            {plan.items.length === 0 ? (
              <div className="bg-white rounded-3xl border border-dashed border-[#D6CFC4] p-8 text-center text-xs text-[#6C7773]">
                Yukarıdan <strong>"Bu Mesleğin Önerilen Rehberini Ekle"</strong> butonuna tıklayın veya sağ taraftaki iki katalogdan madde/video seçin.
              </div>
            ) : (
              plan.items.map((item, idx) => (
                <div key={item.id} className="bg-white rounded-3xl border border-[#E5E0D8] p-4 shadow-sm space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E5E0D8] text-[10px] font-bold text-[#4A5551]">
                          #{idx + 1}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.sourceType === 'exercise'
                            ? 'bg-[#EEF4FA] text-[#26547C]'
                            : 'bg-[#EBF2EF] text-[#25423B]'
                        }`}>
                          {item.sourceType === 'exercise' ? 'Egzersiz Kataloğu' : 'Günlük Yaşam'}
                        </span>
                        {item.acknowledgedByPatientAt && (
                          <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-bold">
                            ✓ Danışan Uyguluyor
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-sm text-[#1E2422]">{item.title}</h4>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => moveItem(idx, -1)} className="p-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#EBF2EF] cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => moveItem(idx, 1)} className="p-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#EBF2EF] cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                      <button type="button" onClick={() => removeItem(item.id)} className="p-1.5 rounded-lg bg-[#FDF4F2] text-[#9E3223] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                  <ExerciseVisual
                    videoUrl={item.videoUrl}
                    gifUrl={item.gifUrl}
                    svgAnimationType={item.svgAnimationType}
                    name={item.title}
                    className="w-full h-36 rounded-2xl"
                    disableCoreFallback
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={item.priority || 'normal'}
                      onChange={(e) => updateItem(item.id, { priority: e.target.value as 'yuksek' | 'normal' })}
                      className="px-3 py-1.5 rounded-xl border border-[#DCD6CC] text-xs font-semibold bg-white"
                    >
                      <option value="yuksek">⭐ Öncelikli Dikkat</option>
                      <option value="normal">Normal Öncelik</option>
                    </select>
                    <input
                      value={item.frequencyHint || ''}
                      onChange={(e) => updateItem(item.id, { frequencyHint: e.target.value })}
                      placeholder="Ne zaman? (Örn: Her 30 dk'da)"
                      className="px-3 py-1.5 rounded-xl border border-[#DCD6CC] text-xs"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={item.customNote}
                    onChange={(e) => updateItem(item.id, { customNote: e.target.value })}
                    placeholder="Danışana özel notunuz (Fzt. Hilal Kaleli Notu)..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-xs"
                  />
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Bidirectional Catalog Picker */}
        <div className="xl:col-span-5">
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-4 shadow-sm space-y-3 xl:sticky xl:top-20">
            <div className="grid grid-cols-2 gap-1.5 bg-[#FAF8F5] p-1 rounded-2xl border border-[#EAE5DC]">
              <button
                type="button"
                onClick={() => { setPickerSource('daily_life'); setPickerCat('all'); }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  pickerSource === 'daily_life' ? 'bg-[#3B665B] text-white' : 'text-[#4A5551]'
                }`}
              >
                <HeartHandshake className="w-3.5 h-3.5" /> Günlük Yaşam
              </button>
              <button
                type="button"
                onClick={() => setPickerSource('exercise')}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  pickerSource === 'exercise' ? 'bg-[#3B665B] text-white' : 'text-[#4A5551]'
                }`}
              >
                <Dumbbell className="w-3.5 h-3.5" /> Egzersiz Videoları
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-[#6C7773] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder={pickerSource === 'daily_life' ? 'Ara: mouse, süpürge, yastık...' : 'Egzersiz videosu ara...'}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DCD6CC] text-xs bg-[#FAF8F5] focus:bg-white"
              />
            </div>

            {pickerSource === 'daily_life' && (
              <select
                value={pickerCat}
                onChange={(e) => setPickerCat(e.target.value as 'all' | DailyLifeCategory)}
                className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-xs font-semibold bg-white"
              >
                <option value="all">Tüm Kategoriler</option>
                {DAILY_LIFE_CATEGORY_META.map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            )}

            <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
              {pickerSource === 'daily_life'
                ? filteredDailyPicker.map((it) => {
                    const already = plan.items.some((e) => e.sourceType === 'daily_life' && e.sourceId === it.id);
                    return (
                      <div key={it.id} className="p-3 rounded-2xl border border-[#EAE5DC] hover:border-[#3B665B] flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1E2422] leading-snug">{it.title}</div>
                          <div className="text-[10px] text-[#6C7773] mt-0.5 truncate">{it.occupations.join(', ')}</div>
                        </div>
                        <button
                          type="button"
                          disabled={already}
                          onClick={() => addDailyLifeItem(it)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer ${
                            already
                              ? 'bg-[#EBF2EF] text-[#3B665B] opacity-70 cursor-default'
                              : 'bg-[#3B665B] text-white hover:bg-[#25423B]'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" /> {already ? 'Eklendi' : 'Ekle'}
                        </button>
                      </div>
                    );
                  })
                : filteredExercisePicker.map((ex) => {
                    const already = plan.items.some((e) => e.sourceType === 'exercise' && e.sourceId === ex.id);
                    return (
                      <div key={ex.id} className="p-3 rounded-2xl border border-[#EAE5DC] hover:border-[#3B665B] flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1E2422] leading-snug">{ex.name}</div>
                          <div className="text-[10px] text-[#6C7773] mt-0.5 truncate">{ex.region} • {ex.muscle}</div>
                        </div>
                        <button
                          type="button"
                          disabled={already}
                          onClick={() => addExerciseAsDailyLife(ex)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 cursor-pointer ${
                            already
                              ? 'bg-[#EEF4FA] text-[#26547C] opacity-70 cursor-default'
                              : 'bg-[#26547C] text-white hover:bg-[#1B3D5C]'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" /> {already ? 'Eklendi' : 'Ekle'}
                        </button>
                      </div>
                    );
                  })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
