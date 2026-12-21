import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Compass,
  Download,
  Globe,
  Monitor,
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
import {
  prefetchCoachCues,
  speakCoachCue,
  stopCoachAudio,
  unlockCoachAudio,
} from '../lib/voiceCoach';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type GuidePlatform = 'ios' | 'android' | 'desktop';

interface GuideStep {
  title: string;
  caption: string;
  voice: string;
  kind: 'open_browser' | 'type_url' | 'menu_tap' | 'add_option' | 'confirm' | 'done_notify';
}

const SITE_URL = 'fzt-hilal-kaleli.vercel.app';

const IOS_STEPS: GuideStep[] = [
  {
    title: '1. Safari Tarayıcısını Açın',
    caption: 'iPhone veya iPad ana ekranındaki mavi pusulalı Safari simgesine dokunun.',
    voice: 'Birinci adım. Telefonunuzdaki mavi pusulalı Safari simgesine dokunarak açın.',
    kind: 'open_browser',
  },
  {
    title: '2. Site Adresini Yazıp Gidin',
    caption: `Adres çubuğuna ${SITE_URL} yazın ve klavyeden Git’e dokunun.`,
    voice: 'İkinci adım. Safari adres çubuğuna site adresimizi yazın ve Git tuşuna dokunun.',
    kind: 'type_url',
  },
  {
    title: '3. Alt Ortadaki Paylaş Simgesine Dokunun',
    caption: 'Safari’nin en alt ortasında bulunan kare ve yukarı oklu Paylaş simgesine dokunun.',
    voice: 'Üçüncü adım. Ekranın alt ortasındaki kare ve yukarı oklu Paylaş simgesine dokunun.',
    kind: 'menu_tap',
  },
  {
    title: '4. "Ana Ekrana Ekle"yi Seçin',
    caption: 'Açılan menüyü hafifçe yukarı kaydırın ve artı ikonlu "Ana Ekrana Ekle" seçeneğine dokunun.',
    voice: 'Dördüncü adım. Açılan menüyü kaydırarak Ana Ekrana Ekle seçeneğine dokunun.',
    kind: 'add_option',
  },
  {
    title: '5. Sağ Üstten "Ekle" Diyin',
    caption: 'Açılan onay penceresinde sağ üstteki mavi "Ekle" butonuna dokunun.',
    voice: 'Beşinci adım. Sağ üst köşedeki Ekle butonuna dokunun. Uygulama simgesi ana ekranınıza eklenecektir.',
    kind: 'confirm',
  },
  {
    title: '6. Açın ve Bildirimlere İzin Verin',
    caption: 'Ana ekrandaki Fzt. Hilal simgesine dokunun ve çıkan kutucuktan Bildirimlere İzin Ver diyin.',
    voice: 'Altıncı adım. Ana ekranınızdaki uygulamayı açın ve bildirimlere izin verin. Böylece güncellemeler anında telefonunuza gelir.',
    kind: 'done_notify',
  },
];

const ANDROID_STEPS: GuideStep[] = [
  {
    title: '1. Chrome Tarayıcısını Açın',
    caption: 'Android telefonunuzda Google Chrome uygulamasına dokunun.',
    voice: 'Birinci adım. Android telefonunuzda Google Chrome tarayıcısına dokunarak açın.',
    kind: 'open_browser',
  },
  {
    title: '2. Site Adresini Yazıp Gidin',
    caption: `Üstteki adres çubuğuna ${SITE_URL} yazıp sitemize girin.`,
    voice: 'İkinci adım. Chrome adres çubuğuna site adresimizi yazıp sitemize giriş yapın.',
    kind: 'type_url',
  },
  {
    title: '3. Sağ Üstteki ⋮ Menüsüne Dokunun',
    caption: 'Chrome’un sağ üst köşesindeki üç nokta (⋮) simgesine dokunun.',
    voice: 'Üçüncü adım. Sağ üst köşedeki üç nokta menüsüne dokunun.',
    kind: 'menu_tap',
  },
  {
    title: '4. "Uygulamayı Yükle" Seçin',
    caption: 'Açılan listeden "Uygulamayı yükle" veya "Ana ekrana ekle" seçeneğine dokunun.',
    voice: 'Dördüncü adım. Menüden Uygulamayı yükle veya Ana ekrana ekle seçeneğine dokunun.',
    kind: 'add_option',
  },
  {
    title: '5. "Yükle" Deyin ve Bildirimleri Açın',
    caption: 'Çıkan kutucukta "Yükle"ye dokunun; uygulamayı açınca bildirimlere izin verin.',
    voice: 'Beşinci adım. Yükle butonuna basarak onaylayın. Uygulamayı açtığınızda bildirimlere izin verebilirsiniz.',
    kind: 'done_notify',
  },
];

const DESKTOP_STEPS: GuideStep[] = [
  {
    title: '1. Chrome’da Sitemizi Açın',
    caption: `Bilgisayarınızda Google Chrome veya Edge ile ${SITE_URL} adresine girin.`,
    voice: 'Birinci adım. Bilgisayarınızda Google Chrome tarayıcısını açıp sitemize giriş yapın.',
    kind: 'type_url',
  },
  {
    title: '2. Yükle Simgesine Tıklayın',
    caption: 'Adres çubuğunun sağındaki monitör/indirme (⬇) simgesine tıklayın.',
    voice: 'İkinci adım. Adres çubuğunun sağ köşesindeki Yükle simgesine veya üç nokta menüsüne tıklayın.',
    kind: 'menu_tap',
  },
  {
    title: '3. "Yükle" ile Onaylayın',
    caption: 'Açılan penceredeki "Yükle" butonuna tıklayarak masaüstü uygulamasını ekleyin.',
    voice: 'Üçüncü adım. Açılan kutucukta Yükle butonuna tıklayın.',
    kind: 'confirm',
  },
  {
    title: '4. Masaüstü Uygulamasından Açın',
    caption: 'Uygulama ayrı pencere olarak açılır; bildirimlere izin vererek anlık takip yapın.',
    voice: 'Dördüncü adım. Artık tek tıkla masaüstü uygulaması olarak açabilir ve anlık bildirim alabilirsiniz.',
    kind: 'done_notify',
  },
];

/** Pulsing animated finger/cursor pointer simulating a real user tap */
const TapPointer: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    aria-hidden="true"
    className={`pointer-events-none absolute flex items-center justify-center ${className}`}
  >
    <span className="absolute w-7 h-7 rounded-full bg-[#DE4A36]/35 animate-ping" />
    <span className="w-5 h-5 rounded-full bg-[#DE4A36] border-2 border-white shadow-lg flex items-center justify-center text-[9px] font-black text-white">
      ●
    </span>
  </span>
);

export const InstallAppGuide: React.FC = () => {
  const [isStandalone, setIsStandalone] = useState(true);
  const [dismissedPill, setDismissedPill] = useState(false);
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<GuidePlatform>('ios');
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installedDone, setInstalledDone] = useState(false);

  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const runIdRef = useRef(0);

  const steps =
    platform === 'ios' ? IOS_STEPS : platform === 'android' ? ANDROID_STEPS : DESKTOP_STEPS;
  const currentStep = steps[stepIdx] || steps[0];

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = navigator.userAgent.toLowerCase();
    const isIOS =
      /iphone|ipad|ipod/.test(ua) ||
      (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    if (isIOS) setPlatform('ios');
    else if (/android/.test(ua)) setPlatform('android');
    else setPlatform('desktop');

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
    };
    const onInstalled = () => {
      setInstalledDone(true);
      setDeferredPrompt(null);
    };
    const onExternalOpen = () => {
      unlockCoachAudio();
      setOpen(true);
      setStepIdx(0);
      setPlaying(true);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.addEventListener('fzt-open-install-guide', onExternalOpen);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
      window.removeEventListener('fzt-open-install-guide', onExternalOpen);
    };
  }, []);

  // Sequentially prefetch only the active platform's cues so TTS stays crisp and never drops
  useEffect(() => {
    if (!open) {
      runIdRef.current += 1;
      setPlaying(false);
      stopCoachAudio();
      return;
    }
    prefetchCoachCues(
      steps.map((s) => s.voice),
      'voice'
    );
  }, [open, platform]);

  // Sequential async runner: awaits full voice completion before advancing (zero cut-offs!)
  useEffect(() => {
    if (!open || !playing) return;
    const myRun = ++runIdRef.current;
    let cancelled = false;
    let gapTimer: number | null = null;

    const run = async () => {
      const step = steps[stepIdx];
      if (!step) return;

      if (soundOn) {
        await speakCoachCue(step.voice, 'voice');
      } else {
        await new Promise((r) => setTimeout(r, 3200));
      }

      if (cancelled || myRun !== runIdRef.current) return;

      gapTimer = window.setTimeout(() => {
        if (cancelled || myRun !== runIdRef.current) return;
        if (stepIdx < steps.length - 1) {
          setStepIdx((i) => i + 1);
        } else {
          setPlaying(false);
        }
      }, 950);
    };

    void run();

    return () => {
      cancelled = true;
      if (gapTimer) window.clearTimeout(gapTimer);
    };
  }, [open, playing, stepIdx, platform, soundOn]);

  const handleOpen = () => {
    unlockCoachAudio();
    setOpen(true);
    setStepIdx(0);
    setPlaying(true);
  };

  const handleSwitchPlatform = (p: GuidePlatform) => {
    unlockCoachAudio();
    stopCoachAudio();
    runIdRef.current += 1;
    setPlatform(p);
    setStepIdx(0);
    setPlaying(true);
  };

  const handleSelectStep = (idx: number) => {
    unlockCoachAudio();
    stopCoachAudio();
    runIdRef.current += 1;
    setStepIdx(idx);
    setPlaying(true);
  };

  const handleTogglePlay = () => {
    unlockCoachAudio();
    if (playing) {
      stopCoachAudio();
      runIdRef.current += 1;
      setPlaying(false);
    } else {
      if (stepIdx >= steps.length - 1) setStepIdx(0);
      setPlaying(true);
    }
  };

  const handleDirectInstall = async () => {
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
      {/* Subtle floating install pill — raised on mobile so it never covers bottom nav bars */}
      {!dismissedPill && !open && (
        <div className="print:hidden fixed bottom-20 md:bottom-4 left-3 md:left-4 z-40 flex items-center gap-1 bg-[#1C352E] text-white rounded-full shadow-xl border border-white/15 pl-3 pr-1 py-1.5">
          <button
            type="button"
            onClick={handleOpen}
            className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#E7D3B0]" />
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

      {/* Animated Voice-Narrated Click-Simulation Modal */}
      {open && (
        <div className="print:hidden fixed inset-0 z-50 bg-[#14201C]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-md w-full p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#3B665B]">
                  Adım Adım Sesli Kurulum Rehberi
                </div>
                <h2 className="font-editorial text-2xl font-bold text-[#1E2422] mt-0.5">
                  Ana Ekrana Ekle
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 rounded-xl hover:bg-[#F3F0EA] cursor-pointer"
                aria-label="Kapat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 3-Platform Switch */}
            <div className="grid grid-cols-3 gap-1 bg-[#F3F0EA] p-1 rounded-2xl text-[11px] font-bold">
              <button
                type="button"
                onClick={() => handleSwitchPlatform('ios')}
                className={`py-2 px-1 rounded-xl cursor-pointer transition-colors ${
                  platform === 'ios' ? 'bg-[#3B665B] text-white shadow-xs' : 'text-[#5C6763]'
                }`}
              >
                iPhone (Safari)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPlatform('android')}
                className={`py-2 px-1 rounded-xl cursor-pointer transition-colors ${
                  platform === 'android' ? 'bg-[#3B665B] text-white shadow-xs' : 'text-[#5C6763]'
                }`}
              >
                Android (Chrome)
              </button>
              <button
                type="button"
                onClick={() => handleSwitchPlatform('desktop')}
                className={`py-2 px-1 rounded-xl cursor-pointer transition-colors ${
                  platform === 'desktop' ? 'bg-[#3B665B] text-white shadow-xs' : 'text-[#5C6763]'
                }`}
              >
                Bilgisayar
              </button>
            </div>

            {/* 1-Click Direct Install for Chrome / Android / Desktop when supported */}
            {deferredPrompt && platform !== 'ios' && (
              <button
                type="button"
                onClick={handleDirectInstall}
                className="w-full py-3 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <Download className="w-4 h-4" /> Tek Tıkla Uygulamayı Yükle
              </button>
            )}

            {/* Simulated Device Screen Player */}
            <div className="relative bg-gradient-to-b from-[#1C352E] to-[#11201B] rounded-3xl p-4 text-white overflow-hidden">
              {/* Clickable step progress dots */}
              <div className="flex gap-1.5 mb-3">
                {steps.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Adım ${i + 1}`}
                    onClick={() => handleSelectStep(i)}
                    className={`flex-1 h-1.5 rounded-full cursor-pointer transition-all ${
                      i <= stepIdx ? 'bg-[#E7D3B0]' : 'bg-white/20'
                    }`}
                  />
                ))}
              </div>

              {/* Realistic Device Mockup */}
              <div
                className={`mx-auto bg-[#FAF8F5] text-[#1E2422] border-4 border-[#0D1613] shadow-2xl flex flex-col overflow-hidden relative ${
                  platform === 'desktop'
                    ? 'w-full max-w-[330px] h-[215px] rounded-2xl'
                    : 'w-[225px] h-[270px] rounded-[28px]'
                }`}
              >
                {/* Top Status / Browser Bar */}
                {platform === 'desktop' ? (
                  <div className="bg-[#E5E9F0] px-2.5 py-1.5 flex items-center gap-1.5 border-b border-[#CBD5E1]">
                    <div className="flex gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#EF4444]" />
                      <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                      <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                    </div>
                    <div className="flex-1 bg-white rounded-md px-2 py-0.5 text-[9px] text-[#334155] flex items-center justify-between gap-1 border border-[#CBD5E1] relative">
                      <span className="truncate">{SITE_URL}</span>
                      <span className="relative inline-flex items-center justify-center w-5 h-5 rounded bg-[#EBF2EF] text-[#2B5046] shrink-0">
                        <Download className="w-3 h-3" />
                        {currentStep.kind === 'menu_tap' && (
                          <TapPointer className="-bottom-2 -right-2" />
                        )}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="h-6 bg-[#2B5046] flex items-center justify-between px-3 text-[8px] text-white/85">
                    <span>09:41</span>
                    <div className="w-12 h-2.5 rounded-full bg-[#0D1613]" />
                    <span>100%</span>
                  </div>
                )}

                {/* Android Chrome Top Bar */}
                {platform === 'android' && currentStep.kind !== 'open_browser' && (
                  <div className="flex items-center justify-between gap-1 px-2.5 py-1.5 bg-white border-b border-[#E5E0D8] relative">
                    <div className="flex-1 bg-[#F1F5F9] rounded-full px-2 py-1 text-[9px] text-[#334155] truncate flex items-center gap-1">
                      <Globe className="w-2.5 h-2.5 text-[#3B665B] shrink-0" />
                      <span className="truncate">{SITE_URL}</span>
                    </div>
                    <div className="relative p-1 rounded-full shrink-0">
                      <MoreVertical className="w-3.5 h-3.5 text-[#1E2422]" />
                      {currentStep.kind === 'menu_tap' && (
                        <TapPointer className="-bottom-1 -right-1" />
                      )}
                    </div>
                  </div>
                )}

                {/* Simulated Screen Body */}
                <div className="flex-1 p-3 flex flex-col items-center justify-center text-center relative">
                  {currentStep.kind === 'open_browser' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#E2E8F0]" />
                        <div className="relative w-10 h-10 rounded-xl flex items-center justify-center shadow-md bg-white border border-[#CBD5E1]">
                          {platform === 'ios' ? (
                            <Compass className="w-6 h-6 text-[#0284C7]" />
                          ) : (
                            <Globe className="w-6 h-6 text-[#16A34A]" />
                          )}
                          <TapPointer className="-bottom-2 -right-2" />
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-[#E2E8F0]" />
                      </div>
                      <div className="text-[10px] font-bold text-[#1E2422]">
                        {platform === 'ios' ? 'Safari’ye dokunun' : 'Chrome’a dokunun'}
                      </div>
                    </div>
                  )}

                  {currentStep.kind === 'type_url' && (
                    <div className="w-full space-y-2.5">
                      <div className="w-10 h-10 mx-auto rounded-2xl bg-[#3B665B] text-[#E7D3B0] font-editorial font-bold flex items-center justify-center text-sm shadow">
                        HK
                      </div>
                      <div className="bg-white border-2 border-[#3B665B] rounded-xl px-2.5 py-2 text-[10px] font-bold text-[#1E2422] shadow-sm relative">
                        {SITE_URL}
                        <span className="inline-block w-0.5 h-3 bg-[#3B665B] ml-0.5 animate-pulse align-middle" />
                      </div>
                      <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#3B665B] text-white text-[9px] font-bold relative">
                        {platform === 'desktop' ? (
                          <>
                            <Monitor className="w-3 h-3" /> Aç
                          </>
                        ) : (
                          'Git / Aç'
                        )}
                        <TapPointer className="-bottom-2 -right-2" />
                      </div>
                    </div>
                  )}

                  {currentStep.kind === 'menu_tap' && (
                    <div className="space-y-2">
                      <div className="w-11 h-11 mx-auto rounded-2xl bg-[#3B665B] text-[#E7D3B0] font-editorial font-bold flex items-center justify-center text-sm shadow">
                        HK
                      </div>
                      <div className="text-[11px] font-bold text-[#1E2422]">Fzt. Hilal Kaleli</div>
                      <div className="text-[9px] text-[#5C6763] px-2">
                        {platform === 'ios'
                          ? 'Aşağıdaki Paylaş simgesine dokunun'
                          : platform === 'android'
                            ? 'Sağ üstteki ⋮ menüsüne dokunun'
                            : 'Adres çubuğu sağındaki Yükle simgesine tıklayın'}
                      </div>
                    </div>
                  )}

                  {currentStep.kind === 'add_option' && (
                    <div className="w-full bg-white rounded-2xl border border-[#DDD6CC] shadow-lg p-2.5 space-y-1.5 text-left">
                      <div className="h-2.5 w-24 rounded bg-[#ECE8E0]" />
                      <div className="relative flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[#EBF2EF] border-2 border-[#3B665B] text-[#1C352E] text-[10px] font-bold">
                        <span className="truncate">
                          {platform === 'ios' ? 'Ana Ekrana Ekle' : 'Uygulamayı yükle'}
                        </span>
                        <PlusSquare className="w-4 h-4 shrink-0" />
                        <TapPointer className="-bottom-2 -right-1" />
                      </div>
                      <div className="h-2.5 w-28 rounded bg-[#ECE8E0]" />
                    </div>
                  )}

                  {currentStep.kind === 'confirm' && (
                    <div className="w-full bg-white rounded-2xl border border-[#DDD6CC] shadow-lg p-3 space-y-3">
                      <div className="flex items-center justify-between text-[10px] border-b border-[#EFEAE0] pb-1.5">
                        <span className="text-[#6C7773]">İptal</span>
                        <span className="font-bold text-[#1E2422]">Fzt. Hilal</span>
                        <span className="relative font-extrabold text-[#0284C7] px-2 py-0.5 rounded bg-[#E0F2FE]">
                          {platform === 'ios' ? 'Ekle' : 'Yükle'}
                          <TapPointer className="-bottom-2 -right-2" />
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-left">
                        <div className="w-9 h-9 rounded-xl bg-[#3B665B] text-[#E7D3B0] font-editorial font-bold flex items-center justify-center text-xs shrink-0">
                          HK
                        </div>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold truncate">Fzt. Hilal Kaleli</div>
                          <div className="text-[8px] text-[#5C6763] truncate">{SITE_URL}</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {currentStep.kind === 'done_notify' && (
                    <div className="space-y-2.5 w-full">
                      <div className="w-11 h-11 mx-auto rounded-2xl bg-[#3B665B] text-[#E7D3B0] font-editorial font-bold flex items-center justify-center text-sm shadow-md ring-2 ring-[#E7D3B0]">
                        HK
                      </div>
                      <div className="bg-white rounded-2xl border border-[#A6D8BC] p-2 shadow-sm relative mx-auto max-w-[185px]">
                        <div className="flex items-center gap-1.5 text-[9px] font-bold text-[#1C5C3A]">
                          <Bell className="w-3 h-3 shrink-0" /> Bildirimlere İzin Ver
                        </div>
                        <div className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#2B5046] text-white text-[9px] font-bold relative">
                          <CheckCircle2 className="w-2.5 h-2.5" /> İzin Ver
                          <TapPointer className="-bottom-2 -right-2" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* iOS Safari Bottom Toolbar */}
                {platform === 'ios' && currentStep.kind !== 'open_browser' && (
                  <div className="bg-white border-t border-[#E5E0D8] px-4 py-1.5 flex items-center justify-between text-[#5C6763] relative">
                    <span className="text-[10px]">‹</span>
                    <div className="relative p-1">
                      <Share className="w-4 h-4 text-[#0284C7]" />
                      {currentStep.kind === 'menu_tap' && (
                        <TapPointer className="-top-2 -right-2" />
                      )}
                    </div>
                    <span className="text-[10px]">›</span>
                  </div>
                )}
              </div>

              {/* Caption */}
              <div className="mt-3 text-center space-y-1">
                <div className="text-sm font-bold text-[#E7D3B0]">{currentStep.title}</div>
                <p className="text-xs text-white/85 leading-relaxed">{currentStep.caption}</p>
              </div>

              {/* Controls */}
              <div className="mt-3 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {playing ? 'Duraklat' : 'Oynat'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectStep(0)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Başa Sar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    unlockCoachAudio();
                    if (soundOn) stopCoachAudio();
                    setSoundOn((s) => !s);
                  }}
                  aria-label="Ses"
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
                >
                  {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
