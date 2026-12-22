import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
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
  XCircle,
} from 'lucide-react';
import {
  CLINICAL_CONDITION_META,
  ClinicalConditionTag,
  DAILY_LIFE_CATEGORY_META,
  DailyLifeCategory,
  DailyLifeItem,
  Patient,
} from '../types/clinic';
import { OCCUPATION_PROFILES } from '../data/dailyLifeCatalog';
import { ExerciseVisual } from './ExerciseVisual';
import { generateId } from '../lib/storage';
import {
  AI_DAILY_LIFE_CONVERSATION_PROMPT,
  AI_DAILY_LIFE_PROMPT_TEMPLATE,
  EMPTY_DAILY_LIFE_TEMPLATE_OBJECT,
  parseExternalDailyLifeTemplate,
} from '../lib/dailyLifeTemplateParser';

interface DailyLifeCatalogSectionProps {
  items: DailyLifeItem[];
  patients: Patient[];
  onSaveItem: (item: DailyLifeItem) => Promise<void>;
  onDeleteCustomItem: (id: string) => Promise<void>;
  onQuickAssignToDailyLife: (patientId: string, item: DailyLifeItem) => Promise<void>;
  onQuickAssignToProgram: (patientId: string, item: DailyLifeItem) => Promise<void>;
}

export const DailyLifeCatalogSection: React.FC<DailyLifeCatalogSectionProps> = ({
  items,
  patients,
  onSaveItem,
  onDeleteCustomItem,
  onQuickAssignToDailyLife,
  onQuickAssignToProgram,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | DailyLifeCategory>('all');
  const [occupationFilter, setOccupationFilter] = useState('all');
  const [conditionFilters, setConditionFilters] = useState<ClinicalConditionTag[]>([]);
  const [selectedItem, setSelectedItem] = useState<DailyLifeItem | null>(null);
  const [assignPatientId, setAssignPatientId] = useState(patients[0]?.id || '');
  const [toast, setToast] = useState('');

  // Create / Edit Modal
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState<DailyLifeItem | null>(null);
  const [fTitle, setFTitle] = useState('');
  const [fCategory, setFCategory] = useState<DailyLifeCategory>('ofis_masabasi');
  const [fOccupations, setFOccupations] = useState('');
  const [fRegions, setFRegions] = useState('');
  const [fVideoUrl, setFVideoUrl] = useState('');
  const [fGifUrl, setFGifUrl] = useState('');
  const [fSummary, setFSummary] = useState('');
  const [fSteps, setFSteps] = useState('');
  const [fDoList, setFDoList] = useState('');
  const [fDontList, setFDontList] = useState('');
  const [fCautions, setFCautions] = useState('');
  const [fClinicianNote, setFClinicianNote] = useState('');
  const [fFrequency, setFFrequency] = useState('');
  const [fOnlyFemale, setFOnlyFemale] = useState(false);
  const [fSafeFor, setFSafeFor] = useState<ClinicalConditionTag[]>([]);

  // External Template Import Modal
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importItems, setImportItems] = useState<DailyLifeItem[]>([]);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [importError, setImportError] = useState('');
  const [importSaving, setImportSaving] = useState(false);
  const [promptCopied, setPromptCopied] = useState<'' | 'convo' | 'single'>('');
  const importFileRef = useRef<HTMLInputElement | null>(null);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const openCreateModal = (prefill?: Partial<DailyLifeItem>) => {
    setEditingItem(null);
    setFTitle(prefill?.title || '');
    setFCategory(prefill?.category || 'ofis_masabasi');
    setFOccupations((prefill?.occupations || ['Ofis Çalışanı']).join(', '));
    setFRegions((prefill?.targetRegions || ['Bel', 'Boyun']).join(', '));
    setFVideoUrl(prefill?.videoUrl || '');
    setFGifUrl(prefill?.gifUrl || '');
    setFSummary(prefill?.summary || '');
    setFSteps((prefill?.steps || []).join('\n'));
    setFDoList((prefill?.doList || []).join('\n'));
    setFDontList((prefill?.dontList || []).join('\n'));
    setFCautions(prefill?.cautions || '');
    setFClinicianNote(prefill?.clinicianNote || '');
    setFFrequency(prefill?.frequencyHint || '');
    setFOnlyFemale(Boolean(prefill?.onlyForFemale));
    setFSafeFor(prefill?.safeFor || []);
    setShowEditModal(true);
  };

  const openEditModal = (item: DailyLifeItem) => {
    setEditingItem(item);
    setFTitle(item.title || '');
    setFCategory(item.category);
    setFOccupations((item.occupations || []).join(', '));
    setFRegions((item.targetRegions || []).join(', '));
    setFVideoUrl(item.videoUrl || '');
    setFGifUrl(item.gifUrl || '');
    setFSummary(item.summary || '');
    setFSteps((item.steps || []).join('\n'));
    setFDoList((item.doList || []).join('\n'));
    setFDontList((item.dontList || []).join('\n'));
    setFCautions(item.cautions || '');
    setFClinicianNote(item.clinicianNote || '');
    setFFrequency(item.frequencyHint || '');
    setFOnlyFemale(Boolean(item.onlyForFemale));
    setFSafeFor(item.safeFor || []);
    setShowEditModal(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fTitle.trim()) return;
    const saved: DailyLifeItem = {
      id: editingItem ? editingItem.id : generateId('dl_custom'),
      title: fTitle.trim(),
      category: fCategory,
      occupations: fOccupations.split(',').map((s) => s.trim()).filter(Boolean),
      targetRegions: fRegions.split(',').map((s) => s.trim()).filter(Boolean),
      videoUrl: fVideoUrl.trim() || undefined,
      gifUrl: fGifUrl.trim() || undefined,
      svgAnimationType: editingItem?.svgAnimationType || 'general',
      summary: fSummary.trim() || `${fTitle.trim()} için günlük yaşam ve ergonomi rehberi.`,
      steps: fSteps.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      doList: fDoList.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      dontList: fDontList.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
      cautions: fCautions.trim() || undefined,
      clinicianNote: fClinicianNote.trim() || undefined,
      frequencyHint: fFrequency.trim() || undefined,
      onlyForFemale: fOnlyFemale || fCategory === 'hamilelik_anne',
      safeFor: fSafeFor,
      source: editingItem?.source || 'Fzt. Hilal Kaleli Özel',
      isCustom: true,
      _kind: 'daily_life',
    };
    await onSaveItem(saved);
    setShowEditModal(false);
    setSelectedItem(null);
    flashToast(editingItem ? 'Günlük yaşam rehberi güncellendi.' : 'Yeni günlük yaşam rehberi eklendi.');
  };

  const toggleConditionFilter = (tag: ClinicalConditionTag) => {
    setConditionFilters((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    const selectedOcc =
      occupationFilter === 'all'
        ? null
        : OCCUPATION_PROFILES.find((p) => p.id === occupationFilter) || null;
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (selectedOcc) {
        const recMatch = selectedOcc.recommendedItemIds.includes(item.id);
        const occText = (item.occupations || []).join(' ').toLocaleLowerCase('tr-TR');
        const kwMatch = selectedOcc.autoMatchKeywords.some((kw) => occText.includes(kw));
        if (!recMatch && !kwMatch) return false;
      }
      if (conditionFilters.length > 0) {
        const tags = item.safeFor || [];
        if (!conditionFilters.every((cf) => tags.includes(cf))) return false;
      }
      if (!q) return true;
      const haystack = [
        item.title,
        item.summary,
        ...(item.occupations || []),
        ...(item.targetRegions || []),
        ...(item.steps || []),
        item.cautions || '',
      ]
        .join(' ')
        .toLocaleLowerCase('tr-TR');
      return haystack.includes(q);
    });
  }, [items, query, category, occupationFilter, conditionFilters]);

  const handleCopyPrompt = async (kind: 'convo' | 'single') => {
    const text = kind === 'convo' ? AI_DAILY_LIFE_CONVERSATION_PROMPT : AI_DAILY_LIFE_PROMPT_TEMPLATE;
    try {
      await navigator.clipboard.writeText(text);
      setPromptCopied(kind);
      setTimeout(() => setPromptCopied(''), 2500);
    } catch {
      flashToast('Kopyalama başarısız oldu, metni elle seçebilirsiniz.');
    }
  };

  const handleDownloadEmptyTemplate = () => {
    const blob = new Blob([JSON.stringify(EMPTY_DAILY_LIFE_TEMPLATE_OBJECT, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gunluk-yasam-bos-sablon.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleScanTemplate = (raw: string) => {
    setImportError('');
    setImportWarnings([]);
    const res = parseExternalDailyLifeTemplate(raw);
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
      const text = await file.text();
      setImportText(text);
      handleScanTemplate(text);
    } catch {
      setImportError('Dosya okunamadı.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveAllImported = async () => {
    if (importItems.length === 0) return;
    setImportSaving(true);
    try {
      for (const item of importItems) {
        await onSaveItem(item);
      }
      flashToast(`${importItems.length} günlük yaşam rehberi kütüphaneye eklendi.`);
      setImportItems([]);
      setImportText('');
      setShowImportModal(false);
    } finally {
      setImportSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-2xl bg-[#1C352E] text-white text-xs font-bold shadow-xl">
          {toast}
        </div>
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">
            Günlük Yaşam &amp; Ergonomi Kütüphanesi
          </h2>
          <p className="text-xs text-[#5C6763]">
            {items.length} Türkçe rehber • Mesleğe ve günlük alışkanlıklara özel videolar, doğru/yanlış listeleri ve egzersiz kataloğuyla çift yönlü paylaşım.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white hover:bg-[#EBF2EF] border border-[#CBD8D3] text-xs font-bold text-[#25423B] cursor-pointer"
          >
            <FileCode2 className="w-4 h-4" /> Dışarıdan Şablon Ekle / Boş Şablon
          </button>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Yeni Rehber Ekle
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-[#6C7773] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ara: mouse, süpürge, ütü, yastık, şoför, telefon, bebek..."
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-[#DCD6CC] text-sm bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none"
            />
          </div>
          <select
            value={occupationFilter}
            onChange={(e) => setOccupationFilter(e.target.value)}
            className="px-3.5 py-2.5 rounded-2xl border border-[#DCD6CC] text-sm bg-[#FAF8F5] font-semibold text-[#1E2422]"
          >
            <option value="all">Tüm Meslek Profilleri</option>
            {OCCUPATION_PROFILES.map((occ) => (
              <option key={occ.id} value={occ.id}>
                {occ.shortLabel}
              </option>
            ))}
          </select>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
              category === 'all'
                ? 'bg-[#3B665B] text-white border-[#3B665B]'
                : 'bg-[#FAF8F5] text-[#4A5551] border-[#E5E0D8] hover:border-[#3B665B]'
            }`}
          >
            Tümü ({items.length})
          </button>
          {DAILY_LIFE_CATEGORY_META.map((cat) => {
            const count = items.filter((i) => i.category === cat.id).length;
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  active
                    ? 'bg-[#3B665B] text-white border-[#3B665B]'
                    : 'bg-white text-[#4A5551] border-[#E5E0D8] hover:border-[#3B665B]'
                }`}
              >
                {cat.shortLabel} ({count})
              </button>
            );
          })}
        </div>

        {/* Condition Tag Filters */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#F0ECE4]">
          <span className="text-[11px] font-bold text-[#6C7773] mr-1">Klinik Durum:</span>
          {CLINICAL_CONDITION_META.map((tag) => {
            const active = conditionFilters.includes(tag.id);
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => toggleConditionFilter(tag.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition-colors ${
                  active ? 'bg-[#1C352E] text-white border-[#1C352E]' : tag.badgeClass
                }`}
              >
                {tag.shortLabel}
              </button>
            );
          })}
          {(query || category !== 'all' || occupationFilter !== 'all' || conditionFilters.length > 0) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
                setOccupationFilter('all');
                setConditionFilters([]);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#9E3223] bg-[#FDF4F2] border border-[#F2CFC9] cursor-pointer ml-auto"
            >
              <RotateCcw className="w-3 h-3" /> Temizle
            </button>
          )}
        </div>
      </div>

      {/* Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-10 text-center space-y-2">
          <p className="text-sm font-bold text-[#1E2422]">Filtreye uygun günlük yaşam rehberi bulunamadı.</p>
          <p className="text-xs text-[#6C7773]">Farklı bir kategori veya meslek seçebilir ya da yeni rehber ekleyebilirsiniz.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const catMeta = DAILY_LIFE_CATEGORY_META.find((c) => c.id === item.category);
            return (
              <div
                key={item.id}
                className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] shadow-sm overflow-hidden flex flex-col transition-all"
              >
                <div
                  className="cursor-pointer"
                  onClick={() => setSelectedItem(item)}
                >
                  <ExerciseVisual
                    videoUrl={item.videoUrl}
                    gifUrl={item.gifUrl}
                    svgAnimationType={item.svgAnimationType}
                    name={item.title}
                    className="w-full h-40"
                    disableCoreFallback
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {catMeta && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${catMeta.badgeClass}`}>
                        {catMeta.shortLabel}
                      </span>
                    )}
                    {item.onlyForFemale && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FBF0EC] text-[#8A4F2B] border border-[#ECD2C4]">
                        Kadınlara Özel
                      </span>
                    )}
                    {item.isCustom && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EBF2EF] text-[#25423B] border border-[#CBD8D3]">
                        Özel
                      </span>
                    )}
                  </div>
                  <h3
                    onClick={() => setSelectedItem(item)}
                    className="font-bold text-sm text-[#1E2422] leading-snug cursor-pointer hover:text-[#3B665B]"
                  >
                    {item.title}
                  </h3>
                  <p className="text-xs text-[#5C6763] line-clamp-2 leading-relaxed">{item.summary}</p>
                  <div className="flex flex-wrap gap-1 mt-auto pt-1">
                    {(item.targetRegions || []).slice(0, 3).map((r) => (
                      <span
                        key={r}
                        className="px-2 py-0.5 rounded-md bg-[#FAF8F5] border border-[#EAE5DC] text-[10px] font-semibold text-[#4A5551]"
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0ECE4]">
                    <button
                      type="button"
                      onClick={() => setSelectedItem(item)}
                      className="text-xs font-bold text-[#3B665B] hover:underline cursor-pointer"
                    >
                      Detay &amp; Ata
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="p-1.5 rounded-lg bg-[#FAF8F5] hover:bg-[#EBF2EF] text-[#3B665B] cursor-pointer"
                        title="Düzenle"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {item.isCustom && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (window.confirm(`"${item.title}" kaydını silmek istiyor musunuz?`)) {
                              await onDeleteCustomItem(item.id);
                              flashToast('Kayıt silindi.');
                            }
                          }}
                          className="p-1.5 rounded-lg bg-[#FDF4F2] hover:bg-[#FCE2DC] text-[#9E3223] cursor-pointer"
                          title="Sil"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail & Bidirectional Quick Assign Modal */}
      {selectedItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-[#E5E0D8]">
            <div className="sticky top-0 bg-white/95 backdrop-blur border-b border-[#EAE5DC] p-4 flex items-center justify-between gap-2 z-10">
              <h3 className="font-bold text-base text-[#1E2422] leading-snug pr-2">{selectedItem.title}</h3>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="p-2 rounded-xl hover:bg-[#FAF8F5] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <ExerciseVisual
                videoUrl={selectedItem.videoUrl}
                gifUrl={selectedItem.gifUrl}
                svgAnimationType={selectedItem.svgAnimationType}
                name={selectedItem.title}
                className="w-full h-56 sm:h-64 rounded-2xl"
                disableCoreFallback
              />
              <p className="text-sm text-[#3A4340] leading-relaxed">{selectedItem.summary}</p>
              {selectedItem.frequencyHint && (
                <div className="inline-flex px-3 py-1 rounded-full bg-[#EBF2EF] text-[#25423B] text-xs font-bold">
                  Ne Zaman: {selectedItem.frequencyHint}
                </div>
              )}

              {selectedItem.steps.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[#25423B]">
                    Adım Adım Doğru Yapılış
                  </h4>
                  <ol className="space-y-1.5 text-xs text-[#3A4340] list-decimal pl-5">
                    {selectedItem.steps.map((s, i) => (
                      <li key={i} className="leading-relaxed">{s}</li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {selectedItem.doList.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-[#EEF7F2] border border-[#C6E4D4] space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#1E5C3A]">
                      <CheckCircle2 className="w-4 h-4" /> Doğru Alışkanlıklar
                    </div>
                    <ul className="space-y-1 text-xs text-[#234734]">
                      {selectedItem.doList.map((d, i) => (
                        <li key={i}>• {d}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {selectedItem.dontList.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-[#FDF2F0] border border-[#F2CFC9] space-y-1.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#9E3223]">
                      <XCircle className="w-4 h-4" /> Kaçınılması Gerekenler
                    </div>
                    <ul className="space-y-1 text-xs text-[#6B271D]">
                      {selectedItem.dontList.map((d, i) => (
                        <li key={i}>• {d}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {selectedItem.cautions && (
                <div className="p-3 rounded-2xl bg-[#FFF8EB] border border-[#F2DDB5] text-xs text-[#7D4F12]">
                  <strong>Dikkat:</strong> {selectedItem.cautions}
                </div>
              )}
              {selectedItem.clinicianNote && (
                <div className="p-3 rounded-2xl bg-[#F3F7F5] border border-[#D4E3DC] text-xs text-[#25423B]">
                  {selectedItem.clinicianNote}
                </div>
              )}

              {/* Dual Cross-Catalog Assign Box */}
              {patients.length > 0 && (
                <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-[#E5E0D8] space-y-3">
                  <div className="text-xs font-extrabold text-[#1E2422]">
                    Danışana Hızlı Ekle (İki Katalog Arası Paylaşım)
                  </div>
                  <select
                    value={assignPatientId}
                    onChange={(e) => setAssignPatientId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] bg-white text-sm font-semibold"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>{p.fullName}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!assignPatientId) return;
                        await onQuickAssignToDailyLife(assignPatientId, selectedItem);
                        flashToast('Danışanın Günlük Yaşam taslağına eklendi!');
                        setSelectedItem(null);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
                    >
                      <HeartHandshake className="w-4 h-4" /> Günlük Yaşam Rehberine Ekle
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!assignPatientId) return;
                        await onQuickAssignToProgram(assignPatientId, selectedItem);
                        flashToast('Danışanın Egzersiz Programına video olarak eklendi!');
                        setSelectedItem(null);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white hover:bg-[#EBF2EF] border border-[#3B665B] text-[#25423B] text-xs font-bold cursor-pointer"
                    >
                      <Dumbbell className="w-4 h-4" /> Egzersiz Programına da Ekle
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedItem;
                    setSelectedItem(null);
                    openEditModal(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EBF2EF] text-[#25423B] text-xs font-bold cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" /> Düzenle
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <form
            onSubmit={handleSaveForm}
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-[#E5E0D8]"
          >
            <div className="sticky top-0 bg-white border-b border-[#EAE5DC] p-4 flex items-center justify-between z-10">
              <h3 className="font-bold text-base text-[#1E2422]">
                {editingItem ? 'Günlük Yaşam Rehberini Düzenle' : 'Yeni Günlük Yaşam Rehberi'}
              </h3>
              <button type="button" onClick={() => setShowEditModal(false)} className="p-2 rounded-xl hover:bg-[#FAF8F5] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-bold text-[#25423B] block mb-1">Başlık *</label>
                  <input required value={fTitle} onChange={(e) => setFTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
                </div>
                <div>
                  <label className="font-bold text-[#25423B] block mb-1">Kategori</label>
                  <select value={fCategory} onChange={(e) => setFCategory(e.target.value as DailyLifeCategory)} className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm bg-white">
                    {DAILY_LIFE_CATEGORY_META.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-[#25423B] block mb-1">Ne Zaman / Sıklık</label>
                  <input value={fFrequency} onChange={(e) => setFFrequency(e.target.value)} placeholder="Örn: Her 30 dk'da bir" className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
                </div>
                <div>
                  <label className="font-bold text-[#25423B] block mb-1">Meslekler (virgülle)</label>
                  <input value={fOccupations} onChange={(e) => setFOccupations(e.target.value)} placeholder="Ofis Çalışanı, Yazılımcı" className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
                </div>
                <div>
                  <label className="font-bold text-[#25423B] block mb-1">Hedef Bölgeler (virgülle)</label>
                  <input value={fRegions} onChange={(e) => setFRegions(e.target.value)} placeholder="Boyun, El Bileği, Bel" className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
                </div>
                <div>
                  <label className="font-bold text-[#25423B] block mb-1">Video Linki (YouTube / MP4)</label>
                  <input value={fVideoUrl} onChange={(e) => setFVideoUrl(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
                </div>
                <div>
                  <label className="font-bold text-[#25423B] block mb-1">GIF / Görsel Linki</label>
                  <input value={fGifUrl} onChange={(e) => setFGifUrl(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
                </div>
              </div>
              <div>
                <label className="font-bold text-[#25423B] block mb-1">Kısa Açıklama / Özet</label>
                <textarea rows={2} value={fSummary} onChange={(e) => setFSummary(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
              </div>
              <div>
                <label className="font-bold text-[#25423B] block mb-1">Adım Adım Doğru Yapılış (her satıra 1 adım)</label>
                <textarea rows={3} value={fSteps} onChange={(e) => setFSteps(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#1E5C3A] block mb-1">✓ Doğru Alışkanlıklar (satır satır)</label>
                  <textarea rows={3} value={fDoList} onChange={(e) => setFDoList(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#C6E4D4] text-sm" />
                </div>
                <div>
                  <label className="font-bold text-[#9E3223] block mb-1">✗ Kaçınılması Gerekenler (satır satır)</label>
                  <textarea rows={3} value={fDontList} onChange={(e) => setFDontList(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#F2CFC9] text-sm" />
                </div>
              </div>
              <div>
                <label className="font-bold text-[#7D4F12] block mb-1">Dikkat / Uyarı</label>
                <input value={fCautions} onChange={(e) => setFCautions(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
              </div>
              <div>
                <label className="font-bold text-[#25423B] block mb-1">Fzt. Hilal Kaleli Notu</label>
                <input value={fClinicianNote} onChange={(e) => setFClinicianNote(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#DCD6CC] text-sm" />
              </div>
              <label className="inline-flex items-center gap-2 font-bold text-[#8A4F2B] cursor-pointer">
                <input type="checkbox" checked={fOnlyFemale} onChange={(e) => setFOnlyFemale(e.target.checked)} className="w-4 h-4 accent-[#8A4F2B]" />
                Sadece Kadın danışanlarda göster (Hamilelik / Anne vb.)
              </label>
              <div>
                <span className="font-bold text-[#25423B] block mb-1">Uygun Klinik Durumlar</span>
                <div className="flex flex-wrap gap-1.5">
                  {CLINICAL_CONDITION_META.map((tag) => {
                    const active = fSafeFor.includes(tag.id);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() =>
                          setFSafeFor((prev) =>
                            prev.includes(tag.id) ? prev.filter((t) => t !== tag.id) : [...prev, tag.id]
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer ${
                          active ? 'bg-[#1C352E] text-white border-[#1C352E]' : tag.badgeClass
                        }`}
                      >
                        {tag.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[#EAE5DC]">
                <button type="button" onClick={() => setShowEditModal(false)} className="px-4 py-2 rounded-xl border border-[#DCD6CC] text-xs font-bold cursor-pointer">
                  Vazgeç
                </button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer">
                  Kaydet
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* External AI Template Import Modal (2-Step Prompts) */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-[#E5E0D8]">
            <div className="sticky top-0 bg-white border-b border-[#EAE5DC] p-4 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#3B665B]" />
                <h3 className="font-bold text-base text-[#1E2422]">
                  Dışarıdan Günlük Yaşam Şablonu Ekle (Gemini / Yapay Zeka)
                </h3>
              </div>
              <button type="button" onClick={() => setShowImportModal(false)} className="p-2 rounded-xl hover:bg-[#FAF8F5] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyPrompt('convo')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#3B665B] text-white text-xs font-bold cursor-pointer"
                >
                  {promptCopied === 'convo' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  1. Sohbet Başlatma Promptu
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyPrompt('single')}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#EBF2EF] text-[#25423B] text-xs font-bold border border-[#CBD8D3] cursor-pointer"
                >
                  {promptCopied === 'single' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  2. Tek Tek Şablona Dök Promptu
                </button>
                <button
                  type="button"
                  onClick={handleDownloadEmptyTemplate}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white text-[#1E2422] text-xs font-bold border border-[#DCD6CC] cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Boş Şablon İndir (.json)
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#25423B]">
                    Gemini’nin ürettiği kod bloklarını buraya yapıştırın (birden fazla ```json ... ``` bloğunu tek seferde yapıştırabilirsiniz):
                  </label>
                  <button
                    type="button"
                    onClick={() => importFileRef.current?.click()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FAF8F5] border border-[#DCD6CC] text-xs font-bold cursor-pointer shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" /> Dosya Yükle
                  </button>
                  <input ref={importFileRef} type="file" accept=".json,.txt" className="hidden" onChange={handleImportFile} />
                </div>
                <textarea
                  rows={6}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='```json\n{ "title": "Mouse Tutuşu...", "category": "ofis_masabasi", ... }\n```'
                  className="w-full p-3 rounded-2xl border border-[#DCD6CC] font-mono text-xs bg-[#FAF8F5] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => handleScanTemplate(importText)}
                  className="px-4 py-2 rounded-xl bg-[#1C352E] text-white text-xs font-bold cursor-pointer"
                >
                  Şablonu Otomatik Tara
                </button>
              </div>

              {importError && (
                <div className="p-3 rounded-2xl bg-[#FDF2F0] border border-[#F2CFC9] text-xs text-[#9E3223] font-semibold">
                  {importError}
                </div>
              )}
              {importWarnings.length > 0 && (
                <div className="p-3 rounded-2xl bg-[#FFF8EB] border border-[#F2DDB5] text-xs text-[#7D4F12]">
                  {importWarnings.join(' • ')}
                </div>
              )}

              {importItems.length > 0 && (
                <div className="space-y-2.5 pt-2 border-t border-[#EAE5DC]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#1E5C3A]">
                      {importItems.length} madde başarıyla algılandı!
                    </span>
                    <button
                      type="button"
                      disabled={importSaving}
                      onClick={handleSaveAllImported}
                      className="px-4 py-2 rounded-xl bg-[#3B665B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {importSaving ? 'Ekleniyor...' : `Tümünü Kataloğa Ekle (${importItems.length})`}
                    </button>
                  </div>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {importItems.map((it) => (
                      <div key={it.id} className="p-3 rounded-2xl bg-[#FAF8F5] border border-[#E5E0D8] flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1E2422] truncate">{it.title}</div>
                          <div className="text-[11px] text-[#5C6763] truncate">{it.category} • {it.occupations.join(', ')}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowImportModal(false);
                            openCreateModal(it);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#3B665B] text-[#25423B] text-[11px] font-bold cursor-pointer shrink-0"
                        >
                          Düzenleyerek Kaydet
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
