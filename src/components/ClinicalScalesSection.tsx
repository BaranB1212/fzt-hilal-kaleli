import React, { useState } from 'react';
import { ClipboardCheck, Plus, X } from 'lucide-react';
import { ClinicalScaleResult, ClinicalScaleType } from '../types/clinic';
import { calculateScalePercent, CLINICAL_SCALES } from '../data/clinicalScales';
import { formatDateTr, generateId } from '../lib/storage';

interface ClinicalScalesSectionProps {
  results?: ClinicalScaleResult[];
  onSaveResult: (res: ClinicalScaleResult) => Promise<void>;
}

export const ClinicalScalesSection: React.FC<ClinicalScalesSectionProps> = ({
  results = [],
  onSaveResult,
}) => {
  const [activeScaleId, setActiveScaleId] = useState<ClinicalScaleType | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [note, setNote] = useState('');

  const activeScale = CLINICAL_SCALES.find((s) => s.id === activeScaleId);

  const openScale = (id: ClinicalScaleType) => {
    const def = CLINICAL_SCALES.find((s) => s.id === id);
    if (!def) return;
    setActiveScaleId(id);
    setAnswers(new Array(def.questions.length).fill(0));
    setNote('');
  };

  const handleSave = async () => {
    if (!activeScale) return;
    const pct = calculateScalePercent(activeScale, answers);
    const interp = activeScale.interpret(pct);
    const entry: ClinicalScaleResult = {
      id: generateId('sc'),
      scaleType: activeScale.id,
      scaleName: activeScale.shortName,
      date: new Date().toISOString(),
      scorePercent: pct,
      severityLabel: interp.label,
      answers,
      note: note.trim() || undefined,
    };
    await onSaveResult(entry);
    setActiveScaleId(null);
  };

  return (
    <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-bold text-base text-[#1E2422] flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4 text-[#3B665B]" /> Uluslararası Klinik Fonksiyonel Ölçekler (ODI / NDI / KOOS / DASH)
          </h3>
          <p className="text-xs text-[#5C6763]">
            Tedavi öncesi ve sonrası bilimsel yüzdelik ilerleme skorunu hesaplayın.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CLINICAL_SCALES.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => openScale(sc.id)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#DDD6CC] text-[#25423B] text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> {sc.shortName}
            </button>
          ))}
        </div>
      </div>

      {/* Saved Scale Results */}
      {results.length === 0 ? (
        <div className="rounded-2xl bg-[#FAF8F5] border border-dashed border-[#D5CEC2] p-4 text-xs text-[#6C7773] text-center">
          Henüz kayıtlı klinik ölçek yok. Yukarıdan ilgili bölge ölçeğini seçerek 1 dakikada bilimsel skor hesaplayabilirsiniz.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {results.map((r) => {
            const def = CLINICAL_SCALES.find((s) => s.id === r.scaleType);
            const interp = def?.interpret(r.scorePercent);
            return (
              <div
                key={r.id}
                className="rounded-2xl bg-[#FAF8F5] border border-[#E5E0D8] p-4 flex items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#1E2422]">{r.scaleName}</div>
                  <div className="text-[11px] text-[#5C6763]">{formatDateTr(r.date)}</div>
                  <span
                    className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      interp?.colorClass || 'bg-[#EBF2EF] text-[#25423B]'
                    }`}
                  >
                    {r.severityLabel}
                  </span>
                  {r.note && <div className="text-[11px] text-[#4A5551]">{r.note}</div>}
                </div>
                <div className="text-right shrink-0">
                  <div className="font-editorial text-3xl font-bold text-[#2B5046]">
                    %{r.scorePercent}
                  </div>
                  <div className="text-[10px] text-[#6C7773]">
                    {def?.higherIsBetter ? 'Yüksek = İyi' : 'Düşük = İyi'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Interactive Scale Modal */}
      {activeScale && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl my-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[10px] font-bold uppercase text-[#3B665B]">
                  {activeScale.region}
                </span>
                <h3 className="font-editorial text-2xl font-bold text-[#1E2422]">
                  {activeScale.fullName}
                </h3>
                <p className="text-xs text-[#5C6763] mt-0.5">{activeScale.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveScaleId(null)}
                className="p-1.5 rounded-xl hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {activeScale.questions.map((q, qIdx) => (
                <div key={qIdx} className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-3.5 space-y-2">
                  <div className="text-xs font-bold text-[#1E2422]">{q.title}</div>
                  <div className="space-y-1.5">
                    {q.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className={`flex items-center gap-2.5 px-3 py-1.5 rounded-xl text-xs cursor-pointer border transition-colors ${
                          answers[qIdx] === oIdx
                            ? 'bg-[#EBF2EF] border-[#3B665B] text-[#1C352E] font-semibold'
                            : 'bg-white border-[#EAE5DC] text-[#4A5551]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`scale_q_${qIdx}`}
                          checked={answers[qIdx] === oIdx}
                          onChange={() =>
                            setAnswers((prev) => prev.map((v, i) => (i === qIdx ? oIdx : v)))
                          }
                          className="accent-[#3B665B]"
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Kısa klinik not (opsiyonel — örn. 1. hafta başlangıç skoru)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-xs"
            />

            <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-3.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-[#25423B]">Hesaplanan Güncel Skor</div>
                <div className="text-xs text-[#3B665B]">
                  {activeScale.interpret(calculateScalePercent(activeScale, answers)).label}
                </div>
              </div>
              <div className="font-editorial text-3xl font-bold text-[#2B5046]">
                %{calculateScalePercent(activeScale, answers)}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveScaleId(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#5C6763] cursor-pointer"
              >
                İptal
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="px-5 py-2.5 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer"
              >
                Skoru Danışan Dosyasına Kaydet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
