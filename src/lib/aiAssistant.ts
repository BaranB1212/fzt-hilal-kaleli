import { ExerciseItem, Patient } from '../types/clinic';
import { describePainAreas, painCategorySet } from '../components/BodyMap';
import { getSessionToken } from './security';
import { convertHeicBlobToJpeg } from './storage';

export function fixLegacyMojibake(text?: string | null): string {
  if (!text) return '';
  if (!/Ã|Ä|Å|â€|â‰|â€“|â€”|â€™|â€œ|â€|Â°/.test(text)) return text;
  const cp1252: Record<number, number> = {
    0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85,
    0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a,
    0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92,
    0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
    0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b, 0x0153: 0x9c,
    0x017e: 0x9e, 0x0178: 0x9f,
  };
  const re = /(?:Ã[\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]|Ä[\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]|Å[\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]|â[\u0080-\u00BF\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc\u2013\u2014\u2018-\u201e\u2020-\u2022\u2026\u2030\u2039\u203a\u20ac\u2122]|Â[\u00A0-\u00BF])+/g;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    return text.replace(re, (seg) => {
      const bytes: number[] = [];
      for (const ch of seg) {
        const cp = ch.codePointAt(0)!;
        if (cp <= 0xff) bytes.push(cp);
        else if (cp1252[cp] !== undefined) bytes.push(cp1252[cp]);
        else return seg;
      }
      try {
        return decoder.decode(new Uint8Array(bytes));
      } catch {
        return seg;
      }
    });
  } catch {
    return text;
  }
}

export interface SuggestedPrescriptionItem {
  exerciseId: string;
  block: 'isinma' | 'ana' | 'soguma';
  sets: string;
  reps: string;
  holdSeconds: string;
  restSeconds: string;
  tempo: string;
  rpe: string;
  frequency: string;
  daysOfWeek: string[];
  customNote: string;
  selectionReason?: string; // Fizyoterapiste neden bu hareketin seçildiğini açıklayan not
}

export interface ClinicalScoreBreakdown {
  overallScore: number; // 0-100
  riskLevel: 'Düşük Risk' | 'Orta Risk' | 'Yüksek Klinik Dikkat';
  painControlScore: number; // 0-100
  adherenceScore: number; // 0-100
  safetyScore: number; // 0-100
  diagnosticClarityScore: number; // 0-100
}

export interface PackageRecommendation {
  packageTitle: string;
  category: 'online' | 'evde_terapi';
  suggestedDuration: string;
  reason: string;
  priority: 'birincil' | 'ek_hizmet';
}

export interface FileVerificationItem {
  fileName: string;
  verdict: 'gecerli_tibbi_goruntu' | 'gecerli_tibbi_rapor' | 'gecersiz_sahte_belge' | 'okunamiyor';
  detectedContent: string;
  clinicalNote: string;
}

export interface ClinicalAnalysisResult {
  source: 'gemini' | 'local';
  modelUsed?: string;
  fallbackReason?: string;
  visionImagesAnalyzed?: number;
  fileVerifications?: FileVerificationItem[];
  imagingVisionFindings?: string[];
  clinicalScore: ClinicalScoreBreakdown;
  summary: string;
  biomechanicalInsight: string;
  patientFacingReport: string; // Danışana gönderilecek, 1. tekil şahıs Fzt. Hilal Kaleli imzalı profesyonel rapor
  riskAlerts: string[];
  contraindicatedMovements: string[];
  phasedPlan: {
    phase1: string;
    phase2: string;
    progressionCriteria: string;
  };
  recommendedPrinciples: string[];
  packageRecommendations: PackageRecommendation[];
  suggestedPrescription: SuggestedPrescriptionItem[];
}

export function computeClinicalScore(patient: Patient): ClinicalScoreBreakdown {
  const anm = patient.anamnesis;
  if (!anm) {
    return {
      overallScore: 40,
      riskLevel: 'Orta Risk',
      painControlScore: 50,
      adherenceScore: 50,
      safetyScore: 50,
      diagnosticClarityScore: 10,
    };
  }

  const latestVas =
    patient.followUps[patient.followUps.length - 1]?.vasPainCurrent ?? anm.vasPainActivity;
  const painControlScore = Math.max(10, Math.min(100, Math.round((10 - latestVas) * 10)));

  const avgAdherence =
    patient.followUps.length > 0
      ? Math.round(
          patient.followUps.reduce((s, f) => s + f.adherencePercent, 0) / patient.followUps.length
        )
      : 75;

  const rfCount = Object.values(anm.redFlags).filter(Boolean).length;
  const safetyScore = Math.max(15, 100 - rfCount * 22 - (anm.pregnancy.isApplicable && anm.pregnancy.doctorApproval !== 'evet' ? 25 : 0));

  let clarity = 55;
  if (anm.doctorDiagnosis) clarity += 20;
  if (anm.imaging.hasMR && anm.imaging.mrRecency !== '1_yildan_eski') clarity += 25;
  else if (anm.imaging.hasXray) clarity += 15;
  const diagnosticClarityScore = Math.min(100, clarity);

  const overallScore = Math.round(
    painControlScore * 0.35 +
      avgAdherence * 0.25 +
      safetyScore * 0.25 +
      diagnosticClarityScore * 0.15
  );

  const riskLevel: ClinicalScoreBreakdown['riskLevel'] =
    rfCount >= 2 || safetyScore < 55 || latestVas >= 8
      ? 'Yüksek Klinik Dikkat'
      : rfCount === 1 || latestVas >= 5
        ? 'Orta Risk'
        : 'Düşük Risk';

  return {
    overallScore,
    riskLevel,
    painControlScore,
    adherenceScore: avgAdherence,
    safetyScore,
    diagnosticClarityScore,
  };
}

export function runRuleBasedAnalysis(
  patient: Patient,
  catalog: ExerciseItem[]
): ClinicalAnalysisResult {
  const clinicalScore = computeClinicalScore(patient);
  const anm = patient.anamnesis;
  const riskAlerts: string[] = [];
  const contraindicated: string[] = [];
  const principles: string[] = [];

  if (!anm) {
    return {
      source: 'local',
      clinicalScore,
      summary:
        'Danışan henüz anamnez formunu doldurmamış. Önce kişiye özel anamnez linkini paylaşmanız önerilir.',
      biomechanicalInsight: 'Biyomekanik değerlendirme için boy, kilo, ağrı haritası ve MR bilgisi bekleniyor.',
      patientFacingReport: '',
      riskAlerts: ['Anamnez verisi eksik.'],
      contraindicatedMovements: ['Anamnez tamamlanmadan egzersiz yüklemesi yapılmamalıdır.'],
      phasedPlan: {
        phase1: 'Anamnez & MR incelemesi',
        phase2: 'İlk faz egzersiz reçetesi',
        progressionCriteria: 'Form onayı sonrası',
      },
      recommendedPrinciples: ['Anamnez ve hekim kısıtları alındıktan sonra program oluşturulmalıdır.'],
      packageRecommendations: [],
      suggestedPrescription: [],
    };
  }

  // Red flags & medical restrictions
  const rf = anm.redFlags;
  if (rf.idrarDiskiKontrolKaybi)
    riskAlerts.push('KRİTİK KIRMIZI BAYRAK: İdrar/dışkı kontrol bozukluğu bildirildi — acil hekim değerlendirmesi gerekir!');
  if (rf.gucKaybi)
    riskAlerts.push('Kırmızı Bayrak: Ani güç kaybı bildirildi; nörolojik muayene teyidi önemlidir.');
  if (rf.uyusmaKarincalanma)
    riskAlerts.push('Uyuşma/karıncalanma mevcut; sinir gerilimini artıran agresif germe ve fleksiyondan kaçının.');
  if (rf.geceAgrisi)
    riskAlerts.push('Gece uyandıran ağrı mevcut; inflamatuar/medikal süreç yönünden takip edilmelidir.');
  if (anm.imaging.hasMR && anm.imaging.mrRecency === '1_yildan_eski')
    riskAlerts.push('MR görüntüsü 1 yıldan eski; güncel semptomlarla korelasyonu değerlendirilmelidir.');
  if (anm.doctorRestrictions) {
    riskAlerts.push(`Doktor Kısıtı: ${anm.doctorRestrictions}`);
    contraindicated.push(anm.doctorRestrictions);
  }
  if (anm.pregnancy.isApplicable) {
    if (anm.pregnancy.doctorApproval !== 'evet') {
      riskAlerts.push('Hamilelik/doğum sonrası vakada kadın doğum hekimi egzersiz onayı henüz teyit edilmemiş!');
    }
    contraindicated.push('20. haftadan sonra uzun sırtüstü düz yatış, Valsalva (nefes tutma), yüksek darbeli zıplama ve derin karın sıkıştırmaları.');
  }

  const painCat = painCategorySet(anm.painAreas);
  if (painCat.has('diz')) {
    contraindicated.push('90° altı derin squat, diz üzerine ani dönme (pivot) ve yüksek darbeli sıçramalar.');
  }
  if (painCat.has('bel')) {
    contraindicated.push('Ağır yükle belden öne bükülme, kontrolsüz ani omurga rotasyonları.');
  }
  if (painCat.has('omuz')) {
    contraindicated.push('Ağrılı açıda baş üstü pres ve omuz başını öne iten dar tutuş itişler.');
  }

  // Principles
  if (anm.vasPainActivity >= 7) {
    principles.push('Yüksek aktivite ağrısı (VAS ≥ 7): İlk 1–2 hafta izometrik aktivasyon ve ağrı modülasyonu (RPE 4–5) önceliklidir.');
  } else {
    principles.push('Kontrollü progresif yükleme: Haftalık VAS ve uyum oranına göre 2. haftadan itibaren tekrar/direnç artırılabilir.');
  }
  if (anm.dailySittingHours >= 8) {
    principles.push(`Günde ${anm.dailySittingHours} saat oturma: Torasik mobilite + saat başı 2 dk mikro-mola ergonomisi şarttır.`);
  }
  if (anm.bmi >= 27) {
    principles.push(`BKİ ${anm.bmi}: Eklem dostu, düşük darbeli ve kalça/core stabilizasyonu odaklı yükleme seçilmelidir.`);
  }

  // Pick matching clinical exercises
  const physioOnly = catalog.filter((e) => e.domain !== 'fitness');
  const matched = physioOnly.filter((ex) => {
    if (!isExerciseSafeForPatient(ex, anm)) return false;
    if (conditionMatchScore(ex, derivePatientConditionTags(anm)) < 0) return false;
    if (painCat.has('diz')) {
      if (ex.region === 'Bacak & Diz' || ex.region === 'Kalça') return true;
    }
    if (painCat.has('bel') || painCat.has('kalca')) {
      if (ex.region === 'Bel & Omurga' || ex.region === 'Kalça') return true;
    }
    if (painCat.has('boyun') || painCat.has('sirt')) {
      if (ex.region === 'Boyun' || ex.region === 'Sırt & Postür') return true;
    }
    if (painCat.has('omuz')) {
      if (ex.region === 'Omuz' || ex.region === 'Sırt & Postür') return true;
    }
    if (anm.pregnancy.isApplicable && ex.domain === 'hamilelik') return true;
    return false;
  });

  const chosen = (
    matched.length >= 3
      ? matched
      : physioOnly.filter((e) => isExerciseSafeForPatient(e, anm))
  ).slice(0, 5);

  const suggestedPrescription: SuggestedPrescriptionItem[] = chosen.map((ex, idx) => ({
    exerciseId: ex.id,
    block: idx === 0 ? 'isinma' : idx === chosen.length - 1 ? 'soguma' : 'ana',
    sets: anm.vasPainActivity >= 7 ? '2' : '3',
    reps: ex.name.toLowerCase().includes('esnetme') || ex.name.toLowerCase().includes('pozu') ? '2' : '12',
    holdSeconds: ex.name.toLowerCase().includes('esnetme') || ex.name.toLowerCase().includes('pozu') ? '30 sn' : '3 sn',
    restSeconds: '40 sn',
    tempo: '2-2-3',
    rpe: anm.vasPainActivity >= 7 ? 'RPE 4/10' : 'RPE 6/10',
    frequency: `Haftada ${Math.min(5, Math.max(3, anm.fitness.weeklyDaysAvailable || 4))} gün`,
    daysOfWeek: ['Pzt', 'Çar', 'Cum', 'Paz'],
    customNote: ex.instructions[0] || ex.cautions,
    selectionReason: `${ex.region} bölgesi için eklem koruyucu stabilizasyon ve ağrısız mobilite desteği.`,
  }));

  const areaNames = describePainAreas(anm.painAreas, anm.painIntensity) || 'Genel';
  const summary = `${patient.fullName} (${anm.heightCm} cm, ${anm.weightKg} kg, BKİ ${anm.bmi}) için birincil şikayet bölgeleri: ${areaNames}. İstirahat VAS: ${anm.vasPainRest}/10, Aktivite VAS: ${anm.vasPainActivity}/10. ${anm.doctorDiagnosis ? `Hekim tanısı: ${anm.doctorDiagnosis}.` : ''} Kısıtlarına ve hedefine uygun ${suggestedPrescription.length} hareketlik fazlı klinik reçete taslağı oluşturuldu.`;

  const biomechanicalInsight = `Meslek (${anm.occupation || 'Belirtilmedi'}) ve günlük ${anm.dailySittingHours} saat oturma paterni göz önüne alındığında, ilgili eklem çevresi stabilizatör kasların aktive edilmesi ve ağrısız hareket açıklığının korunması temel önceliktir.`;

  const firstName = patient.fullName.split(' ')[0];
  const patientFacingReport = `Sevgili ${firstName},

Paylaşmış olduğunuz detaylı sağlık geçmişiniz, ağrı haritanız${anm.imaging.hasMR ? ` ve ${anm.imaging.mrRegion || 'MR'} bulgularınız` : ''} tarafımdan titizlikle incelenmiştir.

Mevcut değerlendirmemizde özellikle ${areaNames} bölgesindeki yüklenmeyi azaltmayı ve günlük yaşamınızdaki hareket kalitenizi güvenle artırmayı hedefliyoruz. ${anm.doctorDiagnosis ? `Hekiminizin koyduğu "${anm.doctorDiagnosis}" tanısı` : 'Şikayetlerinizin süresi ve karakteri'} doğrultusunda, ilk 2 haftalık süreçte eklemi zorlamadan çevredeki destekleyici kasları aktive eden ve ağrıyı kontrol altına alan temel bir protokol hazırladım.

${anm.doctorRestrictions ? `Bu süreçte özellikle "${anm.doctorRestrictions}" kuralına titizlikle uymanız çok önemlidir. ` : ''}Egzersizlerinizi nefesinizi tutmadan, kontrollü ve ağrısız eklem açıklığında uygulamanızı rica ediyorum. Haftalık kontrollerinizde ağrı seviyenize ve uyumunuza göre programımızı adım adım bir üst seviyeye taşıyacağız.

Sağlıklı ve ağrısız günler dilerim,
Fzt. Hilal Kaleli`;

  // Smart Package & Extra Service Recommendations (Gender + Clinical Story Aware)
  const packageRecommendations: PackageRecommendation[] = [];
  const isFemale = anm.gender === 'Kadin';
  const isChronicOrComplex =
    anm.vasPainActivity >= 6 ||
    anm.imaging.hasMR ||
    anm.surgeryRecommended === 'ameliyat_oldu' ||
    anm.painAreas.length >= 3 ||
    /ay|yıl|kronik|fıtık|menisküs|skolyoz/i.test(`${anm.symptomDuration} ${anm.doctorDiagnosis} ${anm.chiefComplaint}`);

  if (anm.pregnancy.isApplicable) {
    packageRecommendations.push({
      packageTitle: 'Hamilelik & Doğum Sonrası Fizyoterapi (4–12 Haftalık Takip)',
      category: 'online',
      suggestedDuration: '3 Ay / Trimester Boyu',
      reason: 'Gebelik haftası ilerledikçe biyomekanik değiştiği için düzenli aylık/trimester bazlı takip en güvenli ve verimli pakettir.',
      priority: 'birincil',
    });
  } else if (isChronicOrComplex) {
    packageRecommendations.push({
      packageTitle: '3 Aylık Kapsamlı Omurga, Postür & Rehab Paketi (12 Hafta)',
      category: 'online',
      suggestedDuration: '12 Hafta (3 Ay)',
      reason: `Kronik/yapısal bulgu, MR öyküsü veya yüksek aktivite ağrısı (${anm.vasPainActivity}/10) nedeniyle doku adaptasyonu için 12 haftalık fazlı takip önerilir.`,
      priority: 'birincil',
    });
  } else {
    packageRecommendations.push({
      packageTitle: 'Aylık Online Fizyoterapi & Rehabilitasyon (4 Hafta)',
      category: 'online',
      suggestedDuration: '4 Hafta',
      reason: 'Haftalık kontrol ve canlı rehberli egzersiz takibi ile ilk 4 haftada belirgin semptom kontrolü hedeflenebilir.',
      priority: 'birincil',
    });
  }

  // Only recommend Home-Visit Manual Therapy / TENS / Percussive Massage for FEMALE patients
  if (isFemale) {
    if (anm.vasPainActivity >= 6 || /fıtık|spazm|tutulma|menisküs|omuz/i.test(`${anm.doctorDiagnosis} ${anm.chiefComplaint}`)) {
      packageRecommendations.push({
        packageTitle:
          anm.vasPainActivity >= 7 || anm.imaging.hasMR
            ? 'Evde Kapsamlı Fizik Tedavi & Manuel Terapi (10’lu Paket)'
            : 'Evde Manuel Terapi + Elektroterapi (5’li Paket)',
        category: 'evde_terapi',
        suggestedDuration: anm.vasPainActivity >= 7 ? '10 Seans' : '5 Seans',
        reason:
          'Kadın danışanda belirgin ağrı/spazm ve MR/eklem öyküsü mevcut. Online egzersize ek olarak evde manuel terapi + TENS elektroterapi + perküsif masaj kombinasyonu iyileşmeyi ciddi oranda hızlandırır.',
        priority: 'ek_hizmet',
      });
    } else {
      packageRecommendations.push({
        packageTitle: 'Evde Tek Deneme Seansı veya 5’li TENS & Perküsif Masaj Paketi',
        category: 'evde_terapi',
        suggestedDuration: '1 veya 5 Seans',
        reason:
          'Kadın danışanda kas gerginliğini hızlı çözmek ve programa motivasyonlu başlamak için evde tek deneme seansı veya 5’li TENS + masaj tabancası paketi önerilebilir.',
        priority: 'ek_hizmet',
      });
    }
  }

  return {
    source: 'local',
    clinicalScore,
    summary,
    biomechanicalInsight,
    patientFacingReport,
    riskAlerts,
    contraindicatedMovements: contraindicated.length
      ? contraindicated
      : ['Ağrıyı 3/10 üzerine çıkaran veya ertesi gün eklem sertliği yapan ani yüklemeler.'],
    phasedPlan: {
      phase1: 'Hafta 1–2: Ağrı modülasyonu, izometrik/düşük yük aktivasyonu, nefes ve postür farkındalığı (RPE 4–5).',
      phase2: 'Hafta 3–4: Kontrollü eksantrik/konsantrik kuvvetlendirme, fonksiyonel günlük yaşam hareketlerine geçiş (RPE 6–7).',
      progressionCriteria: 'Aktivite VAS skorunun ≤ 3/10 seviyesine inmesi, program uyumunun ≥ %80 olması ve egzersiz sonrası ertesi gün ağrı artışı olmaması.',
    },
    recommendedPrinciples: principles,
    packageRecommendations,
    suggestedPrescription,
  };
}


// ===== Klinik durum bazlı egzersiz güvenlik filtresi =====
export function derivePatientConditionTags(anm: NonNullable<Patient['anamnesis']>): string[] {
  const tags = new Set<string>();
  const text = `${anm.doctorDiagnosis || ''} ${anm.chiefComplaint || ''} ${anm.imaging?.mrSummary || ''} ${anm.imaging?.mrRegion || ''}`.toLocaleLowerCase('tr-TR');
  if (anm.pregnancy?.isApplicable && anm.pregnancy.status === 'hamile') tags.add('hamilelik');
  if (anm.pregnancy?.isApplicable && anm.pregnancy.status === 'dogum_sonrasi') tags.add('dogum_sonrasi');
  if (/bel fıtı|lomber|l[1-5][- ]?l?[1-5s]|l5-?s1|disk herni|siyatik|bel kayma|spondilo/.test(text)) tags.add('bel_fitigi');
  if (/boyun fıtı|servikal|c[1-7][- ]?c?[1-7]|boyun düzleş/.test(text)) tags.add('boyun_fitigi');
  if (/skolyoz|scolio/.test(text)) tags.add('skolyoz');
  if (/kifoz|kambur|postür|masa başı|boyun düzleş/.test(text) || (anm.focusAreas || []).includes('postur')) tags.add('kifoz_postur');
  if (/menisk|diz|ön çapraz|acl|kondromalaz|patell/.test(text)) tags.add('diz_meniskus');
  if (/omuz|rotator|impingement|sıkışma|donuk omuz|frozen|supraspinat/.test(text)) tags.add('omuz');
  return Array.from(tags);
}

export function isExerciseSafeForPatient(ex: ExerciseItem, anm: NonNullable<Patient['anamnesis']>): boolean {
  const pregActive = anm.pregnancy?.isApplicable && anm.pregnancy.status === 'hamile';
  const postpartum = anm.pregnancy?.isApplicable && anm.pregnancy.status === 'dogum_sonrasi';
  if (pregActive && !ex.pregnancySafe) return false;
  if (postpartum && !(ex.pregnancySafe || (ex.safeFor || []).includes('dogum_sonrasi'))) return false;
  return true;
}

function conditionMatchScore(ex: ExerciseItem, tags: string[]): number {
  if (!tags.length || !ex.safeFor) return 0;
  const set = new Set(ex.safeFor as string[]);
  let s = 0;
  for (const t of tags) s += set.has(t) ? 4 : -5;
  return s;
}

export async function runGeminiAnalysis(
  patient: Patient,
  catalog: ExerciseItem[],
  apiKey: string,
  onProgress?: (status: string) => void
): Promise<ClinicalAnalysisResult> {
  const baseline = runRuleBasedAnalysis(patient, catalog);
  if (!patient.anamnesis) return baseline;

  const anm = patient.anamnesis;
  const painCats = painCategorySet(anm.painAreas);
  const condTags = derivePatientConditionTags(anm);
  const scoredCatalog = [...catalog]
    .filter((e) => Boolean(e.videoUrl || e.gifUrl))
    .filter((e) => isExerciseSafeForPatient(e, anm))
    .filter((e) => e.domain !== 'fitness' || anm.focusAreas.includes('fitness'))
    .sort((a, b) => {
      const score = (e: ExerciseItem) => {
        let s = e.domain === 'fizyoterapi' ? 4 : e.domain === 'postur' ? 3 : 1;
        if (e.videoUrl) s += 3; // Prioritize real HD MP4 trainer videos
        s += conditionMatchScore(e, condTags);
        if (painCats.has('diz') && (e.region === 'Bacak & Diz' || e.region === 'Kalça')) s += 6;
        if ((painCats.has('bel') || painCats.has('kalca')) && (e.region === 'Bel & Omurga' || e.region === 'Kalça' || e.region === 'Core & Stabilizasyon')) s += 6;
        if ((painCats.has('boyun') || painCats.has('sirt')) && (e.region === 'Boyun' || e.region === 'Sırt & Postür')) s += 6;
        if (painCats.has('omuz') && (e.region === 'Omuz' || e.region === 'Sırt & Postür')) s += 6;
        if (anm.pregnancy.isApplicable && e.domain === 'hamilelik') s += 7;
        return s;
      };
      return score(b) - score(a);
    })
    .slice(0, 40);

  const physioCatalogSummary = scoredCatalog
    .map(
      (e) =>
        `${e.id}|${e.name}|${e.region}|${e.muscle}|${e.domain}|${e.equipment}|${
          e.videoUrl ? 'HD' : 'GIF'
        }|H:${e.pregnancySafe ? 'E' : 'H'}|${(e.safeFor || []).join(',') || '-'}`
    )
    .join('\n');

  const prompt = `Sen Fizyoterapist Hilal Kaleli'nin kliniğinde 15+ yıl deneyimli, kanıta dayalı çalışan kıdemli bir Ortopedik, Omurga, Spor & Kadın Sağlığı Uzman Fizyoterapistisin (MSc PT).
Görevin: Danışanın anamnezini ve EKLİ TÜM GÖRSEL / PDF / DICOM DOSYALARINI gerçek gözle, sıfır uydurma (sıfır halüsinasyon) prensibiyle analiz etmek.

ÇOK KRİTİK — DOSYA DOĞRULAMA VE SAHTE/İLGİSİZ BELGE TESPİT PROTOKOLÜ (ASLA İHLAL ETME):
1. Sana ekte gönderilen her bir dosyayı ("EKLİ DOSYA #1", "#2"...) ÖNCE gerçekte ne olduğuna bakarak doğrula:
   - Gerçek bir tıbbi görüntü mü (MR kesiti, 4x4 DICOM MR serisi mozaiği, Röntgen, BT, USG, postür fotoğrafı)? -> verdict: "gecerli_tibbi_goruntu"
   - Gerçek bir tıbbi rapor mu (e-Nabız çıktısı, radyoloji MR/röntgen raporu, doktor epikrizi, fizik tedavi/ortopedi raporu)? -> verdict: "gecerli_tibbi_rapor"
   - İlgisiz/sahte bir dosya mı (fatura, CV, ders notu, sözleşme, rastgele metin PDF'i, manzara/oda/nesne/selfie/bilgisayar ekranı/alakasız fotoğraf)? -> verdict: "gecersiz_sahte_belge"
   - Aşırı bulanık veya tamamen okunaksız mı? -> verdict: "okunamiyor"
2. SAHTE VEYA İLGİSİZ DOSYA YAKALARSAN:
   - ASLA anamnezdeki yazılı "mrSummary" / "rontgen" alanlarını kopyalayıp sanki ekli dosyada görmüşsün gibi "imagingVisionFindings" veya "summary" içine MR bulgusu olarak YAZMA!
   - Doğrulanmış hiçbir tıbbi dosya ("gecerli_tibbi_goruntu" veya "gecerli_tibbi_rapor") yoksa "imagingVisionFindings" kesinlikle BOŞ DİZİ [] olmalıdır; "summary" başında "Doğrulanmış MR/röntgen belgesi bulunmadığından radyolojik analiz yapılmamıştır; değerlendirme yalnızca danışanın sözlü/yazılı anamnez beyanlarına dayanır." uyarısı yer almalı ve "summary" / "patientFacingReport" içinde MR/röntgen yorumu yapılmamalıdır.
   - "detectedContent" alanına dosyanın içinde GERÇEKTE ne gördüğünü/okuduğunu dürüstçe yaz (ör: "Bu PDF bir elektrik faturası / CV / alakasız belge olup tıbbi rapor değildir; üzerinde '...' yazmaktadır" veya "Bu görsel bir oda/masa/ekran görüntüsü fotoğrafıdır, MR veya röntgen değildir").
   - "riskAlerts" dizisinin EN BAŞINA şu uyarıyı ekle: "GEÇERSİZ DOSYA UYARISI: '[dosya adı]' tıbbi görüntü veya rapor değildir ([gerçekte ne olduğu]). Danışandan doğru MR/röntgen veya e-Nabız raporunu yüklemesi istenmelidir."
3. GERÇEK MR / DICOM SERİSİ (4x4 NUMARALI KESİT MOZAİĞİ) VEYA GERÇEK PDF RAPORU VARSA:
   - PDF'teki tıbbi metni gerçekten oku (rapor tarihi, çekilen bölge, radyolog sonuç cümleleri, disk seviyeleri L4-L5/C5-C6, menisküs grade, bağ/tendon bulguları vb.) ve kelimesi kelimesine sadık kalarak özetle.
   - DICOM kesit mozaiği varsa kesit numaralarına atıf yap (ör: "Kesit #12-#18 arası sagittal kesitlerde..."). Görüntüde gerçekten seçilemeyen detayı uydurma; fizyoterapi ön-değerlendirme sınırı içinde kal.
4. KLİNİK EGZERSİZ REÇETESİ KURALLARI:
   - Hamilelik/doğum sonrası varsa SADECE HamilelikGüvenli:Evet egzersizleri seç.
   - Doktorun yasakladığı hareketlerle çelişen hiçbir egzersizi koyma.
   - Danışanın haftalık müsait gün sayısına (${anm.fitness.weeklyDaysAvailable || 3} gün), evdeki ekipmanlarına (${anm.fitness.availableEquipment.join(', ') || 'Ekipmansız'}), ağrı haritasına ve GERÇEKTEN DOĞRULANMIŞ MR/rapor bulgularına göre 6-7 hareketlik fazlı program oluştur (1-2 "isinma", 3-4 "ana", 1 "soguma"). Mümkün olduğunca "HD-Video" etiketli hareketleri önceliklendir.
   - Her hareketin "selectionReason" ve "customNote" alanında GENEL LAF YAZMA; bu danışanın tam şikayetine, ağrı şiddetine (VAS ${anm.vasPainActivity}/10), mesleğine veya MR bulgusuna özel klinik gerekçe yaz.
5. Danışana gönderilecek "patientFacingReport" metninde ASLA "yapay zeka", "AI", "sistem", "algoritma" kelimeleri geçmesin; tamamen Fzt. Hilal Kaleli'nin kendi kaleminden 1. tekil şahısla yazılmış, "Sağlıklı ve ağrısız günler dilerim,\nFzt. Hilal Kaleli" imzasıyla bitsin. Eğer geçersiz/sahte dosya yüklendiyse raporda danışana nazikçe "Yüklediğiniz bazı dosyalar tıbbi görüntü/rapor olarak okunamadığı için lütfen e-Nabız raporunuzu veya MR görüntülerinizi tekrar paylaşınız" notunu ekle.

YALNIZCA geçerli bir JSON objesi döndür (markdown kod bloğu olmadan):
{
  "summary": "5-6 cümlelik derin klinik değerlendirme (yalnızca Fzt. Hilal Kaleli görür; anamnez + doğrulanan MR/rapor bulguları korelasyonuyla)",
  "fileVerifications": [
    {
      "fileName": "ekli dosyanın tam adı",
      "verdict": "gecerli_tibbi_goruntu | gecerli_tibbi_rapor | gecersiz_sahte_belge | okunamiyor",
      "detectedContent": "Bu dosyanın içinde GERÇEKTE ne gördüğünün / okuduğunun somut açıklaması",
      "clinicalNote": "Geçerli tıbbi belge ise fizyoterapi klinik bulgusu; geçersiz ise 'Tıbbi belge olmadığı için klinik analize dahil edilmedi.'"
    }
  ],
  "imagingVisionFindings": ["Yalnızca gecerli_tibbi_goruntu veya gecerli_tibbi_rapor olarak doğrulanmış ekli dosyalardan gerçekten okunan bulgular. Doğrulanmış tıbbi dosya yoksa KESİNLİKLE boş dizi [] döndür; anamnezdeki yazılı MR metnini buraya kopyalama."],
  "biomechanicalInsight": "3-4 cümlelik postür, mesleki yüklenme, oturma süresi, BKİ ve kinetik zincir ilişkisi analizi",
  "patientFacingReport": "Danışana doğrudan gönderilecek, Fzt. Hilal Kaleli'nin kendi üslubuyla yazılmış 4 paragraflık kapsamlı Türkçe değerlendirme raporu.",
  "riskAlerts": ["geçersiz dosya uyarıları, kırmızı bayraklar, MR güncelliği, doktor kısıtları"],
  "contraindicatedMovements": ["bu danışanın kesinlikle kaçınması gereken 3-5 spesifik hareket veya günlük yaşam alışkanlığı"],
  "phasedPlan": {
    "phase1": "Hafta 1-2: Somut hedef, yükleme stratejisi (RPE/VAS sınırı) ve günlük yaşam ergonomisi",
    "phase2": "Hafta 3-4: Progresyon hedefleri, direnç/tekrar artışı ve fonksiyonel geçiş",
    "progressionCriteria": "Faz geçiş için objektif klinik kriterler (VAS, ertesi gün reaksiyonu, uyum %)"
  },
  "recommendedPrinciples": ["4-5 somut, bu vakaya özel fizyoterapi ve ergonomi prensibi"],
  "packageRecommendations": [
    {
      "packageTitle": "Önerilen paket adı",
      "category": "online | evde_terapi",
      "suggestedDuration": "örn: 12 Hafta veya 5 Seans",
      "reason": "KRİTİK KURAL: Danışan ERKEK ise ASLA evde_terapi önerme, sadece 1 online paket öner! Danışan KADIN ise MUTLAKA 1 online + 1 evde_terapi paketi öner!",
      "priority": "birincil | ek_hizmet"
    }
  ],
  "suggestedPrescription": [
    {
      "exerciseId": "aşağıdaki katalogdan seçilen TAM id",
      "block": "isinma | ana | soguma",
      "sets": "3",
      "reps": "12",
      "holdSeconds": "3 sn",
      "restSeconds": "45 sn",
      "tempo": "2-2-3",
      "rpe": "RPE 6/10",
      "frequency": "Haftada 4 gün",
      "daysOfWeek": ["Pzt", "Çar", "Cum", "Paz"],
      "customNote": "Bu danışana özel Türkçe yapılış, nefes, ağrı sınırı ve form ipucu",
      "selectionReason": "Fizyoterapiste bu hareketin neden bu vakada seçildiğini açıklayan somut klinik gerekçe"
    }
  ]
}

DANIŞAN DOSYASI (TAM ANAMNEZ):
${JSON.stringify({
    ad: patient.fullName,
    dogumYili: anm.birthYear,
    cinsiyet: anm.gender,
    boyCm: anm.heightCm,
    kiloKg: anm.weightKg,
    bki: anm.bmi,
    meslek: anm.occupation,
    gunlukOturmaSaat: anm.dailySittingHours,
    uykuKalitesi: anm.sleepQuality,
    sigara: anm.smoking,
    odakAlanlari: anm.focusAreas,
    sikayet: anm.chiefComplaint,
    sure: anm.symptomDuration,
    aktifAgriYokBeyani: Boolean(anm.noPainDeclared),
    bolgelerVeSiddet: describePainAreas(anm.painAreas, anm.painIntensity),
    vasIstirahat: anm.vasPainRest,
    vasAktivite: anm.vasPainActivity,
    agriKarakteri: anm.painCharacter,
    artiranDurumlar: anm.aggravatingFactors,
    azaltanDurumlar: anm.relievingFactors,
    mr: anm.imaging.hasMR
      ? `${anm.imaging.mrRecency} (${anm.imaging.mrDate}) - ${anm.imaging.mrRegion}: ${anm.imaging.mrSummary}`
      : 'Yok',
    yuklenenDosyaNotlari: (anm.imaging.images || [])
      .map((im) => `${im.type}:${im.name}${im.note ? ` (${im.note})` : ''}`)
      .slice(0, 10),
    rontgen: anm.imaging.hasXray
      ? `${anm.imaging.xrayRecency} (${anm.imaging.xrayDate}): ${anm.imaging.xraySummary}`
      : 'Yok',
    doktorTanisi: anm.doctorDiagnosis,
    ameliyat: `${anm.surgeryRecommended} - ${anm.surgeryDetails}`,
    doktorKisitlari: anm.doctorRestrictions,
    doktorOnerileri: anm.doctorRecommendedActivities,
    kronikHastaliklar: anm.chronicDiseases,
    gecmisAmeliyatlar: anm.pastSurgeries,
    ilaclar: anm.medications,
    aileOykusu: anm.familyHistory,
    oncekiFizyoterapi: anm.previousPhysio,
    kirmiziBayraklar: anm.redFlags,
    hamilelik: anm.pregnancy,
    haftalikMusaitGun: anm.fitness.weeklyDaysAvailable,
    seansSuresiDk: anm.fitness.sessionMinutes,
    ekipman: anm.fitness.availableEquipment,
    hedef: anm.fitness.primaryGoal,
    ekNot: anm.additionalNotes,
    son30GunEgzersizAnalizi: (() => {
      const cutoff = Date.now() - 30 * 86400000;
      const recent = (patient.workoutLogs || []).filter(
        (wl) => new Date(wl.completedAt).getTime() >= cutoff
      );
      if (recent.length === 0) return 'Henüz son 30 günde tamamlanmış egzersiz seansı yok.';
      const byEx: Record<string, { ad: string; seans: number; toplamSn: number; sureAdet: number; zorlandi: number; yapamadi: number; hizli: number; uzun: number; notlar: string[] }> = {};
      let painSum = 0;
      let painCnt = 0;
      for (const wl of recent) {
        if (typeof wl.overallPainAfter === 'number') {
          painSum += wl.overallPainAfter;
          painCnt += 1;
        }
        for (const it of wl.items || []) {
          const key = it.exerciseName;
          if (!byEx[key]) {
            byEx[key] = { ad: key, seans: 0, toplamSn: 0, sureAdet: 0, zorlandi: 0, yapamadi: 0, hizli: 0, uzun: 0, notlar: [] };
          }
          const rec = byEx[key];
          rec.seans += 1;
          if (typeof it.durationSeconds === 'number' && it.durationSeconds > 0) {
            rec.toplamSn += it.durationSeconds;
            rec.sureAdet += 1;
            if (it.status === 'yaptim' && it.durationSeconds < 15) rec.hizli += 1;
            if (it.durationSeconds > 300) rec.uzun += 1;
          }
          if (it.status === 'zorlandim') rec.zorlandi += 1;
          if (it.status === 'yapamadim') rec.yapamadi += 1;
          if (it.note && rec.notlar.length < 3) rec.notlar.push(it.note);
        }
      }
      return {
        seansSayisi: recent.length,
        toplamDakika: recent.reduce((s, w) => s + (w.durationMinutes || 0), 0),
        ortalamaSeansSonrasiAgriVas: painCnt > 0 ? Math.round((painSum / painCnt) * 10) / 10 : null,
        hareketOzetleri: Object.values(byEx).map((x) => ({
          hareket: x.ad,
          seansSayisi: x.seans,
          ortalamaSureSn: x.sureAdet > 0 ? Math.round(x.toplamSn / x.sureAdet) : null,
          zorlandi: x.zorlandi,
          yapamadi: x.yapamadi,
          hizliGecildi: x.hizli,
          uzunSurdu: x.uzun,
          notlar: x.notlar,
        })),
      };
    })(),
    sonKontroller: (patient.followUps || [])
      .slice(-5)
      .map((f) => ({
        tarih: f.date.slice(0, 10),
        tur: f.type,
        vasAgri: f.vasPainCurrent,
        uyumYuzde: f.adherencePercent,
        zorlanilanHareketler: f.difficultExercises,
        danisanNotu: f.patientFeedback,
      })),
  })}

EGZERSİZ UYUMU & SÜRE TELEMETRİSİ KURALI:
Eğer son30GunEgzersizAnalizi içinde veri varsa: seans sonrası ağrı artışlarını, zorlanılan/yapılamayan hareketleri, 15 sn altında "hızlı geçilen" veya 5 dk üstünde "uzun süren" hareketleri mutlaka biomechanicalInsight, riskAlerts ve recommendedPrinciples bölümlerinde değerlendir. Hızlı geçme veya uzun kalma durumunun ağrı/teknik kaynaklı mı yoksa uygulama kullanımından mı olduğunu fizyoterapistin sorması için net soru önerileri ekle.

EGZERSİZ KATALOĞU (YALNIZCA bu listedeki TAM exerciseId değerlerinden 5-7 adet seç):
${physioCatalogSummary}`;

  const mapParsedResult = (parsed: any, modelUsed?: string, visionCount = 0): ClinicalAnalysisResult => {
    const validIds = new Set(catalog.map((c) => c.id));
    const cleanedPrescription: SuggestedPrescriptionItem[] = Array.isArray(parsed.suggestedPrescription)
      ? parsed.suggestedPrescription.filter((it: SuggestedPrescriptionItem) => validIds.has(it.exerciseId))
      : baseline.suggestedPrescription;

    const filteredRecs: PackageRecommendation[] =
      Array.isArray(parsed.packageRecommendations) && parsed.packageRecommendations.length > 0
        ? parsed.packageRecommendations.filter(
            (r: PackageRecommendation) =>
              patient.anamnesis?.gender === 'Kadin' || r.category !== 'evde_terapi'
          )
        : baseline.packageRecommendations;

    if (
      patient.anamnesis?.gender === 'Kadin' &&
      !filteredRecs.some((r) => r.category === 'evde_terapi')
    ) {
      const homeFallback = baseline.packageRecommendations.find(
        (r) => r.category === 'evde_terapi'
      );
      if (homeFallback) filteredRecs.push(homeFallback);
    }

    const fileVerifications: FileVerificationItem[] = Array.isArray(parsed.fileVerifications)
      ? parsed.fileVerifications.filter((v: any) => v && typeof v.fileName === 'string')
      : [];
    const hasVerifiedMedicalFile = fileVerifications.some(
      (v) => v.verdict === 'gecerli_tibbi_goruntu' || v.verdict === 'gecerli_tibbi_rapor'
    );
    const rawVisionFindings: string[] = Array.isArray(parsed.imagingVisionFindings)
      ? parsed.imagingVisionFindings.filter((s: any) => typeof s === 'string' && s.trim())
      : [];
    const safeVisionFindings = hasVerifiedMedicalFile ? rawVisionFindings : [];

    let safeRiskAlerts: string[] = Array.isArray(parsed.riskAlerts)
      ? [...parsed.riskAlerts]
      : [...baseline.riskAlerts];
    let safeSummary = parsed.summary || baseline.summary;
    const hasAnyAttachedFile = (anm.imaging.images || []).length > 0 || fileVerifications.length > 0;
    if (hasAnyAttachedFile && !hasVerifiedMedicalFile) {
      const noMrWarn =
        'DOĞRULANMIŞ MR/RAPOR YOK: Yüklenen dosyalar geçerli tıbbi görüntü/rapor olarak doğrulanamadığı için radyolojik MR değerlendirmesi yapılmadı.';
      if (!safeRiskAlerts.some((a) => a.includes('DOĞRULANMIŞ MR/RAPOR YOK'))) {
        safeRiskAlerts = [noMrWarn, ...safeRiskAlerts];
      }
      if (!safeSummary.includes('Doğrulanmış MR/röntgen belgesi bulunmadığından')) {
        safeSummary = `Doğrulanmış MR/röntgen belgesi bulunmadığından radyolojik analiz yapılmamıştır; aşağıdaki değerlendirme yalnızca danışanın yazılı anamnez beyanlarına dayanır. ${safeSummary}`;
      }
    }

    return {
      source: 'gemini',
      modelUsed: modelUsed || 'gemini-flash-latest',
      visionImagesAnalyzed: hasVerifiedMedicalFile ? visionCount : 0,
      fileVerifications,
      imagingVisionFindings: safeVisionFindings,
      clinicalScore: baseline.clinicalScore,
      summary: safeSummary,
      biomechanicalInsight: parsed.biomechanicalInsight || baseline.biomechanicalInsight,
      patientFacingReport: parsed.patientFacingReport || baseline.patientFacingReport,
      riskAlerts: safeRiskAlerts,
      contraindicatedMovements: Array.isArray(parsed.contraindicatedMovements)
        ? parsed.contraindicatedMovements
        : baseline.contraindicatedMovements,
      phasedPlan: parsed.phasedPlan || baseline.phasedPlan,
      recommendedPrinciples: Array.isArray(parsed.recommendedPrinciples)
        ? parsed.recommendedPrinciples
        : baseline.recommendedPrinciples,
      packageRecommendations: filteredRecs,
      suggestedPrescription:
        cleanedPrescription.length > 0 ? cleanedPrescription : baseline.suggestedPrescription,
    };
  };

  const downscaleImageBase64 = (
    dataUrl: string,
    maxDim = 1024,
    quality = 0.78
  ): Promise<{ mimeType: string; data: string } | null> =>
    new Promise((resolve) => {
      try {
        const imgEl = new Image();
        imgEl.onload = () => {
          try {
            let { width, height } = imgEl;
            if (!width || !height) return resolve(null);
            if (width > maxDim || height > maxDim) {
              const ratio = Math.min(maxDim / width, maxDim / height);
              width = Math.round(width * ratio);
              height = Math.round(height * ratio);
            }
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(null);
            ctx.drawImage(imgEl, 0, 0, width, height);
            const jpegUrl = canvas.toDataURL('image/jpeg', quality);
            const m = /^data:(image\/jpeg);base64,(.+)$/.exec(jpegUrl);
            resolve(m ? { mimeType: m[1], data: m[2] } : null);
          } catch {
            resolve(null);
          }
        };
        imgEl.onerror = () => resolve(null);
        imgEl.src = dataUrl;
      } catch {
        resolve(null);
      }
    });

  const dataUrlToBlob = (dataUrl: string): Blob | null => {
    const parts = /^data:([^;]+);base64,(.+)$/.exec(dataUrl || '');
    if (!parts) return null;
    try {
      const binary = atob(parts[2]);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      return new Blob([bytes], { type: parts[1] });
    } catch {
      return null;
    }
  };

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Blob read error'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });

  // Extract up to 16 uploaded MR / X-ray / DICOM contact-sheets & PDF reports (staying safely under Vercel 4.5MB JSON budget)
  const rawImageList = (anm.imaging.images || []).slice(0, 16);
  const scaleMaxDim = rawImageList.length > 4 ? 896 : 1024;
  const scaleQuality = rawImageList.length > 4 ? 0.72 : 0.78;
  const visionImages: { name: string; label?: string; mimeType: string; data: string }[] = [];
  const unsupportedFiles: FileVerificationItem[] = [];
  let totalBytes = 0;
  for (const img of rawImageList) {
    let workingDataUrl = img.dataUrl || '';
    const lowerName = (img.name || '').toLowerCase();
    const isLegacyHeic =
      lowerName.endsWith('.heic') ||
      lowerName.endsWith('.heif') ||
      /^data:(image\/heic|image\/heif|image\/heic-sequence|image\/heif-sequence|application\/octet-stream);base64,/i.test(
        workingDataUrl
      );

    let m = /^data:((?:image\/(?!heic|heif)[a-zA-Z0-9.+-]+)|application\/pdf);base64,(.+)$/i.exec(workingDataUrl);
    if (!m && isLegacyHeic) {
      const rawBlob = dataUrlToBlob(workingDataUrl);
      if (rawBlob) {
        try {
          const jpegBlob = await convertHeicBlobToJpeg(rawBlob, 0.82);
          workingDataUrl = await blobToDataUrl(jpegBlob);
          m = /^data:(image\/jpeg);base64,(.+)$/i.exec(workingDataUrl);
        } catch (err) {
          console.warn('AI HEIC convert failed:', img.name, err);
        }
      }
    }

    if (!m) {
      unsupportedFiles.push({
        fileName: img.name || 'yuklenen_dosya',
        verdict: 'okunamiyor',
        detectedContent: 'Desteklenmeyen veya dönüştürülemeyen dosya formatı.',
        clinicalNote: 'Lütfen JPG, PNG, HEIC veya PDF olarak tekrar yükleyin.',
      });
      continue;
    }
    let mimeType = m[1];
    let b64 = m[2];
    if (mimeType.startsWith('image/') && typeof document !== 'undefined') {
      const scaled = await downscaleImageBase64(workingDataUrl, scaleMaxDim, scaleQuality);
      if (scaled && scaled.data.length < b64.length) {
        mimeType = scaled.mimeType;
        b64 = scaled.data;
      }
    }
    if (totalBytes + b64.length > 2_900_000) continue; // keep payload safely below 4.5MB Vercel limit
    totalBytes += b64.length;
    visionImages.push({ name: img.name, label: img.note || img.type, mimeType, data: b64 });
  }

  const withUnsupportedFiles = (result: ClinicalAnalysisResult): ClinicalAnalysisResult => {
    const mergedVerifications = [...(result.fileVerifications || []), ...unsupportedFiles];
    const hasVerifiedMedicalFile = mergedVerifications.some(
      (v) => v.verdict === 'gecerli_tibbi_goruntu' || v.verdict === 'gecerli_tibbi_rapor'
    );
    const warnLines = unsupportedFiles.map(
      (f) => `DOSYA FORMAT UYARISI: '${f.fileName}' okunamıyor (${f.clinicalNote}).`
    );
    let nextAlerts = [...warnLines, ...(result.riskAlerts || [])];
    if (mergedVerifications.length > 0 && !hasVerifiedMedicalFile) {
      const noMrWarn =
        'DOĞRULANMIŞ MR/RAPOR YOK: Yüklenen dosyalar geçerli tıbbi görüntü/rapor olarak doğrulanamadığı için radyolojik MR değerlendirmesi yapılmadı.';
      if (!nextAlerts.some((a) => a.includes('DOĞRULANMIŞ MR/RAPOR YOK'))) {
        nextAlerts = [noMrWarn, ...nextAlerts];
      }
    }
    return {
      ...result,
      fileVerifications: mergedVerifications,
      imagingVisionFindings: hasVerifiedMedicalFile ? result.imagingVisionFindings : [],
      riskAlerts: nextAlerts,
    };
  };

  let fallbackReason = '';

  // 1. Primary (SECURE): Server-side Vercel Proxy (/api/ai-analyze) — API key NEVER exposed to browser!
  // Patient 4-attempt retry loop waits calmly through Google API congestion (up to ~3.5+ minutes across models).
  const retryPlan: { model: string; backoffMs: number; label: string }[] = [
    { model: 'gemini-3.5-flash', backoffMs: 0, label: 'Gemini 3.5 Flash' },
    { model: 'gemini-3-flash-preview', backoffMs: 2500, label: 'Gemini 3 Flash' },
    { model: 'gemini-3.5-flash-lite', backoffMs: 3500, label: 'Gemini 3.5 Flash Lite' },
    { model: 'gemini-flash-lite-latest', backoffMs: 4000, label: 'Gemini Flash Lite' },
  ];
  const attemptErrors: string[] = [];
  const token = getSessionToken();

  for (let i = 0; i < retryPlan.length; i += 1) {
    const attempt = retryPlan[i];
    if (attempt.backoffMs > 0) {
      onProgress?.(
        `Yoğunluk tespit edildi, bekleniyor ve tekrar deneniyor (${i + 1}/${retryPlan.length})...`
      );
      await new Promise((r) => setTimeout(r, attempt.backoffMs));
    }
    onProgress?.(
      `Google Gemini analiz ediyor (${i + 1}/${retryPlan.length} — ${attempt.label})...`
    );

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 62_000);
    try {
      const proxyRes = await fetch('/api/ai-analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: controller.signal,
        body: JSON.stringify({
          prompt,
          images: visionImages,
          preferredModel: attempt.model,
        }),
      });
      window.clearTimeout(timer);

      if (proxyRes.ok) {
        const proxyData = await proxyRes.json();
        if (proxyData?.ok && proxyData?.result) {
          return withUnsupportedFiles(
            mapParsedResult(proxyData.result, proxyData.model, proxyData.visionCount || 0)
          );
        }
        fallbackReason = proxyData?.error || 'Sunucu boş yanıt döndürdü.';
        attemptErrors.push(`${attempt.label}: ${fallbackReason}`);
        continue;
      }

      let errMsg = `HTTP ${proxyRes.status}`;
      try {
        const errJson = await proxyRes.json();
        if (errJson?.error) errMsg = errJson.error;
      } catch {
        // non-JSON (e.g. local Vite 404 or gateway timeout)
      }

      if (proxyRes.status === 404) {
        fallbackReason = 'Yerel geliştirme sunucusunda /api/ai-analyze aktif değil (canlı Vercel sitesinde çalışır).';
        break;
      }
      if (proxyRes.status === 401) {
        fallbackReason = 'Fzt. Hilal oturum doğrulaması yenilenmeli — çıkış yapıp tekrar giriş yapın.';
        break;
      }
      if (proxyRes.status === 413) {
        fallbackReason = 'Yüklenen dosyaların toplam boyutu sunucu limitini (4.5 MB) aştı.';
        break;
      }
      if (proxyRes.status === 400) {
        fallbackReason = errMsg || 'Geçersiz analiz isteği.';
        break;
      }

      attemptErrors.push(`${attempt.label}: ${errMsg}`);
      fallbackReason = attemptErrors.join(' | ');
    } catch (err: any) {
      window.clearTimeout(timer);
      const msg =
        err?.name === 'AbortError'
          ? 'Yanıt beklenenden uzun sürdü (zaman aşımı)'
          : err?.message || 'Sunucu bağlantı hatası.';
      attemptErrors.push(`${attempt.label}: ${msg}`);
      fallbackReason = attemptErrors.join(' | ');
    }
  }

  // 2. Fallback (Local Dev only if user manually provided a key in local settings)
  if (!apiKey.trim()) {
    return withUnsupportedFiles({ ...baseline, fallbackReason });
  }

  const localParts: any[] = [{ text: prompt }];
  visionImages.forEach((img, idx) => {
    localParts.push({
      text: `\n--- EKLİ DOSYA #${idx + 1}: "${img.name}" (${img.mimeType === 'application/pdf' ? 'PDF Belge' : 'Görsel'}) ---`,
    });
    localParts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
  });

  const candidateModels: { model: string; thinkingLevel?: 'minimal' }[] = [
    { model: 'gemini-3-flash-preview', thinkingLevel: 'minimal' },
    { model: 'gemini-3.5-flash', thinkingLevel: 'minimal' },
    { model: 'gemini-3.5-flash-lite' },
    { model: 'gemini-flash-lite-latest' },
  ];
  let localKeyErr = '';
  for (const { model, thinkingLevel } of candidateModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: localParts }],
            generationConfig: {
              responseMimeType: 'application/json',
              temperature: 0.15,
              maxOutputTokens: 8192,
              ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
            },
          }),
        }
      );
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        localKeyErr = `${model}: HTTP ${res.status}${errBody.includes('API_KEY_INVALID') ? ' (Geçersiz API Key)' : ''}`;
        continue;
      }
      const data = await res.json();
      const rawText: string = (data?.candidates?.[0]?.content?.parts || [])
        .map((p: any) => (typeof p?.text === 'string' && !p?.thought ? p.text : ''))
        .join('');
      const cleanedText = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleanedText);
      return withUnsupportedFiles(mapParsedResult(parsed, model, visionImages.length));
    } catch (err: any) {
      localKeyErr = `${model}: ${err?.message || 'Hata'}`;
      // try next model
    }
  }
  return withUnsupportedFiles({ ...baseline, fallbackReason: localKeyErr || fallbackReason || 'Gemini AI yanıt vermedi.' });
}
