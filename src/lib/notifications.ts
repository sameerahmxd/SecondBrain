export interface BrowserNotificationStatus {
  supported: boolean;
  permission: NotificationPermission | 'unsupported';
  backgroundDisclaimer: string;
}

export const BACKGROUND_NOTIFICATION_DISCLAIMER =
  'Because SecondBrain runs purely locally in your browser without a backend server, reminders fire inside the app and via browser notifications while the app is open. Reliable background notifications when the app is completely closed require additional server-side infrastructure (e.g., a push server and scheduled worker).';

export function getBrowserNotificationStatus(): BrowserNotificationStatus {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  return {
    supported,
    permission: supported ? Notification.permission : 'unsupported',
    backgroundDisclaimer: BACKGROUND_NOTIFICATION_DISCLAIMER,
  };
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function showLocalBrowserNotification(
  title: string,
  body: string,
  tag?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const options: NotificationOptions = {
    body,
    icon: '/icons/icon-192.svg',
    badge: '/icons/icon-192.svg',
    tag: tag || 'secondbrain-reminder',
    data: { url: '/reminders' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}
