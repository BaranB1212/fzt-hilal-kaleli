import React, { useMemo } from 'react';
import { Award, Calendar, Flame } from 'lucide-react';
import { WorkoutSessionLog } from '../types/clinic';

interface AdherenceStreakCardProps {
  workoutLogs?: WorkoutSessionLog[];
  compact?: boolean;
}

function toDayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const AdherenceStreakCard: React.FC<AdherenceStreakCardProps> = ({
  workoutLogs = [],
  compact = false,
}) => {
  const { days, currentStreak, totalSessions, last7Count } = useMemo(() => {
    const activeDaySet = new Set(workoutLogs.map((w) => toDayKey(w.completedAt || w.startedAt)));
    const today = new Date();
    const arr: { key: string; label: string; active: boolean; isToday: boolean }[] = [];

    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = toDayKey(d.toISOString());
      arr.push({
        key,
        label: d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' }),
        active: activeDaySet.has(key),
        isToday: i === 0,
      });
    }

    // Calculate current streak (allow today or yesterday start)
    let streak = 0;
    for (let i = arr.length - 1; i >= 0; i--) {
      if (arr[i].active) {
        streak++;
      } else if (i === arr.length - 1) {
        // today not completed yet — check yesterday
        continue;
      } else {
        break;
      }
    }

    const last7 = arr.slice(-7).filter((d) => d.active).length;

    return {
      days: arr,
      currentStreak: streak,
      totalSessions: workoutLogs.length,
      last7Count: last7,
    };
  }, [workoutLogs]);

  return (
    <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 space-y-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm sm:text-base text-[#1E2422] flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#3B665B]" /> 30 Günlük Egzersiz Takvimi &amp; Seri
          </h3>
          {!compact && (
            <p className="text-xs text-[#5C6763]">
              Düzenli egzersiz serisi doku iyileşmesini ve ağrı kontrolünü hızlandırır.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FDF8F4] border border-[#EEDACA] text-[#8A4F2B] font-bold">
            <Flame className="w-3.5 h-3.5 text-[#D97706]" /> {currentStreak} Gün Seri
          </span>
          <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#EBF2EF] text-[#25423B] font-bold">
            <Award className="w-3.5 h-3.5" /> Son 7 Gün: {last7Count} Seans
          </span>
          <span className="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#E5E0D8] text-[#5C6763] font-semibold">
            Toplam: {totalSessions}
          </span>
        </div>
      </div>

      {/* 30-day heatmap grid */}
      <div className="grid grid-cols-10 sm:grid-cols-15 gap-1.5">
        {days.map((d) => (
          <div
            key={d.key}
            title={`${d.label}: ${d.active ? 'Egzersiz Yapıldı ✓' : 'Kayıt Yok'}`}
            className={`h-7 rounded-lg flex items-center justify-center text-[10px] font-bold transition-all ${
              d.active
                ? 'bg-[#2E7D5B] text-white shadow-xs'
                : d.isToday
                  ? 'bg-[#FDF8F4] border-2 border-[#C8A97E] text-[#8A4F2B]'
                  : 'bg-[#F3EFE8] text-[#9AA5A1]'
            }`}
          >
            {d.key.slice(-2)}
          </div>
        ))}
      </div>
    </div>
  );
};
