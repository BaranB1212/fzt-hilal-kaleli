import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2, Pencil, Printer, Save, X } from 'lucide-react';
import { ClinicSettings, ExerciseItem, ExerciseProgram, Patient } from '../types/clinic';
import { BrandLogo } from './BrandLogo';
import { BodyMap, describePainAreas } from './BodyMap';
import { ExerciseVisual } from './ExerciseVisual';
import { PHYSIO_EXERCISES } from '../data/physioExercises';
import { formatDateTr } from '../lib/storage';
import { downloadReportPdf } from '../lib/pdfGenerator';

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

const RECENCY_LABELS: Record<string, string> = {
  son_3_ay: 'Son 3 ay içinde (Güncel)',
  '3_6_ay': '3 – 6 ay önce',
  '6_12_ay': '6 – 12 ay önce',
  '1_yildan_eski': '1 yıldan eski',
  cekilmedi: 'Çekilmedi',
};

const SURGERY_LABELS: Record<string, string> = {
  hayir: 'Ameliyat önerilmedi',
  evet_onerildi: 'Doktor ameliyat önerdi',
  ameliyat_oldu: 'Ameliyat geçirdi',
  takip: 'Takip / Konservatif izlem',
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
  const [editing, setEditing] = useState(false);
  const [editReport, setEditReport] = useState(patient?.clinicianReport || '');
  const [editSummary, setEditSummary] = useState(patient?.quickClinicianNote || '');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    setEditReport(patient?.clinicianReport || '');
    setEditSummary(patient?.quickClinicianNote || '');
  }, [patient?.id, patient?.clinicianReport, patient?.quickClinicianNote]);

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
      });
      setDownloadMsg(`İndirildi: ${filename}`);
      window.setTimeout(() => setDownloadMsg(''), 5000);
    } catch (err: any) {
      setDownloadErr(err?.message || 'PDF oluşturulamadı. Yazdır seçeneğini kullanabilirsiniz.');
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveInlineEdit = async () => {
    if (!patient || !onUpdatePatient) return;
    setSavingEdit(true);
    try {
      await onUpdatePatient({
        ...patient,
        clinicianReport: editReport,
        quickClinicianNote: editSummary,
        lastClinicianTouchAt: new Date().toISOString(),
      });
      setEditing(false);
      setDownloadMsg('Rapor içeriği kaydedildi ve önizleme güncellendi.');
      window.setTimeout(() => setDownloadMsg(''), 4000);
    } finally {
      setSavingEdit(false);
    }
  };

  const canEditContent = Boolean(
    patient && onUpdatePatient && (mode === 'aylik_rapor' || mode === 'egzersiz_programi')
  );

  const catalogLookup = useMemo(() => {
    const map = new Map<string, ExerciseItem>();
    for (const ex of PHYSIO_EXERCISES) map.set(ex.id, ex);
    if (Array.isArray(exercises)) {
      for (const ex of exercises) map.set(ex.id, ex);
    }
    return map;
  }, [exercises]);

  const titleMap: Record<ReportMode, string> = {
    anamnez_dolu: 'Fizyoterapi Danışan Anamnez & Değerlendirme Raporu',
    anamnez_bos: 'Fizyoterapi Online Danışan Anamnez Formu',
    egzersiz_programi: program?.title || 'Kişiye Özel Egzersiz Reçetesi',
    aylik_rapor: 'Dönemsel Gelişim & Değerlendirme Raporu',
  };

  const anm = patient?.anamnesis;

  return createPortal(
    <div
      id="printable-report-root"
      className="fixed inset-0 z-[100] bg-[#1E2422]/75 backdrop-blur-sm overflow-y-auto p-3 sm:p-6 md:p-8"
    >
      {/* Action Bar (hidden when printing) */}
      <div className="no-print max-w-[210mm] mx-auto mb-3 sm:mb-4 bg-[#1E2422] text-white px-4 sm:px-5 py-3 rounded-2xl shadow-lg space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-semibold">Fzt. Hilal Kaleli — Standart A4 PDF &amp; Çıktı</div>
            <div className="text-xs text-[#D7E4DF]">
              {mode === 'anamnez_bos'
                ? 'Danışanın bilgisayardan veya telefondan doğrudan yazıp işaretleyebileceği doldurulabilir PDF olarak indirilir.'
                : 'Tek tıkla temiz PDF indirin veya yalnızca bu belgeyi yazdırın.'}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canEditContent && (
              <button
                type="button"
                onClick={() => setEditing((e) => !e)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                {editing ? 'Düzenlemeyi Kapat' : 'İçeriği Düzenle'}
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Yazdır
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Kapat
            </button>
          </div>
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

      {/* Inline Report Content Editor (hidden when printing) */}
      {editing && canEditContent && (
        <div className="no-print max-w-[210mm] mx-auto mb-4 bg-white rounded-2xl border border-[#3B665B]/40 shadow-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-lg font-bold text-[#1E2422]">
              Rapor İçeriğini Düzenle ({patient?.fullName})
            </h3>
            <span className="text-[11px] text-[#5C6763]">Değişiklikler anında PDF ve önizlemeye yansır</span>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-[#3B665B]">
              Fzt. Hilal Kaleli Klinik Değerlendirmesi (Uzun Metin)
            </label>
            <textarea
              rows={6}
              value={editReport}
              onChange={(e) => setEditReport(e.target.value)}
              placeholder="Danışana özel klinik değerlendirme, yol haritası ve önerilerinizi buraya yazabilirsiniz..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm text-[#1E2422] focus:outline-none focus:border-[#3B665B]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-bold text-[#3B665B]">
              Kısa Klinik Değerlendirme Özeti
            </label>
            <textarea
              rows={2}
              value={editSummary}
              onChange={(e) => setEditSummary(e.target.value)}
              placeholder="Kısa özet / takip notu..."
              className="w-full px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm text-[#1E2422] focus:outline-none focus:border-[#3B665B]"
            />
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#DDD6CC] text-xs font-semibold text-[#5C6763] cursor-pointer"
            >
              İptal
            </button>
            <button
              type="button"
              disabled={savingEdit}
              onClick={handleSaveInlineEdit}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {savingEdit ? 'Kaydediliyor...' : 'Kaydet & Güncelle'}
            </button>
          </div>
        </div>
      )}

      {/* A4 Document Sheet */}
      <div className="printable-sheet max-w-[210mm] mx-auto bg-white shadow-2xl print:shadow-none rounded-2xl print:rounded-none overflow-hidden border border-[#E5E0D8] print:border-0">
        {/* Unified Brand Header */}
        <div className="bg-[#3B665B] text-white px-8 py-6 flex items-center justify-between gap-4">
          <BrandLogo
            size="md"
            light
            subtitle={settings.clinicianTitle}
          />
          <div className="text-right text-xs text-[#E4EEEB] space-y-0.5">
            <div className="font-semibold text-white">{settings.phone}</div>
            <div>{settings.email}</div>
            {settings.instagram && <div>Instagram: {settings.instagram}</div>}
          </div>
        </div>

        {/* Document Title Strip */}
        <div className="bg-[#F3F7F5] border-b border-[#DDE7E2] px-8 py-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] uppercase tracking-widest font-semibold text-[#3B665B]">
              {settings.brandSubtitle}
            </div>
            <h1 className="font-editorial text-2xl font-bold text-[#1E2422] mt-0.5">
              {titleMap[mode]}
            </h1>
          </div>
          <div className="text-right text-xs text-[#5C6763]">
            <div>Tarih: <strong className="text-[#1E2422]">{formatDateTr(new Date().toISOString())}</strong></div>
            {patient && (
              <div>Danışan: <strong className="text-[#1E2422]">{patient.fullName}</strong></div>
            )}
          </div>
        </div>

        {/* Body Content */}
        <div className="px-8 py-6 space-y-6 text-sm text-[#1E2422]">
          {/* Patient Info Strip */}
          {patient && mode !== 'anamnez_bos' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FAF8F5] border border-[#E5E0D8] rounded-xl p-4">
              <div>
                <div className="text-[10px] uppercase text-[#5C6763] font-semibold">Ad Soyad</div>
                <div className="font-semibold">{patient.fullName}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[#5C6763] font-semibold">Telefon</div>
                <div className="font-medium">{patient.phone || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[#5C6763] font-semibold">Boy / Kilo / BKİ</div>
                <div className="font-medium">
                  {anm ? `${anm.heightCm} cm / ${anm.weightKg} kg (${anm.bmi})` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase text-[#5C6763] font-semibold">Doğum Yılı / Meslek</div>
                <div className="font-medium">
                  {anm ? `${anm.birthYear || '—'} • ${anm.occupation || '—'}` : '—'}
                </div>
              </div>
            </div>
          )}

          {/* ================= MODE 1: DOLDURULMUŞ ANAMNEZ ================= */}
          {mode === 'anamnez_dolu' && anm && (
            <div className="space-y-5">
              <section className="print-break-inside-avoid">
                <h2 className="font-editorial text-lg font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1 mb-3">
                  1. Ana Şikayet, Ağrı Skoru ve Bölge Haritası
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="md:col-span-2 space-y-2">
                    <p><strong>Ana Şikayet:</strong> {anm.chiefComplaint || '—'}</p>
                    <p><strong>Süre:</strong> {anm.symptomDuration || '—'}</p>
                    <p>
                      <strong>VAS Ağrı Skoru:</strong> İstirahatte <strong>{anm.vasPainRest}/10</strong> • Aktivitede{' '}
                      <strong>{anm.vasPainActivity}/10</strong>
                    </p>
                    <p><strong>Ağrı Karakteri:</strong> {anm.painCharacter.join(', ') || '—'}</p>
                    <p><strong>Artıran Durumlar:</strong> {anm.aggravatingFactors || '—'}</p>
                    <p><strong>Azaltan Durumlar:</strong> {anm.relievingFactors || '—'}</p>
                    <p><strong>Ağrılı Bölgeler:</strong> {describePainAreas(anm.painAreas, anm.painIntensity) || (anm.noPainDeclared ? 'Ağrı bildirilmedi' : '—')}</p>
                  </div>
                  <div className="flex justify-center">
                    <BodyMap selected={anm.painAreas} intensities={anm.painIntensity} gender={anm.gender} readOnly compact />
                  </div>
                </div>
              </section>

              <section className="print-break-inside-avoid">
                <h2 className="font-editorial text-lg font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1 mb-3">
                  2. Görüntüleme (MR / Röntgen) &amp; Hekim Görüşü
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#FAF8F5] p-4 rounded-xl border border-[#E5E0D8]">
                  <div>
                    <div className="text-xs font-bold text-[#3B665B]">MR Görüntüleme</div>
                    <div>Durum: {anm.imaging.hasMR ? 'Mevcut' : 'Yok'} ({RECENCY_LABELS[anm.imaging.mrRecency]})</div>
                    {anm.imaging.mrDate && <div>Çekim Tarihi: {anm.imaging.mrDate}</div>}
                    {anm.imaging.mrRegion && <div>Bölge: {anm.imaging.mrRegion}</div>}
                    {anm.imaging.mrSummary && <div className="mt-1 text-xs text-[#4A5551]">{anm.imaging.mrSummary}</div>}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#3B665B]">Röntgen / Diğer</div>
                    <div>Röntgen: {anm.imaging.hasXray ? 'Mevcut' : 'Yok'} ({RECENCY_LABELS[anm.imaging.xrayRecency]})</div>
                    {anm.imaging.xrayDate && <div>Çekim Tarihi: {anm.imaging.xrayDate}</div>}
                    {anm.imaging.xraySummary && <div className="mt-1 text-xs text-[#4A5551]">{anm.imaging.xraySummary}</div>}
                  </div>
                </div>
                <div className="mt-3 space-y-1.5">
                  <p><strong>Doktor Tanısı:</strong> {anm.doctorDiagnosis || '—'}</p>
                  <p><strong>Ameliyat Durumu:</strong> {SURGERY_LABELS[anm.surgeryRecommended]} {anm.surgeryDetails ? `— ${anm.surgeryDetails}` : ''}</p>
                  <p className="text-[#9E3223]">
                    <strong>Doktorun Sakıncalı / Yasak Gördüğü Durumlar:</strong> {anm.doctorRestrictions || 'Belirtilmedi'}
                  </p>
                  <p><strong>Doktorun Önerdiği Aktiviteler:</strong> {anm.doctorRecommendedActivities || '—'}</p>
                </div>
              </section>

              <section className="print-break-inside-avoid">
                <h2 className="font-editorial text-lg font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1 mb-3">
                  3. Tıbbi Geçmiş, Aile Öyküsü ve Kırmızı Bayraklar
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <p><strong>Kronik Hastalıklar:</strong> {anm.chronicDiseases.join(', ') || 'Yok'}</p>
                  <p><strong>Geçirilmiş Ameliyatlar:</strong> {anm.pastSurgeries || 'Yok'}</p>
                  <p><strong>Düzenli İlaçlar:</strong> {anm.medications || 'Yok'}</p>
                  <p><strong>Aile Öyküsü:</strong> {anm.familyHistory || 'Yok'}</p>
                  <p><strong>Günlük Oturma:</strong> {anm.dailySittingHours} saat • <strong>Uyku:</strong> {anm.sleepQuality}</p>
                  <p><strong>Önceki Fizyoterapi:</strong> {anm.previousPhysio || 'Yok'}</p>
                </div>
              </section>

              {anm.pregnancy.isApplicable && (
                <section className="print-break-inside-avoid bg-[#FDF8F4] border border-[#EEDACA] rounded-xl p-4">
                  <h2 className="font-editorial text-lg font-bold text-[#8A4F2B] mb-2">
                    Hamilelik / Doğum Sonrası Değerlendirmesi
                  </h2>
                  <p>
                    <strong>Durum:</strong> {anm.pregnancy.status === 'hamile' ? `${anm.pregnancy.gestationalWeek}. Gebelik Haftası` : `Doğum Sonrası (${anm.pregnancy.postpartumMonths} ay)`} •{' '}
                    <strong>Hekim Egzersiz Onayı:</strong> {anm.pregnancy.doctorApproval.toUpperCase()}
                  </p>
                  {anm.pregnancy.pregnancyNotes && <p className="mt-1">{anm.pregnancy.pregnancyNotes}</p>}
                </section>
              )}

              {anm.additionalNotes && (
                <section className="print-break-inside-avoid">
                  <h2 className="font-editorial text-lg font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1 mb-2">
                    4. Danışanın Ek Notları
                  </h2>
                  <p className="bg-[#FAF8F5] p-3.5 rounded-xl border border-[#E5E0D8]">{anm.additionalNotes}</p>
                </section>
              )}
            </div>
          )}

          {/* ================= MODE 2: BOŞ ANAMNEZ FORMU (DANIŞANA GÖNDERMELİK) ================= */}
          {mode === 'anamnez_bos' && (
            <div className="space-y-5 text-xs">
              <p className="text-[#4A5551] bg-[#FAF8F5] p-3.5 rounded-xl border border-[#E5E0D8]">
                Merhaba, size en güvenli ve etkili fizyoterapi / egzersiz programını hazırlayabilmem için lütfen aşağıdaki bilgileri eksiksiz doldurunuz.
              </p>

              <section className="space-y-2">
                <h2 className="font-editorial text-base font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1">
                  1. Kişisel Bilgiler &amp; Yaşam Tarzı
                </h2>
                <div className="grid grid-cols-2 gap-3">
                  <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">Ad Soyad:</div>
                  <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">Doğum Yılı / Cinsiyet:</div>
                  <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">Boy (cm) / Kilo (kg):</div>
                  <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">Meslek / Günlük Oturma Süresi:</div>
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-base font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1">
                  2. Ana Şikayet &amp; Ağrı Değerlendirmesi
                </h2>
                <div className="border border-[#DDD6CC] rounded-lg h-14 p-2 text-[#8A9490]">
                  Başlıca şikayetiniz, ne zaman başladığı ve günlük yaşamınızı nasıl etkilediği:
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>İstirahat Ağrı Skoru (0–10): ____ / 10</div>
                  <div>Aktivite Ağrı Skoru (0–10): ____ / 10</div>
                  <div>Ağrıyı Artıran Hareketler: ______________________</div>
                  <div>Ağrıyı Azaltan Durumlar: _______________________</div>
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-base font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1">
                  3. Güncel MR / Röntgen &amp; Doktor Görüşü
                </h2>
                <div className="space-y-1.5">
                  <div>
                    <strong>MR Çekildi mi?</strong> [ ] Evet &nbsp; [ ] Hayır &nbsp;|&nbsp;
                    <strong>Ne zaman?</strong> [ ] Son 3 ay &nbsp; [ ] 3–6 ay &nbsp; [ ] 6–12 ay &nbsp; [ ] 1+ yıl
                  </div>
                  <div>
                    <strong>Röntgen Çekildi mi?</strong> [ ] Evet &nbsp; [ ] Hayır &nbsp;|&nbsp;
                    <strong>Tarih:</strong> ____ / ____ / ______
                  </div>
                  <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">Doktor Tanısı &amp; Rapor Özeti:</div>
                  <div>
                    <strong>Ameliyat Durumu:</strong> [ ] Önerilmedi &nbsp; [ ] Önerildi &nbsp; [ ] Ameliyat oldum &nbsp; [ ] Takip
                  </div>
                  <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">
                    Doktorun Yasakladığı / Sakıncalı Gördüğü Hareketler:
                  </div>
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-base font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1">
                  4. Tıbbi Geçmiş, Aile Öyküsü &amp; Kırmızı Bayraklar
                </h2>
                <div className="grid grid-cols-2 gap-2">
                  <div>[ ] Gece uyandıran şiddetli ağrı</div>
                  <div>[ ] Kol/bacakta uyuşma veya karıncalanma</div>
                  <div>[ ] Ani güç kaybı / ayak düşmesi</div>
                  <div>[ ] Denge kaybı / baş dönmesi</div>
                </div>
                <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">Kronik Hastalıklar &amp; Düzenli İlaçlar:</div>
                <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">Aile Öyküsü (fıtık, romatizma, osteoporoz vb.):</div>
                <div className="border-b border-dashed border-[#C7C0B5] pb-1.5">Hamilelik / Doğum Sonrası Varsa (Hafta &amp; Hekim Onayı):</div>
              </section>

              <section className="space-y-2">
                <h2 className="font-editorial text-base font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1">
                  5. Ek Olarak Bildirmek İstedikleriniz
                </h2>
                <div className="border border-[#DDD6CC] rounded-lg h-16 p-2 text-[#8A9490]">
                  Eklemek istediğiniz notlar, hedefleriniz veya sorularınız:
                </div>
              </section>
            </div>
          )}

          {/* ================= MODE 3: KİŞİYE ÖZEL EGZERSİZ REÇETESİ ================= */}
          {mode === 'egzersiz_programi' && program && (
            <div className="space-y-5">
              {patient?.clinicianReport && (
                <div className="print-break-inside-avoid bg-[#FAF8F5] border border-[#DDE7E2] rounded-xl p-5 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#3B665B]">
                    Fizyoterapist Değerlendirmesi &amp; Kişiye Özel Yol Haritası
                  </div>
                  <div className="text-xs text-[#1E2422] leading-relaxed whitespace-pre-line">
                    {patient.clinicianReport}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-xl p-4">
                  <div className="text-xs font-bold uppercase text-[#3B665B] mb-1">Program Fazı &amp; Genel Notlar</div>
                  <div className="font-semibold text-[#1E2422] mb-1">{program.phase} ({program.validWeeks} Hafta)</div>
                  <p className="text-xs text-[#4A5551]">{program.generalNotes}</p>
                </div>
                <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-xl p-4">
                  <div className="text-xs font-bold uppercase text-[#9E3223] mb-1">Önemli Uyarılar &amp; Kısıtlar</div>
                  <p className="text-xs text-[#6E261C]">{program.warnings || 'Hareketler ağrısız aralıkta yapılmalıdır.'}</p>
                </div>
              </div>

              <div className="space-y-3">
                {program.exercises.map((ex, idx) => {
                  const catEx = ex.exerciseId ? catalogLookup.get(ex.exerciseId) : undefined;
                  const resolvedName = ex.exerciseName || catEx?.name || `Egzersiz ${idx + 1}`;
                  const resolvedRegion = ex.region || catEx?.region || '';
                  const resolvedVideoUrl = ex.videoUrl || catEx?.videoUrl;
                  const resolvedGifUrl =
                    (ex.gifUrl && !ex.gifUrl.includes('cdn.jsdelivr.net') ? ex.gifUrl : undefined) ||
                    catEx?.gifUrl;
                  const resolvedPhotoFrames =
                    ex.photoFrames && ex.photoFrames.length > 0 ? ex.photoFrames : catEx?.photoFrames;
                  const blockLabel =
                    ex.block === 'isinma' ? 'Isınma' : ex.block === 'soguma' ? 'Soğuma' : 'Ana Egzersiz';
                  const hasEnglish = (txt: string) =>
                    /\b(stand|sit|lie|place|hold|keep|lower|raise|push|pull|bend|extend|return|starting|position|shoulder|knees|feet|hands|arms|back|chest|repeat|slowly|inhale|exhale)\b/i.test(
                      txt
                    );
                  const resolvedInstructions =
                    ex.instructions && ex.instructions.length > 0 && !hasEnglish(ex.instructions.join(' '))
                      ? ex.instructions
                      : catEx?.instructions || ex.instructions || [];
                  const resolvedCautions =
                    ex.cautions && !hasEnglish(ex.cautions) ? ex.cautions : catEx?.cautions || ex.cautions || '';
                  const resolvedClinicianNote =
                    ex.customNote && !hasEnglish(ex.customNote)
                      ? ex.customNote
                      : catEx?.clinicianNote || ex.customNote || '';
                  return (
                  <div
                    key={ex.id}
                    className="print-break-inside-avoid flex flex-col sm:flex-row gap-4 border border-[#E5E0D8] rounded-xl p-4 bg-white"
                  >
                    <ExerciseVisual
                      exerciseId={ex.exerciseId}
                      videoUrl={resolvedVideoUrl}
                      gifUrl={resolvedGifUrl}
                      photoFrames={resolvedPhotoFrames}
                      svgAnimationType={ex.svgAnimationType || catEx?.svgAnimationType}
                      name={resolvedName}
                      className="w-32 h-32 rounded-xl border border-[#EAE5DC] bg-[#FAF8F5] shrink-0"
                    />
                    <div className="flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-bold text-base text-[#1E2422]">
                          {idx + 1}. {resolvedName}
                        </h3>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FAF8F5] border border-[#DDE7E2] text-[#25423B] font-semibold">
                            {blockLabel}
                          </span>
                          {resolvedRegion && (
                            <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#EBF2EF] text-[#3B665B] font-semibold">
                              {resolvedRegion}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-3 text-xs font-semibold text-[#3B665B]">
                        <span>Set: {ex.sets}</span>
                        <span>• Tekrar: {ex.reps}</span>
                        {ex.holdSeconds && <span>• Tutma: {ex.holdSeconds}</span>}
                        {ex.restSeconds && <span>• Dinlenme: {ex.restSeconds}</span>}
                        {ex.tempo && <span>• Tempo: {ex.tempo}</span>}
                        {ex.rpe && <span>• {ex.rpe}</span>}
                        <span>• Sıklık: {ex.frequency}</span>
                        {ex.daysOfWeek && ex.daysOfWeek.length > 0 && (
                          <span>• Günler: {ex.daysOfWeek.join(', ')}</span>
                        )}
                      </div>
                      {resolvedInstructions.length > 0 && (
                        <ol className="list-decimal list-inside text-[11px] text-[#384742] space-y-0.5 pt-1">
                          {resolvedInstructions.map((st, sIdx) => (
                            <li key={sIdx}>{st}</li>
                          ))}
                        </ol>
                      )}
                      {resolvedCautions && (
                        <p className="text-[11px] text-[#8E2A1D] bg-[#FDF4F2] p-2 rounded-lg border border-[#F2CFC9]">
                          <strong>Dikkat Edilmesi Gerekenler:</strong> {resolvedCautions}
                        </p>
                      )}
                      {resolvedClinicianNote && (
                        <p className="text-xs text-[#25423B] bg-[#F3F7F5] p-2.5 rounded-lg border border-[#DDE7E2]">
                          <strong>Fzt. Hilal Kaleli Notu:</strong> {resolvedClinicianNote}
                        </p>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ================= MODE 4: AYLIK DEĞERLENDİRME & GELİŞİM RAPORU ================= */}
          {mode === 'aylik_rapor' && patient && (
            <div className="space-y-5">
              {patient.clinicianReport && (
                <div className="print-break-inside-avoid bg-[#FAF8F5] border border-[#DDE7E2] rounded-xl p-5 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#3B665B]">
                    Fzt. Hilal Kaleli Klinik Değerlendirmesi
                  </div>
                  <div className="text-xs text-[#1E2422] leading-relaxed whitespace-pre-line">
                    {patient.clinicianReport}
                  </div>
                </div>
              )}
              <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-xl p-4">
                <div className="text-xs font-bold uppercase text-[#3B665B] mb-1">Klinik Değerlendirme Özeti</div>
                <p className="text-sm text-[#1E2422]">{patient.quickClinicianNote || 'Genel takip notu girilmedi.'}</p>
              </div>

              {/* Son 30 Gün Egzersiz Takibi Özeti */}
              {(() => {
                const cutoff30 = Date.now() - 30 * 86400000;
                const recent = (patient.workoutLogs || []).filter(
                  (w) => new Date(w.completedAt).getTime() >= cutoff30
                );
                const totalMin = recent.reduce((a, w) => a + (w.durationMinutes || 0), 0);
                const pains = recent
                  .map((w) => w.overallPainAfter)
                  .filter((v): v is number => typeof v === 'number');
                const avgPain = pains.length
                  ? (pains.reduce((a, b) => a + b, 0) / pains.length).toFixed(1)
                  : '—';
                return (
                  <section className="print-break-inside-avoid">
                    <h2 className="font-editorial text-lg font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1 mb-3">
                      Son 30 Gün Egzersiz Takibi ({recent.length} Seans)
                    </h2>
                    {recent.length === 0 ? (
                      <p className="text-xs text-[#5C6763]">Son 30 günde kayıtlı egzersiz seansı bulunmuyor.</p>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-xs font-semibold text-[#1E2422] bg-[#FAF8F5] border border-[#E5E0D8] rounded-lg px-3 py-2">
                          Toplam Süre: <strong>{totalMin} dk</strong> • Ortalama Seans Sonrası Ağrı: <strong>{avgPain}/10</strong>
                        </div>
                        <div className="space-y-1.5">
                          {recent.slice(0, 10).map((w) => {
                            const done = w.items.filter((i) => i.status === 'yaptim').length;
                            const hard = w.items.filter((i) => i.status === 'zorlandim').length;
                            const skip = w.items.filter((i) => i.status === 'yapamadim').length;
                            return (
                              <div key={w.id} className="flex flex-wrap items-center justify-between gap-2 text-xs border border-[#EAE5DC] rounded-lg px-3 py-1.5">
                                <span className="font-semibold text-[#3B665B]">{formatDateTr(w.completedAt)} — {w.durationMinutes} dk</span>
                                <span className="text-[#4A5551]">
                                  Yaptı: {done} • Zorlandı: {hard} • Yapamadı: {skip}
                                  {typeof w.overallPainAfter === 'number' ? ` • Ağrı: ${w.overallPainAfter}/10` : ''}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })()}

              {/* Klinik Ölçek Skorları */}
              {patient.scaleResults && patient.scaleResults.length > 0 && (
                <section className="print-break-inside-avoid">
                  <h2 className="font-editorial text-lg font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1 mb-3">
                    Klinik Ölçek Skorları ({patient.scaleResults.length} Kayıt)
                  </h2>
                  <div className="space-y-1.5">
                    {patient.scaleResults.map((sc) => (
                      <div key={sc.id} className="flex items-center justify-between text-xs border border-[#EAE5DC] rounded-lg px-3 py-2">
                        <span className="font-semibold text-[#1E2422]">{formatDateTr(sc.date)} — {sc.scaleName}</span>
                        <span className="font-bold text-[#3B665B]">%{sc.scorePercent} ({sc.severityLabel})</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section>
                <h2 className="font-editorial text-lg font-bold text-[#3B665B] border-b border-[#DDE7E2] pb-1 mb-3">
                  Haftalık / Aylık Kontrol Geçmişi ({patient.followUps.length} Kayıt)
                </h2>
                {patient.followUps.length === 0 ? (
                  <p className="text-xs text-[#5C6763]">Henüz takip kaydı bulunmuyor.</p>
                ) : (
                  <div className="space-y-3">
                    {patient.followUps.map((fu) => (
                      <div key={fu.id} className="print-break-inside-avoid border border-[#E5E0D8] rounded-xl p-3.5">
                        <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                          <span className="text-[#3B665B]">
                            {formatDateTr(fu.date)} — {fu.type === 'aylik' ? 'Aylık Değerlendirme' : 'Haftalık Kontrol'}
                          </span>
                          <span>
                            Ağrı: <strong>{fu.vasPainCurrent}/10</strong> • Uyum: <strong>%{fu.adherencePercent}</strong>
                          </span>
                        </div>
                        {fu.patientFeedback && <p className="text-xs mb-1"><strong>Danışan Geri Bildirimi:</strong> {fu.patientFeedback}</p>}
                        {fu.clinicianEvaluation && (
                          <p className="text-xs text-[#3B665B]"><strong>Fzt. Hilal Kaleli Değerlendirmesi:</strong> {fu.clinicianEvaluation}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {/* Unified Brand Footer */}
        <div className="border-t border-[#E5E0D8] bg-[#FAF8F5] px-8 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-[#5C6763]">
          <p className="max-w-xl">{settings.footerNote}</p>
          <div className="font-editorial font-bold text-sm text-[#3B665B] shrink-0">
            {settings.clinicianName}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
