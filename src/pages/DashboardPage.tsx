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
  Trash2,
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
  buildPatientMediaEntries,
  computeClinicStorageStats,
  downloadPatientMediaZip,
  formatBytesTr,
  saveToLocalDriveFolder,
  shareOrDownloadFile,
  stripPatientMediaAfterArchive,
  supportsFolderPicker,
  uploadFullBackupToDrive,
  uploadPatientFilesToDrive,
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
  const [copiedLeadId, setCopiedLeadId] = useState('');
  const [backupBusy, setBackupBusy] = useState(false);
  const [driveBackupBusy, setDriveBackupBusy] = useState(false);
  const [driveFeedback, setDriveFeedback] = useState('');
  const [showStoragePanel, setShowStoragePanel] = useState(false);
  const [archivingPatientId, setArchivingPatientId] = useState<string | null>(null);
  const [archiveMsg, setArchiveMsg] = useState('');
  const [lastBackupIso, setLastBackupIso] = useState<string | null>(() => getLastBackupAt());
  const backupOverdue = !lastBackupIso || daysSince(lastBackupIso) >= 7;

  const storageStats = useMemo(() => computeClinicStorageStats(patients), [patients]);
  const hasDrive = Boolean(settings?.driveWebhookUrl?.trim());
  const isStorageExpanded = showStoragePanel || storageStats.isWarning;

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

  const handleDownloadPatientZip = async (p: Patient, mode: 'download' | 'share' = 'download') => {
    setArchivingPatientId(p.id);
    setArchiveMsg('');
    try {
      const { count, result } = await downloadPatientMediaZip(p, mode);
      if (result === 'empty') {
        setArchiveMsg(`${p.fullName} için indirilecek dosya bulunamadı.`);
      } else if (result === 'shared') {
        setArchiveMsg(`✓ ${p.fullName} için ${count} dosya Google Drive / iCloud paylaşım menüsüne gönderildi.`);
      } else if (result === 'downloaded') {
        setArchiveMsg(`✓ ${p.fullName} için ${count} dosya ZIP klasörü olarak indirildi.`);
      }
    } finally {
      setArchivingPatientId(null);
    }
  };

  const handleSavePatientToFolder = async (p: Patient) => {
    setArchivingPatientId(p.id);
    setArchiveMsg('');
    try {
      const { folder, entries, files } = await buildPatientMediaEntries(p);
      if (files.length === 0) {
        setArchiveMsg(`${p.fullName} için kaydedilecek dosya bulunamadı.`);
        return;
      }
      const res = await saveToLocalDriveFolder(
        entries.map((e) => ({ name: e.path.split('/').pop() || 'dosya', data: e.data })),
        folder
      );
      if (res.ok) {
        setArchiveMsg(`✓ ${p.fullName} için ${res.count} dosya "${res.folderName}" klasörüne kaydedildi.`);
      } else if (!res.cancelled) {
        setArchiveMsg(`✕ ${res.error || 'Klasöre kaydedilemedi.'}`);
      }
    } finally {
      setArchivingPatientId(null);
    }
  };

  const handleUploadPatientDrive = async (p: Patient) => {
    if (!settings?.driveWebhookUrl?.trim()) {
      setArchiveMsg('Önce Ayarlar sayfasından Google Drive bağlantısını kurun.');
      onOpenSettings?.();
      return;
    }
    setArchivingPatientId(p.id);
    setArchiveMsg(`${p.fullName} dosyaları Google Drive’a yükleniyor...`);
    try {
      const res = await uploadPatientFilesToDrive(settings, p, (cur, tot, name) => {
        setArchiveMsg(`${p.fullName}: ${cur}/${tot} yükleniyor (${name})...`);
      });
      if (res.ok) {
        setArchiveMsg(`✓ ${p.fullName} için ${res.uploadedCount} dosya Drive klasörüne kaydedildi.`);
      } else {
        setArchiveMsg(`✕ ${res.error || 'Drive yüklemesi başarısız.'}`);
      }
    } finally {
      setArchivingPatientId(null);
    }
  };

  const handleStripPatientMedia = async (p: Patient, mediaCount: number) => {
    if (!onUpdatePatient) return;
    if (
      !window.confirm(
        `${p.fullName} adlı danışanın ${mediaCount} adet MR / PDF / fotoğraf dosyası veritabanından silinerek yer açılacaktır.\n\nÖnce ZIP veya Google Drive’a kaydettiğinizden emin misiniz?\n(Yazılı analizler, program ve ödemeler korunur.)`
      )
    ) {
      return;
    }
    setArchivingPatientId(p.id);
    try {
      const next = stripPatientMediaAfterArchive(p);
      await onUpdatePatient(next);
      setArchiveMsg(`✓ ${p.fullName} dosyaları temizlendi ve veritabanında alan açıldı.`);
    } finally {
      setArchivingPatientId(null);
    }
  };
  const pendingLeads = patients.filter((p) => p.status === 'beklemede');
  const activeCount = patients.filter((p) => p.status === 'aktif').length;
  const onlineNowCount = patients.filter(
    (p) =>
      p.lastPatientActivityAt &&
      Date.now() - new Date(p.lastPatientActivityAt).getTime() <= 15 * 60 * 1000
  ).length;
  const needsAttention = patients.filter(
    (p) => p.status === 'aktif' && daysSince(p.lastClinicianTouchAt) >= 7
  );

  const totalPaid = patients
    .flatMap((p) => p.payments)
    .reduce((s, pay) => s + pay.paidAmount, 0);
  const totalRemaining = patients
    .flatMap((p) => p.payments)
    .reduce((s, pay) => s + Math.max(0, pay.agreedAmount - pay.paidAmount), 0);

  const recentActivities = patients
    .flatMap((p) =>
      (p.activities || []).map((a) => ({ ...a, patientName: p.fullName }))
    )
    .filter((a) => (activityFilter === 'danisan' ? a.actor === 'danisan' : true))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 15);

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

      {/* Veritabanı Kapasite & Medya Arşivleme (70% Uyarısı) */}
      <div
        className={`rounded-3xl border p-4 sm:p-5 space-y-3 shadow-xs ${
          storageStats.isCritical
            ? 'bg-[#FDF4F2] border-2 border-[#C94A38]'
            : storageStats.isWarning
              ? 'bg-[#FFF9EE] border-2 border-[#D9822B]'
              : 'bg-white border-[#E5E0D8]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 ${
                storageStats.isCritical
                  ? 'bg-[#C94A38] text-white'
                  : storageStats.isWarning
                    ? 'bg-[#D9822B] text-white'
                    : 'bg-[#EBF2EF] text-[#3B665B]'
              }`}
            >
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#1E2422] flex flex-wrap items-center gap-2">
                <span>
                  Veritabanı Kapasitesi: {formatBytesTr(storageStats.estimatedDbBytes)} / 500 MB (%{storageStats.percentUsed.toFixed(1)})
                </span>
                {storageStats.isCritical && (
                  <span className="px-2 py-0.5 rounded-full bg-[#C94A38] text-white text-[10px]">
                    KRİTİK DOLULUK
                  </span>
                )}
                {!storageStats.isCritical && storageStats.isWarning && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D9822B] text-white text-[10px]">
                    %70 SINIRI AŞILDI
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#5C6763] mt-0.5">
                {storageStats.isWarning
                  ? 'Ücretsiz limit dolmak üzere! Büyük MR, PDF ve fotoğraf dosyalarını kişiye özel klasör olarak indirip veya Drive’a kaydedip temizleyin.'
                  : `${storageStats.totalMediaFiles} adet kayıtlı MR/PDF/fotoğraf dosyası • %70’i geçtiğinde otomatik uyarı verilir.`}
              </p>
            </div>
          </div>
          {!storageStats.isWarning && (
            <button
              type="button"
              onClick={() => setShowStoragePanel((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] hover:border-[#3B665B] text-xs font-bold text-[#3B665B] cursor-pointer shrink-0"
            >
              {showStoragePanel ? 'Arşivi Gizle' : 'Dosya & Drive Arşivini Yönet'}
            </button>
          )}
        </div>

        <div className="w-full h-2.5 rounded-full bg-[#EAE4DA] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              storageStats.isCritical
                ? 'bg-[#C94A38]'
                : storageStats.isWarning
                  ? 'bg-[#D9822B]'
                  : 'bg-[#3B665B]'
            }`}
            style={{ width: `${Math.max(storageStats.percentUsed > 0 ? 1.5 : 0, storageStats.percentUsed)}%` }}
          />
        </div>

        {archiveMsg && (
          <div
            className={`text-xs font-semibold rounded-xl px-3 py-2 border ${
              archiveMsg.startsWith('✓')
                ? 'bg-[#EBF7F0] text-[#1C5C3A] border-[#A6D8BC]'
                : archiveMsg.startsWith('✕')
                  ? 'bg-[#FDF4F2] text-[#9E3223] border-[#F2CFC9]'
                  : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC]'
            }`}
          >
            {archiveMsg}
          </div>
        )}

        {isStorageExpanded && (
          <div className="space-y-2 pt-1">
            {storageStats.patientBreakdown.filter((b) => b.mediaCount > 0).length === 0 ? (
              <div className="text-xs text-[#6C7773] bg-[#FAF8F5] rounded-2xl p-3">
                Şu anda veritabanında yer kaplayan MR / PDF / fotoğraf dosyası bulunmuyor.
              </div>
            ) : (
              storageStats.patientBreakdown
                .filter((b) => b.mediaCount > 0)
                .map((b) => {
                  const busy = archivingPatientId === b.patientId;
                  return (
                    <div
                      key={b.patientId}
                      className="bg-white border border-[#E5E0D8] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[#1E2422]">{b.fullName}</div>
                        <div className="text-[11px] text-[#5C6763]">
                          {b.mediaCount} dosya • Medya: <strong>{formatBytesTr(b.mediaBytes)}</strong> • Drive klasörü: <code>Danisanlar/{b.folderName}</code>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDownloadPatientZip(b.patient, 'share')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2B5046] hover:bg-[#1C352E] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          <FolderUp className="w-3 h-3" /> Drive / iCloud’a Kaydet
                        </button>
                        {supportsFolderPicker() && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSavePatientToFolder(b.patient)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EBF2EF] hover:bg-[#DDE9E4] text-[#25423B] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            <HardDrive className="w-3 h-3" /> Klasöre Kaydet
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDownloadPatientZip(b.patient, 'download')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EBF2EF] hover:bg-[#DDE9E4] text-[#25423B] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          <Download className="w-3 h-3" /> ZIP İndir
                        </button>
                        {hasDrive && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleUploadPatientDrive(b.patient)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#3B665B] text-[#25423B] bg-white hover:bg-[#EBF2EF] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            Webhook
                          </button>
                        )}
                        {onUpdatePatient && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleStripPatientMedia(b.patient, b.mediaCount)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FDF4F2] hover:bg-[#F9E3DF] text-[#9E3223] border border-[#F2CFC9] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                          >
                            <Trash2 className="w-3 h-3" /> Temizle
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
            )}
          </div>
        )}
      </div>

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
                const isRecentlyActive =
                  p.lastPatientActivityAt &&
                  Date.now() - new Date(p.lastPatientActivityAt).getTime() <= 15 * 60 * 1000;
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
                            Az Önce Aktif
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
                  ? `${onlineNowCount} danışan son 15 dk içinde aktif`
                  : 'Danışan hareketleri 30 sn’de bir otomatik güncellenir'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#FAF8F5] rounded-xl border border-[#EAE5DC] text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setActivityFilter('danisan')}
              className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
                activityFilter === 'danisan' ? 'bg-[#2B5046] text-white' : 'text-[#5C6763]'
              }`}
            >
              Danışan Hareketleri
            </button>
            <button
              type="button"
              onClick={() => setActivityFilter('tumu')}
              className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
                activityFilter === 'tumu' ? 'bg-[#2B5046] text-white' : 'text-[#5C6763]'
              }`}
            >
              Tüm Kayıtlar
            </button>
          </div>

          <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            {recentActivities.length === 0 ? (
              <div className="text-xs text-[#6C7773] text-center py-6 bg-[#FAF8F5] rounded-2xl">
                Henüz kayıtlı danışan hareketi yok.
              </div>
            ) : (
              recentActivities.map((act) => (
                <div
                  key={act.id}
                  onClick={() => onSelectPatient(act.patientId)}
                  className="p-3 rounded-2xl bg-[#FAF8F5] hover:bg-[#F3F7F5] border border-[#EAE5DC] cursor-pointer space-y-0.5 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[#3B665B] flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          act.actor === 'danisan' ? 'bg-[#D97706]' : 'bg-[#3B665B]'
                        }`}
                      />
                      {act.patientName}
                    </span>
                    <span className="text-[#6C7773] shrink-0">{formatRelativeTr(act.timestamp)}</span>
                  </div>
                  <div className="text-xs font-semibold text-[#1E2422]">{act.action}</div>
                  {act.detail && <div className="text-[11px] text-[#5C6763]">{act.detail}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
