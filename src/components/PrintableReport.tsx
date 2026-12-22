import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Pencil, Printer, RotateCcw, Save, X } from 'lucide-react';
import { ClinicSettings, ExerciseItem, ExerciseProgram, Patient } from '../types/clinic';
import { BrandLogo } from './BrandLogo';
import { BodyMap } from './BodyMap';
import { ExerciseVisual } from './ExerciseVisual';
import { PHYSIO_EXERCISES } from '../data/physioExercises';
import {
  buildEditablePdfDocument,
  downloadReportPdf,
  EditablePdfBlock,
  EditablePdfDocument,
} from '../lib/pdfGenerator';

export type ReportMode = 'anamnez_dolu' | 'anamnez_bos' | 'egzersiz_programi' | 'aylik_rapor';

interface PrintableReportProps {
  mode: ReportMode;
  patient?: Patient;
  program?: ExerciseProgram;
  exercises?: ExerciseItem[];
  settings: ClinicSettings;
  onUpdatePatient?: (next: Patient) => Promise<void>;
  onClose: () => void;
}

interface EditableTextProps {
  value: string;
  onChange: (next: string) => void;
  editable: boolean;
  multiline?: boolean;
  className?: string;
  placeholder?: string;
}

const EditableText: React.FC<EditableTextProps> = ({
  value,
  onChange,
  editable,
  multiline = false,
  className = '',
  placeholder = 'Metin girin...',
}) => {
  if (!editable) {
    return <span className={multiline ? `whitespace-pre-line ${className}` : className}>{value}</span>;
  }
  return (
    <span
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-multiline={multiline}
      data-placeholder={placeholder}
      onBlur={(e) => {
        const next = (multiline ? e.currentTarget.innerText : e.currentTarget.textContent) ?? '';
        if (next !== value) onChange(next);
      }}
      onKeyDown={(e) => {
        if (!multiline && e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      title="Düzenlemek için tıklayın"
      className={`cursor-text rounded px-0.5 -mx-0.5 outline-none transition-colors hover:bg-[#3B665B]/10 hover:ring-1 hover:ring-dashed hover:ring-[#3B665B]/40 focus:bg-[#FFFBEB] focus:ring-2 focus:ring-[#3B665B]/50 focus:text-[#1E2422] print:hover:bg-transparent print:ring-0 print:px-0 print:mx-0 ${
        multiline ? 'whitespace-pre-line block' : 'inline-block min-w-[20px]'
      } ${className}`}
    >
      {value}
    </span>
  );
};

export const PrintableReport: React.FC<PrintableReportProps> = ({
  mode,
  patient,
  program,
  exercises,
  settings,
  onUpdatePatient,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [downloadMsg, setDownloadMsg] = useState('');
  const [downloadErr, setDownloadErr] = useState('');
  const [editMode, setEditMode] = useState(true);
  const [makePdfFieldsEditable, setMakePdfFieldsEditable] = useState(true);
  const [savingToPatient, setSavingToPatient] = useState(false);

  const initialDoc = useMemo(
    () => buildEditablePdfDocument({ mode, patient, program, exercises, settings }),
    [mode, patient?.id, program?.id]
  );
  const [docState, setDocState] = useState<EditablePdfDocument>(initialDoc);

  useEffect(() => {
    setDocState(buildEditablePdfDocument({ mode, patient, program, exercises, settings }));
  }, [mode, patient?.id, program?.id]);

  // Isolate print output so window.print() NEVER prints the background admin/portal page
  useEffect(() => {
    const prevTitle = document.title;
    document.body.classList.add('printing-report');
    const titleLabel =
      mode === 'anamnez_bos'
        ? 'Fzt_Hilal_Kaleli_Anamnez_Formu'
        : mode === 'anamnez_dolu'
          ? `${patient?.fullName || 'Danisan'}_Anamnez_Raporu`
          : mode === 'egzersiz_programi'
            ? `${patient?.fullName || 'Danisan'}_Egzersiz_Recetesi`
            : `${patient?.fullName || 'Danisan'}_Gelisim_Raporu`;
    document.title = titleLabel;
    return () => {
      document.body.classList.remove('printing-report');
      document.title = prevTitle;
    };
  }, [mode, patient?.fullName]);

  const updateHeader = (patch: Partial<EditablePdfDocument['header']>) => {
    setDocState((prev) => ({ ...prev, header: { ...prev.header, ...patch } }));
  };

  const updateTitleStrip = (patch: Partial<EditablePdfDocument['titleStrip']>) => {
    setDocState((prev) => ({ ...prev, titleStrip: { ...prev.titleStrip, ...patch } }));
  };

  const updateBlock = (id: string, patch: Partial<EditablePdfBlock>) => {
    setDocState((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  };

  const handleResetEdits = () => {
    setDocState(buildEditablePdfDocument({ mode, patient, program, exercises, settings }));
    setDownloadMsg('Tüm metinler orijinal haline sıfırlandı.');
    window.setTimeout(() => setDownloadMsg(''), 3000);
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setDownloadErr('');
    setDownloadMsg('');
    try {
      const filename = await downloadReportPdf({
        mode,
        patient,
        program,
        exercises,
        settings,
        editableDoc: docState,
        makePdfFieldsEditable,
      });
      setDownloadMsg(`İndirildi: ${filename}`);
      window.setTimeout(() => setDownloadMsg(''), 5000);
    } catch (err: any) {
      setDownloadErr(err?.message || 'PDF oluşturulamadı. Yazdır seçeneğini kullanabilirsiniz.');
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveReportNoteToPatient = async () => {
    if (!patient || !onUpdatePatient) return;
    const reportCard = docState.blocks.find((b) => b.title?.includes('Klinik Değerlendirmesi'));
    const summaryCard = docState.blocks.find((b) => b.title === 'Klinik Değerlendirme Özeti');
    setSavingToPatient(true);
    try {
      await onUpdatePatient({
        ...patient,
        ...(reportCard?.lines ? { clinicianReport: reportCard.lines.join('\n') } : {}),
        ...(summaryCard?.lines ? { quickClinicianNote: summaryCard.lines.join('\n') } : {}),
        lastClinicianTouchAt: new Date().toISOString(),
      });
      setDownloadMsg('Klinik değerlendirme değişiklikleri danışan kaydına da işlendi.');
      window.setTimeout(() => setDownloadMsg(''), 4000);
    } finally {
      setSavingToPatient(false);
    }
  };

  const catalogLookup = useMemo(() => {
    const map = new Map<string, ExerciseItem>();
    for (const ex of PHYSIO_EXERCISES) map.set(ex.id, ex);
    if (Array.isArray(exercises)) {
      for (const ex of exercises) map.set(ex.id, ex);
    }
    return map;
  }, [exercises]);

  const anm = patient?.anamnesis;
  const h = docState.header;
  const secTitle = (idx: number, fallback: string) =>
    docState.blocks.filter((b) => b.type === 'section_title')[idx];

  const canSaveToPatient = Boolean(
    patient && onUpdatePatient && (mode === 'aylik_rapor' || mode === 'egzersiz_programi')
  );

  return createPortal(
    <div
      id="printable-report-root"
      className="fixed inset-0 z-[100] bg-[#1E2422]/75 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 md:p-8"
    >
      {/* Action Bar (hidden when printing) */}
      <div className="no-print max-w-[210mm] mx-auto mb-3 sm:mb-4 bg-[#1E2422] text-white px-4 sm:px-5 py-3 rounded-2xl shadow-lg space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">Fzt. Hilal Kaleli — Düzenlenebilir A4 PDF &amp; Çıktı</div>
            <div className="text-xs text-[#D7E4DF]">
              {editMode
                ? 'A4 üzerindeki herhangi bir yazıya tıklayarak anında düzeltebilir, ardından düzenlenmiş halini PDF indirebilirsiniz.'
                : 'Önizleme modu aktif. Yazıları değiştirmek için "Düzenleme Modu"nu açın.'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                editMode
                  ? 'bg-[#D97706] hover:bg-[#B45309] text-white'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              {editMode ? 'Düzenleme Açık' : 'Düzenleme Modu'}
            </button>
            <button
              type="button"
              onClick={handleResetEdits}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer"
              title="Tüm metinleri orijinal haline döndür"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Sıfırla
            </button>
            {canSaveToPatient && (
              <button
                type="button"
                disabled={savingToPatient}
                onClick={handleSaveReportNoteToPatient}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {savingToPatient ? 'Kaydediliyor...' : 'Danışana Kaydet'}
              </button>
            )}
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A7C6F] hover:bg-[#3B665B] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {downloading
                ? 'Hazırlanıyor...'
                : mode === 'anamnez_bos'
                  ? 'Doldurulabilir PDF İndir'
                  : 'PDF İndir'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Yazdır
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Kapat
            </button>
          </div>
        </div>

        {/* Quick Contact Visibility & Editable PDF Options */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[#CBD5E1] font-semibold mr-1">Üst Bilgide Göster:</span>
            {[
              { key: 'showPhone' as const, label: 'Telefon' },
              { key: 'showEmail' as const, label: 'E-Posta' },
              { key: 'showInstagram' as const, label: 'Instagram' },
              { key: 'showWebsite' as const, label: 'Web' },
            ].map((item) => {
              const active = h[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => updateHeader({ [item.key]: !active })}
                  className={`px-2.5 py-1 rounded-full font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#4A7C6F] text-white'
                      : 'bg-white/10 text-[#94A3B8] line-through'
                  }`}
                >
                  {active ? '✓ ' : ''}{item.label}
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-1.5 text-[#E2E8F0] font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={makePdfFieldsEditable}
              onChange={(e) => setMakePdfFieldsEditable(e.target.checked)}
              className="accent-[#4A7C6F]"
            />
            İndirilen PDF içi tüm yazılar düzenlenebilir olsun
          </label>
        </div>

        {downloadMsg && (
          <div className="text-xs font-semibold text-[#BBF7D0] bg-[#14532D]/60 px-3 py-1.5 rounded-xl">
            ✓ {downloadMsg}
          </div>
        )}
        {downloadErr && (
          <div className="text-xs font-semibold text-[#FECACA] bg-[#7F1D1D]/70 px-3 py-1.5 rounded-xl">
            {downloadErr}
          </div>
        )}
      </div>

      {/* A4 Document Sheet */}
      <div className="printable-sheet max-w-[210mm] mx-auto bg-white shadow-2xl print:shadow-none rounded-2xl print:rounded-none overflow-hidden border border-[#E5E0D8] print:border-0">
        {/* Unified Brand Header */}
        <div className="bg-[#3B665B] text-white px-8 py-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="md" light subtitle="" />
            <div className="min-w-0">
              <div className="font-editorial text-lg font-bold text-white leading-tight">
                <EditableText
                  value={h.clinicianName}
                  onChange={(v) => updateHeader({ clinicianName: v })}
                  editable={editMode}
                />
              </div>
              <div className="text-xs text-[#E4EEEB]">
                <EditableText
                  value={h.clinicianTitle}
                  onChange={(v) => updateHeader({ clinicianTitle: v })}
                  editable={editMode}
                />
              </div>
            </div>
          </div>
          <div className="text-right text-xs text-[#E4EEEB] space-y-0.5">
            {h.showPhone && (
              <div className="font-semibold text-white">
                <EditableText
                  value={h.phone || 'Telefon girin'}
                  onChange={(v) => updateHeader({ phone: v })}
                  editable={editMode}
                />
              </div>
            )}
            {h.showEmail && (
              <div>
                <EditableText
                  value={h.email || 'E-posta girin'}
                  onChange={(v) => updateHeader({ email: v })}
                  editable={editMode}
                />
              </div>
            )}
            {h.showInstagram && (
              <div>
                <EditableText
                  value={h.instagram || '@instagram'}
                  onChange={(v) => updateHeader({ instagram: v })}
                  editable={editMode}
                />
              </div>
            )}
            {h.showWebsite && (
              <div>
                <EditableText
                  value={h.website || 'https://'}
                  onChange={(v) => updateHeader({ website: v })}
                  editable={editMode}
                />
              </div>
            )}
          </div>
        </div>

        {/* Document Title Strip */}
        <div className="bg-[#F3F7F5] border-b border-[#DDE7E2] px-8 py-4 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] uppercase tracking-widest font-semibold text-[#3B665B]">
              <EditableText
                value={h.brandSubtitle}
                onChange={(v) => updateHeader({ brandSubtitle: v })}
                editable={editMode}
              />
            </div>
            <h1 className="font-editorial text-2xl font-bold text-[#1E2422] mt-0.5">
              <EditableText
                value={docState.titleStrip.docTitle}
                onChange={(v) => updateTitleStrip({ docTitle: v })}
                editable={editMode}
              />
            </h1>
          </div>
          <div className="text-right text-xs text-[#5C6763] space-y-0.5">
            <div>
              <EditableText
                value={docState.titleStrip.dateLabel}
                onChange={(v) => updateTitleStrip({ dateLabel: v })}
                editable={editMode}
              />
            </div>
            {docState.titleStrip.patientNameLabel && (
              <div className="font-semibold text-[#1E2422]">
                <EditableText
                  value={docState.titleStrip.patientNameLabel}
                  onChange={(v) => updateTitleStrip({ patientNameLabel: v })}
                  editable={editMode}
                />
              </div>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div className="px-8 py-6 space-y-4 text-sm text-[#1E2422]">
          {mode === 'anamnez_bos' ? (
            <div className="space-y-5 text-xs">
              {docState.blocks.find((b) => b.type === 'info_card') && (
                <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-xl p-4 space-y-1">
                  <div className="font-bold text-[#25423B]">
                    <EditableText
                      value={docState.blocks.find((b) => b.type === 'info_card')?.title || ''}
                      onChange={(v) => {
                        const card = docState.blocks.find((b) => b.type === 'info_card');
                        if (card) updateBlock(card.id, { title: v });
                      }}
                      editable={editMode}
                    />
                  </div>
                  <div className="text-[#3A4340]">
                    <EditableText
                      value={(docState.blocks.find((b) => b.type === 'info_card')?.lines || []).join('\n')}
                      onChange={(v) => {
                        const card = docState.blocks.find((b) => b.type === 'info_card');
                        if (card) updateBlock(card.id, { lines: v.split('\n') });
                      }}
                      editable={editMode}
                      multiline
                    />
                  </div>
                </div>
              )}

              {[
                { idx: 0, fallback: '1. Kişisel Bilgiler & Yaşam Tarzı', lines: ['Ad Soyad', 'WhatsApp / Telefon', 'Doğum Yılı / Cinsiyet', 'Boy / Kilo', 'Meslek / Oturma Süresi', 'Uyku / Sigara'] },
                { idx: 1, fallback: '2. Ana Şikayet & Ağrı Değerlendirmesi', lines: ['Başlıca şikayet ve ağrılı bölgeler', 'İstirahat Ağrı Skoru (0–10)', 'Aktivite Ağrı Skoru (0–10)', 'Artıran / Azaltan durumlar'] },
                { idx: 2, fallback: '3. Güncel MR / Röntgen & Hekim Görüşü', lines: ['MR çekildi mi? / Ne zaman?', 'Röntgen / USG durumu', 'Doktor tanısı ve ameliyat durumu', 'Sakıncalı / yasak hareketler'] },
                { idx: 3, fallback: '4. Tıbbi Geçmiş, Aile Öyküsü & Kırmızı Bayraklar', lines: ['Gece ağrısı / Uyuşma / Güç kaybı / Denge', 'Kronik hastalıklar & düzenli ilaçlar', 'Aile öyküsü / Hamilelik durumu'] },
                { idx: 4, fallback: '5. Ek Bildirmek İstedikleriniz & Onay', lines: ['Ek notlar, hedefler veya sorular', '☐ Paylaştığım sağlık bilgilerinin doğru olduğunu onaylıyorum.'] },
              ].map((sec) => {
                const block = secTitle(sec.idx, sec.fallback);
                return (
                  <section key={sec.idx} className="space-y-2">
                    <h2 className="font-editorial text-base font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1">
                      <EditableText
                        value={block?.text || sec.fallback}
                        onChange={(v) => block && updateBlock(block.id, { text: v })}
                        editable={editMode}
                      />
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {sec.lines.map((lbl, i) => (
                        <div key={i} className="border border-[#CFC7BB] rounded-lg px-3 py-2 bg-[#FAF8F5] text-[#5C6763]">
                          {lbl}
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3.5">
              {/* Visual BodyMap preview on filled anamnesis */}
              {mode === 'anamnez_dolu' && anm && (
                <div className="flex justify-center py-2 bg-[#FAF8F5] border border-[#E5E0D8] rounded-xl">
                  <BodyMap
                    selected={anm.painAreas}
                    intensities={anm.painIntensity}
                    gender={anm.gender}
                    readOnly
                    compact
                  />
                </div>
              )}

              {docState.blocks.map((block) => {
                if (block.type === 'section_title') {
                  return (
                    <h2
                      key={block.id}
                      className="font-editorial text-lg font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1 pt-2"
                    >
                      <EditableText
                        value={block.text || ''}
                        onChange={(v) => updateBlock(block.id, { text: v })}
                        editable={editMode}
                      />
                    </h2>
                  );
                }

                if (block.type === 'paragraph') {
                  return (
                    <p
                      key={block.id}
                      className={`text-[13px] leading-relaxed ${
                        block.danger ? 'text-[#9E3223]' : 'text-[#1E2422]'
                      } ${block.bold ? 'font-bold' : ''}`}
                    >
                      <EditableText
                        value={block.text || ''}
                        onChange={(v) => updateBlock(block.id, { text: v })}
                        editable={editMode}
                        multiline
                      />
                    </p>
                  );
                }

                const toneClass =
                  block.tone === 'sage'
                    ? 'bg-[#EBF2EF] border-[#BFD6CC]'
                    : block.tone === 'danger'
                      ? 'bg-[#FDF4F2] border-[#F2CFC9]'
                      : block.tone === 'white'
                        ? 'bg-white border-[#DDD6CC]'
                        : 'bg-[#FAF8F5] border-[#E5E0D8]';
                const titleClass =
                  block.tone === 'danger'
                    ? 'text-[#9E3223]'
                    : block.tone === 'sage'
                      ? 'text-[#1C352E]'
                      : 'text-[#3B665B]';
                const catEx = block.exerciseId ? catalogLookup.get(block.exerciseId) : undefined;

                return (
                  <div
                    key={block.id}
                    className={`rounded-xl border p-4 space-y-2 print-break-inside-avoid ${toneClass}`}
                  >
                    <div className="flex flex-col sm:flex-row gap-3 items-start">
                      {catEx && (
                        <div className="w-28 h-20 rounded-lg overflow-hidden shrink-0 border border-[#E5E0D8] bg-white">
                          <ExerciseVisual
                            exerciseId={catEx.id}
                            videoUrl={catEx.videoUrl}
                            gifUrl={catEx.gifUrl}
                            svgAnimationType={catEx.svgAnimationType}
                            name={catEx.name}
                            className="w-full h-full"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0 space-y-1.5 w-full">
                        {block.title !== undefined && (
                          <div className={`text-sm font-bold ${titleClass}`}>
                            <EditableText
                              value={block.title}
                              onChange={(v) => updateBlock(block.id, { title: v })}
                              editable={editMode}
                            />
                          </div>
                        )}
                        <div className={`text-xs leading-relaxed ${block.tone === 'danger' ? 'text-[#6B271D]' : 'text-[#2D3633]'}`}>
                          <EditableText
                            value={(block.lines || []).join('\n')}
                            onChange={(v) => updateBlock(block.id, { lines: v.split('\n') })}
                            editable={editMode}
                            multiline
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-8 py-4 border-t border-[#E5E0D8] bg-[#FAF8F5] text-[10.5px] text-[#5C6763] flex flex-wrap items-center justify-between gap-2">
          <div className="flex-1 min-w-0">
            <EditableText
              value={docState.footerNote}
              onChange={(v) => setDocState((prev) => ({ ...prev, footerNote: v }))}
              editable={editMode}
              multiline
            />
          </div>
          <span className="font-bold text-[#3B665B] shrink-0">Sayfa 1</span>
        </div>
      </div>
    </div>,
    document.body
  );
};
