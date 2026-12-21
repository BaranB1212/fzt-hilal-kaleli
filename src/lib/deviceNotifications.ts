import { StoredPushSubscription } from '../types/clinic';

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

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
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
      icon: '/icon-192.png',
      badge: '/icon-192.png',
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

/** Subscribes this device to real closed-app Web Push using server VAPID public key. */
export async function subscribeDeviceToWebPush(): Promise<StoredPushSubscription | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    return null;
  }
  if (!('Notification' in window) || Notification.permission !== 'granted') return null;

  try {
    const cfgRes = await fetch('/api/push', { cache: 'no-store' });
    if (!cfgRes.ok) return null;
    const cfg = await cfgRes.json();
    if (!cfg?.enabled || !cfg?.publicKey) return null;

    const reg = (await registerNotificationSW()) || (await navigator.serviceWorker.ready);
    if (!reg || !reg.pushManager) return null;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(cfg.publicKey) as unknown as BufferSource,
      });
    }
    const json = sub.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;

    return {
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      },
      userAgent: (navigator.userAgent || '').slice(0, 120),
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function mergePushSubscription(
  existing: StoredPushSubscription[] | undefined,
  sub: StoredPushSubscription
): StoredPushSubscription[] {
  const list = Array.isArray(existing) ? existing : [];
  return [sub, ...list.filter((x) => x && x.endpoint !== sub.endpoint)].slice(0, 8);
}

/** Sends a real closed-app Web Push notification via /api/push (non-blocking, safe). */
export async function sendWebPush(
  subscriptions: StoredPushSubscription[] | undefined,
  payload: { title: string; body: string; url?: string; tag?: string }
): Promise<boolean> {
  if (!subscriptions || subscriptions.length === 0) return false;
  try {
    const res = await fetch('/api/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subscriptions,
        title: payload.title,
        body: payload.body,
        url: payload.url || '/',
        tag: payload.tag || `fzt-${Date.now()}`,
      }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.sent > 0);
  } catch {
    return false;
  }
}
