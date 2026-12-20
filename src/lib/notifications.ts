import { loadSettings } from './storage';

/**
 * 100% ÜCRETSİZ iPad / iPhone Anlık Bildirim Motoru (ntfy.sh)
 * Danışan anamnez veya haftalık kontrol gönderdiğinde Hilal Hanım'ın
 * iPad/iPhone ekranına anında kilit ekranı bildirimi düşer.
 */
export async function triggerFreePushNotification(title: string, body: string): Promise<boolean> {
  try {
    const settings = await loadSettings();
    const topic = (settings.ntfyTopic || '').trim();
    if (!topic) return false;

    const cleanTopic = topic.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanTopic) return false;

    await fetch(`https://ntfy.sh/${cleanTopic}`, {
      method: 'POST',
      headers: {
        Title: title,
        Priority: 'high',
        Tags: 'medical_symbol,bell',
      },
      body,
    });
    return true;
  } catch (err) {
    console.warn('Ücretsiz bildirim gönderilemedi:', err);
    return false;
  }
}
