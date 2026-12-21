import { loadSettings } from './storage';
import { sendWebPush } from './deviceNotifications';
import { AdminNotificationCategory } from '../types/clinic';
import { isAdminNotifEnabled } from './adminAlerts';

/**
 * 100% ÜCRETSİZ iPad / iPhone / Android / Masaüstü Anlık Bildirim Motoru
 * 1) Gerçek Web Push (kapalı uygulama dahil, VAPID tanımlıysa)
 * 2) ntfy.sh (isteğe bağlı ek kanal)
 * Kategori verildiğinde Ayarlar → Bildirim Tercihleri kontrol edilir.
 */
export async function triggerFreePushNotification(
  title: string,
  body: string,
  url = '/panel',
  category?: AdminNotificationCategory
): Promise<boolean> {
  let ok = false;
  try {
    const settings = await loadSettings();

    // Respect Admin notification category preferences (manual test omits category)
    if (category && !isAdminNotifEnabled(settings, category)) {
      return false;
    }

    // 1. Real closed-app Web Push to all subscribed Admin devices
    if (settings.adminPushSubscriptions && settings.adminPushSubscriptions.length > 0) {
      const sent = await sendWebPush(settings.adminPushSubscriptions, {
        title,
        body,
        url,
        tag: `fzt-adm-${Date.now()}`,
      });
      if (sent) ok = true;
    }

    // 2. Optional ntfy.sh channel
    const topic = (settings.ntfyTopic || '').trim();
    if (topic) {
      const cleanTopic = topic.replace(/[^a-zA-Z0-9_-]/g, '');
      if (cleanTopic) {
        await fetch(`https://ntfy.sh/${cleanTopic}`, {
          method: 'POST',
          headers: {
            Title: title,
            Priority: 'high',
            Tags: 'medical_symbol,bell',
          },
          body,
        });
        ok = true;
      }
    }
    return ok;
  } catch (err) {
    console.warn('Ücretsiz bildirim gönderilemedi:', err);
    return ok;
  }
}
