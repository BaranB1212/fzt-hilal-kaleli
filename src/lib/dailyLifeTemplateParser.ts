import {
  CLINICAL_CONDITION_META,
  ClinicalConditionTag,
  DAILY_LIFE_CATEGORY_META,
  DailyLifeCategory,
  DailyLifeItem,
} from '../types/clinic';
import { generateId } from './storage';

const VALID_CATEGORIES = new Set<string>(DAILY_LIFE_CATEGORY_META.map((c) => c.id));
const VALID_CONDITION_TAGS = new Set<string>(CLINICAL_CONDITION_META.map((c) => c.id));

export const EMPTY_SINGLE_DAILY_LIFE_OBJECT = {
  title: 'Örnek: Mouse Tutuşu ve El Bileği Nötr Ergonomisi',
  category: 'ofis_masabasi',
  occupations: ['Ofis Çalışanı', 'Yazılımcı', 'Öğrenci'],
  targetRegions: ['El Bileği', 'Ön Kol', 'Boyun'],
  videoUrl: '',
  gifUrl: '',
  summary:
    'Mouse kullanırken bileği yukarı veya yana bükmek sinir sıkışmasına yol açar. Ön kol ve el bileği aynı düz çizgide olmalıdır.',
  steps: [
    'Mouse’u klavyenin hemen yanına, gövdenize yakın konumlandırın.',
    'Dirseğinizi 90-100° bükülü ve masa üzerinde destekli tutun.',
    'Bileği kırmadan tüm ön kolunuzu yumuşakça hareket ettirin.',
  ],
  doList: [
    'El bileği düz (nötr) çizgide tutulur.',
    'Her 45 dakikada 30 saniye bilek esnetme yapılır.',
  ],
  dontList: [
    'Bileği masanın sert kenarına bastırmayın.',
    'Mouse’u sıkarak tutmayın.',
  ],
  cautions: 'Elde uyuşma veya karıncalanma artarsa fizyoterapistinize bildirin.',
  clinicianNote: 'Fzt. Hilal Kaleli Notu: Küçük bir ön kol desteği bilek yükünü hızla azaltır.',
  frequencyHint: 'Tüm çalışma süresince',
  safeFor: ['boyun_fitigi', 'kifoz_postur', 'omuz', 'eklem_dostu'],
  onlyForFemale: false,
};

export const EMPTY_DAILY_LIFE_TEMPLATE_OBJECT = {
  items: [EMPTY_SINGLE_DAILY_LIFE_OBJECT],
};

export const AI_DAILY_LIFE_CONVERSATION_PROMPT = `Sen Fzt. Hilal Kaleli'nin kıdemli ergonomi ve günlük yaşam fizyoterapisi asistanısın. Bu sohbette danışanın mesleğine, ev içi/iş alışkanlıklarına ve şikayetlerine özel "Günlük Hayatta Dikkat Edilmesi Gerekenler" rehberini hazırlayacağız.

ÇALIŞMA ADIMLARIN:
1. Aşağıda paylaştığım hasta bilgilerini klinik olarak incele. Eksik bilgi varsa önce sorman gereken EN KRİTİK 3–5 ergonomik soruyu kısa ve net sor (meslek, günlük oturma/ayakta kalma süresi, çalışma masası/mouse/telefon düzeni, ev içi işler, uyku pozisyonu ve yastık tipi).
2. Yeterli bilgi oluştuğunda danışana özel günlük yaşam önerilerini, doğru/yanlış alışkanlıklarını ve varsa doğrulanmış sessiz video/GIF linklerini sun. Onayımı ve ekleme/çıkarma isteklerimi bekle.
3. Ben "Onaylıyorum" veya "Şablona dök" dediğimde, onaylanan HER BİR MADDEYİ TEK TEK, AYRI AYRI \`\`\`json ... \`\`\` kod blokları halinde üret (hepsini tek JSON içinde birleştirme; her kod bloğunda SADECE 1 madde objesi olsun).

JSON KURALLARI (3. ADIMDA ZORUNLU):
- Tüm metinler %100 akıcı ve klinik olarak doğru Türkçe olsun.
- "category" SADECE şunlardan biri olabilir:
  "ofis_masabasi" | "ev_hanimi" | "ayakta_calisan" | "agir_is_sofor" | "uyku_yatak" | "telefon_ekran" | "hamilelik_anne" | "gunluk_alis"
- "safeFor" SADECE şu etiketlerden uygun olanlar:
  "hamilelik", "dogum_sonrasi", "bel_fitigi", "boyun_fitigi", "skolyoz", "kifoz_postur", "diz_meniskus", "omuz", "eklem_dostu"
- Hamilelik veya emzirme gibi yalnızca kadınlara özel maddelerde "onlyForFemale": true yap; diğerlerinde false.
- "steps", "doList" ve "dontList" net madde dizileri olsun.
- "clinicianNote" alanına "Fzt. Hilal Kaleli Notu: ..." şeklinde kısa bir fizyoterapist notu ekle.
- Link MP4/WebM/YouTube video ise "videoUrl", GIF/görsel ise "gifUrl" alanına yaz; yoksa "" bırak.

TEKİL MADDE ŞABLONU (her madde için ayrı ayrı bu formatta üret):
${JSON.stringify(EMPTY_SINGLE_DAILY_LIFE_OBJECT, null, 2)}

HASTA VE MESLEK BİLGİLERİ:
(Buraya hastanın yaşını, cinsiyetini, mesleğini, günlük düzenini ve şikayetlerini yazın)`;

export const AI_DAILY_LIFE_PROMPT_TEMPLATE = `Bu sohbette belirlediğimiz ve paylaştığım tüm "Günlük Hayatta Dikkat Edilmesi Gerekenler" maddelerini (varsa video/GIF linkleriyle birlikte) siteme yükleyebilmem için HER BİR MADDEYİ TEK TEK, AYRI AYRI \`\`\`json ... \`\`\` kod blokları halinde ver.

ÖNEMLİ:
- Tüm maddeleri tek bir JSON içine BİRLEŞTİRME. Her madde için başlık (örn. "1. Mouse Tutuşu Ergonomisi") yazıp hemen altına o maddeye ait tekil \`\`\`json ... \`\`\` kod bloğunu koy.
- Tüm metinler %100 akıcı Türkçe olsun.
- "category" değeri SADECE şunlardan biri olabilir:
  "ofis_masabasi" | "ev_hanimi" | "ayakta_calisan" | "agir_is_sofor" | "uyku_yatak" | "telefon_ekran" | "hamilelik_anne" | "gunluk_alis"
- "safeFor" dizisi SADECE şu etiketlerden uygun olanları içerebilir:
  "hamilelik", "dogum_sonrasi", "bel_fitigi", "boyun_fitigi", "skolyoz", "kifoz_postur", "diz_meniskus", "omuz", "eklem_dostu"
- "steps", "doList" ve "dontList" kısa ve anlaşılır maddelerden oluşsun.
- "clinicianNote" alanına "Fzt. Hilal Kaleli Notu: ..." şeklinde kısa bir not ekle.
- Link MP4/WebM/YouTube video ise "videoUrl", GIF/görsel ise "gifUrl" alanına koy. Yoksa boş string "" bırak.

HER MADDE İÇİN KULLANACAĞIN TEKİL JSON ŞABLONU:
${JSON.stringify(EMPTY_SINGLE_DAILY_LIFE_OBJECT, null, 2)}`;

function normalizeCategory(val: unknown): DailyLifeCategory {
  const s = String(val || '').trim().toLocaleLowerCase('tr-TR');
  if (VALID_CATEGORIES.has(s)) return s as DailyLifeCategory;
  if (s.includes('ofis') || s.includes('masa') || s.includes('bilgisayar') || s.includes('mouse')) return 'ofis_masabasi';
  if (s.includes('ev') || s.includes('mutfak') || s.includes('süpür') || s.includes('ütü')) return 'ev_hanimi';
  if (s.includes('ayakta') || s.includes('öğretmen') || s.includes('kuaför') || s.includes('sağlık')) return 'ayakta_calisan';
  if (s.includes('ağır') || s.includes('agir') || s.includes('şoför') || s.includes('sofor') || s.includes('araç') || s.includes('kaldır')) return 'agir_is_sofor';
  if (s.includes('uyku') || s.includes('yatak') || s.includes('yastık')) return 'uyku_yatak';
  if (s.includes('telefon') || s.includes('ekran') || s.includes('tablet') || s.includes('text')) return 'telefon_ekran';
  if (s.includes('hamile') || s.includes('emzir') || s.includes('bebek') || s.includes('anne')) return 'hamilelik_anne';
  return 'gunluk_alis';
}

function normalizeStringList(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((x) => String(x || '').trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(/\r?\n|;|•/)
      .map((s) => s.replace(/^\d+[.)]\s*/, '').replace(/^[-*]\s*/, '').trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeSafeFor(val: unknown): ClinicalConditionTag[] {
  const result = new Set<ClinicalConditionTag>();
  const rawList = Array.isArray(val)
    ? val
    : typeof val === 'string'
      ? val.split(/[,;]/)
      : [];

  for (const raw of rawList) {
    const clean = String(raw || '').trim().toLocaleLowerCase('tr-TR');
    if (VALID_CONDITION_TAGS.has(clean)) {
      result.add(clean as ClinicalConditionTag);
    } else if (clean.includes('hamile')) result.add('hamilelik');
    else if (clean.includes('dogum') || clean.includes('doğum') || clean.includes('postpartum')) result.add('dogum_sonrasi');
    else if (clean.includes('bel') || clean.includes('lomber')) result.add('bel_fitigi');
    else if (clean.includes('boyun') || clean.includes('servikal')) result.add('boyun_fitigi');
    else if (clean.includes('skolyoz')) result.add('skolyoz');
    else if (clean.includes('kifoz') || clean.includes('postür') || clean.includes('postur') || clean.includes('duruş')) result.add('kifoz_postur');
    else if (clean.includes('diz') || clean.includes('menisk')) result.add('diz_meniskus');
    else if (clean.includes('omuz')) result.add('omuz');
    else if (clean.includes('eklem')) result.add('eklem_dostu');
  }

  return Array.from(result);
}

function extractCandidatesFromText(rawText: string): unknown[] {
  const trimmed = rawText.trim();
  if (!trimmed) return [];

  // 1) Support multiple separate fenced ```json ... ``` blocks pasted together
  const fenceMatches = Array.from(trimmed.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi));
  if (fenceMatches.length > 0) {
    const collected: unknown[] = [];
    for (const m of fenceMatches) {
      const inner = (m[1] || '').trim();
      if (!inner) continue;
      const parsed = JSON.parse(inner);
      if (Array.isArray(parsed)) collected.push(...parsed);
      else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).items)) {
        collected.push(...((parsed as Record<string, unknown>).items as unknown[]));
      } else if (parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).maddeler)) {
        collected.push(...((parsed as Record<string, unknown>).maddeler as unknown[]));
      } else {
        collected.push(parsed);
      }
    }
    return collected;
  }

  // 2) Direct JSON parse
  let candidate = trimmed;
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
    const firstArr = trimmed.indexOf('[');
    const lastArr = trimmed.lastIndexOf(']');
    const firstObj = trimmed.indexOf('{');
    const lastObj = trimmed.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj && (firstArr === -1 || firstObj < firstArr)) {
      candidate = trimmed.slice(firstObj, lastObj + 1);
    } else if (firstArr !== -1 && lastArr > firstArr) {
      candidate = trimmed.slice(firstArr, lastArr + 1);
    }
  }
  const parsed = JSON.parse(candidate);
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const rec = parsed as Record<string, unknown>;
    if (Array.isArray(rec.items)) return rec.items;
    if (Array.isArray(rec.maddeler)) return rec.maddeler;
    if (Array.isArray(rec.exercises)) return rec.exercises;
    return [parsed];
  }
  return [];
}

function mapRawToDailyLifeItem(raw: unknown, idx: number, warnings: string[]): DailyLifeItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const title = String(o.title || o.baslik || o.name || o.ad || '').trim();
  if (!title) {
    warnings.push(`${idx + 1}. kayıt atlandı: Başlık (title) alanı boş.`);
    return null;
  }

  const category = normalizeCategory(o.category || o.kategori || o.domain);
  const occupations = normalizeStringList(o.occupations || o.meslekler || o.meslek);
  const targetRegions = normalizeStringList(o.targetRegions || o.bolgeler || o.region || o.bolge);
  const summary = String(o.summary || o.ozet || o.description || o.aciklama || '').trim() ||
    `${title} için günlük yaşam ergonomi ve omurga koruma rehberi.`;
  const steps = normalizeStringList(o.steps || o.adimlar || o.instructions || o.yapilis);
  const doList = normalizeStringList(o.doList || o.dogru || o.yapilmasiGerekenler);
  const dontList = normalizeStringList(o.dontList || o.yanlis || o.kacinilmasiGerekenler);
  const cautions = String(o.cautions || o.dikkat || o.uyari || '').trim() || undefined;
  const clinicianNote = String(o.clinicianNote || o.hilalNotu || o.not || '').trim() || undefined;
  const frequencyHint = String(o.frequencyHint || o.siklik || o.neZaman || '').trim() || undefined;
  const safeFor = normalizeSafeFor(o.safeFor || o.uygunDurumlar);
  const onlyForFemale = Boolean(o.onlyForFemale || o.sadeceKadin || category === 'hamilelik_anne');

  const rawVideo = String(o.videoUrl || o.video || o.videoLink || '').trim();
  const rawGif = String(o.gifUrl || o.gif || o.imageUrl || '').trim();
  let videoUrl = rawVideo || undefined;
  let gifUrl = rawGif || undefined;
  if (videoUrl && /\.(gif|png|jpg|jpeg|webp)(\?.*)?$/i.test(videoUrl) && !gifUrl) {
    gifUrl = videoUrl;
    videoUrl = undefined;
  }

  return {
    id: generateId('dl_custom'),
    title,
    category,
    occupations: occupations.length > 0 ? occupations : ['Tüm Bireyler'],
    targetRegions: targetRegions.length > 0 ? targetRegions : ['Bel', 'Boyun'],
    videoUrl,
    gifUrl,
    svgAnimationType: 'general',
    summary,
    steps: steps.length > 0 ? steps : [summary],
    doList,
    dontList,
    cautions,
    clinicianNote,
    frequencyHint,
    safeFor,
    onlyForFemale,
    source: 'Dış Şablon • Fzt. Hilal Kaleli Özel',
    isCustom: true,
    _kind: 'daily_life',
  };
}

export function parseExternalDailyLifeTemplate(rawText: string): {
  items: DailyLifeItem[];
  warnings: string[];
  error?: string;
} {
  const warnings: string[] = [];
  if (!rawText || !rawText.trim()) {
    return { items: [], warnings, error: 'Lütfen yapıştırılmış bir şablon metni girin veya JSON/TXT dosyası yükleyin.' };
  }

  let rawItems: unknown[];
  try {
    rawItems = extractCandidatesFromText(rawText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Geçersiz JSON';
    return {
      items: [],
      warnings,
      error: `Şablon formatı okunamadı (${msg}). Lütfen her maddenin geçerli \`\`\`json ... \`\`\` bloğu içinde olduğundan emin olun.`,
    };
  }

  if (rawItems.length === 0) {
    return { items: [], warnings, error: 'Şablon içinde içe aktarılacak madde bulunamadı.' };
  }

  const items: DailyLifeItem[] = [];
  rawItems.forEach((raw, idx) => {
    const mapped = mapRawToDailyLifeItem(raw, idx, warnings);
    if (mapped) items.push(mapped);
  });

  if (items.length === 0) {
    return {
      items: [],
      warnings,
      error: 'Hiçbir geçerli günlük yaşam maddesi ayrıştırılamadı. "title" (başlık) alanının dolu olduğundan emin olun.',
    };
  }

  return { items, warnings };
}
