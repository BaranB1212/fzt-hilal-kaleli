# Fzt. Hilal Kaleli — Fizyoterapi & Online Danışmanlık Platformu

**Fizyoterapist Hilal Kaleli** için özel olarak tasarlanmış; **iPad uyumlu (PWA)**, kapsamlı anamnez, MR/röntgen takibi, animasyonlu egzersiz kataloğu, kişiye özel PDF çıktı motoru, paket/ödeme takibi ve ücretsiz bulut senkronizasyonu destekli online danışmanlık uygulaması.

## Öne Çıkan Özellikler
- **Kapsamlı Akıllı Anamnez Formu:** Boy/kilo/BKİ, interaktif vücut haritası, VAS ağrı skorları, MR/röntgen çekim zamanı tikleri (*Son 3 ay / 3-6 ay / 6-12 ay / 1+ yıl*), çoklu rapor/görüntü fotoğrafı yükleme (otomatik sıkıştırmalı), doktor tanısı, ameliyat önerisi, sakıncalı hareketler, kırmızı bayrak taraması, koşullu **Hamilelik** ve **Fitness/Ekipman** modülleri + danışanın ek not alanı.
- **Kişiye Özel Online Linkler & WhatsApp Gönderimi:** Her danışan için ayrı **Anamnez Linki**, **Haftalık/Aylık Kontrol Linki** ve **Animasyonlu Egzersiz Programı Linki**.
- **İlgilenme & Aktivite Takibi:** Danışanın en son sisteme girdiği zaman, sizin en son ilgilendiğiniz zaman ve 7+ gündür temas kurulmayan danışanlar için otomatik hatırlatma.
- **1.345+ Egzersiz Kataloğu:** 22+ Türkçe klinik fizyoterapi/postür/hamilelik egzersizi (özel animasyonlu klinik şemalar) + GitHub `ExerciseGymGifsDB` açık kaynak reposundan **1.323 animasyonlu GIF fitness egzersizi** + kendi özel egzersizlerinizi ekleme.
- **Standart A4 PDF Şablonu:** Boş Anamnez Formu, Doldurulmuş Anamnez Raporu, Kişiye Özel Egzersiz Reçetesi ve Aylık Gelişim Raporu — tamamı **Fzt. Hilal Kaleli** monogram logosu ve Klinik & Doğal Zarafet tasarımıyla.
- **Paketler & Ücret Takibi:** Sadece size özel paket tanımlama, anlaşılan/alınan/kalan ödeme takibi (ödeme altyapısı gerektirmez).
- **Yapay Zeka (Gemini) Klinik Asistan:** İsteğe bağlı ücretsiz Google AI Studio API anahtarıyla anamnez & MR analizi ve katalogdan egzersiz önerisi (anahtar olmadan da yerleşik klinik kural motoru çalışır).

---

## Bilgisayarda Hemen Çalıştırma
```bash
npm install
npm run dev
```
Tarayıcıda `http://localhost:5173` adresini açın.

---

## %100 Ücretsiz Online Yayınlama (Vercel + Supabase — 10 Dakika)

### 1. Ücretsiz Supabase Veritabanı Kurulumu (0 TL, Kredi Kartsız)
1. [supabase.com](https://supabase.com) adresinde ücretsiz hesap açın ve **New Project** oluşturun.
2. Sol menüden **SQL Editor → New Query** açın.
3. Bu projedeki `supabase/schema.sql` dosyasının içeriğini kopyalayıp yapıştırın ve **Run** butonuna basın.
4. Sol menüden **Project Settings → API** sayfasına gidin; **Project URL** ve **anon public** anahtarını kopyalayın.

### 2. Ücretsiz Vercel Yayını (0 TL, Kredi Kartsız)
1. Bu proje klasörünü GitHub hesabınıza yükleyin (veya `npx vercel` ile direkt yayınlayın).
2. [vercel.com](https://vercel.com) üzerinden projeyi seçin.
3. **Environment Variables** bölümüne şu iki değişkeni ekleyin:
   - `VITE_SUPABASE_URL` = *(Supabase Project URL)*
   - `VITE_SUPABASE_ANON_KEY` = *(Supabase anon public key)*
4. **Deploy** butonuna basın. Artık `https://fzt-hilal-kaleli.vercel.app` gibi kendi kalıcı linkiniz hazır!

### 3. iPad'e Uygulama Olarak Kurma
1. iPad'de **Safari** ile sitenizi açın.
2. Sağ üstteki **Paylaş** ikonuna dokunun → **Ana Ekrana Ekle** deyin.
3. **Fzt. Hilal Kaleli** monogram ikonuyla normal bir iPad uygulaması gibi tam ekran çalışacaktır.
