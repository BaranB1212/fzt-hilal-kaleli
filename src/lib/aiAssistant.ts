import { ExerciseItem, Patient } from '../types/clinic';
import { describePainAreas, painCategorySet } from '../components/BodyMap';
import { getSessionToken } from './security';
import { convertHeicBlobToJpeg } from './storage';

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
  selectionReason?: string; // Fizyoterapiste neden bu hareketin seÃ§ildiÄŸini aÃ§Ä±klayan not
}

export interface ClinicalScoreBreakdown {
  overallScore: number; // 0-100
  riskLevel: 'DÃ¼ÅŸÃ¼k Risk' | 'Orta Risk' | 'YÃ¼ksek Klinik Dikkat';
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
  patientFacingReport: string; // DanÄ±ÅŸana gÃ¶nderilecek, 1. tekil ÅŸahÄ±s Fzt. Hilal Kaleli imzalÄ± profesyonel rapor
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
      ? 'YÃ¼ksek Klinik Dikkat'
      : rfCount === 1 || latestVas >= 5
        ? 'Orta Risk'
        : 'DÃ¼ÅŸÃ¼k Risk';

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
        'DanÄ±ÅŸan henÃ¼z anamnez formunu doldurmamÄ±ÅŸ. Ã–nce kiÅŸiye Ã¶zel anamnez linkini paylaÅŸmanÄ±z Ã¶nerilir.',
      biomechanicalInsight: 'Biyomekanik deÄŸerlendirme iÃ§in boy, kilo, aÄŸrÄ± haritasÄ± ve MR bilgisi bekleniyor.',
      patientFacingReport: '',
      riskAlerts: ['Anamnez verisi eksik.'],
      contraindicatedMovements: ['Anamnez tamamlanmadan egzersiz yÃ¼klemesi yapÄ±lmamalÄ±dÄ±r.'],
      phasedPlan: {
        phase1: 'Anamnez & MR incelemesi',
        phase2: 'Ä°lk faz egzersiz reÃ§etesi',
        progressionCriteria: 'Form onayÄ± sonrasÄ±',
      },
      recommendedPrinciples: ['Anamnez ve hekim kÄ±sÄ±tlarÄ± alÄ±ndÄ±ktan sonra program oluÅŸturulmalÄ±dÄ±r.'],
      packageRecommendations: [],
      suggestedPrescription: [],
    };
  }

  // Red flags & medical restrictions
  const rf = anm.redFlags;
  if (rf.idrarDiskiKontrolKaybi)
    riskAlerts.push('KRÄ°TÄ°K KIRMIZI BAYRAK: Ä°drar/dÄ±ÅŸkÄ± kontrol bozukluÄŸu bildirildi â€” acil hekim deÄŸerlendirmesi gerekir!');
  if (rf.gucKaybi)
    riskAlerts.push('KÄ±rmÄ±zÄ± Bayrak: Ani gÃ¼Ã§ kaybÄ± bildirildi; nÃ¶rolojik muayene teyidi Ã¶nemlidir.');
  if (rf.uyusmaKarincalanma)
    riskAlerts.push('UyuÅŸma/karÄ±ncalanma mevcut; sinir gerilimini artÄ±ran agresif germe ve fleksiyondan kaÃ§Ä±nÄ±n.');
  if (rf.geceAgrisi)
    riskAlerts.push('Gece uyandÄ±ran aÄŸrÄ± mevcut; inflamatuar/medikal sÃ¼reÃ§ yÃ¶nÃ¼nden takip edilmelidir.');
  if (anm.imaging.hasMR && anm.imaging.mrRecency === '1_yildan_eski')
    riskAlerts.push('MR gÃ¶rÃ¼ntÃ¼sÃ¼ 1 yÄ±ldan eski; gÃ¼ncel semptomlarla korelasyonu deÄŸerlendirilmelidir.');
  if (anm.doctorRestrictions) {
    riskAlerts.push(`Doktor KÄ±sÄ±tÄ±: ${anm.doctorRestrictions}`);
    contraindicated.push(anm.doctorRestrictions);
  }
  if (anm.pregnancy.isApplicable) {
    if (anm.pregnancy.doctorApproval !== 'evet') {
      riskAlerts.push('Hamilelik/doÄŸum sonrasÄ± vakada kadÄ±n doÄŸum hekimi egzersiz onayÄ± henÃ¼z teyit edilmemiÅŸ!');
    }
    contraindicated.push('20. haftadan sonra uzun sÄ±rtÃ¼stÃ¼ dÃ¼z yatÄ±ÅŸ, Valsalva (nefes tutma), yÃ¼ksek darbeli zÄ±plama ve derin karÄ±n sÄ±kÄ±ÅŸtÄ±rmalarÄ±.');
  }

  const painCat = painCategorySet(anm.painAreas);
  if (painCat.has('diz')) {
    contraindicated.push('90Â° altÄ± derin squat, diz Ã¼zerine ani dÃ¶nme (pivot) ve yÃ¼ksek darbeli sÄ±Ã§ramalar.');
  }
  if (painCat.has('bel')) {
    contraindicated.push('AÄŸÄ±r yÃ¼kle belden Ã¶ne bÃ¼kÃ¼lme, kontrolsÃ¼z ani omurga rotasyonlarÄ±.');
  }
  if (painCat.has('omuz')) {
    contraindicated.push('AÄŸrÄ±lÄ± aÃ§Ä±da baÅŸ Ã¼stÃ¼ pres ve omuz baÅŸÄ±nÄ± Ã¶ne iten dar tutuÅŸ itiÅŸler.');
  }

  // Principles
  if (anm.vasPainActivity >= 7) {
    principles.push('YÃ¼ksek aktivite aÄŸrÄ±sÄ± (VAS â‰¥ 7): Ä°lk 1â€“2 hafta izometrik aktivasyon ve aÄŸrÄ± modÃ¼lasyonu (RPE 4â€“5) Ã¶nceliklidir.');
  } else {
    principles.push('KontrollÃ¼ progresif yÃ¼kleme: HaftalÄ±k VAS ve uyum oranÄ±na gÃ¶re 2. haftadan itibaren tekrar/direnÃ§ artÄ±rÄ±labilir.');
  }
  if (anm.dailySittingHours >= 8) {
    principles.push(`GÃ¼nde ${anm.dailySittingHours} saat oturma: Torasik mobilite + saat baÅŸÄ± 2 dk mikro-mola ergonomisi ÅŸarttÄ±r.`);
  }
  if (anm.bmi >= 27) {
    principles.push(`BKÄ° ${anm.bmi}: Eklem dostu, dÃ¼ÅŸÃ¼k darbeli ve kalÃ§a/core stabilizasyonu odaklÄ± yÃ¼kleme seÃ§ilmelidir.`);
  }

  // Pick matching clinical exercises
  const physioOnly = catalog.filter((e) => e.domain !== 'fitness');
  const matched = physioOnly.filter((ex) => {
    if (!isExerciseSafeForPatient(ex, anm)) return false;
    if (conditionMatchScore(ex, derivePatientConditionTags(anm)) < 0) return false;
    if (painCat.has('diz')) {
      if (ex.region === 'Bacak & Diz' || ex.region === 'KalÃ§a') return true;
    }
    if (painCat.has('bel') || painCat.has('kalca')) {
      if (ex.region === 'Bel & Omurga' || ex.region === 'KalÃ§a') return true;
    }
    if (painCat.has('boyun') || painCat.has('sirt')) {
      if (ex.region === 'Boyun' || ex.region === 'SÄ±rt & PostÃ¼r') return true;
    }
    if (painCat.has('omuz')) {
      if (ex.region === 'Omuz' || ex.region === 'SÄ±rt & PostÃ¼r') return true;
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
    frequency: `Haftada ${Math.min(5, Math.max(3, anm.fitness.weeklyDaysAvailable || 4))} gÃ¼n`,
    daysOfWeek: ['Pzt', 'Ã‡ar', 'Cum', 'Paz'],
    customNote: ex.instructions[0] || ex.cautions,
    selectionReason: `${ex.region} bÃ¶lgesi iÃ§in eklem koruyucu stabilizasyon ve aÄŸrÄ±sÄ±z mobilite desteÄŸi.`,
  }));

  const areaNames = describePainAreas(anm.painAreas, anm.painIntensity) || 'Genel';
  const summary = `${patient.fullName} (${anm.heightCm} cm, ${anm.weightKg} kg, BKÄ° ${anm.bmi}) iÃ§in birincil ÅŸikayet bÃ¶lgeleri: ${areaNames}. Ä°stirahat VAS: ${anm.vasPainRest}/10, Aktivite VAS: ${anm.vasPainActivity}/10. ${anm.doctorDiagnosis ? `Hekim tanÄ±sÄ±: ${anm.doctorDiagnosis}.` : ''} KÄ±sÄ±tlarÄ±na ve hedefine uygun ${suggestedPrescription.length} hareketlik fazlÄ± klinik reÃ§ete taslaÄŸÄ± oluÅŸturuldu.`;

  const biomechanicalInsight = `Meslek (${anm.occupation || 'Belirtilmedi'}) ve gÃ¼nlÃ¼k ${anm.dailySittingHours} saat oturma paterni gÃ¶z Ã¶nÃ¼ne alÄ±ndÄ±ÄŸÄ±nda, ilgili eklem Ã§evresi stabilizatÃ¶r kaslarÄ±n aktive edilmesi ve aÄŸrÄ±sÄ±z hareket aÃ§Ä±klÄ±ÄŸÄ±nÄ±n korunmasÄ± temel Ã¶nceliktir.`;

  const firstName = patient.fullName.split(' ')[0];
  const patientFacingReport = `Sevgili ${firstName},

PaylaÅŸmÄ±ÅŸ olduÄŸunuz detaylÄ± saÄŸlÄ±k geÃ§miÅŸiniz, aÄŸrÄ± haritanÄ±z${anm.imaging.hasMR ? ` ve ${anm.imaging.mrRegion || 'MR'} bulgularÄ±nÄ±z` : ''} tarafÄ±mdan titizlikle incelenmiÅŸtir.

Mevcut deÄŸerlendirmemizde Ã¶zellikle ${areaNames} bÃ¶lgesindeki yÃ¼klenmeyi azaltmayÄ± ve gÃ¼nlÃ¼k yaÅŸamÄ±nÄ±zdaki hareket kalitenizi gÃ¼venle artÄ±rmayÄ± hedefliyoruz. ${anm.doctorDiagnosis ? `Hekiminizin koyduÄŸu "${anm.doctorDiagnosis}" tanÄ±sÄ±` : 'Åžikayetlerinizin sÃ¼resi ve karakteri'} doÄŸrultusunda, ilk 2 haftalÄ±k sÃ¼reÃ§te eklemi zorlamadan Ã§evredeki destekleyici kaslarÄ± aktive eden ve aÄŸrÄ±yÄ± kontrol altÄ±na alan temel bir protokol hazÄ±rladÄ±m.

${anm.doctorRestrictions ? `Bu sÃ¼reÃ§te Ã¶zellikle "${anm.doctorRestrictions}" kuralÄ±na titizlikle uymanÄ±z Ã§ok Ã¶nemlidir. ` : ''}Egzersizlerinizi nefesinizi tutmadan, kontrollÃ¼ ve aÄŸrÄ±sÄ±z eklem aÃ§Ä±klÄ±ÄŸÄ±nda uygulamanÄ±zÄ± rica ediyorum. HaftalÄ±k kontrollerinizde aÄŸrÄ± seviyenize ve uyumunuza gÃ¶re programÄ±mÄ±zÄ± adÄ±m adÄ±m bir Ã¼st seviyeye taÅŸÄ±yacaÄŸÄ±z.

SaÄŸlÄ±klÄ± ve aÄŸrÄ±sÄ±z gÃ¼nler dilerim,
Fzt. Hilal Kaleli`;

  // Smart Package & Extra Service Recommendations (Gender + Clinical Story Aware)
  const packageRecommendations: PackageRecommendation[] = [];
  const isFemale = anm.gender === 'Kadin';
  const isChronicOrComplex =
    anm.vasPainActivity >= 6 ||
    anm.imaging.hasMR ||
    anm.surgeryRecommended === 'ameliyat_oldu' ||
    anm.painAreas.length >= 3 ||
    /ay|yÄ±l|kronik|fÄ±tÄ±k|meniskÃ¼s|skolyoz/i.test(`${anm.symptomDuration} ${anm.doctorDiagnosis} ${anm.chiefComplaint}`);

  if (anm.pregnancy.isApplicable) {
    packageRecommendations.push({
      packageTitle: 'Hamilelik & DoÄŸum SonrasÄ± Fizyoterapi (4â€“12 HaftalÄ±k Takip)',
      category: 'online',
      suggestedDuration: '3 Ay / Trimester Boyu',
      reason: 'Gebelik haftasÄ± ilerledikÃ§e biyomekanik deÄŸiÅŸtiÄŸi iÃ§in dÃ¼zenli aylÄ±k/trimester bazlÄ± takip en gÃ¼venli ve verimli pakettir.',
      priority: 'birincil',
    });
  } else if (isChronicOrComplex) {
    packageRecommendations.push({
      packageTitle: '3 AylÄ±k KapsamlÄ± Omurga, PostÃ¼r & Rehab Paketi (12 Hafta)',
      category: 'online',
      suggestedDuration: '12 Hafta (3 Ay)',
      reason: `Kronik/yapÄ±sal bulgu, MR Ã¶ykÃ¼sÃ¼ veya yÃ¼ksek aktivite aÄŸrÄ±sÄ± (${anm.vasPainActivity}/10) nedeniyle doku adaptasyonu iÃ§in 12 haftalÄ±k fazlÄ± takip Ã¶nerilir.`,
      priority: 'birincil',
    });
  } else {
    packageRecommendations.push({
      packageTitle: 'AylÄ±k Online Fizyoterapi & Rehabilitasyon (4 Hafta)',
      category: 'online',
      suggestedDuration: '4 Hafta',
      reason: 'HaftalÄ±k kontrol ve canlÄ± rehberli egzersiz takibi ile ilk 4 haftada belirgin semptom kontrolÃ¼ hedeflenebilir.',
      priority: 'birincil',
    });
  }

  // Only recommend Home-Visit Manual Therapy / TENS / Percussive Massage for FEMALE patients
  if (isFemale) {
    if (anm.vasPainActivity >= 6 || /fÄ±tÄ±k|spazm|tutulma|meniskÃ¼s|omuz/i.test(`${anm.doctorDiagnosis} ${anm.chiefComplaint}`)) {
      packageRecommendations.push({
        packageTitle:
          anm.vasPainActivity >= 7 || anm.imaging.hasMR
            ? 'Evde KapsamlÄ± Fizik Tedavi & Manuel Terapi (10â€™lu Paket)'
            : 'Evde Manuel Terapi + Elektroterapi (5â€™li Paket)',
        category: 'evde_terapi',
        suggestedDuration: anm.vasPainActivity >= 7 ? '10 Seans' : '5 Seans',
        reason:
          'KadÄ±n danÄ±ÅŸanda belirgin aÄŸrÄ±/spazm ve MR/eklem Ã¶ykÃ¼sÃ¼ mevcut. Online egzersize ek olarak evde manuel terapi + TENS elektroterapi + perkÃ¼sif masaj kombinasyonu iyileÅŸmeyi ciddi oranda hÄ±zlandÄ±rÄ±r.',
        priority: 'ek_hizmet',
      });
    } else {
      packageRecommendations.push({
        packageTitle: 'Evde Tek Deneme SeansÄ± veya 5â€™li TENS & PerkÃ¼sif Masaj Paketi',
        category: 'evde_terapi',
        suggestedDuration: '1 veya 5 Seans',
        reason:
          'KadÄ±n danÄ±ÅŸanda kas gerginliÄŸini hÄ±zlÄ± Ã§Ã¶zmek ve programa motivasyonlu baÅŸlamak iÃ§in evde tek deneme seansÄ± veya 5â€™li TENS + masaj tabancasÄ± paketi Ã¶nerilebilir.',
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
      : ['AÄŸrÄ±yÄ± 3/10 Ã¼zerine Ã§Ä±karan veya ertesi gÃ¼n eklem sertliÄŸi yapan ani yÃ¼klemeler.'],
    phasedPlan: {
      phase1: 'Hafta 1â€“2: AÄŸrÄ± modÃ¼lasyonu, izometrik/dÃ¼ÅŸÃ¼k yÃ¼k aktivasyonu, nefes ve postÃ¼r farkÄ±ndalÄ±ÄŸÄ± (RPE 4â€“5).',
      phase2: 'Hafta 3â€“4: KontrollÃ¼ eksantrik/konsantrik kuvvetlendirme, fonksiyonel gÃ¼nlÃ¼k yaÅŸam hareketlerine geÃ§iÅŸ (RPE 6â€“7).',
      progressionCriteria: 'Aktivite VAS skorunun â‰¤ 3/10 seviyesine inmesi, program uyumunun â‰¥ %80 olmasÄ± ve egzersiz sonrasÄ± ertesi gÃ¼n aÄŸrÄ± artÄ±ÅŸÄ± olmamasÄ±.',
    },
    recommendedPrinciples: principles,
    packageRecommendations,
    suggestedPrescription,
  };
}


// ===== Klinik durum bazlÄ± egzersiz gÃ¼venlik filtresi =====
export function derivePatientConditionTags(anm: NonNullable<Patient['anamnesis']>): string[] {
  const tags = new Set<string>();
  const text = `${anm.doctorDiagnosis || ''} ${anm.chiefComplaint || ''} ${anm.imaging?.mrSummary || ''} ${anm.imaging?.mrRegion || ''}`.toLocaleLowerCase('tr-TR');
  if (anm.pregnancy?.isApplicable && anm.pregnancy.status === 'hamile') tags.add('hamilelik');
  if (anm.pregnancy?.isApplicable && anm.pregnancy.status === 'dogum_sonrasi') tags.add('dogum_sonrasi');
  if (/bel fÄ±tÄ±|lomber|l[1-5][- ]?l?[1-5s]|l5-?s1|disk herni|siyatik|bel kayma|spondilo/.test(text)) tags.add('bel_fitigi');
  if (/boyun fÄ±tÄ±|servikal|c[1-7][- ]?c?[1-7]|boyun dÃ¼zleÅŸ/.test(text)) tags.add('boyun_fitigi');
  if (/skolyoz|scolio/.test(text)) tags.add('skolyoz');
  if (/kifoz|kambur|postÃ¼r|masa baÅŸÄ±|boyun dÃ¼zleÅŸ/.test(text) || (anm.focusAreas || []).includes('postur')) tags.add('kifoz_postur');
  if (/menisk|diz|Ã¶n Ã§apraz|acl|kondromalaz|patell/.test(text)) tags.add('diz_meniskus');
  if (/omuz|rotator|impingement|sÄ±kÄ±ÅŸma|donuk omuz|frozen|supraspinat/.test(text)) tags.add('omuz');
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
  apiKey: string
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
        if (painCats.has('diz') && (e.region === 'Bacak & Diz' || e.region === 'KalÃ§a')) s += 6;
        if ((painCats.has('bel') || painCats.has('kalca')) && (e.region === 'Bel & Omurga' || e.region === 'KalÃ§a' || e.region === 'Core & Stabilizasyon')) s += 6;
        if ((painCats.has('boyun') || painCats.has('sirt')) && (e.region === 'Boyun' || e.region === 'SÄ±rt & PostÃ¼r')) s += 6;
        if (painCats.has('omuz') && (e.region === 'Omuz' || e.region === 'SÄ±rt & PostÃ¼r')) s += 6;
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

  const prompt = `Sen Fizyoterapist Hilal Kaleli'nin kliniÄŸinde 15+ yÄ±l deneyimli, kanÄ±ta dayalÄ± Ã§alÄ±ÅŸan kÄ±demli bir Ortopedik, Omurga, Spor & KadÄ±n SaÄŸlÄ±ÄŸÄ± Uzman Fizyoterapistisin (MSc PT).
GÃ¶revin: DanÄ±ÅŸanÄ±n anamnezini ve EKLÄ° TÃœM GÃ–RSEL / PDF / DICOM DOSYALARINI gerÃ§ek gÃ¶zle, sÄ±fÄ±r uydurma (sÄ±fÄ±r halÃ¼sinasyon) prensibiyle analiz etmek.

Ã‡OK KRÄ°TÄ°K â€” DOSYA DOÄžRULAMA VE SAHTE/Ä°LGÄ°SÄ°Z BELGE TESPÄ°T PROTOKOLÃœ (ASLA Ä°HLAL ETME):
1. Sana ekte gÃ¶nderilen her bir dosyayÄ± ("EKLÄ° DOSYA #1", "#2"...) Ã–NCE gerÃ§ekte ne olduÄŸuna bakarak doÄŸrula:
   - GerÃ§ek bir tÄ±bbi gÃ¶rÃ¼ntÃ¼ mÃ¼ (MR kesiti, 4x4 DICOM MR serisi mozaiÄŸi, RÃ¶ntgen, BT, USG, postÃ¼r fotoÄŸrafÄ±)? -> verdict: "gecerli_tibbi_goruntu"
   - GerÃ§ek bir tÄ±bbi rapor mu (e-NabÄ±z Ã§Ä±ktÄ±sÄ±, radyoloji MR/rÃ¶ntgen raporu, doktor epikrizi, fizik tedavi/ortopedi raporu)? -> verdict: "gecerli_tibbi_rapor"
   - Ä°lgisiz/sahte bir dosya mÄ± (fatura, CV, ders notu, sÃ¶zleÅŸme, rastgele metin PDF'i, manzara/oda/nesne/selfie/bilgisayar ekranÄ±/alakasÄ±z fotoÄŸraf)? -> verdict: "gecersiz_sahte_belge"
   - AÅŸÄ±rÄ± bulanÄ±k veya tamamen okunaksÄ±z mÄ±? -> verdict: "okunamiyor"
2. SAHTE VEYA Ä°LGÄ°SÄ°Z DOSYA YAKALARSAN:
   - ASLA anamnezdeki yazılı "mrSummary" / "rontgen" alanlarını kopyalayıp sanki ekli dosyada görmüşsün gibi "imagingVisionFindings" veya "summary" içine MR bulgusu olarak YAZMA!
   - Doğrulanmış hiçbir tıbbi dosya ("gecerli_tibbi_goruntu" veya "gecerli_tibbi_rapor") yoksa "imagingVisionFindings" kesinlikle BOŞ DİZİ [] olmalıdır; "summary" başında "Doğrulanmış MR/röntgen belgesi bulunmadığından radyolojik analiz yapılmamıştır; değerlendirme yalnızca danışanın sözlü/yazılı anamnez beyanlarına dayanır." uyarısı yer almalı ve "summary" / "patientFacingReport" içinde MR/röntgen yorumu yapılmamalıdır.
   - "detectedContent" alanÄ±na dosyanÄ±n iÃ§inde GERÃ‡EKTE ne gÃ¶rdÃ¼ÄŸÃ¼nÃ¼/okuduÄŸunu dÃ¼rÃ¼stÃ§e yaz (Ã¶r: "Bu PDF bir elektrik faturasÄ± / CV / alakasÄ±z belge olup tÄ±bbi rapor deÄŸildir; Ã¼zerinde '...' yazmaktadÄ±r" veya "Bu gÃ¶rsel bir oda/masa/ekran gÃ¶rÃ¼ntÃ¼sÃ¼ fotoÄŸrafÄ±dÄ±r, MR veya rÃ¶ntgen deÄŸildir").
   - "riskAlerts" dizisinin EN BAÅžINA ÅŸu uyarÄ±yÄ± ekle: "GEÃ‡ERSÄ°Z DOSYA UYARISI: '[dosya adÄ±]' tÄ±bbi gÃ¶rÃ¼ntÃ¼ veya rapor deÄŸildir ([gerÃ§ekte ne olduÄŸu]). DanÄ±ÅŸandan doÄŸru MR/rÃ¶ntgen veya e-NabÄ±z raporunu yÃ¼klemesi istenmelidir."
3. GERÃ‡EK MR / DICOM SERÄ°SÄ° (4x4 NUMARALI KESÄ°T MOZAÄ°ÄžÄ°) VEYA GERÃ‡EK PDF RAPORU VARSA:
   - PDF'teki tÄ±bbi metni gerÃ§ekten oku (rapor tarihi, Ã§ekilen bÃ¶lge, radyolog sonuÃ§ cÃ¼mleleri, disk seviyeleri L4-L5/C5-C6, meniskÃ¼s grade, baÄŸ/tendon bulgularÄ± vb.) ve kelimesi kelimesine sadÄ±k kalarak Ã¶zetle.
   - DICOM kesit mozaiÄŸi varsa kesit numaralarÄ±na atÄ±f yap (Ã¶r: "Kesit #12-#18 arasÄ± sagittal kesitlerde..."). GÃ¶rÃ¼ntÃ¼de gerÃ§ekten seÃ§ilemeyen detayÄ± uydurma; fizyoterapi Ã¶n-deÄŸerlendirme sÄ±nÄ±rÄ± iÃ§inde kal.
4. KLÄ°NÄ°K EGZERSÄ°Z REÃ‡ETESÄ° KURALLARI:
   - Hamilelik/doÄŸum sonrasÄ± varsa SADECE HamilelikGÃ¼venli:Evet egzersizleri seÃ§.
   - Doktorun yasakladÄ±ÄŸÄ± hareketlerle Ã§eliÅŸen hiÃ§bir egzersizi koyma.
   - DanÄ±ÅŸanÄ±n haftalÄ±k mÃ¼sait gÃ¼n sayÄ±sÄ±na (${anm.fitness.weeklyDaysAvailable || 3} gÃ¼n), evdeki ekipmanlarÄ±na (${anm.fitness.availableEquipment.join(', ') || 'EkipmansÄ±z'}), aÄŸrÄ± haritasÄ±na ve GERÃ‡EKTEN DOÄžRULANMIÅž MR/rapor bulgularÄ±na gÃ¶re 6-7 hareketlik fazlÄ± program oluÅŸtur (1-2 "isinma", 3-4 "ana", 1 "soguma"). MÃ¼mkÃ¼n olduÄŸunca "HD-Video" etiketli hareketleri Ã¶nceliklendir.
   - Her hareketin "selectionReason" ve "customNote" alanÄ±nda GENEL LAF YAZMA; bu danÄ±ÅŸanÄ±n tam ÅŸikayetine, aÄŸrÄ± ÅŸiddetine (VAS ${anm.vasPainActivity}/10), mesleÄŸine veya MR bulgusuna Ã¶zel klinik gerekÃ§e yaz.
5. DanÄ±ÅŸana gÃ¶nderilecek "patientFacingReport" metninde ASLA "yapay zeka", "AI", "sistem", "algoritma" kelimeleri geÃ§mesin; tamamen Fzt. Hilal Kaleli'nin kendi kaleminden 1. tekil ÅŸahÄ±sla yazÄ±lmÄ±ÅŸ, "SaÄŸlÄ±klÄ± ve aÄŸrÄ±sÄ±z gÃ¼nler dilerim,\nFzt. Hilal Kaleli" imzasÄ±yla bitsin. EÄŸer geÃ§ersiz/sahte dosya yÃ¼klendiyse raporda danÄ±ÅŸana nazikÃ§e "YÃ¼klediÄŸiniz bazÄ± dosyalar tÄ±bbi gÃ¶rÃ¼ntÃ¼/rapor olarak okunamadÄ±ÄŸÄ± iÃ§in lÃ¼tfen e-NabÄ±z raporunuzu veya MR gÃ¶rÃ¼ntÃ¼lerinizi tekrar paylaÅŸÄ±nÄ±z" notunu ekle.

YALNIZCA geÃ§erli bir JSON objesi dÃ¶ndÃ¼r (markdown kod bloÄŸu olmadan):
{
  "summary": "5-6 cÃ¼mlelik derin klinik deÄŸerlendirme (yalnÄ±zca Fzt. Hilal Kaleli gÃ¶rÃ¼r; anamnez + doÄŸrulanan MR/rapor bulgularÄ± korelasyonuyla)",
  "fileVerifications": [
    {
      "fileName": "ekli dosyanÄ±n tam adÄ±",
      "verdict": "gecerli_tibbi_goruntu | gecerli_tibbi_rapor | gecersiz_sahte_belge | okunamiyor",
      "detectedContent": "Bu dosyanÄ±n iÃ§inde GERÃ‡EKTE ne gÃ¶rdÃ¼ÄŸÃ¼nÃ¼n / okuduÄŸunun somut aÃ§Ä±klamasÄ±",
      "clinicalNote": "GeÃ§erli tÄ±bbi belge ise fizyoterapi klinik bulgusu; geÃ§ersiz ise 'TÄ±bbi belge olmadÄ±ÄŸÄ± iÃ§in klinik analize dahil edilmedi.'"
    }
  ],
  "imagingVisionFindings": ["YalnÄ±zca gecerli_tibbi_goruntu veya gecerli_tibbi_rapor olarak doÄŸrulanmÄ±ÅŸ ekli dosyalardan gerÃ§ekten okunan bulgular. DoÄŸrulanmÄ±ÅŸ tÄ±bbi dosya yoksa KESÄ°NLÄ°KLE boÅŸ dizi [] dÃ¶ndÃ¼r; anamnezdeki yazÄ±lÄ± MR metnini buraya kopyalama."],
  "biomechanicalInsight": "3-4 cÃ¼mlelik postÃ¼r, mesleki yÃ¼klenme, oturma sÃ¼resi, BKÄ° ve kinetik zincir iliÅŸkisi analizi",
  "patientFacingReport": "DanÄ±ÅŸana doÄŸrudan gÃ¶nderilecek, Fzt. Hilal Kaleli'nin kendi Ã¼slubuyla yazÄ±lmÄ±ÅŸ 4 paragraflÄ±k kapsamlÄ± TÃ¼rkÃ§e deÄŸerlendirme raporu.",
  "riskAlerts": ["geÃ§ersiz dosya uyarÄ±larÄ±, kÄ±rmÄ±zÄ± bayraklar, MR gÃ¼ncelliÄŸi, doktor kÄ±sÄ±tlarÄ±"],
  "contraindicatedMovements": ["bu danÄ±ÅŸanÄ±n kesinlikle kaÃ§Ä±nmasÄ± gereken 3-5 spesifik hareket veya gÃ¼nlÃ¼k yaÅŸam alÄ±ÅŸkanlÄ±ÄŸÄ±"],
  "phasedPlan": {
    "phase1": "Hafta 1-2: Somut hedef, yÃ¼kleme stratejisi (RPE/VAS sÄ±nÄ±rÄ±) ve gÃ¼nlÃ¼k yaÅŸam ergonomisi",
    "phase2": "Hafta 3-4: Progresyon hedefleri, direnÃ§/tekrar artÄ±ÅŸÄ± ve fonksiyonel geÃ§iÅŸ",
    "progressionCriteria": "Faz geÃ§iÅŸ iÃ§in objektif klinik kriterler (VAS, ertesi gÃ¼n reaksiyonu, uyum %)"
  },
  "recommendedPrinciples": ["4-5 somut, bu vakaya Ã¶zel fizyoterapi ve ergonomi prensibi"],
  "packageRecommendations": [
    {
      "packageTitle": "Ã–nerilen paket adÄ±",
      "category": "online | evde_terapi",
      "suggestedDuration": "Ã¶rn: 12 Hafta veya 5 Seans",
      "reason": "KRÄ°TÄ°K KURAL: DanÄ±ÅŸan ERKEK ise ASLA evde_terapi Ã¶nerme, sadece 1 online paket Ã¶ner! DanÄ±ÅŸan KADIN ise MUTLAKA 1 online + 1 evde_terapi paketi Ã¶ner!",
      "priority": "birincil | ek_hizmet"
    }
  ],
  "suggestedPrescription": [
    {
      "exerciseId": "aÅŸaÄŸÄ±daki katalogdan seÃ§ilen TAM id",
      "block": "isinma | ana | soguma",
      "sets": "3",
      "reps": "12",
      "holdSeconds": "3 sn",
      "restSeconds": "45 sn",
      "tempo": "2-2-3",
      "rpe": "RPE 6/10",
      "frequency": "Haftada 4 gÃ¼n",
      "daysOfWeek": ["Pzt", "Ã‡ar", "Cum", "Paz"],
      "customNote": "Bu danÄ±ÅŸana Ã¶zel TÃ¼rkÃ§e yapÄ±lÄ±ÅŸ, nefes, aÄŸrÄ± sÄ±nÄ±rÄ± ve form ipucu",
      "selectionReason": "Fizyoterapiste bu hareketin neden bu vakada seÃ§ildiÄŸini aÃ§Ä±klayan somut klinik gerekÃ§e"
    }
  ]
}

DANIÅžAN DOSYASI (TAM ANAMNEZ):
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

EGZERSÄ°Z KATALOÄžU (YALNIZCA bu listedeki TAM exerciseId deÄŸerlerinden 5-7 adet seÃ§):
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

  // Extract up to 16 uploaded MR / X-ray / DICOM contact-sheets & PDF reports (staying under Vercel 4MB JSON budget)
  const visionImages: { name: string; label?: string; mimeType: string; data: string }[] = [];
  const unsupportedFiles: FileVerificationItem[] = [];
  let totalBytes = 0;
  for (const img of (anm.imaging.images || []).slice(0, 16)) {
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
      const scaled = await downscaleImageBase64(workingDataUrl);
      if (scaled && scaled.data.length < b64.length) {
        mimeType = scaled.mimeType;
        b64 = scaled.data;
      }
    }
    if (totalBytes + b64.length > 3_500_000) continue; // keep payload safely below 4.5MB Vercel limit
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
  try {
    const token = getSessionToken();
    const proxyRes = await fetch('/api/ai-analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ prompt, images: visionImages }),
    });
    if (proxyRes.ok) {
      const proxyData = await proxyRes.json();
      if (proxyData?.ok && proxyData?.result) {
        return withUnsupportedFiles(mapParsedResult(proxyData.result, proxyData.model, proxyData.visionCount || 0));
      }
      fallbackReason = proxyData?.error || 'Sunucu boş yanıt döndürdü.';
    } else {
      let errMsg = `HTTP ${proxyRes.status}`;
      try {
        const errJson = await proxyRes.json();
        if (errJson?.error) errMsg = errJson.error;
      } catch {
        // non-JSON (e.g. local Vite 404)
      }
      fallbackReason =
        proxyRes.status === 404
          ? 'Yerel geliştirme sunucusunda /api/ai-analyze aktif değil (canlı Vercel sitesinde çalışır).'
          : proxyRes.status === 401
            ? 'Fzt. Hilal oturum doğrulaması yenilenmeli — çıkış yapıp tekrar giriş yapın.'
            : proxyRes.status === 413
              ? 'Yüklenen dosyaların toplam boyutu sunucu limitini (4.5 MB) aştı.'
              : errMsg;
    }
  } catch (err: any) {
    fallbackReason = err?.message || 'Sunucu bağlantı hatası.';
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
