import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Dumbbell,
  FileText,
} from 'lucide-react';
import { Patient } from '../types/clinic';
import { findPatientByToken, formatDateTr } from '../lib/storage';
import { BrandLogo } from '../components/BrandLogo';

export const PublicPatientPortalPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (token) {
        setPatient(await findPatientByToken(token));
      }
      setLoading(false);
    })();
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-[#3B665B] font-medium">
        Danışan portalı yükleniyor...
      </div>
    );
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center max-w-md space-y-3">
          <div className="flex justify-center">
            <BrandLogo size="md" showText={false} />
          </div>
          <h1 className="font-editorial text-2xl font-bold">Danışan Bağlantısı Bulunamadı</h1>
          <p className="text-sm text-[#5C6763]">
            Lütfen Fzt. Hilal Kaleli ile iletişime geçerek size özel güncel bağlantınızı talep ediniz.
          </p>
        </div>
      </div>
    );
  }

  const hasAnamnesis = Boolean(patient.anamnesis);
  const activeProgram = patient.programs[0];

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-14">
      <header className="bg-gradient-to-r from-[#2B5046] to-[#1C352E] text-white px-5 py-7 shadow-sm">
        <div className="max-w-3xl mx-auto space-y-4">
          <BrandLogo size="md" light subtitle="Kişiye Özel Online Fizyoterapi Portalı" />
          <div className="pt-2 border-t border-white/15 flex flex-wrap items-end justify-between gap-2">
            <div>
              <div className="text-xs text-[#E7D3B0]">Hoş Geldiniz,</div>
              <h1 className="font-editorial text-3xl font-bold">{patient.fullName}</h1>
            </div>
            <span className="text-xs bg-white/15 px-3 py-1 rounded-full text-[#FAF8F5]">
              Tüm form ve egzersizleriniz tek yerde
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-5">
        {/* 3 Main Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link
            to={`/form/anamnez/${patient.token}`}
            className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EBF2EF] text-[#2B5046] flex items-center justify-center">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-base text-[#1E2422]">1. Anamnez &amp; MR Formu</h2>
                </div>
                <p className="text-xs text-[#5C6763] mt-1 leading-relaxed">
                  Sağlık geçmişinizi, ağrı haritanızı ve güncel MR/röntgen görsellerinizi doldurun veya güncelleyin.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-[#3B665B] pt-2 border-t border-[#F0ECE4]">
              <span className="inline-flex items-center gap-1">
                {hasAnamnesis ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#2E7D5B]" /> Dolduruldu (Güncelle)
                  </>
                ) : (
                  'Formu Doldur'
                )}
              </span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            to={`/program/${patient.token}`}
            className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#EBF2EF] text-[#2B5046] flex items-center justify-center">
                <Dumbbell className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-base text-[#1E2422]">2. Egzersiz Programım</h2>
                <p className="text-xs text-[#5C6763] mt-1 leading-relaxed">
                  {activeProgram
                    ? `${activeProgram.exercises.length} hareketlik animasyonlu programınız hazır.`
                    : 'Anamneziniz incelendikten sonra programınız burada açılacaktır.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-[#3B665B] pt-2 border-t border-[#F0ECE4]">
              <span>{activeProgram ? 'Programı Aç' : 'Bekleniyor'}</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>

          <Link
            to={`/form/takip/${patient.token}`}
            className="bg-white rounded-3xl border border-[#E5E0D8] hover:border-[#3B665B] p-6 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FDF8F4] text-[#8A4F2B] flex items-center justify-center">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-bold text-base text-[#1E2422]">3. Haftalık / Aylık Kontrol</h2>
                <p className="text-xs text-[#5C6763] mt-1 leading-relaxed">
                  Güncel ağrı skorunuzu, egzersiz uyumunuzu ve isterseniz gelişim fotoğrafınızı paylaşın.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs font-bold text-[#8A4F2B] pt-2 border-t border-[#F0ECE4]">
              <span>Kontrol Gönder ({patient.followUps.length})</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </Link>
        </div>

        {/* Clinician Evaluation Note for Patient (if written) */}
        {patient.clinicianReport && (
          <div className="bg-white rounded-3xl border border-[#DDE7E2] p-6 sm:p-7 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-[#2B5046]">
              <FileText className="w-5 h-5" />
              <h2 className="font-editorial text-2xl font-bold">
                Fzt. Hilal Kaleli’nin Değerlendirme Notu
              </h2>
            </div>
            <div className="text-sm text-[#2E3834] leading-relaxed whitespace-pre-line">
              {patient.clinicianReport}
            </div>
            <div className="text-[11px] text-[#6C7773] pt-2 border-t border-[#F0ECE4]">
              Son güncelleme: {formatDateTr(patient.lastClinicianTouchAt)}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
