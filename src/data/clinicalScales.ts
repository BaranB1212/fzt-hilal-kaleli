import { ClinicalScaleType } from '../types/clinic';

export interface ScaleQuestion {
  title: string;
  options: string[]; // 0..4 or 0..5 points
}

export interface ClinicalScaleDefinition {
  id: ClinicalScaleType;
  shortName: string;
  fullName: string;
  region: string;
  description: string;
  higherIsBetter: boolean;
  questions: ScaleQuestion[];
  interpret: (percent: number) => { label: string; colorClass: string };
}

export const CLINICAL_SCALES: ClinicalScaleDefinition[] = [
  {
    id: 'odi',
    shortName: 'Oswestry (ODI)',
    fullName: 'Oswestry Bel Özürlülük İndeksi (Kısa Klinik Form)',
    region: 'Bel / Lomber Omurga',
    description: 'Bel ağrısı ve bel fıtığında günlük yaşam etkilenim yüzdesini ölçer (Düşük % daha iyidir).',
    higherIsBetter: false,
    questions: [
      {
        title: '1. Ağrı Şiddeti',
        options: [
          'Şu an hiç ağrım yok',
          'Çok hafif ağrım var',
          'Orta derecede ağrım var',
          'Oldukça şiddetli ağrım var',
          'Çok şiddetli / dayanılmaz ağrım var',
        ],
      },
      {
        title: '2. Kişisel Bakım (Giyinme, Duş vb.)',
        options: [
          'Ağrım olmadan normal yapıyorum',
          'Normal yapıyorum ama hafif ağrı oluyor',
          'Yavaş ve dikkatli yapmak zorundayım',
          'Bazı konularda yardım gerekiyor',
          'Çoğu kişisel bakımda yardıma ihtiyacım var',
        ],
      },
      {
        title: '3. Ağırlık Kaldırma',
        options: [
          'Ağır eşyaları ağrısız kaldırabilirim',
          'Ağır eşyaları kaldırabilirim ama ağrı artar',
          'Yerden kaldıramam ama masa seviyesinden kaldırırım',
          'Sadece hafif eşyaları kaldırabilirim',
          'Hiçbir şey kaldıramam',
        ],
      },
      {
        title: '4. Yürüme',
        options: [
          'Ağrı yürümemi engellemiyor',
          '1 km’den fazla yürüyemiyorum',
          '500 m’den fazla yürüyemiyorum',
          '100 m’den fazla yürüyemiyorum',
          'Sadece baston/destekle çok kısa yürüyebiliyorum',
        ],
      },
      {
        title: '5. Oturma',
        options: [
          'Her sandalyede istediğim kadar oturabilirim',
          'Sadece rahat sandalyede uzun oturabilirim',
          '1 saatten fazla oturamam',
          '30 dakikadan fazla oturamam',
          '10 dakikadan fazla oturamam',
        ],
      },
      {
        title: '6. Uyku',
        options: [
          'Ağrı uykumu hiç bozmuyor',
          'Ara sıra ağrı nedeniyle uyanıyorum',
          'Ağrı nedeniyle 6 saatten az uyuyorum',
          'Ağrı nedeniyle 4 saatten az uyuyorum',
          'Ağrı nedeniyle neredeyse hiç uyuyamıyorum',
        ],
      },
    ],
    interpret: (pct) => {
      if (pct <= 20) return { label: 'Minimal Etkilenim (%0–20)', colorClass: 'bg-[#EBF2EF] text-[#25423B]' };
      if (pct <= 40) return { label: 'Orta Düzey Etkilenim (%21–40)', colorClass: 'bg-[#FDF8F4] text-[#8A4F2B]' };
      if (pct <= 60) return { label: 'Şiddetli Etkilenim (%41–60)', colorClass: 'bg-[#FDF4F2] text-[#A63525]' };
      return { label: 'İleri Düzey Kısıtlılık (%61+)', colorClass: 'bg-[#FBE4E0] text-[#8E2A1D]' };
    },
  },
  {
    id: 'ndi',
    shortName: 'Boyun (NDI)',
    fullName: 'Boyun Özürlülük İndeksi (NDI — Klinik Form)',
    region: 'Boyun / Servikal Omurga',
    description: 'Boyun fıtığı, düzleşme ve masa başı ağrılarında fonksiyonel kısıtlılık yüzdesini ölçer.',
    higherIsBetter: false,
    questions: [
      {
        title: '1. Boyun Ağrısı Şiddeti',
        options: ['Hiç ağrım yok', 'Çok hafif', 'Orta derecede', 'Oldukça şiddetli', 'Çok şiddetli'],
      },
      {
        title: '2. Bilgisayar / Telefon / Okuma',
        options: [
          'Ağrısız istediğim kadar okuyabilirim',
          'Hafif ağrı ile uzun süre okuyabilirim',
          'Orta ağrı ile kısmen okuyabilirim',
          'Ağrı nedeniyle çok az okuyabilirim',
          'Hiç okuyamıyorum',
        ],
      },
      {
        title: '3. Baş Ağrısı',
        options: [
          'Hiç baş ağrım yok',
          'Ara sıra hafif baş ağrısı',
          'Ara sıra orta şiddette baş ağrısı',
          'Sık sık şiddetli baş ağrısı',
          'Neredeyse sürekli şiddetli baş ağrısı',
        ],
      },
      {
        title: '4. İş / Günlük Aktivite',
        options: [
          'İstediğim kadar çalışabilirim',
          'Normal işimi yaparım ama ekstra zorlar',
          'Normal işimin çoğunu yaparım ama ağrı artar',
          'Normal işimi yapmakta çok zorlanıyorum',
          'Çalışamıyorum',
        ],
      },
      {
        title: '5. Uyku Kalitesi',
        options: [
          'Sorunsuz uyuyorum',
          'Hafif bozulma (1 saatten az)',
          'Orta bozulma (1–2 saat uyanıklık)',
          'Belirgin bozulma (2–3 saat)',
          'Şiddetli uyku bozukluğu',
        ],
      },
    ],
    interpret: (pct) => {
      if (pct <= 16) return { label: 'Minimal / Normal (%0–16)', colorClass: 'bg-[#EBF2EF] text-[#25423B]' };
      if (pct <= 34) return { label: 'Hafif Etkilenim (%17–34)', colorClass: 'bg-[#FDF8F4] text-[#8A4F2B]' };
      if (pct <= 54) return { label: 'Orta Etkilenim (%35–54)', colorClass: 'bg-[#FDF4F2] text-[#A63525]' };
      return { label: 'Şiddetli Etkilenim (%55+)', colorClass: 'bg-[#FBE4E0] text-[#8E2A1D]' };
    },
  },
  {
    id: 'koos',
    shortName: 'Diz (KOOS-PS)',
    fullName: 'Diz Fonksiyon & Menisküs Değerlendirme Skoru',
    region: 'Diz / Menisküs / ÖÇB',
    description: 'Diz fonksiyon kapasitesini %0–100 arası ölçer (Yüksek % daha iyi diz fonksiyonunu gösterir).',
    higherIsBetter: true,
    questions: [
      {
        title: '1. Merdiven İnme / Çıkma',
        options: ['Hiç zorluk yok', 'Hafif zorluk', 'Orta zorluk', 'Şiddetli zorluk', 'Yapamıyorum'],
      },
      {
        title: '2. Oturduğu Yerden Kalkma',
        options: ['Hiç zorluk yok', 'Hafif zorluk', 'Orta zorluk', 'Şiddetli zorluk', 'Yapamıyorum'],
      },
      {
        title: '3. Çömelme / Diz Bükme',
        options: ['Hiç zorluk yok', 'Hafif zorluk', 'Orta zorluk', 'Şiddetli zorluk', 'Yapamıyorum'],
      },
      {
        title: '4. Düz Zeminde Yürüme',
        options: ['Hiç zorluk yok', 'Hafif zorluk', 'Orta zorluk', 'Şiddetli zorluk', 'Yapamıyorum'],
      },
      {
        title: '5. Dizde Boşalma / Takılma / Şişlik',
        options: ['Hiç olmuyor', 'Nadiren', 'Bazen', 'Sık sık', 'Her gün / Sürekli'],
      },
    ],
    interpret: (pct) => {
      if (pct >= 80) return { label: 'Yüksek Fonksiyon (%80–100)', colorClass: 'bg-[#EBF2EF] text-[#25423B]' };
      if (pct >= 60) return { label: 'İyi / Gelişmekte (%60–79)', colorClass: 'bg-[#FDF8F4] text-[#8A4F2B]' };
      if (pct >= 40) return { label: 'Orta Kısıtlılık (%40–59)', colorClass: 'bg-[#FDF4F2] text-[#A63525]' };
      return { label: 'Belirgin Fonksiyon Kaybı (<%40)', colorClass: 'bg-[#FBE4E0] text-[#8E2A1D]' };
    },
  },
  {
    id: 'dash',
    shortName: 'Omuz (QuickDASH)',
    fullName: 'Omuz & Üst Ekstremite Fonksiyon Skoru (QuickDASH-Kısa)',
    region: 'Omuz / Rotator Cuff',
    description: 'Omuz sıkışması ve rotator cuff problemlerinde kol kullanım kısıtlılığını ölçer (Düşük % daha iyidir).',
    higherIsBetter: false,
    questions: [
      {
        title: '1. Baş Üstü Raftan Eşya Alma',
        options: ['Hiç zorluk yok', 'Hafif zorluk', 'Orta zorluk', 'Şiddetli zorluk', 'Yapamıyorum'],
      },
      {
        title: '2. Sırtını Yıkama / Kıyafet Giyme',
        options: ['Hiç zorluk yok', 'Hafif zorluk', 'Orta zorluk', 'Şiddetli zorluk', 'Yapamıyorum'],
      },
      {
        title: '3. Alışveriş Poşeti / Çanta Taşıma',
        options: ['Hiç zorluk yok', 'Hafif zorluk', 'Orta zorluk', 'Şiddetli zorluk', 'Yapamıyorum'],
      },
      {
        title: '4. Etkilenen Omuz Üzerine Yatabilme',
        options: ['Rahat yatıyorum', 'Hafif rahatsızlık', 'Kısa süre yatabiliyorum', 'Çok zor', 'Hiç yatamıyorum'],
      },
      {
        title: '5. Kol / Omuz Ağrı Şiddeti',
        options: ['Yok', 'Hafif', 'Orta', 'Şiddetli', 'Çok şiddetli'],
      },
    ],
    interpret: (pct) => {
      if (pct <= 20) return { label: 'Minimal Kısıtlılık (%0–20)', colorClass: 'bg-[#EBF2EF] text-[#25423B]' };
      if (pct <= 40) return { label: 'Hafif–Orta Kısıtlılık (%21–40)', colorClass: 'bg-[#FDF8F4] text-[#8A4F2B]' };
      if (pct <= 60) return { label: 'Belirgin Kısıtlılık (%41–60)', colorClass: 'bg-[#FDF4F2] text-[#A63525]' };
      return { label: 'Şiddetli Kısıtlılık (%61+)', colorClass: 'bg-[#FBE4E0] text-[#8E2A1D]' };
    },
  },
];

export function calculateScalePercent(scale: ClinicalScaleDefinition, answers: number[]): number {
  const maxPerQ = 4;
  const maxTotal = scale.questions.length * maxPerQ;
  const sum = answers.reduce((a, b) => a + b, 0);
  const rawPct = Math.round((sum / maxTotal) * 100);
  return scale.higherIsBetter ? Math.max(0, 100 - rawPct) : rawPct;
}
