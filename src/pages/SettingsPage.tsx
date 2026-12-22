import React, { useEffect, useMemo, useState } from 'react';
import { Bell, Cloud, CloudOff, Copy, Download, Eye, EyeOff, FolderUp, HardDrive, Home, Lock, Package, Pencil, Plus, Power, Save, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { ClinicSettings, Patient, ServicePackage } from '../types/clinic';
import { exportFullBackup, generateId, importFullBackup } from '../lib/storage';
import {
  buildPatientMediaEntries,
  computeClinicStorageStats,
  downloadPatientMediaZip,
  formatBytesTr,
  GOOGLE_DRIVE_APPS_SCRIPT,
  pingDriveWebhook,
  saveToLocalDriveFolder,
  shareOrDownloadFile,
  stripPatientMediaAfterArchive,
  supportsFolderPicker,
  uploadFullBackupToDrive,
  uploadPatientFilesToDrive,
} from '../lib/driveBackup';
import { isCloudEnabled } from '../lib/supabase';
import { triggerFreePushNotification } from '../lib/notifications';
import { sendWebPush } from '../lib/deviceNotifications';
import { PWA_SHELL_VERSION } from '../components/PwaReinstallPrompt';
import {
  ADMIN_NOTIFICATION_OPTIONS,
  DEFAULT_ADMIN_NOTIFICATION_PREFS,
} from '../lib/adminAlerts';
import { inferPackageMetrics, inferPackageTracking } from '../components/PatientPackagesSection';

interface SettingsPageProps {
  settings: ClinicSettings;
  packages: ServicePackage[];
  patients?: Patient[];
  onUpdatePatient?: (next: Patient) => Promise<void>;
  onSaveSettings: (next: ClinicSettings) => Promise<void>;
  onSavePackages: (next: ServicePackage[]) => Promise<void>;
  onRefreshAll: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  packages,
  patients = [],
  onUpdatePatient,
  onSaveSettings,
  onSavePackages,
  onRefreshAll,
}) => {
  const [form, setForm] = useState<ClinicSettings>(settings);
  const [isDirty, setIsDirty] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const updateForm = (patch: Partial<ClinicSettings>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  };
  const [showApiKey, setShowApiKey] = useState(false);
  const [apiTestStatus, setApiTestStatus] = useState('');
  const [pkgToast, setPkgToast] = useState('');
  const [editingPkg, setEditingPkg] = useState<ServicePackage | null>(null);
  const [isNewPkg, setIsNewPkg] = useState(false);
  const [serverAi, setServerAi] = useState<{ hasServerKey: boolean; keyHint: string; primaryModel: string } | null>(null);
  const [driveStatus, setDriveStatus] = useState('');
  const [driveBusy, setDriveBusy] = useState(false);
  const [showDriveCode, setShowDriveCode] = useState(false);
  const [scriptCopied, setScriptCopied] = useState(false);
  const [showDeletePass, setShowDeletePass] = useState(false);
  const [archiveBusyId, setArchiveBusyId] = useState<string | null>(null);
  const [archiveMsg, setArchiveMsg] = useState('');
  const [pendingCleanPatient, setPendingCleanPatient] = useState<{ patient: Patient; mediaCount: number } | null>(null);
  const [cleanPassInput, setCleanPassInput] = useState('');
  const [cleanPassErr, setCleanPassErr] = useState('');
  const [pushServerEnabled, setPushServerEnabled] = useState<boolean | null>(null);
  const [confirmBroadcast, setConfirmBroadcast] = useState(false);
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastStatus, setBroadcastStatus] = useState('');
  const cloudActive = isCloudEnabled();
  const storageStats = useMemo(() => computeClinicStorageStats(patients), [patients]);

  useEffect(() => {
    let active = true;
    fetch('/api/push', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d && typeof d.enabled === 'boolean') {
          setPushServerEnabled(d.enabled);
        }
      })
      .catch(() => {
        if (active) setPushServerEnabled(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleConfirmCleanWithPassword = async () => {
    if (!pendingCleanPatient || !onUpdatePatient) return;
    const configuredPass = (form.mediaDeletePassword || settings.mediaDeletePassword || '').trim();
    if (!configuredPass) {
      setCleanPassErr('Önce yukarıdan bir "Dosya Temizleme Güvenlik Şifresi" belirleyip Ayarları Kaydet butonuna basın.');
      return;
    }
    if (cleanPassInput.trim() !== configuredPass) {
      setCleanPassErr('Güvenlik şifresi hatalı! Dosyalar silinmedi.');
      return;
    }
    setArchiveBusyId(pendingCleanPatient.patient.id);
    setCleanPassErr('');
    try {
      const next = stripPatientMediaAfterArchive(pendingCleanPatient.patient);
      await onUpdatePatient(next);
      setArchiveMsg(
        `✓ ${pendingCleanPatient.patient.fullName} için ${pendingCleanPatient.mediaCount} dosya temizlendi ve veritabanında alan açıldı.`
      );
      setPendingCleanPatient(null);
      setCleanPassInput('');
    } finally {
      setArchiveBusyId(null);
    }
  };

  const handleTestAndBackupDrive = async () => {
    setDriveBusy(true);
    setDriveStatus('Google Drive bağlantısı test ediliyor...');
    try {
      const ping = await pingDriveWebhook(form);
      if (!ping.ok) {
        setDriveStatus(`✕ ${ping.error || 'Bağlantı başarısız.'}`);
        return;
      }
      const json = await exportFullBackup();
      const up = await uploadFullBackupToDrive(form, json);
      if (!up.ok) {
        setDriveStatus(`✕ ${up.error || 'Yedek yüklenemedi.'}`);
        return;
      }
      const now = new Date().toISOString();
      const nextSettings = { ...form, lastDriveBackupAt: now };
      setForm(nextSettings);
      await onSaveSettings(nextSettings);
      setDriveStatus(`✓ Bağlantı başarılı ve ilk yedek Drive'a yüklendi (${up.fileName || 'yedek.json'}).`);
    } catch (err: any) {
      setDriveStatus(`✕ Hata: ${err?.message || 'Bilinmeyen hata'}`);
    } finally {
      setDriveBusy(false);
    }
  };

  const handleCopyAppsScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_DRIVE_APPS_SCRIPT);
      setScriptCopied(true);
      setTimeout(() => setScriptCopied(false), 2500);
    } catch {
      setDriveStatus('Kod kopyalanamadı; aşağıdaki kutudan seçip kopyalayabilirsiniz.');
    }
  };

  useEffect(() => {
    fetch('/api/ai-analyze', { method: 'GET' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.hasServerKey === 'boolean') setServerAi(d);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!isDirty) {
      setForm(settings);
    }
  }, [settings, isDirty]);

  const handleTestGeminiKey = async () => {
    const key = form.geminiApiKey.trim();
    if (!key) {
      setApiTestStatus('Önce bir Google AI Studio API Key girin.');
      return;
    }
    setApiTestStatus('Test ediliyor...');
    for (const model of ['gemini-3-flash-preview', 'gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest']) {
      try {
        const r = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: 'Merhaba, sadece OK yaz.' }] }] }),
          }
        );
        if (r.ok) {
          setApiTestStatus(`✓ Bağlantı başarılı (${model}) — şimdi "Ayarları Kaydet" butonuna basın.`);
          return;
        }
      } catch {
        // try next
      }
    }
    setApiTestStatus('✕ API anahtarı reddedildi veya geçersiz. Google AI Studio anahtarını kontrol edin.');
  };

  const openNewPkg = (cat: 'online' | 'evde_terapi') => {
    setIsNewPkg(true);
    setEditingPkg({
      id: generateId('pkg'),
      name: '',
      category: cat,
      onlyForFemale: cat === 'evde_terapi',
      durationLabel: cat === 'evde_terapi' ? '5 Seans • 6 Ay Geçerli' : '4 Hafta',
      durationDays: cat === 'online' ? 30 : undefined,
      totalSessions: cat === 'evde_terapi' ? 5 : undefined,
      validityDays: cat === 'evde_terapi' ? 180 : undefined,
      includesWeeklyTracking: true,
      includesMonthlyTracking: cat === 'online',
      badge: '',
      sessionsInfo: '',
      price: cat === 'evde_terapi' ? 4500 : 3500,
      currency: 'TL',
      description: '',
      showInPatientForm: true,
      active: true,
    });
  };

  const handleSavePkg = async () => {
    if (!editingPkg || !editingPkg.name.trim()) return;
    const next = isNewPkg
      ? [...packages, editingPkg]
      : packages.map((p) => (p.id === editingPkg.id ? editingPkg : p));
    await onSavePackages(next);
    setEditingPkg(null);
    setPkgToast('Paket güncellendi — canlı site ve danışan portalında aktif ✓');
    setTimeout(() => setPkgToast(''), 3500);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setIsDirty(false);
    setSavedMsg('Ayarlar kaydedildi ve tüm PDF / sayfalara yansıtıldı!');
    setTimeout(() => setSavedMsg(''), 3500);
  };

  const handleExport = async () => {
    const json = await exportFullBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fzt-hilal-kaleli-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await importFullBackup(text);
    await onRefreshAll();
    alert('Yedek başarıyla geri yüklendi!');
    e.target.value = '';
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-editorial text-3xl font-bold text-[#1E2422]">
          Klinik Ayarları &amp; Entegrasyonlar
        </h1>
        <p className="text-sm text-[#5C6763] mt-1">
          PDF rapor şablonu bilgileri, ücretsiz Supabase bulut bağlantısı ve yapay zeka API ayarları.
        </p>
      </div>

      {/* Brand & PDF Info */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
        <h2 className="font-editorial text-xl font-bold text-[#3B665B]">Marka &amp; PDF Şablon Bilgileri</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Ad Soyad / Marka Başlığı</label>
            <input
              value={form.clinicianName}
              onChange={(e) => updateForm({ clinicianName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Ünvan</label>
            <input
              value={form.clinicianTitle}
              onChange={(e) => updateForm({ clinicianTitle: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Alt Başlık (Uzmanlık Alanları)</label>
            <input
              value={form.brandSubtitle}
              onChange={(e) => updateForm({ brandSubtitle: e.target.value })}
              placeholder="Ortopedik Rehabilitasyon • Postür • Hamilelik • Sağlıklı Yaşam"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Telefon / WhatsApp</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => updateForm({ phone: e.target.value })}
              placeholder="+90 5XX XXX XX XX"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">E-Posta</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => updateForm({ email: e.target.value })}
              placeholder="iletisim@hilalkaleli.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Instagram</label>
            <input
              value={form.instagram}
              onChange={(e) => updateForm({ instagram: e.target.value })}
              placeholder="@fzt.hilalkaleli"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Web Sitesi</label>
            <input
              type="text"
              value={form.website || ''}
              onChange={(e) => updateForm({ website: e.target.value })}
              placeholder="https://fzt-hilal-kaleli.vercel.app"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">
              Fizyoterapist (Admin) Kullanıcı Adı
            </label>
            <input
              value={form.adminUsername || 'hilalkaleli'}
              onChange={(e) => updateForm({ adminUsername: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">
              Fizyoterapist (Admin) Giriş Şifresi
            </label>
            <input
              type="text"
              value={form.adminPassword || ''}
              placeholder="Sunucu tarafında hash ile korunuyor (değiştirmek için yazın)"
              onChange={(e) => updateForm({ adminPassword: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-semibold"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#4A5551] mb-1">PDF Alt Bilgi (Footer) Metni</label>
          <textarea
            rows={2}
            value={form.footerNote}
            onChange={(e) => updateForm({ footerNote: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
          />
        </div>

        {/* PDF Contact Visibility Toggles */}
        <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-bold text-[#25423B]">
            PDF Üst Bilgisinde Görünecek İletişim Bilgileri
          </div>
          <p className="text-[11px] text-[#5C6763]">
            İşaretini kaldırdığınız bilgiler hiçbir PDF raporunda veya çıktısında gösterilmez.
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="flex items-center gap-2 text-xs font-semibold text-[#1E2422] bg-white px-3 py-2 rounded-xl border border-[#DDE7E2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.pdfShowPhone ?? true}
                onChange={(e) => updateForm({ pdfShowPhone: e.target.checked })}
                className="accent-[#3B665B]"
              />
              Telefon / WhatsApp
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#1E2422] bg-white px-3 py-2 rounded-xl border border-[#DDE7E2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.pdfShowEmail ?? true}
                onChange={(e) => updateForm({ pdfShowEmail: e.target.checked })}
                className="accent-[#3B665B]"
              />
              E-Posta Adresi
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#1E2422] bg-white px-3 py-2 rounded-xl border border-[#DDE7E2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.pdfShowInstagram ?? true}
                onChange={(e) => updateForm({ pdfShowInstagram: e.target.checked })}
                className="accent-[#3B665B]"
              />
              Instagram
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-[#1E2422] bg-white px-3 py-2 rounded-xl border border-[#DDE7E2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.pdfShowWebsite ?? false}
                onChange={(e) => updateForm({ pdfShowWebsite: e.target.checked })}
                className="accent-[#3B665B]"
              />
              Web Sitesi
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-xs font-semibold text-[#3B665B] cursor-pointer">
            <input
              type="checkbox"
              checked={form.showPackagesInAnamnesis}
              onChange={(e) => updateForm({ showPackagesInAnamnesis: e.target.checked })}
              className="accent-[#3B665B]"
            />
            Danışan anamnez formunda aktif danışmanlık paketlerini seçilebilir olarak göster
          </label>
          <div className="flex items-center gap-2.5">
            {savedMsg && <span className="text-xs font-bold text-[#3B665B]">✓ {savedMsg}</span>}
            {isDirty && !savedMsg && (
              <span className="text-[11px] font-bold text-[#9A3412] bg-[#FFF7ED] border border-[#FED7AA] px-2.5 py-1 rounded-full">
                Kaydedilmemiş değişiklik var
              </span>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" /> Marka &amp; İletişim Ayarlarını Kaydet
            </button>
          </div>
        </div>
      </div>

      {/* Gemini AI */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#3B665B]">
            <Sparkles className="w-5 h-5" />
            <h2 className="font-editorial text-xl font-bold">Yapay Zeka Analizi (Google AI Studio — Gemini)</h2>
          </div>
          {serverAi?.hasServerKey ? (
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC]">
              ✓ Sunucuya Gömülü & Aktif ({serverAi.keyHint})
            </span>
          ) : form.geminiApiKey.trim() ? (
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC]">
              ✓ Cihazda Kayıtlı (Güvenli)
            </span>
          ) : null}
        </div>
        <p className="text-xs text-[#5C6763]">
          {serverAi?.hasServerKey
            ? `Google AI Studio anahtarı sunucuya (Vercel) gömülüdür; tarayıcıya ve veritabanına asla gönderilmez. Buraya ayrıca anahtar girmenize gerek yoktur. Analiz modeli: ${serverAi.primaryModel} (MR/PDF eklerinde 30–90 sn sürebilir).`
            : 'Canlı sitede sunucu API anahtarı kullanılır. İsterseniz yedek olarak kendi Google AI Studio anahtarınızı buraya kaydedebilirsiniz — yalnızca bu cihazda saklanır ve sayfayı yenilediğinizde silinmez.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <input
              type={showApiKey ? 'text' : 'password'}
              placeholder="AIzaSy... veya AQ... (Google AI Studio API Key)"
              value={form.geminiApiKey}
              onChange={(e) => setForm({ ...form, geminiApiKey: e.target.value })}
              className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
            <button
              type="button"
              onClick={() => setShowApiKey((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#5C6763] hover:text-[#1E2422] cursor-pointer"
              title={showApiKey ? 'Gizle' : 'Göster'}
            >
              {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="button"
            onClick={handleTestGeminiKey}
            className="px-4 py-2.5 rounded-xl bg-[#EBF2EF] hover:bg-[#DDE9E4] text-[#25423B] text-xs font-bold cursor-pointer"
          >
            Bağlantıyı Test Et
          </button>
        </div>
        {apiTestStatus && (
          <div className="text-xs font-semibold text-[#25423B] bg-[#FAF8F5] border border-[#E5E0D8] rounded-xl px-3 py-2">
            {apiTestStatus}
          </div>
        )}
      </div>

      {/* Free Instant iPad/iPhone Push Notifications */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#3B665B]">
            <Bell className="w-5 h-5" />
            <h2 className="font-editorial text-xl font-bold">
              Admin Anlık Bildirimleri (Web Push &amp; ntfy.sh)
            </h2>
          </div>
          <span
            className={`text-[11px] font-bold px-3 py-1 rounded-full ${
              pushServerEnabled
                ? 'bg-[#DCFCE7] text-[#166534]'
                : 'bg-[#FEF3C7] text-[#92400E]'
            }`}
          >
            {pushServerEnabled === null
              ? 'Kontrol ediliyor...'
              : pushServerEnabled
                ? `Kapalı Uygulama Push Aktif (${form.adminPushSubscriptions?.length || 0} cihaz)`
                : `VAPID Bekleniyor (${form.adminPushSubscriptions?.length || 0} cihaz)`}
          </span>
        </div>
        <p className="text-xs text-[#5C6763] leading-relaxed">
          Danışanın uygulamaya girmesi, portalda gezmesi veya seans başlatması <strong>hiçbir zaman bildirim göndermez</strong>. Yalnızca aşağıda seçtiğiniz önemli olaylarda cihazınıza bildirim düşer.
        </p>

        {/* Per-category notification preference toggles */}
        <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#1E2422]">Hangi Bildirimler Gelsin?</span>
            <span className="text-[10px] text-[#5C6763]">Değişiklikler anında kaydedilir</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ADMIN_NOTIFICATION_OPTIONS.map((opt) => {
              const checked =
                form.adminNotificationPrefs?.[opt.key] ?? DEFAULT_ADMIN_NOTIFICATION_PREFS[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={async () => {
                    const nextPrefs = {
                      ...DEFAULT_ADMIN_NOTIFICATION_PREFS,
                      ...(form.adminNotificationPrefs || {}),
                      [opt.key]: !checked,
                    };
                    const nextForm = { ...form, adminNotificationPrefs: nextPrefs };
                    setForm(nextForm);
                    await onSaveSettings(nextForm);
                  }}
                  aria-pressed={checked}
                  className={`flex items-start justify-between gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    checked
                      ? 'bg-white border-[#3B665B]/50 shadow-sm'
                      : 'bg-[#F3F1ED] border-[#E5E0D8] opacity-75'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1E2422]">{opt.label}</div>
                    <div className="text-[10px] text-[#5C6763] leading-snug">{opt.description}</div>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      checked ? 'bg-[#3B665B] text-white' : 'bg-[#DDD6CC] text-[#5C6763]'
                    }`}
                  >
                    {checked ? 'Açık' : 'Kapalı'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            placeholder="İsteğe bağlı ntfy kanal adı (örn. fzt-hilal-kaleli-2026)"
            value={form.ntfyTopic || ''}
            onChange={(e) => setForm({ ...form, ntfyTopic: e.target.value })}
            className="flex-1 min-w-[200px] px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
          />
          <button
            type="button"
            onClick={async () => {
              await onSaveSettings(form);
              const ok = await triggerFreePushNotification(
                'Fzt. Hilal Kaleli — Test Bildirimi',
                'Harika! Danışanlarınız işlem yaptığında ve acil klinik uyarı oluştuğunda bildirimler cihazınıza anında böyle düşecek.',
                '/panel'
              );
              const hasDevices = (form.adminPushSubscriptions?.length || 0) > 0;
              const hasTopic = Boolean((form.ntfyTopic || '').trim());
              alert(
                ok
                  ? `Test bildirimi gönderildi! ${hasDevices ? 'Kayıtlı cihazlarınızı' : ''}${hasDevices && hasTopic ? ' ve ' : ''}${hasTopic ? 'ntfy uygulamanızı' : ''} kontrol edin.`
                  : 'Bildirim gönderilemedi. Lütfen üstteki "Bildirimlere İzin Ver" düğmesiyle cihazınızı kaydedin veya geçerli bir ntfy kanal adı yazın.'
              );
            }}
            className="px-4 py-2.5 rounded-xl bg-[#EBF2EF] hover:bg-[#3B665B] text-[#25423B] hover:text-white text-xs font-bold cursor-pointer transition-colors"
          >
            Test Bildirimi Gönder
          </button>
        </div>

        {/* Optional 1-Click Broadcast for Pinned App Shortcut Renewal */}
        <div className="pt-3 mt-1 border-t border-[#EAE5DC] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-bold text-[#1E2422]">
                Sabitlenmiş Uygulama Güncelleme Duyurusu
              </h3>
              <p className="text-[11px] text-[#5C6763] leading-relaxed">
                Normal özellik güncellemeleri otomatik yüklenir; yalnızca logo veya kısa ad değiştiğinde eski kısayolu kullananlara otomatik uyarı çıkar. Dilerseniz tüm aktif danışanlara tek tıkla kısayol yenileme bildirimi de gönderebilirsiniz.
              </p>
            </div>
          </div>
          {!confirmBroadcast ? (
            <button
              type="button"
              disabled={!onUpdatePatient || broadcasting}
              onClick={() => {
                setBroadcastStatus('');
                setConfirmBroadcast(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-[#FAF8F5] hover:bg-[#EBF2EF] border border-[#DDD6CC] text-xs font-bold text-[#25423B] cursor-pointer disabled:opacity-50"
            >
              Tüm Aktif Danışanlara Kısayol Yenileme Bildirimi Gönder
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 bg-[#FEF3C7] border border-[#FDE68A] rounded-xl p-3">
              <span className="text-xs font-semibold text-[#92400E] flex-1 min-w-[200px]">
                {patients.filter((p) => !p.deletedAt).length} aktif danışana portal içi duyuru ve kayıtlı cihazlarına Web Push gönderilecek. Onaylıyor musunuz?
              </span>
              <button
                type="button"
                disabled={broadcasting}
                onClick={async () => {
                  if (!onUpdatePatient) return;
                  setBroadcasting(true);
                  setBroadcastStatus('');
                  const title = 'Uygulama Logosu & Altyapısı Güncellendi';
                  const body =
                    'Yeni HK/FZT logomuzu ve güncel kısayolu görmek için ana ekran kısayolunuzu silip tekrar ekleyebilirsiniz. Tüm verileriniz güvendedir.';
                  let notifiedCount = 0;
                  let pushedCount = 0;
                  try {
                    const activeList = patients.filter((p) => !p.deletedAt);
                    for (const p of activeList) {
                      const notif = {
                        id: `ntf-pwa-v${PWA_SHELL_VERSION}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        createdAt: new Date().toISOString(),
                        type: 'clinician_note' as const,
                        title,
                        summary: body,
                        changes: [
                          'Ana ekrandaki eski kısayolu silip yeniden ekleyin',
                          'Hesabınız ve programınız bulutta güvendedir',
                        ],
                        read: false,
                      };
                      await onUpdatePatient({
                        ...p,
                        patientNotifications: [notif, ...(p.patientNotifications || [])].slice(0, 50),
                      });
                      notifiedCount += 1;
                      if (p.pushSubscriptions && p.pushSubscriptions.length > 0) {
                        const sent = await sendWebPush(p.pushSubscriptions, {
                          title,
                          body,
                          url: `/danisan/${p.token}`,
                          tag: `fzt-pwa-reinstall-v${PWA_SHELL_VERSION}`,
                        });
                        if (sent) pushedCount += 1;
                      }
                    }
                    setBroadcastStatus(
                      `✓ ${notifiedCount} danışana duyuru eklendi (${pushedCount} cihazda anlık push gönderildi).`
                    );
                  } catch (err: any) {
                    setBroadcastStatus(`✕ Gönderim sırasında hata: ${err?.message || 'Bilinmeyen hata'}`);
                  } finally {
                    setBroadcasting(false);
                    setConfirmBroadcast(false);
                  }
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {broadcasting ? 'Gönderiliyor...' : 'Evet, Gönder'}
              </button>
              <button
                type="button"
                disabled={broadcasting}
                onClick={() => setConfirmBroadcast(false)}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#DDD6CC] text-xs font-semibold text-[#5C6763] cursor-pointer"
              >
                İptal
              </button>
            </div>
          )}
          {broadcastStatus && (
            <div className="text-xs font-semibold text-[#25423B] bg-[#EBF2EF] border border-[#CDE0D8] rounded-xl px-3 py-2">
              {broadcastStatus}
            </div>
          )}
        </div>
      </div>

      {/* Supabase Free Cloud */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-[#3B665B]">
            {cloudActive ? <Cloud className="w-5 h-5" /> : <CloudOff className="w-5 h-5 text-[#8A4F2B]" />}
            <h2 className="font-editorial text-xl font-bold">Ücretsiz Bulut Senkronizasyonu (Supabase)</h2>
          </div>
          <span
            className={`text-xs font-bold px-3 py-1 rounded-full ${
              cloudActive ? 'bg-[#EBF2EF] text-[#25423B]' : 'bg-[#FDF8F4] text-[#8A4F2B]'
            }`}
          >
            {cloudActive ? 'Bulut Aktif' : 'Yerel Mod (Cihaz İçi)'}
          </span>
        </div>
        <p className="text-xs text-[#5C6763]">
          Danışanlara WhatsApp’tan online link gönderip cevapların doğrudan iPad’inize düşmesi için ücretsiz Supabase projenizin URL ve Anon Key bilgisini girin (kurulum adımları README.md dosyasındadır).
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            placeholder="https://xxxx.supabase.co"
            value={form.supabaseUrl}
            onChange={(e) => setForm({ ...form, supabaseUrl: e.target.value })}
            className="px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
          />
          <input
            type="password"
            placeholder="eyJhbGciOi... (Anon Public Key)"
            value={form.supabaseAnonKey}
            onChange={(e) => setForm({ ...form, supabaseAnonKey: e.target.value })}
            className="px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
          />
        </div>
      </div>

      {/* Güvenli Yedekleme & Google Drive / iCloud Aktarımı (Sıfır İzin Hatası) */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#3B665B]">
            <FolderUp className="w-5 h-5" />
            <h2 className="font-editorial text-xl font-bold">Güvenli Yedekleme &amp; Google Drive / iCloud</h2>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EBF7F0] text-[#1C5C3A] border border-[#A6D8BC]">
            ✓ İzin Hatasız • Hazır
          </span>
        </div>
        <p className="text-xs text-[#5C6763] leading-relaxed">
          Google’ın kişisel hesaplarda çıkardığı <em>“izin/doğrulama hatası”</em> yaşamadan, yedeğinizi tek tıkla <strong>Google Drive</strong>, <strong>iCloud Drive</strong> veya bilgisayarınızdaki herhangi bir klasöre güvenle kaydedebilirsiniz.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={driveBusy}
            onClick={async () => {
              setDriveBusy(true);
              setDriveStatus('');
              try {
                const json = await exportFullBackup();
                const fileName = `fzt-hilal-kaleli-yedek-${new Date().toISOString().slice(0, 10)}.json`;
                const file = new File([json], fileName, { type: 'application/json' });
                const res = await shareOrDownloadFile(file);
                if (res === 'shared') {
                  setDriveStatus('✓ Paylaşım menüsü açıldı — Google Drive veya iCloud Drive seçip kaydedin.');
                } else if (res === 'downloaded') {
                  setDriveStatus(`✓ ${fileName} indirildi — Google Drive uygulamanıza/klasörünüze aktarabilirsiniz.`);
                }
              } finally {
                setDriveBusy(false);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <FolderUp className="w-3.5 h-3.5" /> Tam Yedeği Drive / iCloud’a Kaydet
          </button>

          {supportsFolderPicker() && (
            <button
              type="button"
              disabled={driveBusy}
              onClick={async () => {
                setDriveBusy(true);
                setDriveStatus('');
                try {
                  const json = await exportFullBackup();
                  const fileName = `fzt-hilal-kaleli-yedek-${new Date().toISOString().slice(0, 10)}.json`;
                  const res = await saveToLocalDriveFolder([{ name: fileName, data: json }]);
                  if (res.ok) {
                    setDriveStatus(`✓ Yedek "${res.folderName}" klasörüne doğrudan kaydedildi.`);
                  } else if (!res.cancelled) {
                    setDriveStatus(`✕ ${res.error || 'Klasöre kaydedilemedi.'}`);
                  }
                } finally {
                  setDriveBusy(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EBF2EF] hover:bg-[#DDE9E4] text-[#25423B] border border-[#CFE0D9] text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" /> Bilgisayar Klasörüne Kaydet
            </button>
          )}
        </div>

        {driveStatus && (
          <div
            className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
              driveStatus.startsWith('✓')
                ? 'bg-[#EBF7F0] text-[#1C5C3A] border-[#A6D8BC]'
                : driveStatus.startsWith('✕')
                  ? 'bg-[#FDF4F2] text-[#9E3223] border-[#F2CFC9]'
                  : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC]'
            }`}
          >
            {driveStatus}
          </div>
        )}

        <details className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-4">
          <summary className="text-xs font-bold text-[#4A5551] cursor-pointer">
            Gelişmiş: Otomatik Apps Script Webhook (İsteğe Bağlı)
          </summary>
          <div className="space-y-3 pt-3">
            <p className="text-[11px] text-[#6C7773] leading-relaxed">
              Not: Google kişisel hesaplarda Web App dağıtımı için <em>“Gelişmiş → Güvenli olmayan siteye git”</em> onayı ister ve erişim ayarını <strong>Herkes (Anyone)</strong> yapmanız gerekir. Yukarıdaki doğrudan <strong>Drive / iCloud’a Kaydet</strong> yöntemi çok daha pratik ve izin hatasızdır.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                  Google Apps Script Web App URL
                </label>
                <input
                  placeholder="https://script.google.com/macros/s/.../exec"
                  value={form.driveWebhookUrl || ''}
                  onChange={(e) => setForm({ ...form, driveWebhookUrl: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                  Güvenlik Anahtarı (İsteğe Bağlı)
                </label>
                <input
                  type="password"
                  placeholder="Script içindeki SECRET ile aynı"
                  value={form.driveWebhookSecret || ''}
                  onChange={(e) => setForm({ ...form, driveWebhookSecret: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                />
              </div>
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-semibold text-[#3B665B] pb-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.driveAutoBackupEnabled)}
                    onChange={(e) => setForm({ ...form, driveAutoBackupEnabled: e.target.checked })}
                    className="accent-[#3B665B]"
                  />
                  Haftalık otomatik webhook yedeğini aç
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={driveBusy}
                onClick={handleTestAndBackupDrive}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <FolderUp className="w-3.5 h-3.5" /> Webhook’u Test Et
              </button>
              <button
                type="button"
                onClick={() => setShowDriveCode((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DDD6CC] bg-white hover:border-[#3B665B] text-xs font-bold text-[#3B665B] cursor-pointer"
              >
                {showDriveCode ? 'Kurulum Kodunu Gizle' : 'Kurulum Kodunu Göster'}
              </button>
              {form.lastDriveBackupAt && (
                <span className="text-[11px] text-[#6C7773]">
                  Son webhook: {new Date(form.lastDriveBackupAt).toLocaleString('tr-TR')}
                </span>
              )}
            </div>

            {showDriveCode && (
              <div className="bg-white border border-[#DDD6CC] rounded-2xl p-4 space-y-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleCopyAppsScript}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2B5046] text-white text-xs font-bold cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> {scriptCopied ? 'Kopyalandı ✓' : 'Kodu Kopyala'}
                  </button>
                </div>
                <pre className="text-[11px] leading-relaxed bg-[#1E2422] text-[#E4EEEB] rounded-xl p-3 overflow-x-auto max-h-60">
                  {GOOGLE_DRIVE_APPS_SCRIPT}
                </pre>
              </div>
            )}
          </div>
        </details>
      </div>

      {/* Veritabanı Kapasitesi & Dosya Arşivi Yönetimi (Şifre Korumalı) */}
      <div
        className={`rounded-3xl border p-5 sm:p-6 space-y-4 shadow-sm ${
          storageStats.isCritical
            ? 'bg-[#FDF4F2] border-2 border-[#C94A38]'
            : storageStats.isWarning
              ? 'bg-[#FFF9EE] border-2 border-[#D9822B]'
              : 'bg-white border-[#E5E0D8]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[#3B665B]">
            <HardDrive className="w-5 h-5" />
            <h2 className="font-editorial text-xl font-bold">
              Veritabanı Kapasitesi &amp; Dosya Arşivi (Şifre Korumalı)
            </h2>
          </div>
          <span
            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
              storageStats.isCritical
                ? 'bg-[#C94A38] text-white'
                : storageStats.isWarning
                  ? 'bg-[#D9822B] text-white'
                  : 'bg-[#EBF2EF] text-[#25423B]'
            }`}
          >
            {formatBytesTr(storageStats.estimatedDbBytes)} / 500 MB (%{storageStats.percentUsed.toFixed(1)})
          </span>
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

        <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-4 space-y-2">
          <label className="block text-xs font-bold text-[#25423B] flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> Dosya Temizleme Güvenlik Şifresi (Zorunlu Koruma)
          </label>
          <div className="relative max-w-sm">
            <input
              type={showDeletePass ? 'text' : 'password'}
              value={form.mediaDeletePassword || ''}
              onChange={(e) => setForm({ ...form, mediaDeletePassword: e.target.value })}
              placeholder="MR/PDF temizlemek için özel şifre belirleyin"
              className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-[#DDD6CC] bg-white text-sm"
            />
            <button
              type="button"
              onClick={() => setShowDeletePass((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C7773] p-1 cursor-pointer"
              aria-label="Şifreyi göster/gizle"
            >
              {showDeletePass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[11px] text-[#6C7773]">
            Yanlışlıkla veri silinmesini önlemek için herhangi bir danışanın MR, PDF veya fotoğraf arşivini veritabanından temizlemeden önce bu şifre sorulur. Şifre belirledikten sonra <strong>Ayarları Kaydet</strong> butonuna basın.
          </p>
        </div>

        {archiveMsg && (
          <div
            className={`text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${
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

        {pendingCleanPatient && (
          <div className="bg-[#FDF4F2] border-2 border-[#C94A38] rounded-2xl p-4 space-y-3">
            <div className="text-xs font-bold text-[#9E3223]">
              ⚠ {pendingCleanPatient.patient.fullName} — {pendingCleanPatient.mediaCount} adet dosya veritabanından silinecek!
            </div>
            <p className="text-[11px] text-[#6E2A20]">
              Önce ZIP veya Drive/iCloud’a yedeklediğinizden emin olun. Yazılı analizler, egzersiz programı ve ödeme kayıtları korunur. Onaylamak için <strong>Dosya Temizleme Şifresini</strong> girin:
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="password"
                value={cleanPassInput}
                onChange={(e) => {
                  setCleanPassInput(e.target.value);
                  setCleanPassErr('');
                }}
                placeholder="Temizleme şifresi"
                className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-[#F2CFC9] bg-white text-sm"
              />
              <button
                type="button"
                disabled={archiveBusyId === pendingCleanPatient.patient.id}
                onClick={handleConfirmCleanWithPassword}
                className="px-4 py-2 rounded-xl bg-[#C94A38] hover:bg-[#A63525] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                Şifreyle Onayla &amp; Temizle
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingCleanPatient(null);
                  setCleanPassInput('');
                  setCleanPassErr('');
                }}
                className="px-3 py-2 rounded-xl bg-white border border-[#DDD6CC] text-xs font-semibold text-[#4A5551] cursor-pointer"
              >
                Vazgeç
              </button>
            </div>
            {cleanPassErr && (
              <div className="text-xs font-bold text-[#9E3223]">{cleanPassErr}</div>
            )}
          </div>
        )}

        <div className="space-y-2">
          {storageStats.patientBreakdown.filter((b) => b.mediaCount > 0).length === 0 ? (
            <div className="text-xs text-[#6C7773] bg-[#FAF8F5] rounded-2xl p-3">
              Şu anda veritabanında yer kaplayan MR / PDF / fotoğraf dosyası bulunmuyor ({storageStats.totalMediaFiles} dosya).
            </div>
          ) : (
            storageStats.patientBreakdown
              .filter((b) => b.mediaCount > 0)
              .map((b) => {
                const busy = archiveBusyId === b.patientId;
                return (
                  <div
                    key={b.patientId}
                    className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1E2422]">{b.fullName}</div>
                      <div className="text-[11px] text-[#5C6763]">
                        {b.mediaCount} dosya • Medya: <strong>{formatBytesTr(b.mediaBytes)}</strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setArchiveBusyId(b.patientId);
                          try {
                            const { count, result } = await downloadPatientMediaZip(b.patient, 'share');
                            if (result === 'shared') setArchiveMsg(`✓ ${b.fullName} (${count} dosya) paylaşım menüsüne gönderildi.`);
                            else if (result === 'downloaded') setArchiveMsg(`✓ ${b.fullName} (${count} dosya) ZIP olarak indirildi.`);
                          } finally {
                            setArchiveBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#2B5046] hover:bg-[#1C352E] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        <FolderUp className="w-3 h-3" /> Drive / iCloud
                      </button>
                      {supportsFolderPicker() && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setArchiveBusyId(b.patientId);
                            try {
                              const { folder, entries, files } = await buildPatientMediaEntries(b.patient);
                              if (!files.length) return;
                              const res = await saveToLocalDriveFolder(
                                entries.map((e) => ({ name: e.path.split('/').pop() || 'dosya', data: e.data })),
                                folder
                              );
                              if (res.ok) setArchiveMsg(`✓ ${res.count} dosya "${res.folderName}" klasörüne kaydedildi.`);
                              else if (!res.cancelled) setArchiveMsg(`✕ ${res.error}`);
                            } finally {
                              setArchiveBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#EBF2EF] hover:bg-[#DDE9E4] text-[#25423B] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          <HardDrive className="w-3 h-3" /> Klasör
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setArchiveBusyId(b.patientId);
                          try {
                            const { count } = await downloadPatientMediaZip(b.patient, 'download');
                            setArchiveMsg(`✓ ${b.fullName} için ${count} dosya ZIP olarak indirildi.`);
                          } finally {
                            setArchiveBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white border border-[#DDD6CC] text-[#25423B] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3 h-3" /> ZIP
                      </button>
                      {form.driveWebhookUrl?.trim() && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={async () => {
                            setArchiveBusyId(b.patientId);
                            try {
                              const res = await uploadPatientFilesToDrive(form, b.patient);
                              setArchiveMsg(res.ok ? `✓ ${res.uploadedCount} dosya webhook ile Drive'a yüklendi.` : `✕ ${res.error}`);
                            } finally {
                              setArchiveBusyId(null);
                            }
                          }}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white border border-[#3B665B] text-[#25423B] text-[11px] font-bold cursor-pointer disabled:opacity-60"
                        >
                          Webhook
                        </button>
                      )}
                      {onUpdatePatient && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setPendingCleanPatient({ patient: b.patient, mediaCount: b.mediaCount });
                            setCleanPassInput('');
                            setCleanPassErr('');
                          }}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 rounded-lg bg-[#FDF4F2] hover:bg-[#F9E3DF] text-[#9E3223] border border-[#F2CFC9] text-[11px] font-bold cursor-pointer disabled:opacity-60"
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
      </div>

      {/* Save + Backup */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white border border-[#DDD6CC] text-xs font-semibold text-[#4A5551] hover:border-[#3B665B] cursor-pointer"
          >
            <Download className="w-4 h-4" /> JSON Yedek İndir
          </button>
          <label className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white border border-[#DDD6CC] text-xs font-semibold text-[#4A5551] hover:border-[#3B665B] cursor-pointer">
            <Upload className="w-4 h-4" /> Yedekten Geri Yükle
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
        </div>

        <div className="flex items-center gap-3">
          {savedMsg && <span className="text-xs font-bold text-[#3B665B]">✓ {savedMsg}</span>}
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-bold shadow-sm cursor-pointer"
          >
            <Save className="w-4 h-4" /> Ayarları Kaydet
          </button>
        </div>
      </div>

      {/* Live Package & Service Catalog Manager (Syncs directly with Public Site & Patient Portal) */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-4 sm:p-6 space-y-4 shadow-sm overflow-hidden min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-bold text-[#3B665B] flex items-center gap-2">
              <Package className="w-5 h-5" /> Paket &amp; Hizmet İçerikleri Yönetimi (Site + Portal Senkron)
            </h2>
            <p className="text-xs text-[#5C6763] mt-0.5">
              Buradan eklediğiniz, düzenlediğiniz veya satıştan çıkardığınız tüm paketler anında ana web sitesinde, danışan portalında ve paket tanımlama ekranında güncellenir.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openNewPkg('online')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#3B665B] text-white text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Online Paket Ekle
            </button>
            <button
              type="button"
              onClick={() => openNewPkg('evde_terapi')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#8A4F2B] text-white text-xs font-bold cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" /> Evde Hizmet Ekle
            </button>
          </div>
        </div>

        {pkgToast && (
          <div className="text-xs font-bold text-[#1C5C3A] bg-[#EBF7F0] border border-[#A6D8BC] rounded-xl px-3.5 py-2">
            {pkgToast}
          </div>
        )}

        {/* Inline Package Editor */}
        {editingPkg && (
          <div className="bg-[#FAF8F5] border-2 border-[#3B665B]/40 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-sm font-bold text-[#1E2422]">
                {isNewPkg ? 'Yeni Paket Oluştur' : `Paketi Düzenle: ${editingPkg.name}`}
              </div>
              <button type="button" onClick={() => setEditingPkg(null)} className="p-1 text-[#5C6763] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="min-w-0">
                <label className="block font-semibold text-[#4A5551] mb-1">Paket Adı *</label>
                <input
                  value={editingPkg.name}
                  onChange={(e) => setEditingPkg({ ...editingPkg, name: e.target.value })}
                  placeholder="Örn. Evde Manuel Terapi (5'li Paket)"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4A5551] mb-1">Kategori</label>
                <select
                  value={editingPkg.category || 'online'}
                  onChange={(e) => {
                    const cat = e.target.value as 'online' | 'evde_terapi';
                    setEditingPkg({
                      ...editingPkg,
                      category: cat,
                      onlyForFemale: cat === 'evde_terapi' ? true : editingPkg.onlyForFemale,
                      validityDays: cat === 'evde_terapi' ? editingPkg.validityDays || 180 : undefined,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                >
                  <option value="online">Online Danışmanlık (Süreli)</option>
                  <option value="evde_terapi">Evde Hizmet / Manuel / TENS (Seanslı)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#4A5551] mb-1">Fiyat ({editingPkg.currency})</label>
                <input
                  type="number"
                  value={editingPkg.price}
                  onChange={(e) => setEditingPkg({ ...editingPkg, price: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#4A5551] mb-1">Görünen Süre / Seans Etiketi</label>
                <input
                  value={editingPkg.durationLabel}
                  onChange={(e) => setEditingPkg({ ...editingPkg, durationLabel: e.target.value })}
                  placeholder="Örn. 5 Seans • 6 Ay Geçerli veya 4 Hafta"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                />
              </div>
              {(editingPkg.category || 'online') === 'evde_terapi' ? (
                <>
                  <div>
                    <label className="block font-semibold text-[#4A5551] mb-1">Seans Adedi (1, 5, 10...)</label>
                    <input
                      type="number"
                      min={1}
                      value={editingPkg.totalSessions || ''}
                      onChange={(e) => setEditingPkg({ ...editingPkg, totalSessions: Number(e.target.value) || 1 })}
                      className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#4A5551] mb-1">Kullanım Hakkı (Gün — 180 = 6 Ay)</label>
                    <input
                      type="number"
                      min={1}
                      value={editingPkg.validityDays ?? 180}
                      onChange={(e) => setEditingPkg({ ...editingPkg, validityDays: Number(e.target.value) || 180 })}
                      className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm font-bold"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block font-semibold text-[#4A5551] mb-1">Online Süre (Gün — 30, 90...)</label>
                  <input
                    type="number"
                    min={1}
                    value={editingPkg.durationDays || ''}
                    onChange={(e) => setEditingPkg({ ...editingPkg, durationDays: Number(e.target.value) || 30 })}
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm font-bold"
                  />
                </div>
              )}
              <div className="sm:col-span-2 rounded-xl bg-white border border-[#E5E0D8] p-3 flex flex-wrap items-center gap-4">
                <span className="text-[11px] font-bold text-[#25423B]">Danışan Takip Formu Yetkileri:</span>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#1D4ED8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPkg.includesWeeklyTracking) || Boolean(editingPkg.includesMonthlyTracking)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditingPkg({
                        ...editingPkg,
                        includesWeeklyTracking: checked,
                        includesMonthlyTracking: checked ? editingPkg.includesMonthlyTracking : false,
                      });
                    }}
                    className="accent-[#1D4ED8]"
                  />
                  Haftalık Takip Dahil
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#1C5C3A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPkg.includesMonthlyTracking)}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setEditingPkg({
                        ...editingPkg,
                        includesMonthlyTracking: checked,
                        includesWeeklyTracking: checked ? true : editingPkg.includesWeeklyTracking,
                      });
                    }}
                    className="accent-[#1C5C3A]"
                  />
                  Aylık Takip Dahil (Haftalık Takibi de açar)
                </label>
              </div>
              <div className="sm:col-span-2 min-w-0">
                <label className="block font-semibold text-[#4A5551] mb-1">Paket İçeriği (Maddeler / Özet)</label>
                <input
                  value={editingPkg.sessionsInfo}
                  onChange={(e) => setEditingPkg({ ...editingPkg, sessionsInfo: e.target.value })}
                  placeholder="Örn. 5 Seans Manuel Terapi + TENS + Perküsif Masaj + 6 Ay Kullanım Hakkı"
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-[#4A5551] mb-1">Detaylı Açıklama</label>
                <textarea
                  rows={2}
                  value={editingPkg.description}
                  onChange={(e) => setEditingPkg({ ...editingPkg, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#25423B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPkg.active !== false}
                    onChange={(e) => setEditingPkg({ ...editingPkg, active: e.target.checked })}
                    className="accent-[#3B665B]"
                  />
                  Satışta (Aktif)
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#25423B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPkg.showInPatientForm}
                    onChange={(e) => setEditingPkg({ ...editingPkg, showInPatientForm: e.target.checked })}
                    className="accent-[#3B665B]"
                  />
                  Sitede &amp; Formda Göster
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#9D2B4C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingPkg.onlyForFemale)}
                    onChange={(e) => setEditingPkg({ ...editingPkg, onlyForFemale: e.target.checked })}
                    className="accent-[#9D2B4C]"
                  />
                  Sadece Kadınlara Göster
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPkg(null)}
                  className="px-3 py-1.5 rounded-xl border border-[#DDD6CC] bg-white text-xs font-semibold cursor-pointer"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={handleSavePkg}
                  className="px-4 py-1.5 rounded-xl bg-[#3B665B] text-white text-xs font-bold cursor-pointer"
                >
                  Paketi Kaydet &amp; Yayınla
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Compact Live Package List */}
        <div className="divide-y divide-[#F0ECE4] border border-[#E5E0D8] rounded-2xl overflow-hidden">
          {packages.map((pkg) => {
            const m = inferPackageMetrics(pkg);
            const tr = inferPackageTracking(pkg);
            return (
              <div
                key={pkg.id}
                className={`p-3.5 flex flex-wrap items-center justify-between gap-3 ${
                  pkg.active === false ? 'bg-[#FAF8F5] opacity-65' : 'bg-white'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                        m.category === 'evde_terapi'
                          ? 'bg-[#FDF4EC] text-[#8A4F2B]'
                          : 'bg-[#EBF2EF] text-[#25423B]'
                      }`}
                    >
                      {m.category === 'evde_terapi'
                        ? `Evde • ${m.totalSessions} Seans • ${Math.round((m.validityDays || 180) / 30)} Ay`
                        : `Online • ${m.durationDays} Gün`}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        tr.includesMonthlyTracking
                          ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                          : tr.includesWeeklyTracking
                            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                            : 'bg-[#F3F0EA] text-[#6C7773]'
                      }`}
                    >
                      {tr.includesMonthlyTracking
                        ? 'Aylık + Haftalık Takip'
                        : tr.includesWeeklyTracking
                          ? 'Haftalık Takip'
                          : 'Takip Formu Yok'}
                    </span>
                    <span className="font-bold text-sm text-[#1E2422]">{pkg.name}</span>
                  </div>
                  <div className="text-xs text-[#5C6763] line-clamp-1">
                    {pkg.sessionsInfo || pkg.description}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-editorial font-bold text-base text-[#25423B] mr-1">
                    {pkg.price.toLocaleString('tr-TR')} {pkg.currency}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = packages.map((p) => (p.id === pkg.id ? { ...p, active: !p.active } : p));
                      await onSavePackages(next);
                    }}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      pkg.active !== false
                        ? 'bg-[#EBF7F0] text-[#1C5C3A] border-[#A6D8BC]'
                        : 'bg-[#FDF4F2] text-[#9E3223] border-[#F2CFC9]'
                    }`}
                  >
                    <Power className="w-3 h-3" /> {pkg.active !== false ? 'Satışta' : 'Pasif'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const next = packages.map((p) =>
                        p.id === pkg.id ? { ...p, showInPatientForm: !p.showInPatientForm } : p
                      );
                      await onSavePackages(next);
                    }}
                    className="p-1.5 rounded-lg border border-[#E5E0D8] text-[#4A5551] hover:bg-[#FAF8F5] cursor-pointer"
                    title={pkg.showInPatientForm ? 'Sitede Görünür (Gizle)' : 'Sitede Gizli (Göster)'}
                  >
                    {pkg.showInPatientForm ? <Eye className="w-3.5 h-3.5 text-[#3B665B]" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const tr = inferPackageTracking(pkg);
                      setIsNewPkg(false);
                      setEditingPkg({
                        ...pkg,
                        includesWeeklyTracking: tr.includesWeeklyTracking,
                        includesMonthlyTracking: tr.includesMonthlyTracking,
                      });
                    }}
                    className="p-1.5 rounded-lg border border-[#E5E0D8] text-[#25423B] hover:bg-[#EBF2EF] cursor-pointer"
                    title="Paketi Düzenle"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!confirm(`"${pkg.name}" paketini silmek istiyor musunuz?`)) return;
                      await onSavePackages(packages.filter((p) => p.id !== pkg.id));
                    }}
                    className="p-1.5 rounded-lg border border-[#F2CFC9] text-[#9E3223] hover:bg-[#FDF4F2] cursor-pointer"
                    title="Paketi Sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </form>
  );
};
