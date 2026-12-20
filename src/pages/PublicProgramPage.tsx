import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Circle } from 'lucide-react';
import { Patient } from '../types/clinic';
import { appendActivity, findPatientByToken, formatDateTr, savePatient } from '../lib/storage';
import { BrandLogo } from '../components/BrandLogo';
import { ExerciseVisual } from '../components/ExerciseVisual';

export const PublicProgramPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [patient, setPatient] = useState<Patient | null>(null);
  const [loading, setLoading] = useState(true);
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    (async () => {
      if (token) {
        const p = await findPatientByToken(token);
        if (p) {
          // Record that patient opened their program
          const updated = appendActivity(p, 'danisan', 'Egzersiz programını görüntüledi');
          await savePatient(updated);
          setPatient(updated);
        }
      }
      setLoading(false);
    })();
  }, [token]);

  const toggleDoneToday = async (programId: string, exerciseRowId: string) => {
    if (!patient) return;
    const nextPrograms = patient.programs.map((prg) => {
      if (prg.id !== programId) return prg;
      return {
        ...prg,
        exercises: prg.exercises.map((ex) => {
          if (ex.id !== exerciseRowId) return ex;
          const dates = ex.completedDates || [];
          const exists = dates.includes(today);
          return {
            ...ex,
            completedDates: exists ? dates.filter((d) => d !== today) : [...dates, today],
          };
        }),
      };
    });
    const next = { ...patient, programs: nextPrograms, lastPatientActivityAt: new Date().toISOString() };
    setPatient(next);
    await savePatient(next);
  };

  if (loading) {
    return <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center text-[#3B665B]">Program yükleniyor...</div>;
  }

  const latestProgram = patient?.programs?.[0];

  if (!patient || !latestProgram) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-8 border border-[#E5E0D8] text-center max-w-md space-y-2">
          <h1 className="font-editorial text-2xl font-bold">Henüz Aktif Program Yok</h1>
          <p className="text-sm text-[#5C6763]">
            Fzt. Hilal Kaleli egzersiz programınızı hazırladığında buradan animasyonlu olarak görebileceksiniz.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-14">
      <header className="bg-[#3B665B] text-white px-5 py-5">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <BrandLogo size="sm" light subtitle="Kişiye Özel Egzersiz Programı" />
          <div className="text-right text-xs text-[#E4EEEB]">
            <div className="font-semibold text-white">{patient.fullName}</div>
            <div>Güncelleme: {formatDateTr(latestProgram.updatedAt)}</div>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 space-y-5">
        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 space-y-3 shadow-sm">
          <span className="inline-block px-3 py-1 rounded-full bg-[#EBF2EF] text-[#3B665B] text-xs font-bold">
            {latestProgram.phase} • {latestProgram.validWeeks} Hafta
          </span>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1E2422]">
            {latestProgram.title}
          </h1>
          {latestProgram.generalNotes && (
            <p className="text-sm text-[#4A5551] leading-relaxed">{latestProgram.generalNotes}</p>
          )}
          {latestProgram.warnings && (
            <div className="flex items-start gap-2.5 bg-[#FDF4F2] border border-[#F2CFC9] text-[#8E2A1D] p-3.5 rounded-2xl text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span><strong>Dikkat:</strong> {latestProgram.warnings}</span>
            </div>
          )}
        </div>

        <div className="space-y-4">
          {latestProgram.exercises.map((ex, idx) => {
            const done = (ex.completedDates || []).includes(today);
            return (
              <div
                key={ex.id}
                className={`bg-white rounded-3xl border p-5 transition-all shadow-sm ${
                  done ? 'border-[#3B665B] bg-[#F7FBF9]' : 'border-[#E5E0D8]'
                }`}
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                  <ExerciseVisual
                    videoUrl={ex.videoUrl}
                    gifUrl={ex.gifUrl}
                    photoFrames={ex.photoFrames}
                    svgAnimationType={ex.svgAnimationType}
                    name={ex.exerciseName}
                    className="w-full h-52"
                  />
                  <div className="sm:col-span-2 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-[#3B665B]">
                          Hareket {idx + 1} • {ex.region}
                        </span>
                        <h3 className="font-bold text-lg text-[#1E2422]">{ex.exerciseName}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleDoneToday(latestProgram.id, ex.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                          done
                            ? 'bg-[#3B665B] text-white'
                            : 'bg-[#FAF8F5] text-[#4A5551] border border-[#DDD6CC]'
                        }`}
                      >
                        {done ? <CheckCircle2 className="w-4 h-4" /> : <Circle className="w-4 h-4" />}
                        {done ? 'Bugün Yapıldı' : 'Yaptım'}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-lg bg-[#EBF2EF] text-[#25423B] font-semibold">
                        {ex.sets} Set × {ex.reps} Tekrar
                      </span>
                      {ex.holdSeconds && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E5E0D8] font-medium">
                          Tutma: {ex.holdSeconds}
                        </span>
                      )}
                      {ex.restSeconds && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E5E0D8] font-medium">
                          Dinlenme: {ex.restSeconds}
                        </span>
                      )}
                      <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E5E0D8] font-medium">
                        {ex.frequency}
                      </span>
                    </div>

                    {ex.instructions && ex.instructions.length > 0 && (
                      <div className="bg-[#F3F7F5] border border-[#DDE7E2] rounded-xl p-3 space-y-1">
                        <div className="text-[11px] font-bold uppercase text-[#25423B]">Yapılış Tarifi</div>
                        <ol className="list-decimal list-inside text-xs text-[#2E3834] space-y-0.5 leading-relaxed">
                          {ex.instructions.map((st, sIdx) => (
                            <li key={sIdx}>{st}</li>
                          ))}
                        </ol>
                      </div>
                    )}

                    {ex.cautions && (
                      <div className="flex items-start gap-2 bg-[#FDF4F2] border border-[#F2CFC9] rounded-xl p-3 text-xs text-[#8E2A1D]">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Dikkat Edilmesi Gerekenler:</strong> {ex.cautions}
                        </span>
                      </div>
                    )}

                    {ex.customNote && (
                      <div className="text-xs text-[#384742] bg-[#FAF8F5] border border-[#EAE5DC] rounded-xl p-3 leading-relaxed">
                        <strong className="text-[#3B665B]">Fzt. Hilal Kaleli Notu:</strong> {ex.customNote}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
};
