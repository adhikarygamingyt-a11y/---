import { FirebaseApp } from 'firebase/app';
import { getMessaging, getToken, isSupported as isMessagingSupported, onMessage } from 'firebase/messaging';
import { AppNotification, UserProfile } from '../types/ag';

export type OsNotificationResult = 'shown' | 'denied' | 'unsupported';

const DELIVERED_KEY_PREFIX = 'ag_push_seen_';
const INIT_BASELINE_KEY_PREFIX = 'ag_push_init_';

export function isPushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isPushSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isPushSupported()) return 'unsupported';
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return getNotificationPermission();
  }
}

export async function deliverLocalOsNotification(params: {
  title: string;
  body: string;
  icon?: string;
  tag?: string;
  data?: Record<string, unknown>;
}): Promise<OsNotificationResult> {
  if (!isPushSupported()) return 'unsupported';
  if (Notification.permission !== 'granted') return 'denied';

  const iconUrl =
    params.icon && params.icon.startsWith('http')
      ? params.icon
      : params.icon && params.icon.startsWith('/')
      ? params.icon
      : '/pwa-192x192.png';

  const notifOptions: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
  } = {
    body: params.body,
    icon: iconUrl,
    badge: '/pwa-192x192.png',
    tag: params.tag || `agbattle-${Date.now()}`,
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      url: '/',
      ...(params.data || {}),
    },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(params.title, notifOptions);
        return 'shown';
      }
    }
  } catch {
    // Fall back to Notification constructor below
  }

  try {
    const n = new Notification(params.title, notifOptions);
    n.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus error in sandboxed contexts
      }
      n.close();
    };
    return 'shown';
  } catch {
    return 'unsupported';
  }
}

export function isNotificationRelevantToUser(
  notif: AppNotification,
  profile: UserProfile,
  hasAnyRegistration: boolean,
  nowMs = Date.now()
): boolean {
  if (notif.scheduledForMs && notif.scheduledForMs > nowMs) {
    return false;
  }
  if (notif.targetType === 'all') {
    return true;
  }
  if (notif.targetType === 'user') {
    return notif.targetUserId === profile.uid;
  }
  if (notif.targetType === 'group') {
    if (notif.targetGroup === 'active') {
      return !profile.banned && (profile.accountStatus || 'active') === 'active';
    }
    if (notif.targetGroup === 'verified') {
      return Boolean(profile.verified);
    }
    if (notif.targetGroup === 'participants') {
      return hasAnyRegistration || (profile.matchesPlayed || 0) > 0;
    }
    return true;
  }
  return false;
}

function readSeenSet(uid: string): Set<string> {
  try {
    const raw = localStorage.getItem(`${DELIVERED_KEY_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeSeenSet(uid: string, set: Set<string>): void {
  try {
    const trimmed = Array.from(set).slice(-120);
    localStorage.setItem(`${DELIVERED_KEY_PREFIX}${uid}`, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota issues
  }
}

export function hasInitializedNotificationBaseline(uid: string): boolean {
  try {
    return localStorage.getItem(`${INIT_BASELINE_KEY_PREFIX}${uid}`) === '1';
  } catch {
    return true;
  }
}

export function markNotificationBaselineInitialized(uid: string, initialIds: string[]): void {
  const seen = readSeenSet(uid);
  initialIds.forEach((id) => seen.add(id));
  writeSeenSet(uid, seen);
  try {
    localStorage.setItem(`${INIT_BASELINE_KEY_PREFIX}${uid}`, '1');
  } catch {
    // Ignore
  }
}

export function hasDeliveredNotification(uid: string, notifId: string): boolean {
  return readSeenSet(uid).has(notifId);
}

export function markNotificationDelivered(uid: string, notifId: string): void {
  const seen = readSeenSet(uid);
  seen.add(notifId);
  writeSeenSet(uid, seen);
}

export async function initFcmForegroundIfConfigured(
  firebaseApp: FirebaseApp,
  onForegroundMessage: (payload: { title: string; body: string; icon?: string }) => void
): Promise<() => void> {
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;
  if (!vapidKey || typeof window === 'undefined') {
    return () => {};
  }

  try {
    const supported = await isMessagingSupported();
    if (!supported) return () => {};

    const messaging = getMessaging(firebaseApp);
    if (Notification.permission === 'granted' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready.catch(() => undefined);
      await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: reg,
      }).catch(() => null);
    }

    const unsub = onMessage(messaging, (payload) => {
      const title = payload.notification?.title || payload.data?.title || 'AG BATTLE';
      const body = payload.notification?.body || payload.data?.body || '';
      if (body) {
        onForegroundMessage({
          title,
          body,
          icon: payload.notification?.icon || '/pwa-192x192.png',
        });
      }
    });
    return unsub;
  } catch {
    return () => {};
  }
}
