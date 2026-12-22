import type { PDFDocument, PDFFont, PDFPage, RGB } from 'pdf-lib';
import { ClinicSettings, ExerciseItem, ExerciseProgram, Patient } from '../types/clinic';
import { describePainAreas } from '../components/BodyMap';
import { PHYSIO_EXERCISES } from '../data/physioExercises';
import { formatDateTr } from './storage';

export type PdfReportMode = 'anamnez_dolu' | 'anamnez_bos' | 'egzersiz_programi' | 'aylik_rapor';

export interface EditablePdfHeader {
  clinicianName: string;
  clinicianTitle: string;
  brandSubtitle: string;
  phone: string;
  email: string;
  instagram: string;
  website: string;
  showPhone: boolean;
  showEmail: boolean;
  showInstagram: boolean;
  showWebsite: boolean;
}

export interface EditablePdfTitleStrip {
  docTitle: string;
  dateLabel: string;
  patientNameLabel: string;
}

export type EditablePdfBlockTone = 'default' | 'sage' | 'danger' | 'white';

export interface EditablePdfBlock {
  id: string;
  type: 'section_title' | 'paragraph' | 'info_card';
  title?: string;
  text?: string;
  lines?: string[];
  tone?: EditablePdfBlockTone;
  bold?: boolean;
  danger?: boolean;
  exerciseId?: string;
}

export interface EditablePdfDocument {
  mode: PdfReportMode;
  header: EditablePdfHeader;
  titleStrip: EditablePdfTitleStrip;
  footerNote: string;
  blocks: EditablePdfBlock[];
}

const A4_W = 595.28;
const A4_H = 841.89;
const MARGIN = 36;
const CONTENT_W = A4_W - MARGIN * 2;
const HEADER_H = 74;
const FOOTER_H = 38;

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

let cachedRegularBytes: ArrayBuffer | null = null;
let cachedBoldBytes: ArrayBuffer | null = null;

async function loadFontBytes(): Promise<{ regular: ArrayBuffer; bold: ArrayBuffer }> {
  if (!cachedRegularBytes || !cachedBoldBytes) {
    const [r1, r2] = await Promise.all([
      fetch('/fonts/NotoSans-Regular.ttf'),
      fetch('/fonts/NotoSans-Bold.ttf'),
    ]);
    if (!r1.ok || !r2.ok) {
      throw new Error('Türkçe PDF yazı tipleri yüklenemedi.');
    }
    cachedRegularBytes = await r1.arrayBuffer();
    cachedBoldBytes = await r2.arrayBuffer();
  }
  return { regular: cachedRegularBytes, bold: cachedBoldBytes };
}

function sanitizeFilename(input: string): string {
  return input
    .replace(/ğ/g, 'g').replace(/Ğ/g, 'G')
    .replace(/ş/g, 's').replace(/Ş/g, 'S')
    .replace(/ı/g, 'i').replace(/İ/g, 'I')
    .replace(/ö/g, 'o').replace(/Ö/g, 'O')
    .replace(/ü/g, 'u').replace(/Ü/g, 'U')
    .replace(/ç/g, 'c').replace(/Ç/g, 'C')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const safe = (text || '').replace(/\r/g, '');
  const paragraphs = safe.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      lines.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        if (font.widthOfTextAtSize(word, size) > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, size) <= maxWidth) {
              chunk += ch;
            } else {
              if (chunk) lines.push(chunk);
              chunk = ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export function buildEditablePdfDocument(opts: {
  mode: PdfReportMode;
  patient?: Patient;
  program?: ExerciseProgram;
  exercises?: ExerciseItem[];
  settings: ClinicSettings;
}): EditablePdfDocument {
  const { mode, patient, program, exercises, settings } = opts;
  const titleMap: Record<PdfReportMode, string> = {
    anamnez_dolu: 'Fizyoterapi Danışan Anamnez & Değerlendirme Raporu',
    anamnez_bos: 'Fizyoterapi Online Danışan Anamnez Formu',
    egzersiz_programi: program?.title || 'Kişiye Özel Egzersiz Reçetesi',
    aylik_rapor: 'Dönemsel Gelişim & Değerlendirme Raporu',
  };

  const blocks: EditablePdfBlock[] = [];
  let seq = 0;
  const nextId = (prefix: string) => `${prefix}_${++seq}`;

  if (mode === 'anamnez_bos') {
    blocks.push({
      id: nextId('card'),
      type: 'info_card',
      tone: 'sage',
      title: 'Doldurulabilir Dijital Anamnez Formu',
      lines: [
        'Merhaba, size en güvenli ve etkili fizyoterapi / egzersiz programını hazırlayabilmem için lütfen aşağıdaki kutucukları doğrudan bilgisayar, tablet veya telefonunuzdan doldurarak bana geri gönderiniz.',
      ],
    });
    blocks.push({ id: nextId('sec'), type: 'section_title', text: '1. Kişisel Bilgiler & Yaşam Tarzı' });
    blocks.push({ id: nextId('sec'), type: 'section_title', text: '2. Ana Şikayet & Ağrı Değerlendirmesi' });
    blocks.push({ id: nextId('sec'), type: 'section_title', text: '3. Güncel MR / Röntgen & Hekim Görüşü' });
    blocks.push({ id: nextId('sec'), type: 'section_title', text: '4. Tıbbi Geçmiş, Aile Öyküsü & Kırmızı Bayraklar' });
    blocks.push({ id: nextId('sec'), type: 'section_title', text: '5. Ek Bildirmek İstedikleriniz & Onay' });
  } else if (mode === 'anamnez_dolu' && patient) {
    const anm = patient.anamnesis;
    if (!anm) {
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        text: 'Bu danışana ait doldurulmuş anamnez formu henüz bulunmuyor.',
      });
    } else {
      blocks.push({
        id: nextId('card'),
        type: 'info_card',
        tone: 'default',
        title: 'Danışan Özeti',
        lines: [
          `Ad Soyad: ${patient.fullName}   |   Telefon: ${patient.phone || '—'}`,
          `Boy / Kilo / BKİ: ${anm.heightCm} cm / ${anm.weightKg} kg (BKİ: ${anm.bmi})   |   Doğum Yılı: ${anm.birthYear || '—'}   |   Meslek: ${anm.occupation || '—'}`,
        ],
      });
      blocks.push({ id: nextId('sec'), type: 'section_title', text: '1. Ana Şikayet, Ağrı Skoru ve Bölge Haritası' });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Ana Şikayet: ${anm.chiefComplaint || '—'}` });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Süre: ${anm.symptomDuration || '—'}` });
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        bold: true,
        text: `VAS Ağrı Skoru: İstirahatte ${anm.vasPainRest}/10  •  Aktivitede ${anm.vasPainActivity}/10`,
      });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Ağrı Karakteri: ${anm.painCharacter?.join(', ') || '—'}` });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Artıran Durumlar: ${anm.aggravatingFactors || '—'}` });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Azaltan Durumlar: ${anm.relievingFactors || '—'}` });
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        text: `Ağrılı Bölgeler: ${describePainAreas(anm.painAreas || [], anm.painIntensity) || (anm.noPainDeclared ? 'Ağrı bildirilmedi' : '—')}`,
      });

      blocks.push({ id: nextId('sec'), type: 'section_title', text: '2. Görüntüleme (MR / Röntgen) & Hekim Görüşü' });
      blocks.push({
        id: nextId('card'),
        type: 'info_card',
        tone: 'default',
        title: 'Görüntüleme Özeti',
        lines: [
          `MR: ${anm.imaging.hasMR ? 'Mevcut' : 'Yok'} (${RECENCY_LABELS[anm.imaging.mrRecency] || anm.imaging.mrRecency})${anm.imaging.mrDate ? ` • Tarih: ${anm.imaging.mrDate}` : ''}${anm.imaging.mrRegion ? ` • Bölge: ${anm.imaging.mrRegion}` : ''}`,
          ...(anm.imaging.mrSummary ? [`MR Özeti: ${anm.imaging.mrSummary}`] : []),
          `Röntgen: ${anm.imaging.hasXray ? 'Mevcut' : 'Yok'} (${RECENCY_LABELS[anm.imaging.xrayRecency] || anm.imaging.xrayRecency})${anm.imaging.xrayDate ? ` • Tarih: ${anm.imaging.xrayDate}` : ''}`,
          ...(anm.imaging.xraySummary ? [`Röntgen Özeti: ${anm.imaging.xraySummary}`] : []),
        ],
      });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Doktor Tanısı: ${anm.doctorDiagnosis || '—'}` });
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        text: `Ameliyat Durumu: ${SURGERY_LABELS[anm.surgeryRecommended] || anm.surgeryRecommended}${anm.surgeryDetails ? ` — ${anm.surgeryDetails}` : ''}`,
      });
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        bold: true,
        danger: true,
        text: `Doktorun Sakıncalı / Yasak Gördüğü Durumlar: ${anm.doctorRestrictions || 'Belirtilmedi'}`,
      });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Doktorun Önerdiği Aktiviteler: ${anm.doctorRecommendedActivities || '—'}` });

      blocks.push({ id: nextId('sec'), type: 'section_title', text: '3. Tıbbi Geçmiş, Aile Öyküsü ve Yaşam Tarzı' });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Kronik Hastalıklar: ${anm.chronicDiseases?.join(', ') || 'Yok'}` });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Geçirilmiş Ameliyatlar: ${anm.pastSurgeries || 'Yok'}` });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Düzenli İlaçlar: ${anm.medications || 'Yok'}` });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Alerjiler: ${anm.allergies || 'Yok'}` });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Aile Öyküsü: ${anm.familyHistory || 'Yok'}` });
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        text: `Günlük Oturma: ${anm.dailySittingHours} saat  •  Uyku: ${anm.sleepQuality}`,
      });
      blocks.push({ id: nextId('p'), type: 'paragraph', text: `Önceki Fizyoterapi: ${anm.previousPhysio || 'Yok'}` });

      if (anm.pregnancy?.isApplicable) {
        blocks.push({
          id: nextId('card'),
          type: 'info_card',
          tone: 'default',
          title: 'Hamilelik / Doğum Sonrası Değerlendirmesi',
          lines: [
            `Durum: ${anm.pregnancy.status === 'hamile' ? `${anm.pregnancy.gestationalWeek}. Gebelik Haftası` : `Doğum Sonrası (${anm.pregnancy.postpartumMonths} ay)`}`,
            `Hekim Egzersiz Onayı: ${anm.pregnancy.doctorApproval.toUpperCase()}`,
            ...(anm.pregnancy.pregnancyNotes ? [anm.pregnancy.pregnancyNotes] : []),
          ],
        });
      }

      if (anm.additionalNotes) {
        blocks.push({ id: nextId('sec'), type: 'section_title', text: '4. Danışanın Ek Notları' });
        blocks.push({
          id: nextId('card'),
          type: 'info_card',
          tone: 'default',
          lines: [anm.additionalNotes],
        });
      }
    }
  } else if (mode === 'egzersiz_programi' && program) {
    const catalog = new Map<string, ExerciseItem>();
    for (const ex of PHYSIO_EXERCISES) catalog.set(ex.id, ex);
    if (Array.isArray(exercises)) {
      for (const ex of exercises) catalog.set(ex.id, ex);
    }

    if (patient?.clinicianReport) {
      blocks.push({
        id: nextId('card'),
        type: 'info_card',
        tone: 'default',
        title: 'Fizyoterapist Değerlendirmesi & Kişiye Özel Yol Haritası',
        lines: [patient.clinicianReport],
      });
    }

    blocks.push({
      id: nextId('card'),
      type: 'info_card',
      tone: 'sage',
      title: 'Program Fazı & Genel Notlar',
      lines: [
        `Faz: ${program.phase} (${program.validWeeks} Hafta)`,
        program.generalNotes || '',
      ].filter(Boolean),
    });

    blocks.push({
      id: nextId('card'),
      type: 'info_card',
      tone: 'danger',
      title: 'Önemli Uyarılar & Kısıtlar',
      lines: [program.warnings || 'Hareketler ağrısız aralıkta yapılmalıdır.'],
    });

    blocks.push({
      id: nextId('sec'),
      type: 'section_title',
      text: `Egzersiz Reçetesi (${program.exercises.length} Hareket)`,
    });

    program.exercises.forEach((ex, idx) => {
      const catEx = ex.exerciseId ? catalog.get(ex.exerciseId) : undefined;
      const name = ex.exerciseName || catEx?.name || `Egzersiz ${idx + 1}`;
      const region = ex.region || catEx?.region || '';
      const blockLabel = ex.block === 'isinma' ? 'Isınma' : ex.block === 'soguma' ? 'Soğuma' : 'Ana Egzersiz';
      const metaParts = [
        `Set: ${ex.sets}`,
        `Tekrar: ${ex.reps}`,
        ex.holdSeconds ? `Tutma: ${ex.holdSeconds}` : '',
        ex.restSeconds ? `Dinlenme: ${ex.restSeconds}` : '',
        ex.tempo ? `Tempo: ${ex.tempo}` : '',
        ex.rpe || '',
        `Sıklık: ${ex.frequency}`,
        ex.daysOfWeek?.length ? `Günler: ${ex.daysOfWeek.join(', ')}` : '',
      ].filter(Boolean);

      const instructions = ex.instructions?.length ? ex.instructions : catEx?.instructions || [];
      const cautions = ex.cautions || catEx?.cautions || '';
      const note = ex.customNote || catEx?.clinicianNote || '';

      const lines = [
        metaParts.join('  •  '),
        ...instructions.map((s, i) => `${i + 1}) ${s}`),
        ...(cautions ? [`Dikkat: ${cautions}`] : []),
        ...(note ? [`Fzt. Hilal Kaleli Notu: ${note}`] : []),
      ];

      blocks.push({
        id: nextId('ex'),
        type: 'info_card',
        tone: 'white',
        title: `${idx + 1}. ${name}  [${blockLabel}${region ? ` • ${region}` : ''}]`,
        lines,
        exerciseId: ex.exerciseId,
      });
    });
  } else if (mode === 'aylik_rapor' && patient) {
    const anm = patient.anamnesis;
    blocks.push({
      id: nextId('card'),
      type: 'info_card',
      tone: 'default',
      title: 'Danışan Profili',
      lines: [
        `Ad Soyad: ${patient.fullName}   |   Telefon: ${patient.phone || '—'}`,
        `Boy / Kilo: ${anm ? `${anm.heightCm} cm / ${anm.weightKg} kg (BKİ: ${anm.bmi})` : '—'}   |   Durum: ${patient.status.toUpperCase()}`,
      ],
    });

    blocks.push({
      id: nextId('card'),
      type: 'info_card',
      tone: 'default',
      title: 'Fzt. Hilal Kaleli Klinik Değerlendirmesi',
      lines: [patient.clinicianReport || 'Danışana özel klinik değerlendirme ve yol haritası notunuzu buraya yazabilirsiniz.'],
    });

    blocks.push({
      id: nextId('card'),
      type: 'info_card',
      tone: 'sage',
      title: 'Klinik Değerlendirme Özeti',
      lines: [patient.quickClinicianNote || 'Genel takip notu girilmedi.'],
    });

    const cutoff30 = Date.now() - 30 * 86400000;
    const recentWorkouts = (patient.workoutLogs || []).filter(
      (w) => new Date(w.completedAt).getTime() >= cutoff30
    );
    blocks.push({
      id: nextId('sec'),
      type: 'section_title',
      text: `Son 30 Gün Egzersiz Takibi (${recentWorkouts.length} Seans)`,
    });
    if (recentWorkouts.length === 0) {
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        text: 'Son 30 günde kayıtlı egzersiz seansı bulunmuyor.',
      });
    } else {
      const totalMin = recentWorkouts.reduce((acc, w) => acc + (w.durationMinutes || 0), 0);
      const painVals = recentWorkouts
        .map((w) => w.overallPainAfter)
        .filter((v): v is number => typeof v === 'number');
      const avgPain = painVals.length
        ? (painVals.reduce((a, b) => a + b, 0) / painVals.length).toFixed(1)
        : '—';
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        bold: true,
        text: `Toplam Süre: ${totalMin} dk  •  Ortalama Seans Sonrası Ağrı: ${avgPain}/10`,
      });
      for (const w of recentWorkouts.slice(0, 12)) {
        const done = w.items.filter((i) => i.status === 'yaptim').length;
        const hard = w.items.filter((i) => i.status === 'zorlandim').length;
        const skip = w.items.filter((i) => i.status === 'yapamadim').length;
        blocks.push({
          id: nextId('p'),
          type: 'paragraph',
          text: `• ${formatDateTr(w.completedAt)} — ${w.durationMinutes} dk | Yaptı: ${done}, Zorlandı: ${hard}, Yapamadı: ${skip}${
            typeof w.overallPainAfter === 'number' ? ` | Ağrı: ${w.overallPainAfter}/10` : ''
          }`,
        });
      }
    }

    if (patient.scaleResults && patient.scaleResults.length > 0) {
      blocks.push({
        id: nextId('sec'),
        type: 'section_title',
        text: `Klinik Ölçek Skorları (${patient.scaleResults.length} Kayıt)`,
      });
      for (const sc of patient.scaleResults) {
        blocks.push({
          id: nextId('p'),
          type: 'paragraph',
          text: `• ${formatDateTr(sc.date)} — ${sc.scaleName}: %${sc.scorePercent} (${sc.severityLabel})`,
        });
      }
    }

    blocks.push({
      id: nextId('sec'),
      type: 'section_title',
      text: `Haftalık / Aylık Kontrol Geçmişi (${patient.followUps.length} Kayıt)`,
    });
    if (patient.followUps.length === 0) {
      blocks.push({
        id: nextId('p'),
        type: 'paragraph',
        text: 'Henüz takip kaydı bulunmuyor.',
      });
    } else {
      for (const fu of patient.followUps) {
        blocks.push({
          id: nextId('fu'),
          type: 'info_card',
          tone: 'white',
          title: `${formatDateTr(fu.date)} — ${fu.type === 'aylik' ? 'Aylık Değerlendirme' : 'Haftalık Kontrol'}`,
          lines: [
            `Ağrı: ${fu.vasPainCurrent}/10  •  Uyum: %${fu.adherencePercent}  •  Enerji: ${fu.energyLevel}/5`,
            ...(fu.difficultExercises ? [`Zorlayan Hareketler: ${fu.difficultExercises}`] : []),
            ...(fu.patientFeedback ? [`Danışan Geri Bildirimi: ${fu.patientFeedback}`] : []),
            ...(fu.clinicianEvaluation ? [`Fzt. Hilal Kaleli Değerlendirmesi: ${fu.clinicianEvaluation}`] : []),
          ],
        });
      }
    }
  }

  return {
    mode,
    header: {
      clinicianName: settings.clinicianName || 'Fzt. Hilal Kaleli',
      clinicianTitle: settings.clinicianTitle || 'Fizyoterapist & Online Danışmanlık',
      brandSubtitle: settings.brandSubtitle || 'Ortopedik Rehabilitasyon • Postür • Hamilelik • Sağlıklı Yaşam',
      phone: settings.phone || '',
      email: settings.email || '',
      instagram: settings.instagram || '',
      website: settings.website || '',
      showPhone: settings.pdfShowPhone ?? true,
      showEmail: settings.pdfShowEmail ?? true,
      showInstagram: settings.pdfShowInstagram ?? true,
      showWebsite: settings.pdfShowWebsite ?? false,
    },
    titleStrip: {
      docTitle: titleMap[mode],
      dateLabel: `Tarih: ${formatDateTr(new Date().toISOString())}`,
      patientNameLabel: mode !== 'anamnez_bos' && patient?.fullName ? `Danışan: ${patient.fullName}` : '',
    },
    footerNote: settings.footerNote || 'Bu belge bilgilendirme ve kişiye özel takip amaçlıdır.',
    blocks,
  };
}

interface PdfContext {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  pageNumber: number;
  font: PDFFont;
  bold: PDFFont;
  editableDoc: EditablePdfDocument;
  makeEditable: boolean;
  fieldSeq: number;
  boldFields: Set<string>;
  sage: RGB;
  sageDark: RGB;
  sageLight: RGB;
  cream: RGB;
  border: RGB;
  ink: RGB;
  muted: RGB;
  danger: RGB;
  dangerBg: RGB;
  white: RGB;
  rgbFn: (r: number, g: number, b: number) => RGB;
  drawEditableText: (
    page: PDFPage,
    text: string,
    opts: {
      x: number;
      y: number;
      w: number;
      h: number;
      size: number;
      bold?: boolean;
      color: RGB;
      multiline?: boolean;
      fieldPrefix?: string;
    }
  ) => void;
  newPage: () => void;
  ensureSpace: (h: number) => void;
  drawSectionTitle: (text: string) => void;
  drawParagraph: (text: string, opts?: { size?: number; bold?: boolean; color?: RGB; lineGap?: number }) => void;
  drawInfoCard: (lines: string[], opts?: { bg?: RGB; borderColor?: RGB; title?: string; titleColor?: RGB; textColor?: RGB }) => void;
}

function createPdfContext(
  doc: PDFDocument,
  font: PDFFont,
  bold: PDFFont,
  editableDoc: EditablePdfDocument,
  makeEditable: boolean,
  rgbFn: (r: number, g: number, b: number) => RGB
): PdfContext {
  const sage = rgbFn(0.231, 0.4, 0.357);        // #3B665B
  const sageDark = rgbFn(0.11, 0.208, 0.18);    // #1C352E
  const sageLight = rgbFn(0.922, 0.949, 0.937); // #EBF2EF
  const cream = rgbFn(0.98, 0.973, 0.961);      // #FAF8F5
  const border = rgbFn(0.867, 0.839, 0.8);      // #DDD6CC
  const ink = rgbFn(0.118, 0.141, 0.133);       // #1E2422
  const muted = rgbFn(0.361, 0.404, 0.388);     // #5C6763
  const danger = rgbFn(0.62, 0.196, 0.137);     // #9E3223
  const dangerBg = rgbFn(0.992, 0.957, 0.949);  // #FDF4F2
  const white = rgbFn(1, 1, 1);

  const form = doc.getForm();
  const boldFields = new Set<string>();

  const ctx: PdfContext = {
    doc,
    page: doc.addPage([A4_W, A4_H]),
    y: A4_H - HEADER_H - 22,
    pageNumber: 0,
    font,
    bold,
    editableDoc,
    makeEditable,
    fieldSeq: 0,
    boldFields,
    sage,
    sageDark,
    sageLight,
    cream,
    border,
    ink,
    muted,
    danger,
    dangerBg,
    white,
    rgbFn,
    drawEditableText: () => {},
    newPage: () => {},
    ensureSpace: () => {},
    drawSectionTitle: () => {},
    drawParagraph: () => {},
    drawInfoCard: () => {},
  };

  ctx.drawEditableText = (page, text, opts) => {
    const clean = (text || '').replace(/\r/g, '');
    if (!ctx.makeEditable) {
      if (opts.multiline) {
        const lines = wrapText(clean, opts.bold ? bold : font, opts.size, opts.w);
        const lineGap = opts.size + 3.5;
        let ly = opts.y + opts.h - opts.size - 2;
        for (const line of lines) {
          if (line) page.drawText(line, { x: opts.x, y: ly, size: opts.size, font: opts.bold ? bold : font, color: opts.color });
          ly -= lineGap;
        }
      } else if (clean) {
        page.drawText(clean, { x: opts.x, y: opts.y, size: opts.size, font: opts.bold ? bold : font, color: opts.color });
      }
      return;
    }

    const name = `${opts.fieldPrefix || 'edit'}_${++ctx.fieldSeq}`;
    const tf = form.createTextField(name);
    tf.setText(clean);
    tf.setFontSize(opts.size);
    if (opts.multiline) tf.enableMultiline();
    tf.addToPage(page, {
      x: opts.x,
      y: opts.y,
      width: Math.max(opts.w, 24),
      height: Math.max(opts.h, opts.size + 5),
      borderWidth: 0,
      textColor: opts.color,
    });
    if (opts.bold) boldFields.add(name);
  };

  const paintChrome = (page: PDFPage, isFirst: boolean) => {
    const h = editableDoc.header;
    const hHeight = isFirst ? HEADER_H : 40;
    page.drawRectangle({ x: 0, y: A4_H - hHeight, width: A4_W, height: hHeight, color: sage });

    if (isFirst) {
      ctx.drawEditableText(page, h.clinicianName, {
        x: MARGIN,
        y: A4_H - 34,
        w: 280,
        h: 22,
        size: 15,
        bold: true,
        color: white,
        fieldPrefix: 'hdr_name',
      });
      ctx.drawEditableText(page, h.clinicianTitle, {
        x: MARGIN,
        y: A4_H - 50,
        w: 290,
        h: 14,
        size: 8.5,
        color: rgbFn(0.89, 0.93, 0.91),
        fieldPrefix: 'hdr_title',
      });
      if (h.brandSubtitle) {
        ctx.drawEditableText(page, h.brandSubtitle, {
          x: MARGIN,
          y: A4_H - 64,
          w: 310,
          h: 12,
          size: 7,
          color: rgbFn(0.82, 0.89, 0.86),
          fieldPrefix: 'hdr_sub',
        });
      }

      const contactLines = [
        h.showPhone && h.phone ? h.phone : '',
        h.showEmail && h.email ? h.email : '',
        h.showInstagram && h.instagram ? `Instagram: ${h.instagram}` : '',
        h.showWebsite && h.website ? h.website : '',
      ].filter(Boolean);

      contactLines.forEach((line, i) => {
        const w = Math.max(font.widthOfTextAtSize(line, 8) + 12, 130);
        const x = A4_W - MARGIN - w;
        const y = A4_H - 23 - i * 12.5;
        if (ctx.makeEditable) {
          ctx.drawEditableText(page, line, {
            x,
            y: y - 3,
            w,
            h: 12,
            size: 7.8,
            color: white,
            fieldPrefix: `hdr_c${i}`,
          });
        } else {
          const tw = font.widthOfTextAtSize(line, 8);
          page.drawText(line, { x: A4_W - MARGIN - tw, y, size: 8, font, color: white });
        }
      });

      // Document title strip
      const stripY = A4_H - HEADER_H - 46;
      page.drawRectangle({ x: 0, y: stripY, width: A4_W, height: 46, color: sageLight });
      page.drawLine({
        start: { x: 0, y: stripY },
        end: { x: A4_W, y: stripY },
        thickness: 1,
        color: rgbFn(0.82, 0.88, 0.85),
      });
      ctx.drawEditableText(page, editableDoc.titleStrip.docTitle, {
        x: MARGIN,
        y: stripY + 14,
        w: 345,
        h: 20,
        size: 11.5,
        bold: true,
        color: ink,
        fieldPrefix: 'doc_title',
      });
      const dateStr = editableDoc.titleStrip.dateLabel;
      const dateW = Math.max(font.widthOfTextAtSize(dateStr, 8) + 10, 120);
      ctx.drawEditableText(page, dateStr, {
        x: A4_W - MARGIN - dateW,
        y: stripY + 23,
        w: dateW,
        h: 13,
        size: 8,
        color: muted,
        fieldPrefix: 'doc_date',
      });
      if (editableDoc.titleStrip.patientNameLabel) {
        const pStr = editableDoc.titleStrip.patientNameLabel;
        const pW = Math.max(bold.widthOfTextAtSize(pStr, 8) + 12, 140);
        ctx.drawEditableText(page, pStr, {
          x: A4_W - MARGIN - pW,
          y: stripY + 9,
          w: pW,
          h: 13,
          size: 8,
          bold: true,
          color: ink,
          fieldPrefix: 'doc_pat',
        });
      }
    } else {
      ctx.drawEditableText(page, `${h.clinicianName} — ${editableDoc.titleStrip.docTitle}`, {
        x: MARGIN,
        y: A4_H - 27,
        w: CONTENT_W,
        h: 15,
        size: 9,
        bold: true,
        color: white,
        fieldPrefix: 'hdr_cont',
      });
    }

    // Footer
    page.drawLine({
      start: { x: MARGIN, y: FOOTER_H },
      end: { x: A4_W - MARGIN, y: FOOTER_H },
      thickness: 0.7,
      color: border,
    });
    const footerTxt = (editableDoc.footerNote || '').slice(0, 160);
    ctx.drawEditableText(page, footerTxt, {
      x: MARGIN,
      y: FOOTER_H - 20,
      w: CONTENT_W - 58,
      h: 16,
      size: 6.5,
      color: muted,
      fieldPrefix: 'ftr_note',
    });
    const pageStr = `Sayfa ${ctx.pageNumber}`;
    const psw = bold.widthOfTextAtSize(pageStr, 7.5);
    page.drawText(pageStr, {
      x: A4_W - MARGIN - psw,
      y: FOOTER_H - 14,
      size: 7.5,
      font: bold,
      color: sage,
    });
  };

  ctx.pageNumber = 1;
  paintChrome(ctx.page, true);
  ctx.y = A4_H - HEADER_H - 64;

  ctx.newPage = () => {
    ctx.pageNumber += 1;
    ctx.page = doc.addPage([A4_W, A4_H]);
    paintChrome(ctx.page, false);
    ctx.y = A4_H - 56;
  };

  ctx.ensureSpace = (h: number) => {
    if (ctx.y - h < FOOTER_H + 16) {
      ctx.newPage();
    }
  };

  ctx.drawSectionTitle = (text: string) => {
    ctx.ensureSpace(28);
    ctx.y -= 6;
    ctx.drawEditableText(ctx.page, text, {
      x: MARGIN,
      y: ctx.y - 4,
      w: CONTENT_W,
      h: 18,
      size: 10.8,
      bold: true,
      color: sageDark,
      fieldPrefix: 'sec',
    });
    ctx.y -= 6;
    ctx.page.drawLine({
      start: { x: MARGIN, y: ctx.y },
      end: { x: A4_W - MARGIN, y: ctx.y },
      thickness: 0.9,
      color: sage,
    });
    ctx.y -= 13;
  };

  ctx.drawParagraph = (text, opts = {}) => {
    const size = opts.size ?? 8.6;
    const f = opts.bold ? bold : font;
    const color = opts.color ?? ink;
    const lineGap = opts.lineGap ?? size + 4;
    const lines = wrapText(text, f, size, CONTENT_W);
    const totalH = Math.max(lines.length * lineGap + 2, size + 6);
    ctx.ensureSpace(totalH + 2);
    if (ctx.makeEditable && lines.length <= 6) {
      ctx.drawEditableText(ctx.page, text, {
        x: MARGIN,
        y: ctx.y - totalH + lineGap - 1,
        w: CONTENT_W,
        h: totalH,
        size,
        bold: opts.bold,
        color,
        multiline: lines.length > 1,
        fieldPrefix: 'par',
      });
      ctx.y -= totalH + 1;
      return;
    }
    for (const line of lines) {
      ctx.ensureSpace(lineGap + 2);
      if (line) {
        ctx.page.drawText(line, { x: MARGIN, y: ctx.y, size, font: f, color });
      }
      ctx.y -= lineGap;
    }
  };

  ctx.drawInfoCard = (lines, opts = {}) => {
    const bg = opts.bg ?? cream;
    const borderColor = opts.borderColor ?? border;
    const textColor = opts.textColor ?? ink;
    const titleColor = opts.titleColor ?? sage;
    const wrapped: string[] = [];
    for (const raw of lines) {
      wrapped.push(...wrapText(raw, font, 8.1, CONTENT_W - 22));
    }
    const titleH = opts.title ? 16 : 0;
    const bodyH = Math.max(wrapped.length * 11.8 + 4, 14);
    const boxH = 12 + titleH + bodyH;
    ctx.ensureSpace(boxH + 6);
    const boxY = ctx.y - boxH + 6;
    ctx.page.drawRectangle({
      x: MARGIN,
      y: boxY,
      width: CONTENT_W,
      height: boxH,
      color: bg,
      borderColor,
      borderWidth: 0.8,
    });
    let ty = ctx.y - 10;
    if (opts.title) {
      ctx.drawEditableText(ctx.page, opts.title, {
        x: MARGIN + 8,
        y: ty - 3,
        w: CONTENT_W - 16,
        h: 14,
        size: 8.5,
        bold: true,
        color: titleColor,
        fieldPrefix: 'ctitle',
      });
      ty -= 15;
    }
    const joinedBody = lines.join('\n');
    ctx.drawEditableText(ctx.page, joinedBody, {
      x: MARGIN + 8,
      y: boxY + 4,
      w: CONTENT_W - 16,
      h: bodyH,
      size: 8.0,
      color: textColor,
      multiline: true,
      fieldPrefix: 'cbody',
    });
    ctx.y = boxY - 10;
  };

  return ctx;
}

function getToneColors(ctx: PdfContext, tone?: EditablePdfBlockTone) {
  if (tone === 'sage') {
    return { bg: ctx.sageLight, borderColor: ctx.rgbFn(0.75, 0.84, 0.8), titleColor: ctx.sageDark, textColor: ctx.ink };
  }
  if (tone === 'danger') {
    return { bg: ctx.dangerBg, borderColor: ctx.rgbFn(0.95, 0.81, 0.79), titleColor: ctx.danger, textColor: ctx.rgbFn(0.43, 0.15, 0.11) };
  }
  if (tone === 'white') {
    return { bg: ctx.white, borderColor: ctx.border, titleColor: ctx.sageDark, textColor: ctx.ink };
  }
  return { bg: ctx.cream, borderColor: ctx.border, titleColor: ctx.sage, textColor: ctx.ink };
}

/** Generates a real interactive fillable AcroForm Anamnesis PDF that patients can type into & check off! */
function buildFillableAnamnesisPdf(ctx: PdfContext) {
  const form = ctx.doc.getForm();
  const fieldBg = ctx.rgbFn(1, 1, 1);
  const fieldBorder = ctx.rgbFn(0.75, 0.72, 0.67);

  const secTitle = (idx: number, fallback: string) =>
    ctx.editableDoc.blocks.filter((b) => b.type === 'section_title')[idx]?.text || fallback;

  const introCard = ctx.editableDoc.blocks.find((b) => b.type === 'info_card');

  const addTextField = (
    name: string,
    label: string,
    x: number,
    w: number,
    h = 20,
    multiline = false
  ) => {
    ctx.page.drawText(label, { x, y: ctx.y, size: 7.5, font: ctx.bold, color: ctx.muted });
    const field = form.createTextField(name);
    field.setFontSize(8.5);
    if (multiline) field.enableMultiline();
    field.addToPage(ctx.page, {
      x,
      y: ctx.y - h - 3,
      width: w,
      height: h,
      backgroundColor: fieldBg,
      borderColor: fieldBorder,
      borderWidth: 0.7,
      textColor: ctx.ink,
    });
  };

  const addCheck = (name: string, label: string, x: number, y: number) => {
    const cb = form.createCheckBox(name);
    cb.addToPage(ctx.page, {
      x,
      y: y - 2,
      width: 10,
      height: 10,
      backgroundColor: fieldBg,
      borderColor: ctx.sage,
      borderWidth: 0.8,
      textColor: ctx.sageDark,
    });
    ctx.page.drawText(label, { x: x + 14, y, size: 7.8, font: ctx.font, color: ctx.ink });
  };

  ctx.drawInfoCard(
    introCard?.lines || [
      'Merhaba, size en güvenli ve etkili fizyoterapi / egzersiz programını hazırlayabilmem için lütfen aşağıdaki kutucukları doğrudan bilgisayar, tablet veya telefonunuzdan doldurarak bana geri gönderiniz.',
    ],
    {
      bg: ctx.sageLight,
      title: introCard?.title || 'Doldurulabilir Dijital Anamnez Formu',
      titleColor: ctx.sageDark,
    }
  );

  // 1. Kişisel Bilgiler
  ctx.drawSectionTitle(secTitle(0, '1. Kişisel Bilgiler & Yaşam Tarzı'));
  const half = (CONTENT_W - 12) / 2;
  ctx.ensureSpace(125);
  addTextField('ad_soyad', 'Ad Soyad *', MARGIN, half);
  addTextField('telefon', 'WhatsApp / Telefon *', MARGIN + half + 12, half);
  ctx.y -= 34;
  addTextField('dogum_cinsiyet', 'Doğum Yılı / Cinsiyet', MARGIN, half);
  addTextField('boy_kilo', 'Boy (cm) / Kilo (kg)', MARGIN + half + 12, half);
  ctx.y -= 34;
  addTextField('meslek_oturma', 'Meslek / Günlük Oturma Süresi (saat)', MARGIN, half);
  addTextField('uyku_sigara', 'Uyku Kalitesi / Sigara Kullanımı', MARGIN + half + 12, half);
  ctx.y -= 38;

  // 2. Ana Şikayet & Ağrı
  ctx.drawSectionTitle(secTitle(1, '2. Ana Şikayet & Ağrı Değerlendirmesi'));
  ctx.ensureSpace(145);
  addTextField(
    'ana_sikayet',
    'Başlıca şikayetiniz, ne zaman başladığı ve ağrılı bölgeleriniz *',
    MARGIN,
    CONTENT_W,
    44,
    true
  );
  ctx.y -= 58;
  addTextField('vas_istirahat', 'İstirahat Ağrı Skoru (0 – 10)', MARGIN, half);
  addTextField('vas_aktivite', 'Aktivite Ağrı Skoru (0 – 10)', MARGIN + half + 12, half);
  ctx.y -= 34;
  addTextField('artiran', 'Ağrıyı Artıran Hareketler / Durumlar', MARGIN, half);
  addTextField('azaltan', 'Ağrıyı Azaltan Durumlar', MARGIN + half + 12, half);
  ctx.y -= 38;

  // 3. MR / Röntgen & Doktor Görüşü
  ctx.drawSectionTitle(secTitle(2, '3. Güncel MR / Röntgen & Hekim Görüşü'));
  ctx.ensureSpace(165);
  ctx.page.drawText('MR Çekildi mi?', { x: MARGIN, y: ctx.y, size: 7.8, font: ctx.bold, color: ctx.ink });
  addCheck('mr_evet', 'Evet', MARGIN + 78, ctx.y);
  addCheck('mr_hayir', 'Hayır', MARGIN + 126, ctx.y);
  ctx.page.drawText('Ne zaman?', { x: MARGIN + 195, y: ctx.y, size: 7.8, font: ctx.bold, color: ctx.ink });
  addCheck('mr_3ay', 'Son 3 ay', MARGIN + 250, ctx.y);
  addCheck('mr_3_6', '3–6 ay', MARGIN + 318, ctx.y);
  addCheck('mr_6_12', '6–12 ay', MARGIN + 375, ctx.y);
  addCheck('mr_1y', '1+ yıl', MARGIN + 436, ctx.y);
  ctx.y -= 19;

  ctx.page.drawText('Röntgen / USG:', { x: MARGIN, y: ctx.y, size: 7.8, font: ctx.bold, color: ctx.ink });
  addCheck('xray_evet', 'Evet', MARGIN + 78, ctx.y);
  addCheck('xray_hayir', 'Hayır', MARGIN + 126, ctx.y);
  ctx.y -= 15;
  addTextField('doktor_tanisi', 'Doktor Tanısı & MR / Röntgen Rapor Özeti', MARGIN, CONTENT_W, 38, true);
  ctx.y -= 52;

  ctx.page.drawText('Ameliyat Durumu:', { x: MARGIN, y: ctx.y, size: 7.8, font: ctx.bold, color: ctx.ink });
  addCheck('am_hayir', 'Önerilmedi', MARGIN + 92, ctx.y);
  addCheck('am_onerildi', 'Önerildi', MARGIN + 172, ctx.y);
  addCheck('am_oldu', 'Ameliyat oldum', MARGIN + 240, ctx.y);
  addCheck('am_takip', 'Takip', MARGIN + 338, ctx.y);
  ctx.y -= 16;
  addTextField('doktor_kisit', 'Doktorun Sakıncalı / Yasak Gördüğü Hareketler', MARGIN, CONTENT_W, 28, true);
  ctx.y -= 42;

  // 4. Tıbbi Geçmiş, Aile Öyküsü & Kırmızı Bayraklar
  ctx.drawSectionTitle(secTitle(3, '4. Tıbbi Geçmiş, Aile Öyküsü & Kırmızı Bayraklar'));
  ctx.ensureSpace(170);
  addCheck('kb_gece', 'Gece uyandıran şiddetli ağrı', MARGIN, ctx.y);
  addCheck('kb_uyusma', 'Kol / bacakta uyuşma veya karıncalanma', MARGIN + half + 12, ctx.y);
  ctx.y -= 16;
  addCheck('kb_guc', 'Ani güç kaybı / ayak düşmesi', MARGIN, ctx.y);
  addCheck('kb_denge', 'Denge kaybı / baş dönmesi', MARGIN + half + 12, ctx.y);
  ctx.y -= 16;
  addCheck('kb_idrar', 'İdrar / dışkı kontrol kaybı', MARGIN, ctx.y);
  addCheck('kb_travma', 'Yakın zamanda travma / düşme', MARGIN + half + 12, ctx.y);
  ctx.y -= 18;
  addTextField('kronik_ilac', 'Kronik Hastalıklar, Alerjiler & Düzenli İlaçlar', MARGIN, CONTENT_W, 28, true);
  ctx.y -= 40;
  addTextField('aile_oykusu', 'Aile Öyküsü (fıtık, romatizma, osteoporoz vb.)', MARGIN, half);
  addTextField('hamilelik', 'Hamilelik / Doğum Sonrası (hafta & doktor onayı)', MARGIN + half + 12, half);
  ctx.y -= 38;

  // 5. Ek Notlar & Onay
  ctx.drawSectionTitle(secTitle(4, '5. Ek Bildirmek İstedikleriniz & Onay'));
  ctx.ensureSpace(88);
  addTextField(
    'ek_notlar',
    'Eklemek istediğiniz notlar, hedefleriniz veya sorularınız',
    MARGIN,
    CONTENT_W,
    40,
    true
  );
  ctx.y -= 52;
  addCheck('onay', 'Paylaştığım sağlık bilgilerinin doğru olduğunu onaylıyorum.', MARGIN, ctx.y);
  ctx.y -= 16;
}

function renderEditableBlocks(ctx: PdfContext) {
  for (const block of ctx.editableDoc.blocks) {
    if (block.type === 'section_title') {
      ctx.drawSectionTitle(block.text || '');
    } else if (block.type === 'paragraph') {
      ctx.drawParagraph(block.text || '', {
        bold: block.bold,
        color: block.danger ? ctx.danger : ctx.ink,
      });
    } else if (block.type === 'info_card') {
      const colors = getToneColors(ctx, block.tone);
      ctx.drawInfoCard(block.lines || [], {
        bg: colors.bg,
        borderColor: colors.borderColor,
        title: block.title,
        titleColor: colors.titleColor,
        textColor: colors.textColor,
      });
    }
  }
}

export async function downloadReportPdf(opts: {
  mode: PdfReportMode;
  patient?: Patient;
  program?: ExerciseProgram;
  exercises?: ExerciseItem[];
  settings: ClinicSettings;
  editableDoc?: EditablePdfDocument;
  makePdfFieldsEditable?: boolean;
}): Promise<string> {
  const [{ PDFDocument, rgb }, fontkitModule, fontBytes] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
    loadFontBytes(),
  ]);
  const fontkit = fontkitModule.default || fontkitModule;

  const makeEditable = opts.makePdfFieldsEditable ?? true;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit as any);
  // Keep full glyph set when editable so users can type ANY Turkish character in external PDF viewers
  const embedOpts = { subset: !(makeEditable || opts.mode === 'anamnez_bos') };
  const regularFont = await doc.embedFont(fontBytes.regular, embedOpts);
  const boldFont = await doc.embedFont(fontBytes.bold, embedOpts);

  const editableDoc = opts.editableDoc || buildEditablePdfDocument(opts);
  const ctx = createPdfContext(doc, regularFont, boldFont, editableDoc, makeEditable, rgb);

  let filename = 'Fzt_Hilal_Kaleli_Rapor.pdf';
  const safeName = opts.patient ? sanitizeFilename(opts.patient.fullName) : 'Danisan';

  if (opts.mode === 'anamnez_bos') {
    buildFillableAnamnesisPdf(ctx);
    filename = 'Fzt_Hilal_Kaleli_Doldurulabilir_Anamnez_Formu.pdf';
  } else {
    renderEditableBlocks(ctx);
    if (opts.mode === 'anamnez_dolu') {
      filename = `${safeName}_Anamnez_Raporu.pdf`;
    } else if (opts.mode === 'egzersiz_programi') {
      filename = `${safeName}_Egzersiz_Recetesi.pdf`;
    } else if (opts.mode === 'aylik_rapor') {
      filename = `${safeName}_Gelisim_Raporu.pdf`;
    }
  }

  // Update appearances so Unicode Turkish characters display cleanly in all PDF readers
  const form = doc.getForm();
  try {
    form.updateFieldAppearances(regularFont);
    if (ctx.boldFields.size > 0) {
      for (const fieldName of ctx.boldFields) {
        try {
          const f = form.getTextField(fieldName);
          f.updateAppearances(boldFont);
        } catch {
          // keep regularFont appearance
        }
      }
    }
  } catch {
    try {
      form.updateFieldAppearances(regularFont);
    } catch {
      // ignore appearance fallback error
    }
  }

  const pdfBytes = await doc.save();
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
  const file = new File([blob], filename, { type: 'application/pdf' });

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  const isIosOrPwa =
    /iPad|iPhone|iPod/i.test(ua) ||
    (typeof navigator !== 'undefined' &&
      navigator.platform === 'MacIntel' &&
      navigator.maxTouchPoints > 1) ||
    Boolean(typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches);

  if (isIosOrPwa) {
    try {
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav?.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({ files: [file], title: filename });
        return filename;
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') return filename;
    }
    const iosUrl = URL.createObjectURL(blob);
    const opened = window.open(iosUrl, '_blank', 'noopener,noreferrer');
    if (opened) {
      window.setTimeout(() => URL.revokeObjectURL(iosUrl), 60_000);
      return filename;
    }
    const fallbackA = document.createElement('a');
    fallbackA.href = iosUrl;
    fallbackA.download = filename;
    document.body.appendChild(fallbackA);
    fallbackA.click();
    document.body.removeChild(fallbackA);
    window.setTimeout(() => URL.revokeObjectURL(iosUrl), 60_000);
    return filename;
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return filename;
}
