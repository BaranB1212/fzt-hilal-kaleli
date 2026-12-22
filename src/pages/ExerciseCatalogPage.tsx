import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Dumbbell,
  FileCode2,
  HeartHandshake,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CLINICAL_CONDITION_META, ClinicalConditionTag, DailyLifeItem, ExerciseItem, Patient } from '../types/clinic';
import { ExerciseVisual } from '../components/ExerciseVisual';
import { DailyLifeCatalogSection } from '../components/DailyLifeCatalogSection';
import { generateId } from '../lib/storage';
import {
  AI_CLINICAL_CONVERSATION_PROMPT,
  AI_EXERCISE_PROMPT_TEMPLATE,
  EMPTY_EXERCISE_TEMPLATE_OBJECT,
  parseExternalExerciseTemplate,
} from '../lib/exerciseTemplateParser';

interface ExerciseCatalogPageProps {
  exercises: ExerciseItem[];
  dailyLifeItems?: DailyLifeItem[];
  patients: Patient[];
  onSaveExercise: (ex: ExerciseItem) => Promise<void>;
  onDeleteCustomExercise: (id: string) => Promise<void>;
  onQuickAssignToPatient: (patientId: string, ex: ExerciseItem) => Promise<void>;
  onSaveDailyLifeItem?: (item: DailyLifeItem) => Promise<void>;
  onDeleteCustomDailyLifeItem?: (id: string) => Promise<void>;
  onQuickAssignDailyLifeToPatient?: (patientId: string, item: DailyLifeItem) => Promise<void>;
  onQuickAssignExerciseToDailyLife?: (patientId: string, ex: ExerciseItem) => Promise<void>;
  onQuickAssignDailyLifeToProgram?: (patientId: string, item: DailyLifeItem) => Promise<void>;
}

export const ExerciseCatalogPage: React.FC<ExerciseCatalogPageProps> = ({
  exercises,
  dailyLifeItems = [],
  patients,
  onSaveExercise,
  onDeleteCustomExercise,
  onQuickAssignToPatient,
  onSaveDailyLifeItem,
  onDeleteCustomDailyLifeItem,
  onQuickAssignDailyLifeToPatient,
  onQuickAssignExerciseToDailyLife,
  onQuickAssignDailyLifeToProgram,
}) => {
  const [catalogTab, setCatalogTab] = useState<'exercises' | 'daily_life'>('exercises');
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

  // External Template Import Modal state
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importItems, setImportItems] = useState<ExerciseItem[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importError, setImportError] = useState('');
  const [importSaving, setImportSaving] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [promptCopied, setPromptCopied] = useState<'' | 'convo' | 'single'>('');
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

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

  const openCreatePrefilledFromTemplate = (ex: ExerciseItem) => {
    setEditingEx(null);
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
    setShowImportModal(false);
    setShowNewModal(true);
  };

  const runTemplateScan = (raw: string) => {
    setImportError('');
    setImportWarnings([]);
    const res = parseExternalExerciseTemplate(raw);
    if (res.error) {
      setImportItems([]);
      setImportWarnings(res.warnings);
      setImportError(res.error);
      return;
    }
    setImportItems(res.items);
    setImportWarnings(res.warnings);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setImportText(content);
      runTemplateScan(content);
    } catch {
      setImportError('Dosya okunamadı. Lütfen geçerli bir .json veya .txt dosyası seçin.');
    } finally {
      if (importFileInputRef.current) importFileInputRef.current.value = '';
    }
  };

  const copyTextWithFeedback = async (value: string, key: 'convo' | 'single') => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setPromptCopied(key);
    window.setTimeout(() => setPromptCopied(''), 2500);
  };

  const handleDownloadEmptyTemplate = () => {
    const blob = new Blob([JSON.stringify(EMPTY_EXERCISE_TEMPLATE_OBJECT, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'egzersiz-sablonu-bos.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleImportAll = async () => {
    if (importItems.length === 0) return;
    setImportSaving(true);
    try {
      for (const item of importItems) {
        await onSaveExercise(item);
      }
      const count = importItems.length;
      setShowImportModal(false);
      setImportText('');
      setImportItems([]);
      setImportWarnings([]);
      setImportError('');
      setSaveToast(`${count} egzersiz şablondan kataloğa eklendi!`);
      window.setTimeout(() => setSaveToast(''), 3500);
    } finally {
      setImportSaving(false);
    }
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
      {/* Top Dual-Catalog Switcher (Egzersiz <-> Günlük Yaşam & Ergonomi) */}
      <div className="bg-white rounded-2xl border border-[#E5E0D8] p-1.5 shadow-sm grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => setCatalogTab('exercises')}
          className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
            catalogTab === 'exercises'
              ? 'bg-[#3B665B] text-white shadow-sm'
              : 'text-[#4A5551] hover:bg-[#FAF8F5]'
          }`}
        >
          <Dumbbell className="w-4 h-4" /> Egzersiz Kütüphanesi ({exercises.length.toLocaleString('tr-TR')})
        </button>
        <button
          type="button"
          onClick={() => setCatalogTab('daily_life')}
          className={`inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
            catalogTab === 'daily_life'
              ? 'bg-[#3B665B] text-white shadow-sm'
              : 'text-[#4A5551] hover:bg-[#FAF8F5]'
          }`}
        >
          <HeartHandshake className="w-4 h-4" /> Günlük Yaşam &amp; Ergonomi Kütüphanesi ({dailyLifeItems.length})
        </button>
      </div>

      {catalogTab === 'daily_life' ? (
        <DailyLifeCatalogSection
          items={dailyLifeItems}
          patients={patients}
          onSaveItem={async (it) => {
            if (onSaveDailyLifeItem) await onSaveDailyLifeItem(it);
          }}
          onDeleteCustomItem={async (id) => {
            if (onDeleteCustomDailyLifeItem) await onDeleteCustomDailyLifeItem(id);
          }}
          onQuickAssignToDailyLife={async (pid, it) => {
            if (onQuickAssignDailyLifeToPatient) await onQuickAssignDailyLifeToPatient(pid, it);
          }}
          onQuickAssignToProgram={async (pid, it) => {
            if (onQuickAssignDailyLifeToProgram) await onQuickAssignDailyLifeToProgram(pid, it);
          }}
        />
      ) : (
        <>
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
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setImportError('');
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white hover:bg-[#F3F7F5] border border-[#3B665B]/40 text-[#25423B] text-sm font-semibold shadow-2xs cursor-pointer"
          >
            <FileCode2 className="w-4 h-4 text-[#3B665B]" /> Dışarıdan Şablon Ekle / Boş Şablon
          </button>
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Yeni Özel Egzersiz Ekle
          </button>
        </div>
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
                  {onQuickAssignExerciseToDailyLife && (
                    <button
                      type="button"
                      onClick={async () => {
                        if (!assignPatientId) return;
                        await onQuickAssignExerciseToDailyLife(assignPatientId, selectedEx);
                        setAssignToast('Video danışanın Günlük Yaşam Rehberi taslağına da eklendi!');
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-[#EBF2EF] border border-[#3B665B] text-[#25423B] text-xs font-bold cursor-pointer"
                    >
                      <HeartHandshake className="w-3.5 h-3.5" /> Günlük Yaşam Rehberine de Ekle
                    </button>
                  )}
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
              {!editingEx && (
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#F3F7F5] border border-[#DDE7E2] px-3.5 py-2 text-[11px] text-[#25423B]">
                  <span>Yapay zekadan aldığınız şablonla tek tıkla doldurmak ister misiniz?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowNewModal(false);
                      setShowImportModal(true);
                    }}
                    className="font-bold underline shrink-0 cursor-pointer"
                  >
                    Şablon Yükle
                  </button>
                </div>
              )}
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
      {/* External Template Import & Empty Template Modal */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1E2422]/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
          onClick={() => setShowImportModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">
                  Dışarıdan Şablon Ekle &amp; Boş Şablon Al
                </h2>
                <p className="text-xs text-[#5C6763] mt-0.5">
                  Boş şablonu kopyalayıp yapay zekaya (Gemini vb.) gönderin; dönen çıktıyı aşağıya yapıştırıp tek tıkla veya düzenleyerek kataloğa ekleyin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#F3F0EA] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step 1: Empty Template / AI Prompts */}
            <div className="rounded-2xl bg-[#F3F7F5] border border-[#DDE7E2] p-4 space-y-3">
              <div className="text-xs font-bold text-[#25423B]">
                1. Yapay Zekaya (Gemini vb.) Göndermek İçin Prompt / Boş Şablon Al
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => copyTextWithFeedback(AI_CLINICAL_CONVERSATION_PROMPT, 'convo')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer"
                >
                  {promptCopied === 'convo' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {promptCopied === 'convo' ? 'Kopyalandı!' : '1. Sohbet Başlatma Promptunu Kopyala'}
                </button>
                <button
                  type="button"
                  onClick={() => copyTextWithFeedback(AI_EXERCISE_PROMPT_TEMPLATE, 'single')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3B665B] hover:bg-[#2B5046] text-white text-xs font-bold cursor-pointer"
                >
                  {promptCopied === 'single' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {promptCopied === 'single' ? 'Kopyalandı!' : '2. Tek Tek Şablona Dök Promptunu Kopyala'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadEmptyTemplate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#CBD8D3] hover:border-[#3B665B] text-[#25423B] text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Boş Şablon İndir (.json)
                </button>
                <button
                  type="button"
                  onClick={() => setShowPromptPreview((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-[#3B665B] hover:underline cursor-pointer"
                >
                  {showPromptPreview ? 'Önizlemeyi Gizle' : 'Şablonu Görüntüle'}
                </button>
              </div>
              <p className="text-[11px] text-[#4A5551] leading-relaxed">
                <strong>İpucu:</strong> Yeni hasta için <strong>1. Prompt</strong> ile soru-cevap başlatın; egzersizler kesinleşince <strong>2. Prompt</strong>’u yapıştırın — yapay zeka her egzersizi ayrı ayrı JSON kod bloğu olarak verir.
              </p>
              {showPromptPreview && (
                <pre className="bg-white border border-[#DDE7E2] rounded-xl p-3 text-[11px] text-[#2E3834] overflow-x-auto max-h-56 whitespace-pre-wrap">
                  {AI_EXERCISE_PROMPT_TEMPLATE}
                </pre>
              )}
            </div>

            {/* Step 2: Upload or Paste Filled Template */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold text-[#1E2422]">
                  2. Doldurulmuş Şablonu Yükle veya Yapıştır
                </label>
                <div>
                  <input
                    ref={importFileInputRef}
                    type="file"
                    accept=".json,.txt,application/json,text/plain"
                    className="hidden"
                    onChange={handleImportFile}
                  />
                  <button
                    type="button"
                    onClick={() => importFileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#DDD6CC] hover:border-[#3B665B] text-xs font-bold text-[#25423B] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Dosya Yükle (.json / .txt)
                  </button>
                </div>
              </div>

              <textarea
                rows={6}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={'Yapay zekanın verdiği tek bir JSON bloğunu veya birden fazla ayrı JSON bloğunu buraya yapıştırabilirsiniz...'}
                className="w-full px-3.5 py-2.5 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-xs font-mono"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => runTemplateScan(importText)}
                  disabled={!importText.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Şablonu Otomatik Tara
                </button>
                {(importText || importItems.length > 0 || importError) && (
                  <button
                    type="button"
                    onClick={() => {
                      setImportText('');
                      setImportItems([]);
                      setImportWarnings([]);
                      setImportError('');
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-[#5C6763] hover:bg-[#F3F0EA] cursor-pointer"
                  >
                    Temizle
                  </button>
                )}
              </div>

              {importError && (
                <div className="rounded-xl bg-[#FDF4F2] border border-[#F2CFC9] px-3.5 py-2.5 text-xs font-semibold text-[#9E3223]">
                  {importError}
                </div>
              )}

              {importWarnings.length > 0 && (
                <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2 text-[11px] text-[#92400E] space-y-0.5">
                  {importWarnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}
            </div>

            {/* Step 3: Scanned Preview */}
            {importItems.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-[#EAE5DC]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#1C5C3A]">
                    ✓ {importItems.length} egzersiz başarıyla tarandı — inceleyip ekleyin:
                  </div>
                </div>

                <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                  {importItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-[#E5E0D8] bg-[#FAF8F5] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-sm font-bold text-[#1E2422] truncate">{item.name}</div>
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5E0D8] text-[#3B665B]">
                            {item.domain}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5E0D8] text-[#4A5551]">
                            {item.region}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5E0D8] text-[#4A5551]">
                            {item.difficulty}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-[#E5E0D8] text-[#4A5551]">
                            {item.instructions.length} adım
                          </span>
                          {item.videoUrl && (
                            <span className="px-2 py-0.5 rounded-full bg-[#EBF7F0] text-[#1C5C3A]">
                              Video Linki
                            </span>
                          )}
                          {item.gifUrl && !item.videoUrl && (
                            <span className="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8]">
                              GIF / Görsel
                            </span>
                          )}
                          {item.pregnancySafe && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FBF0EC] text-[#8A4F2B]">
                              Hamilelik Güvenli
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openCreatePrefilledFromTemplate(item)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-[#3B665B]/40 hover:bg-[#EBF2EF] text-[#25423B] text-[11px] font-bold cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" /> Düzenleyerek Kaydet
                        </button>
                        <button
                          type="button"
                          onClick={() => setImportItems((prev) => prev.filter((x) => x.id !== item.id))}
                          title="Listeden çıkar"
                          className="p-1.5 rounded-xl bg-white border border-[#F2CFC9] text-[#9E3223] hover:bg-[#FDF4F2] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleImportAll}
                  disabled={importSaving}
                  className="w-full py-3 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-sm font-bold cursor-pointer disabled:opacity-60"
                >
                  {importSaving
                    ? 'Kataloğa Ekleniyor...'
                    : `Tümünü Kataloğa Ekle (${importItems.length})`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
