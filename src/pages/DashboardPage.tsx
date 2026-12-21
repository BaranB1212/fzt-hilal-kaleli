import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  FolderUp,
  HardDrive,
  Instagram,
  MessageCircle,
  Plus,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { ClinicSettings, Patient } from '../types/clinic';
import {
  buildWhatsAppUrl,
  daysSince,
  exportFullBackup,
  formatRelativeTr,
  getLastBackupAt,
} from '../lib/storage';
import {
  computeClinicStorageStats,
  formatBytesTr,
  saveToLocalDriveFolder,
  shareOrDownloadFile,
  supportsFolderPicker,
  uploadFullBackupToDrive,
} from '../lib/driveBackup';

interface DashboardPageProps {
  patients: Patient[];
  settings?: ClinicSettings;
  onSelectPatient: (id: string) => void;
  onUpdatePatient?: (next: Patient) => Promise<void>;
  onOpenSettings?: () => void;
  onActivateLead?: (patient: Patient) => Promise<void>;
  onNewPatient: () => void;
  onPrintBlankAnamnesis: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  patients,
  settings,
  onSelectPatient,
  onUpdatePatient,
  onOpenSettings,
  onActivateLead,
  onNewPatient,
  onPrintBlankAnamnesis,
}) => {
  const [activityFilter, setActivityFilter] = useState<'danisan' | 'tumu'>('danisan');
  const [activityPatientFilter, setActivityPatientFilter] = useState<string>('all');
  const [activityLimit, setActivityLimit] = useState<number>(50);
  const [copiedLeadId, setCopiedLeadId] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [driveBackupBusy, setDriveBackupBusy] = useState(false);
  const [driveFeedback, setDriveFeedback] = useState('');
  const [lastBackupIso, setLastBackupIso] = useState<string | null>(() => getLastBackupAt());
  const backupOverdue = !lastBackupIso || daysSince(lastBackupIso) >= 7;

  const storageStats = useMemo(() => computeClinicStorageStats(patients), [patients]);
  const hasDrive = Boolean(settings?.driveWebhookUrl?.trim());

  const handleQuickBackup = async (mode: 'download' | 'share' = 'download') => {
    setBackupBusy(true);
    try {
      const json = await exportFullBackup();
      const fileName = `fzt-hilal-kaleli-yedek-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([json], fileName, { type: 'application/json' });
      const res = mode === 'share' ? await shareOrDownloadFile(file) : 'downloaded';
      if (mode === 'download') {
        const url = URL.createObjectURL(file);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
      }
      if (res !== 'cancelled') {
        setLastBackupIso(new Date().toISOString());
        setDriveFeedback(
          res === 'shared'
            ? '✓ Yedek dosyası paylaşıldı (Google Drive / iCloud seçebilirsiniz).'
            : `✓ Yedek indirildi (${fileName}).`
        );
      }
    } finally {
      setBackupBusy(false);
    }
  };

  const handleSaveBackupToFolder = async () => {
    setBackupBusy(true);
    setDriveFeedback('');
    try {
      const json = await exportFullBackup();
      const fileName = `fzt-hilal-kaleli-yedek-${new Date().toISOString().slice(0, 10)}.json`;
      const res = await saveToLocalDriveFolder([{ name: fileName, data: json }]);
      if (res.ok) {
        setLastBackupIso(new Date().toISOString());
        setDriveFeedback(`✓ Yedek "${res.folderName}" klasörüne kaydedildi (${fileName}).`);
      } else if (!res.cancelled) {
        setDriveFeedback(`✕ ${res.error || 'Klasöre kaydedilemedi.'}`);
      }
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDriveBackupNow = async () => {
    if (!settings?.driveWebhookUrl?.trim()) {
      onOpenSettings?.();
      return;
    }
    setDriveBackupBusy(true);
    setDriveFeedback('');
    try {
      const json = await exportFullBackup();
      const res = await uploadFullBackupToDrive(settings, json);
      if (res.ok) {
        setLastBackupIso(new Date().toISOString());
        setDriveFeedback(`✓ Google Drive’a yedeklendi (${res.fileName || 'yedek.json'}).`);
      } else {
        setDriveFeedback(`✕ ${res.error || 'Yedeklenemedi.'}`);
      }
    } finally {
      setDriveBackupBusy(false);
    }
  };

  const pendingLeads = patients.filter((p) => p.status === 'beklemede');
  const activeCount = patients.filter((p) => p.status === 'aktif').length;
  const isPatientOnlineNow = (p: Patient) =>
    Boolean(
      p.lastPatientActivityAt &&
        Date.now() - new Date(p.lastPatientActivityAt).getTime() <= 5 * 60 * 1000
    );
  const onlinePatients = patients.filter(isPatientOnlineNow);
  const onlineNowCount = onlinePatients.length;
  const needsAttention = patients.filter(
    (p) => p.status === 'aktif' && daysSince(p.lastClinicianTouchAt) >= 7
  );

  const totalPaid = patients
    .flatMap((p) => p.payments)
    .reduce((s, pay) => s + pay.paidAmount, 0);
  const totalRemaining = patients
    .flatMap((p) => p.payments)
    .reduce((s, pay) => s + Math.max(0, pay.agreedAmount - pay.paidAmount), 0);

  const allFilteredActivities = patients
    .filter((p) => activityPatientFilter === 'all' || p.id === activityPatientFilter)
    .flatMap((p) =>
      (p.activities || []).map((a) => ({ ...a, patientName: p.fullName }))
    )
    .filter((a) => (activityFilter === 'danisan' ? a.actor === 'danisan' : true))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  const recentActivities = allFilteredActivities.slice(0, activityLimit);

  return (
    <div className="space-y-6 overflow-x-hidden">
      {/* Greeting Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#3B665B]">
            Fizyoterapi &amp; Online Danışmanlık Paneli
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold text-[#1E2422] mt-1">
            Hoş Geldiniz, Fzt. Hilal Kaleli
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={onPrintBlankAnamnesis}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white border border-[#DDD6CC] hover:border-[#3B665B] text-xs font-bold text-[#1E2422] cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#3B665B]" /> Boş Anamnez PDF
          </button>
          <button
            onClick={onNewPatient}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Yeni Danışan Ekle
          </button>
        </div>
      </div>

      {/* Haftalık Veri Yedeği Hatırlatıcısı */}
      {backupOverdue && (
        <div className="bg-[#FFF9EE] border border-[#E5C9A8] rounded-3xl p-4 sm:p-5 space-y-2.5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-[#7C3E00]">
                Haftalık Veri Yedeği {lastBackupIso ? `(${formatRelativeTr(lastBackupIso)})` : '(Henüz alınmadı)'}
              </div>
              <p className="text-xs text-[#6E4429]">
                Danışan kayıtlarınızı güvenle saklamak için tek tıkla JSON yedeği indirip Google Drive veya iCloud klasörünüze kaydedebilirsiniz.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => handleQuickBackup('share')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <FolderUp className="w-3.5 h-3.5" />
                {backupBusy ? 'Hazırlanıyor...' : 'Drive / iCloud’a Kaydet'}
              </button>
              {supportsFolderPicker() && (
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={handleSaveBackupToFolder}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#C8A97E] bg-white hover:bg-[#FDF8F4] text-[#7C3E00] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <HardDrive className="w-3.5 h-3.5" /> Klasöre Kaydet
                </button>
              )}
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => handleQuickBackup('download')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" /> Yedek İndir
              </button>
              {hasDrive && (
                <button
                  type="button"
                  disabled={driveBackupBusy}
                  onClick={handleDriveBackupNow}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#3B665B] text-[#25423B] bg-white hover:bg-[#EBF2EF] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {driveBackupBusy ? 'Gönderiliyor...' : 'Webhook'}
                </button>
              )}
            </div>
          </div>
          {driveFeedback && (
            <div className={`text-xs font-semibold ${driveFeedback.startsWith('✓') ? 'text-[#1C5C3A]' : 'text-[#9E3223]'}`}>
              {driveFeedback}
            </div>
          )}
        </div>
      )}

      {/* Veritabanı Kapasite Uyarısı — Yalnızca %70+ olduğunda görünür, yönetim Ayarlar'dadır (şifre korumalı) */}
      {storageStats.isWarning && (
        <div
          className={`rounded-3xl border-2 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs ${
            storageStats.isCritical
              ? 'bg-[#FDF4F2] border-[#C94A38]'
              : 'bg-[#FFF9EE] border-[#D9822B]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                storageStats.isCritical ? 'bg-[#C94A38] text-white' : 'bg-[#D9822B] text-white'
              }`}
            >
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#1E2422]">
                {storageStats.isCritical ? 'Kritik Doluluk!' : '%70 Kapasite Sınırı Aşıldı!'} (
                {formatBytesTr(storageStats.estimatedDbBytes)} / 500 MB — %{storageStats.percentUsed.toFixed(1)})
              </div>
              <p className="text-[11px] text-[#5C6763] mt-0.5">
                Büyük MR, PDF ve fotoğraf dosyalarını güvenle yedekleyip temizlemek için Ayarlar bölümüne gidin.
              </p>
            </div>
          </div>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer shrink-0"
            >
              Ayarlar’da Arşivi Yönet <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 shadow-sm">
          <div className="flex items-center justify-between text-[#3B665B]">
            <span className="text-xs font-semibold text-[#5C6763]">Aktif Danışan</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="font-editorial text-4xl font-bold text-[#1E2422] mt-2">{activeCount}</div>
        </div>

        <div className="bg-[#FDF4F2] rounded-3xl border border-[#F2CFC9] p-5 shadow-sm">
          <div className="flex items-center justify-between text-[#C94A38]">
            <span className="text-xs font-semibold text-[#9E3223]">İlgilenme Bekleyen (7+ Gün)</span>
            <AlertCircle className="w-4 h-4" />
          </div>
          <div className="font-editorial text-4xl font-bold text-[#9E3223] mt-2">
            {needsAttention.length}
          </div>
        </div>

        <div className="bg-[#F3F7F5] rounded-3xl border border-[#DDE7E2] p-5 shadow-sm">
          <div className="flex items-center justify-between text-[#3B665B]">
            <span className="text-xs font-semibold text-[#25423B]">Toplam Tahsilat</span>
            <Wallet className="w-4 h-4" />
          </div>
          <div className="font-editorial text-3xl font-bold text-[#25423B] mt-2">
            {totalPaid.toLocaleString('tr-TR')} TL
          </div>
        </div>

        <div className="bg-[#FDF8F4] rounded-3xl border border-[#EEDACA] p-5 shadow-sm">
          <div className="flex items-center justify-between text-[#8A4F2B]">
            <span className="text-xs font-semibold text-[#8A4F2B]">Bekleyen Bakiye</span>
            <Clock className="w-4 h-4" />
          </div>
          <div className="font-editorial text-3xl font-bold text-[#8A4F2B] mt-2">
            {totalRemaining.toLocaleString('tr-TR')} TL
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Needs Attention + Web Leads + Active Patients */}
        <div className="lg:col-span-2 space-y-5">
          {/* HOT CRM: New Website Pre-Assessment Leads (status === 'beklemede') */}
          {pendingLeads.length > 0 && (
            <div className="bg-gradient-to-br from-[#FDF8F4] to-[#FAF1E8] border-2 border-[#C8A97E] rounded-3xl p-5 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-[#6E4429] flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#B66A36]" /> Yeni Web Sitesi Ön Talepleri — Hemen Dönüş Yap ({pendingLeads.length})
                </div>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#8A4F2B] text-white">
                  Sıcak Talep
                </span>
              </div>
              <div className="space-y-2.5">
                {pendingLeads.map((lead) => {
                  const welcomeMsg = `Merhaba ${lead.fullName}, ben Fzt. Hilal Kaleli. Web sitemizden ilettiğiniz ön değerlendirme talebinizi aldım! Size özel danışan portalınızı hemen açtım:\n\n🌐 Giriş: ${window.location.origin}/giris\n👤 Kullanıcı Adı: ${lead.username}\n🔑 Şifre: ${lead.password}\n\nGiriş yapıp detaylı anamnez ve varsa MR/röntgen bilgilerinizi doldurabilirsiniz, ardından size özel programınızı hazırlayacağım.`;
                  const igTarget = lead.email?.startsWith('@')
                    ? `https://ig.me/m/${lead.email.replace(/^@/, '')}?text=${encodeURIComponent(welcomeMsg)}`
                    : 'https://www.instagram.com/direct/inbox/';
                  return (
                    <div
                      key={lead.id}
                      className="bg-white rounded-2xl p-4 border border-[#E6CBB5] space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-[#1E2422] flex items-center gap-2">
                            {lead.fullName}
                            {lead.email && (
                              <span className="text-[11px] font-semibold text-[#C13584]">{lead.email}</span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#6C7773]">
                            Talep zamanı: {formatRelativeTr(lead.createdAt)} {lead.phone ? `• Tel: ${lead.phone}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectPatient(lead.id)}
                          className="text-xs font-bold text-[#3B665B] hover:underline cursor-pointer"
                        >
                          Dosyayı Gör →
                        </button>
                      </div>
                      {lead.quickClinicianNote && (
                        <div className="text-xs text-[#4A5551] bg-[#FAF8F5] rounded-xl p-2.5 whitespace-pre-line">
                          {lead.quickClinicianNote}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {onActivateLead && (
                          <button
                            type="button"
                            onClick={() => onActivateLead(lead)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Aktif Danışan Yap &amp; Aç
                          </button>
                        )}
                        {lead.phone && (
                          <a
                            href={buildWhatsAppUrl(lead.phone, welcomeMsg)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1EB958] text-white text-xs font-bold"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp’tan Dönüş Yap
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(welcomeMsg).catch(() => {});
                            setCopiedLeadId(lead.id);
                            setTimeout(() => setCopiedLeadId(''), 2500);
                            window.open(igTarget, '_blank', 'noopener,noreferrer');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#833AB4] via-[#C13584] to-[#E1306C] text-white text-xs font-bold cursor-pointer"
                        >
                          <Instagram className="w-3.5 h-3.5" />
                          {copiedLeadId === lead.id
                            ? 'Hoş Geldin Mesajı Kopyalandı!'
                            : 'Instagram DM’den Dönüş Yap'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {needsAttention.length > 0 && (
            <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-3xl p-5 space-y-3">
              <div className="text-sm font-bold text-[#9E3223] flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> İlgilenme Hatırlatması (7+ Gündür Temas Yok)
              </div>
              <div className="space-y-2">
                {needsAttention.map((p) => (
                  <div
                    key={p.id}
                    onClick={() => onSelectPatient(p.id)}
                    className="bg-white rounded-2xl p-3.5 border border-[#F5D9D4] flex items-center justify-between gap-3 cursor-pointer hover:border-[#C94A38]"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#1E2422]">{p.fullName}</div>
                      <div className="text-xs text-[#6C7773]">
                        Son ilgilenme: <strong className="text-[#9E3223]">{formatRelativeTr(p.lastClinicianTouchAt)}</strong> • Son giriş: {formatRelativeTr(p.lastPatientActivityAt)}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#C94A38]" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Active Patient Cards */}
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
            <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">Aktif Danışanlarınız</h2>
            <div className="space-y-3">
              {patients.map((p) => {
                const latestVas =
                  p.followUps[p.followUps.length - 1]?.vasPainCurrent ??
                  p.anamnesis?.vasPainActivity;
                const isRecentlyActive = isPatientOnlineNow(p);
                const lastPatientAct = (p.activities || []).find((a) => a.actor === 'danisan');
                return (
                  <div
                    key={p.id}
                    onClick={() => onSelectPatient(p.id)}
                    className="p-4 rounded-2xl border border-[#EAE5DC] hover:border-[#3B665B] bg-[#FAF8F5] hover:bg-white transition-all cursor-pointer flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-base text-[#1E2422]">{p.fullName}</span>
                        {isRecentlyActive && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
                            Şu an aktif
                          </span>
                        )}
                        {p.hasUnreadSubmission && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B]">
                            Yeni Hareket
                          </span>
                        )}
                        {p.focusAreas.map((f) => (
                          <span key={f} className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#EBF2EF] text-[#3B665B]">
                            {f}
                          </span>
                        ))}
                      </div>
                      <div className="text-xs text-[#5C6763]">
                        Son giriş: <strong>{formatRelativeTr(p.lastPatientActivityAt)}</strong> • Son ilgilenme:{' '}
                        <strong>{formatRelativeTr(p.lastClinicianTouchAt)}</strong>
                      </div>
                      {lastPatientAct && (
                        <div className="text-[11px] text-[#3B665B] font-medium">
                          Son işlem: {lastPatientAct.action}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      {latestVas !== undefined && (
                        <span className="text-xs font-bold px-2.5 py-1 rounded-xl bg-white border border-[#E5E0D8]">
                          VAS: {latestVas}/10
                        </span>
                      )}
                      <ArrowRight className="w-4 h-4 text-[#3B665B]" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Live Activity Feed */}
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 sm:p-6 space-y-4 shadow-sm h-fit">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-xl sm:text-2xl font-bold text-[#1E2422] flex items-center gap-2">
                <Activity className="w-5 h-5 text-[#3B665B]" /> Canlı Danışan Takibi
              </h2>
              <p className="text-[11px] text-[#5C6763]">
                {onlineNowCount > 0
                  ? `${onlineNowCount} danışan şu an aktif — tüm hareketler anlık düşer`
                  : 'Otomatik canlı senkron aktif — yenilemenize gerek yok'}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-bold shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#16A34A] animate-pulse" />
              Canlı
            </span>
          </div>

          {onlinePatients.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {onlinePatients.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => onSelectPatient(op.id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EBF7F0] hover:bg-[#D1F0DF] border border-[#A6D8BC] text-[#166534] text-[11px] font-bold cursor-pointer"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] animate-pulse" />
                  {op.fullName} — Aktif
                </button>
              ))}
            </div>
          )}

          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#FAF8F5] rounded-xl border border-[#EAE5DC] text-[11px] font-bold">
              <button
                type="button"
                onClick={() => {
                  setActivityFilter('danisan');
                  setActivityLimit(50);
                }}
                className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
                  activityFilter === 'danisan' ? 'bg-[#2B5046] text-white' : 'text-[#5C6763]'
                }`}
              >
                Danışan Hareketleri
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivityFilter('tumu');
                  setActivityLimit(50);
                }}
                className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
                  activityFilter === 'tumu' ? 'bg-[#2B5046] text-white' : 'text-[#5C6763]'
                }`}
              >
                Tüm Kayıtlar ({allFilteredActivities.length})
              </button>
            </div>
            <select
              value={activityPatientFilter}
              onChange={(e) => {
                setActivityPatientFilter(e.target.value);
                setActivityLimit(50);
              }}
              className="w-full px-3 py-2 rounded-xl border border-[#EAE5DC] bg-[#FAF8F5] text-xs font-medium text-[#25423B]"
            >
              <option value="all">Tüm Danışanlar</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} {isPatientOnlineNow(p) ? '● (Aktif)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
            {recentActivities.length === 0 ? (
              <div className="text-xs text-[#6C7773] text-center py-6 bg-[#FAF8F5] rounded-2xl">
                Henüz kayıtlı danışan hareketi yok.
              </div>
            ) : (
              recentActivities.map((act) => {
                const actTime = new Date(act.timestamp).toLocaleString('tr-TR', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                });
                return (
                  <div
                    key={act.id}
                    onClick={() => onSelectPatient(act.patientId)}
                    className="p-3 rounded-2xl bg-[#FAF8F5] hover:bg-[#F3F7F5] border border-[#EAE5DC] cursor-pointer space-y-0.5 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-[#3B665B] flex items-center gap-1.5 min-w-0 truncate">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            act.actor === 'danisan' ? 'bg-[#16A34A]' : 'bg-[#3B665B]'
                          }`}
                        />
                        {act.patientName}
                      </span>
                      <span className="text-[#6C7773] shrink-0 text-[10px]">
                        {actTime} • {formatRelativeTr(act.timestamp)}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-[#1E2422]">{act.action}</div>
                    {act.detail && <div className="text-[11px] text-[#5C6763]">{act.detail}</div>}
                  </div>
                );
              })
            )}
            {allFilteredActivities.length > recentActivities.length && (
              <button
                type="button"
                onClick={() => setActivityLimit((n) => n + 50)}
                className="w-full py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#DDD6CC] text-xs font-bold text-[#3B665B] cursor-pointer"
              >
                Daha Fazla Göster (+{Math.min(50, allFilteredActivities.length - recentActivities.length)})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
