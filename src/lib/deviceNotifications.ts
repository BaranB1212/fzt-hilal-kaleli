export type NotificationSupportState =
  | 'unsupported'
  | 'ios_needs_install'
  | 'default'
  | 'granted'
  | 'denied';

const NOTIFIED_KEY = 'fzt_notified_ids_v1';
const MAX_NOTIFIED_IDS = 100;

let swRegistration: ServiceWorkerRegistration | null = null;

function isIOSDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1)
  );
}

function isStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    Boolean((window.navigator as unknown as { standalone?: boolean }).standalone)
  );
}

export async function registerNotificationSW(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    if (swRegistration) return swRegistration;
    swRegistration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return swRegistration;
  } catch {
    return null;
  }
}

export function getNotificationSupportState(): NotificationSupportState {
  if (typeof window === 'undefined') return 'unsupported';
  // iPhone / iPad Safari only exposes Notification API inside a Home Screen PWA
  if (isIOSDevice() && !isStandaloneMode()) {
    return 'ios_needs_install';
  }
  if (!('Notification' in window)) return 'unsupported';
  const perm = Notification.permission;
  if (perm === 'granted') return 'granted';
  if (perm === 'denied') return 'denied';
  return 'default';
}

function wasAlreadyNotified(dedupeKey: string): boolean {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY);
    if (!raw) return false;
    const list: string[] = JSON.parse(raw);
    return Array.isArray(list) && list.includes(dedupeKey);
  } catch {
    return false;
  }
}

function markAsNotified(dedupeKey: string) {
  try {
    const raw = localStorage.getItem(NOTIFIED_KEY);
    const list: string[] = raw ? JSON.parse(raw) : [];
    const next = [dedupeKey, ...list.filter((x) => x !== dedupeKey)].slice(0, MAX_NOTIFIED_IDS);
    localStorage.setItem(NOTIFIED_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export async function showLocalDeviceNotification(
  title: string,
  body: string,
  url?: string,
  dedupeKey?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  if (dedupeKey && wasAlreadyNotified(dedupeKey)) return false;

  try {
    const reg = (await registerNotificationSW()) || (await navigator.serviceWorker?.getRegistration?.());
    const options: NotificationOptions = {
      body,
      icon: '/logo.svg',
      badge: '/logo.svg',
      tag: dedupeKey || `fzt-${Date.now()}`,
      data: { url: url || '/' },
    };

    if (reg && 'showNotification' in reg) {
      await reg.showNotification(title, options);
    } else {
      new Notification(title, options);
    }
    if (dedupeKey) markAsNotified(dedupeKey);
    return true;
  } catch {
    return false;
  }
}

export async function requestDeviceNotificationPermission(): Promise<NotificationSupportState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (isIOSDevice() && !isStandaloneMode()) return 'ios_needs_install';
  if (!('Notification' in window)) return 'unsupported';

  try {
    await registerNotificationSW();
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      await showLocalDeviceNotification(
        'Bildirimler Aktif!',
        'Fzt. Hilal Kaleli güncellemeleri ve program değişiklikleri artık bu cihaza anında bildirilecek.',
        window.location.pathname,
        `fzt-perm-granted-${new Date().toISOString().slice(0, 10)}`
      );
      return 'granted';
    }
    return result === 'denied' ? 'denied' : 'default';
  } catch {
    return getNotificationSupportState();
  }
}
