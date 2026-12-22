import React, { useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  HeartPulse,
  Instagram,
  MessageCircle,
  Monitor,
  Play,
  Smartphone,
  Sparkles,
  Video,
} from 'lucide-react';

type VideoMode = 'yatay' | 'dikey';

interface PromoVideoShowcaseProps {
  igDmUrl: string;
}

const VIDEO_CONFIG: Record<
  VideoMode,
  {
    src: string;
    poster: string;
    label: string;
    subLabel: string;
    duration: string;
  }
> = {
  yatay: {
    src: '/videos/tanitim-yatay.mp4',
    poster: '/videos/poster-yatay.jpg',
    label: 'Detaylı Tanıtım (16:9)',
    subLabel: 'Bilgisayar & tablet için geniş ekran',
    duration: '1 dk 26 sn',
  },
  dikey: {
    src: '/videos/tanitim-dikey.mp4',
    poster: '/videos/poster-dikey.jpg',
    label: 'Hızlı Mobil Özet (9:16)',
    subLabel: 'Telefon için dikey akıcı tanıtım',
    duration: '52 sn',
  },
};

export const PromoVideoShowcase: React.FC<PromoVideoShowcaseProps> = ({ igDmUrl }) => {
  const [mode, setMode] = useState<VideoMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'dikey' : 'yatay'
  );
  const [started, setStarted] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const current = VIDEO_CONFIG[mode];

  const handleModeChange = (next: VideoMode) => {
    if (next === mode) return;
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setStarted(false);
    setMode(next);
  };

  const handleStartPlay = () => {
    setStarted(true);
    const el = videoRef.current;
    if (el) {
      el.play().catch(() => {
        // Native controls remain accessible if browser blocks programmatic start
      });
    }
  };

  return (
    <section
      id="tanitim-filmi"
      className="py-14 sm:py-20 px-4 sm:px-6 bg-gradient-to-br from-[#0F241E] via-[#17332B] to-[#0B1915] text-white relative overflow-hidden"
    >
      {/* Ambient emerald & gold glow */}
      <div className="pointer-events-none absolute -top-32 -right-24 w-96 h-96 rounded-full bg-[#3E8A73]/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -left-24 w-96 h-96 rounded-full bg-[#C8A97E]/15 blur-3xl" />

      <div className="max-w-6xl mx-auto relative space-y-8">
        {/* Heading */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-[#A7DFC9] text-xs font-bold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            Gerçek Uygulama Deneyimini Keşfedin
          </div>
          <h2 className="font-editorial text-3xl sm:text-4xl lg:text-[2.75rem] font-bold leading-tight">
            Dijital Fizyoterapi Portalımız{' '}
            <span className="text-[#A7DFC9]">Nasıl Çalışır?</span>
          </h2>
          <p className="text-sm sm:text-base text-[#C8D8D2] leading-relaxed">
            Anatomik ağrı haritasından HD sesli egzersiz stüdyosuna, mesleğe özel ergonomi
            rehberinden birebir mesajlaşmaya kadar tüm danışan deneyimini kısa tanıtım
            filmimizle izleyin.
          </p>
        </div>

        {/* Format Switcher Pills */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => handleModeChange('yatay')}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer border ${
              mode === 'yatay'
                ? 'bg-[#A7DFC9] text-[#0B1915] border-[#A7DFC9] shadow-lg'
                : 'bg-white/10 text-[#DCE8E3] border-white/15 hover:bg-white/15'
            }`}
          >
            <Monitor className="w-4 h-4 shrink-0" />
            <span>{VIDEO_CONFIG.yatay.label}</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('dikey')}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer border ${
              mode === 'dikey'
                ? 'bg-[#A7DFC9] text-[#0B1915] border-[#A7DFC9] shadow-lg'
                : 'bg-white/10 text-[#DCE8E3] border-white/15 hover:bg-white/15'
            }`}
          >
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>{VIDEO_CONFIG.dikey.label}</span>
          </button>
        </div>

        {/* Video Frame */}
        <div className="flex flex-col items-center gap-3">
          <div
            className={
              mode === 'yatay'
                ? 'relative w-full aspect-video max-w-4xl mx-auto rounded-3xl overflow-hidden bg-black border border-white/15 shadow-2xl'
                : 'relative w-full max-w-[330px] sm:max-w-[360px] aspect-[9/16] mx-auto rounded-[2rem] overflow-hidden bg-black border-[3px] border-white/20 shadow-2xl'
            }
          >
            <video
              ref={videoRef}
              key={mode}
              src={current.src}
              poster={current.poster}
              controls={started}
              playsInline
              preload="metadata"
              onPlay={() => setStarted(true)}
              className="w-full h-full object-cover"
            />

            {!started && (
              <button
                type="button"
                onClick={handleStartPlay}
                aria-label="Tanıtım filmini sesli başlat"
                className="group absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-t from-black/55 via-black/20 to-black/15 hover:bg-black/30 transition-colors cursor-pointer"
              >
                <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#A7DFC9] text-[#0B1915] flex items-center justify-center shadow-2xl group-hover:scale-105 transition-transform">
                  <Play className="w-7 h-7 sm:w-8 sm:h-8 ml-1 fill-current" />
                </span>
                <span className="px-4 py-1.5 rounded-full bg-black/65 backdrop-blur-xs border border-white/20 text-white text-xs font-bold">
                  Sesli Oynat • {current.duration}
                </span>
              </button>
            )}
          </div>

          <div className="text-[11px] sm:text-xs text-[#B6C8C1] font-medium">
            {current.subLabel} • Süre: {current.duration}
          </div>
        </div>

        {/* 4 Concise Feature Highlights */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          {[
            { icon: Activity, t: 'Anatomik Ağrı Haritası', d: 'Ön & arka görünümde işaretleme' },
            { icon: Video, t: 'HD Videolu & Sesli Koç', d: 'Adım adım doğru formda takip' },
            { icon: HeartPulse, t: '60 Maddelik Ergonomi', d: 'Mesleğe özel günlük yaşam rehberi' },
            { icon: MessageCircle, t: '1:1 Fizyoterapist Sohbeti', d: 'Doğrudan mesaj & destek' },
          ].map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={idx}
                className="rounded-2xl bg-white/[0.07] border border-white/10 p-4 flex flex-col gap-1.5 backdrop-blur-xs"
              >
                <div className="w-8 h-8 rounded-xl bg-[#A7DFC9]/15 text-[#A7DFC9] flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="text-xs sm:text-sm font-bold text-white">{item.t}</div>
                <div className="text-[11px] text-[#C2D4CD] leading-snug">{item.d}</div>
              </div>
            );
          })}
        </div>

        {/* Bottom CTAs */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <a
            href="#on-talep"
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#A7DFC9] hover:bg-[#8DD3B8] text-[#0B1915] text-sm font-extrabold shadow-lg transition-colors"
          >
            Ön Değerlendirme Talebi Oluştur <ArrowRight className="w-4 h-4" />
          </a>
          <a
            href={igDmUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/20 text-white text-sm font-bold transition-colors"
          >
            <Instagram className="w-4 h-4 text-[#F39AC1]" /> Instagram’dan Bilgi Al
          </a>
        </div>
      </div>
    </section>
  );
};
