import React, { useMemo, useState } from 'react';
import { Dumbbell, HeartHandshake, Pencil, Plus, RotateCcw, Search, Sparkles, Trash2, X } from 'lucide-react';
import { CLINICAL_CONDITION_META, ClinicalConditionTag, ExerciseItem, Patient } from '../types/clinic';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { generateId } from '../lib/storage';

interface ExerciseCatalogPageProps {
  exercises: ExerciseItem[];
  patients: Patient[];
  onSaveExercise: (ex: ExerciseItem) => Promise<void>;
  onDeleteCustomExercise: (id: string) => Promise<void>;
  onQuickAssignToPatient: (patientId: string, ex: ExerciseItem) => Promise<void>;
}

export const ExerciseCatalogPage: React.FC<ExerciseCatalogPageProps> = ({
  exercises,
  patients,
  onSaveExercise,
  onDeleteCustomExercise,
  onQuickAssignToPatient,
}) => {
  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState<'all' | 'fizyoterapi' | 'postur' | 'hamilelik' | 'fitness'>('all');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'video' | 'animated_gif'>('all');
  const [region, setRegion] = useState('all');
  const [conditionFilters, setConditionFilters] = useState<ClinicalConditionTag[]>([]);
  const [visibleCount, setVisibleCount] = useState(24);
  const [selectedEx, setSelectedEx] = useState<ExerciseItem | null>(null);
  const [assignPatientId, setAssignPatientId] = useState(patients[0]?.id || '');
  const [assignToast, setAssignToast] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [editingEx, setEditingEx] = useState<ExerciseItem | null>(null);
  const [saveToast, setSaveToast] = useState('');

  // Create / Edit exercise form state
  const [newName, setNewName] = useState('');
  const [newDomain, setNewDomain] = useState<ExerciseItem['domain']>('fizyoterapi');
  const [newRegion, setNewRegion] = useState('Bel & Omurga');
  const [newMuscle, setNewMuscle] = useState('Bel & Omurga');
  const [newDifficulty, setNewDifficulty] = useState<ExerciseItem['difficulty']>('Başlangıç');
  const [newEquipment, setNewEquipment] = useState('Mat');
  const [newVideoUrl, setNewVideoUrl] = useState('');
  const [newGifUrl, setNewGifUrl] = useState('');
  const [newInstructions, setNewInstructions] = useState('');
  const [newCautions, setNewCautions] = useState('');
  const [newClinicianNote, setNewClinicianNote] = useState('');
  const [newPregSafe, setNewPregSafe] = useState(false);
  const [newTags, setNewTags] = useState<ClinicalConditionTag[]>([]);

  const openCreateModal = () => {
    setEditingEx(null);
    setNewName('');
    setNewDomain('fizyoterapi');
    setNewRegion('Bel & Omurga');
    setNewMuscle('Bel & Omurga');
    setNewDifficulty('Başlangıç');
    setNewEquipment('Mat');
    setNewVideoUrl('');
    setNewGifUrl('');
    setNewInstructions('');
    setNewCautions('');
    setNewClinicianNote('');
    setNewPregSafe(false);
    setNewTags([]);
    setShowNewModal(true);
  };

  const openEditModal = (ex: ExerciseItem) => {
    setEditingEx(ex);
    setNewName(ex.name || '');
    setNewDomain(ex.domain || 'fizyoterapi');
    setNewRegion(ex.region || 'Bel & Omurga');
    setNewMuscle(ex.muscle || ex.region || '');
    setNewDifficulty(ex.difficulty || 'Başlangıç');
    setNewEquipment(ex.equipment || 'Mat');
    setNewVideoUrl(ex.videoUrl || '');
    setNewGifUrl(ex.gifUrl || '');
    setNewInstructions((ex.instructions || []).join('\n'));
    setNewCautions(ex.cautions || '');
    setNewClinicianNote(ex.clinicianNote || '');
    setNewPregSafe(Boolean(ex.pregnancySafe));
    setNewTags(Array.isArray(ex.safeFor) ? ex.safeFor.filter((t) => t !== 'hamilelik') : []);
    setShowNewModal(true);
  };

  const regions = useMemo(() => {
    const set = new Set(exercises.map((e) => e.region));
    return Array.from(set).sort();
  }, [exercises]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      // Allow custom exercises even without media URL so saved custom entries never vanish
      const hasMedia = Boolean(ex.isCustom || ex.videoUrl || ex.gifUrl);
      if (!hasMedia) return false;
      if (domain !== 'all' && ex.domain !== domain) return false;
      if (mediaFilter === 'video' && !ex.videoUrl) return false;
      if (mediaFilter === 'animated_gif' && (!ex.gifUrl || ex.videoUrl)) return false;
      if (region !== 'all' && ex.region !== region) return false;
      if (conditionFilters.length > 0) {
        const tags: string[] = ex.safeFor || (ex.pregnancySafe ? ['hamilelik'] : []);
        const matchesAll = conditionFilters.every((cf) => tags.includes(cf));
        if (!matchesAll) return false;
      }
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.englishName || '').toLowerCase().includes(q) ||
        (ex.muscle || '').toLowerCase().includes(q) ||
        (ex.region || '').toLowerCase().includes(q) ||
        (ex.equipment || '').toLowerCase().includes(q)
      );
    });
  }, [exercises, query, domain, mediaFilter, region, conditionFilters]);

  const handleSaveExerciseForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const isEdit = Boolean(editingEx);
    const item: ExerciseItem = {
      ...(editingEx || {}),
      id: editingEx ? editingEx.id : generateId('custom_ex'),
      name: newName.trim(),
      domain: newDomain,
      region: newRegion.trim() || 'Genel',
      muscle: newMuscle.trim() || newRegion.trim() || 'Genel',
      equipment: newEquipment.trim() || 'Ekipmansız',
      difficulty: newDifficulty,
      videoUrl: newVideoUrl.trim() || undefined,
      gifUrl: newGifUrl.trim() || undefined,
      svgAnimationType: editingEx?.svgAnimationType || 'general',
      instructions: newInstructions
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      cautions: newCautions.trim() || 'Ağrısız eklem açıklığında uygulayın.',
      clinicianNote: newClinicianNote.trim() || undefined,
      pregnancySafe: newPregSafe,
      safeFor: Array.from(new Set([...newTags, ...(newPregSafe ? (['hamilelik'] as ClinicalConditionTag[]) : [])])),
      source: isEdit && editingEx?.source && !editingEx.isCustom ? `${editingEx.source} (Düzenlendi)` : 'Fzt. Hilal Kaleli Özel',
      isCustom: true,
    };
    await onSaveExercise(item);
    if (selectedEx && selectedEx.id === item.id) {
      setSelectedEx(item);
    }
    setShowNewModal(false);
    setEditingEx(null);
    setSaveToast(isEdit ? 'Egzersiz güncellendi!' : 'Yeni egzersiz kataloğa eklendi!');
    window.setTimeout(() => setSaveToast(''), 3000);
  };

  const handleDeleteOrReset = async () => {
    if (!editingEx) return;
    const isPureCustom = editingEx.id.startsWith('custom_ex');
    const ok = window.confirm(
      isPureCustom
        ? `"${editingEx.name}" egzersizini katalogdan kalıcı olarak silmek istiyor musunuz?`
        : `"${editingEx.name}" üzerindeki düzenlemeleri kaldırıp orijinal katalog haline sıfırlamak istiyor musunuz?`
    );
    if (!ok) return;
    await onDeleteCustomExercise(editingEx.id);
    if (isPureCustom && selectedEx?.id === editingEx.id) {
      setSelectedEx(null);
    }
    setShowNewModal(false);
    setEditingEx(null);
    setSaveToast(isPureCustom ? 'Egzersiz silindi.' : 'Egzersiz varsayılan haline sıfırlandı.');
    window.setTimeout(() => setSaveToast(''), 3000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-bold text-[#1E2422]">
            Egzersiz Kataloğu
          </h1>
          <p className="text-sm text-[#5C6763] mt-1">
            %100 sessiz, konuşmasız döngülü HD video &amp; akıcı egzersiz kütüphanesi — toplam{' '}
            <strong>{exercises.length.toLocaleString('tr-TR')}</strong> doğrulanmış hareket.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-semibold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Yeni Özel Egzersiz Ekle
        </button>
      </div>

      {saveToast && (
        <div className="bg-[#EBF7F0] border border-[#A6D8BC] text-[#1C5C3A] text-xs font-bold px-4 py-2.5 rounded-2xl">
          ✓ {saveToast}
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-[#6C7773] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Türkçe veya İngilizce hareket, kas, ekipman ara (örn. squat, menisküs, köprü, band)..."
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleCount(24);
              }}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm"
            />
          </div>
          <select
            value={region}
            onChange={(e) => {
              setRegion(e.target.value);
              setVisibleCount(24);
            }}
            className="px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-medium"
          >
            <option value="all">Tüm Vücut Bölgeleri</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'Tümü' },
              { id: 'fizyoterapi', label: 'Klinik Fizyoterapi' },
              { id: 'postur', label: 'Postür & Omurga' },
              { id: 'hamilelik', label: 'Hamilelik' },
              { id: 'fitness', label: 'Fitness & Kuvvet' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setDomain(tab.id as typeof domain);
                  setVisibleCount(24);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition-colors ${
                  domain === tab.id
                    ? 'bg-[#3B665B] text-white border-[#3B665B]'
                    : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC] hover:border-[#3B665B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: `Tümü (${exercises.length.toLocaleString('tr-TR')})` },
              {
                id: 'video',
                label: `Sessiz HD Video (${exercises.filter((e) => Boolean(e.videoUrl)).length})`,
              },
              {
                id: 'animated_gif',
                label: `Sessiz Akıcı Animasyon (${exercises.filter((e) => Boolean(e.gifUrl)).length})`,
              },
            ].map((mf) => (
              <button
                key={mf.id}
                type="button"
                onClick={() => {
                  setMediaFilter(mf.id as typeof mediaFilter);
                  setVisibleCount(24);
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                  mediaFilter === mf.id
                    ? 'bg-[#25423B] text-white border-[#25423B]'
                    : 'bg-white text-[#4A5551] border-[#DDD6CC]'
                }`}
              >
                {mf.label}
              </button>
            ))}
          </div>
        </div>

        {/* Multi-Condition Clinical Safety Filters */}
        <div className="pt-2 border-t border-[#F0ECE4] space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#3B665B]">
            Klinik Duruma Göre Güvenli Egzersiz Filtresi (Birden fazla seçebilirsiniz)
          </div>
          <div className="flex flex-wrap gap-2">
            {CLINICAL_CONDITION_META.map((cf) => {
              const active = conditionFilters.includes(cf.id);
              return (
                <button
                  key={cf.id}
                  type="button"
                  onClick={() => {
                    setConditionFilters((prev) =>
                      prev.includes(cf.id) ? prev.filter((x) => x !== cf.id) : [...prev, cf.id]
                    );
                    setVisibleCount(24);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                    active
                      ? 'bg-[#8A4F2B] text-white border-[#8A4F2B] shadow-xs'
                      : 'bg-[#FDF8F4] text-[#6E4429] border-[#EEDACA] hover:border-[#8A4F2B]'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {cf.label} ({exercises.filter((e) => (e.safeFor || []).includes(cf.id)).length})
                </button>
              );
            })}
            {conditionFilters.length > 0 && (
              <button
                type="button"
                onClick={() => setConditionFilters([])}
                className="px-2.5 py-1.5 rounded-full text-xs font-semibold text-[#9E3223] hover:underline cursor-pointer"
              >
                Filtreleri Temizle
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="text-xs font-medium text-[#5C6763]">
        {filtered.length.toLocaleString('tr-TR')} egzersiz listeleniyor
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.slice(0, visibleCount).map((ex) => (
          <div
            key={ex.id}
            onClick={() => setSelectedEx(ex)}
            className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-4 space-y-3 shadow-sm hover:shadow-md transition-all cursor-pointer flex flex-col"
          >
            <ExerciseVisual
              exerciseId={ex.id}
              videoUrl={ex.videoUrl}
              gifUrl={ex.gifUrl}
              thumbUrl={ex.thumbUrl}
              photoFrames={ex.photoFrames}
              svgAnimationType={ex.svgAnimationType}
              name={ex.name}
              className="w-full h-44"
            />
            <div className="flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full shrink-0 ${
                      ex.domain === 'fitness'
                        ? 'bg-[#F0ECE4] text-[#6B5B45]'
                        : 'bg-[#EBF2EF] text-[#3B665B]'
                    }`}
                  >
                    {ex.domain === 'fitness' ? 'Fitness' : ex.domain === 'hamilelik' ? 'Hamilelik' : 'Fizyoterapi'}
                  </span>
                  {ex.isCustom && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#FDF4E3] text-[#8A5A2B] border border-[#E5C9A8] shrink-0">
                      {ex.id.startsWith('custom_ex') ? 'Özel' : 'Düzenlendi'}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEditModal(ex);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#E5E0D8] text-[10px] font-bold text-[#3B665B] cursor-pointer shrink-0"
                >
                  <Pencil className="w-3 h-3" /> Düzenle
                </button>
              </div>
              <div className="text-[11px] text-[#5C6763] font-medium">{ex.region}</div>
              <h3 className="font-bold text-sm text-[#1E2422] line-clamp-2">{ex.name}</h3>
              <div className="text-xs text-[#5C6763] flex items-center gap-2">
                <Dumbbell className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{ex.equipment} • {ex.muscle}</span>
              </div>
            </div>
            {(ex.safeFor || []).length > 0 && (
              <div className="flex flex-wrap gap-1">
                {ex.pregnancySafe && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#8A4F2B]">
                    <HeartHandshake className="w-3 h-3" />
                  </span>
                )}
                {CLINICAL_CONDITION_META.filter((m) => m.id !== 'eklem_dostu' && (ex.safeFor || []).includes(m.id))
                  .slice(0, 4)
                  .map((m) => (
                    <span key={m.id} className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${m.badgeClass}`}>
                      {m.shortLabel}
                    </span>
                  ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {visibleCount < filtered.length && (
        <div className="flex justify-center pt-2">
          <button
            onClick={() => setVisibleCount((c) => c + 24)}
            className="px-6 py-3 rounded-2xl bg-white border border-[#DDD6CC] hover:border-[#3B665B] text-sm font-semibold text-[#3B665B] cursor-pointer"
          >
            Daha Fazla Göster ({filtered.length - visibleCount} hareket kaldı)
          </button>
        </div>
      )}

      {/* Detail & Quick Assign Modal */}
      {selectedEx && (
        <div className="fixed inset-0 z-50 bg-[#1E2422]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase text-[#3B665B]">
                  {selectedEx.region} • {selectedEx.muscle}
                </span>
                <h2 className="font-editorial text-2xl font-bold text-[#1E2422] mt-0.5">
                  {selectedEx.name}
                </h2>
                {selectedEx.englishName && selectedEx.englishName !== selectedEx.name && (
                  <div className="text-xs text-[#5C6763]">{selectedEx.englishName}</div>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => openEditModal(selectedEx)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#EBF2EF] hover:bg-[#DCE8E3] text-[#25423B] text-xs font-bold cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" /> Düzenle
                </button>
                <button
                  onClick={() => {
                    setSelectedEx(null);
                    setAssignToast('');
                  }}
                  className="p-2 rounded-xl hover:bg-[#F3F0EA] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <ExerciseVisual
              exerciseId={selectedEx.id}
              videoUrl={selectedEx.videoUrl}
              gifUrl={selectedEx.gifUrl}
              thumbUrl={selectedEx.thumbUrl}
              photoFrames={selectedEx.photoFrames}
              svgAnimationType={selectedEx.svgAnimationType}
              name={selectedEx.name}
              className="w-full h-64"
            />

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-[#3B665B]">Türkçe Yapılış Tarifi</div>
              <ol className="list-decimal list-inside space-y-1.5 text-sm text-[#384742]">
                {selectedEx.instructions.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-2xl p-3.5 text-xs text-[#8E2A1D]">
              <strong>Dikkat Edilmesi Gerekenler:</strong> {selectedEx.cautions}
            </div>

            {selectedEx.clinicianNote && (
              <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-3.5 text-xs text-[#25423B]">
                <strong>Fzt. Hilal Kaleli Notu:</strong> {selectedEx.clinicianNote}
              </div>
            )}

            <div className="space-y-1.5">
              <div className="text-xs font-bold uppercase text-[#3B665B]">Klinik Uygunluk</div>
              <div className="flex flex-wrap gap-1.5">
                {CLINICAL_CONDITION_META.map((m) => {
                  const ok = (selectedEx.safeFor || []).includes(m.id);
                  return (
                    <span
                      key={m.id}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${ok ? m.badgeClass : 'bg-white text-[#A8B0AC] border-[#E5E0D8] line-through'}`}
                    >
                      {ok ? '✓' : '✕'} {m.shortLabel}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Quick assign to patient */}
            {patients.length > 0 && (
              <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-4 space-y-3">
                <div className="text-xs font-bold text-[#25423B] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#3B665B]" /> Bu Hareketi Danışan Programına Ekle
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={assignPatientId}
                    onChange={(e) => setAssignPatientId(e.target.value)}
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[#CBD8D3] bg-white text-sm"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.fullName}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!assignPatientId) return;
                      await onQuickAssignToPatient(assignPatientId, selectedEx);
                      setAssignToast('Hareket danışanın aktif egzersiz programına eklendi!');
                    }}
                    className="px-4 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
                  >
                    Programa Ekle
                  </button>
                </div>
                {assignToast && <div className="text-xs font-semibold text-[#2E6B53]">✓ {assignToast}</div>}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create / Edit Exercise Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-[#1E2422]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveExerciseForm}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-2xl font-bold">
                {editingEx ? 'Egzersizi Düzenle' : 'Yeni Özel Egzersiz Ekle'}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowNewModal(false);
                  setEditingEx(null);
                }}
                className="p-1.5 rounded-lg hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Egzersiz Adı *</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Örn. Skolyoz Yan Germe"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Kategori</label>
                  <select
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value as ExerciseItem['domain'])}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  >
                    <option value="fizyoterapi">Fizyoterapi</option>
                    <option value="postur">Postür</option>
                    <option value="hamilelik">Hamilelik</option>
                    <option value="fitness">Fitness</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Zorluk</label>
                  <select
                    value={newDifficulty}
                    onChange={(e) => setNewDifficulty(e.target.value as ExerciseItem['difficulty'])}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  >
                    <option value="Başlangıç">Başlangıç</option>
                    <option value="Orta">Orta</option>
                    <option value="İleri">İleri</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Bölge</label>
                  <input
                    value={newRegion}
                    onChange={(e) => setNewRegion(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Hedef Kas</label>
                  <input
                    value={newMuscle}
                    onChange={(e) => setNewMuscle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Video Linki (YouTube / YouTube Shorts / MP4 — Önerilen)
                </label>
                <input
                  value={newVideoUrl}
                  onChange={(e) => setNewVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=... veya https://.../video.mp4"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#3B665B]/40 bg-[#F3F7F5] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Ekipman</label>
                  <input
                    value={newEquipment}
                    onChange={(e) => setNewEquipment(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Görsel / GIF URL (Opsiyonel)</label>
                  <input
                    value={newGifUrl}
                    onChange={(e) => setNewGifUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Türkçe Yapılış Tarifi (Her satır bir adım)</label>
                <textarea
                  rows={4}
                  value={newInstructions}
                  onChange={(e) => setNewInstructions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Dikkat Edilmesi Gerekenler</label>
                <textarea
                  rows={2}
                  value={newCautions}
                  onChange={(e) => setNewCautions(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Fzt. Hilal Kaleli Notu</label>
                <textarea
                  rows={2}
                  value={newClinicianNote}
                  onChange={(e) => setNewClinicianNote(e.target.value)}
                  placeholder="Nefes, tempo veya postür ipucu..."
                  className="w-full px-3 py-2 rounded-xl border border-[#DDE7E2] bg-[#F3F7F5] text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={newPregSafe}
                  onChange={(e) => setNewPregSafe(e.target.checked)}
                />
                Hamilelikte güvenli
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CLINICAL_CONDITION_META.filter((m) => m.id !== 'hamilelik').map((m) => {
                  const on = newTags.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setNewTags((p) => (on ? p.filter((x) => x !== m.id) : [...p, m.id]))}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full border cursor-pointer ${on ? m.badgeClass : 'bg-white text-[#5C6763] border-[#DDD6CC]'}`}
                    >
                      {on ? '✓ ' : '+ '}
                      {m.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {editingEx && editingEx.isCustom && (
                <button
                  type="button"
                  onClick={handleDeleteOrReset}
                  className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-[#FDF4F2] hover:bg-[#FCE4E0] border border-[#F2CFC9] text-[#9E3223] font-bold text-xs cursor-pointer shrink-0"
                >
                  {editingEx.id.startsWith('custom_ex') ? (
                    <>
                      <Trash2 className="w-3.5 h-3.5" /> Sil
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" /> Varsayılana Sıfırla
                    </>
                  )}
                </button>
              )}
              <button
                type="submit"
                className="flex-1 py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white font-bold text-sm cursor-pointer"
              >
                {editingEx ? 'Değişiklikleri Kaydet' : 'Kataloğa Kaydet'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
