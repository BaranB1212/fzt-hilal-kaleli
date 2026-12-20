import React, { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Home,
  Package,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  Patient,
  PatientPackageSubscription,
  ServicePackage,
} from '../types/clinic';
import { appendActivity, formatDateTr, generateId } from '../lib/storage';

export function inferPackageMetrics(pkg?: ServicePackage): {
  durationDays?: number;
  totalSessions?: number;
} {
  if (!pkg) return { durationDays: 30 };
  if (pkg.durationDays || pkg.totalSessions) {
    return { durationDays: pkg.durationDays, totalSessions: pkg.totalSessions };
  }
  const text = `${pkg.name} ${pkg.durationLabel} ${pkg.sessionsInfo}`.toLocaleLowerCase('tr-TR');
  if (pkg.category === 'evde_terapi') {
    const m = text.match(/(\d+)\s*(?:'?l[iıuü]|seans)/i);
    if (m) return { totalSessions: Math.max(1, Number(m[1])) };
    if (text.includes('tek') || text.includes('deneme')) return { totalSessions: 1 };
    return { totalSessions: 1 };
  }
  const ay = text.match(/(\d+)\s*ay/i);
  if (ay) return { durationDays: Number(ay[1]) * 30 };
  const hafta = text.match(/(\d+)\s*hafta/i);
  if (hafta) return { durationDays: Number(hafta[1]) * 7 };
  const gun = text.match(/(\d+)\s*g[üu]n/i);
  if (gun) return { durationDays: Number(gun[1]) };
  return { durationDays: 30 };
}

export function getSubscriptionStats(sub: PatientPackageSubscription) {
  const usedSessions = sub.sessionLogs?.length || 0;
  const remainingSessions =
    typeof sub.totalSessions === 'number'
      ? Math.max(0, sub.totalSessions - usedSessions)
      : null;

  let remainingDays: number | null = null;
  let endDateIso: string | null = null;
  if (sub.startedAt && typeof sub.durationDays === 'number' && sub.durationDays > 0) {
    const start = new Date(`${sub.startedAt}T00:00:00`);
    const end = new Date(start.getTime() + sub.durationDays * 86400000);
    endDateIso = end.toISOString().slice(0, 10);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    remainingDays = Math.max(0, Math.ceil((end.getTime() - today.getTime()) / 86400000));
  }
  return { usedSessions, remainingSessions, remainingDays, endDateIso };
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
  const [selectedPkgId, setSelectedPkgId] = useState(packages[0]?.id || 'custom');
  const [customName, setCustomName] = useState('');
  const [category, setCategory] = useState<'online' | 'evde_terapi'>(
    packages[0]?.category || 'online'
  );
  const [purchasedAt, setPurchasedAt] = useState(todayIso());
  const [durationDays, setDurationDays] = useState<string>(
    String(inferPackageMetrics(packages[0]).durationDays || 30)
  );
  const [totalSessions, setTotalSessions] = useState<string>(
    String(inferPackageMetrics(packages[0]).totalSessions || '')
  );
  const [startNow, setStartNow] = useState(false);
  const [subNote, setSubNote] = useState('');

  // Inline start-date & session-log pickers per subscription
  const [startingId, setStartingId] = useState<string | null>(null);
  const [startDateInput, setStartDateInput] = useState(todayIso());
  const [loggingId, setLoggingId] = useState<string | null>(null);
  const [logDateInput, setLogDateInput] = useState(todayIso());
  const [logNoteInput, setLogNoteInput] = useState('');

  const handleSelectCatalogPkg = (id: string) => {
    setSelectedPkgId(id);
    if (id === 'custom') return;
    const found = packages.find((p) => p.id === id);
    if (!found) return;
    setCategory(found.category || 'online');
    const m = inferPackageMetrics(found);
    setDurationDays(m.durationDays ? String(m.durationDays) : '');
    setTotalSessions(m.totalSessions ? String(m.totalSessions) : '');
  };

  const handleAssignPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const catalogPkg = packages.find((p) => p.id === selectedPkgId);
    const name =
      selectedPkgId === 'custom'
        ? customName.trim()
        : catalogPkg?.name || 'Kişiye Özel Paket';
    if (!name) return;

    const dDays = Number(durationDays) > 0 ? Number(durationDays) : undefined;
    const tSess = Number(totalSessions) > 0 ? Number(totalSessions) : undefined;

    const newSub: PatientPackageSubscription = {
      id: generateId('sub'),
      packageId: catalogPkg?.id,
      packageName: name,
      category,
      purchasedAt: purchasedAt || todayIso(),
      startedAt: startNow ? purchasedAt || todayIso() : undefined,
      durationDays: category === 'online' ? dDays || 30 : dDays,
      totalSessions: category === 'evde_terapi' ? tSess || 1 : tSess,
      sessionLogs: [],
      status: startNow ? 'aktif' : 'bekliyor',
      note: subNote.trim() || undefined,
    };

    const next = appendActivity(
      { ...patient, subscriptions: [newSub, ...subs] },
      'fizyoterapist',
      `Paket tanımlandı: ${name}`,
      startNow ? `Başlatıldı (${newSub.startedAt})` : `Alım tarihi: ${newSub.purchasedAt}`
    );
    await onUpdatePatient(next);
    setCustomName('');
    setSubNote('');
    setStartNow(false);
  };

  const handleStartSubscription = async (sub: PatientPackageSubscription) => {
    const startDt = startDateInput || todayIso();
    const updated = subs.map((s) =>
      s.id === sub.id ? { ...s, startedAt: startDt, status: 'aktif' as const } : s
    );
    const next = appendActivity(
      { ...patient, subscriptions: updated },
      'fizyoterapist',
      `Paket başlatıldı: ${sub.packageName}`,
      `Başlangıç tarihi: ${formatDateTr(startDt)}`
    );
    await onUpdatePatient(next);
    setStartingId(null);
  };

  const handleAddSessionLog = async (sub: PatientPackageSubscription) => {
    const logDate = logDateInput || todayIso();
    const newLog = {
      id: generateId('sl'),
      date: logDate,
      note: logNoteInput.trim() || 'Hizmet / seans uygulandı',
    };
    const nextLogs = [newLog, ...(sub.sessionLogs || [])];
    const reachedEnd =
      typeof sub.totalSessions === 'number' && nextLogs.length >= sub.totalSessions;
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
    const next = appendActivity(
      { ...patient, subscriptions: updated },
      'fizyoterapist',
      `Hizmet verildi: ${sub.packageName}`,
      `${formatDateTr(logDate)} • ${newLog.note}`
    );
    await onUpdatePatient(next);
    setLoggingId(null);
    setLogNoteInput('');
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

  const handleDeleteSubscription = async (subId: string) => {
    if (!confirm('Bu paket tanımını ve seans kayıtlarını silmek istiyor musunuz?')) return;
    await onUpdatePatient({
      ...patient,
      subscriptions: subs.filter((s) => s.id !== subId),
    });
  };

  return (
    <div className="space-y-4">
      {/* Header + Patient Created Date */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-editorial text-xl font-bold text-[#1E2422] flex items-center gap-2">
              <Package className="w-5 h-5 text-[#3B665B]" />
              Danışan Paketleri, Kalan Gün &amp; Evde Hizmet Seans Takibi
            </h3>
            <p className="text-xs text-[#5C6763] mt-0.5">
              Danışan kayıt / talep tarihi: <strong>{formatDateTr(patient.createdAt)}</strong> • Her paketi ayrı ayrı başlatıp verilen hizmetleri tarihli kaydedebilirsiniz.
            </p>
          </div>
        </div>

        {/* Assign New Package Form */}
        <form
          onSubmit={handleAssignPackage}
          className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-4 space-y-3"
        >
          <div className="text-xs font-bold text-[#25423B]">+ Danışana Paket / Evde Hizmet Tanımla</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              value={selectedPkgId}
              onChange={(e) => handleSelectCatalogPkg(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
            >
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.category === 'evde_terapi' ? 'Evde' : 'Online'}] {p.name}
                </option>
              ))}
              <option value="custom">★ Özel Paket / Tek Seans Tanımla</option>
            </select>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as 'online' | 'evde_terapi')}
              className="px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
            >
              <option value="online">Online Süreli Paket (Gün)</option>
              <option value="evde_terapi">Evde Hizmet (Seanslı / Tekli)</option>
            </select>

            {category === 'online' ? (
              <input
                type="number"
                min={1}
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                placeholder="Süre (Gün — örn. 30, 90)"
                className="px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
              />
            ) : (
              <input
                type="number"
                min={1}
                value={totalSessions}
                onChange={(e) => setTotalSessions(e.target.value)}
                placeholder="Seans Adedi (1, 5, 10...)"
                className="px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
              />
            )}

            <div>
              <input
                type="date"
                value={purchasedAt}
                onChange={(e) => setPurchasedAt(e.target.value)}
                title="Paket Alım / Talep Tarihi"
                className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
              />
            </div>
          </div>

          {selectedPkgId === 'custom' && (
            <input
              required
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Paket adı (Örn. Evde Manuel Terapi 5'li Paket veya Tekli TENS)"
              className="w-full px-3.5 py-2 rounded-xl border border-[#3B665B] bg-white text-sm"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <input
                value={subNote}
                onChange={(e) => setSubNote(e.target.value)}
                placeholder="Kısa paket notu (isteğe bağlı)"
                className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl border border-[#DDD6CC] bg-white text-xs"
              />
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#25423B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={startNow}
                  onChange={(e) => setStartNow(e.target.checked)}
                  className="accent-[#3B665B]"
                />
                Hemen başlat
              </label>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Paketi Tanımla
            </button>
          </div>
        </form>

        {/* Active & Pending Subscriptions List */}
        {subs.length === 0 ? (
          <div className="text-center py-6 text-xs text-[#6C7773] border border-dashed border-[#DDD6CC] rounded-2xl">
            Henüz bu danışana tanımlı paket yok. Yukarıdan Online veya Evde Hizmet paketi ekleyebilirsiniz.
          </div>
        ) : (
          <div className="space-y-3">
            {subs.map((sub) => {
              const { usedSessions, remainingSessions, remainingDays, endDateIso } =
                getSubscriptionStats(sub);
              const isHome = sub.category === 'evde_terapi';
              return (
                <div
                  key={sub.id}
                  className={`rounded-2xl border p-4 space-y-3 ${
                    sub.status === 'tamamlandi'
                      ? 'bg-[#FAF8F5] border-[#DDD6CC]'
                      : isHome
                        ? 'bg-[#FDF9F5] border-[#E6CBB5]'
                        : 'bg-[#F5FAF7] border-[#CBE0D6]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            isHome
                              ? 'bg-[#8A4F2B] text-white'
                              : 'bg-[#2B5046] text-white'
                          }`}
                        >
                          {isHome ? <Home className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {isHome ? 'Evde Hizmet' : 'Online Paket'}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            sub.status === 'aktif'
                              ? 'bg-[#2E7D5B] text-white'
                              : sub.status === 'tamamlandi'
                                ? 'bg-[#6C7773] text-white'
                                : 'bg-[#D9822B] text-white'
                          }`}
                        >
                          {sub.status === 'aktif'
                            ? 'Aktif'
                            : sub.status === 'tamamlandi'
                              ? 'Tamamlandı'
                              : 'Başlatılmayı Bekliyor'}
                        </span>
                      </div>
                      <h4 className="font-bold text-base text-[#1E2422]">{sub.packageName}</h4>
                      <div className="text-[11px] text-[#5C6763] flex flex-wrap gap-x-3 gap-y-0.5">
                        <span>Alım: <strong>{formatDateTr(sub.purchasedAt)}</strong></span>
                        {sub.startedAt && (
                          <span>Başlangıç: <strong>{formatDateTr(sub.startedAt)}</strong></span>
                        )}
                        {endDateIso && (
                          <span>Bitiş: <strong>{formatDateTr(endDateIso)}</strong></span>
                        )}
                      </div>
                      {sub.note && <div className="text-xs text-[#4A5551]">{sub.note}</div>}
                    </div>

                    {/* Remaining Counter Badge */}
                    <div className="flex items-center gap-2">
                      {remainingDays !== null && (
                        <div className="text-right bg-white px-3.5 py-2 rounded-2xl border border-[#CBE0D6]">
                          <div className="font-editorial text-2xl font-bold text-[#25423B] leading-none">
                            {remainingDays} Gün
                          </div>
                          <div className="text-[10px] font-semibold text-[#5C6763] mt-0.5">
                            Kaldı ({sub.durationDays} günlük)
                          </div>
                        </div>
                      )}
                      {remainingSessions !== null && (
                        <div className="text-right bg-white px-3.5 py-2 rounded-2xl border border-[#E6CBB5]">
                          <div className="font-editorial text-2xl font-bold text-[#8A4F2B] leading-none">
                            {remainingSessions} / {sub.totalSessions}
                          </div>
                          <div className="text-[10px] font-semibold text-[#6E4429] mt-0.5">
                            Kalan Seans ({usedSessions} yapıldı)
                          </div>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteSubscription(sub.id)}
                        title="Paketi Sil"
                        className="p-2 rounded-xl text-[#9E3223] hover:bg-[#FDF4F2] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Action Buttons: Start Package & Log Service Given */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/5">
                    {!sub.startedAt && (
                      <button
                        type="button"
                        onClick={() => {
                          setStartingId(startingId === sub.id ? null : sub.id);
                          setStartDateInput(todayIso());
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" /> Paketi Başlat
                      </button>
                    )}

                    {(typeof sub.totalSessions === 'number' || isHome) &&
                      sub.status !== 'tamamlandi' && (
                        <button
                          type="button"
                          onClick={() => {
                            setLoggingId(loggingId === sub.id ? null : sub.id);
                            setLogDateInput(todayIso());
                            setLogNoteInput('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#8A4F2B] hover:bg-[#6E3C1E] text-white text-xs font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Hizmet Verildi (Seans İşle)
                        </button>
                      )}
                  </div>

                  {/* Inline Start Date Picker */}
                  {startingId === sub.id && (
                    <div className="bg-white rounded-xl border border-[#3B665B] p-3 flex flex-wrap items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#3B665B]" />
                      <span className="text-xs font-bold text-[#25423B]">Başlangıç Tarihi:</span>
                      <input
                        type="date"
                        value={startDateInput}
                        onChange={(e) => setStartDateInput(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleStartSubscription(sub)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#3B665B] text-white text-xs font-bold cursor-pointer"
                      >
                        Onayla &amp; Başlat
                      </button>
                      <button
                        type="button"
                        onClick={() => setStartingId(null)}
                        className="p-1 text-[#6C7773] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Inline Service Given Date Picker */}
                  {loggingId === sub.id && (
                    <div className="bg-white rounded-xl border border-[#8A4F2B] p-3 flex flex-wrap items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#8A4F2B]" />
                      <span className="text-xs font-bold text-[#6E4429]">Hizmet Tarihi:</span>
                      <input
                        type="date"
                        value={logDateInput}
                        onChange={(e) => setLogDateInput(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] text-xs"
                      />
                      <input
                        value={logNoteInput}
                        onChange={(e) => setLogNoteInput(e.target.value)}
                        placeholder="Yapılan işlem (Örn. 45 dk Manuel Terapi + TENS)"
                        className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg border border-[#DDD6CC] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddSessionLog(sub)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#8A4F2B] text-white text-xs font-bold cursor-pointer"
                      >
                        Tarihli Kaydet
                      </button>
                      <button
                        type="button"
                        onClick={() => setLoggingId(null)}
                        className="p-1 text-[#6C7773] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Recorded Session Dates History */}
                  {sub.sessionLogs?.length > 0 && (
                    <div className="bg-white/90 rounded-xl border border-black/5 p-3 space-y-1.5">
                      <div className="text-[11px] font-bold text-[#4A5551]">
                        Verilen Hizmet Tarihleri ({sub.sessionLogs.length}):
                      </div>
                      <div className="space-y-1">
                        {sub.sessionLogs.map((log, i) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between gap-2 text-xs text-[#25423B] bg-[#FAF8F5] px-2.5 py-1.5 rounded-lg"
                          >
                            <span>
                              <strong>#{sub.sessionLogs.length - i}</strong> •{' '}
                              <span className="font-bold">{formatDateTr(log.date)}</span>
                              {log.note ? ` — ${log.note}` : ''}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteSessionLog(sub.id, log.id)}
                              title="Seans kaydını sil"
                              className="text-[#9E3223] hover:bg-[#FDF4F2] p-1 rounded cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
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
