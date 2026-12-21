import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Smartphone, X } from 'lucide-react';
import {
  getNotificationSupportState,
  NotificationSupportState,
  requestDeviceNotificationPermission,
  subscribeDeviceToWebPush,
} from '../lib/deviceNotifications';
import { StoredPushSubscription } from '../types/clinic';

interface NotificationPermissionBannerProps {
  role: 'patient' | 'admin';
  compact?: boolean;
  showDeniedHint?: boolean;
  onSubscribed?: (sub: StoredPushSubscription) => void | Promise<void>;
}

export const NotificationPermissionBanner: React.FC<NotificationPermissionBannerProps> = ({
  role,
  compact = false,
  showDeniedHint = false,
  onSubscribed,
}) => {
  const [state, setState] = useState<NotificationSupportState>('unsupported');
  const [dismissed, setDismissed] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [justEnabled, setJustEnabled] = useState(false);

  const dismissKey = `fzt_notif_banner_dismissed_${role}`;

  useEffect(() => {
    setState(getNotificationSupportState());
    try {
      if (!compact && sessionStorage.getItem(dismissKey) === '1') {
        setDismissed(true);
      }
    } catch {
      // ignore
    }
  }, [compact, dismissKey]);

  const handleEnable = async () => {
    setRequesting(true);
    try {
      const next = await requestDeviceNotificationPermission();
      setState(next);
      if (next === 'granted') {
        setJustEnabled(true);
        const sub = await subscribeDeviceToWebPush();
        if (sub && onSubscribed) {
          await onSubscribed(sub);
        }
      }
    } finally {
      setRequesting(false);
    }
  };

  const handleOpenInstall = () => {
    window.dispatchEvent(new Event('fzt-open-install-guide'));
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      sessionStorage.setItem(dismissKey, '1');
    } catch {
      // ignore
    }
  };

  if (justEnabled) {
    return (
      <div className="rounded-2xl bg-[#EBF7F0] border border-[#A6D8BC] px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-[#1C5C3A]">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        Bildirimler aktif! Yeni güncellemeler bu cihaza anlık düşecek.
      </div>
    );
  }

  if (dismissed || state === 'unsupported' || state === 'granted') return null;

  if (state === 'denied') {
    if (!showDeniedHint) return null;
    return (
      <div className="rounded-2xl bg-[#FDF8F2] border border-[#E7D8C3] px-3.5 py-2.5 text-[11px] text-[#6B4A23]">
        Bu cihazda bildirim izni kapalı görünüyor. Tarayıcı veya telefon <strong>Ayarlar → Bildirimler</strong> menüsünden yeniden açabilirsiniz.
      </div>
    );
  }

  if (state === 'ios_needs_install') {
    return (
      <div className={`rounded-2xl bg-[#F2F6F4] border border-[#CFE0D9] ${compact ? 'p-3' : 'p-3.5'} flex items-center justify-between gap-2.5`}>
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#2B5046] text-[#E7D3B0] flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#1E2422]">iPhone / iPad Anlık Bildirimleri</div>
            <p className="text-[11px] text-[#4A5551] leading-snug">
              Bildirim alabilmek için önce uygulamayı <strong>Ana Ekrana Ekle</strong>yin.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleOpenInstall}
            className="px-3 py-1.5 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
          >
            Nasıl?
          </button>
          {!compact && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Kapat"
              className="p-1 rounded-lg text-[#6C7773] hover:bg-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  }

  // state === 'default'
  return (
    <div className={`rounded-2xl bg-[#FFF8EB] border border-[#EAD0B3] ${compact ? 'p-3' : 'p-3.5'} flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5`}>
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-xl bg-[#D9822B] text-white flex items-center justify-center shrink-0">
          <Bell className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#5C340C]">Anlık Bildirimlere İzin Ver</div>
          <p className="text-[11px] text-[#7A5226] leading-snug">
            {role === 'admin'
              ? 'Danışan form gönderdiğinde veya mesaj yazdığında cihazınıza anında bildirim düşsün.'
              : 'Programınız güncellendiğinde veya paketiniz başlatıldığında cihazınıza anında bildirim düşsün.'}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0 ml-auto">
        <button
          type="button"
          disabled={requesting}
          onClick={handleEnable}
          className="px-3.5 py-2 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-[11px] font-extrabold cursor-pointer whitespace-nowrap disabled:opacity-60"
        >
          {requesting ? 'Bekleniyor...' : 'İzin Ver'}
        </button>
        {!compact && (
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Kapat"
            className="p-1.5 rounded-lg text-[#7A5226] hover:bg-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};
