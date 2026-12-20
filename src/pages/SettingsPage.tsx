import React, { useState } from 'react';
import { Bell, Cloud, CloudOff, Download, Save, Sparkles, Upload } from 'lucide-react';
import { ClinicSettings } from '../types/clinic';
import { exportFullBackup, importFullBackup } from '../lib/storage';
import { isCloudEnabled } from '../lib/supabase';
import { triggerFreePushNotification } from '../lib/notifications';

interface SettingsPageProps {
  settings: ClinicSettings;
  onSaveSettings: (next: ClinicSettings) => Promise<void>;
  onRefreshAll: () => Promise<void>;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  settings,
  onSaveSettings,
  onRefreshAll,
}) => {
  const [form, setForm] = useState<ClinicSettings>(settings);
  const [savedMsg, setSavedMsg] = useState('');
  const cloudActive = isCloudEnabled();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setSavedMsg('Ayarlar kaydedildi!');
    setTimeout(() => setSavedMsg(''), 3000);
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
              onChange={(e) => setForm({ ...form, clinicianName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Ünvan</label>
            <input
              value={form.clinicianTitle}
              onChange={(e) => setForm({ ...form, clinicianTitle: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Telefon / WhatsApp</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">E-Posta</label>
            <input
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Instagram</label>
            <input
              value={form.instagram}
              onChange={(e) => setForm({ ...form, instagram: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">
              Fizyoterapist (Admin) Kullanıcı Adı
            </label>
            <input
              value={form.adminUsername || 'hilalkaleli'}
              onChange={(e) => setForm({ ...form, adminUsername: e.target.value })}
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
              onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm font-semibold"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-[#4A5551] mb-1">PDF Alt Bilgi (Footer) Metni</label>
          <textarea
            rows={2}
            value={form.footerNote}
            onChange={(e) => setForm({ ...form, footerNote: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
          />
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-[#3B665B]">
          <input
            type="checkbox"
            checked={form.showPackagesInAnamnesis}
            onChange={(e) => setForm({ ...form, showPackagesInAnamnesis: e.target.checked })}
            className="accent-[#3B665B]"
          />
          Danışan anamnez formunda aktif danışmanlık paketlerini seçilebilir olarak göster
        </label>
      </div>

      {/* Gemini AI */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-sm">
        <div className="flex items-center gap-2 text-[#3B665B]">
          <Sparkles className="w-5 h-5" />
          <h2 className="font-editorial text-xl font-bold">Yapay Zeka Analizi (Google AI Studio — Gemini)</h2>
        </div>
        <p className="text-xs text-[#5C6763]">
          Ücretsiz Google AI Studio API anahtarınızı buraya girdiğinizde, danışan profilindeki "AI Analiz" sekmesi anamnez, MR ve kısıtları gerçek Gemini yapay zekasıyla analiz edip egzersiz önerir. Boş bırakırsanız yerleşik akıllı kural motoru çalışır.
        </p>
        <input
          type="password"
          placeholder="AIzaSy... (İsteğe bağlı)"
          value={form.geminiApiKey}
          onChange={(e) => setForm({ ...form, geminiApiKey: e.target.value })}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
        />
      </div>

      {/* Free Instant iPad/iPhone Push Notifications */}
      <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-sm">
        <div className="flex items-center gap-2 text-[#3B665B]">
          <Bell className="w-5 h-5" />
          <h2 className="font-editorial text-xl font-bold">
            %100 Ücretsiz iPad / iPhone Anlık Bildirimleri (ntfy.sh)
          </h2>
        </div>
        <p className="text-xs text-[#5C6763] leading-relaxed">
          Danışan anamnez veya haftalık kontrol gönderdiği saniye iPad/iPhone ekranınıza ücretsiz bildirim düşmesi için App Store’dan ücretsiz <strong>ntfy</strong> uygulamasını indirip kendinize özel bir kanal adı (örn. <code>fzt-hilal-kaleli-2026</code>) oluşturun ve aynı adı aşağıya yazın.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            placeholder="Örn. fzt-hilal-kaleli-2026"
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
                'Harika! Danışanlarınız form doldurduğunda bildirimler iPad/iPhone ekranınıza anında böyle düşecek.'
              );
              alert(
                ok
                  ? 'Test bildirimi gönderildi! iPad/iPhone ntfy uygulamanızı kontrol edin.'
                  : 'Önce geçerli bir kanal adı yazın (sadece harf, rakam ve tire).'
              );
            }}
            className="px-4 py-2.5 rounded-xl bg-[#EBF2EF] hover:bg-[#3B665B] text-[#25423B] hover:text-white text-xs font-bold cursor-pointer transition-colors"
          >
            Test Bildirimi Gönder
          </button>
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
    </form>
  );
};
