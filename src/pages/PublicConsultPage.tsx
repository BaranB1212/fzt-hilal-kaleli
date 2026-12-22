import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { ClinicSettings, MessageAttachment, Patient, PatientMessage, ServicePackage } from '../types/clinic';
import {
  appendActivity,
  findPatientByToken,
  generateId,
  getCachedPackages,
  getCachedPatientByToken,
  getCachedSettings,
  loadPackages,
  loadSettings,
  patchPatientFromPortal,
} from '../lib/storage';
import { triggerFreePushNotification } from '../lib/notifications';
import { getSupabaseClient } from '../lib/supabase';
import { BrandLogo } from '../components/BrandLogo';
import { PatientBottomNav } from '../components/PatientBottomNav';
import { ClinicChatPanel } from '../components/ClinicChatPanel';

export const PublicConsultPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) return;
    setRefreshing(true);
    try {
      const p = await findPatientByToken(token);
      if (p) setPatient(p);
    } finally {
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    let active = true;
    const cachedP = token ? getCachedPatientByToken(token) : null;
    if (cachedP) {
      setPatient(cachedP);
      setPackages(getCachedPackages());
      setSettings(getCachedSettings());
      setLoading(false);
    }
    Promise.all([loadPackages(), loadSettings()])
      .then(([pkgs, st]) => {
        if (!active) return;
        setPackages(pkgs);
        setSettings(st);
      })
      .catch(() => {});

    (async () => {
      try {
        if (token) {
          const p = await findPatientByToken(token);
          if (active && p) setPatient(p);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  // Real-time auto-refresh (Supabase Realtime + 6s visible-tab fallback polling)
  useEffect(() => {
    if (!token) return;
    const sb = getSupabaseClient();
    let channel: ReturnType<NonNullable<typeof sb>['channel']> | null = null;
    if (sb) {
      try {
        channel = sb
          .channel(`patient-consult-${token}`)
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'patients', filter: `token=eq.${token}` },
            () => {
              findPatientByToken(token)
                .then((p) => {
                  if (p) setPatient(p);
                })
                .catch(() => {});
            }
          )
          .subscribe();
      } catch {
        channel = null;
      }
    }

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        findPatientByToken(token)
          .then((p) => {
            if (p) setPatient(p);
          })
          .catch(() => {});
      }
    }, 6000);

    return () => {
      window.clearInterval(timer);
      if (sb && channel) {
        try {
          sb.removeChannel(channel);
        } catch {
          // ignore
        }
      }
    };
  }, [token]);

  const handleMarkRead = useCallback(async () => {
    if (!token) return;
    const now = new Date().toISOString();
    const updated = await patchPatientFromPortal(token, (latest) => {
      const msgs = latest.messages || [];
      let changed = false;
      const nextMsgs = msgs.map((m) => {
        if (m.sender === 'fizyoterapist' && !m.readByPatientAt) {
          changed = true;
          return { ...m, readByPatientAt: now, read: true };
        }
        return m;
      });
      if (!changed) return latest;
      return { ...latest, messages: nextMsgs };
    });
    if (updated) setPatient(updated);
  }, [token]);

  const handleSendMessage = useCallback(
    async ({ text, attachments }: { text: string; attachments: MessageAttachment[] }) => {
      if (!token) return;
      setSending(true);
      try {
        const now = new Date().toISOString();
        const newMsg: PatientMessage = {
          id: generateId('msg'),
          sender: 'danisan',
          text,
          timestamp: now,
          attachments: attachments.length > 0 ? attachments : undefined,
        };
        const updated = await patchPatientFromPortal(token, (latest) => {
          const withMsg: Patient = {
            ...latest,
            messages: [...(latest.messages || []), newMsg],
            lastPatientActivityAt: now,
            hasUnreadSubmission: true,
          };
          return appendActivity(
            withMsg,
            'danisan',
            'Fizyoterapistime Danış üzerinden mesaj gönderdi',
            text
              ? text.slice(0, 90)
              : `${attachments.length} ek dosya/fotoğraf gönderdi`
          );
        });
        if (updated) {
          setPatient(updated);
          const preview = text
            ? text.slice(0, 80)
            : `${attachments.length} ek dosya/fotoğraf gönderdi`;
          triggerFreePushNotification(
            `💬 Yeni Mesaj: ${updated.fullName}`,
            preview,
            '/panel',
            'message'
          );
        }
      } finally {
        setSending(false);
      }
    },
    [token]
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6 text-sm text-[#5C6763]">
        Mesajlar yükleniyor...
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center max-w-md space-y-3">
          <h1 className="font-editorial text-2xl font-bold">Danışan Kaydı Bulunamadı</h1>
          <p className="text-xs text-[#5C6763]">
            Bağlantı geçersiz veya silinmiş olabilir. Lütfen tekrar giriş yapın.
          </p>
          <Link
            to="/giris"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B665B] text-white text-xs font-bold"
          >
            Giriş Sayfasına Dön
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-[calc(5.25rem+env(safe-area-inset-bottom))] md:pb-10 overflow-x-hidden">
      <header className="bg-gradient-to-r from-[#2B5046] to-[#1C352E] text-white px-4 sm:px-5 py-3.5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <Link to={`/danisan/${patient.token}`} className="inline-flex items-center gap-2 min-w-0">
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <BrandLogo size="sm" light subtitle="Fizyoterapistime Danış" />
          </Link>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Yenile</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3 sm:px-5 pt-4">
        <ClinicChatPanel
          role="patient"
          patient={patient}
          clinicianName={settings?.clinicianName || 'Fzt. Hilal Kaleli'}
          onSendMessage={handleSendMessage}
          onMarkRead={handleMarkRead}
          sending={sending}
          heightClass="h-[calc(100dvh-10.5rem-env(safe-area-inset-bottom))] md:h-[calc(100vh-8.5rem)]"
        />
      </main>

      {token && (
        <PatientBottomNav
          token={token}
          patient={patient}
          packages={packages}
          activeTab="danis"
        />
      )}
    </div>
  );
};
