import {
  CLINICAL_CONDITION_META,
  ClinicalConditionTag,
  ExerciseItem,
} from '../types/clinic';
import { generateId } from './storage';

const VALID_DOMAINS: ExerciseItem['domain'][] = ['fizyoterapi', 'postur', 'hamilelik', 'fitness'];
const VALID_DIFFICULTIES: ExerciseItem['difficulty'][] = ['Başlangıç', 'Orta', 'İleri'];
const VALID_CONDITION_TAGS = new Set<string>(CLINICAL_CONDITION_META.map((c) => c.id));

export const EMPTY_EXERCISE_TEMPLATE_OBJECT = {
  exercises: [
    {
      name: 'Örnek: Kedi-Deve (Cat-Cow) Mobilizasyonu',
      englishName: 'Cat-Cow Stretch',
      domain: 'fizyoterapi',
      region: 'Bel & Omurga',
      muscle: 'Omurga & Core',
      difficulty: 'Başlangıç',
      equipment: 'Mat',
      videoUrl: '',
      gifUrl: '',
      instructions: [
        'Eller omuz hizasında, dizler kalça hizasında olacak şekilde dört ayak pozisyonuna geçin.',
        'Nefes alırken belinizi nazikçe çukurlaştırıp başınızı ve kuyruk sokumunuzu hafifçe yukarı kaldırın.',
        'Nefes verirken sırtınızı kubbeleştirerek çenenizi göğsünüze yaklaştırın.',
        'Hareketi ağrısız aralıkta, kontrollü ve akıcı şekilde 8-10 tekrar uygulayın.',
      ],
      cautions: 'Ani ağrı, baş dönmesi veya bileklerde batma olursa hareketi durdurun.',
      clinicianNote: 'Fzt. Hilal Kaleli Notu: Özellikle sabah tutukluğunda nefesle senkron uygulanması önerilir.',
      pregnancySafe: true,
      safeFor: ['hamilelik', 'bel_fitigi', 'kifoz_postur', 'eklem_dostu'],
    },
  ],
};

export const AI_EXERCISE_PROMPT_TEMPLATE = `Aşağıda verdiğim egzersiz(ler)i ve varsa video/GIF linklerini inceleyerek, yalnızca geçerli bir JSON çıktısı üret.
Açıklama yazısı ekleme, sadece \`\`\`json ... \`\`\` bloğu içinde döndür.

KURALLAR:
- Tüm metinler (%100) akıcı ve klinik olarak doğru Türkçe olsun.
- "domain" değeri SADECE şunlardan biri olabilir: "fizyoterapi" | "postur" | "hamilelik" | "fitness"
- "difficulty" değeri SADECE şunlardan biri olabilir: "Başlangıç" | "Orta" | "İleri"
- "safeFor" dizisi SADECE şu etiketlerden uygun olanları içerebilir:
  "hamilelik", "dogum_sonrasi", "bel_fitigi", "boyun_fitigi", "skolyoz", "kifoz_postur", "diz_meniskus", "omuz", "eklem_dostu"
- Hamilelikte gerçekten güvenliyse "pregnancySafe": true yap ve "safeFor" içine "hamilelik" ekle; emin değilsen false yap.
- "instructions" 3-5 net, sıralı uygulama adımı dizisi olsun.
- "clinicianNote" alanına "Fzt. Hilal Kaleli Notu: ..." şeklinde kısa bir fizyoterapist ipucu ekle.
- Verdiğim link MP4/WebM video ise "videoUrl" alanına, GIF/görsel ise "gifUrl" alanına koy. Yoksa boş string "" bırak.

BOŞ ŞABLON (JSON):
${JSON.stringify(EMPTY_EXERCISE_TEMPLATE_OBJECT, null, 2)}

BENİM VERDİĞİM EGZERSİZ BİLGİLERİ / LİNKLER:
(Buraya egzersizin adını, linkini veya kısa açıklamasını yazın)`;

function extractJsonCandidate(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // 1) Try fenced code block ```json ... ``` or ``` ... ```
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    return fenceMatch[1].trim();
  }

  // 2) Try direct parse if starts with { or [
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return trimmed;
  }

  // 3) Find outermost JSON array or object
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');

  if (firstObj !== -1 && lastObj > firstObj && (firstArr === -1 || firstObj < firstArr)) {
    return trimmed.slice(firstObj, lastObj + 1);
  }
  if (firstArr !== -1 && lastArr > firstArr) {
    return trimmed.slice(firstArr, lastArr + 1);
  }

  return null;
}

function normalizeDomain(val: unknown): ExerciseItem['domain'] {
  const s = String(val || '')
    .trim()
    .toLocaleLowerCase('tr-TR');
  if (VALID_DOMAINS.includes(s as ExerciseItem['domain'])) {
    return s as ExerciseItem['domain'];
  }
  if (s.includes('hamile') || s.includes('gebe') || s.includes('prenatal')) return 'hamilelik';
  if (s.includes('postür') || s.includes('postur') || s.includes('skolyoz') || s.includes('kifoz') || s.includes('duruş')) return 'postur';
  if (s.includes('fit') || s.includes('kuvvet') || s.includes('kardiyo')) return 'fitness';
  return 'fizyoterapi';
}

function normalizeDifficulty(val: unknown): ExerciseItem['difficulty'] {
  const s = String(val || '')
    .trim()
    .toLocaleLowerCase('tr-TR');
  if (VALID_DIFFICULTIES.includes(String(val || '').trim() as ExerciseItem['difficulty'])) {
    return String(val || '').trim() as ExerciseItem['difficulty'];
  }
  if (s.includes('ileri') || s.includes('zor') || s.includes('adv')) return 'İleri';
  if (s.includes('orta') || s.includes('inter') || s.includes('mod')) return 'Orta';
  return 'Başlangıç';
}

function normalizeInstructions(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val.map((x) => String(x || '').trim()).filter(Boolean);
  }
  if (typeof val === 'string') {
    return val
      .split(/\r?\n/)
      .map((s) => s.replace(/^\d+[.)]\s*/, '').trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeSafeFor(val: unknown, pregnancySafe: boolean): ClinicalConditionTag[] {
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
    else if (clean.includes('kifoz') || clean.includes('postur') || clean.includes('postür')) result.add('kifoz_postur');
    else if (clean.includes('diz') || clean.includes('menisk')) result.add('diz_meniskus');
    else if (clean.includes('omuz') || clean.includes('rotator')) result.add('omuz');
    else if (clean.includes('eklem')) result.add('eklem_dostu');
  }

  if (pregnancySafe) result.add('hamilelik');
  return Array.from(result);
}

function pickField(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') {
      return obj[k];
    }
  }
  return undefined;
}

export interface ParsedTemplateResult {
  items: ExerciseItem[];
  warnings: string[];
  error?: string;
}

export function parseExternalExerciseTemplate(rawText: string): ParsedTemplateResult {
  const warnings: string[] = [];
  const candidate = extractJsonCandidate(rawText);
  if (!candidate) {
    return {
      items: [],
      warnings,
      error: 'Yapıştırılan metinde geçerli bir JSON şablonu bulunamadı. Lütfen boş şablonu kopyalayıp yapay zekadan dönen JSON çıktısını yapıştırın.',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(candidate);
  } catch (err) {
    return {
      items: [],
      warnings,
      error: `JSON biçim hatası: ${err instanceof Error ? err.message : 'Geçersiz sözdizimi'}. Lütfen çıktının eksiksiz kopyalandığından emin olun.`,
    };
  }

  let rawItems: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawItems = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.exercises)) rawItems = obj.exercises;
    else if (Array.isArray(obj.egzersizler)) rawItems = obj.egzersizler;
    else if (Array.isArray(obj.items)) rawItems = obj.items;
    else rawItems = [obj];
  }

  if (rawItems.length === 0) {
    return {
      items: [],
      warnings,
      error: 'Şablon içinde hiç egzersiz kaydı bulunamadı.',
    };
  }

  const items: ExerciseItem[] = [];
  rawItems.forEach((entry, idx) => {
    if (!entry || typeof entry !== 'object') {
      warnings.push(`${idx + 1}. kayıt nesne formatında olmadığı için atlandı.`);
      return;
    }
    const obj = entry as Record<string, unknown>;
    const name = String(pickField(obj, ['name', 'ad', 'egzersizAdi', 'title']) || '').trim();
    if (!name) {
      warnings.push(`${idx + 1}. egzersizde "name" (ad) alanı boş olduğu için atlandı.`);
      return;
    }

    const pregRaw = pickField(obj, ['pregnancySafe', 'hamilelikGuvenli', 'hamilelikteGuvenli']);
    const pregnancySafe =
      pregRaw === true ||
      String(pregRaw || '').toLocaleLowerCase('tr-TR') === 'true' ||
      String(pregRaw || '').toLocaleLowerCase('tr-TR') === 'evet';

    const region = String(pickField(obj, ['region', 'bolge', 'vucutBolgesi']) || 'Bel & Omurga').trim();
    const muscle = String(pickField(obj, ['muscle', 'hedefKas', 'kas']) || region).trim();
    const videoUrl = String(pickField(obj, ['videoUrl', 'videoLink', 'video']) || '').trim() || undefined;
    const gifUrl = String(pickField(obj, ['gifUrl', 'gorselLink', 'gif', 'imageUrl']) || '').trim() || undefined;
    const instructions = normalizeInstructions(
      pickField(obj, ['instructions', 'yapilis', 'adimlar', 'steps'])
    );
    const cautions =
      String(pickField(obj, ['cautions', 'dikkatEdilecekler', 'uyarilar']) || '').trim() ||
      'Ağrısız eklem açıklığında uygulayın.';
    const clinicianNote =
      String(pickField(obj, ['clinicianNote', 'fizyoterapistNotu', 'not']) || '').trim() || undefined;
    const englishName =
      String(pickField(obj, ['englishName', 'ingilizceAd']) || '').trim() || undefined;

    items.push({
      id: generateId('custom_ex'),
      name,
      englishName,
      domain: normalizeDomain(pickField(obj, ['domain', 'alan', 'kategori'])),
      region,
      muscle,
      equipment: String(pickField(obj, ['equipment', 'ekipman']) || 'Mat').trim(),
      difficulty: normalizeDifficulty(pickField(obj, ['difficulty', 'zorluk', 'seviye'])),
      videoUrl,
      gifUrl,
      svgAnimationType: 'general',
      instructions,
      cautions,
      clinicianNote,
      pregnancySafe,
      safeFor: normalizeSafeFor(
        pickField(obj, ['safeFor', 'uygunDurumlar', 'etiketler']),
        pregnancySafe
      ),
      source: 'Fzt. Hilal Kaleli Özel (Şablon)',
      isCustom: true,
    });
  });

  if (items.length === 0) {
    return {
      items: [],
      warnings,
      error: 'Şablondan geçerli bir egzersiz çıkarılamadı. "name" alanının dolu olduğundan emin olun.',
    };
  }

  return { items, warnings };
}
