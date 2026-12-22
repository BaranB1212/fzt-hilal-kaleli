import React, { useState } from 'react';
import { Eye, EyeOff, Home, Pencil, Plus, Power, Trash2, Wallet, X } from 'lucide-react';
import { Patient, ServicePackage } from '../types/clinic';
import { formatDateTr, generateId } from '../lib/storage';
import { inferPackageTracking } from '../components/PatientPackagesSection';

interface PackagesFinancePageProps {
  packages: ServicePackage[];
  patients: Patient[];
  onSavePackages: (next: ServicePackage[]) => Promise<void>;
  onSelectPatient: (patientId: string) => void;
}

export const PackagesFinancePage: React.FC<PackagesFinancePageProps> = ({
  packages,
  patients,
  onSavePackages,
  onSelectPatient,
}) => {
  const [editingPkg, setEditingPkg] = useState<ServicePackage | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [catFilter, setCatFilter] = useState<'all' | 'online' | 'evde_terapi' | 'inactive'>('all');

  const openNew = (defaultCategory: 'online' | 'evde_terapi' = 'online') => {
    setIsNew(true);
    setEditingPkg({
      id: generateId('pkg'),
      name: '',
      category: defaultCategory,
      onlyForFemale: defaultCategory === 'evde_terapi',
      durationLabel: defaultCategory === 'evde_terapi' ? '5 Seans • 6 Ay Geçerli' : '4 Hafta',
      durationDays: defaultCategory === 'online' ? 30 : undefined,
      totalSessions: defaultCategory === 'evde_terapi' ? 5 : undefined,
      validityDays: defaultCategory === 'evde_terapi' ? 180 : undefined,
      includesWeeklyTracking: true,
      includesMonthlyTracking: defaultCategory === 'online',
      badge: '',
      sessionsInfo: '',
      price: defaultCategory === 'evde_terapi' ? 4500 : 3500,
      currency: 'TL',
      description: '',
      showInPatientForm: true,
      active: true,
    });
  };

  const openEdit = (pkg: ServicePackage) => {
    const tr = inferPackageTracking(pkg);
    setIsNew(false);
    setEditingPkg({
      ...pkg,
      includesWeeklyTracking: tr.includesWeeklyTracking,
      includesMonthlyTracking: tr.includesMonthlyTracking,
    });
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPkg || !editingPkg.name.trim()) return;
    const next = isNew
      ? [...packages, editingPkg]
      : packages.map((p) => (p.id === editingPkg.id ? editingPkg : p));
    await onSavePackages(next);
    setEditingPkg(null);
  };

  const toggleFormVisibility = async (id: string) => {
    const next = packages.map((p) =>
      p.id === id ? { ...p, showInPatientForm: !p.showInPatientForm } : p
    );
    await onSavePackages(next);
  };

  const toggleActive = async (id: string) => {
    const next = packages.map((p) =>
      p.id === id ? { ...p, active: !p.active } : p
    );
    await onSavePackages(next);
  };

  const visiblePackages = packages.filter((p) => {
    if (catFilter === 'inactive') return !p.active;
    if (catFilter === 'online') return (p.category || 'online') === 'online';
    if (catFilter === 'evde_terapi') return p.category === 'evde_terapi';
    return true;
  });

  const deletePkg = async (id: string) => {
    if (!confirm('Bu paketi silmek istediğinize emin misiniz?')) return;
    await onSavePackages(packages.filter((p) => p.id !== id));
  };

  const allPayments = patients.flatMap((p) =>
    p.payments.map((pay) => ({ ...pay, patientName: p.fullName }))
  );

  const totalAgreed = allPayments.reduce((s, p) => s + p.agreedAmount, 0);
  const totalPaid = allPayments.reduce((s, p) => s + p.paidAmount, 0);
  const totalRemaining = Math.max(0, totalAgreed - totalPaid);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#1E2422]">
            Paketler &amp; Ücret Takibi
          </h1>
          <p className="text-sm text-[#5C6763] mt-1">
            Paket fiyat ve detaylarını istediğiniz zaman düzenleyebilir, her danışanın profilinden kişiye özel paket ve ödeme takibi yapabilirsiniz.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openNew('online')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs sm:text-sm font-semibold cursor-pointer shadow-sm"
          >
            <Plus className="w-4 h-4" /> Yeni Online Paket
          </button>
          <button
            onClick={() => openNew('evde_terapi')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#8A4F2B] hover:bg-[#6E3C1E] text-white text-xs sm:text-sm font-semibold cursor-pointer shadow-sm"
          >
            <Home className="w-4 h-4" /> Yeni Evde Hizmet Paketi
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: `Tümü (${packages.length})` },
          { id: 'online', label: `Online (${packages.filter((p) => (p.category || 'online') === 'online').length})` },
          { id: 'evde_terapi', label: `Evde Hizmetler (${packages.filter((p) => p.category === 'evde_terapi').length})` },
          { id: 'inactive', label: `Satıştan Çıkarılanlar (${packages.filter((p) => !p.active).length})` },
        ].map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setCatFilter(f.id as typeof catFilter)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
              catFilter === f.id
                ? 'bg-[#25423B] text-white border-[#25423B]'
                : 'bg-white text-[#4A5551] border-[#DDD6CC] hover:border-[#3B665B]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 shadow-sm">
          <div className="text-xs font-semibold text-[#5C6763]">Toplam Anlaşılan Tutar</div>
          <div className="font-editorial text-3xl font-bold text-[#1E2422] mt-1">
            {totalAgreed.toLocaleString('tr-TR')} TL
          </div>
        </div>
        <div className="bg-[#F3F7F5] rounded-3xl border border-[#DDE7E2] p-5 shadow-sm">
          <div className="text-xs font-semibold text-[#3B665B]">Tahsil Edilen (Alınan)</div>
          <div className="font-editorial text-3xl font-bold text-[#25423B] mt-1">
            {totalPaid.toLocaleString('tr-TR')} TL
          </div>
        </div>
        <div className="bg-[#FDF8F4] rounded-3xl border border-[#EEDACA] p-5 shadow-sm">
          <div className="text-xs font-semibold text-[#8A4F2B]">Bekleyen Bakiye</div>
          <div className="font-editorial text-3xl font-bold text-[#8A4F2B] mt-1">
            {totalRemaining.toLocaleString('tr-TR')} TL
          </div>
        </div>
      </div>

      {/* Package Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visiblePackages.map((pkg) => (
          <div
            key={pkg.id}
            className={`rounded-3xl border p-5 space-y-3 shadow-sm transition-opacity ${
              pkg.active
                ? 'bg-white border-[#E5E0D8]'
                : 'bg-[#F6F4F0] border-[#D8D2C8] opacity-75'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                  <span className="text-[11px] font-bold uppercase text-[#3B665B]">{pkg.durationLabel}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      pkg.category === 'evde_terapi'
                        ? 'bg-[#FDF8F4] text-[#8A4F2B] border border-[#E6CBB5]'
                        : 'bg-[#EBF2EF] text-[#25423B]'
                    }`}
                  >
                    {pkg.category === 'evde_terapi' ? 'Evde Fizyoterapi / Cihaz' : 'Online Danışmanlık'}
                  </span>
                  {pkg.onlyForFemale && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FCECF0] text-[#9D2B4C]">
                      Sadece Kadın Danışanlara Görünür
                    </span>
                  )}
                  {(() => {
                    const tr = inferPackageTracking(pkg);
                    return (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          tr.includesMonthlyTracking
                            ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                            : tr.includesWeeklyTracking
                              ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                              : 'bg-[#F3F0EA] text-[#6C7773]'
                        }`}
                      >
                        {tr.includesMonthlyTracking
                          ? 'Aylık + Haftalık Takip'
                          : tr.includesWeeklyTracking
                            ? 'Haftalık Takip'
                            : 'Takip Formu Yok'}
                      </span>
                    );
                  })()}
                </div>
                <h3 className="font-bold text-lg text-[#1E2422]">{pkg.name}</h3>
              </div>
              <div className="font-editorial text-2xl font-bold text-[#3B665B] shrink-0">
                {pkg.price.toLocaleString('tr-TR')} {pkg.currency}
              </div>
            </div>
            <p className="text-xs text-[#4A5551] font-medium">{pkg.sessionsInfo}</p>
            <p className="text-xs text-[#6C7773]">{pkg.description}</p>
            <div className="pt-2 border-t border-[#F0ECE4] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleActive(pkg.id)}
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-full cursor-pointer ${
                    pkg.active
                      ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                      : 'bg-[#FCECE9] text-[#9E3223]'
                  }`}
                >
                  <Power className="w-3 h-3" />
                  {pkg.active ? 'Satışta (Aktif)' : 'Satıştan Çıkarıldı'}
                </button>
                <button
                  type="button"
                  onClick={() => toggleFormVisibility(pkg.id)}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-full cursor-pointer ${
                    pkg.showInPatientForm
                      ? 'bg-[#EBF2EF] text-[#3B665B]'
                      : 'bg-[#F3F0EA] text-[#6C7773]'
                  }`}
                >
                  {pkg.showInPatientForm ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {pkg.showInPatientForm ? 'Sitede & Formda' : 'Gizli'}
                </button>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEdit(pkg)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] text-[#25423B] text-xs font-bold cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" /> Düzenle
                </button>
                <button
                  type="button"
                  onClick={() => deletePkg(pkg.id)}
                  className="p-1.5 text-[#9E3223] hover:bg-[#FDF4F2] rounded-xl cursor-pointer"
                  title="Paketi Sil"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Patient Payment Ledger */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#3B665B]" />
            <h2 className="font-editorial text-xl font-bold">Danışan Ödeme &amp; Bakiye Tablosu</h2>
          </div>
          <span className="text-xs text-[#5C6763]">Düzenlemek/silmek için satıra dokunun</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#EAE5DC] text-xs text-[#5C6763]">
                <th className="py-2.5 pr-4">Danışan</th>
                <th className="py-2.5 pr-4">Paket</th>
                <th className="py-2.5 pr-4">Anlaşılan</th>
                <th className="py-2.5 pr-4">Alınan</th>
                <th className="py-2.5 pr-4">Kalan</th>
                <th className="py-2.5 pr-4">Durum</th>
                <th className="py-2.5">Tarih</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F0EA]">
              {allPayments.map((pay) => {
                const rem = Math.max(0, pay.agreedAmount - pay.paidAmount);
                return (
                  <tr
                    key={pay.id}
                    onClick={() => onSelectPatient(pay.patientId)}
                    className="hover:bg-[#FAF8F5] cursor-pointer"
                  >
                    <td className="py-3 pr-4 font-semibold text-[#1E2422]">{pay.patientName}</td>
                    <td className="py-3 pr-4 text-xs text-[#4A5551]">{pay.packageName}</td>
                    <td className="py-3 pr-4 font-medium">{pay.agreedAmount.toLocaleString('tr-TR')} {pay.currency}</td>
                    <td className="py-3 pr-4 font-semibold text-[#3B665B]">{pay.paidAmount.toLocaleString('tr-TR')} {pay.currency}</td>
                    <td className="py-3 pr-4 font-semibold text-[#8A4F2B]">{rem.toLocaleString('tr-TR')} {pay.currency}</td>
                    <td className="py-3 pr-4">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                          pay.status === 'odendi'
                            ? 'bg-[#EBF2EF] text-[#25423B]'
                            : pay.status === 'kismi'
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : 'bg-[#FCECE9] text-[#9E3223]'
                        }`}
                      >
                        {pay.status === 'odendi' ? 'Ödendi' : pay.status === 'kismi' ? 'Kısmi' : 'Bekliyor'}
                      </span>
                    </td>
                    <td className="py-3 text-xs text-[#5C6763]">{formatDateTr(pay.paymentDate)}</td>
                  </tr>
                );
              })}
              {allPayments.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-xs text-[#5C6763]">
                    Henüz ödeme kaydı yok. Danışan profilindeki "Paket &amp; Ödeme" sekmesinden ekleyebilirsiniz.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Package Modal (Mobile Scrollable) */}
      {editingPkg && (
        <div className="fixed inset-0 z-50 bg-[#1E2422]/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={handleSaveModal}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-bold">
                {isNew ? 'Yeni Danışmanlık Paketi' : 'Paketi Düzenle'}
              </h2>
              <button
                type="button"
                onClick={() => setEditingPkg(null)}
                className="p-1.5 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">Paket Adı *</label>
                <input
                  required
                  value={editingPkg.name}
                  onChange={(e) => setEditingPkg({ ...editingPkg, name: e.target.value })}
                  placeholder="Örn. Aylık Online Fizyoterapi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Süre</label>
                  <input
                    value={editingPkg.durationLabel}
                    onChange={(e) => setEditingPkg({ ...editingPkg, durationLabel: e.target.value })}
                    placeholder="4 Hafta"
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Fiyat</label>
                  <input
                    type="number"
                    value={editingPkg.price}
                    onChange={(e) => setEditingPkg({ ...editingPkg, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Para Birimi</label>
                  <select
                    value={editingPkg.currency}
                    onChange={(e) =>
                      setEditingPkg({ ...editingPkg, currency: e.target.value as ServicePackage['currency'] })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  >
                    <option value="TL">TL</option>
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">Paket İçeriği (Özet)</label>
                <input
                  value={editingPkg.sessionsInfo}
                  onChange={(e) => setEditingPkg({ ...editingPkg, sessionsInfo: e.target.value })}
                  placeholder="Örn. Detaylı Anamnez + Kişiye Özel Reçete + 4 Haftalık Kontrol"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">Detaylı Açıklama</label>
                <textarea
                  rows={2}
                  value={editingPkg.description}
                  onChange={(e) => setEditingPkg({ ...editingPkg, description: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Hizmet Kategorisi</label>
                  <select
                    value={editingPkg.category || 'online'}
                    onChange={(e) =>
                      setEditingPkg({
                        ...editingPkg,
                        category: e.target.value as ServicePackage['category'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  >
                    <option value="online">Online Danışmanlık</option>
                    <option value="evde_terapi">Evde Fizyoterapi / Manuel / TENS</option>
                  </select>
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex items-center gap-2 text-xs font-semibold text-[#9D2B4C] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingPkg.onlyForFemale)}
                      onChange={(e) =>
                        setEditingPkg({ ...editingPkg, onlyForFemale: e.target.checked })
                      }
                      className="accent-[#9D2B4C]"
                    />
                    Sadece Kadın Danışanlara Göster
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                    {(editingPkg.category || 'online') === 'evde_terapi' ? 'Seans Adedi (Örn. 1, 5, 10)' : 'Online Süre (Gün)'}
                  </label>
                  {(editingPkg.category || 'online') === 'evde_terapi' ? (
                    <input
                      type="number"
                      min={1}
                      value={editingPkg.totalSessions || ''}
                      onChange={(e) =>
                        setEditingPkg({ ...editingPkg, totalSessions: Number(e.target.value) || undefined })
                      }
                      placeholder="Örn. 1, 5, 10"
                      className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-bold"
                    />
                  ) : (
                    <input
                      type="number"
                      min={1}
                      value={editingPkg.durationDays || ''}
                      onChange={(e) =>
                        setEditingPkg({ ...editingPkg, durationDays: Number(e.target.value) || undefined })
                      }
                      placeholder="Örn. 30, 90"
                      className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-bold"
                    />
                  )}
                </div>
                {(editingPkg.category || 'online') === 'evde_terapi' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                      Kullanım Hakkı (Gün — 180 = 6 Ay)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={editingPkg.validityDays ?? 180}
                      onChange={(e) =>
                        setEditingPkg({ ...editingPkg, validityDays: Number(e.target.value) || 180 })
                      }
                      placeholder="180"
                      className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-bold"
                    />
                  </div>
                )}
                <div className={(editingPkg.category || 'online') === 'evde_terapi' ? '' : 'sm:col-span-2'}>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Öne Çıkan Rozet (İsteğe Bağlı)</label>
                  <input
                    value={editingPkg.badge || ''}
                    onChange={(e) => setEditingPkg({ ...editingPkg, badge: e.target.value })}
                    placeholder="Örn. En Çok Tercih Edilen, %15 Avantajlı..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#FAF8F5] border border-[#E5E0D8] p-3 flex flex-wrap items-center gap-4 text-xs">
                <span className="text-[11px] font-bold text-[#25423B]">Danışan Takip Formu Yetkileri:</span>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#1D4ED8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPkg.includesWeeklyTracking) || Boolean(editingPkg.includesMonthlyTracking)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditingPkg({
                        ...editingPkg,
                        includesWeeklyTracking: checked,
                        includesMonthlyTracking: checked ? editingPkg.includesMonthlyTracking : false,
                      });
                    }}
                    className="accent-[#1D4ED8]"
                  />
                  Haftalık Takip Dahil
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#1C5C3A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPkg.includesMonthlyTracking)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditingPkg({
                        ...editingPkg,
                        includesMonthlyTracking: checked,
                        includesWeeklyTracking: checked ? true : editingPkg.includesWeeklyTracking,
                      });
                    }}
                    className="accent-[#1C5C3A]"
                  />
                  Aylık Takip Dahil (Haftalık Takibi de açar)
                </label>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#1C5C3A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPkg.active}
                    onChange={(e) => setEditingPkg({ ...editingPkg, active: e.target.checked })}
                    className="accent-[#1C5C3A]"
                  />
                  Paket Satışta (Aktif) — kapatırsanız siteden ve formlardan anında kaldırılır
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-[#3B665B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPkg.showInPatientForm}
                    onChange={(e) => setEditingPkg({ ...editingPkg, showInPatientForm: e.target.checked })}
                    className="accent-[#3B665B]"
                  />
                  Danışan anamnez formunda ve ana web sitesinde göster
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingPkg(null)}
                className="px-4 py-2 rounded-xl text-sm text-[#5C6763] cursor-pointer"
              >
                İptal
              </button>
              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-bold cursor-pointer"
              >
                Kaydet
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
