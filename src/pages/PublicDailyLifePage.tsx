import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Dumbbell,
  HeartHandshake,
  Lock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  DAILY_LIFE_CATEGORY_META,
  DailyLifeCategory,
  Patient,
  ServicePackage,
} from '../types/clinic';
import {
  appendActivity,
  findPatientByToken,
  getCachedPackages,
  getCachedPatientByToken,
  loadPackages,
  patchPatientFromPortal,
  recordPatientPresence,
} from '../lib/storage';
import { getSupabaseClient } from '../lib/supabase';
import { BrandLogo } from '../components/BrandLogo';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { PatientBottomNav } from '../components/PatientBottomNav';
import { getExerciseAccessState } from '../components/PatientPackagesSection';
import { OCCUPATION_PROFILES } from '../data/dailyLifeCatalog';

export const PublicDailyLifePage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [catFilter, setCatFilter] = useState<'all' | DailyLifeCategory>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = async (silent = false) => {
    if (!token) return;
    if (!silent) setRefreshing(true);
    try {
      const [p, pkgs] = await Promise.all([findPatientByToken(token), loadPackages()]);
      if (p) setPatient(p);
      setPackages(pkgs);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const cachedP = token ? getCachedPatientByToken(token) : null;
    if (cachedP) {
      setPatient(cachedP);
      setPackages(getCachedPackages());
      setLoading(false);
    }
    void loadData(true);
  }, [token]);

  useEffect(() => {
    if (!patient?.token) return;
    void recordPatientPresence(patient, 'Günlük yaşam rehberini görüntüledi');
  }, [patient?.token]);

  // Realtime + visible tab refresh
  useEffect(() => {
    if (!token) return;
    const sb = getSupabaseClient();
    const channel = sb
      ? sb
          .channel(`daily-life-${token}`)
          .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'patients' }, () => {
            void loadData(true);
          })
          .subscribe()
      : null;

    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadData(true);
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (sb && channel) void sb.removeChannel(channel);
    };
  }, [token]);

  const access = patient ? getExerciseAccessState(patient) : null;
  const plan = patient?.dailyLifePlan;
  const isMale = patient?.anamnesis?.gender === 'Erkek';

  const visibleItems = useMemo(() => {
    if (!plan) return [];
    return plan.items.filter((it) => {
      if (isMale && it.category === 'hamilelik_anne') return false;
      if (catFilter !== 'all' && it.category !== catFilter) return false;
      return true;
    });
  }, [plan, isMale, catFilter]);

  const usedCategories = useMemo(() => {
    if (!plan) return [];
    const set = new Set<DailyLifeCategory>();
    plan.items.forEach((it) => {
      if (!(isMale && it.category === 'hamilelik_anne')) set.add(it.category);
    });
    return DAILY_LIFE_CATEGORY_META.filter((c) => set.has(c.id));
  }, [plan, isMale]);

  const occProfile = useMemo(() => {
    if (!plan?.occupationProfileId) return null;
    const found = OCCUPATION_PROFILES.find((o) => o.id === plan.occupationProfileId);
    if (found && isMale && found.onlyForFemale) return null;
    return found || null;
  }, [plan?.occupationProfileId, isMale]);

  const handleToggleAck = async (entryId: string, already: boolean) => {
    if (!patient || !plan) return;
    setBusyId(entryId);
    try {
      const now = new Date().toISOString();
      const targetTitle = plan.items.find((i) => i.id === entryId)?.title || 'Madde';
      const updated = await patchPatientFromPortal(patient.token, (latest) => {
        if (!latest.dailyLifePlan) return latest;
        const nextItems = latest.dailyLifePlan.items.map((it) =>
          it.id === entryId
            ? { ...it, acknowledgedByPatientAt: already ? undefined : now }
            : it
        );
        const nextPat: Patient = {
          ...latest,
          dailyLifePlan: { ...latest.dailyLifePlan, items: nextItems },
        };
        return already
          ? nextPat
          : appendActivity(nextPat, 'danisan', 'Günlük yaşam önerisini uyguladığını işaretledi', targetTitle);
      });
      if (updated) setPatient(updated);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="text-sm font-semibold text-[#3B665B]">Yükleniyor...</div>
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-8 max-w-md w-full text-center space-y-4">
          <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">Kayıt Bulunamadı</h1>
          <Link to="/giris" className="inline-flex px-5 py-2.5 rounded-xl bg-[#3B665B] text-white text-sm font-bold">
            Giriş Sayfasına Dön
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-24 md:pb-12">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E5E0D8] px-4 py-3">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              to={`/danisan/${patient.token}`}
              className="p-2 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#E5E0D8] text-[#25423B] shrink-0"
              aria-label="Ana sayfaya dön"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <BrandLogo size="sm" subtitle="Günlük Yaşam & Ergonomi Rehberi" />
          </div>
          <button
            type="button"
            onClick={() => void loadData(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E5E0D8] text-xs font-bold text-[#3B665B] cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Yenile
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-5 space-y-5">
        {/* Seamless Switcher: Egzersiz Programım <-> Günlük Yaşam Rehberim */}
        <div className="grid grid-cols-2 gap-2 bg-white p-1.5 rounded-2xl border border-[#E5E0D8] shadow-sm">
          <Link
            to={`/program/${patient.token}`}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold text-[#4A5551] hover:bg-[#FAF8F5]"
          >
            <Dumbbell className="w-4 h-4" /> Egzersiz Programım
          </Link>
          <div className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold bg-[#3B665B] text-white">
            <HeartHandshake className="w-4 h-4" /> Günlük Yaşam Rehberim
          </div>
        </div>

        {/* Strictly Package-Gated View */}
        {!access?.hasAccess ? (
          <div className="bg-white rounded-3xl border border-dashed border-[#D6CFC4] p-8 text-center space-y-3 shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FFF8EB] text-[#8A5A2B] flex items-center justify-center">
              <Lock className="w-7 h-7" />
            </div>
            <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">
              {access?.reason === 'paused'
                ? 'Paketiniz Donduruldu / Durduruldu'
                : access?.reason === 'expired'
                  ? 'Paket Süreniz Tamamlandı'
                  : 'Paket Başlatılması Bekleniyor'}
            </h1>
            <p className="text-sm text-[#5C6763] max-w-md mx-auto leading-relaxed">
              {access?.reason === 'paused'
                ? 'Paketiniz tekrar aktif edildiğinde kişiye özel Günlük Hayatta Dikkat Edilmesi Gerekenler rehberiniz burada açılacaktır.'
                : access?.reason === 'expired'
                  ? 'Egzersiz ve günlük yaşam rehberinize yeniden erişmek için Fzt. Hilal Kaleli ile iletişime geçebilirsiniz.'
                  : 'Kişiye özel günlük yaşam ve ergonomi rehberiniz paketiniz aktif edildiğinde burada açılacaktır.'}
            </p>
            <Link
              to={`/danisan/${patient.token}`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#3B665B] text-white text-xs font-bold"
            >
              Ana Sayfaya Dön
            </Link>
          </div>
        ) : !plan || plan.items.length === 0 ? (
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-8 text-center space-y-2 shadow-sm">
            <HeartHandshake className="w-10 h-10 mx-auto text-[#3B665B]" />
            <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">
              Günlük Yaşam Rehberiniz Hazırlanıyor
            </h1>
            <p className="text-sm text-[#5C6763] max-w-md mx-auto">
              Fzt. Hilal Kaleli mesleğinize ve günlük düzeninize özel ergonomi önerilerini eklediğinde burada görüntülenecektir.
            </p>
          </div>
        ) : (
          <>
            {/* Plan Header */}
            <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">{plan.title}</h1>
                  {plan.occupationSummary && (
                    <p className="text-xs font-bold text-[#3B665B] mt-0.5">
                      Meslek / Profil: {plan.occupationSummary}
                    </p>
                  )}
                </div>
                {access.remainingDays !== null && (
                  <span className="px-3 py-1 rounded-full bg-[#EBF7F0] text-[#1C5C3A] text-xs font-bold border border-[#A6D8BC]">
                    Pakette {access.remainingDays} gün kaldı
                  </span>
                )}
              </div>
              {plan.generalNotes && (
                <p className="text-sm text-[#3A4340] leading-relaxed bg-[#FAF8F5] p-3.5 rounded-2xl border border-[#EAE5DC]">
                  {plan.generalNotes}
                </p>
              )}
              {plan.warnings && (
                <div className="p-3.5 rounded-2xl bg-[#FDF2F0] border border-[#F2CFC9] text-xs text-[#9E3223] font-semibold">
                  <strong>Önemli Uyarı:</strong> {plan.warnings}
                </div>
              )}
              {occProfile && occProfile.dailyMicroHabits.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-[#EEF7F2] border border-[#C6E4D4] space-y-1">
                  <div className="text-xs font-extrabold text-[#1E5C3A]">
                    Günlük Mikro Alışkanlıklarınız ({occProfile.shortLabel})
                  </div>
                  <ul className="space-y-1 text-xs text-[#234734]">
                    {occProfile.dailyMicroHabits.map((h, i) => (
                      <li key={i}>• {h}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Category Filter Chips */}
            {usedCategories.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCatFilter('all')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    catFilter === 'all'
                      ? 'bg-[#3B665B] text-white border-[#3B665B]'
                      : 'bg-white text-[#4A5551] border-[#E5E0D8]'
                  }`}
                >
                  Tümü ({plan.items.length})
                </button>
                {usedCategories.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCatFilter(c.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      catFilter === c.id
                        ? 'bg-[#3B665B] text-white border-[#3B665B]'
                        : 'bg-white text-[#4A5551] border-[#E5E0D8]'
                    }`}
                  >
                    {c.shortLabel}
                  </button>
                ))}
              </div>
            )}

            {/* Item Cards */}
            <div className="space-y-4">
              {visibleItems.map((item, idx) => {
                const acked = Boolean(item.acknowledgedByPatientAt);
                const catMeta = DAILY_LIFE_CATEGORY_META.find((c) => c.id === item.category);
                return (
                  <article
                    key={item.id}
                    className={`bg-white rounded-3xl border shadow-sm overflow-hidden transition-all ${
                      acked ? 'border-[#A6D8BC]' : 'border-[#E5E0D8]'
                    }`}
                  >
                    <ExerciseVisual
                      videoUrl={item.videoUrl}
                      gifUrl={item.gifUrl}
                      svgAnimationType={item.svgAnimationType}
                      name={item.title}
                      className="w-full h-52 sm:h-64"
                      disableCoreFallback
                    />
                    <div className="p-5 space-y-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E5E0D8] text-[10px] font-bold text-[#4A5551]">
                          #{idx + 1}
                        </span>
                        {catMeta && (
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${catMeta.badgeClass}`}>
                            {catMeta.shortLabel}
                          </span>
                        )}
                        {item.priority === 'yuksek' && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFF8EB] text-[#8A5A2B] border border-[#E5C9A8] text-[10px] font-bold">
                            ⭐ Öncelikli Dikkat
                          </span>
                        )}
                        {item.frequencyHint && (
                          <span className="px-2.5 py-0.5 rounded-full bg-[#EBF2EF] text-[#25423B] text-[10px] font-bold">
                            {item.frequencyHint}
                          </span>
                        )}
                      </div>

                      <h2 className="font-bold text-base text-[#1E2422] leading-snug">{item.title}</h2>
                      {item.summary && (
                        <p className="text-sm text-[#3A4340] leading-relaxed">{item.summary}</p>
                      )}

                      {item.steps && item.steps.length > 0 && (
                        <div className="space-y-1.5">
                          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#25423B]">
                            Nasıl Yapılır?
                          </h3>
                          <ol className="list-decimal pl-5 space-y-1 text-xs text-[#3A4340]">
                            {item.steps.map((s, i) => (
                              <li key={i} className="leading-relaxed">{s}</li>
                            ))}
                          </ol>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {item.doList && item.doList.length > 0 && (
                          <div className="p-3.5 rounded-2xl bg-[#EEF7F2] border border-[#C6E4D4] space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E5C3A]">
                              <CheckCircle2 className="w-4 h-4" /> Doğru Yapılış
                            </div>
                            <ul className="space-y-1 text-xs text-[#234734]">
                              {item.doList.map((d, i) => (
                                <li key={i}>• {d}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {item.dontList && item.dontList.length > 0 && (
                          <div className="p-3.5 rounded-2xl bg-[#FDF2F0] border border-[#F2CFC9] space-y-1">
                            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#9E3223]">
                              <XCircle className="w-4 h-4" /> Kaçınılması Gerekenler
                            </div>
                            <ul className="space-y-1 text-xs text-[#6B271D]">
                              {item.dontList.map((d, i) => (
                                <li key={i}>• {d}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {item.cautions && (
                        <div className="p-3 rounded-2xl bg-[#FFF8EB] border border-[#F2DDB5] text-xs text-[#7D4F12]">
                          <strong>Dikkat:</strong> {item.cautions}
                        </div>
                      )}
                      {item.customNote && (
                        <div className="p-3 rounded-2xl bg-[#F3F7F5] border border-[#D4E3DC] text-xs text-[#25423B]">
                          <strong>Fzt. Hilal Kaleli Notu:</strong> {item.customNote}
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleToggleAck(item.id, acked)}
                        className={`w-full py-3 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60 ${
                          acked
                            ? 'bg-[#16A34A] text-white'
                            : 'bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#CBD8D3] text-[#25423B]'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {acked ? 'Okudum / Günlük Hayatımda Uyguluyorum ✓' : 'Okudum, Günlük Hayatımda Uygulayacağım'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </main>

      <PatientBottomNav token={patient.token} patient={patient} packages={packages} activeTab="program" />
    </div>
  );
};
