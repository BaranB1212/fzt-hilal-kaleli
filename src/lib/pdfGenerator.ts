import type { PDFDocument, PDFFont, PDFPage, RGB } from 'pdf-lib';
import { ClinicSettings, ExerciseItem, ExerciseProgram, Patient } from '../types/clinic';
import { describePainAreas } from '../components/BodyMap';
import { PHYSIO_EXERCISES } from '../data/physioExercises';
import { formatDateTr } from './storage';

export type PdfReportMode = 'anamnez_dolu' | 'anamnez_bos' | 'egzersiz_programi' | 'aylik_rapor';

const A4_W = 595.28;
const A4_H = 841.89;
const MARGIN = 36;
const CONTENT_W = A4_W - MARGIN * 2;
const HEADER_H = 68;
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
        // Break overly long words if needed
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

interface PdfContext {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  pageNumber: number;
  font: PDFFont;
  bold: PDFFont;
  settings: ClinicSettings;
  docTitle: string;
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
  newPage: () => void;
  ensureSpace: (h: number) => void;
  drawSectionTitle: (text: string) => void;
  drawParagraph: (text: string, opts?: { size?: number; bold?: boolean; color?: RGB; lineGap?: number; maxWidth?: number; x?: number }) => void;
  drawInfoCard: (lines: string[], opts?: { bg?: RGB; borderColor?: RGB; title?: string; titleColor?: RGB; textColor?: RGB }) => void;
}

function createPdfContext(
  doc: PDFDocument,
  font: PDFFont,
  bold: PDFFont,
  settings: ClinicSettings,
  docTitle: string,
  rgbFn: (r: number, g: number, b: number) => RGB,
  patientName?: string
): PdfContext {
  const sage = rgbFn(0.231, 0.4, 0.357);       // #3B665B
  const sageDark = rgbFn(0.11, 0.208, 0.18);   // #1C352E
  const sageLight = rgbFn(0.922, 0.949, 0.937);// #EBF2EF
  const cream = rgbFn(0.98, 0.973, 0.961);     // #FAF8F5
  const border = rgbFn(0.867, 0.839, 0.8);     // #DDD6CC
  const ink = rgbFn(0.118, 0.141, 0.133);      // #1E2422
  const muted = rgbFn(0.361, 0.404, 0.388);    // #5C6763
  const danger = rgbFn(0.62, 0.196, 0.137);    // #9E3223
  const dangerBg = rgbFn(0.992, 0.957, 0.949); // #FDF4F2
  const white = rgbFn(1, 1, 1);

  const ctx: PdfContext = {
    doc,
    page: doc.addPage([A4_W, A4_H]),
    y: A4_H - HEADER_H - 22,
    pageNumber: 0,
    font,
    bold,
    settings,
    docTitle,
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
    newPage: () => {},
    ensureSpace: () => {},
    drawSectionTitle: () => {},
    drawParagraph: () => {},
    drawInfoCard: () => {},
  };

  const paintChrome = (page: PDFPage, isFirst: boolean) => {
    // Header bar
    const hHeight = isFirst ? HEADER_H : 40;
    page.drawRectangle({ x: 0, y: A4_H - hHeight, width: A4_W, height: hHeight, color: sage });

    if (isFirst) {
      page.drawText(settings.clinicianName || 'Fzt. Hilal Kaleli', {
        x: MARGIN,
        y: A4_H - 28,
        size: 16,
        font: bold,
        color: white,
      });
      page.drawText(settings.clinicianTitle || 'Fizyoterapist & Online Danışmanlık', {
        x: MARGIN,
        y: A4_H - 44,
        size: 8.5,
        font,
        color: rgbFn(0.89, 0.93, 0.91),
      });
      const contactLines = [settings.phone, settings.email, settings.instagram ? `Instagram: ${settings.instagram}` : '']
        .filter(Boolean);
      contactLines.forEach((line, i) => {
        const w = font.widthOfTextAtSize(line, 8);
        page.drawText(line, {
          x: A4_W - MARGIN - w,
          y: A4_H - 22 - i * 11,
          size: 8,
          font,
          color: white,
        });
      });

      // Document title strip
      const stripY = A4_H - HEADER_H - 42;
      page.drawRectangle({ x: 0, y: stripY, width: A4_W, height: 42, color: sageLight });
      page.drawLine({
        start: { x: 0, y: stripY },
        end: { x: A4_W, y: stripY },
        thickness: 1,
        color: rgbFn(0.82, 0.88, 0.85),
      });
      page.drawText(docTitle, {
        x: MARGIN,
        y: stripY + 17,
        size: 12.5,
        font: bold,
        color: ink,
      });
      const dateStr = `Tarih: ${formatDateTr(new Date().toISOString())}`;
      const dw = font.widthOfTextAtSize(dateStr, 8);
      page.drawText(dateStr, {
        x: A4_W - MARGIN - dw,
        y: stripY + 23,
        size: 8,
        font,
        color: muted,
      });
      if (patientName) {
        const pStr = `Danışan: ${patientName}`;
        const pw = bold.widthOfTextAtSize(pStr, 8);
        page.drawText(pStr, {
          x: A4_W - MARGIN - pw,
          y: stripY + 11,
          size: 8,
          font: bold,
          color: ink,
        });
      }
    } else {
      page.drawText(`${settings.clinicianName || 'Fzt. Hilal Kaleli'} — ${docTitle}`, {
        x: MARGIN,
        y: A4_H - 24,
        size: 9,
        font: bold,
        color: white,
      });
    }

    // Footer
    page.drawLine({
      start: { x: MARGIN, y: FOOTER_H },
      end: { x: A4_W - MARGIN, y: FOOTER_H },
      thickness: 0.7,
      color: border,
    });
    const footerTxt = (settings.footerNote || 'Bu belge bilgilendirme ve kişiye özel takip amaçlıdır.').slice(0, 115);
    page.drawText(footerTxt, {
      x: MARGIN,
      y: FOOTER_H - 14,
      size: 6.5,
      font,
      color: muted,
    });
    const pageStr = `Sayfa ${ctx.pageNumber}`;
    const psw = font.widthOfTextAtSize(pageStr, 7.5);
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
  ctx.y = A4_H - HEADER_H - 58;

  ctx.newPage = () => {
    ctx.pageNumber += 1;
    ctx.page = doc.addPage([A4_W, A4_H]);
    paintChrome(ctx.page, false);
    ctx.y = A4_H - 56;
  };

  ctx.ensureSpace = (h: number) => {
    if (ctx.y - h < FOOTER_H + 14) {
      ctx.newPage();
    }
  };

  ctx.drawSectionTitle = (text: string) => {
    ctx.ensureSpace(26);
    ctx.y -= 6;
    ctx.page.drawText(text, {
      x: MARGIN,
      y: ctx.y,
      size: 11,
      font: bold,
      color: sageDark,
    });
    ctx.y -= 5;
    ctx.page.drawLine({
      start: { x: MARGIN, y: ctx.y },
      end: { x: A4_W - MARGIN, y: ctx.y },
      thickness: 0.9,
      color: sage,
    });
    ctx.y -= 13;
  };

  ctx.drawParagraph = (text, opts = {}) => {
    const size = opts.size ?? 8.8;
    const f = opts.bold ? bold : font;
    const color = opts.color ?? ink;
    const lineGap = opts.lineGap ?? size + 4;
    const x = opts.x ?? MARGIN;
    const maxWidth = opts.maxWidth ?? CONTENT_W;
    const lines = wrapText(text, f, size, maxWidth);
    for (const line of lines) {
      ctx.ensureSpace(lineGap + 2);
      if (line) {
        ctx.page.drawText(line, { x, y: ctx.y, size, font: f, color });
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
      wrapped.push(...wrapText(raw, font, 8.2, CONTENT_W - 22));
    }
    const titleH = opts.title ? 14 : 0;
    const boxH = 14 + titleH + wrapped.length * 11.5;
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
    let ty = ctx.y - 8;
    if (opts.title) {
      ctx.page.drawText(opts.title, {
        x: MARGIN + 10,
        y: ty,
        size: 8.5,
        font: bold,
        color: titleColor,
      });
      ty -= 13;
    }
    for (const line of wrapped) {
      if (line) {
        ctx.page.drawText(line, { x: MARGIN + 10, y: ty, size: 8.2, font, color: textColor });
      }
      ty -= 11.5;
    }
    ctx.y = boxY - 10;
  };

  return ctx;
}

/** Generates a real interactive fillable AcroForm Anamnesis PDF that patients can type into & check off! */
function buildFillableAnamnesisPdf(ctx: PdfContext) {
  const form = ctx.doc.getForm();
  const fieldBg = ctx.rgbFn(1, 1, 1);
  const fieldBorder = ctx.rgbFn(0.75, 0.72, 0.67);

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

  ctx.drawInfoCard([
    'Merhaba, size en güvenli ve etkili fizyoterapi / egzersiz programını hazırlayabilmem için lütfen aşağıdaki kutucukları doğrudan bilgisayar, tablet veya telefonunuzdan doldurarak bana geri gönderiniz.',
  ], { bg: ctx.sageLight, title: 'Doldurulabilir Dijital Anamnez Formu', titleColor: ctx.sageDark });

  // 1. Kişisel Bilgiler
  ctx.drawSectionTitle('1. Kişisel Bilgiler & Yaşam Tarzı');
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
  ctx.drawSectionTitle('2. Ana Şikayet & Ağrı Değerlendirmesi');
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
  ctx.drawSectionTitle('3. Güncel MR / Röntgen & Hekim Görüşü');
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
  ctx.drawSectionTitle('4. Tıbbi Geçmiş, Aile Öyküsü & Kırmızı Bayraklar');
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
  ctx.drawSectionTitle('5. Ek Bildirmek İstedikleriniz & Onay');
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

  // Ensure Unicode Turkish characters render properly in PDF viewers
  form.updateFieldAppearances(ctx.font);
}

function buildFilledAnamnesisPdf(ctx: PdfContext, patient: Patient) {
  const anm = patient.anamnesis;
  if (!anm) {
    ctx.drawParagraph('Bu danışana ait doldurulmuş anamnez formu henüz bulunmuyor.');
    return;
  }

  ctx.drawInfoCard([
    `Ad Soyad: ${patient.fullName}   |   Telefon: ${patient.phone || '—'}`,
    `Boy / Kilo / BKİ: ${anm.heightCm} cm / ${anm.weightKg} kg (BKİ: ${anm.bmi})   |   Doğum Yılı: ${anm.birthYear || '—'}   |   Meslek: ${anm.occupation || '—'}`,
  ], { title: 'Danışan Özeti' });

  ctx.drawSectionTitle('1. Ana Şikayet, Ağrı Skoru ve Bölge Haritası');
  ctx.drawParagraph(`Ana Şikayet: ${anm.chiefComplaint || '—'}`);
  ctx.drawParagraph(`Süre: ${anm.symptomDuration || '—'}`);
  ctx.drawParagraph(`VAS Ağrı Skoru: İstirahatte ${anm.vasPainRest}/10  •  Aktivitede ${anm.vasPainActivity}/10`, { bold: true });
  ctx.drawParagraph(`Ağrı Karakteri: ${anm.painCharacter?.join(', ') || '—'}`);
  ctx.drawParagraph(`Artıran Durumlar: ${anm.aggravatingFactors || '—'}`);
  ctx.drawParagraph(`Azaltan Durumlar: ${anm.relievingFactors || '—'}`);
  ctx.drawParagraph(`Ağrılı Bölgeler: ${describePainAreas(anm.painAreas || [], anm.painIntensity) || (anm.noPainDeclared ? 'Ağrı bildirilmedi' : '—')}`);

  ctx.drawSectionTitle('2. Görüntüleme (MR / Röntgen) & Hekim Görüşü');
  ctx.drawInfoCard([
    `MR: ${anm.imaging.hasMR ? 'Mevcut' : 'Yok'} (${RECENCY_LABELS[anm.imaging.mrRecency] || anm.imaging.mrRecency})${anm.imaging.mrDate ? ` • Tarih: ${anm.imaging.mrDate}` : ''}${anm.imaging.mrRegion ? ` • Bölge: ${anm.imaging.mrRegion}` : ''}`,
    ...(anm.imaging.mrSummary ? [`MR Özeti: ${anm.imaging.mrSummary}`] : []),
    `Röntgen: ${anm.imaging.hasXray ? 'Mevcut' : 'Yok'} (${RECENCY_LABELS[anm.imaging.xrayRecency] || anm.imaging.xrayRecency})${anm.imaging.xrayDate ? ` • Tarih: ${anm.imaging.xrayDate}` : ''}`,
    ...(anm.imaging.xraySummary ? [`Röntgen Özeti: ${anm.imaging.xraySummary}`] : []),
  ]);
  ctx.drawParagraph(`Doktor Tanısı: ${anm.doctorDiagnosis || '—'}`);
  ctx.drawParagraph(`Ameliyat Durumu: ${SURGERY_LABELS[anm.surgeryRecommended] || anm.surgeryRecommended}${anm.surgeryDetails ? ` — ${anm.surgeryDetails}` : ''}`);
  ctx.drawParagraph(`Doktorun Sakıncalı / Yasak Gördüğü Durumlar: ${anm.doctorRestrictions || 'Belirtilmedi'}`, { color: ctx.danger, bold: true });
  ctx.drawParagraph(`Doktorun Önerdiği Aktiviteler: ${anm.doctorRecommendedActivities || '—'}`);

  ctx.drawSectionTitle('3. Tıbbi Geçmiş, Aile Öyküsü ve Yaşam Tarzı');
  ctx.drawParagraph(`Kronik Hastalıklar: ${anm.chronicDiseases?.join(', ') || 'Yok'}`);
  ctx.drawParagraph(`Geçirilmiş Ameliyatlar: ${anm.pastSurgeries || 'Yok'}`);
  ctx.drawParagraph(`Düzenli İlaçlar: ${anm.medications || 'Yok'}`);
  ctx.drawParagraph(`Alerjiler: ${anm.allergies || 'Yok'}`);
  ctx.drawParagraph(`Aile Öyküsü: ${anm.familyHistory || 'Yok'}`);
  ctx.drawParagraph(`Günlük Oturma: ${anm.dailySittingHours} saat  •  Uyku: ${anm.sleepQuality}`);
  ctx.drawParagraph(`Önceki Fizyoterapi: ${anm.previousPhysio || 'Yok'}`);

  if (anm.pregnancy?.isApplicable) {
    ctx.drawInfoCard([
      `Durum: ${anm.pregnancy.status === 'hamile' ? `${anm.pregnancy.gestationalWeek}. Gebelik Haftası` : `Doğum Sonrası (${anm.pregnancy.postpartumMonths} ay)`}`,
      `Hekim Egzersiz Onayı: ${anm.pregnancy.doctorApproval.toUpperCase()}`,
      ...(anm.pregnancy.pregnancyNotes ? [anm.pregnancy.pregnancyNotes] : []),
    ], { title: 'Hamilelik / Doğum Sonrası Değerlendirmesi' });
  }

  if (anm.additionalNotes) {
    ctx.drawSectionTitle('4. Danışanın Ek Notları');
    ctx.drawInfoCard([anm.additionalNotes]);
  }
}

function buildExerciseProgramPdf(
  ctx: PdfContext,
  patient: Patient | undefined,
  program: ExerciseProgram,
  exercises?: ExerciseItem[]
) {
  const catalog = new Map<string, ExerciseItem>();
  for (const ex of PHYSIO_EXERCISES) catalog.set(ex.id, ex);
  if (Array.isArray(exercises)) {
    for (const ex of exercises) catalog.set(ex.id, ex);
  }

  if (patient?.clinicianReport) {
    ctx.drawInfoCard([patient.clinicianReport], {
      title: 'Fizyoterapist Değerlendirmesi & Kişiye Özel Yol Haritası',
    });
  }

  ctx.drawInfoCard([
    `Faz: ${program.phase} (${program.validWeeks} Hafta)`,
    program.generalNotes || '',
  ], { bg: ctx.sageLight, title: 'Program Fazı & Genel Notlar', titleColor: ctx.sageDark });

  ctx.drawInfoCard([program.warnings || 'Hareketler ağrısız aralıkta yapılmalıdır.'], {
    bg: ctx.dangerBg,
    borderColor: ctx.rgbFn(0.95, 0.81, 0.79),
    title: 'Önemli Uyarılar & Kısıtlar',
    titleColor: ctx.danger,
    textColor: ctx.rgbFn(0.43, 0.15, 0.11),
  });

  ctx.drawSectionTitle(`Egzersiz Reçetesi (${program.exercises.length} Hareket)`);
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

    ctx.drawInfoCard(lines, {
      bg: ctx.white,
      title: `${idx + 1}. ${name}  [${blockLabel}${region ? ` • ${region}` : ''}]`,
      titleColor: ctx.sageDark,
    });
  });
}

function buildProgressReportPdf(ctx: PdfContext, patient: Patient) {
  const anm = patient.anamnesis;
  ctx.drawInfoCard([
    `Ad Soyad: ${patient.fullName}   |   Telefon: ${patient.phone || '—'}`,
    `Boy / Kilo: ${anm ? `${anm.heightCm} cm / ${anm.weightKg} kg (BKİ: ${anm.bmi})` : '—'}   |   Durum: ${patient.status.toUpperCase()}`,
  ], { title: 'Danışan Profili' });

  if (patient.clinicianReport) {
    ctx.drawInfoCard([patient.clinicianReport], {
      title: 'Fzt. Hilal Kaleli Klinik Değerlendirmesi',
      bg: ctx.cream,
    });
  }

  ctx.drawInfoCard([patient.quickClinicianNote || 'Genel takip notu girilmedi.'], {
    bg: ctx.sageLight,
    title: 'Klinik Değerlendirme Özeti',
    titleColor: ctx.sageDark,
  });

  // Son 30 Gün Egzersiz Özeti
  const cutoff30 = Date.now() - 30 * 86400000;
  const recentWorkouts = (patient.workoutLogs || []).filter(
    (w) => new Date(w.completedAt).getTime() >= cutoff30
  );
  ctx.drawSectionTitle(`Son 30 Gün Egzersiz Takibi (${recentWorkouts.length} Seans)`);
  if (recentWorkouts.length === 0) {
    ctx.drawParagraph('Son 30 günde kayıtlı egzersiz seansı bulunmuyor.', { color: ctx.muted, size: 8.5 });
  } else {
    const totalMin = recentWorkouts.reduce((acc, w) => acc + (w.durationMinutes || 0), 0);
    const painVals = recentWorkouts
      .map((w) => w.overallPainAfter)
      .filter((v): v is number => typeof v === 'number');
    const avgPain = painVals.length
      ? (painVals.reduce((a, b) => a + b, 0) / painVals.length).toFixed(1)
      : '—';
    ctx.drawParagraph(`Toplam Süre: ${totalMin} dk  •  Ortalama Seans Sonrası Ağrı: ${avgPain}/10`, { bold: true, size: 8.5 });
    for (const w of recentWorkouts.slice(0, 12)) {
      const done = w.items.filter((i) => i.status === 'yaptim').length;
      const hard = w.items.filter((i) => i.status === 'zorlandim').length;
      const skip = w.items.filter((i) => i.status === 'yapamadim').length;
      ctx.drawParagraph(
        `• ${formatDateTr(w.completedAt)} — ${w.durationMinutes} dk | Yaptı: ${done}, Zorlandı: ${hard}, Yapamadı: ${skip}${
          typeof w.overallPainAfter === 'number' ? ` | Ağrı: ${w.overallPainAfter}/10` : ''
        }`,
        { size: 8.2 }
      );
    }
  }

  // Klinik Ölçekler
  if (patient.scaleResults && patient.scaleResults.length > 0) {
    ctx.drawSectionTitle(`Klinik Ölçek Skorları (${patient.scaleResults.length} Kayıt)`);
    for (const sc of patient.scaleResults) {
      ctx.drawParagraph(
        `• ${formatDateTr(sc.date)} — ${sc.scaleName}: %${sc.scorePercent} (${sc.severityLabel})`,
        { size: 8.3 }
      );
    }
  }

  // Haftalık / Aylık Kontrol Geçmişi
  ctx.drawSectionTitle(`Haftalık / Aylık Kontrol Geçmişi (${patient.followUps.length} Kayıt)`);
  if (patient.followUps.length === 0) {
    ctx.drawParagraph('Henüz takip kaydı bulunmuyor.', { color: ctx.muted, size: 8.5 });
  } else {
    for (const fu of patient.followUps) {
      const lines = [
        `Ağrı: ${fu.vasPainCurrent}/10  •  Uyum: %${fu.adherencePercent}  •  Enerji: ${fu.energyLevel}/5`,
        ...(fu.difficultExercises ? [`Zorlayan Hareketler: ${fu.difficultExercises}`] : []),
        ...(fu.patientFeedback ? [`Danışan Geri Bildirimi: ${fu.patientFeedback}`] : []),
        ...(fu.clinicianEvaluation ? [`Fzt. Hilal Kaleli Değerlendirmesi: ${fu.clinicianEvaluation}`] : []),
      ];
      ctx.drawInfoCard(lines, {
        bg: ctx.white,
        title: `${formatDateTr(fu.date)} — ${fu.type === 'aylik' ? 'Aylık Değerlendirme' : 'Haftalık Kontrol'}`,
        titleColor: ctx.sage,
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
}): Promise<string> {
  const [{ PDFDocument, rgb }, fontkitModule, fontBytes] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
    loadFontBytes(),
  ]);
  const fontkit = fontkitModule.default || fontkitModule;

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit as any);
  const regularFont = await doc.embedFont(fontBytes.regular, { subset: true });
  const boldFont = await doc.embedFont(fontBytes.bold, { subset: true });

  const titleMap: Record<PdfReportMode, string> = {
    anamnez_dolu: 'Fizyoterapi Danışan Anamnez & Değerlendirme Raporu',
    anamnez_bos: 'Fizyoterapi Online Danışan Anamnez Formu',
    egzersiz_programi: opts.program?.title || 'Kişiye Özel Egzersiz Reçetesi',
    aylik_rapor: 'Dönemsel Gelişim & Değerlendirme Raporu',
  };

  const ctx = createPdfContext(
    doc,
    regularFont,
    boldFont,
    opts.settings,
    titleMap[opts.mode],
    rgb,
    opts.mode === 'anamnez_bos' ? undefined : opts.patient?.fullName
  );

  let filename = 'Fzt_Hilal_Kaleli_Rapor.pdf';
  const safeName = opts.patient ? sanitizeFilename(opts.patient.fullName) : 'Danisan';

  if (opts.mode === 'anamnez_bos') {
    buildFillableAnamnesisPdf(ctx);
    filename = 'Fzt_Hilal_Kaleli_Doldurulabilir_Anamnez_Formu.pdf';
  } else if (opts.mode === 'anamnez_dolu' && opts.patient) {
    buildFilledAnamnesisPdf(ctx, opts.patient);
    filename = `${safeName}_Anamnez_Raporu.pdf`;
  } else if (opts.mode === 'egzersiz_programi' && opts.program) {
    buildExerciseProgramPdf(ctx, opts.patient, opts.program, opts.exercises);
    filename = `${safeName}_Egzersiz_Recetesi.pdf`;
  } else if (opts.mode === 'aylik_rapor' && opts.patient) {
    buildProgressReportPdf(ctx, opts.patient);
    filename = `${safeName}_Gelisim_Raporu.pdf`;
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
      // Fallback to new tab blob viewer if share fails (e.g. NotAllowedError after async font load)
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
