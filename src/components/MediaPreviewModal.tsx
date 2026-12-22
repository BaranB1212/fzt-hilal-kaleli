import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';

export interface PreviewableMedia {
  name: string;
  dataUrl: string;
  mimeType?: string;
  type?: string;
  note?: string;
}

export function isPdfMedia(item?: Partial<PreviewableMedia> | null): boolean {
  if (!item) return false;
  return (
    item.type === 'rapor_pdf' ||
    item.mimeType === 'application/pdf' ||
    Boolean(item.dataUrl && item.dataUrl.startsWith('data:application/pdf')) ||
    Boolean(item.name && item.name.toLowerCase().endsWith('.pdf'))
  );
}

export function isIosOrStandalonePwa(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    Boolean(window.matchMedia?.('(display-mode: standalone)').matches) ||
    Boolean((navigator as { standalone?: boolean }).standalone);
  return isIos || isStandalone;
}

export function dataUrlToBlob(dataUrl: string, fallbackMime = 'application/octet-stream'): Blob {
  if (!dataUrl || !dataUrl.startsWith('data:')) {
    return new Blob([], { type: fallbackMime });
  }
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return new Blob([], { type: fallbackMime });
  }
  const header = dataUrl.slice(5, commaIdx);
  const isBase64 = header.includes(';base64');
  const mime = header.split(';')[0] || fallbackMime;
  const payload = dataUrl.slice(commaIdx + 1);

  if (isBase64) {
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  return new Blob([decodeURIComponent(payload)], { type: mime });
}

export async function resolveMediaBlob(
  dataUrl: string,
  fallbackMime = 'application/octet-stream'
): Promise<Blob> {
  if (dataUrl.startsWith('data:')) {
    return dataUrlToBlob(dataUrl, fallbackMime);
  }
  const res = await fetch(dataUrl);
  return await res.blob();
}

export async function openDataUrlInNewTab(
  dataUrl: string,
  mimeType?: string
): Promise<boolean> {
  if (!dataUrl) return false;
  try {
    const blob = await resolveMediaBlob(dataUrl, mimeType || 'application/pdf');
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return Boolean(win);
  } catch {
    return false;
  }
}

export async function downloadOrShareDataUrl(
  dataUrl: string,
  filename: string,
  mimeType?: string
): Promise<'shared' | 'downloaded' | 'opened' | 'cancelled'> {
  if (!dataUrl) return 'cancelled';
  const inferredMime =
    mimeType ||
    (filename.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
  const blob = await resolveMediaBlob(dataUrl, inferredMime);
  const finalMime = blob.type || inferredMime;
  const file = new File([blob], filename || 'dosya', { type: finalMime });

  const isMobile =
    isIosOrStandalonePwa() ||
    (typeof navigator !== 'undefined' && /Android|Mobile/i.test(navigator.userAgent || ''));

  if (isMobile) {
    try {
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (nav?.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({ files: [file], title: filename });
        return 'shared';
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') return 'cancelled';
    }
  }

  const url = URL.createObjectURL(blob);

  if (isIosOrStandalonePwa()) {
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    if (opened) {
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return 'opened';
    }
  }

  const a = document.createElement('a');
  a.href = url;
  a.download = filename || 'dosya';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return 'downloaded';
}

interface MediaPreviewModalProps {
  item: PreviewableMedia | null;
  onClose: () => void;
}

export const MediaPreviewModal: React.FC<MediaPreviewModalProps> = ({ item, onClose }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState('');

  const isPdf = isPdfMedia(item);

  useEffect(() => {
    setFeedback('');
    if (!item?.dataUrl) {
      setBlobUrl(null);
      return;
    }
    if (!item.dataUrl.startsWith('data:')) {
      setBlobUrl(item.dataUrl);
      return;
    }
    try {
      const blob = dataUrlToBlob(
        item.dataUrl,
        isPdf ? 'application/pdf' : item.mimeType || 'image/jpeg'
      );
      const url = URL.createObjectURL(blob);
      setBlobUrl(url);
      return () => {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      };
    } catch {
      setBlobUrl(item.dataUrl);
    }
  }, [item, isPdf]);

  if (!item) return null;

  const handleDownload = async () => {
    setActionBusy(true);
    setFeedback('');
    try {
      const res = await downloadOrShareDataUrl(
        item.dataUrl,
        item.name,
        isPdf ? 'application/pdf' : item.mimeType
      );
      if (res === 'shared') setFeedback('Paylaşım / Kaydetme penceresi açıldı.');
      else if (res === 'opened') setFeedback('Dosya yeni sekmede açıldı.');
      else if (res === 'downloaded') setFeedback('İndirme başlatıldı.');
    } catch {
      setFeedback('Dosya hazırlanamadı. Yeni sekmede açmayı deneyin.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleOpenTab = async () => {
    const ok = await openDataUrlInNewTab(
      item.dataUrl,
      isPdf ? 'application/pdf' : item.mimeType
    );
    if (!ok) {
      setFeedback('Açılır pencere engellendi. İndir / Kaydet butonunu kullanabilirsiniz.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-[#0F1715]/95 backdrop-blur-xs flex flex-col"
      onClick={onClose}
    >
      {/* Top Action Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] bg-[#162420] border-b border-white/10 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex-1 flex items-center gap-2">
          {isPdf && <FileText className="w-4 h-4 text-[#E7D3B0] shrink-0" />}
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold truncate">{item.name}</div>
            {item.note && (
              <div className="text-[10px] text-white/70 truncate">{item.note}</div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={handleDownload}
            disabled={actionBusy}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl bg-[#3B665B] hover:bg-[#497B6E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <Download className="w-4 h-4" /> İndir / Kaydet
          </button>
          <button
            type="button"
            onClick={handleOpenTab}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold cursor-pointer"
          >
            <ExternalLink className="w-4 h-4" /> Yeni Sekmede Aç
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className="px-4 py-2 bg-[#2B5046] text-[#E7F6EF] text-xs font-semibold text-center"
          onClick={(e) => e.stopPropagation()}
        >
          {feedback}
        </div>
      )}

      {/* Preview Area */}
      <div
        className="flex-1 min-h-0 p-2 sm:p-4 flex items-center justify-center overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {isPdf ? (
          blobUrl ? (
            <iframe
              src={blobUrl}
              title={item.name}
              className="w-full h-full bg-white rounded-xl border border-white/15 shadow-2xl"
            />
          ) : (
            <div className="text-white/80 text-sm">PDF önizlemesi hazırlanıyor...</div>
          )
        ) : (
          <img
            src={blobUrl || item.dataUrl}
            alt={item.name}
            className="max-h-full max-w-full object-contain rounded-xl shadow-2xl"
          />
        )}
      </div>

      {/* Bottom Helper Bar for PDF on iOS/iPadOS */}
      {isPdf && (
        <div
          className="px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] bg-[#162420] border-t border-white/10 text-[11px] text-white/80 text-center"
          onClick={(e) => e.stopPropagation()}
        >
          iPhone/iPad’de tüm sayfaları görmek, yazdırmak veya kaydetmek için yukarıdaki{' '}
          <strong className="text-white">İndir / Kaydet</strong> veya{' '}
          <strong className="text-white">Yeni Sekmede Aç</strong> butonunu kullanın.
        </div>
      )}
    </div>
  );
};
