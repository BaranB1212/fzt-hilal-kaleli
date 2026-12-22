export type ClinicalFocus = 'ortopedik' | 'postur' | 'hamilelik' | 'fitness';

export type ClinicalConditionTag =
  | 'hamilelik'
  | 'dogum_sonrasi'
  | 'bel_fitigi'
  | 'boyun_fitigi'
  | 'skolyoz'
  | 'kifoz_postur'
  | 'diz_meniskus'
  | 'omuz'
  | 'eklem_dostu';

export const CLINICAL_CONDITION_META: {
  id: ClinicalConditionTag;
  label: string;
  shortLabel: string;
  badgeClass: string;
}[] = [
  { id: 'hamilelik', label: 'Hamilelik Güvenli (Prenatal)', shortLabel: 'Hamilelik', badgeClass: 'bg-[#FBF0EC] text-[#8A4F2B] border-[#ECD2C4]' },
  { id: 'dogum_sonrasi', label: 'Doğum Sonrası (Postpartum)', shortLabel: 'Doğum Sonrası', badgeClass: 'bg-[#F8EFF6] text-[#7A3B6E] border-[#E7CEE2]' },
  { id: 'bel_fitigi', label: 'Bel Fıtığı / Lomber Uygun', shortLabel: 'Bel Fıtığı', badgeClass: 'bg-[#EEF5F2] text-[#2B5A4C] border-[#CDE0D8]' },
  { id: 'boyun_fitigi', label: 'Boyun Fıtığı / Servikal Uygun', shortLabel: 'Boyun Fıtığı', badgeClass: 'bg-[#EEF4FA] text-[#26547C] border-[#CBE0F2]' },
  { id: 'skolyoz', label: 'Skolyoz / Omurga Dengesi', shortLabel: 'Skolyoz', badgeClass: 'bg-[#F3F0FA] text-[#4E3880] border-[#DBD2F2]' },
  { id: 'kifoz_postur', label: 'Kifoz & Masa Başı Postür', shortLabel: 'Kifoz / Postür', badgeClass: 'bg-[#F4F6EC] text-[#4B5E25] border-[#DCE3C5]' },
  { id: 'diz_meniskus', label: 'Diz & Menisküs Koruyucu', shortLabel: 'Diz / Menisküs', badgeClass: 'bg-[#FEF6E8] text-[#8C5A14] border-[#F4DFB8]' },
  { id: 'omuz', label: 'Omuz & Rotator Manşet', shortLabel: 'Omuz / Rotator', badgeClass: 'bg-[#EDF7F7] text-[#1F6166] border-[#C6E5E7]' },
  { id: 'eklem_dostu', label: 'Eklem Dostu / Düşük Darbeli', shortLabel: 'Eklem Dostu', badgeClass: 'bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]' },
];

export type ImagingRecency =
  | 'son_3_ay'
  | '3_6_ay'
  | '6_12_ay'
  | '1_yildan_eski'
  | 'cekilmedi';

export interface UploadedImage {
  id: string;
  name: string;
  type: 'mr' | 'rontgen' | 'usg' | 'dicom' | 'rapor_pdf' | 'rapor' | 'postur' | 'diger';
  mimeType?: string;
  dataUrl: string; // compressed base64 (image or PDF) or Supabase Storage URL
  uploadedAt: string;
  note?: string;
}

export interface ImagingEntry {
  hasMR: boolean;
  mrRecency: ImagingRecency;
  mrDate: string;
  mrRegion: string;
  mrSummary: string;
  hasXray: boolean;
  xrayRecency: ImagingRecency;
  xrayDate: string;
  xraySummary: string;
  hasUsgOrOther: boolean;
  otherImagingNote: string;
  images: UploadedImage[];
}

export interface RedFlags {
  geceAgrisi: boolean;
  uyusmaKarincalanma: boolean;
  gucKaybi: boolean;
  idrarDiskiKontrolKaybi: boolean;
  dengeKaybiBasDonmesi: boolean;
  aciklanamayanKiloKaybi: boolean;
  atesEnfeksiyon: boolean;
  travmaDusme: boolean;
}

export interface PregnancySection {
  isApplicable: boolean;
  gestationalWeek?: number;
  postpartumMonths?: number;
  status: 'hamile' | 'dogum_sonrasi' | 'degil';
  doctorApproval: 'evet' | 'hayir' | 'sorulmadi';
  deliveryType?: 'normal' | 'sezaryen' | 'bekleniyor';
  pelvicFloorSymptoms: boolean;
  diastasisSuspected: boolean;
  symphysisPubisPain: boolean;
  pregnancyNotes: string;
}

export interface FitnessSection {
  primaryGoal: string;
  weeklyDaysAvailable: number;
  sessionMinutes: number;
  environment: 'ev_ekipmansiz' | 'ev_ekipmanli' | 'spor_salonu' | 'hibrit';
  availableEquipment: string[];
  exerciseExperience: 'baslangic' | 'orta' | 'ileri';
}

export interface AnamnesisForm {
  id: string;
  patientId: string;
  submittedAt: string;
  updatedAt: string;
  submittedBy: 'danisan' | 'fizyoterapist';
  // 1. Kişisel & Antropometrik
  birthYear: string;
  gender: 'Kadin' | 'Erkek' | 'Belirtmek istemiyorum';
  heightCm: number;
  weightKg: number;
  bmi: number;
  occupation: string;
  dailySittingHours: number;
  sleepQuality: 'iyi' | 'orta' | 'kotu';
  smoking: boolean;
  // 2. Ana Şikayet & Ağrı
  focusAreas: ClinicalFocus[];
  chiefComplaint: string;
  symptomDuration: string;
  painAreas: string[]; // body map region IDs
  painIntensity?: Record<string, 1 | 2 | 3>; // bölge bazlı şiddet: 1 hafif, 2 orta, 3 şiddetli
  noPainDeclared?: boolean; // "Ağrım yok" (fitness / hamilelik amaçlı başvuru)
  answered?: Record<string, boolean>; // açıkça yanıtlanan zorunlu Evet/Hayır soruları
  contactPhone?: string; // danışanın formda doğruladığı WhatsApp numarası
  vasPainRest: number; // 0-10
  vasPainActivity: number; // 0-10
  painCharacter: string[]; // batıcı, yanıcı, sızlayıcı, zonklayıcı, yayılan
  aggravatingFactors: string;
  relievingFactors: string;
  // 3. Görüntüleme & Doktor Görüşü
  imaging: ImagingEntry;
  doctorDiagnosis: string;
  surgeryRecommended: 'hayir' | 'evet_onerildi' | 'ameliyat_oldu' | 'takip';
  surgeryDetails: string;
  doctorRestrictions: string; // sakıncalı hareketler / doktor uyarıları
  doctorRecommendedActivities: string;
  // 4. Tıbbi Geçmiş, Aile Öyküsü, İlaçlar & Kırmızı Bayraklar
  chronicDiseases: string[];
  pastSurgeries: string;
  medications: string;
  allergies: string;
  familyHistory: string;
  previousPhysio: string;
  redFlags: RedFlags;
  // 5. Akıllı Bölümler
  pregnancy: PregnancySection;
  fitness: FitnessSection;
  // 6. Paket İlgi & Ek Bildirim
  interestedPackageId?: string;
  requestedExtraServices?: string[]; // Kadın danışanların talep ettiği evde TENS/Manuel/Masaj hizmetleri
  additionalNotes: string; // Danışanın en altta ek bildirmek istedikleri
  consentAccepted: boolean;
}

export interface FollowUpEntry {
  id: string;
  patientId: string;
  type: 'haftalik' | 'aylik';
  date: string;
  submittedBy: 'danisan' | 'fizyoterapist';
  vasPainCurrent: number; // 0-10
  adherencePercent: number; // 0-100
  energyLevel: number; // 1-5
  difficultExercises: string;
  patientFeedback: string;
  clinicianEvaluation: string;
  measurements?: {
    weightKg?: number;
    waistCm?: number;
    hipCm?: number;
    romNotes?: string;
  };
  photos: UploadedImage[];
}

export interface ExerciseItem {
  id: string;
  name: string;
  englishName?: string;
  domain: 'fizyoterapi' | 'fitness' | 'hamilelik' | 'postur';
  region: string;
  muscle: string;
  equipment: string;
  difficulty: 'Başlangıç' | 'Orta' | 'İleri';
  videoUrl?: string; // YouTube, Shorts, Vimeo veya direkt MP4 video linki
  gifUrl?: string;
  thumbUrl?: string;
  photoFrames?: string[];
  svgAnimationType?:
    | 'cat_cow'
    | 'glute_bridge'
    | 'wall_angel'
    | 'chin_tuck'
    | 'quad_set'
    | 'clamshell'
    | 'bird_dog'
    | 'pendulum'
    | 'pelvic_tilt'
    | 'mckenzie'
    | 'dead_bug'
    | 'nerve_glide'
    | 'scapular_retraction'
    | 'calf_raise'
    | 'thoracic_rotation'
    | 'general';
  instructions: string[];
  cautions: string;
  clinicianNote?: string; // Fzt. Hilal Kaleli Notu
  pregnancySafe: boolean;
  safeFor?: ClinicalConditionTag[];
  source: string;
  isCustom?: boolean;
}

export interface ProgramExercise {
  id: string;
  exerciseId: string;
  exerciseName: string;
  region: string;
  videoUrl?: string;
  gifUrl?: string;
  photoFrames?: string[];
  svgAnimationType?: ExerciseItem['svgAnimationType'];
  block?: 'isinma' | 'ana' | 'soguma';
  sets: string;
  reps: string;
  holdSeconds?: string;
  restSeconds?: string;
  frequency: string; // örn. "Haftada 4 gün" / "Her gün"
  tempo?: string; // örn. "3-1-2"
  rpe?: string; // örn. "RPE 6/10"
  daysOfWeek?: string[]; // ['Pzt', 'Çar', 'Cum']
  instructions?: string[]; // Adım adım yapılış tarifi
  cautions?: string; // Dikkat edilmesi gerekenler (Kırmızı/Amber uyarı)
  customNote: string; // Hilal'in kişiye özel yapılış notu
  completedDates?: string[];
}

export interface ExerciseProgram {
  id: string;
  patientId: string;
  title: string;
  phase: string; // örn. "Faz 1 — Ağrı Kontrolü & Mobilite"
  createdAt: string;
  updatedAt: string;
  validWeeks: number;
  generalNotes: string;
  warnings: string;
  exercises: ProgramExercise[];
}

export interface ServicePackage {
  id: string;
  name: string;
  category?: 'online' | 'evde_terapi';
  onlyForFemale?: boolean; // true ise sadece Kadın danışanlara görünür (Erkeklere gizli)
  sessionCount?: number;
  durationDays?: number; // Online süreli paket gün sayısı (örn. 30, 90)
  totalSessions?: number; // Evde hizmet / seanslı paket adedi (örn. 1, 5, 10)
  validityDays?: number; // Seanslı paket geçerlilik süresi (varsayılan 180 gün = 6 ay)
  includesWeeklyTracking?: boolean; // Haftalık takip formu yetkisi
  includesMonthlyTracking?: boolean; // Aylık takip formu yetkisi (haftalığı da açar)
  badge?: string;
  durationLabel: string; // örn. "4 Hafta / Aylık" veya "5 Seanslık Paket"
  sessionsInfo: string; // örn. "4 Canlı Görüşme + Haftalık Takip"
  price: number;
  currency: 'TL' | 'EUR' | 'USD';
  description: string;
  showInPatientForm: boolean;
  active: boolean;
}

export interface PaymentRecord {
  id: string;
  patientId: string;
  packageId?: string;
  packageName: string;
  agreedAmount: number;
  paidAmount: number;
  currency: 'TL' | 'EUR' | 'USD';
  paymentDate: string;
  method: 'Havale / EFT' | 'Nakit' | 'IBAN' | 'Diğer';
  status: 'odendi' | 'kismi' | 'bekliyor';
  note: string;
}

export interface ActivityLog {
  id: string;
  patientId: string;
  timestamp: string;
  actor: 'danisan' | 'fizyoterapist' | 'sistem';
  action: string;
  detail?: string;
}

export interface WorkoutExerciseLog {
  exerciseId: string;
  exerciseName: string;
  status: 'yaptim' | 'zorlandim' | 'yapamadim';
  durationSeconds?: number; // Bu harekette geçirilen toplam aktif süre (saniye)
  setsCompleted?: number; // Tamamlanan set sayısı
  totalSets?: number; // Hedef set sayısı
  note?: string;
}

export interface WorkoutSessionLog {
  id: string;
  patientId: string;
  programId: string;
  startedAt: string;
  completedAt: string;
  durationMinutes: number;
  overallPainAfter?: number; // 0-10
  mode?: 'guided' | 'manual';
  items: WorkoutExerciseLog[];
}

export type ClinicalScaleType = 'odi' | 'ndi' | 'koos' | 'dash';

export interface ClinicalScaleResult {
  id: string;
  scaleType: ClinicalScaleType;
  scaleName: string;
  date: string;
  scorePercent: number; // 0-100 (ODI/NDI/DASH: düşük iyi; KOOS: yüksek iyi)
  severityLabel: string;
  answers: number[];
  note?: string;
}

export interface MessageAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
}

export interface PatientMessage {
  id: string;
  sender: 'danisan' | 'fizyoterapist';
  text: string;
  timestamp: string; // ISO
  read?: boolean; // legacy
  readByPatientAt?: string; // ISO — Danışan fizyoterapist mesajını açıp okuduğunda yazılır (Admin görür)
  readByClinicianAt?: string; // ISO — YALNIZCA Admin okunmamış sayacı içindir; danışan arayüzünde ASLA gösterilmez!
  attachments?: MessageAttachment[];
}

export interface PackageSessionLog {
  id: string;
  date: string; // YYYY-MM-DD
  note?: string;
}

export interface PatientPackageSubscription {
  id: string;
  packageId?: string;
  packageName: string;
  category: 'online' | 'evde_terapi';
  purchasedAt: string; // YYYY-MM-DD (Talep / Satın alma tarihi)
  startedAt?: string; // YYYY-MM-DD (Paketi Başlat tarihi)
  pausedAt?: string; // YYYY-MM-DD (Dondurulma tarihi — devam ettirilince gün sayısı eklenir)
  durationDays?: number; // Süreli paket (örn. 30, 90 gün)
  totalSessions?: number; // Seanslı paket (örn. 1, 5, 10 seans)
  validityDays?: number; // Kullanım hakkı süresi (varsayılan 180 gün = 6 ay)
  expiresAt?: string; // YYYY-MM-DD (Son kullanım tarihi — geçerse kalan hak yanar, elle düzenlenebilir)
  includesWeeklyTracking?: boolean; // Tanımlı pakette haftalık takip formu açık mı?
  includesMonthlyTracking?: boolean; // Tanımlı pakette aylık takip formu açık mı? (haftalığı da açar)
  isCustomized?: boolean; // true ise kişiye özeldir; genel katalog güncellemeleri üzerine yazmaz
  basePrice?: number; // İskonto öncesi liste / katalog fiyatı
  discountPercent?: number; // Yüzdesel iskonto oranı (örn. 10, 15, 20)
  discountAmount?: number; // Sabit indirim tutarı (örn. 500)
  campaignLabel?: string; // Kampanya / iskonto etiketi (örn. "Hoş Geldin İndirimi")
  finalPrice?: number; // İskonto veya özel düzenleme sonrası net fiyat
  currency?: 'TL' | 'EUR' | 'USD'; // Para birimi
  customContent?: string; // Kişiye özel paket içeriği özeti
  sessionLogs: PackageSessionLog[];
  status: 'bekliyor' | 'aktif' | 'donduruldu' | 'durduruldu' | 'tamamlandi' | 'iptal';
  note?: string;
}

export interface StoredPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  updatedAt: string;
}

export type DailyLifeCategory =
  | 'ofis_masabasi'
  | 'ev_hanimi'
  | 'ayakta_calisan'
  | 'agir_is_sofor'
  | 'uyku_yatak'
  | 'telefon_ekran'
  | 'hamilelik_anne'
  | 'gunluk_alis';

export const DAILY_LIFE_CATEGORY_META: {
  id: DailyLifeCategory;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
}[] = [
  {
    id: 'ofis_masabasi',
    label: 'Ofis & Masa Başı Ergonomisi',
    shortLabel: 'Ofis / Masa Başı',
    description: 'Mouse tutuşu, monitör hizası, sandalye ve mikro molalar',
    badgeClass: 'bg-[#EEF4FA] text-[#26547C] border-[#CBE0F2]',
  },
  {
    id: 'ev_hanimi',
    label: 'Ev Hanımı & Ev İşleri',
    shortLabel: 'Ev İşleri',
    description: 'Süpürme, bulaşık, ütü, çamaşır ve tencere/poşet taşıma',
    badgeClass: 'bg-[#F8EFF6] text-[#7A3B6E] border-[#E7CEE2]',
  },
  {
    id: 'ayakta_calisan',
    label: 'Ayakta Uzun Süre Çalışanlar',
    shortLabel: 'Ayakta Çalışan',
    description: 'Öğretmen, sağlık çalışanı, kuaför ve mağaza ergonomisi',
    badgeClass: 'bg-[#FEF6E8] text-[#8C5A14] border-[#F4DFB8]',
  },
  {
    id: 'agir_is_sofor',
    label: 'Ağır İş & Şoför / Uzun Yol',
    shortLabel: 'Ağır İş & Şoför',
    description: 'Güvenli yük kaldırma, gövde dönüşü ve araç koltuğu ayarı',
    badgeClass: 'bg-[#EEF5F2] text-[#2B5A4C] border-[#CDE0D8]',
  },
  {
    id: 'uyku_yatak',
    label: 'Uyku & Yatak Ergonomisi',
    shortLabel: 'Uyku & Yastık',
    description: 'Sırtüstü/yan yatış yastık yerleşimi ve güvenli kalkış',
    badgeClass: 'bg-[#F3F0FA] text-[#4E3880] border-[#DBD2F2]',
  },
  {
    id: 'telefon_ekran',
    label: 'Telefon & Ekran Kullanımı',
    shortLabel: 'Telefon / Ekran',
    description: 'Text neck (cep boynu) önleme ve tablet/telefon tutuşu',
    badgeClass: 'bg-[#EDF7F7] text-[#1F6166] border-[#C6E5E7]',
  },
  {
    id: 'hamilelik_anne',
    label: 'Hamilelik & Yeni Anne Bakımı',
    shortLabel: 'Hamilelik / Anne',
    description: 'Bebek kaldırma ve emzirme pozisyonlarında bel-boyun koruma',
    badgeClass: 'bg-[#FBF0EC] text-[#8A4F2B] border-[#ECD2C4]',
  },
  {
    id: 'gunluk_alis',
    label: 'Günlük Hareket Alışkanlıkları',
    shortLabel: 'Günlük Alışkanlık',
    description: 'Ayakkabı giyme, merdiven, çanta taşıma ve öksürme tekniği',
    badgeClass: 'bg-[#F4F6EC] text-[#4B5E25] border-[#DCE3C5]',
  },
];

export interface DailyLifeItem {
  id: string;
  title: string;
  category: DailyLifeCategory;
  occupations: string[];
  targetRegions: string[];
  videoUrl?: string;
  gifUrl?: string;
  thumbUrl?: string;
  svgAnimationType?: ExerciseItem['svgAnimationType'];
  summary: string;
  steps: string[];
  doList: string[];
  dontList: string[];
  cautions?: string;
  clinicianNote?: string;
  frequencyHint?: string;
  safeFor?: ClinicalConditionTag[];
  onlyForFemale?: boolean;
  source: string;
  isCustom?: boolean;
  _kind?: 'daily_life';
}

export interface PatientDailyLifeEntry {
  id: string;
  sourceType: 'daily_life' | 'exercise';
  sourceId: string;
  title: string;
  category: DailyLifeCategory;
  videoUrl?: string;
  gifUrl?: string;
  svgAnimationType?: ExerciseItem['svgAnimationType'];
  summary?: string;
  steps?: string[];
  doList?: string[];
  dontList?: string[];
  cautions?: string;
  frequencyHint?: string;
  customNote: string;
  priority?: 'yuksek' | 'normal';
  acknowledgedByPatientAt?: string;
}

export interface DailyLifePlan {
  id: string;
  patientId: string;
  title: string;
  occupationProfileId?: string;
  occupationSummary?: string;
  generalNotes: string;
  warnings: string;
  createdAt: string;
  updatedAt: string;
  items: PatientDailyLifeEntry[];
}

export interface PatientNotification {
  id: string;
  createdAt: string;
  type: 'program_update' | 'report_update' | 'clinician_note' | 'package_update' | 'daily_life_update';
  title: string;
  summary: string;
  changes: string[];
  read: boolean;
}

export interface Patient {
  id: string;
  token: string; // paylaşılabilir link token'ı
  username: string; // danışan giriş kullanıcı adı
  password: string; // danışan giriş şifresi
  fullName: string;
  phone: string;
  email: string;
  focusAreas: ClinicalFocus[];
  status: 'aktif' | 'beklemede' | 'tamamlandi';
  createdAt: string;
  lastPatientActivityAt?: string; // danışanın en son sisteme girdiği / form gönderdiği zaman
  lastClinicianTouchAt: string; // Hilal Hanım'ın en son ilgilendiği zaman
  assignedPackageId?: string;
  agreedFee?: number;
  quickClinicianNote?: string;
  clinicianReport?: string; // Danışana gönderilecek profesyonel değerlendirme metni (PDF'e girer)
  hasUnreadSubmission?: boolean;
  anamnesis?: AnamnesisForm;
  followUps: FollowUpEntry[];
  programs: ExerciseProgram[];
  draftProgram?: ExerciseProgram; // Danışana henüz gönderilmemiş kaydedilmiş taslak program
  workoutLogs?: WorkoutSessionLog[];
  scaleResults?: ClinicalScaleResult[];
  messages?: PatientMessage[];
  patientNotifications?: PatientNotification[]; // Fzt. Hilal değişiklik yaptığında danışana özel bildirimler
  dailyLifePlan?: DailyLifePlan; // Danışana gönderilmiş Günlük Hayatta Dikkat Edilmesi Gerekenler planı
  draftDailyLifePlan?: DailyLifePlan; // Danışana henüz gönderilmemiş taslak günlük yaşam planı
  subscriptions?: PatientPackageSubscription[]; // Danışana tanımlı aktif/geçmiş paketler & seans kayıtları
  aiAnalyses?: { id: string; createdAt: string; result: any }[]; // Kalıcı AI klinik analiz geçmişi (sayfa değişince silinmez)
  payments: PaymentRecord[];
  activities: ActivityLog[];
  pushSubscriptions?: StoredPushSubscription[]; // Kapalı uygulamada gerçek Web Push bildirim abonelikleri
  deletedAt?: string; // 5 günlük çöp kutusu (soft-delete) zaman damgası
}

export type AdminNotificationCategory =
  | 'newLead'
  | 'anamnesis'
  | 'followUp'
  | 'message'
  | 'workoutCompleted'
  | 'homeService'
  | 'accountChange'
  | 'dailyClinicalSummary';

export type AdminNotificationPrefs = Record<AdminNotificationCategory, boolean>;

export interface ClinicSettings {
  clinicianName: string;
  clinicianTitle: string;
  brandSubtitle: string;
  phone: string;
  email: string;
  instagram: string;
  website: string;
  footerNote: string;
  geminiApiKey: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  adminUsername: string;
  adminPassword: string;
  adminPasscode: string;
  showPackagesInAnamnesis: boolean;
  pdfShowPhone?: boolean;
  pdfShowEmail?: boolean;
  pdfShowInstagram?: boolean;
  pdfShowWebsite?: boolean;
  ntfyTopic?: string; // Ücretsiz iPad/iPhone anlık bildirim kanalı (ntfy.sh)
  driveWebhookUrl?: string; // Ücretsiz Google Apps Script Web App URL (Google Drive yedekleme)
  driveWebhookSecret?: string; // İsteğe bağlı güvenlik anahtarı
  driveAutoBackupEnabled?: boolean; // Haftalık otomatik Google Drive yedekleme
  lastDriveBackupAt?: string; // Son başarılı Google Drive yedekleme zamanı (ISO)
  mediaDeletePassword?: string; // Veritabanından MR/PDF/fotoğraf silme güvenlik şifresi
  adminPushSubscriptions?: StoredPushSubscription[]; // Admin cihazlarının Web Push abonelikleri
  adminNotificationPrefs?: Partial<AdminNotificationPrefs>; // Admin'in almak istediği bildirim türleri
}
