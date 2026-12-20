import React, { useState } from 'react';
import { ArrowRight, Plus, Search, X } from 'lucide-react';
import { ClinicalFocus, Patient, ServicePackage } from '../types/clinic';
import { daysSince, formatRelativeTr, generateId, generatePassword, generateToken, generateUsername } from '../lib/storage';

interface PatientsListPageProps {
  patients: Patient[];
  packages: ServicePackage[];
  onSelectPatient: (id: string) => void;
  onCreatePatient: (p: Patient) => Promise<void>;
  openNewModalInitially?: boolean;
  onCloseNewModal?: () => void;
}

export const PatientsListPage: React.FC<PatientsListPageProps> = ({
  patients,
  packages,
  onSelectPatient,
  onCreatePatient,
  openNewModalInitially = false,
  onCloseNewModal,
}) => {
  const [query, setQuery] = useState('');
  const [focusFilter, setFocusFilter] = useState<'all' | ClinicalFocus>('all');
  const [showNew, setShowNew] = useState(openNewModalInitially);

  // New patient fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [focus, setFocus] = useState<ClinicalFocus[]>(['ortopedik']);
  const [pkgId, setPkgId] = useState(packages[0]?.id || '');

  const closeModal = () => {
    setShowNew(false);
    onCloseNewModal?.();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) return;
    const now = new Date().toISOString();
    const pkg = packages.find((pk) => pk.id === pkgId);
    const id = generateId('pat');
    const newPatient: Patient = {
      id,
      token: generateToken(fullName),
      username: generateUsername(fullName, patients),
      password: generatePassword(),
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim(),
      focusAreas: focus,
      status: 'aktif',
      createdAt: now,
      lastClinicianTouchAt: now,
      assignedPackageId: pkg?.id,
      agreedFee: pkg?.price,
      followUps: [],
      programs: [],
      payments: [],
      activities: [
        {
          id: generateId('act'),
          patientId: id,
          timestamp: now,
          actor: 'fizyoterapist',
          action: 'Danışan dosyası oluşturuldu',
          detail: 'Kişiye özel anamnez ve takip linkleri hazırlandı.',
        },
      ],
    };
    await onCreatePatient(newPatient);
    setFullName('');
    setPhone('');
    setEmail('');
    closeModal();
    onSelectPatient(id);
  };

  const filtered = patients.filter((p) => {
    if (focusFilter !== 'all' && !p.focusAreas.includes(focusFilter)) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.phone.toLowerCase().includes(q) ||
      (p.anamnesis?.doctorDiagnosis || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#1E2422]">Danışanlar</h1>
          <p className="text-sm text-[#5C6763] mt-1">
            Her danışan için ayrı takip, son giriş/ilgilenme tarihleri ve kişiye özel online linkler.
          </p>
        </div>
        <button
          onClick={() => setShowNew(true)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-bold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Yeni Danışan Ekle
        </button>
      </div>

      {/* Search & Filter */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-4 flex flex-col sm:flex-row gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6C7773] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="İsim, telefon veya tanı ara..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'Tümü' },
            { id: 'ortopedik', label: 'Ortopedik' },
            { id: 'postur', label: 'Postür' },
            { id: 'hamilelik', label: 'Hamilelik' },
            { id: 'fitness', label: 'Fitness' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFocusFilter(f.id as typeof focusFilter)}
              className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                focusFilter === f.id
                  ? 'bg-[#3B665B] text-white border-[#3B665B]'
                  : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((p) => {
          const untouched = daysSince(p.lastClinicianTouchAt);
          return (
            <div
              key={p.id}
              onClick={() => onSelectPatient(p.id)}
              className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-5 shadow-sm hover:shadow-md transition-all cursor-pointer space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-lg text-[#1E2422]">{p.fullName}</h3>
                  <div className="text-xs text-[#5C6763]">{p.phone || 'Telefon girilmedi'}</div>
                </div>
                {untouched >= 7 ? (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#FCECE9] text-[#9E3223]">
                    {untouched} gündür temas yok
                  </span>
                ) : (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#EBF2EF] text-[#25423B]">
                    Güncel
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {p.focusAreas.map((f) => (
                  <span key={f} className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#E5E0D8] text-[#4A5551]">
                    {f}
                  </span>
                ))}
                {p.anamnesis?.imaging.hasMR && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F3F7F5] text-[#3B665B]">
                    MR Mevcut
                  </span>
                )}
              </div>

              <div className="pt-2 border-t border-[#F0ECE4] flex items-center justify-between text-xs text-[#5C6763]">
                <div>
                  <div>Danışan girişi: <strong className="text-[#1E2422]">{formatRelativeTr(p.lastPatientActivityAt)}</strong></div>
                  <div>Son ilgilenme: <strong className="text-[#3B665B]">{formatRelativeTr(p.lastClinicianTouchAt)}</strong></div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#3B665B]" />
              </div>
            </div>
          );
        })}
      </div>

      {/* New Patient Modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 bg-[#1E2422]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-bold">Yeni Danışan Oluştur</h2>
              <button type="button" onClick={closeModal} className="p-1.5 rounded-lg hover:bg-[#F3F0EA] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#5C6763]">
              Danışanı eklediğiniz anda kişiye özel Anamnez, Takip ve Egzersiz Programı WhatsApp linkleri otomatik oluşturulur.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Ad Soyad *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Örn. Selin Arslan"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Telefon (WhatsApp)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="05XX XXX XX XX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">E-Posta (İsteğe bağlı)</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ornek@mail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">Odak Alanı</label>
                <div className="flex flex-wrap gap-1.5">
                  {(['ortopedik', 'postur', 'hamilelik', 'fitness'] as ClinicalFocus[]).map((f) => {
                    const active = focus.includes(f);
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() =>
                          setFocus((prev) =>
                            prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]
                          )
                        }
                        className={`px-3 py-1 rounded-full text-xs font-semibold border cursor-pointer ${
                          active
                            ? 'bg-[#3B665B] text-white border-[#3B665B]'
                            : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC]'
                        }`}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Başlangıç Paketi (İsteğe bağlı)</label>
                <select
                  value={pkgId}
                  onChange={(e) => setPkgId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                >
                  <option value="">Sonra seçilecek</option>
                  {packages.map((pk) => (
                    <option key={pk.id} value={pk.id}>
                      {pk.name} ({pk.price.toLocaleString('tr-TR')} {pk.currency})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white font-bold text-sm cursor-pointer"
            >
              Oluştur ve Linkleri Aç
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
