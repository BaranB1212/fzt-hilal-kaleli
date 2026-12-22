import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  FileText,
  MessageCircle,
  Search,
} from 'lucide-react';
import { ClinicSettings, MessageAttachment, Patient, PatientMessage } from '../types/clinic';
import { appendActivity, generateId } from '../lib/storage';
import { sendWebPush } from '../lib/deviceNotifications';
import { ClinicChatPanel } from '../components/ClinicChatPanel';

interface AdminMessagesPageProps {
  patients: Patient[];
  settings: ClinicSettings;
  initialPatientId?: string | null;
  onUpdatePatient: (next: Patient, options?: { forceFields?: (keyof Patient)[] }) => Promise<boolean | void>;
  onOpenPatientFile: (patientId: string) => void;
}

type FilterMode = 'all' | 'unread' | 'active';

function formatShortDateTime(iso?: string): string {
  if (!iso) return '';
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

export const AdminMessagesPage: React.FC<AdminMessagesPageProps> = ({
  patients,
  settings,
  initialPatientId,
  onUpdatePatient,
  onOpenPatientFile,
}) => {
  const [activePatientId, setActivePatientId] = useState<string | null>(initialPatientId || null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [sending, setSending] = useState(false);

  // Sync incoming deep-link from floating bubble
  useEffect(() => {
    if (initialPatientId) {
      setActivePatientId(initialPatientId);
    }
  }, [initialPatientId]);

  const conversations = useMemo(() => {
    return patients
      .map((p) => {
        const msgs = [...(p.messages || [])].sort(
          (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
        );
        const lastMsg = msgs.length > 0 ? msgs[msgs.length - 1] : undefined;
        const unreadCount = msgs.filter(
          (m) => m.sender === 'danisan' && !m.readByClinicianAt
        ).length;
        const lastTime = lastMsg ? new Date(lastMsg.timestamp).getTime() : 0;
        return { patient: p, lastMsg, unreadCount, msgCount: msgs.length, lastTime };
      })
      .sort((a, b) => {
        if (a.unreadCount > 0 && b.unreadCount === 0) return -1;
        if (b.unreadCount > 0 && a.unreadCount === 0) return 1;
        if (a.lastTime !== b.lastTime) return b.lastTime - a.lastTime;
        return a.patient.fullName.localeCompare(b.patient.fullName, 'tr-TR');
      });
  }, [patients]);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations]
  );

  // Auto-select first conversation on desktop/iPad when none selected
  useEffect(() => {
    if (activePatientId) {
      const stillExists = patients.some((p) => p.id === activePatientId);
      if (stillExists) return;
    }
    if (typeof window !== 'undefined' && window.innerWidth >= 768 && conversations.length > 0) {
      setActivePatientId(conversations[0].patient.id);
    } else if (activePatientId) {
      setActivePatientId(null);
    }
  }, [activePatientId, conversations, patients]);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    return conversations.filter((c) => {
      if (filter === 'unread' && c.unreadCount === 0) return false;
      if (filter === 'active' && c.msgCount === 0) return false;
      if (!q) return true;
      return (
        c.patient.fullName.toLocaleLowerCase('tr-TR').includes(q) ||
        (c.patient.phone || '').toLocaleLowerCase('tr-TR').includes(q) ||
        (c.lastMsg?.text || '').toLocaleLowerCase('tr-TR').includes(q)
      );
    });
  }, [conversations, filter, search]);

  const activePatient = useMemo(
    () => patients.find((p) => p.id === activePatientId) || null,
    [patients, activePatientId]
  );

  const handleMarkRead = useCallback(async () => {
    if (!activePatient) return;
    const msgs = activePatient.messages || [];
    const now = new Date().toISOString();
    let changed = false;
    const nextMsgs = msgs.map((m) => {
      if (m.sender === 'danisan' && !m.readByClinicianAt) {
        changed = true;
        return { ...m, readByClinicianAt: now, read: true };
      }
      return m;
    });
    if (!changed) return;
    await onUpdatePatient({ ...activePatient, messages: nextMsgs });
  }, [activePatient, onUpdatePatient]);

  const handleSendMessage = useCallback(
    async ({ text, attachments }: { text: string; attachments: MessageAttachment[] }) => {
      if (!activePatient) return;
      setSending(true);
      try {
        const now = new Date().toISOString();
        const newMsg: PatientMessage = {
          id: generateId('msg'),
          sender: 'fizyoterapist',
          text,
          timestamp: now,
          attachments: attachments.length > 0 ? attachments : undefined,
        };
        const nextPatient = appendActivity(
          {
            ...activePatient,
            messages: [...(activePatient.messages || []), newMsg],
            lastClinicianTouchAt: now,
          },
          'fizyoterapist',
          'Danışanıma Danış üzerinden mesaj gönderdi',
          text
            ? text.slice(0, 90)
            : `${attachments.length} ek dosya/fotoğraf gönderdi`
        );
        await onUpdatePatient(nextPatient);
        if ((activePatient.pushSubscriptions || []).length > 0) {
          sendWebPush(activePatient.pushSubscriptions || [], {
            title: `${settings.clinicianName || 'Fzt. Hilal Kaleli'} — Yeni Mesaj`,
            body: text ? text.slice(0, 100) : `${attachments.length} yeni dosya/fotoğraf paylaştı.`,
            url: `/danis/${activePatient.token}`,
            tag: `chat-${activePatient.id}`,
          }).catch(() => {});
        }
      } finally {
        setSending(false);
      }
    },
    [activePatient, onUpdatePatient, settings.clinicianName]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1E2422]">
            Mesajlar
          </h1>
          <p className="text-xs text-[#5C6763]">
            Danışanlarınızdan gelen tüm mesajları tek yerden görüntüleyip yanıtlayın.
          </p>
        </div>
        {totalUnread > 0 && (
          <span className="px-3 py-1.5 rounded-full bg-[#D14334] text-white text-xs font-bold">
            {totalUnread} Okunmamış Mesaj
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
        {/* Left Column: Conversation List */}
        <div
          className={`md:col-span-4 lg:col-span-4 bg-white rounded-3xl border border-[#E5E0D8] shadow-sm flex flex-col overflow-hidden md:h-[calc(100vh-11.5rem)] ${
            activePatient ? 'hidden md:flex' : 'flex max-h-[calc(100dvh-13rem)]'
          }`}
        >
          <div className="p-3.5 border-b border-[#EAE5DC] space-y-2.5 bg-[#FAF8F5]">
            <div className="relative">
              <Search className="w-4 h-4 text-[#6C7773] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Danışan veya mesaj ara..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-base sm:text-xs outline-none focus:border-[#3B665B]"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto">
              {[
                { id: 'all', label: `Tümü (${conversations.length})` },
                { id: 'unread', label: `Okunmamış (${totalUnread})` },
                {
                  id: 'active',
                  label: `Mesajlaşılanlar (${conversations.filter((c) => c.msgCount > 0).length})`,
                },
              ].map((tabItem) => (
                <button
                  key={tabItem.id}
                  type="button"
                  onClick={() => setFilter(tabItem.id as FilterMode)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    filter === tabItem.id
                      ? 'bg-[#2B5046] text-white'
                      : 'bg-white border border-[#E5E0D8] text-[#5C6763] hover:border-[#3B665B]'
                  }`}
                >
                  {tabItem.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F0ECE4]">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5C6763]">
                Eşleşen konuşma bulunamadı.
              </div>
            ) : (
              filtered.map(({ patient: p, lastMsg, unreadCount }) => {
                const selected = activePatient?.id === p.id;
                const previewText = lastMsg
                  ? lastMsg.text?.trim()
                    ? lastMsg.text
                    : `${lastMsg.attachments?.length || 1} ek dosya/fotoğraf`
                  : 'Henüz mesaj yok';
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePatientId(p.id)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer space-y-1 ${
                      selected
                        ? 'bg-[#EBF2EF]'
                        : unreadCount > 0
                          ? 'bg-[#FDF6F5] hover:bg-[#F9EBE9]'
                          : 'hover:bg-[#FAF8F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-sm truncate ${
                          unreadCount > 0 ? 'font-extrabold text-[#1E2422]' : 'font-bold text-[#1E2422]'
                        }`}
                      >
                        {p.fullName}
                      </span>
                      {unreadCount > 0 ? (
                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#D14334] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                      ) : lastMsg ? (
                        <span className="text-[10px] text-[#6C7773] shrink-0">
                          {formatShortDateTime(lastMsg.timestamp).split(' ')[1] || ''}
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C6763]">
                      <span className="truncate flex items-center gap-1">
                        {lastMsg?.sender === 'fizyoterapist' && (
                          <span className="inline-flex items-center shrink-0">
                            {lastMsg.readByPatientAt ? (
                              <CheckCheck className="w-3.5 h-3.5 text-[#16A34A]" />
                            ) : (
                              <span className="text-[10px] text-[#6C7773]">Siz:</span>
                            )}
                          </span>
                        )}
                        <span className={unreadCount > 0 ? 'font-semibold text-[#1E2422] truncate' : 'truncate'}>
                          {previewText}
                        </span>
                      </span>
                    </div>

                    {lastMsg && (
                      <div className="text-[9.5px] text-[#7C8682]">
                        {formatShortDateTime(lastMsg.timestamp)}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column: Active Chat */}
        <div
          className={`md:col-span-8 lg:col-span-8 flex flex-col gap-2.5 ${
            activePatient ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activePatient ? (
            <>
              <div className="bg-white rounded-2xl border border-[#E5E0D8] px-3.5 py-2.5 flex items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActivePatientId(null)}
                    className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E5E0D8] text-xs font-bold text-[#25423B] cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" /> Tüm Mesajlar
                  </button>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#1E2422] truncate">
                      {activePatient.fullName}
                    </div>
                    <div className="text-[10px] text-[#5C6763] truncate">
                      {activePatient.phone || 'Telefon girilmedi'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenPatientFile(activePatient.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EBF2EF] hover:bg-[#3B665B] text-[#25423B] hover:text-white text-[11px] font-bold transition-colors cursor-pointer shrink-0"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Danışan Dosyasını Aç</span>
                  <span className="sm:hidden">Dosya</span>
                </button>
              </div>

              <ClinicChatPanel
                role="clinician"
                patient={activePatient}
                clinicianName={settings.clinicianName || 'Fzt. Hilal Kaleli'}
                onSendMessage={handleSendMessage}
                onMarkRead={handleMarkRead}
                sending={sending}
                heightClass="h-[calc(100dvh-14.5rem-env(safe-area-inset-bottom))] md:h-[calc(100vh-15.5rem)]"
              />
            </>
          ) : (
            <div className="bg-white rounded-3xl border border-[#E5E0D8] shadow-sm h-[520px] flex flex-col items-center justify-center text-center p-8 space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#EBF2EF] text-[#3B665B] flex items-center justify-center">
                <MessageCircle className="w-6 h-6" />
              </div>
              <div className="text-base font-bold text-[#1E2422]">Bir konuşma seçin</div>
              <p className="text-xs text-[#5C6763] max-w-xs">
                Soldaki listeden bir danışan seçerek mesaj geçmişini görüntüleyebilir, dosya ve fotoğraf paylaşabilirsiniz.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
