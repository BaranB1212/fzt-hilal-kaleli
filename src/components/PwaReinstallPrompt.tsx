import React, { useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Smartphone, X } from 'lucide-react';

/**
 * Bu sürüm numarasını YALNIZCA uygulama ikonu, manifest, kısa ad veya start_url
 * değiştiğinde (yani ana ekrana sabitlenmiş kısayolun silinip tekrar eklenmesi
 * gerektiğinde) artırın. Normal ekran/özellik güncellemeleri AppAutoUpdater ile
 * otomatik yenilenir; kullanıcıyı gereksiz yere rahatsız etmez.
 */
export const PWA_SHELL_VERSION = 2;

export const PWA_SHELL_CHANGELOG =
  'Yeni HK/FZT uygulama logosu, kısa uygulama adı ("Fzt. Hilal") ve geliştirilmiş bildirim altyapısı eklendi.';

const STORAGE_KEY = 'fzt_pwa_shell_v';
const SESSION_DISMISS_KEY = 'fzt_pwa_reinstall_later';

type PlatformKind = 'ios' | 'android' | 'desktop';

function detectPlatform(): PlatformKind {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent || '';
  if (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
  ) {
    return 'ios';
  }
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
  );
}

export const PwaReinstallPrompt: React.FC = () => {
  const [visible, setVisible] = useState(false);
  const [platform, setPlatform] = useState<PlatformKind>('ios');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setPlatform(detectPlatform());

    // Newly pinned shortcuts open with /?pwa=<N> — record version & clean URL
    try {
      const params = new URLSearchParams(window.location.search);
      const pwaParam = Number(params.get('pwa') || '0');
      if (pwaParam >= PWA_SHELL_VERSION) {
        localStorage.setItem(STORAGE_KEY, String(PWA_SHELL_VERSION));
        params.delete('pwa');
        const nextSearch = params.toString();
        const nextUrl =
          window.location.pathname + (nextSearch ? `?${nextSearch}` : '') + window.location.hash;
        window.history.replaceState({}, '', nextUrl);
        return;
      }
    } catch {
      // ignore storage/history errors
    }

    // Regular browser visitors always receive updates automatically — never bother them
    if (!isStandaloneMode()) return;

    try {
      const savedV = Number(localStorage.getItem(STORAGE_KEY) || '0');
      const snoozed = sessionStorage.getItem(SESSION_DISMISS_KEY) === '1';
      if (savedV < PWA_SHELL_VERSION && !snoozed) {
        setVisible(true);
      }
    } catch {
      // ignore
    }
  }, []);

  if (!visible) return null;

  const handleConfirmUpdated = () => {
    try {
      localStorage.setItem(STORAGE_KEY, String(PWA_SHELL_VERSION));
    } catch {
      // ignore
    }
    setVisible(false);
  };

  const handleLater = () => {
    try {
      sessionStorage.setItem(SESSION_DISMISS_KEY, '1');
    } catch {
      // ignore
    }
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Yeni Logo ve Uygulama Güncellemesi"
      className="no-print fixed bottom-20 md:bottom-5 inset-x-3 md:inset-x-auto md:right-5 md:max-w-md z-[60] bg-white rounded-3xl border border-[#3B665B]/40 shadow-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#EBF2EF] text-[#25423B] flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-editorial text-lg font-bold text-[#1E2422] leading-tight">
              Yeni Logo &amp; Uygulama Güncellemesi
            </h3>
            <p className="text-[11px] text-[#3B665B] font-semibold">
              Kısayolunuzu yenileyin
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLater}
          aria-label="Kapat"
          className="p-1.5 rounded-xl text-[#5C6763] hover:bg-[#FAF8F5] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-[#4A5551] leading-relaxed">
        {PWA_SHELL_CHANGELOG} Eski ana ekran kısayolunuz bu güncellemeyi otomatik almayabilir.
      </p>

      <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-3 text-xs text-[#1E2422] space-y-1">
        {platform === 'ios' && (
          <>
            <div>
              <strong>1)</strong> Ana ekrandaki eski kısayola basılı tutup <strong>Uygulamayı Sil</strong> deyin.
            </div>
            <div>
              <strong>2)</strong> Safari’den <strong>fzt-hilal-kaleli.vercel.app</strong> açıp <strong>Paylaş → Ana Ekrana Ekle</strong> yapın.
            </div>
          </>
        )}
        {platform === 'android' && (
          <>
            <div>
              <strong>1)</strong> Ana ekrandaki eski kısayolu basılı tutup kaldırın.
            </div>
            <div>
              <strong>2)</strong> Chrome’dan siteyi açıp <strong>⋮ → Uygulamayı Yükle</strong> seçeneğine dokunun.
            </div>
          </>
        )}
        {platform === 'desktop' && (
          <>
            <div>
              <strong>1)</strong> Mevcut masaüstü / Chrome uygulama kısayolunu kaldırın.
            </div>
            <div>
              <strong>2)</strong> Chrome adres çubuğunun sağındaki <strong>Yükle</strong> simgesine tıklayın.
            </div>
          </>
        )}
      </div>

      <div className="flex items-start gap-2 text-[11px] text-[#25423B] bg-[#EBF2EF] rounded-xl px-3 py-2">
        <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Hesabınız, programınız ve tüm verileriniz bulutta güvendedir — silip tekrar eklediğinizde hiçbir veri kaybolmaz.
        </span>
      </div>

      <div className="flex items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={handleConfirmUpdated}
          className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Yeniledim / Kapat
        </button>
        <button
          type="button"
          onClick={handleLater}
          className="px-4 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#DDD6CC] text-[#5C6763] text-xs font-semibold cursor-pointer"
        >
          Daha Sonra
        </button>
      </div>
    </div>
  );
};
