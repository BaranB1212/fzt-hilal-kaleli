import { ExerciseItem, Patient } from '../types/clinic';
import { getRegionLabel } from '../components/BodyMap';
import { getSessionToken } from './security';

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

export interface ClinicalAnalysisResult {
  source: 'gemini' | 'local';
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

  const painSet = new Set(anm.painAreas);
  if (painSet.has('sag_diz') || painSet.has('sol_diz')) {
    contraindicated.push('90° altı derin squat, diz üzerine ani dönme (pivot) ve yüksek darbeli sıçramalar.');
  }
  if (painSet.has('bel') || painSet.has('sakroiliak')) {
    contraindicated.push('Ağır yükle belden öne bükülme, kontrolsüz ani omurga rotasyonları.');
  }
  if (painSet.has('sag_omuz') || painSet.has('sol_omuz')) {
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
    if (anm.pregnancy.isApplicable && !ex.pregnancySafe) return false;
    if (painSet.has('sag_diz') || painSet.has('sol_diz') || painSet.has('sag_uyluk') || painSet.has('sol_uyluk')) {
      if (ex.region === 'Bacak & Diz' || ex.region === 'Kalça') return true;
    }
    if (painSet.has('bel') || painSet.has('kalca') || painSet.has('sag_kalca') || painSet.has('sakroiliak')) {
      if (ex.region === 'Bel & Omurga' || ex.region === 'Kalça') return true;
    }
    if (painSet.has('boyun') || painSet.has('boyun_arka') || painSet.has('ust_sirt') || painSet.has('orta_sirt')) {
      if (ex.region === 'Boyun' || ex.region === 'Sırt & Postür') return true;
    }
    if (painSet.has('sag_omuz') || painSet.has('sol_omuz') || painSet.has('sag_trapez') || painSet.has('sol_trapez')) {
      if (ex.region === 'Omuz' || ex.region === 'Sırt & Postür') return true;
    }
    if (anm.pregnancy.isApplicable && ex.domain === 'hamilelik') return true;
    return false;
  });

  const chosen = (
    matched.length >= 3
      ? matched
      : physioOnly.filter((e) => !anm.pregnancy.isApplicable || e.pregnancySafe)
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

  const areaNames = anm.painAreas.map(getRegionLabel).join(', ') || 'Genel';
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

export async function runGeminiAnalysis(
  patient: Patient,
  catalog: ExerciseItem[],
  apiKey: string
): Promise<ClinicalAnalysisResult> {
  const baseline = runRuleBasedAnalysis(patient, catalog);
  if (!patient.anamnesis) return baseline;

  const physioCatalogSummary = catalog
    .filter((e) => e.domain !== 'fitness')
    .slice(0, 60)
    .map((e) => `${e.id} | ${e.name} | Bölge:${e.region} | Ekipman:${e.equipment} | HamilelikGüvenli:${e.pregnancySafe ? 'Evet' : 'Hayır'}`)
    .join('\n');

  const prompt = `Sen Fizyoterapist Hilal Kaleli'ye destek veren kıdemli bir Ortopedik & Kadın Sağlığı Fizyoterapistisin.
Aşağıdaki danışanın anamnezini, MR/röntgen geçmişini, doktor kısıtlarını, boy/kilo/BKİ'sini ve kırmızı bayraklarını derinlemesine analiz et.
YALNIZCA geçerli bir JSON objesi döndür (markdown bloğu olmadan):
{
  "summary": "4-5 cümlelik kapsamlı Türkçe klinik değerlendirme özeti (sadece fizyoterapist görür)",
  "biomechanicalInsight": "2-3 cümlelik biyomekanik ve postür/yaşam tarzı ilişkisi yorumu",
  "patientFacingReport": "Danışana doğrudan gönderilecek, Fzt. Hilal Kaleli'nin kendi kaleminden çıkmış gibi son derece sıcak, doğal, güven veren ve profesyonel 3-4 paragraflık Türkçe değerlendirme mektubu. ASLA yapay zeka, sistem, algoritma veya otomatik analiz kelimesi geçmesin; tamamen 1. tekil şahıs ('inceledim', 'hazırladım', 'öneriyorum') ile yazılsın ve 'Fzt. Hilal Kaleli' imzasıyla bitsin.",
  "riskAlerts": ["kırmızı bayraklar, MR güncelliği, doktor kısıtları"],
  "contraindicatedMovements": ["bu danışanın kesinlikle kaçınması gereken 2-4 hareket/durum"],
  "phasedPlan": {
    "phase1": "Hafta 1-2 hedefi ve yükleme stratejisi",
    "phase2": "Hafta 3-4 progresyon hedefi",
    "progressionCriteria": "Faz geçiş kriteri (VAS / uyum)"
  },
  "recommendedPrinciples": ["3-4 net fizyoterapi prensibi"],
  "packageRecommendations": [
    {
      "packageTitle": "Önerilen paket adı (örn: 3 Aylık Kapsamlı Omurga Paketi veya Evde Manuel Terapi 5'li Paket)",
      "category": "online | evde_terapi",
      "suggestedDuration": "örn: 12 Hafta veya 5 Seans",
      "reason": "Danışanın öyküsüne göre neden bu paketin/ek hizmetin önerildiğini açıklayan 1-2 cümle. KRİTİK KURAL: Danışan ERKEK ise ASLA evde_terapi (manuel terapi, TENS, masaj) önerme, sadece 1 adet online paket öner! Danışan KADIN ise MUTLAKA 2 öneri döndür: 1 adet birincil online paket VE 1 adet evde_terapi (Manuel Terapi / TENS Elektroterapi / Perküsif Masaj) paketi!",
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
      "customNote": "Bu danışana özel Türkçe yapılış, nefes ve dikkat notu",
      "selectionReason": "Fizyoterapiste bu hareketin neden bu danışan için seçildiğini açıklayan 1 cümlelik klinik gerekçe"
    }
  ]
}

DANIŞAN DOSYASI:
${JSON.stringify({
    ad: patient.fullName,
    cinsiyet: patient.anamnesis.gender,
    boyCm: patient.anamnesis.heightCm,
    kiloKg: patient.anamnesis.weightKg,
    bki: patient.anamnesis.bmi,
    meslek: patient.anamnesis.occupation,
    gunlukOturmaSaat: patient.anamnesis.dailySittingHours,
    sikayet: patient.anamnesis.chiefComplaint,
    bolgeler: patient.anamnesis.painAreas.map(getRegionLabel),
    vasIstirahat: patient.anamnesis.vasPainRest,
    vasAktivite: patient.anamnesis.vasPainActivity,
    mr: patient.anamnesis.imaging.hasMR
      ? `${patient.anamnesis.imaging.mrRecency} (${patient.anamnesis.imaging.mrDate}) - ${patient.anamnesis.imaging.mrRegion}: ${patient.anamnesis.imaging.mrSummary}`
      : 'Yok',
    doktorTanisi: patient.anamnesis.doctorDiagnosis,
    ameliyat: `${patient.anamnesis.surgeryRecommended} - ${patient.anamnesis.surgeryDetails}`,
    doktorKisitlari: patient.anamnesis.doctorRestrictions,
    doktorOnerileri: patient.anamnesis.doctorRecommendedActivities,
    kirmiziBayraklar: patient.anamnesis.redFlags,
    hamilelik: patient.anamnesis.pregnancy,
    ekipman: patient.anamnesis.fitness.availableEquipment,
    hedef: patient.anamnesis.fitness.primaryGoal,
    ekNot: patient.anamnesis.additionalNotes,
  })}

EGZERSİZ KATALOĞU (Yalnızca bu ID'lerden 4-6 adet seç):
${physioCatalogSummary}`;

  const mapParsedResult = (parsed: any): ClinicalAnalysisResult => {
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

    return {
      source: 'gemini',
      clinicalScore: baseline.clinicalScore,
      summary: parsed.summary || baseline.summary,
      biomechanicalInsight: parsed.biomechanicalInsight || baseline.biomechanicalInsight,
      patientFacingReport: parsed.patientFacingReport || baseline.patientFacingReport,
      riskAlerts: Array.isArray(parsed.riskAlerts) ? parsed.riskAlerts : baseline.riskAlerts,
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

  // 1. Primary (SECURE): Server-side Vercel Proxy (/api/ai-analyze) — API key NEVER exposed to browser!
  try {
    const token = getSessionToken();
    const proxyRes = await fetch('/api/ai-analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ prompt }),
    });
    if (proxyRes.ok) {
      const proxyData = await proxyRes.json();
      if (proxyData?.ok && proxyData?.result) {
        return mapParsedResult(proxyData.result);
      }
    }
  } catch {
    // Fallback to local key only in offline/local dev
  }

  // 2. Fallback (Local Dev only if user manually provided a key in local settings)
  if (!apiKey.trim()) return baseline;

  const candidateModels = ['gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-3.5-flash'];
  for (const model of candidateModels) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
          apiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.25 },
          }),
        }
      );
      if (!res.ok) continue;
      const data = await res.json();
      const rawText: string = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleanedText = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
      const parsed = JSON.parse(cleanedText);
      return mapParsedResult(parsed);
    } catch {
      // try next model
    }
  }
  return baseline;
}
