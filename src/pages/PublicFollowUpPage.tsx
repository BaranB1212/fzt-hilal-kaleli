import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Trash2, Upload } from 'lucide-react';
import { FollowUpEntry, Patient, UploadedImage } from '../types/clinic';
import {
  appendActivity,
  compressImageFile,
  findPatientByToken,
  generateId,
  savePatient,
} from '../lib/storage';
import { BrandLogo } from '../components/BrandLogo';
import { PatientBottomNav } from '../components/PatientBottomNav';
import { triggerFreePushNotification } from '../lib/notifications';

export const PublicFollowUpPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [type, setType] = useState<'haftalik' | 'aylik'>('haftalik');
  const [vasPain, setVasPain] = useState(3);
  const [adherence, setAdherence] = useState(85);
  const [energy, setEnergy] = useState(4);
  const [difficultExercises, setDifficultExercises] = useState('');
  const [patientFeedback, setPatientFeedback] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [photos, setPhotos] = useState<UploadedImage[]>([]);

  useEffect(() => {
    (async () => {
      if (token) {
        const p = await findPatientByToken(token);
        setPatient(p);
      }
      setLoading(false);
    })();
  }, [token]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    const added: UploadedImage[] = [];
    for (const f of Array.from(files)) {
      const dataUrl = await compressImageFile(f);
      added.push({
        id: generateId('img'),
        name: f.name,
        type: 'postur',
        dataUrl,
        uploadedAt: new Date().toISOString(),
      });
    }
    setPhotos((prev) => [...prev, ...added]);
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient) return;
    const entry: FollowUpEntry = {
      id: generateId('fu'),
      patientId: patient.id,
      type,
      date: new Date().toISOString(),
      submittedBy: 'danisan',
      vasPainCurrent: vasPain,
      adherencePercent: adherence,
      energyLevel: energy,
      difficultExercises,
      patientFeedback,
      clinicianEvaluation: '',
      measurements: weightKg ? { weightKg: Number(weightKg) } : undefined,
      photos,
    };
    const next = appendActivity(
      { ...patient, hasUnreadSubmission: true, followUps: [...patient.followUps, entry] },
      'danisan',
      type === 'aylik' ? 'Aylık değerlendirme formunu gönderdi' : 'Haftalık kontrol formunu gönderdi',
      `Ağrı: ${vasPain}/10 • Uyum: %${adherence}`
    );
    await savePatient(next);
    triggerFreePushNotification(
      `Yeni ${type === 'aylik' ? 'Aylık' : 'Haftalık'} Kontrol: ${patient.fullName}`,
      `Güncel Ağrı: ${vasPain}/10 • Uyum: %${adherence}${patientFeedback ? ' • Not: ' + patientFeedback.slice(0, 80) : ''}`
    );
    setSubmitted(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-[#3B665B]">Yükleniyor...</div>;
  }

  if (!patient) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center max-w-md space-y-4">
          <h1 className="font-editorial text-2xl font-bold">Takip Linki Bulunamadı</h1>
          <p className="text-sm text-[#5C6763]">Lütfen Fzt. Hilal Kaleli’den güncel link talep ediniz.</p>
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
        <div className="bg-white rounded-3xl p-8 border border-[#DDE7E2] text-center max-w-md w-full space-y-4 shadow-sm">
          <CheckCircle2 className="w-12 h-12 text-[#3B665B] mx-auto" />
          <h1 className="font-editorial text-2xl font-bold">Kontrolünüz Alındı!</h1>
          <p className="text-sm text-[#4A5551]">
            Geri bildiriminiz Fzt. Hilal Kaleli’ye iletildi. Programınız gerekirse bu yanıtlara göre güncellenecektir.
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
                setDifficultExercises('');
                setPatientFeedback('');
                setPhotos([]);
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] hover:bg-[#F3F0EA] text-[#4A5551] text-xs font-bold cursor-pointer"
            >
              Yeni Kontrol Gönder
            </button>
          </div>
        </div>
        <PatientBottomNav token={patient.token} patient={patient} activeTab="takip" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-28 md:pb-16 overflow-x-hidden">
      <header className="bg-[#3B665B] text-white px-4 sm:px-5 py-4 sm:py-5">
        <div className="max-w-2xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <Link to={`/danisan/${patient.token}`} className="inline-flex items-center">
            <BrandLogo size="sm" light subtitle="Danışan Gelişim & Kontrol Formu" />
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-xs font-semibold text-[#E8DFD1]">{patient.fullName}</span>
            <Link
              to={`/danisan/${patient.token}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Portalıma Dön
            </Link>
          </div>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="max-w-2xl mx-auto px-4 pt-6 space-y-5">
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-5 shadow-sm">
          <div className="flex gap-2">
            {(['haftalik', 'aylik'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                  type === t
                    ? 'bg-[#3B665B] text-white border-[#3B665B]'
                    : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC]'
                }`}
              >
                {t === 'haftalik' ? 'Haftalık Hızlı Kontrol' : 'Aylık Kapsamlı Değerlendirme'}
              </button>
            ))}
          </div>

          <div className="bg-[#FDF4F2] p-4 rounded-2xl border border-[#F2CFC9]">
            <div className="flex justify-between text-xs font-semibold mb-2">
              <span>Bu Haftaki Güncel Ağrı Seviyeniz (VAS)</span>
              <span className="text-[#C94A38] text-sm">{vasPain} / 10</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              value={vasPain}
              onChange={(e) => setVasPain(Number(e.target.value))}
              className="w-full accent-[#C94A38]"
            />
          </div>

          <div className="bg-[#F3F7F5] p-4 rounded-2xl border border-[#DDE7E2]">
            <div className="flex justify-between text-xs font-semibold mb-2">
              <span>Egzersiz Programına Uyum Oranınız</span>
              <span className="text-[#3B665B] text-sm">%{adherence}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={adherence}
              onChange={(e) => setAdherence(Number(e.target.value))}
              className="w-full accent-[#3B665B]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A5551] mb-1">Genel Enerji / İyi Oluş (1–5)</label>
              <select
                value={energy}
                onChange={(e) => setEnergy(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              >
                <option value={5}>5 — Çok iyi</option>
                <option value={4}>4 — İyi</option>
                <option value={3}>3 — Orta</option>
                <option value={2}>2 — Yorgun</option>
                <option value={1}>1 — Çok yorgun / zorlandım</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A5551] mb-1">Güncel Kilo (kg — İsteğe bağlı)</label>
              <input
                type="number"
                step="0.1"
                placeholder="Örn. 63.5"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">
              Sizi Zorlayan veya Ağrı Yapan Hareket Oldu mu?
            </label>
            <input
              type="text"
              placeholder="Örn. 3. hareketi yaparken hafif gerginlik hissettim..."
              value={difficultExercises}
              onChange={(e) => setDifficultExercises(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">
              Genel Gözleminiz &amp; Fzt. Hilal Kaleli’ye Notunuz
            </label>
            <textarea
              rows={3}
              placeholder="Bu hafta kendinizi nasıl hissettiniz, günlük yaşamınızda neler değişti?"
              value={patientFeedback}
              onChange={(e) => setPatientFeedback(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#4A5551]">Postür / Gelişim veya Yeni Rapor Fotoğrafı (İsteğe Bağlı)</span>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EBF2EF] text-[#3B665B] text-xs font-semibold cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Fotoğraf Ekle
                <input type="file" accept="image/*,.heic,.heif,image/heic,image/heif" multiple onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
            {photos.length > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {photos.map((ph) => (
                  <div key={ph.id} className="relative rounded-xl overflow-hidden border border-[#DDD6CC]">
                    <img src={ph.dataUrl} alt={ph.name} className="w-full h-24 object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((x) => x.id !== ph.id))}
                      className="absolute top-1 right-1 p-1 rounded-lg bg-[#C94A38] text-white cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white font-bold text-sm shadow-sm cursor-pointer"
          >
            Kontrol Formunu Gönder
          </button>
        </div>
      </form>
      <PatientBottomNav token={patient.token} patient={patient} activeTab="takip" />
    </div>
  );
};
