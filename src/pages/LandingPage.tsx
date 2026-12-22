import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Copy,
  Dumbbell,
  HeartPulse,
  Home,
  Instagram,
  LogIn,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Video,
} from 'lucide-react';
import { ClinicalFocus, ClinicSettings, Patient, ServicePackage } from '../types/clinic';
import {
  appendActivity,
  generateId,
  generatePassword,
  generateToken,
  generateUsername,
  loadPackages,
  loadSettings,
  savePatient,
} from '../lib/storage';
import { triggerFreePushNotification } from '../lib/notifications';
import { BrandLogo } from '../components/BrandLogo';
import { PromoVideoShowcase } from '../components/PromoVideoShowcase';
import { SymptomQuizCard } from '../components/SymptomQuizCard';
import { inferPackageTracking } from '../components/PatientPackagesSection';

function getInstagramHandle(raw?: string): string {
  const clean = String(raw || 'fzt.hilalkaleli')
    .trim()
    .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
    .replace(/^@/, '')
    .replace(/\/.*$/, '');
  return clean || 'fzt.hilalkaleli';
}

function getInstagramDmUrl(raw?: string, prefillText?: string): string {
  const base = `https://ig.me/m/${getInstagramHandle(raw)}`;
  if (!prefillText) return base;
  return `${base}?text=${encodeURIComponent(prefillText)}`;
}

function getInstagramProfileUrl(raw?: string): string {
  return `https://www.instagram.com/${getInstagramHandle(raw)}/`;
}

const SPECIALTIES: {
  id: ClinicalFocus;
  title: string;
  badge: string;
  desc: string;
  bullets: string[];
  icon: React.ElementType;
}[] = [
  {
    id: 'ortopedik',
    title: 'Ortopedik Rehabilitasyon & MR Odaklı Takip',
    badge: 'Bel-Boyun Fıtığı • Diz • Omuz',
    desc: 'Güncel MR ve röntgen bulgularınız, hekim kısıtlarınız ve 41 bölgeli ağrı haritanız ışığında bilimsel yükleme protokolü.',
    bullets: [
      'Bel ve boyun fıtığında sinir koruyucu fazlı egzersiz',
      'Menisküs, ÖÇB ve patellofemoral diz rehabilitasyonu',
      'Omuz sıkışması ve rotator cuff stabilizasyonu',
    ],
    icon: Stethoscope,
  },
  {
    id: 'postur',
    title: 'Postür, Omurga & Skolyoz Desteği',
    badge: 'Kifoz • Boyun Düzleşmesi • Masa Başı',
    desc: 'Çekül ızgaralı Öncesi / Sonrası postür karşılaştırması ve günlük ergonomiye uyarlanmış kalıcı duruş düzeltme programı.',
    bullets: [
      'Baş öne duruşu ve sırt kamburluğu (kifoz) düzeltme',
      'Görsel postür analizi & haftalık takip',
      'Ofis ve masa başı ergonomik mikro-rutinler',
    ],
    icon: Activity,
  },
  {
    id: 'hamilelik',
    title: 'Hamilelik & Doğum Sonrası Fizyoterapi',
    badge: 'Trimester Güvenli • Pelvik Taban',
    desc: 'Kadın doğum hekiminizin onayıyla, gebelik haftanıza %100 uygun güvenli egzersiz, bel rahatlatma ve doğum sonrası toparlanma.',
    bullets: [
      'Trimester bazlı güvenli egzersiz filtresi',
      'Diastasis recti ve pelvik taban rehabilitasyonu',
      'Bel, sırt ve sakroiliak eklem ağrısı kontrolü',
    ],
    icon: HeartPulse,
  },
  {
    id: 'fitness',
    title: 'Fizyoterapist Eşliğinde Sağlıklı Yaşam',
    badge: 'Sakatsız Kuvvet • Ev & Salon',
    desc: 'Eklemlerinizi koruyarak kuvvetlenmek, esnekliğinizi artırmak ve sürdürülebilir form kazanmak için kişiselleştirilmiş koçluk.',
    bullets: [
      'Evde ekipmansız veya spor salonuna özel plan',
      'Canlı sesli & aynalı egzersiz stüdyosu',
      '30 günlük seri takvimi ve haftalık gelişim grafiği',
    ],
    icon: Dumbbell,
  },
];

const FAQ_ITEMS = [
  {
    q: 'Online fizyoterapi danışmanlığı nasıl işliyor, gerçekten etkili mi?',
    a: 'Süreç detaylı online anamnez, 41 bölgeli ağrı haritası ve varsa güncel MR/röntgen görüntülerinizin Fzt. Hilal Kaleli tarafından incelenmesiyle başlar. Size özel oluşturulan egzersiz portalında gerçek insan görselleri, sesli tempo koçu ve kamera ayna moduyla hareketleri birebir doğru formda uygularsınız. Haftalık kontrollerle programınız ağrınıza göre güncellenir.',
  },
  {
    q: 'MR veya röntgen sonuçlarımı nasıl paylaşacağım?',
    a: 'Kayıt sonrası size özel açılan danışan portalınızda MR ve röntgen fotoğraflarınızı veya raporlarınızı doğrudan telefonunuzdan güvenle yükleyebilirsiniz.',
  },
  {
    q: 'Evde Manuel Terapi, TENS Elektroterapi ve Perküsif Masaj kimler için geçerlidir?',
    a: 'Evde yüz yüze uygulanan Manuel Terapi, TENS Elektroterapi ve profesyonel masaj tabancası seanslarımız yalnızca kadın danışanlarımıza özel olarak planlanmaktadır. Erkek danışanlarımıza kapsamlı Online Fizyoterapi & Rehabilitasyon danışmanlığı sunuyoruz.',
  },
  {
    q: 'Ön talep oluşturduktan sonra süreç nasıl devam ediyor?',
    a: 'Talebiniz anında Fzt. Hilal Kaleli’nin klinik paneline düşer. Dilerseniz onay ekranındaki tek tıkla Instagram DM üzerinden de doğrudan yazabilirsiniz; değerlendirme sonrası size özel danışan giriş bilgileriniz iletilir.',
  },
];

export const LandingPage: React.FC = () => {
  const [settings, setSettings] = useState<ClinicSettings | null>(null);
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [showFemaleHomeTab, setShowFemaleHomeTab] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Public Lead / Pre-Assessment Form State
  const [fullName, setFullName] = useState('');
  const [instagramUser, setInstagramUser] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<'Kadin' | 'Erkek'>('Kadin');
  const [focus, setFocus] = useState<ClinicalFocus>('ortopedik');
  const [selectedPkgId, setSelectedPkgId] = useState<string>('');
  const [selectedHomeIds, setSelectedHomeIds] = useState<string[]>([]);
  const [complaint, setComplaint] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedInfo, setSubmittedInfo] = useState<{
    name: string;
    summaryMsg: string;
  } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    (async () => {
      const [s, p] = await Promise.all([loadSettings(), loadPackages()]);
      setSettings(s);
      setPackages(p);
    })();
  }, []);

  const onlinePackages = useMemo(
    () =>
      packages.filter(
        (p) => p.active && p.showInPatientForm !== false && (p.category || 'online') === 'online'
      ),
    [packages]
  );

  const femaleHomePackages = useMemo(
    () => packages.filter((p) => p.active && p.showInPatientForm !== false && p.category === 'evde_terapi'),
    [packages]
  );

  const igDmUrl = getInstagramDmUrl(settings?.instagram);
  const igProfileUrl = getInstagramProfileUrl(settings?.instagram);
  const igHandle = getInstagramHandle(settings?.instagram);

  const toggleHomeId = (id: string) => {
    setSelectedHomeIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectPackageAndScroll = (pkg: ServicePackage) => {
    if (pkg.category === 'evde_terapi') {
      setGender('Kadin');
      if (!selectedHomeIds.includes(pkg.id)) {
        setSelectedHomeIds((prev) => [...prev, pkg.id]);
      }
    } else {
      setSelectedPkgId(pkg.id);
    }
    document.getElementById('on-talep')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const digitsOnly = phone.replace(/\D/g, '');
    if (!fullName.trim() || !complaint.trim() || digitsOnly.length < 10) {
      alert('Lütfen geçerli bir telefon numarası giriniz (örn. 05XX XXX XX XX).');
      return;
    }
    setSubmitting(true);

    const now = new Date().toISOString();
    const chosenOnline = packages.find((p) => p.id === selectedPkgId);
    const chosenHomeNames =
      gender === 'Kadin'
        ? selectedHomeIds
            .map((id) => packages.find((p) => p.id === id)?.name)
            .filter(Boolean)
        : [];

    const noteParts = [
      `[Web Sitesi Ön Talebi]`,
      `Cinsiyet: ${gender === 'Kadin' ? 'Kadın' : 'Erkek'}`,
      instagramUser.trim() ? `Instagram: @${instagramUser.trim().replace(/^@/, '')}` : '',
      chosenOnline ? `İlgilenilen Online Paket: ${chosenOnline.name}` : '',
      chosenHomeNames.length > 0 ? `Evde Hizmet Talebi: ${chosenHomeNames.join(', ')}` : '',
      `Şikayet / Hedef: ${complaint.trim()}`,
    ].filter(Boolean);

    const newPatient: Patient = appendActivity(
      {
        id: generateId('pat'),
        token: generateToken(fullName),
        username: generateUsername(fullName),
        password: generatePassword(),
        fullName: fullName.trim(),
        phone: phone.trim(),
        email: instagramUser.trim() ? `@${instagramUser.trim().replace(/^@/, '')}` : '',
        focusAreas: [focus],
        status: 'beklemede',
        createdAt: now,
        lastPatientActivityAt: now,
        lastClinicianTouchAt: now,
        assignedPackageId: chosenOnline?.id,
        quickClinicianNote: noteParts.join('\n'),
        hasUnreadSubmission: true,
        followUps: [],
        programs: [],
        payments: [],
        activities: [],
      },
      'danisan',
      'Web sitesinden yeni ön değerlendirme talebi oluşturdu',
      `${chosenOnline ? chosenOnline.name + ' • ' : ''}${complaint.trim().slice(0, 90)}`
    );

    await savePatient(newPatient);
    const reqPkgSummary = [
      chosenOnline?.name,
      chosenHomeNames.length > 0 ? `Evde: ${chosenHomeNames.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join(' • ');
    triggerFreePushNotification(
      `🌟 Yeni Web Talebi: ${newPatient.fullName}`,
      `${gender === 'Kadin' ? 'Kadın' : 'Erkek'} • ${phone.trim()}${
        reqPkgSummary ? ` • ${reqPkgSummary}` : ''
      } • ${complaint.trim().slice(0, 80)}`,
      '/panel',
      'newLead'
    );

    const summaryMsg = `Merhaba Fzt. Hilal Kaleli, web sitenizden ön değerlendirme talebi oluşturdum.\nAd Soyad: ${fullName.trim()}\nAlan: ${
      SPECIALTIES.find((s) => s.id === focus)?.title || focus
    }${chosenOnline ? `\nPaket: ${chosenOnline.name}` : ''}${
      chosenHomeNames.length > 0 ? `\nEvde Hizmet: ${chosenHomeNames.join(', ')}` : ''
    }\nKısa Özet: ${complaint.trim()}`;

    setSubmittedInfo({ name: fullName.trim(), summaryMsg });
    setSubmitting(false);
  };

  const copySummaryAndOpenIg = () => {
    if (!submittedInfo) return;
    navigator.clipboard?.writeText(submittedInfo.summaryMsg).catch(() => {});
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 3000);
    window.open(getInstagramDmUrl(settings?.instagram, submittedInfo.summaryMsg), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1E2422] selection:bg-[#3B665B]/20 pb-20 md:pb-0">
      {/* ================= STICKY BOUTIQUE HEADER ================= */}
      <header className="sticky top-0 z-40 bg-[#FAF8F5]/90 backdrop-blur-md border-b border-[#EAE5DC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between gap-3">
          <a href="#top" className="shrink-0">
            <BrandLogo size="sm" subtitle="Fizyoterapi & Online Danışmanlık" />
          </a>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#4A5551]">
            <a href="#tanitim-filmi" className="hover:text-[#2B5046] transition-colors">
              Tanıtım Filmi
            </a>
            <a href="#uzmanlik" className="hover:text-[#2B5046] transition-colors">
              Uzmanlık Alanları
            </a>
            <a href="#nasil-calisir" className="hover:text-[#2B5046] transition-colors">
              Nasıl Çalışır?
            </a>
            <a href="#paketler" className="hover:text-[#2B5046] transition-colors">
              Hizmetler &amp; Paketler
            </a>
            <a href="#on-talep" className="hover:text-[#2B5046] transition-colors">
              Ön Talep Oluştur
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={igDmUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-gradient-to-r from-[#833AB4] via-[#C13584] to-[#E1306C] text-white text-xs font-bold shadow-xs hover:opacity-95 transition-opacity"
            >
              <Instagram className="w-3.5 h-3.5" /> Instagram DM
            </a>
            <Link
              to="/giris"
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" /> Giriş Yap
            </Link>
          </div>
        </div>
      </header>

      {/* ================= HERO SECTION ================= */}
      <section id="top" className="relative overflow-hidden pt-10 sm:pt-16 pb-16 sm:pb-24 px-4 sm:px-6">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#3B665B]/8 blur-3xl" />
          <div className="absolute bottom-0 -left-24 w-80 h-80 rounded-full bg-[#C8A97E]/12 blur-3xl" />
        </div>

        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center relative">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#EBF2EF] border border-[#CFE0D9] text-[#25423B] text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-[#3B665B]" />
              Fizyoterapist Eşliğinde Bilimsel Online Rehabilitasyon &amp; Klinik Takip
            </div>

            <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl font-bold text-[#18221F] leading-[1.1] tracking-tight">
              Ağrısız Hareket, <span className="text-[#2B5046]">Bilimsel Takip</span> ve Size Özel Fizyoterapi.
            </h1>

            <p className="text-base sm:text-lg text-[#4A5551] leading-relaxed max-w-2xl">
              Bel-boyun fıtığı, diz/menisküs, omuz ağrıları, postür bozuklukları ve hamilelik döneminde;{' '}
              <strong>MR &amp; röntgen bulgularınıza özel</strong> hazırlanmış, canlı sesli ve aynalı egzersiz
              stüdyosuyla birebir fizyoterapi danışmanlığı.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <a
                href="#on-talep"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-sm font-bold shadow-md transition-all"
              >
                Ön Değerlendirme Talebi Oluştur <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#tanitim-filmi"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-[#EBF2EF] border border-[#CFE0D9] hover:border-[#2B5046] text-[#1C352E] text-sm font-bold shadow-xs transition-all"
              >
                <PlayCircle className="w-4 h-4 text-[#2B5046]" /> Tanıtım Filmini İzle
              </a>
              <a
                href={igDmUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white border border-[#DDD6CC] hover:border-[#C13584] text-[#1E2422] text-sm font-bold shadow-xs transition-all"
              >
                <Instagram className="w-4 h-4 text-[#C13584]" /> Instagram’dan Bilgi Al
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs font-semibold text-[#5C6763]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#2E7D5B]" /> Kişiye Özel MR &amp; Ağrı Haritası
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Video className="w-4 h-4 text-[#2E7D5B]" /> Canlı Sesli &amp; Aynalı Egzersiz Stüdyosu
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#2E7D5B]" /> Uluslararası Klinik Ölçek Takibi
              </span>
            </div>
          </div>

          {/* Right Clinical Showcase Card */}
          <div className="lg:col-span-5">
            <div className="bg-gradient-to-br from-[#1C352E] to-[#2B5046] text-white rounded-[2rem] p-6 sm:p-8 shadow-2xl border border-white/10 space-y-6">
              <div className="flex items-center justify-between">
                <BrandLogo size="md" light showText={true} subtitle="Klinik Danışan Portalı" />
              </div>

              <div className="space-y-3">
                <div className="text-xs uppercase tracking-widest text-[#E7D3B0] font-bold">
                  Danışanlarınıza Sunulan Dijital Klinik Deneyimi
                </div>
                {[
                  {
                    t: '41 Bölgeli İnteraktif Ağrı Haritası & MR Analizi',
                    d: 'Şikayet bölgeniz, MR güncelliği ve hekim kısıtlarınız tek dosyada.',
                  },
                  {
                    t: 'Canlı Rehberli "Birlikte Yap" Egzersiz Stüdyosu',
                    d: 'Gerçek insan görselleri, Türkçe sesli koç, nefes sayacı ve canlı ayna modu.',
                  },
                  {
                    t: 'Haftalık Kontrol, Postür İzgarası & 30 Günlük Seri',
                    d: 'Ağrı (VAS) düşüş grafiği, ODI/NDI/KOOS klinik skorları ve PDF rapor.',
                  },
                ].map((item, idx) => (
                  <div
                    key={idx}
                    className="bg-white/10 backdrop-blur-xs rounded-2xl p-3.5 border border-white/10 flex items-start gap-3"
                  >
                    <div className="w-6 h-6 rounded-full bg-[#C8A97E] text-[#14231F] font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">{item.t}</div>
                      <div className="text-[11px] text-[#D7E4E0] mt-0.5 leading-relaxed">{item.d}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 border-t border-white/15 flex items-center justify-between gap-2 text-xs">
                <span className="text-[#E7D3B0]">Mevcut danışan mısınız?</span>
                <Link
                  to="/giris"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#1C352E] font-bold hover:bg-[#FAF8F5]"
                >
                  Portala Giriş Yap <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= PROMO VIDEO SHOWCASE ================= */}
      <PromoVideoShowcase igDmUrl={igDmUrl} />

      {/* ================= SPECIALTIES ================= */}
      <section id="uzmanlik" className="py-16 px-4 sm:px-6 bg-white border-y border-[#EAE5DC]">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#3B665B]">
              Klinik Uzmanlık Alanlarımız
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#1E2422]">
              Her Vaka İçin Bilimsel, Güvenli ve Kişiye Özel Protokol
            </h2>
            <p className="text-sm text-[#5C6763]">
              Standart internet egzersizleri yerine; MR sonuçlarınıza, ağrı karakterinize ve yaşam tarzınıza göre
              planlanmış gerçek fizyoterapi yaklaşımı.
            </p>
          </div>

          {/* Interactive 20-Second Symptom & Program Finder */}
          <SymptomQuizCard
            onApplyRecommendation={(sel) => {
              setGender(sel.gender);
              setFocus(sel.focus);
              setComplaint(sel.complaintText);
              document.getElementById('on-talep')?.scrollIntoView({ behavior: 'smooth' });
            }}
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {SPECIALTIES.map((sp) => {
              const Icon = sp.icon;
              return (
                <div
                  key={sp.id}
                  className="rounded-3xl bg-[#FAF8F5] border border-[#E5E0D8] hover:border-[#3B665B]/50 p-6 space-y-4 transition-all"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-[#EBF2EF] text-[#2B5046] flex items-center justify-center shrink-0">
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-bold px-3 py-1 rounded-full bg-white border border-[#E5E0D8] text-[#3B665B]">
                      {sp.badge}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-editorial text-2xl font-bold text-[#1E2422]">{sp.title}</h3>
                    <p className="text-xs text-[#5C6763] mt-1.5 leading-relaxed">{sp.desc}</p>
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#2E3834]">
                    {sp.bullets.map((b, i) => (
                      <li key={i} className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#2E7D5B] shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================= HOW IT WORKS ================= */}
      <section id="nasil-calisir" className="py-16 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#3B665B]">
              4 Adımda İyileşme Yolculuğu
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#1E2422]">
              Online Fizyoterapi Sürecimiz Nasıl İşler?
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                step: '01',
                title: 'Ön Talep & Anamnez',
                desc: 'Aşağıdan ön talebinizi bırakın. Size özel açılan portalda 41 bölgeli ağrı haritanızı ve MR/röntgeninizi güvenle yükleyin.',
                icon: ClipboardList,
              },
              {
                step: '02',
                title: 'Klinik Değerlendirme',
                desc: 'Fzt. Hilal Kaleli tüm geçmişinizi, hekim kısıtlarınızı ve biyomekanik durumunuzu inceleyip yazılı değerlendirmenizi hazırlar.',
                icon: Stethoscope,
              },
              {
                step: '03',
                title: 'Canlı Rehberli Program',
                desc: 'Gerçek insan görselleri, Türkçe sesli koç, nefes sayacı ve kamera ayna moduyla egzersizlerinizi evinizde güvenle yapın.',
                icon: Video,
              },
              {
                step: '04',
                title: 'Haftalık Takip & Rapor',
                desc: 'Her hafta ağrı skorunuz, uyumunuz ve postür gelişiminiz takip edilir; programınız aşama aşama ilerletilir.',
                icon: Activity,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-editorial text-3xl font-bold text-[#C8A97E]">{item.step}</span>
                    <div className="w-10 h-10 rounded-xl bg-[#EBF2EF] text-[#2B5046] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>
                  <h3 className="font-bold text-base text-[#1E2422]">{item.title}</h3>
                  <p className="text-xs text-[#5C6763] leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================= SERVICES & PACKAGES ================= */}
      <section id="paketler" className="py-16 px-4 sm:px-6 bg-white border-y border-[#EAE5DC]">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <span className="text-xs font-bold uppercase tracking-widest text-[#3B665B]">
                Şeffaf Hizmet &amp; Paket Seçenekleri
              </span>
              <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#1E2422]">
                İhtiyacınıza Uygun Danışmanlık Paketleri
              </h2>
              <p className="text-sm text-[#5C6763]">
                Hangi paketin sizin vakanıza uygun olduğundan emin değilseniz ücretsiz ön talep formunu doldurun,
                birlikte karar verelim.
              </p>
            </div>

            {femaleHomePackages.length > 0 && (
              <div className="inline-flex p-1 rounded-2xl bg-[#FAF8F5] border border-[#E5E0D8] text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setShowFemaleHomeTab(false)}
                  className={`px-4 py-2 rounded-xl cursor-pointer transition-all ${
                    !showFemaleHomeTab ? 'bg-[#2B5046] text-white shadow-xs' : 'text-[#5C6763]'
                  }`}
                >
                  Online Danışmanlık ({onlinePackages.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowFemaleHomeTab(true)}
                  className={`px-4 py-2 rounded-xl cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                    showFemaleHomeTab ? 'bg-[#8A4F2B] text-white shadow-xs' : 'text-[#8A4F2B]'
                  }`}
                >
                  <Home className="w-3.5 h-3.5" /> Evde Terapi (Kadınlara Özel)
                </button>
              </div>
            )}
          </div>

          {!showFemaleHomeTab ? (
            <div className="space-y-5">
              {/* Quick Decision Guide: Healthy vs Rehab vs Posture */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-[#FAF8F5] border border-[#E5E0D8] rounded-3xl p-4 sm:p-5">
                <div className="md:col-span-3 text-[11px] font-bold uppercase tracking-wider text-[#2B5046]">
                  Hangi Paketi Seçmeliyim?
                </div>
                <div className="bg-white rounded-2xl border border-[#EAE5DC] p-3.5 space-y-1">
                  <div className="text-xs font-bold text-[#1E2422]">Sağlıklı Birey / Form &amp; Kuvvet</div>
                  <p className="text-[11px] text-[#5C6763] leading-relaxed">
                    Aktif ağrı veya doktor tanınız yoksa → <strong className="text-[#2B5046]">Fitness &amp; Sağlıklı Yaşam</strong>
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-[#EAE5DC] p-3.5 space-y-1">
                  <div className="text-xs font-bold text-[#1E2422]">Ağrı / Fıtık / Ameliyat Sonrası</div>
                  <p className="text-[11px] text-[#5C6763] leading-relaxed">
                    MR/rapor veya aktif şikayet varsa → <strong className="text-[#2B5046]">Online Fizyoterapi &amp; Rehab</strong>
                  </p>
                </div>
                <div className="bg-white rounded-2xl border border-[#EAE5DC] p-3.5 space-y-1">
                  <div className="text-xs font-bold text-[#1E2422]">Duruş &amp; Uzun Dönem</div>
                  <p className="text-[11px] text-[#5C6763] leading-relaxed">
                    Kifoz, skolyoz veya kalıcı omurga sağlığı için → <strong className="text-[#2B5046]">8 Haftalık / 3 Aylık Paketler</strong>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {onlinePackages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="rounded-3xl bg-[#FAF8F5] border border-[#E5E0D8] hover:border-[#3B665B] p-6 flex flex-col justify-between gap-5 transition-all"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase text-[#3B665B]">
                          {pkg.durationLabel}
                        </span>
                        {pkg.badge && (
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#2B5046] text-white shrink-0">
                            {pkg.badge}
                          </span>
                        )}
                      </div>
                      <h3 className="font-editorial text-2xl font-bold text-[#1E2422]">{pkg.name}</h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(() => {
                          const tr = inferPackageTracking(pkg);
                          if (!tr.includesWeeklyTracking && !tr.includesMonthlyTracking) return null;
                          return (
                            <span
                              className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                                tr.includesMonthlyTracking
                                  ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                                  : 'bg-[#EFF6FF] text-[#1D4ED8]'
                              }`}
                            >
                              {tr.includesMonthlyTracking ? 'Aylık + Haftalık Takip' : 'Haftalık Takip'}
                            </span>
                          );
                        })()}
                        {pkg.onlyForFemale && (
                          <span className="inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#FDF0E4] text-[#8A4F2B]">
                            Kadınlara Özel
                          </span>
                        )}
                      </div>
                    <div className="font-editorial text-3xl font-bold text-[#2B5046]">
                      {pkg.price.toLocaleString('tr-TR')}{' '}
                      <span className="text-base font-sans font-semibold text-[#5C6763]">{pkg.currency}</span>
                    </div>
                    <p className="text-xs font-semibold text-[#2E3834]">{pkg.sessionsInfo}</p>
                    <p className="text-xs text-[#5C6763] leading-relaxed">{pkg.description}</p>
                  </div>

                  <div className="flex flex-col gap-2 pt-3 border-t border-[#EAE5DC]">
                    <button
                      type="button"
                      onClick={() => handleSelectPackageAndScroll(pkg)}
                      className="w-full py-2.5 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer"
                    >
                      Bu Paket İçin Talep Oluştur
                    </button>
                    <a
                      href={getInstagramDmUrl(
                        settings?.instagram,
                        `Merhaba Fzt. Hilal Kaleli, "${pkg.name}" (${pkg.price.toLocaleString('tr-TR')} ${pkg.currency}) paketi hakkında bilgi almak istiyorum.`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2 rounded-xl bg-white border border-[#DDD6CC] hover:border-[#C13584] text-[#4A5551] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <Instagram className="w-3.5 h-3.5 text-[#C13584]" /> Instagram’dan Bilgi Al
                    </a>
                  </div>
                </div>
              ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FDF8F4] border border-[#E6CBB5] p-4 space-y-2 text-xs text-[#6E4429]">
                <div>
                  <strong>Yalnızca Kadın Danışanlarımıza Özel:</strong> Ev konforunda birebir fizyoterapist desteği.
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div className="bg-white/80 border border-[#EEDACA] rounded-xl px-3 py-2 text-[11px]">
                    <strong className="text-[#8A4F2B]">Sadece Cihaz Terapisi:</strong> TENS Elektroterapi + Perküsif Masaj{' '}
                    <em>(Manuel Terapi Hariç)</em>
                  </div>
                  <div className="bg-white/80 border border-[#EEDACA] rounded-xl px-3 py-2 text-[11px]">
                    <strong className="text-[#8A4F2B]">Kombine Tedavi:</strong> Birebir Manuel Terapi + TENS Elektroterapi + Perküsif Masaj
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {femaleHomePackages.map((srv) => (
                  <div
                    key={srv.id}
                    className="rounded-3xl bg-[#FDF8F4] border border-[#E6CBB5] p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase text-[#8A4F2B]">
                          {srv.durationLabel}
                        </span>
                        {srv.badge && (
                          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#8A4F2B] text-white">
                            {srv.badge}
                          </span>
                        )}
                      </div>
                      <h3 className="font-editorial text-xl font-bold text-[#1E2422]">{srv.name}</h3>
                      {(() => {
                        const tr = inferPackageTracking(srv);
                        if (!tr.includesWeeklyTracking && !tr.includesMonthlyTracking) return null;
                        return (
                          <span
                            className={`inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                              tr.includesMonthlyTracking
                                ? 'bg-[#EBF7F0] text-[#1C5C3A]'
                                : 'bg-[#EFF6FF] text-[#1D4ED8]'
                            }`}
                          >
                            {tr.includesMonthlyTracking ? 'Aylık + Haftalık Takip' : 'Haftalık Takip'}
                          </span>
                        );
                      })()}
                      <div className="font-editorial text-3xl font-bold text-[#8A4F2B]">
                        {srv.price.toLocaleString('tr-TR')}{' '}
                        <span className="text-base font-sans font-semibold text-[#6E4429]">{srv.currency}</span>
                      </div>
                      <p className="text-xs font-semibold text-[#4A2E1B]">{srv.sessionsInfo}</p>
                      <p className="text-xs text-[#6E4429] leading-relaxed">{srv.description}</p>
                    </div>
                    <div className="flex flex-col gap-2 pt-3 border-t border-[#EEDACA]">
                      <button
                        type="button"
                        onClick={() => handleSelectPackageAndScroll(srv)}
                        className="w-full py-2.5 rounded-xl bg-[#8A4F2B] hover:bg-[#6E3D20] text-white text-xs font-bold cursor-pointer"
                      >
                        Bu Hizmeti Talep Et
                      </button>
                      <a
                        href={getInstagramDmUrl(
                          settings?.instagram,
                          `Merhaba Fzt. Hilal Kaleli, kadın danışanlara özel "${srv.name}" (${srv.price.toLocaleString('tr-TR')} ${srv.currency}) hizmeti hakkında bilgi almak istiyorum.`
                        )}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full py-2 rounded-xl bg-white border border-[#E6CBB5] text-[#6E4429] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                      >
                        <Instagram className="w-3.5 h-3.5 text-[#C13584]" /> Instagram’dan Bilgi Al
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ================= PRE-ASSESSMENT REQUEST FORM + INSTAGRAM DM ================= */}
      <section id="on-talep" className="py-16 px-4 sm:px-6">
        <div className="max-w-3xl mx-auto">
          <div className="bg-white rounded-[2rem] border border-[#E5E0D8] p-6 sm:p-10 shadow-lg space-y-6">
            <div className="text-center space-y-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF2EF] text-[#25423B] text-xs font-bold">
                <Sparkles className="w-3.5 h-3.5" /> Ücretsiz Ön Değerlendirme &amp; İletişim Talebi
              </span>
              <h2 className="font-editorial text-3xl sm:text-4xl font-bold text-[#1E2422]">
                Size Özel Programınız İçin İlk Adımı Atın
              </h2>
              <p className="text-xs sm:text-sm text-[#5C6763] max-w-xl mx-auto">
                Formu doldurduğunuzda talebiniz anında <strong>Fzt. Hilal Kaleli</strong>’nin klinik paneline düşer.
                Ayrıca tek tıkla <strong>Instagram DM (@{igHandle})</strong> üzerinden doğrudan iletişime geçebilirsiniz.
              </p>
            </div>

            {submittedInfo ? (
              <div className="bg-[#F3F7F5] border border-[#CFE0D9] rounded-3xl p-6 sm:p-8 text-center space-y-5">
                <div className="w-14 h-14 rounded-full bg-[#2B5046] text-white flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-editorial text-2xl font-bold text-[#1C352E]">
                    Talebiniz Alındı, {submittedInfo.name}!
                  </h3>
                  <p className="text-xs sm:text-sm text-[#4A5551] mt-1">
                    Ön değerlendirme talebiniz Fzt. Hilal Kaleli’ye güvenle iletildi. Hemen dönüş almak için
                    aşağıdaki butonla özet mesajınızı kopyalayıp <strong>Instagram DM</strong>’den yapıştırabilirsiniz.
                  </p>
                </div>

                <div className="bg-white rounded-2xl border border-[#DDE7E2] p-4 text-left text-xs text-[#2E3834] whitespace-pre-line">
                  {submittedInfo.summaryMsg}
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={copySummaryAndOpenIg}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#833AB4] via-[#C13584] to-[#E1306C] text-white text-sm font-bold shadow-md cursor-pointer"
                  >
                    <Instagram className="w-4 h-4" />
                    {copiedMsg ? 'Instagram DM Hazır Mesajla Açılıyor...' : 'Instagram DM ile Tek Tıkla Gönder'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(submittedInfo.summaryMsg).catch(() => {});
                      setCopiedMsg(true);
                      setTimeout(() => setCopiedMsg(false), 2500);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-3.5 rounded-2xl bg-white border border-[#DDD6CC] text-xs font-bold text-[#1E2422] cursor-pointer"
                  >
                    {copiedMsg ? <Check className="w-4 h-4 text-[#2E7D5B]" /> : <Copy className="w-4 h-4" />}
                    {copiedMsg ? 'Kopyalandı' : 'Sadece Kopyala'}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitLead} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#4A5551] mb-1.5">Adınız Soyadınız *</label>
                    <input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Örn. Zeynep Arslan"
                      className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#4A5551] mb-1.5">
                      Instagram Kullanıcı Adınız (Önerilen)
                    </label>
                    <input
                      value={instagramUser}
                      onChange={(e) => setInstagramUser(e.target.value)}
                      placeholder="@kullaniciadiniz"
                      className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#4A5551] mb-1.5">
                      Telefon Numaranız (WhatsApp) *
                    </label>
                    <input
                      required
                      type="tel"
                      minLength={10}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="05XX XXX XX XX"
                      className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#4A5551] mb-1.5">Cinsiyet *</label>
                    <select
                      value={gender}
                      onChange={(e) => {
                        const next = e.target.value as 'Kadin' | 'Erkek';
                        setGender(next);
                        if (next === 'Erkek') {
                          setSelectedHomeIds([]);
                          if (focus === 'hamilelik') setFocus('ortopedik');
                          const chosen = onlinePackages.find((p) => p.id === selectedPkgId);
                          if (chosen?.onlyForFemale) setSelectedPkgId('');
                        }
                      }}
                      className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                    >
                      <option value="Kadin">Kadın</option>
                      <option value="Erkek">Erkek</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#4A5551] mb-1.5">Ana Destek Alanı</label>
                    <select
                      value={focus}
                      onChange={(e) => setFocus(e.target.value as ClinicalFocus)}
                      className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                    >
                      <option value="ortopedik">Ortopedik Ağrı / Fıtık / Diz / Omuz</option>
                      <option value="postur">Postür / Skolyoz / Kifoz</option>
                      {gender === 'Kadin' && <option value="hamilelik">Hamilelik / Doğum Sonrası</option>}
                      <option value="fitness">Sağlıklı Yaşam &amp; Fitness</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#4A5551] mb-1.5">
                    İlgilendiğiniz Online Paket (İsteğe Bağlı)
                  </label>
                  <select
                    value={selectedPkgId}
                    onChange={(e) => setSelectedPkgId(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
                  >
                    <option value="">Henüz kararsızım — Fzt. Hilal Kaleli önersin</option>
                    {onlinePackages
                      .filter((p) => !p.onlyForFemale || gender === 'Kadin')
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.price.toLocaleString('tr-TR')} {p.currency})
                        </option>
                      ))}
                  </select>
                </div>

                {/* Gender-Filtered Female-Only Home Services inside Lead Form */}
                {gender === 'Kadin' && femaleHomePackages.length > 0 && (
                  <div className="rounded-2xl bg-[#FDF8F4] border border-[#E6CBB5] p-4 space-y-2.5">
                    <div className="text-xs font-bold text-[#8A4F2B] flex items-center gap-1.5">
                      <Home className="w-3.5 h-3.5" /> Evde Terapi Ek Hizmetleri (Kadın Danışanlara Özel — İsteğe Bağlı)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {femaleHomePackages.map((srv) => {
                        const active = selectedHomeIds.includes(srv.id);
                        return (
                          <button
                            key={srv.id}
                            type="button"
                            onClick={() => toggleHomeId(srv.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                              active
                                ? 'bg-[#8A4F2B] text-white border-[#8A4F2B]'
                                : 'bg-white text-[#6E4429] border-[#E6CBB5]'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            {srv.name} ({srv.price.toLocaleString('tr-TR')} {srv.currency})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-[#4A5551] mb-1.5">
                    Şikayetinizi veya Hedefinizi Kısaca Yazın *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={complaint}
                    onChange={(e) => setComplaint(e.target.value)}
                    placeholder="Örn. 6 aydır bel fıtığı kaynaklı ağrım var, güncel MR sonucum mevcut. Evde güvenli egzersizle toparlanmak istiyorum..."
                    className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-sm"
                  />
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 py-3.5 px-6 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white font-bold text-sm shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? 'Gönderiliyor...' : 'Ön Talebimi Fzt. Hilal Kaleli’ye Gönder'}
                  </button>
                  <a
                    href={igDmUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-2 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#833AB4] via-[#C13584] to-[#E1306C] text-white font-bold text-sm shadow-sm"
                  >
                    <Instagram className="w-4 h-4" /> Doğrudan Instagram DM
                  </a>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* ================= MEET THE SPECIALIST & ANONYMIZED CASE OUTCOMES ================= */}
      <section className="py-16 px-4 sm:px-6 bg-white border-t border-[#EAE5DC]">
        <div className="max-w-6xl mx-auto space-y-12">
          {/* Clinical Authority Bio */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center bg-[#FAF8F5] rounded-[2rem] border border-[#E5E0D8] p-6 sm:p-10">
            <div className="lg:col-span-4 flex flex-col items-center text-center space-y-3">
              <div className="w-28 h-28 rounded-full bg-gradient-to-br from-[#2B5046] to-[#1C352E] p-1 shadow-lg flex items-center justify-center">
                <BrandLogo size="lg" light showText={false} />
              </div>
              <div>
                <h3 className="font-editorial text-2xl font-bold text-[#1E2422]">
                  {settings?.clinicianName || 'Fzt. Hilal Kaleli'}
                </h3>
                <p className="text-xs font-semibold text-[#3B665B]">
                  Fizyoterapist &amp; Klinik Egzersiz Danışmanı
                </p>
              </div>
            </div>
            <div className="lg:col-span-8 space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-[#3B665B]">
                Klinik Yaklaşımımız &amp; Neden Birebir Fizyoterapi?
              </span>
              <h2 className="font-editorial text-3xl font-bold text-[#1E2422]">
                Ezber Hareketler Değil, Bilimsel ve Takip Edilen İyileşme
              </h2>
              <p className="text-sm text-[#4A5551] leading-relaxed">
                Her bel fıtığı, menisküs veya postür vakası kişiye özeldir. Online danışmanlık sistemimizde
                yalnızca egzersiz listesi gönderip bırakmıyoruz; MR ve röntgen bulgularınızı inceliyor,
                uluslararası geçerliliğe sahip <strong>Oswestry (ODI), Boyun (NDI), Diz (KOOS)</strong> klinik
                ölçekleriyle ilerlemenizi sayısal olarak takip ediyor ve canlı rehberli stüdyo ile hareketleri
                doğru formda yapmanızı sağlıyoruz.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-white rounded-2xl border border-[#EAE5DC] p-3.5">
                  <div className="font-bold text-[#2B5046]">%100 Birebir Değerlendirme</div>
                  <div className="text-[#5C6763] mt-0.5">Her danışanın dosyası ve MR’ı bizzat incelenir.</div>
                </div>
                <div className="bg-white rounded-2xl border border-[#EAE5DC] p-3.5">
                  <div className="font-bold text-[#2B5046]">Gerçek İnsan Görselleri</div>
                  <div className="text-[#5C6763] mt-0.5">Sesli koç ve canlı ayna ile sıfır hata riski.</div>
                </div>
                <div className="bg-white rounded-2xl border border-[#EAE5DC] p-3.5">
                  <div className="font-bold text-[#2B5046]">Şeffaf İlerleme Takibi</div>
                  <div className="text-[#5C6763] mt-0.5">Haftalık ağrı grafiği &amp; A4 klinik PDF rapor.</div>
                </div>
              </div>
            </div>
          </div>

          {/* Anonymized Clinical Case Journeys */}
          <div className="space-y-6">
            <div className="text-center max-w-2xl mx-auto space-y-1.5">
              <span className="text-xs font-bold uppercase tracking-widest text-[#3B665B]">
                Örnek Takip Süreçlerimiz
              </span>
              <h2 className="font-editorial text-3xl font-bold text-[#1E2422]">
                Sistemli Takiple Elde Edilen Klinik Sonuçlar
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  tag: 'Bel Fıtığı (L4–L5) • 6 Hafta',
                  metric: 'Ağrı Skoru: 8/10 → 2/10',
                  quote:
                    'İlk 2 hafta sinir koruyucu ve izometrik aktivasyonla gece ağrısı kontrol altına alındı; 6. haftada günlük uzun yürüyüşlere ağrısız dönüldü.',
                },
                {
                  tag: 'Sağ Diz Menisküs Grade 2 • 4 Hafta',
                  metric: 'Merdiven Ağrısı: 7/10 → 1/10',
                  quote:
                    'Derin çömelme kısıtı korunarak kalça ve kuadriseps stabilizasyonu uygulandı; canlı ayna modu sayesinde ev ortamında tam form sağlandı.',
                },
                {
                  tag: 'Hamilelik 24. Hafta • Bel & Postür',
                  metric: 'Uyku & Günlük Konfor +%85',
                  quote:
                    'Hekim onaylı trimester güvenli protokol ve pelvik taban nefes egzersizleriyle bel ve sakroiliak yüklenme belirgin şekilde azaldı.',
                },
              ].map((c, idx) => (
                <div
                  key={idx}
                  className="rounded-3xl bg-[#FAF8F5] border border-[#E5E0D8] p-5 space-y-3"
                >
                  <span className="inline-block text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-[#EBF2EF] text-[#25423B]">
                    {c.tag}
                  </span>
                  <div className="font-editorial text-xl font-bold text-[#2B5046]">{c.metric}</div>
                  <p className="text-xs text-[#4A5551] leading-relaxed">{c.quote}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================= FAQ ================= */}
      <section className="py-14 px-4 sm:px-6 bg-white border-t border-[#EAE5DC]">
        <div className="max-w-3xl mx-auto space-y-6">
          <h2 className="font-editorial text-3xl font-bold text-center text-[#1E2422]">
            Sıkça Sorulan Sorular
          </h2>
          <div className="space-y-3">
            {FAQ_ITEMS.map((f, idx) => {
              const open = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#E5E0D8] bg-[#FAF8F5] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 font-bold text-sm text-[#1E2422] cursor-pointer"
                  >
                    <span>{f.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#3B665B] shrink-0 transition-transform ${
                        open ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {open && (
                    <div className="px-5 pb-4 text-xs text-[#4A5551] leading-relaxed border-t border-[#EAE5DC] pt-3">
                      {f.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================= FOOTER ================= */}
      <footer className="bg-[#182B25] text-[#DCE7E3] py-10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandLogo size="sm" light subtitle="Ortopedik Rehabilitasyon • Postür • Hamilelik • Sağlıklı Yaşam" />
            <p className="text-[11px] text-[#9FB4AD] max-w-md">
              Bu platformda sunulan içerikler kişiye özel fizyoterapi ve egzersiz danışmanlığı kapsamındadır. Acil
              tıbbi durumlarda hekiminize başvurunuz.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            <a
              href={igProfileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <Instagram className="w-4 h-4" /> @{igHandle}
            </a>
            <Link
              to="/giris"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C8A97E] text-[#14231F] hover:bg-[#D7BA92]"
            >
              <LogIn className="w-4 h-4" /> Danışan / Uzman Girişi
            </Link>
          </div>
        </div>
      </footer>
      {/* Sticky Mobile Conversion Bar (Phone only) */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E5E0D8] px-3 py-2.5 flex items-center gap-2 shadow-lg">
        <a
          href="#on-talep"
          className="flex-1 py-2.5 px-3 rounded-xl bg-[#2B5046] text-white text-xs font-bold text-center"
        >
          Ücretsiz Ön Talep
        </a>
        <a
          href={igDmUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#833AB4] via-[#C13584] to-[#E1306C] text-white text-xs font-bold shrink-0"
        >
          <Instagram className="w-3.5 h-3.5" /> Instagram DM
        </a>
      </div>
    </div>
  );
};
