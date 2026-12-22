import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Home,
  ImagePlus,
  MessageCircle,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AnamnesisForm,
  ClinicalFocus,
  ClinicSettings,
  ImagingRecency,
  Patient,
  ServicePackage,
  UploadedImage,
} from '../types/clinic';
import {
  appendActivity,
  buildWhatsAppUrl,
  compressImageFile,
  findPatientByToken,
  generateId,
  getCachedPackages,
  getCachedPatientByToken,
  getCachedSettings,
  loadPackages,
  loadSettings,
  savePatient,
} from '../lib/storage';
import { BrandLogo } from '../components/BrandLogo';
import { PatientBottomNav } from '../components/PatientBottomNav';
import { inferPackageTracking } from '../components/PatientPackagesSection';
import { BodyMap, type PainLevel } from '../components/BodyMap';
import {
  MediaPreviewModal,
  PreviewableMedia,
  downloadOrShareDataUrl,
  isPdfMedia,
} from '../components/MediaPreviewModal';
import { buildDicomSeriesSheets } from '../lib/dicomParser';
import { triggerFreePushNotification } from '../lib/notifications';

const FOCUS_OPTIONS: { id: ClinicalFocus; label: string; desc: string }[] = [
  { id: 'ortopedik', label: 'Ortopedik Ağrı / Rehab', desc: 'Diz, menisküs, omuz, bel-boyun fıtığı' },
  { id: 'postur', label: 'Postür & Omurga', desc: 'Kifoz, skolyoz, duruş bozukluğu' },
  { id: 'hamilelik', label: 'Hamilelik / Doğum Sonrası', desc: 'Güvenli gebelik egzersizi & toparlanma' },
  { id: 'fitness', label: 'Sağlıklı Yaşam & Fitness', desc: 'Kuvvet, esneklik, form kazanma' },
];

const RECENCY_OPTIONS: { id: ImagingRecency; label: string }[] = [
  { id: 'son_3_ay', label: 'Son 3 ay (Çok güncel)' },
  { id: '3_6_ay', label: '3 – 6 ay önce' },
  { id: '6_12_ay', label: '6 – 12 ay önce' },
  { id: '1_yildan_eski', label: '1 yıldan eski' },
  { id: 'cekilmedi', label: 'Çekilmedi' },
];

const PAIN_CHARACTERS = ['Batıcı', 'Yanıcı', 'Sızlayıcı', 'Zonklayıcı', 'Gerginlik', 'Yayılan / Elektriklenme'];
const CHRONIC_LIST = ['Hipertansiyon', 'Diyabet', 'Tiroid', 'Romatizmal Hastalık', 'Osteoporoz', 'Astım / Solunum', 'Kalp-Damar'];
const EQUIPMENT_LIST = ['Mat', 'Direnç Bandı', 'Dambıl', 'Pilates Topu', 'Foam Roller', 'Spor Salonu Ekipmanları'];

function createEmptyAnamnesis(patientId: string): AnamnesisForm {
  const now = new Date().toISOString();
  return {
    id: generateId('anm'),
    patientId,
    submittedAt: now,
    updatedAt: now,
    submittedBy: 'danisan',
    birthYear: '',
    gender: 'Kadin',
    heightCm: 165,
    weightKg: 65,
    bmi: 23.9,
    occupation: '',
    dailySittingHours: 6,
    sleepQuality: 'orta',
    smoking: false,
    focusAreas: ['ortopedik'],
    chiefComplaint: '',
    symptomDuration: '',
    painAreas: [],
    painIntensity: {},
    noPainDeclared: false,
    answered: {},
    contactPhone: '',
    vasPainRest: 2,
    vasPainActivity: 5,
    painCharacter: [],
    aggravatingFactors: '',
    relievingFactors: '',
    imaging: {
      hasMR: false,
      mrRecency: 'cekilmedi',
      mrDate: '',
      mrRegion: '',
      mrSummary: '',
      hasXray: false,
      xrayRecency: 'cekilmedi',
      xrayDate: '',
      xraySummary: '',
      hasUsgOrOther: false,
      otherImagingNote: '',
      images: [],
    },
    doctorDiagnosis: '',
    surgeryRecommended: 'hayir',
    surgeryDetails: '',
    doctorRestrictions: '',
    doctorRecommendedActivities: '',
    chronicDiseases: [],
    pastSurgeries: '',
    medications: '',
    allergies: '',
    familyHistory: '',
    previousPhysio: '',
    redFlags: {
      geceAgrisi: false,
      uyusmaKarincalanma: false,
      gucKaybi: false,
      idrarDiskiKontrolKaybi: false,
      dengeKaybiBasDonmesi: false,
      aciklanamayanKiloKaybi: false,
      atesEnfeksiyon: false,
      travmaDusme: false,
    },
    pregnancy: {
      isApplicable: false,
      status: 'degil',
      doctorApproval: 'sorulmadi',
      pelvicFloorSymptoms: false,
      diastasisSuspected: false,
      symphysisPubisPain: false,
      pregnancyNotes: '',
    },
    fitness: {
      primaryGoal: '',
      weeklyDaysAvailable: 3,
      sessionMinutes: 35,
      environment: 'ev_ekipmansiz',
      availableEquipment: ['Mat'],
      exerciseExperience: 'baslangic',
    },
    additionalNotes: '',
    consentAccepted: false,
  };
}

export const PublicAnamnesisPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [form, setForm] = useState<AnamnesisForm | null>(null);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadNotice, setUploadNotice] = useState('');
  const [stepErrors, setStepErrors] = useState<string[]>([]);
  const [missingKeys, setMissingKeys] = useState<Record<string, boolean>>({});
  const [previewMedia, setPreviewMedia] = useState<PreviewableMedia | null>(null);

  useEffect(() => {
    let active = true;
    const buildForm = (p: Patient): AnamnesisForm => {
      const base = p.anamnesis ? { ...p.anamnesis } : createEmptyAnamnesis(p.id);
      if (!base.contactPhone && p.phone) base.contactPhone = p.phone;
      if (!base.answered) base.answered = {};
      if (!base.painIntensity) base.painIntensity = {};
      return base;
    };

    const cachedP = token ? getCachedPatientByToken(token) : null;
    if (cachedP) {
      setPatient(cachedP);
      setSettings(getCachedSettings());
      setPackages(getCachedPackages().filter((pk) => pk.active && pk.showInPatientForm));
      setForm(buildForm(cachedP));
      setLoading(false);
    }

    (async () => {
      try {
        const [p, s, pkgs] = await Promise.all([
          token ? findPatientByToken(token) : Promise.resolve(null),
          loadSettings(),
          loadPackages(),
        ]);
        if (!active) return;
        setSettings(s);
        setPackages(pkgs.filter((pk) => pk.active && pk.showInPatientForm));
        if (p) {
          setPatient(p);
          setForm((prev) => prev || buildForm(p));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="text-[#3B665B] font-medium">Form yükleniyor...</div>
      </div>
    );
  }

  if (!patient || !form) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center space-y-4 shadow-sm">
          <div className="flex justify-center">
            <BrandLogo size="md" showText={false} />
          </div>
          <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">Bağlantı Bulunamadı</h1>
          <p className="text-sm text-[#5C6763]">
            Bu anamnez linki geçersiz olabilir veya cihazınız henüz bulut senkronizasyonuna bağlı değil. Lütfen Fzt. Hilal Kaleli ile iletişime geçiniz.
          </p>
          <Link
            to="/giris"
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Giriş Sayfasına Dön
          </Link>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6 pb-28 md:pb-6">
        <div className="max-w-lg w-full bg-white rounded-3xl p-8 border border-[#DDE7E2] text-center space-y-4 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-[#EBF2EF] text-[#3B665B] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <h1 className="font-editorial text-3xl font-bold text-[#1E2422]">
            Teşekkürler, {patient.fullName}!
          </h1>
          <p className="text-sm text-[#4A5551] leading-relaxed">
            Fizyoterapi anamnez formunuz ve yüklediğiniz görüntüler <strong>{settings?.clinicianName || 'Fzt. Hilal Kaleli'}</strong> paneline güvenle ulaştı. En kısa sürede inceleyip sizinle iletişime geçeceğim.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
            <Link
              to={`/danisan/${patient.token}`}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-bold shadow-sm"
            >
              <ArrowLeft className="w-4 h-4" /> Danışan Portalına Dön
            </Link>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] hover:bg-[#F3F0EA] text-[#4A5551] text-xs font-bold cursor-pointer"
            >
              Formu Tekrar İncele
            </button>
          </div>
        </div>
        <PatientBottomNav token={patient.token} patient={patient} packages={packages} activeTab="anamnez" />
      </div>
    );
  }

  const updateForm = (patch: Partial<AnamnesisForm>) => {
    setForm((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      if (next.heightCm > 80 && next.weightKg > 20) {
        const hm = next.heightCm / 100;
        next.bmi = Math.round((next.weightKg / (hm * hm)) * 10) / 10;
      }
      return next;
    });
  };

  const toggleArray = <T extends string>(arr: T[], item: T): T[] =>
    arr.includes(item) ? arr.filter((i) => i !== item) : [...arr, item];

  const MAX_NORMAL_FILES = 10;

  const readFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Dosya okunamadı'));
      reader.readAsDataURL(file);
    });

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    imgType: UploadedImage['type']
  ) => {
    const files = e.target.files;
    if (!files || !files.length) return;
    setUploadNotice('');
    setUploading(true);

    try {
      const selectedList = Array.from(files);
      const dicomFiles = selectedList.filter((f) => {
        const l = f.name.toLowerCase();
        return l.endsWith('.dcm') || l.endsWith('.dicom');
      });
      const normalFiles = selectedList.filter((f) => !dicomFiles.includes(f));

      const added: UploadedImage[] = [];
      const notices: string[] = [];

      // 1. DICOM Series (NO 10-file cap! Up to 200 slices packed into numbered 4x4 high-res contact-sheets)
      if (dicomFiles.length > 0) {
        const res = await buildDicomSeriesSheets(dicomFiles);
        for (const sheet of res.sheets) {
          added.push({
            id: generateId('dcm'),
            name: sheet.name,
            type: 'dicom',
            mimeType: sheet.dataUrl ? 'image/jpeg' : 'application/dicom',
            dataUrl: sheet.dataUrl,
            uploadedAt: new Date().toISOString(),
            note: sheet.note,
          });
        }
        notices.push(
          `${res.totalSlices} adet DICOM MR kesiti işlendi ve ${res.sheets.length} adet numaralı analiz sayfasına dönüştürüldü (hiçbir kesit atlanmadı).`
        );
      }

      // 2. Normal Images & PDF Reports (up to 10 non-DICOM files)
      if (normalFiles.length > 0) {
        const currentNormalCount = form.imaging.images.filter((i) => i.type !== 'dicom').length;
        const remainingNormal = Math.max(0, MAX_NORMAL_FILES - currentNormalCount);
        if (remainingNormal <= 0) {
          notices.push(
            `Normal fotoğraf ve PDF raporlarında en fazla ${MAX_NORMAL_FILES} dosya yükleyebilirsiniz (DICOM MR kesitleri bu limite dahil değildir).`
          );
        } else {
          const toProcess = normalFiles.slice(0, remainingNormal);
          if (normalFiles.length > remainingNormal) {
            notices.push(
              `${normalFiles.length} normal dosya seçildi; kalan ${remainingNormal} kontenjan kadar dosya eklendi.`
            );
          }
          for (const file of toProcess) {
            const lowerName = file.name.toLowerCase();
            const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
            if (isPdf) {
              if (file.size > 2.6 * 1024 * 1024) {
                notices.push(
                  `"${file.name}" dosyası 2.5 MB sınırını aşıyor. Lütfen raporun ekran görüntüsünü yükleyin veya daha küçük bir PDF seçin.`
                );
                continue;
              }
              const dataUrl = await readFileAsDataUrl(file);
              added.push({
                id: generateId('pdf'),
                name: file.name,
                type: 'rapor_pdf',
                mimeType: 'application/pdf',
                dataUrl,
                uploadedAt: new Date().toISOString(),
                note: `PDF Rapor (${Math.max(1, Math.round(file.size / 1024))} KB)`,
              });
            } else {
              const dataUrl = await compressImageFile(file);
              added.push({
                id: generateId('img'),
                name: file.name,
                type: imgType,
                mimeType: 'image/jpeg',
                dataUrl,
                uploadedAt: new Date().toISOString(),
              });
            }
          }
        }
      }

      if (notices.length > 0) setUploadNotice(notices.join(' '));
      if (added.length > 0) {
        updateForm({
          imaging: {
            ...form.imaging,
            images: [...form.imaging.images, ...added],
          },
        });
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const validateStep = (s: number): { errors: string[]; keys: Record<string, boolean> } => {
    const errors: string[] = [];
    const keys: Record<string, boolean> = {};
    if (s === 1) {
      const yr = Number((form.birthYear || '').trim());
      if (!form.birthYear.trim() || Number.isNaN(yr) || yr < 1920 || yr > 2022) {
        errors.push('Doğum yılınızı 4 haneli olarak giriniz (örn. 1991).');
        keys.birthYear = true;
      }
      const digits = (form.contactPhone || '').replace(/\D/g, '');
      if (digits.length < 10) {
        errors.push('WhatsApp iletişim telefon numaranızı eksiksiz giriniz (en az 10 hane).');
        keys.contactPhone = true;
      }
      if (!form.heightCm || form.heightCm < 100 || form.heightCm > 240) {
        errors.push('Boy bilginizi cm cinsinden giriniz (100–240).');
        keys.heightCm = true;
      }
      if (!form.weightKg || form.weightKg < 30 || form.weightKg > 250) {
        errors.push('Kilo bilginizi kg cinsinden giriniz (30–250).');
        keys.weightKg = true;
      }
      if (!form.occupation.trim()) {
        errors.push('Meslek veya günlük aktivite durumunuzu belirtiniz.');
        keys.occupation = true;
      }
      if (!form.focusAreas.length) {
        errors.push('Destek almak istediğiniz en az bir konuyu seçiniz.');
        keys.focusAreas = true;
      }
    } else if (s === 2) {
      if (!form.noPainDeclared && form.painAreas.length === 0) {
        errors.push('Vücut haritasından en az 1 ağrı bölgesi seçiniz veya "Şu an aktif ağrım yok" seçeneğini işaretleyiniz.');
        keys.painAreas = true;
      }
      if (form.chiefComplaint.trim().length < 5) {
        errors.push('Başlıca şikayetinizi veya hedefinizi kısaca yazınız (en az 5 karakter).');
        keys.chiefComplaint = true;
      }
      if (!form.noPainDeclared && form.painCharacter.length === 0) {
        errors.push('Ağrı karakterinizi seçiniz (örn. Batıcı, Sızlayıcı, Gerginlik...).');
        keys.painCharacter = true;
      }
      if (!form.noPainDeclared && !form.symptomDuration.trim()) {
        errors.push('Şikayetinizin ne kadardır devam ettiğini yazınız (örn. 3 aydır).');
        keys.symptomDuration = true;
      }
    } else if (s === 3) {
      if (form.imaging.hasMR) {
        if (form.imaging.mrRecency === 'cekilmedi') {
          errors.push('MR çekim zamanını seçiniz.');
          keys.mrRecency = true;
        }
        if (!form.imaging.mrRegion.trim()) {
          errors.push('MR çekilen bölgeyi yazınız (örn. Bel MR, Sağ Diz MR).');
          keys.mrRegion = true;
        }
      }
      if (form.imaging.hasXray && !form.imaging.xraySummary.trim()) {
        errors.push('Röntgen çekilen bölge veya özet bilgisini yazınız.');
        keys.xraySummary = true;
      }
    } else if (s === 4) {
      const anyRedFlag = Object.values(form.redFlags).some(Boolean);
      if (!anyRedFlag && !form.answered?.redFlagsNone) {
        errors.push('Önemli güvenlik belirtilerinden sizde olanları işaretleyiniz veya "Yukarıdaki belirtilerin hiçbiri bende yok" kutusunu onaylayınız.');
        keys.redFlags = true;
      }
      if (form.focusAreas.includes('hamilelik')) {
        if (form.pregnancy.status === 'hamile' && !form.pregnancy.gestationalWeek) {
          errors.push('Hamilelik haftanızı giriniz.');
          keys.pregnancyWeek = true;
        }
        if (form.pregnancy.status === 'dogum_sonrasi' && !form.pregnancy.postpartumMonths) {
          errors.push('Doğumdan bu yana geçen ay bilgisini giriniz.');
          keys.pregnancyWeek = true;
        }
      }
      if (form.fitness.primaryGoal.trim().length < 3) {
        errors.push('Fizyoterapi / egzersiz sürecindeki ana hedefinizi yazınız.');
        keys.primaryGoal = true;
      }
    } else if (s === 5) {
      if (!form.consentAccepted) {
        errors.push('Formu göndermeden önce bilgilendirme onay kutusunu işaretleyiniz.');
        keys.consentAccepted = true;
      }
    }
    return { errors, keys };
  };

  const goToStep = (target: number) => {
    if (target <= step) {
      setStepErrors([]);
      setMissingKeys({});
      setStep(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    for (let s = step; s < target; s++) {
      const res = validateStep(s);
      if (res.errors.length > 0) {
        setStep(s);
        setStepErrors(res.errors);
        setMissingKeys(res.keys);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    setStepErrors([]);
    setMissingKeys({});
    setStep(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async () => {
    for (let s = 1; s <= 5; s++) {
      const res = validateStep(s);
      if (res.errors.length > 0) {
        setStep(s);
        setStepErrors(res.errors);
        setMissingKeys(res.keys);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }
    setStepErrors([]);
    setMissingKeys({});
    setSaving(true);
    const now = new Date().toISOString();
    const cleanedPhone = (form.contactPhone || patient.phone || '').trim();
    const finalForm: AnamnesisForm = {
      ...form,
      contactPhone: cleanedPhone,
      updatedAt: now,
      submittedAt: form.submittedAt || now,
      submittedBy: 'danisan',
    };
    const updatedPatient = appendActivity(
      {
        ...patient,
        phone: cleanedPhone || patient.phone,
        focusAreas: finalForm.focusAreas.length ? finalForm.focusAreas : patient.focusAreas,
        assignedPackageId: finalForm.interestedPackageId || patient.assignedPackageId,
        hasUnreadSubmission: true,
        anamnesis: finalForm,
      },
      'danisan',
      'Online anamnez formunu doldurdu',
      `VAS Aktivite: ${finalForm.vasPainActivity}/10 • MR: ${finalForm.imaging.hasMR ? 'Var' : 'Yok'}`
    );
    await savePatient(updatedPatient);
    const imagingList = finalForm.imaging?.images || [];
    const mrOrXrayCount = imagingList.filter((i) => i.type === 'mr' || i.type === 'rontgen' || i.type === 'usg').length;
    const dicomCount = imagingList.filter((i) => i.type === 'dicom').length;
    const reportCount = imagingList.filter((i) => i.type === 'rapor_pdf' || i.type === 'rapor').length;
    const activeRedFlags = finalForm.redFlags
      ? Object.values(finalForm.redFlags).filter(Boolean).length
      : 0;
    const severePain = finalForm.vasPainActivity >= 8 || finalForm.vasPainRest >= 7;
    const fileParts: string[] = [];
    if (mrOrXrayCount > 0) fileParts.push(`${mrOrXrayCount} MR/Röntgen`);
    if (dicomCount > 0) fileParts.push(`${dicomCount} DICOM`);
    if (reportCount > 0) fileParts.push(`${reportCount} Rapor`);
    const fileSummary = fileParts.length > 0 ? fileParts.join(', ') : finalForm.imaging.hasMR ? 'MR Mevcut' : 'Dosya Yok';

    triggerFreePushNotification(
      activeRedFlags > 0 || severePain
        ? `🚨 KLİNİK UYARI — Yeni Anamnez: ${patient.fullName}`
        : `📋 Yeni Anamnez: ${patient.fullName}`,
      activeRedFlags > 0 || severePain
        ? `${activeRedFlags > 0 ? `${activeRedFlags} kırmızı bayrak • ` : ''}Ağrı İ:${finalForm.vasPainRest}/10 A:${finalForm.vasPainActivity}/10 • ${fileSummary}`
        : `${patient.fullName} anamnez formunu doldurdu. Aktivite VAS: ${finalForm.vasPainActivity}/10 • ${fileSummary}.`,
      '/panel',
      'anamnesis'
    );
    setSaving(false);
    setSubmitted(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const STEPS = [
    '1. Kişisel & Profil',
    '2. Ağrı & Harita',
    '3. MR / Röntgen & Doktor',
    '4. Tıbbi Geçmiş & Özel',
    '5. Ek Notlar & Onay',
  ];

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-28 md:pb-16 overflow-x-hidden">
      {/* Top Brand Header */}
      <header className="bg-[#3B665B] text-white px-4 sm:px-5 py-4 sm:py-5 shadow-sm">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2 sm:gap-4">
          <Link to={`/danisan/${patient.token}`} className="inline-flex items-center">
            <BrandLogo size="sm" light subtitle="Kişiye Özel Fizyoterapi Anamnez Formu" />
          </Link>
          <div className="flex items-center gap-2.5">
            <div className="hidden sm:block text-right text-xs text-[#E4EEEB]">
              <div className="font-semibold text-white">{patient.fullName}</div>
              <div>Adım {step} / 5</div>
            </div>
            <Link
              to={`/danisan/${patient.token}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Portalıma Dön
            </Link>
          </div>
        </div>
      </header>

      {/* Progress Bar */}
      <div className="bg-white border-b border-[#E5E0D8] px-5 py-3 sticky top-0 z-20">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {STEPS.map((label, i) => {
              const idx = i + 1;
              const active = idx === step;
              const done = idx < step;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => goToStep(idx)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#3B665B] text-white'
                      : done
                        ? 'bg-[#EBF2EF] text-[#3B665B]'
                        : 'text-[#6C7773] hover:bg-[#F3F0EA]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {stepErrors.length > 0 && (
          <div
            role="alert"
            className="bg-[#FDF4F2] border-2 border-[#D14334] rounded-2xl p-4 space-y-2 shadow-sm"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[#9E3223]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Devam edebilmek için lütfen aşağıdaki zorunlu alanları tamamlayınız:
            </div>
            <ul className="list-disc pl-5 text-xs text-[#7A1C12] space-y-1">
              {stepErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* ================= STEP 1 ================= */}
        {step === 1 && (
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 sm:p-8 space-y-6 shadow-sm">
            <div>
              <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">
                Hoş Geldiniz, {patient.fullName}
              </h2>
              <p className="text-sm text-[#5C6763] mt-1">
                Size en güvenli ve etkili programı hazırlayabilmem için lütfen temel bilgilerinizi paylaşın.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  Doğum Yılı <span className="text-[#D14334]">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Örn. 1991"
                  value={form.birthYear}
                  onChange={(e) => updateForm({ birthYear: e.target.value })}
                  className={`w-full px-4 py-2.5 rounded-xl border bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm ${
                    missingKeys.birthYear ? 'border-[#D14334] ring-2 ring-[#D14334]/20' : 'border-[#DDD6CC]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  Cinsiyet <span className="text-[#D14334]">*</span>
                </label>
                <select
                  value={form.gender}
                  onChange={(e) => {
                    const nextGender = e.target.value as AnamnesisForm['gender'];
                    if (nextGender !== 'Kadin') {
                      const selectedPkg = packages.find((p) => p.id === form.interestedPackageId);
                      const clearPkg =
                        selectedPkg && (selectedPkg.onlyForFemale || selectedPkg.category === 'evde_terapi');
                      updateForm({
                        gender: nextGender,
                        requestedExtraServices: [],
                        interestedPackageId: clearPkg ? undefined : form.interestedPackageId,
                        focusAreas: form.focusAreas.filter((f) => f !== 'hamilelik'),
                        pregnancy: {
                          ...form.pregnancy,
                          isApplicable: false,
                          status: 'degil',
                        },
                      });
                    } else {
                      updateForm({ gender: nextGender });
                    }
                  }}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm"
                >
                  <option value="Kadin">Kadın</option>
                  <option value="Erkek">Erkek</option>
                  <option value="Belirtmek istemiyorum">Belirtmek istemiyorum</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  WhatsApp Telefon Numaranız <span className="text-[#D14334]">*</span>
                  <span className="font-normal text-[#6C7773] ml-1.5">(Program &amp; takip iletişimi için zorunludur)</span>
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  required
                  placeholder="05XX XXX XX XX"
                  value={form.contactPhone || ''}
                  onChange={(e) => updateForm({ contactPhone: e.target.value })}
                  className={`w-full px-4 py-2.5 rounded-xl border bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm ${
                    missingKeys.contactPhone ? 'border-[#D14334] ring-2 ring-[#D14334]/20' : 'border-[#DDD6CC]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  Boy (cm) <span className="text-[#D14334]">*</span>
                </label>
                <input
                  type="number"
                  value={form.heightCm || ''}
                  onChange={(e) => updateForm({ heightCm: Number(e.target.value) })}
                  className={`w-full px-4 py-2.5 rounded-xl border bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm ${
                    missingKeys.heightCm ? 'border-[#D14334] ring-2 ring-[#D14334]/20' : 'border-[#DDD6CC]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  Kilo (kg) <span className="text-[#D14334]">*</span>{' '}
                  <span className="text-[#3B665B] font-normal">• BKİ: {form.bmi}</span>
                </label>
                <input
                  type="number"
                  value={form.weightKg || ''}
                  onChange={(e) => updateForm({ weightKg: Number(e.target.value) })}
                  className={`w-full px-4 py-2.5 rounded-xl border bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm ${
                    missingKeys.weightKg ? 'border-[#D14334] ring-2 ring-[#D14334]/20' : 'border-[#DDD6CC]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  Meslek / Günlük Aktivite <span className="text-[#D14334]">*</span>
                </label>
                <input
                  type="text"
                  placeholder="Örn. Masa başı, öğretmen, sağlık çalışanı..."
                  value={form.occupation}
                  onChange={(e) => updateForm({ occupation: e.target.value })}
                  className={`w-full px-4 py-2.5 rounded-xl border bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm ${
                    missingKeys.occupation ? 'border-[#D14334] ring-2 ring-[#D14334]/20' : 'border-[#DDD6CC]'
                  }`}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  Günlük Ortalama Oturma Süresi (Saat): <strong>{form.dailySittingHours} saat</strong>
                </label>
                <input
                  type="range"
                  min={1}
                  max={16}
                  value={form.dailySittingHours}
                  onChange={(e) => updateForm({ dailySittingHours: Number(e.target.value) })}
                  className="w-full accent-[#3B665B] mt-2"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A5551] mb-2">
                Hangi konularda destek almak istiyorsunuz? (Birden fazla seçebilirsiniz)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {FOCUS_OPTIONS.filter((opt) => opt.id !== 'hamilelik' || form.gender !== 'Erkek').map((opt) => {
                  const active = form.focusAreas.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        const next = toggleArray(form.focusAreas, opt.id);
                        updateForm({
                          focusAreas: next,
                          pregnancy: {
                            ...form.pregnancy,
                            isApplicable: next.includes('hamilelik'),
                            status: next.includes('hamilelik') ? 'hamile' : 'degil',
                          },
                        });
                      }}
                      className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        active
                          ? 'bg-[#EBF2EF] border-[#3B665B] ring-1 ring-[#3B665B]'
                          : 'bg-[#FAF8F5] border-[#E5E0D8] hover:border-[#8CA89E]'
                      }`}
                    >
                      <div className="font-semibold text-sm text-[#1E2422]">{opt.label}</div>
                      <div className="text-xs text-[#5C6763] mt-0.5">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {settings?.showPackagesInAnamnesis && packages.length > 0 && (() => {
              const onlinePkgs = packages.filter(
                (p) =>
                  p.active &&
                  p.showInPatientForm &&
                  (p.category || 'online') === 'online' &&
                  (!p.onlyForFemale || form.gender === 'Kadin')
              );
              const homePkgs =
                form.gender === 'Kadin'
                  ? packages.filter((p) => p.active && p.showInPatientForm && p.category === 'evde_terapi')
                  : [];

              return (
                <div className="space-y-4">
                  {onlinePkgs.length > 0 && (
                    <div className="rounded-3xl bg-[#F3F7F5] border border-[#DDE7E2] p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#3B665B] text-white text-[10px] font-bold mb-1">
                            Online Danışmanlık Paketleri
                          </div>
                          <div className="text-xs font-semibold text-[#25423B]">
                            İlgilendiğiniz Online Paketi Seçebilirsiniz (İsteğe Bağlı)
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {onlinePkgs.map((pkg) => {
                          const selected = form.interestedPackageId === pkg.id;
                          return (
                            <button
                              key={pkg.id}
                              type="button"
                              onClick={() =>
                                updateForm({
                                  interestedPackageId: selected ? undefined : pkg.id,
                                })
                              }
                              className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                                selected
                                  ? 'bg-[#3B665B] text-white border-[#3B665B] shadow-sm'
                                  : 'bg-white border-[#DDE7E2] hover:border-[#3B665B]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-sm">{pkg.name}</span>
                                <span className={`text-xs font-bold shrink-0 ${selected ? 'text-[#E8DFD1]' : 'text-[#3B665B]'}`}>
                                  {pkg.price.toLocaleString('tr-TR')} {pkg.currency}
                                </span>
                              </div>
                              <div className={`text-xs mt-1 ${selected ? 'text-[#E4EEEB]' : 'text-[#5C6763]'}`}>
                                {pkg.durationLabel} • {pkg.sessionsInfo}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {form.gender === 'Kadin' && homePkgs.length > 0 && (
                    <div className="rounded-3xl bg-[#FDF8F4] border border-[#E6CBB5] p-4 sm:p-5 space-y-3">
                      <div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#8A4F2B] text-white text-[10px] font-bold mb-1">
                          <Home className="w-3 h-3" /> Evde Fizyoterapi &amp; Ek Hizmetler (Kadınlara Özel)
                        </div>
                        <div className="text-xs font-semibold text-[#4A2E1B]">
                          Evde Manuel Terapi, TENS Elektroterapi &amp; Masaj Seçenekleri (İsteğe Bağlı)
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {homePkgs.map((srv) => {
                          const reqList = form.requestedExtraServices || [];
                          const selected = reqList.includes(srv.id);
                          return (
                            <button
                              key={srv.id}
                              type="button"
                              onClick={() =>
                                updateForm({
                                  requestedExtraServices: toggleArray(reqList, srv.id),
                                })
                              }
                              className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                                selected
                                  ? 'bg-[#8A4F2B] text-white border-[#8A4F2B] shadow-sm'
                                  : 'bg-white border-[#E6CBB5] hover:border-[#8A4F2B]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-sm">{srv.name}</span>
                                <span className={`text-xs font-bold shrink-0 ${selected ? 'text-[#FCE8D5]' : 'text-[#8A4F2B]'}`}>
                                  {srv.price.toLocaleString('tr-TR')} {srv.currency}
                                </span>
                              </div>
                              <div className={`text-xs mt-1 ${selected ? 'text-[#F6E4D4]' : 'text-[#6E4429]'}`}>
                                {srv.durationLabel} • {srv.sessionsInfo}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* ================= STEP 2 ================= */}
        {step === 2 && (
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 sm:p-8 space-y-6 shadow-sm">
            <div>
              <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">
                Ana Şikayet &amp; Ağrı Haritası
              </h2>
              <p className="text-sm text-[#5C6763] mt-1">
                Ağrı veya rahatsızlık hissettiğiniz bölgeleri vücut haritası üzerinden dokunarak işaretleyin.
              </p>
            </div>

            <div className={missingKeys.painAreas ? 'rounded-3xl ring-2 ring-[#D14334] p-2' : ''}>
              <BodyMap
                selected={form.painAreas}
                onChange={(painAreas) =>
                  updateForm({
                    painAreas,
                    noPainDeclared: painAreas.length > 0 ? false : form.noPainDeclared,
                  })
                }
                intensities={form.painIntensity as Record<string, PainLevel> | undefined}
                onIntensityChange={(painIntensity) => updateForm({ painIntensity })}
                gender={form.gender}
              />
              <label className="mt-3 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-[#F3F7F5] border border-[#DDE7E2] text-xs font-semibold text-[#25423B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.noPainDeclared)}
                  onChange={(e) =>
                    updateForm({
                      noPainDeclared: e.target.checked,
                      painAreas: e.target.checked ? [] : form.painAreas,
                      painIntensity: e.target.checked ? {} : form.painIntensity,
                    })
                  }
                  className="w-4 h-4 accent-[#3B665B]"
                />
                Şu an aktif bir ağrım yok (Koruyucu egzersiz, postür veya sağlıklı yaşam amaçlı başvuruyorum)
              </label>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  Başlıca Şikayetiniz / Başvuru Sebebiniz Nedir? <span className="text-[#D14334]">*</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="Örn. Merdiven inerken sağ dizimin iç kısmında batma oluyor, sabahları belimde tutukluk var..."
                  value={form.chiefComplaint}
                  onChange={(e) => updateForm({ chiefComplaint: e.target.value })}
                  className={`w-full px-4 py-3 rounded-xl border bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm ${
                    missingKeys.chiefComplaint ? 'border-[#D14334] ring-2 ring-[#D14334]/20' : 'border-[#DDD6CC]'
                  }`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#FAF8F5] p-4 rounded-2xl border border-[#E5E0D8]">
                  <div className="flex justify-between text-xs font-semibold mb-2">
                    <span>İstirahat / Dinlenme Ağrısı (VAS)</span>
                    <span className="text-[#3B665B] text-sm">{form.vasPainRest} / 10</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={form.vasPainRest}
                    onChange={(e) => updateForm({ vasPainRest: Number(e.target.value) })}
                    className="w-full accent-[#3B665B]"
                  />
                </div>
                <div className="bg-[#FDF4F2] p-4 rounded-2xl border border-[#F2CFC9]">
                  <div className="flex justify-between text-xs font-semibold mb-2">
                    <span>Hareket / Aktivite Ağrısı (VAS)</span>
                    <span className="text-[#C94A38] text-sm">{form.vasPainActivity} / 10</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={form.vasPainActivity}
                    onChange={(e) => updateForm({ vasPainActivity: Number(e.target.value) })}
                    className="w-full accent-[#C94A38]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                  Ağrı Karakteri {!form.noPainDeclared && <span className="text-[#D14334]">*</span>}
                </label>
                <div className={`flex flex-wrap gap-2 p-2 rounded-xl ${missingKeys.painCharacter ? 'ring-2 ring-[#D14334]/50 bg-[#FDF4F2]' : ''}`}>
                  {PAIN_CHARACTERS.map((ch) => {
                    const active = form.painCharacter.includes(ch);
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => updateForm({ painCharacter: toggleArray(form.painCharacter, ch) })}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#3B665B] text-white border-[#3B665B]'
                            : 'bg-white text-[#4A5551] border-[#DDD6CC]'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                    Ne Kadardır Devam Ediyor? {!form.noPainDeclared && <span className="text-[#D14334]">*</span>}
                  </label>
                  <input
                    type="text"
                    placeholder="Örn. 3 aydır"
                    value={form.symptomDuration}
                    onChange={(e) => updateForm({ symptomDuration: e.target.value })}
                    className={`w-full px-3.5 py-2.5 rounded-xl border bg-[#FAF8F5] text-sm ${
                      missingKeys.symptomDuration ? 'border-[#D14334] ring-2 ring-[#D14334]/20' : 'border-[#DDD6CC]'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">Ağrıyı Artıran Durumlar</label>
                  <input
                    type="text"
                    placeholder="Örn. Merdiven, uzun oturma..."
                    value={form.aggravatingFactors}
                    onChange={(e) => updateForm({ aggravatingFactors: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">Ağrıyı Azaltan Durumlar</label>
                  <input
                    type="text"
                    placeholder="Örn. Dinlenme, buz, sıcak..."
                    value={form.relievingFactors}
                    onChange={(e) => updateForm({ relievingFactors: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 3: MR / RÖNTGEN & DOKTOR ================= */}
        {step === 3 && (
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 sm:p-8 space-y-6 shadow-sm">
            <div>
              <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">
                MR, Röntgen Sonuçları &amp; Hekim Görüşü
              </h2>
              <p className="text-sm text-[#5C6763] mt-1">
                Güncel MR veya röntgen çekim zamanınızı işaretleyin; isterseniz rapor veya görüntü fotoğrafını doğrudan yükleyin.
              </p>
            </div>

            {/* MR Block */}
            <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#25423B]">MR (Emar) Görüntüleme Durumu</span>
                <label className="flex items-center gap-2 text-xs font-semibold text-[#3B665B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.imaging.hasMR}
                    onChange={(e) =>
                      updateForm({
                        imaging: {
                          ...form.imaging,
                          hasMR: e.target.checked,
                          mrRecency: e.target.checked ? 'son_3_ay' : 'cekilmedi',
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#3B665B]"
                  />
                  MR Sonucum Var
                </label>
              </div>

              {form.imaging.hasMR && (
                <>
                  <div>
                    <div className="text-xs font-semibold text-[#4A5551] mb-2">
                      En son MR ne zaman çekildi? (Seçiniz)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {RECENCY_OPTIONS.filter((o) => o.id !== 'cekilmedi').map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateForm({ imaging: { ...form.imaging, mrRecency: opt.id } })
                          }
                          className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer ${
                            form.imaging.mrRecency === opt.id
                              ? 'bg-[#3B665B] text-white border-[#3B665B]'
                              : 'bg-white text-[#4A5551] border-[#CBD8D3]'
                          }`}
                        >
                          ✓ {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#4A5551] mb-1">Çekim Tarihi (Varsa)</label>
                      <input
                        type="date"
                        value={form.imaging.mrDate}
                        onChange={(e) => updateForm({ imaging: { ...form.imaging, mrDate: e.target.value } })}
                        className="w-full px-3 py-2 rounded-xl border border-[#CBD8D3] bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#4A5551] mb-1">Çekilen Bölge</label>
                      <input
                        type="text"
                        placeholder="Örn. Sağ Diz MR / Lomber MR"
                        value={form.imaging.mrRegion}
                        onChange={(e) => updateForm({ imaging: { ...form.imaging, mrRegion: e.target.value } })}
                        className="w-full px-3 py-2 rounded-xl border border-[#CBD8D3] bg-white text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A5551] mb-1">MR Rapor Özeti</label>
                    <textarea
                      rows={2}
                      placeholder="Raporunuzda yazan önemli bulguları kısaca yazabilir veya aşağıdan fotoğrafını yükleyebilirsiniz..."
                      value={form.imaging.mrSummary}
                      onChange={(e) => updateForm({ imaging: { ...form.imaging, mrSummary: e.target.value } })}
                      className="w-full px-3 py-2 rounded-xl border border-[#CBD8D3] bg-white text-sm"
                    />
                  </div>
                </>
              )}
            </div>

            {/* X-Ray Block */}
            <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#1E2422]">Röntgen / USG Görüntüleme</span>
                <label className="flex items-center gap-2 text-xs font-semibold text-[#3B665B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.imaging.hasXray}
                    onChange={(e) =>
                      updateForm({
                        imaging: {
                          ...form.imaging,
                          hasXray: e.target.checked,
                          xrayRecency: e.target.checked ? 'son_3_ay' : 'cekilmedi',
                        },
                      })
                    }
                    className="w-4 h-4 accent-[#3B665B]"
                  />
                  Röntgen Sonucum Var
                </label>
              </div>
              {form.imaging.hasXray && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#4A5551] mb-1">Röntgen Tarihi</label>
                    <input
                      type="date"
                      value={form.imaging.xrayDate}
                      onChange={(e) => updateForm({ imaging: { ...form.imaging, xrayDate: e.target.value } })}
                      className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#4A5551] mb-1">Röntgen Özeti</label>
                    <input
                      type="text"
                      placeholder="Örn. Skolyoz grafisi, diz grafisi..."
                      value={form.imaging.xraySummary}
                      onChange={(e) => updateForm({ imaging: { ...form.imaging, xraySummary: e.target.value } })}
                      className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Separate Upload Boxes: 1) MR/X-Ray Images & DICOM (.dcm)  2) e-Nabız / Doctor PDF & Report Screenshots (Max 10 Total) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#25423B]">
                  Görüntü &amp; Rapor Yükleme Alanı (Ayrı Ayrı Yükleyebilirsiniz)
                </div>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EBF2EF] text-[#25423B]">
                  {form.imaging.images.filter((i) => i.type !== 'dicom').length} / {MAX_NORMAL_FILES} normal dosya
                  {form.imaging.images.some((i) => i.type === 'dicom') &&
                    ` + ${form.imaging.images.filter((i) => i.type === 'dicom').length} DICOM sayfası`}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Box 1: MR / Röntgen Görüntüleri & DICOM (.dcm) */}
                <div className="border-2 border-dashed border-[#B8CCC4] rounded-2xl p-4 bg-[#FAF8F5] flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <ImagePlus className="w-5 h-5 text-[#3B665B] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-bold text-[#1E2422]">
                        1. MR / Röntgen Görüntüsü &amp; DICOM (.dcm)
                      </div>
                      <div className="text-[11px] text-[#5C6763] mt-0.5 leading-relaxed">
                        MR/röntgen fotoğrafı veya hastane CD/PACS <strong>.dcm (DICOM)</strong> kesitlerini yükleyin. 50–200 kesitlik tam MR serisi seçerseniz <strong>hiç kesit atlanmadan</strong> numaralı 4×4 analiz sayfalarına dönüştürülür.
                      </div>
                    </div>
                  </div>
                  <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#3B665B] hover:bg-[#25423B] text-white text-xs font-bold cursor-pointer transition-colors">
                    <Upload className="w-4 h-4" />
                    {uploading ? 'İşleniyor...' : 'MR / Röntgen / .DCM Serisi Seç'}
                    <input
                      type="file"
                      accept="image/*,.heic,.heif,image/heic,image/heif,.dcm,.dicom"
                      multiple
                      disabled={uploading}
                      onChange={(e) => handleImageUpload(e, 'mr')}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Box 2: e-Nabız / Doktor Raporları (PDF & Ekran Görüntüsü) */}
                <div className="border-2 border-dashed border-[#D8BFA2] rounded-2xl p-4 bg-[#FDF9F5] flex flex-col justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Upload className="w-5 h-5 text-[#8A4F2B] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-bold text-[#4A2E1B]">
                        2. e-Nabız / Doktor Raporu (PDF &amp; Foto)
                      </div>
                      <div className="text-[11px] text-[#6E4429] mt-0.5 leading-relaxed">
                        e-Nabız’dan indirdiğiniz <strong>PDF raporları</strong> veya rapor ekran görüntülerini ayrı olarak buradan yükleyebilirsiniz.
                      </div>
                    </div>
                  </div>
                  <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#8A4F2B] hover:bg-[#6E3C1E] text-white text-xs font-bold cursor-pointer transition-colors">
                    <Upload className="w-4 h-4" />
                    {uploading ? 'İşleniyor...' : 'PDF Rapor / Rapor Görseli Seç'}
                    <input
                      type="file"
                      accept="application/pdf,image/*,.heic,.heif,image/heic,image/heif"
                      multiple
                      disabled={uploading || form.imaging.images.filter((i) => i.type !== 'dicom').length >= MAX_NORMAL_FILES}
                      onChange={(e) => handleImageUpload(e, 'rapor')}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {uploadNotice && (
                <div className="text-xs font-semibold text-[#8A4F2B] bg-[#FFF8EB] border border-[#E6CBB5] rounded-xl px-3.5 py-2">
                  {uploadNotice}
                </div>
              )}

              {form.imaging.images.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {form.imaging.images.map((img) => {
                    const isPdf = img.type === 'rapor_pdf' || img.mimeType === 'application/pdf';
                    const badgeLabel =
                      isPdf
                        ? 'PDF Rapor'
                        : img.type === 'dicom'
                          ? 'DICOM Kesit'
                          : img.type === 'rapor'
                            ? 'Rapor Görseli'
                            : 'MR / Röntgen';
                    const isPdfItem = isPdfMedia(img);
                    return (
                      <div key={img.id} className="relative group rounded-xl overflow-hidden border border-[#DDD6CC] bg-white flex flex-col">
                        {isPdfItem || !img.dataUrl ? (
                          <button
                            type="button"
                            onClick={() => img.dataUrl && setPreviewMedia(img)}
                            className={`w-full h-24 bg-[#FDF8F4] flex flex-col items-center justify-center p-2 text-center ${img.dataUrl ? 'cursor-pointer hover:bg-[#FAF0E6]' : ''}`}
                          >
                            <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-[#8A4F2B] text-white">
                              {badgeLabel}
                            </span>
                            <span className="text-[11px] font-semibold text-[#4A2E1B] line-clamp-2 mt-1">
                              {img.name}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setPreviewMedia(img)}
                            className="w-full h-24 bg-black cursor-zoom-in block"
                          >
                            <img src={img.dataUrl} alt={img.name} className="w-full h-24 object-cover w-full" />
                          </button>
                        )}
                        <div className="px-2 py-1 text-[10px] text-[#5C6763] truncate border-t border-[#F0ECE4]">
                          <strong className="text-[#25423B]">{badgeLabel}</strong>
                          {img.note ? ` • ${img.note}` : ` • ${img.name}`}
                        </div>
                        {img.dataUrl && (
                          <div className="grid grid-cols-2 border-t border-[#F0ECE4] text-[10px] font-bold">
                            <button
                              type="button"
                              onClick={() => setPreviewMedia(img)}
                              className="py-1.5 text-[#25423B] hover:bg-[#EBF2EF] cursor-pointer border-r border-[#F0ECE4]"
                            >
                              Önizle
                            </button>
                            <button
                              type="button"
                              onClick={() => void downloadOrShareDataUrl(img.dataUrl, img.name, isPdfItem ? 'application/pdf' : img.mimeType)}
                              className="py-1.5 text-[#8A4F2B] hover:bg-[#FDF8F4] cursor-pointer"
                            >
                              İndir
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateForm({
                              imaging: {
                                ...form.imaging,
                                images: form.imaging.images.filter((x) => x.id !== img.id),
                              },
                            });
                          }}
                          className="absolute top-1.5 right-1.5 p-1 rounded-lg bg-[#C94A38] text-white cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Doctor & Surgery */}
            <div className="space-y-4 pt-2">
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">Doktorun Koyduğu Tanı</label>
                <input
                  type="text"
                  placeholder="Örn. L4-L5 disk protrüzyonu, menisküs yırtığı, omuz sıkışması..."
                  value={form.doctorDiagnosis}
                  onChange={(e) => updateForm({ doctorDiagnosis: e.target.value })}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-2">
                  Doktorunuz Ameliyat Önerdi mi?
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'hayir', label: 'Önerilmedi' },
                    { id: 'evet_onerildi', label: 'Ameliyat Önerildi' },
                    { id: 'ameliyat_oldu', label: 'Ameliyat Oldum' },
                    { id: 'takip', label: 'Takip Önerildi' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        updateForm({ surgeryRecommended: opt.id as AnamnesisForm['surgeryRecommended'] })
                      }
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border cursor-pointer ${
                        form.surgeryRecommended === opt.id
                          ? 'bg-[#3B665B] text-white border-[#3B665B]'
                          : 'bg-white text-[#4A5551] border-[#DDD6CC]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Ameliyat tarihi veya doktor açıklaması (varsa)"
                  value={form.surgeryDetails}
                  onChange={(e) => updateForm({ surgeryDetails: e.target.value })}
                  className="w-full mt-2 px-4 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#9E3223] mb-1.5">
                    Doktorun Yasakladığı / Sakıncalı Gördüğü Hareketler
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Örn. Çömelme yasak, ağırlık kaldırma yasak..."
                    value={form.doctorRestrictions}
                    onChange={(e) => updateForm({ doctorRestrictions: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#F2CFC9] bg-[#FDF8F7] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#3B665B] mb-1.5">
                    Doktorun Özellikle Önerdiği Aktiviteler
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Örn. Yüzme, yürüyüş, klinik pilates..."
                    value={form.doctorRecommendedActivities}
                    onChange={(e) => updateForm({ doctorRecommendedActivities: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDE7E2] bg-[#F3F7F5] text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 4: TIBBİ GEÇMİŞ, KIRMIZI BAYRAKLAR & ÖZEL ================= */}
        {step === 4 && (
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 sm:p-8 space-y-6 shadow-sm">
            <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">
              Tıbbi Geçmiş, Aile Öyküsü &amp; Güvenlik Taraması
            </h2>

            {/* Red Flags */}
            <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-2xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-[#9E3223] font-bold text-sm">
                  <AlertTriangle className="w-4 h-4" />
                  Önemli Güvenlik Belirtileri (Varsa İşaretleyiniz, Yoksa Alt Kutuyu Onaylayınız){' '}
                  <span className="text-[#D14334]">*</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {[
                    { key: 'geceAgrisi', label: 'Gece uykudan uyandıran şiddetli ağrı' },
                    { key: 'uyusmaKarincalanma', label: 'Kol, el, bacak veya ayakta uyuşma/karıncalanma' },
                    { key: 'gucKaybi', label: 'Ani güç kaybı, elden eşya düşürme veya ayak takılması' },
                    { key: 'idrarDiskiKontrolKaybi', label: 'İdrar / dışkı kontrolünde yeni başlayan bozulma' },
                    { key: 'dengeKaybiBasDonmesi', label: 'Sık baş dönmesi veya denge kaybı' },
                    { key: 'travmaDusme', label: 'Yakın zamanda düşme, kaza veya darbe' },
                  ].map((rf) => {
                    const k = rf.key as keyof AnamnesisForm['redFlags'];
                    return (
                      <label key={rf.key} className="flex items-start gap-2.5 bg-white p-2.5 rounded-xl border border-[#F5D9D4] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.redFlags[k]}
                          onChange={(e) =>
                            updateForm({
                              redFlags: { ...form.redFlags, [k]: e.target.checked },
                              answered: {
                                ...(form.answered || {}),
                                redFlagsNone: e.target.checked ? false : form.answered?.redFlagsNone || false,
                              },
                            })
                          }
                          className="mt-0.5 accent-[#C94A38]"
                        />
                        <span className="text-[#4A2520]">{rf.label}</span>
                      </label>
                    );
                  })}
                </div>
                <label
                  className={`flex items-center gap-2.5 p-3 rounded-xl bg-white border text-xs font-bold text-[#25423B] cursor-pointer ${
                    missingKeys.redFlags ? 'border-[#D14334] ring-2 ring-[#D14334]/25' : 'border-[#DDE7E2]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(form.answered?.redFlagsNone)}
                    onChange={(e) =>
                      updateForm({
                        answered: { ...(form.answered || {}), redFlagsNone: e.target.checked },
                        redFlags: e.target.checked
                          ? {
                              geceAgrisi: false,
                              uyusmaKarincalanma: false,
                              gucKaybi: false,
                              idrarDiskiKontrolKaybi: false,
                              dengeKaybiBasDonmesi: false,
                              aciklanamayanKiloKaybi: false,
                              atesEnfeksiyon: false,
                              travmaDusme: false,
                            }
                          : form.redFlags,
                      })
                    }
                    className="w-4 h-4 accent-[#3B665B]"
                  />
                  Yukarıdaki önemli güvenlik belirtilerinin hiçbiri bende yok <span className="text-[#D14334]">*</span>
                </label>
            </div>

            {/* Chronic & Family */}
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#4A5551] mb-2">Kronik Hastalıklar</label>
                <div className="flex flex-wrap gap-2">
                  {CHRONIC_LIST.map((ch) => {
                    const active = form.chronicDiseases.includes(ch);
                    return (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => updateForm({ chronicDiseases: toggleArray(form.chronicDiseases, ch) })}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                          active
                            ? 'bg-[#3B665B] text-white border-[#3B665B]'
                            : 'bg-white text-[#4A5551] border-[#DDD6CC]'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Geçirilmiş Ameliyatlar</label>
                  <input
                    type="text"
                    placeholder="Yoksa 'Yok' yazınız"
                    value={form.pastSurgeries}
                    onChange={(e) => updateForm({ pastSurgeries: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Düzenli Kullanılan İlaçlar</label>
                  <input
                    type="text"
                    placeholder="İlaç adı ve varsa dozu"
                    value={form.medications}
                    onChange={(e) => updateForm({ medications: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Aile Öyküsü</label>
                  <input
                    type="text"
                    placeholder="Örn. Anne/babada fıtık, kireçlenme, romatizma, kalp..."
                    value={form.familyHistory}
                    onChange={(e) => updateForm({ familyHistory: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Daha Önce Fizyoterapi Aldınız mı?</label>
                  <input
                    type="text"
                    placeholder="Örn. 1 yıl önce 10 seans aldım..."
                    value={form.previousPhysio}
                    onChange={(e) => updateForm({ previousPhysio: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Conditional Pregnancy Section */}
            {form.focusAreas.includes('hamilelik') && (
              <div className="bg-[#FDF8F4] border border-[#EEDACA] rounded-2xl p-5 space-y-4">
                <div className="font-bold text-sm text-[#8A4F2B]">
                  Hamilelik / Doğum Sonrası Özel Değerlendirme
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#6E4429] mb-1">Durum</label>
                    <select
                      value={form.pregnancy.status}
                      onChange={(e) =>
                        updateForm({
                          pregnancy: {
                            ...form.pregnancy,
                            isApplicable: true,
                            status: e.target.value as AnamnesisForm['pregnancy']['status'],
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#E6CBB5] bg-white text-sm"
                    >
                      <option value="hamile">Hamileyim</option>
                      <option value="dogum_sonrasi">Doğum Sonrası</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#6E4429] mb-1">
                      {form.pregnancy.status === 'hamile' ? 'Kaçıncı Hafta?' : 'Doğumdan Bu Yana (Ay)'}
                    </label>
                    <input
                      type="number"
                      value={
                        form.pregnancy.status === 'hamile'
                          ? form.pregnancy.gestationalWeek || ''
                          : form.pregnancy.postpartumMonths || ''
                      }
                      onChange={(e) =>
                        updateForm({
                          pregnancy: {
                            ...form.pregnancy,
                            gestationalWeek:
                              form.pregnancy.status === 'hamile' ? Number(e.target.value) : undefined,
                            postpartumMonths:
                              form.pregnancy.status === 'dogum_sonrasi' ? Number(e.target.value) : undefined,
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#E6CBB5] bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#6E4429] mb-1">Kadın Doğum Hekimi Egzersiz Onayı</label>
                    <select
                      value={form.pregnancy.doctorApproval}
                      onChange={(e) =>
                        updateForm({
                          pregnancy: {
                            ...form.pregnancy,
                            doctorApproval: e.target.value as AnamnesisForm['pregnancy']['doctorApproval'],
                          },
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#E6CBB5] bg-white text-sm"
                    >
                      <option value="evet">Evet, onay verdi</option>
                      <option value="hayir">Hayır / Kısıtlı</option>
                      <option value="sorulmadi">Henüz sormadım</option>
                    </select>
                  </div>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-[#6E4429]">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.pregnancy.pelvicFloorSymptoms}
                      onChange={(e) =>
                        updateForm({ pregnancy: { ...form.pregnancy, pelvicFloorSymptoms: e.target.checked } })
                      }
                    />
                    İdrar kaçırma / pelvik taban şikayeti var
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.pregnancy.symphysisPubisPain}
                      onChange={(e) =>
                        updateForm({ pregnancy: { ...form.pregnancy, symphysisPubisPain: e.target.checked } })
                      }
                    />
                    Kasık / simfizis pubis ağrısı var
                  </label>
                </div>
              </div>
            )}

            {/* Exercise Equipment & Availability */}
            <div className="bg-[#FAF8F5] border border-[#E5E0D8] rounded-2xl p-5 space-y-3">
              <div className="font-bold text-sm text-[#1E2422]">Egzersiz Alışkanlığı &amp; Evdeki Ekipmanlar</div>
              <div className="flex flex-wrap gap-2">
                {EQUIPMENT_LIST.map((eq) => {
                  const active = form.fitness.availableEquipment.includes(eq);
                  return (
                    <button
                      key={eq}
                      type="button"
                      onClick={() =>
                        updateForm({
                          fitness: {
                            ...form.fitness,
                            availableEquipment: toggleArray(form.fitness.availableEquipment, eq),
                          },
                        })
                      }
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer ${
                        active
                          ? 'bg-[#3B665B] text-white border-[#3B665B]'
                          : 'bg-white text-[#4A5551] border-[#DDD6CC]'
                      }`}
                    >
                      {eq}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">Haftada Kaç Gün Ayırabilirsiniz?</label>
                  <input
                    type="number"
                    min={1}
                    max={7}
                    value={form.fitness.weeklyDaysAvailable}
                    onChange={(e) =>
                      updateForm({ fitness: { ...form.fitness, weeklyDaysAvailable: Number(e.target.value) } })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-[#DDD6CC] bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4A5551] mb-1">
                    Ana Hedefiniz Nedir? <span className="text-[#D14334]">*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Örn. Ağrısız yürüyüş, dik duruş, güçlenme..."
                    value={form.fitness.primaryGoal}
                    onChange={(e) => updateForm({ fitness: { ...form.fitness, primaryGoal: e.target.value } })}
                    className={`w-full px-3 py-2 rounded-xl border bg-white text-sm ${
                      missingKeys.primaryGoal ? 'border-[#D14334] ring-2 ring-[#D14334]/20' : 'border-[#DDD6CC]'
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= STEP 5: PAKETLER, KADINLARA ÖZEL EVDE HİZMETLER & ONAY ================= */}
        {step === 5 && (
          <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 sm:p-8 space-y-6 shadow-sm">
            {/* Online Packages */}
            {settings?.showPackagesInAnamnesis !== false && packages.length > 0 && (
              <div className="space-y-3">
                <div>
                  <h2 className="font-editorial text-2xl font-bold text-[#1E2422]">
                    Online Danışmanlık Paketlerimiz (İsteğe Bağlı)
                  </h2>
                  <p className="text-xs text-[#5C6763] mt-1">
                    Aktif ağrınız/tanınız yoksa <strong>Sağlıklı Yaşam &amp; Fitness</strong>; fıtık, ağrı veya ameliyat sonrası süreçteyseniz <strong>Online Fizyoterapi &amp; Rehab</strong> paketini seçebilirsiniz. Dilerseniz WhatsApp üzerinden Fzt. Hilal Kaleli’den detaylı bilgi alabilirsiniz.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {packages
                    .filter(
                      (p) =>
                        p.active &&
                        p.showInPatientForm &&
                        (p.category || 'online') === 'online' &&
                        (!p.onlyForFemale || form.gender === 'Kadin')
                    )
                    .map((pkg) => {
                      const selected = form.interestedPackageId === pkg.id;
                      const tr = inferPackageTracking(pkg);
                      const waText = `Merhaba Fzt. Hilal Kaleli, ben ${patient?.fullName || ''}. "${pkg.name}" (${pkg.price.toLocaleString('tr-TR')} ${pkg.currency}) hakkında detaylı bilgi almak istiyorum.`;
                      return (
                        <div
                          key={pkg.id}
                          onClick={() =>
                            updateForm({ interestedPackageId: selected ? undefined : pkg.id })
                          }
                          className={`rounded-2xl border p-4 transition-all cursor-pointer space-y-2 ${
                            selected
                              ? 'bg-[#EBF2EF] border-[#3B665B] ring-2 ring-[#3B665B]/20'
                              : 'bg-[#FAF8F5] border-[#E5E0D8] hover:border-[#3B665B]/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] font-bold uppercase text-[#3B665B]">
                                  {pkg.durationLabel}
                                </span>
                                {pkg.badge && (
                                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#2B5046] text-white">
                                    {pkg.badge}
                                  </span>
                                )}
                                {(tr.includesWeeklyTracking || tr.includesMonthlyTracking) && (
                                  <span
                                    className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                      tr.includesMonthlyTracking
                                        ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                                        : 'bg-[#EFF6FF] text-[#1D4ED8]'
                                    }`}
                                  >
                                    {tr.includesMonthlyTracking ? 'Aylık + Haftalık Takip' : 'Haftalık Takip'}
                                  </span>
                                )}
                              </div>
                              <div className="font-bold text-sm text-[#1E2422]">{pkg.name}</div>
                            </div>
                            <div className="font-editorial text-lg font-bold text-[#25423B] shrink-0">
                              {pkg.price.toLocaleString('tr-TR')} {pkg.currency}
                            </div>
                          </div>
                          <p className="text-[11px] font-semibold text-[#2E3834] leading-relaxed">{pkg.sessionsInfo}</p>
                          {pkg.description && (
                            <p className="text-[11px] text-[#5C6763] leading-relaxed">{pkg.description}</p>
                          )}
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[11px] font-bold text-[#3B665B]">
                              {selected ? '✓ Seçildi' : 'Seçmek için dokunun'}
                            </span>
                            <a
                              href={buildWhatsAppUrl(settings?.phone || '', waText)}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#25D366]/15 text-[#128C7E] text-[10px] font-bold hover:bg-[#25D366]/25"
                            >
                              <MessageCircle className="w-3 h-3" /> Detaylı Bilgi (WhatsApp)
                            </a>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* FEMALE-ONLY HOME PHYSIOTHERAPY & EXTRA SERVICES (Hidden for Erkek / Unspecified!) */}
            {form.gender === 'Kadin' && (
              <div className="rounded-3xl bg-gradient-to-br from-[#FDF8F4] to-[#FAF4EE] border border-[#E6CBB5] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#8A4F2B] text-white text-[10px] font-bold mb-1">
                      <Home className="w-3 h-3" /> Kadın Danışanlara Özel Evde Fizyoterapi Hizmetleri
                    </div>
                    <h3 className="font-editorial text-xl font-bold text-[#4A2E1B]">
                      Evde Manuel Terapi, TENS Elektroterapi &amp; Perküsif Masaj
                    </h3>
                    <p className="text-xs text-[#6E4429] mt-0.5">
                      Online takibinize ek olarak ev konforunda birebir Manuel Terapi, ağrı kesici TENS Elektroterapi ve profesyonel masaj tabancası ile miyofasyal gevşetme talep edebilirsiniz.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {packages
                    .filter(
                      (p) =>
                        p.active &&
                        p.showInPatientForm &&
                        p.category === 'evde_terapi'
                    )
                    .map((srv) => {
                      const reqList = form.requestedExtraServices || [];
                      const selected = reqList.includes(srv.id);
                      const waText = `Merhaba Fzt. Hilal Kaleli, ben ${patient?.fullName || ''}. Kadın danışanlara özel "${srv.name}" (${srv.price.toLocaleString('tr-TR')} ${srv.currency}) hizmeti hakkında detaylı bilgi ve randevu almak istiyorum.`;
                      return (
                        <div
                          key={srv.id}
                          onClick={() =>
                            updateForm({
                              requestedExtraServices: toggleArray(reqList, srv.id),
                            })
                          }
                          className={`rounded-2xl border p-4 transition-all cursor-pointer space-y-2 ${
                            selected
                              ? 'bg-white border-[#8A4F2B] ring-2 ring-[#8A4F2B]/20'
                              : 'bg-white/80 border-[#E6CBB5] hover:border-[#8A4F2B]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] font-bold uppercase text-[#8A4F2B]">
                                  {srv.durationLabel}
                                </span>
                                {srv.badge && (
                                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-[#FDF0E4] text-[#8A4F2B]">
                                    {srv.badge}
                                  </span>
                                )}
                              </div>
                              <div className="font-bold text-sm text-[#1E2422] mt-0.5">{srv.name}</div>
                            </div>
                            <div className="font-editorial text-lg font-bold text-[#8A4F2B] shrink-0">
                              {srv.price.toLocaleString('tr-TR')} {srv.currency}
                            </div>
                          </div>
                          <p className="text-[11px] text-[#5C6763] leading-relaxed">{srv.description}</p>
                          <div className="flex items-center justify-between pt-1 border-t border-[#F4EAE1]">
                            <span className="text-[11px] font-bold text-[#8A4F2B]">
                              {selected ? '✓ Talep Listesine Eklendi' : '+ Talep Et'}
                            </span>
                            <a
                              href={buildWhatsAppUrl(settings?.phone || '', waText)}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#25D366] hover:bg-[#1EB958] text-white text-[10px] font-bold"
                            >
                              <MessageCircle className="w-3 h-3" /> WhatsApp Bilgi Al
                            </a>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            <div>
              <h2 className="font-editorial text-2xl font-bold text-[#1E2422] flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#3B665B]" /> Ek Olarak Bildirmek İstedikleriniz
              </h2>
              <p className="text-sm text-[#5C6763] mt-1">
                Yukarıdaki sorular dışında Fzt. Hilal Kaleli’ye iletmek istediğiniz özel durumları, saat tercihlerinizi veya sorularınızı buraya yazabilirsiniz.
              </p>
            </div>

            <textarea
              rows={5}
              placeholder="Örn. İş yoğunluğum nedeniyle egzersizleri sadece akşamları yapabiliyorum, ayrıca sol bileğimde eski bir burkulma öyküm var..."
              value={form.additionalNotes}
              onChange={(e) => updateForm({ additionalNotes: e.target.value })}
              className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm"
            />

            <label className="flex items-start gap-3 p-4 rounded-2xl bg-[#F3F7F5] border border-[#DDE7E2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.consentAccepted}
                onChange={(e) => updateForm({ consentAccepted: e.target.checked })}
                className="mt-1 w-4 h-4 accent-[#3B665B]"
              />
              <span className="text-xs text-[#384742] leading-relaxed">
                Paylaştığım sağlık ve kişisel bilgilerimin doğru olduğunu; yalnızca <strong>{settings?.clinicianName || 'Fzt. Hilal Kaleli'}</strong> tarafından kişiye özel fizyoterapi/egzersiz değerlendirmesi hazırlanması amacıyla kullanılmasını onaylıyorum.
              </span>
            </label>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => goToStep(Math.max(1, step - 1))}
            className="inline-flex items-center gap-1.5 px-5 py-3 rounded-2xl bg-white border border-[#DDD6CC] text-sm font-semibold text-[#4A5551] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" /> Geri
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => goToStep(Math.min(5, step + 1))}
              className="inline-flex items-center gap-1.5 px-6 py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-semibold shadow-sm cursor-pointer"
            >
              Devam Et <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-bold shadow-md cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Gönderiliyor...' : 'Formu Fzt. Hilal Kaleli’ye Gönder'}
            </button>
          )}
        </div>
      </main>
      <PatientBottomNav token={patient.token} patient={patient} packages={packages} activeTab="anamnez" />
      <MediaPreviewModal item={previewMedia} onClose={() => setPreviewMedia(null)} />
    </div>
  );
};
