import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  Pause,
  Play,
  PlusSquare,
  RotateCcw,
  Share,
  Smartphone,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { prefetchCoachCues, speakCoachCue, stopCoachAudio } from '../lib/voiceCoach';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const IOS_STEPS = [
  {
    title: '1. Paylaş Butonuna Dokunun',
    caption: 'Safari’nin alt ortasındaki kare ve yukarı oklu Paylaş simgesine dokunun.',
    voice: 'Birinci adım. Safari tarayıcısının alt kısmındaki Paylaş simgesine dokunun.',
    durationMs: 5500,
  },
  {
    title: '2. "Ana Ekrana Ekle" Seçin',
    caption: 'Açılan menüyü hafifçe yukarı kaydırıp "Ana Ekrana Ekle" seçeneğine dokunun.',
    voice: 'İkinci adım. Açılan menüyü kaydırıp Ana Ekrana Ekle seçeneğine dokunun.',
    durationMs: 5800,
  },
  {
    title: '3. Sağ Üstten "Ekle" Diyin',
    caption: 'Sağ üstteki "Ekle" butonuna basın. Artık tek dokunuşla uygulama gibi açabilirsiniz!',
    voice: 'Üçüncü adım. Sağ üstteki Ekle butonuna dokunun. Artık uygulama telefonunuzun ana ekranında hazır!',
    durationMs: 6200,
  },
];

const ANDROID_STEPS = [
  {
    title: '1. Sağ Üstteki Menüyü Açın',
    caption: 'Chrome’un sağ üst köşesindeki üç nokta (⋮) simgesine dokunun.',
    voice: 'Birinci adım. Chrome tarayıcısının sağ üst köşesindeki üç nokta menüsüne dokunun.',
    durationMs: 5200,
  },
  {
    title: '2. "Uygulamayı Yükle" Seçin',
    caption: 'Menüden "Uygulamayı yükle" veya "Ana ekrana ekle" seçeneğine dokunun.',
    voice: 'İkinci adım. Menüden Uygulamayı yükle veya Ana ekrana ekle seçeneğine dokunun.',
    durationMs: 5500,
  },
  {
    title: '3. "Yükle" ile Onaylayın',
    caption: 'Çıkan kutucukta "Yükle" deyin. Fzt. Hilal Kaleli uygulaması ana ekranınıza eklenir!',
    voice: 'Üçüncü adım. Yükle butonuna basarak onaylayın. Uygulama ana ekranınıza eklenecektir.',
    durationMs: 5800,
  },
];

export const InstallAppGuide: React.FC = () => {
  const [isStandalone, setIsStandalone] = useState(true);
  const [dismissedPill, setDismissedPill] = useState(false);
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<'ios' | 'android'>('ios');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedDone, setInstalledDone] = useState(false);

  // Video-guide playback state
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const timerRef = useRef<number | null>(null);

  const steps = platform === 'ios' ? IOS_STEPS : ANDROID_STEPS;

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = navigator.userAgent.toLowerCase();
    if (/android/.test(ua)) setPlatform('android');
    else setPlatform('ios');

    try {
      if (sessionStorage.getItem('fzt_install_pill_hidden') === '1') {
        setDismissedPill(true);
      }
    } catch {
      // ignore
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setPlatform('android');
    };
    const onInstalled = () => {
      setInstalledDone(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // Cleanup timers and audio on close/unmount
  useEffect(() => {
    if (!open) {
      setPlaying(false);
      stopCoachAudio();
      if (timerRef.current) window.clearTimeout(timerRef.current);
      return;
    }
    // Prefetch natural Turkish TTS for smooth instant narration
    prefetchCoachCues(
      [...IOS_STEPS.map((s) => s.voice), ...ANDROID_STEPS.map((s) => s.voice)],
      'voice'
    );
  }, [open]);

  // Step auto-advance + natural Turkish voice coach narration
  useEffect(() => {
    if (!open || !playing) {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      return;
    }
    const current = steps[stepIdx];
    if (!current) return;
    if (soundOn) {
      void speakCoachCue(current.voice, 'voice');
    }
    timerRef.current = window.setTimeout(() => {
      if (stepIdx < steps.length - 1) {
        setStepIdx((i) => i + 1);
      } else {
        setPlaying(false);
      }
    }, current.durationMs);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [open, playing, stepIdx, platform, soundOn]);

  const handleOpen = () => {
    setOpen(true);
    setStepIdx(0);
    setPlaying(true);
  };

  const handleSwitchPlatform = (p: 'ios' | 'android') => {
    stopCoachAudio();
    setPlatform(p);
    setStepIdx(0);
    setPlaying(true);
  };

  const handleAndroidInstall = async () => {
    if (!deferredPrompt) return;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalledDone(true);
      }
      setDeferredPrompt(null);
    } catch {
      // fallback to visual guide
    }
  };

  if (isStandalone || installedDone) return null;

  return (
    <>
      {/* Subtle floating install pill */}
      {!dismissedPill && !open && (
        <div className="print:hidden fixed bottom-4 left-4 z-40 flex items-center gap-1.5 bg-[#1C352E] text-white rounded-full shadow-xl border border-white/15 pl-3.5 pr-1.5 py-2">
          <button
            type="button"
            onClick={handleOpen}
            className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer"
          >
            <Smartphone className="w-4 h-4 text-[#E7D3B0]" />
            <span>Uygulamayı İndir</span>
          </button>
          <button
            type="button"
            aria-label="Kapat"
            onClick={() => {
              setDismissedPill(true);
              try {
                sessionStorage.setItem('fzt_install_pill_hidden', '1');
              } catch {
                // ignore
              }
            }}
            className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
          >
            <X className="w-3.5 h-3.5 text-white/80" />
          </button>
        </div>
      )}

      {/* Animated Voice-Narrated Install Video Guide Modal */}
      {open && (
        <div className="print:hidden fixed inset-0 z-50 bg-[#14201C]/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#3B665B]">
                  Sesli &amp; Animasyonlu Kurulum Rehberi
                </div>
                <h2 className="font-editorial text-2xl font-bold text-[#1E2422] mt-0.5">
                  Ana Ekrana Ekle
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-xl hover:bg-[#F3F0EA] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Platform Switch */}
            <div className="grid grid-cols-2 gap-1.5 bg-[#F3F0EA] p-1 rounded-2xl text-xs font-bold">
              <button
                type="button"
                onClick={() => handleSwitchPlatform('ios')}
                className={`py-2 rounded-xl cursor-pointer transition-colors ${
                  platform === 'ios' ? 'bg-[#3B665B] text-white shadow-xs' : 'text-[#5C6763]'
                }`}
              >
                iPhone / iPad (Safari)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPlatform('android')}
                className={`py-2 rounded-xl cursor-pointer transition-colors ${
                  platform === 'android' ? 'bg-[#3B665B] text-white shadow-xs' : 'text-[#5C6763]'
                }`}
              >
                Android (Chrome)
              </button>
            </div>

            {/* 1-Click Direct Install for Android Chrome when supported */}
            {platform === 'android' && deferredPrompt && (
              <button
                type="button"
                onClick={handleAndroidInstall}
                className="w-full py-3 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <Download className="w-4 h-4" /> Tek Tıkla Uygulamayı Yükle
              </button>
            )}

            {/* Animated Phone Screen Player */}
            <div className="relative bg-gradient-to-b from-[#1C352E] to-[#11201B] rounded-3xl p-4 text-white overflow-hidden">
              {/* Step progress bar */}
              <div className="grid grid-cols-3 gap-1.5 mb-3">
                {steps.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      stopCoachAudio();
                      setStepIdx(i);
                      setPlaying(true);
                    }}
                    className={`h-1.5 rounded-full cursor-pointer transition-all ${
                      i <= stepIdx ? 'bg-[#E7D3B0]' : 'bg-white/20'
                    }`}
                  />
                ))}
              </div>

              {/* Realistic mini phone mockup */}
              <div className="mx-auto w-[210px] h-[250px] rounded-[28px] bg-[#FAF8F5] text-[#1E2422] border-4 border-[#0D1613] shadow-2xl flex flex-col overflow-hidden relative">
                {/* Notch / status bar */}
                <div className="h-6 bg-[#2B5046] flex items-center justify-center">
                  <div className="w-12 h-2.5 rounded-full bg-[#0D1613]" />
                </div>

                {/* Android top bar hint */}
                {platform === 'android' && stepIdx === 0 && (
                  <div className="flex items-center justify-between px-3 py-1.5 bg-white border-b border-[#E5E0D8]">
                    <span className="text-[9px] text-[#5C6763] truncate">fzt-hilal-kaleli.vercel.app</span>
                    <span className="relative inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#DE4A36]/15 ring-2 ring-[#DE4A36] animate-pulse">
                      <MoreVertical className="w-4 h-4 text-[#B01E14]" />
                    </span>
                  </div>
                )}

                {/* Screen body per step */}
                <div className="flex-1 p-3 flex flex-col items-center justify-center text-center relative">
                  {stepIdx === 0 && (
                    <div className="space-y-2">
                      <div className="w-11 h-11 mx-auto rounded-2xl bg-[#3B665B] text-[#E7D3B0] font-editorial font-bold flex items-center justify-center text-sm shadow">
                        HK
                      </div>
                      <div className="text-[11px] font-bold text-[#1E2422]">Fzt. Hilal Kaleli</div>
                      <div className="text-[9px] text-[#5C6763]">
                        {platform === 'ios'
                          ? 'Aşağıdaki Paylaş simgesine dokunun'
                          : 'Sağ üstteki ⋮ menüsüne dokunun'}
                      </div>
                    </div>
                  )}

                  {stepIdx === 1 && (
                    <div className="w-full space-y-1.5 text-left">
                      <div className="text-[9px] text-[#7C8A85] px-2">Menü</div>
                      <div className="bg-white rounded-xl border border-[#E5E0D8] px-2.5 py-2 text-[9px] text-[#8A9490]">
                        Kopyala / Yer İmi Ekle
                      </div>
                      <div className="bg-[#EBF7F0] rounded-xl border-2 border-[#3B665B] px-2.5 py-2.5 flex items-center justify-between animate-pulse shadow-sm">
                        <span className="text-[10px] font-extrabold text-[#1C352E]">
                          {platform === 'ios' ? 'Ana Ekrana Ekle' : 'Uygulamayı yükle'}
                        </span>
                        <PlusSquare className="w-4 h-4 text-[#3B665B]" />
                      </div>
                      <div className="bg-white rounded-xl border border-[#E5E0D8] px-2.5 py-2 text-[9px] text-[#8A9490]">
                        Sayfada Bul
                      </div>
                    </div>
                  )}

                  {stepIdx === 2 && (
                    <div className="w-full h-full flex flex-col justify-between">
                      <div className="flex items-center justify-between bg-white border-b border-[#E5E0D8] -mx-3 -mt-3 px-3 py-1.5">
                        <span className="text-[9px] text-[#5C6763]">Vazgeç</span>
                        <span className="px-2 py-0.5 rounded-full bg-[#3B665B] text-white text-[9px] font-extrabold animate-pulse">
                          {platform === 'ios' ? 'Ekle' : 'Yükle'}
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-2 my-auto">
                        <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#3B665B] to-[#1C352E] text-[#E7D3B0] font-editorial font-bold flex items-center justify-center text-lg shadow-lg ring-4 ring-[#EBF7F0]">
                          HK
                        </div>
                        <div className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#1C5C3A]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Ana Ekranda Hazır!
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* iOS Safari bottom bar */}
                {platform === 'ios' && (
                  <div className="h-10 bg-white border-t border-[#E5E0D8] flex items-center justify-around px-3 text-[#7C8A85]">
                    <span className="text-[10px]">‹</span>
                    <span
                      className={`inline-flex items-center justify-center w-8 h-8 rounded-full ${
                        stepIdx === 0
                          ? 'bg-[#DE4A36]/15 text-[#B01E14] ring-2 ring-[#DE4A36] animate-pulse'
                          : ''
                      }`}
                    >
                      <Share className="w-4 h-4" />
                    </span>
                    <span className="text-[10px]">›</span>
                  </div>
                )}
              </div>

              {/* Caption */}
              <div className="mt-3 text-center space-y-1">
                <div className="text-sm font-bold text-[#E7D3B0]">{steps[stepIdx].title}</div>
                <p className="text-xs text-[#E4EEEB] leading-relaxed">{steps[stepIdx].caption}</p>
              </div>

              {/* Player Controls */}
              <div className="mt-3 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (playing) {
                      stopCoachAudio();
                      setPlaying(false);
                    } else {
                      if (stepIdx === steps.length - 1) setStepIdx(0);
                      setPlaying(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#E7D3B0] text-[#1C352E] text-xs font-bold cursor-pointer"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playing ? 'Duraklat' : 'Oynat'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopCoachAudio();
                    setStepIdx(0);
                    setPlaying(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Tekrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (soundOn) stopCoachAudio();
                    setSoundOn((s) => !s);
                  }}
                  className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                  title={soundOn ? 'Sesi kapat' : 'Sesi aç'}
                >
                  {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-center text-[#5C6763]">
              {platform === 'ios'
                ? 'Not: iPhone/iPad’de bu özellik Safari tarayıcısı üzerinden çalışır.'
                : 'Not: Android’de Chrome üzerinden tek tıkla ana ekranınıza ekleyebilirsiniz.'}
            </p>
          </div>
        </div>
      )}
    </>
  );
};
