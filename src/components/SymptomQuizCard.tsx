import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { ClinicalFocus } from '../types/clinic';

interface QuizSelection {
  focus: ClinicalFocus;
  gender: 'Kadin' | 'Erkek';
  complaintText: string;
  recommendedOnlineTitle: string;
  recommendedHomeTitle?: string;
}

interface SymptomQuizCardProps {
  onApplyRecommendation: (sel: QuizSelection) => void;
}

const REGIONS = [
  { id: 'bel_boyun', label: 'Bel / Boyun Fıtığı & Tutulma', focus: 'ortopedik' as ClinicalFocus },
  { id: 'diz_meniskus', label: 'Diz / Menisküs / Merdiven Ağrısı', focus: 'ortopedik' as ClinicalFocus },
  { id: 'omuz_sirt', label: 'Omuz Sıkışması & Kulunç', focus: 'ortopedik' as ClinicalFocus },
  { id: 'postur', label: 'Kamburluk (Kifoz) / Skolyoz / Postür', focus: 'postur' as ClinicalFocus },
  { id: 'hamilelik', label: 'Hamilelik & Doğum Sonrası', focus: 'hamilelik' as ClinicalFocus },
  { id: 'fitness', label: 'Sakatsız Kuvvet & Sağlıklı Yaşam', focus: 'fitness' as ClinicalFocus },
];

const DURATIONS = [
  { id: 'akut', label: 'Yeni başladı (1 aydan kısa)' },
  { id: 'subakut', label: '1 – 6 aydır devam ediyor' },
  { id: 'kronik', label: '6 aydan uzun / Kronik' },
];

export const SymptomQuizCard: React.FC<SymptomQuizCardProps> = ({ onApplyRecommendation }) => {
  const [regionId, setRegionId] = useState('bel_boyun');
  const [durationId, setDurationId] = useState('subakut');
  const [gender, setGender] = useState<'Kadin' | 'Erkek'>('Kadin');

  const selectedRegion = REGIONS.find((r) => r.id === regionId) || REGIONS[0];
  const isChronic = durationId === 'kronik' || regionId === 'postur';

  const recommendedOnlineTitle =
    selectedRegion.focus === 'hamilelik'
      ? 'Hamilelik & Doğum Sonrası Fizyoterapi (4 Hafta)'
      : isChronic
        ? '3 Aylık Kapsamlı Omurga, Postür & Rehab Paketi (12 Hafta)'
        : selectedRegion.focus === 'fitness'
          ? 'Fizyoterapist Eşliğinde Sağlıklı Yaşam & Fitness (4 Hafta)'
          : 'Aylık Online Fizyoterapi & Rehabilitasyon (4 Hafta)';

  const recommendedHomeTitle =
    gender === 'Kadin' && selectedRegion.focus !== 'fitness'
      ? isChronic
        ? 'Evde Manuel Terapi + Elektroterapi (5’li veya 10’lu Paket)'
        : 'Evde Tek Deneme Seansı (Manuel Terapi + TENS + Perküsif Masaj)'
      : undefined;

  const handleApply = () => {
    const durLabel = DURATIONS.find((d) => d.id === durationId)?.label || '';
    onApplyRecommendation({
      focus: gender === 'Erkek' && selectedRegion.focus === 'hamilelik' ? 'ortopedik' : selectedRegion.focus,
      gender,
      complaintText: `${selectedRegion.label} şikayetim ${durLabel.toLowerCase()}. Bana uygun klinik program hakkında bilgi almak istiyorum.`,
      recommendedOnlineTitle,
      recommendedHomeTitle,
    });
  };

  return (
    <div className="bg-gradient-to-br from-[#1C352E] to-[#25453C] text-white rounded-[2rem] p-6 sm:p-8 shadow-xl border border-white/10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E7D3B0]">
            <Sparkles className="w-3.5 h-3.5" /> 20 Saniyede Ücretsiz Program Bulucu
          </span>
          <h3 className="font-editorial text-2xl sm:text-3xl font-bold mt-1">
            Size Hangi Fizyoterapi Programı Uygun?
          </h3>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Q1 */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#E7D3B0]">1. Öncelikli Bölge / Hedef</div>
          <div className="flex flex-wrap gap-1.5">
            {REGIONS.filter((r) => !(gender === 'Erkek' && r.id === 'hamilelik')).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRegionId(r.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  regionId === r.id
                    ? 'bg-[#C8A97E] text-[#14231F] border-[#C8A97E]'
                    : 'bg-white/10 text-white border-white/15 hover:bg-white/15'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Q2 & Q3 */}
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="text-xs font-bold text-[#E7D3B0]">2. Şikayet Süresi</div>
            <div className="flex flex-col gap-1.5">
              {DURATIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDurationId(d.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold text-left border transition-all cursor-pointer ${
                    durationId === d.id
                      ? 'bg-white text-[#1C352E] border-white'
                      : 'bg-white/10 text-white border-white/15 hover:bg-white/15'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-[#E7D3B0]">3. Cinsiyet</div>
            <div className="grid grid-cols-2 gap-2">
              {(['Kadin', 'Erkek'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGender(g);
                    if (g === 'Erkek' && regionId === 'hamilelik') setRegionId('bel_boyun');
                  }}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    gender === g
                      ? 'bg-[#C8A97E] text-[#14231F] border-[#C8A97E]'
                      : 'bg-white/10 text-white border-white/15'
                  }`}
                >
                  {g === 'Kadin' ? 'Kadın' : 'Erkek'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Instant Clinical Recommendation Output */}
        <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-5 border border-white/15 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#9EE0CA]">
              Önerilen Klinik Başlangıç Planı
            </div>
            <div className="flex items-start gap-2 text-sm font-bold text-white">
              <CheckCircle2 className="w-4 h-4 text-[#C8A97E] shrink-0 mt-0.5" />
              <span>{recommendedOnlineTitle}</span>
            </div>
            {recommendedHomeTitle && (
              <div className="flex items-start gap-2 text-xs text-[#F5DFC2] bg-[#C8A97E]/15 border border-[#C8A97E]/30 rounded-xl p-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#E7D3B0] shrink-0 mt-0.5" />
                <span>
                  <strong>Kadın Danışana Ek Destek:</strong> {recommendedHomeTitle}
                </span>
              </div>
            )}
            <p className="text-[11px] text-[#D7E4E0] leading-relaxed">
              Detaylı MR/ağrı analizi sonrasında Fzt. Hilal Kaleli kesin programınızı birebir netleştirir.
            </p>
          </div>

          <button
            type="button"
            onClick={handleApply}
            className="w-full py-3 px-4 rounded-xl bg-[#C8A97E] hover:bg-[#D8BA90] text-[#14231F] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
          >
            Bu Planla Ön Talep Oluştur <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
