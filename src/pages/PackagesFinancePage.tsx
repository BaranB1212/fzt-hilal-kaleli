import React, { useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Trash2, Wallet, X } from 'lucide-react';
import { Patient, ServicePackage } from '../types/clinic';
import { formatDateTr, generateId } from '../lib/storage';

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

  const openNew = () => {
    setIsNew(true);
    setEditingPkg({
      id: generateId('pkg'),
      name: '',
      category: 'online',
      onlyForFemale: false,
      durationLabel: '4 Hafta',
      sessionsInfo: '',
      price: 3500,
      currency: 'TL',
      description: '',
      showInPatientForm: true,
      active: true,
    });
  };

  const openEdit = (pkg: ServicePackage) => {
    setIsNew(false);
    setEditingPkg({ ...pkg });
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
        <button
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-semibold cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4" /> Yeni Paket Oluştur
        </button>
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
        {packages.map((pkg) => (
          <div key={pkg.id} className="bg-white rounded-3xl border border-[#E5E0D8] p-5 space-y-3 shadow-sm">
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
              <button
                type="button"
                onClick={() => toggleFormVisibility(pkg.id)}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full cursor-pointer ${
                  pkg.showInPatientForm
                    ? 'bg-[#EBF2EF] text-[#3B665B]'
                    : 'bg-[#F3F0EA] text-[#6C7773]'
                }`}
              >
                {pkg.showInPatientForm ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                {pkg.showInPatientForm ? 'Anamnezde Görünür' : 'Sadece Size Özel'}
              </button>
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

      {/* Add / Edit Package Modal */}
      {editingPkg && (
        <div className="fixed inset-0 z-50 bg-[#1E2422]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveModal}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl"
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

              <div className="grid grid-cols-3 gap-3">
                <div>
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

              <div className="grid grid-cols-2 gap-3">
                <div>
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

              <label className="flex items-center gap-2 text-xs font-semibold text-[#3B665B]">
                <input
                  type="checkbox"
                  checked={editingPkg.showInPatientForm}
                  onChange={(e) => setEditingPkg({ ...editingPkg, showInPatientForm: e.target.checked })}
                  className="accent-[#3B665B]"
                />
                Danışan anamnez formunda seçilebilir olarak göster
              </label>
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
