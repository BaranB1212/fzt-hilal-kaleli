import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  Download,
  FileText,
  ImagePlus,
  Loader2,
  MessageCircle,
  Paperclip,
  Send,
  X,
} from 'lucide-react';
import { MessageAttachment, Patient, PatientMessage } from '../types/clinic';
import { compressImageFile, generateId } from '../lib/storage';
import {
  MediaPreviewModal,
  PreviewableMedia,
  downloadOrShareDataUrl,
  isPdfMedia,
} from './MediaPreviewModal';

interface ClinicChatPanelProps {
  role: 'patient' | 'clinician';
  patient: Patient;
  clinicianName?: string;
  onSendMessage: (payload: { text: string; attachments: MessageAttachment[] }) => Promise<void>;
  onMarkRead: () => Promise<void>;
  sending?: boolean;
  heightClass?: string;
}

const MAX_ATTACHMENTS = 4;
const MAX_NON_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

function formatDateTimeTr(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDayBadge(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const todayKey = getDateKey(new Date().toISOString());
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yestKey = getDateKey(yest.toISOString());
  const key = getDateKey(iso);
  if (key === todayKey) return 'Bugün';
  if (key === yestKey) return 'Dün';
  return d.toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImageFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  return (
    file.type.startsWith('image/') ||
    lower.endsWith('.heic') ||
    lower.endsWith('.heif') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp')
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

export const ClinicChatPanel: React.FC<ClinicChatPanelProps> = ({
  role,
  patient,
  clinicianName = 'Fzt. Hilal Kaleli',
  onSendMessage,
  onMarkRead,
  sending = false,
  heightClass = 'h-[calc(100dvh-13.5rem)] md:h-[600px]',
}) => {
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewMedia, setPreviewMedia] = useState<PreviewableMedia | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const markReadInFlightRef = useRef(false);

  const messages: PatientMessage[] = useMemo(() => {
    return [...(patient.messages || [])].sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
  }, [patient.messages]);

  const title = role === 'patient' ? 'Fizyoterapistime Danış' : 'Danışanıma Danış';
  const subtitle =
    role === 'patient'
      ? `${clinicianName} ile birebir mesajlaşma • Fotoğraf ve dosya paylaşabilirsiniz.`
      : `${patient.fullName} ile birebir mesajlaşma • Tarih, saat ve danışan okundu bilgisi görünür.`;

  // Auto-mark unread messages for the current viewer (only while visible)
  useEffect(() => {
    const checkAndMark = () => {
      if (document.visibilityState !== 'visible') return;
      if (markReadInFlightRef.current) return;
      const hasUnread =
        role === 'patient'
          ? messages.some((m) => m.sender === 'fizyoterapist' && !m.readByPatientAt)
          : messages.some((m) => m.sender === 'danisan' && !m.readByClinicianAt);
      if (!hasUnread) return;
      markReadInFlightRef.current = true;
      Promise.resolve(onMarkRead())
        .catch(() => {})
        .finally(() => {
          markReadInFlightRef.current = false;
        });
    };

    checkAndMark();
    document.addEventListener('visibilitychange', checkAndMark);
    return () => document.removeEventListener('visibilitychange', checkAndMark);
  }, [messages, role, onMarkRead]);

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg('');

    const remaining = MAX_ATTACHMENTS - attachments.length;
    if (remaining <= 0) {
      setErrorMsg(`Tek mesajda en fazla ${MAX_ATTACHMENTS} fotoğraf veya dosya ekleyebilirsiniz.`);
      return;
    }

    const picked = Array.from(fileList).slice(0, remaining);
    if (fileList.length > remaining) {
      setErrorMsg(`En fazla ${MAX_ATTACHMENTS} ek gönderilebilir. İlk ${remaining} dosya seçildi.`);
    }

    setUploadingFiles(true);
    try {
      const added: MessageAttachment[] = [];
      for (const file of picked) {
        if (isImageFile(file)) {
          const dataUrl = await compressImageFile(file, 1280, 0.78);
          const approxBytes = Math.round((dataUrl.length * 3) / 4);
          added.push({
            id: generateId('att'),
            name: file.name,
            mimeType: 'image/jpeg',
            sizeBytes: approxBytes,
            dataUrl,
          });
        } else {
          if (file.size > MAX_NON_IMAGE_BYTES) {
            setErrorMsg(`"${file.name}" dosyası 4 MB sınırını aşıyor. Lütfen daha küçük bir dosya seçin.`);
            continue;
          }
          const dataUrl = await readFileAsDataUrl(file);
          added.push({
            id: generateId('att'),
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            sizeBytes: file.size,
            dataUrl,
          });
        }
      }
      if (added.length > 0) {
        setAttachments((prev) => [...prev, ...added].slice(0, MAX_ATTACHMENTS));
      }
    } catch {
      setErrorMsg('Dosya işlenirken bir sorun oluştu. Lütfen tekrar deneyin.');
    } finally {
      setUploadingFiles(false);
      if (imageInputRef.current) imageInputRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) return;
    if (sending || uploadingFiles) return;

    setErrorMsg('');
    try {
      await onSendMessage({ text: trimmed, attachments });
      setText('');
      setAttachments([]);
    } catch {
      setErrorMsg('Mesaj gönderilemedi. Bağlantınızı kontrol edip tekrar deneyin.');
    }
  };

  const openAttachment = (att: MessageAttachment) => {
    const canPreview =
      att.mimeType.startsWith('image/') ||
      att.dataUrl.startsWith('data:image/') ||
      isPdfMedia({ dataUrl: att.dataUrl, name: att.name, mimeType: att.mimeType });
    if (canPreview) {
      setPreviewMedia({
        name: att.name,
        dataUrl: att.dataUrl,
        mimeType: att.mimeType,
      });
    } else {
      downloadOrShareDataUrl(att.dataUrl, att.name);
    }
  };

  return (
    <div
      className={`bg-white rounded-3xl border border-[#E5E0D8] shadow-sm flex flex-col overflow-hidden ${heightClass}`}
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-[#FAF8F5] border-b border-[#E5E0D8] flex items-center gap-3 shrink-0">
        <div className="w-10 h-10 rounded-2xl bg-[#EBF2EF] text-[#2B5046] flex items-center justify-center shrink-0">
          <MessageCircle className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="font-editorial text-lg sm:text-xl font-bold text-[#1E2422] truncate">
            {title}
          </h2>
          <p className="text-[11px] text-[#5C6763] truncate">{subtitle}</p>
        </div>
      </div>

      {/* Messages List */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-3 bg-[#FCFBF9]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-[#EBF2EF] text-[#3B665B] flex items-center justify-center">
              <MessageCircle className="w-6 h-6" />
            </div>
            <div className="text-sm font-bold text-[#1E2422]">Henüz mesaj yok</div>
            <p className="text-xs text-[#5C6763] max-w-xs leading-relaxed">
              {role === 'patient'
                ? 'Ağrınız, egzersizleriniz veya raporlarınızla ilgili sormak istediklerinizi buradan fotoğraf veya dosya ekleyerek yazabilirsiniz.'
                : 'Danışanınıza doğrudan mesaj, açıklama veya belge gönderebilirsiniz. Mesajı açıp okuduğunda okundu bilgisi burada görünecektir.'}
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isMine =
              (role === 'patient' && msg.sender === 'danisan') ||
              (role === 'clinician' && msg.sender === 'fizyoterapist');
            const prev = idx > 0 ? messages[idx - 1] : null;
            const showDay = !prev || getDateKey(prev.timestamp) !== getDateKey(msg.timestamp);
            const dtText = formatDateTimeTr(msg.timestamp);

            return (
              <React.Fragment key={msg.id}>
                {showDay && (
                  <div className="flex justify-center py-1">
                    <span className="px-3 py-1 rounded-full bg-[#EFECE5] text-[#5C6763] text-[10px] font-bold">
                      {formatDayBadge(msg.timestamp)}
                    </span>
                  </div>
                )}

                <div className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 shadow-2xs space-y-2 ${
                      isMine
                        ? 'bg-[#2B5046] text-white rounded-br-sm'
                        : 'bg-white text-[#1E2422] border border-[#E5E0D8] rounded-bl-sm'
                    }`}
                  >
                    {!isMine && (
                      <div className="text-[10px] font-bold text-[#3B665B]">
                        {msg.sender === 'fizyoterapist' ? clinicianName : patient.fullName}
                      </div>
                    )}

                    {/* Attachments */}
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="space-y-1.5">
                        {msg.attachments.map((att) => {
                          const isImg =
                            att.mimeType.startsWith('image/') || att.dataUrl.startsWith('data:image/');
                          const isPdf = isPdfMedia({
                            dataUrl: att.dataUrl,
                            name: att.name,
                            mimeType: att.mimeType,
                          });
                          if (isImg) {
                            return (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() => openAttachment(att)}
                                className="block w-full overflow-hidden rounded-xl border border-black/10 cursor-pointer text-left"
                              >
                                <img
                                  src={att.dataUrl}
                                  alt={att.name}
                                  className="w-full max-h-60 object-cover bg-black/5"
                                />
                                <div
                                  className={`px-2 py-1 text-[10px] truncate flex items-center justify-between gap-2 ${
                                    isMine ? 'bg-black/20 text-white/90' : 'bg-[#FAF8F5] text-[#5C6763]'
                                  }`}
                                >
                                  <span className="truncate">{att.name}</span>
                                  <span className="shrink-0">{formatBytes(att.sizeBytes)}</span>
                                </div>
                              </button>
                            );
                          }
                          return (
                            <button
                              key={att.id}
                              type="button"
                              onClick={() => openAttachment(att)}
                              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left cursor-pointer transition-colors ${
                                isMine
                                  ? 'bg-white/15 border-white/20 text-white hover:bg-white/20'
                                  : 'bg-[#FAF8F5] border-[#E5E0D8] text-[#1E2422] hover:border-[#3B665B]'
                              }`}
                            >
                              <FileText className="w-4 h-4 shrink-0" />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold truncate">{att.name}</div>
                                <div
                                  className={`text-[10px] ${
                                    isMine ? 'text-white/75' : 'text-[#5C6763]'
                                  }`}
                                >
                                  {isPdf ? 'PDF Önizle / İndir' : 'Dosyayı İndir'} • {formatBytes(att.sizeBytes)}
                                </div>
                              </div>
                              <Download className="w-3.5 h-3.5 shrink-0 opacity-80" />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Message Text */}
                    {msg.text && (
                      <div className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                        {msg.text}
                      </div>
                    )}

                    {/* Timestamp + STRICT Asymmetric Read Receipt */}
                    <div
                      className={`flex flex-wrap items-center justify-end gap-1.5 text-[10px] leading-none pt-0.5 ${
                        isMine ? 'text-white/80' : 'text-[#6C7773]'
                      }`}
                    >
                      <span>{dtText}</span>

                      {/* CLINICIAN sees whether PATIENT read clinician's message */}
                      {role === 'clinician' && msg.sender === 'fizyoterapist' && (
                        msg.readByPatientAt ? (
                          <span className="inline-flex items-center gap-1 font-bold text-[#9BE8B8]">
                            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                            Okundu • {formatDateTimeTr(msg.readByPatientAt)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-white/75">
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            İletildi
                          </span>
                        )
                      )}

                      {/* PATIENT NEVER sees readByClinicianAt — only "Gönderildi" */}
                      {role === 'patient' && msg.sender === 'danisan' && (
                        <span className="inline-flex items-center gap-0.5 text-white/75">
                          <Check className="w-3 h-3 shrink-0" />
                          Gönderildi
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Attachment Preview Strip */}
      {attachments.length > 0 && (
        <div className="px-3 sm:px-4 py-2 bg-[#FAF8F5] border-t border-[#E5E0D8] flex flex-wrap gap-2 shrink-0">
          {attachments.map((att) => {
            const isImg = att.mimeType.startsWith('image/');
            return (
              <div
                key={att.id}
                className="relative flex items-center gap-2 bg-white border border-[#DDD6CC] rounded-xl pl-1.5 pr-7 py-1 max-w-[200px]"
              >
                {isImg ? (
                  <img
                    src={att.dataUrl}
                    alt={att.name}
                    className="w-8 h-8 rounded-lg object-cover shrink-0"
                  />
                ) : (
                  <FileText className="w-5 h-5 text-[#3B665B] shrink-0 ml-1" />
                )}
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-[#1E2422] truncate">{att.name}</div>
                  <div className="text-[9px] text-[#5C6763]">{formatBytes(att.sizeBytes)}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                  aria-label="Eki kaldır"
                  className="absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#F0ECE4] hover:bg-[#FDF4F2] text-[#5C6763] hover:text-[#9E3223] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Error Bar */}
      {errorMsg && (
        <div className="px-4 py-2 bg-[#FDF4F2] border-t border-[#F2CFC9] text-[11px] font-semibold text-[#9E3223] shrink-0">
          {errorMsg}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="px-2.5 sm:px-4 py-2.5 bg-white border-t border-[#E5E0D8] flex items-end gap-1.5 sm:gap-2 shrink-0"
      >
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*,.heic,.heif"
          multiple
          className="hidden"
          onChange={(e) => handleFilesSelected(e.target.files)}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.txt,.xls,.xlsx,image/*,.heic,.heif"
          multiple
          className="hidden"
          onChange={(e) => handleFilesSelected(e.target.files)}
        />

        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          disabled={uploadingFiles || sending || attachments.length >= MAX_ATTACHMENTS}
          aria-label="Fotoğraf ekle"
          title="Fotoğraf ekle"
          className="w-11 h-11 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] hover:bg-[#EBF2EF] text-[#3B665B] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
        >
          {uploadingFiles ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-5 h-5" />}
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingFiles || sending || attachments.length >= MAX_ATTACHMENTS}
          aria-label="Dosya ekle"
          title="PDF veya dosya ekle"
          className="w-11 h-11 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] hover:bg-[#EBF2EF] text-[#3B665B] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
        >
          <Paperclip className="w-5 h-5" />
        </button>

        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="Mesajınızı yazın..."
          className="flex-1 min-w-0 max-h-28 px-3.5 py-2.5 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-base sm:text-sm resize-none leading-snug"
        />

        <button
          type="submit"
          disabled={sending || uploadingFiles || (!text.trim() && attachments.length === 0)}
          aria-label="Gönder"
          className="w-11 h-11 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-45"
        >
          {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </form>

      {previewMedia && (
        <MediaPreviewModal
          item={previewMedia}
          onClose={() => setPreviewMedia(null)}
        />
      )}
    </div>
  );
};
