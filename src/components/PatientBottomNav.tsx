import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  ClipboardList,
  Dumbbell,
  Home,
  Lock,
  MessageCircle,
} from 'lucide-react';
import { Patient, ServicePackage } from '../types/clinic';
import { getExerciseAccessState, getFollowUpAccessState } from './PatientPackagesSection';

export type PatientNavTab = 'portal' | 'anamnez' | 'program' | 'takip' | 'danis' | 'bildirim';

interface PatientBottomNavProps {
  token: string;
  patient?: Patient | null;
  packages?: ServicePackage[];
  activeTab?: PatientNavTab;
  onOpenNotifications?: () => void;
  onSelectTab?: () => void;
}

export const PatientBottomNav: React.FC<PatientBottomNavProps> = ({
  token,
  patient,
  packages,
  activeTab = 'portal',
  onOpenNotifications,
  onSelectTab,
}) => {
  const navigate = useNavigate();
  const unreadCount = (patient?.patientNotifications || []).filter((n) => !n.read).length;
  const unreadMsgCount = (patient?.messages || []).filter(
    (m) => m.sender === 'fizyoterapist' && !m.readByPatientAt
  ).length;
  const programLocked = patient ? !getExerciseAccessState(patient).hasAccess : false;
  const showFollowUp = patient ? getFollowUpAccessState(patient, packages).hasAnyTracking : true;

  const baseClass =
    'relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition-colors cursor-pointer min-h-[48px]';
  const activeClass = 'bg-[#EBF2EF] text-[#1C352E]';
  const inactiveClass = 'text-[#5C6763] active:bg-[#F5F2EC]';

  const handleNotifClick = () => {
    if (onOpenNotifications) {
      onOpenNotifications();
    } else {
      navigate(`/danisan/${token}?bildirim=1`);
    }
  };

  return (
    <nav
      aria-label="Hızlı erişim"
      className={`md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur border-t border-[#E5E0D8] px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid ${
        showFollowUp ? 'grid-cols-6' : 'grid-cols-5'
      } gap-0.5 shadow-[0_-4px_16px_rgba(0,0,0,0.08)]`}
    >
      <Link
        to={`/danisan/${token}`}
        onClick={() => onSelectTab?.()}
        className={`${baseClass} ${activeTab === 'portal' ? activeClass : inactiveClass}`}
      >
        <Home className="w-5 h-5" />
        <span className={`text-[10px] leading-tight truncate max-w-full ${activeTab === 'portal' ? 'font-extrabold' : 'font-semibold'}`}>
          Ana Sayfa
        </span>
      </Link>

      <Link
        to={`/form/anamnez/${token}`}
        onClick={() => onSelectTab?.()}
        className={`${baseClass} ${activeTab === 'anamnez' ? activeClass : inactiveClass}`}
      >
        <ClipboardList className="w-5 h-5" />
        <span className={`text-[10px] leading-tight truncate max-w-full ${activeTab === 'anamnez' ? 'font-extrabold' : 'font-semibold'}`}>
          Anamnez
        </span>
      </Link>

      <Link
        to={`/program/${token}`}
        onClick={() => onSelectTab?.()}
        className={`${baseClass} ${activeTab === 'program' ? activeClass : inactiveClass}`}
      >
        <div className="relative">
          <Dumbbell className="w-5 h-5" />
          {programLocked && (
            <span
              aria-label="Kilitli"
              className="absolute -top-1 -right-2 w-3.5 h-3.5 rounded-full bg-[#EDE8E0] border border-white flex items-center justify-center"
            >
              <Lock className="w-2 h-2 text-[#8A5A2B]" />
            </span>
          )}
        </div>
        <span className={`text-[10px] leading-tight truncate max-w-full ${activeTab === 'program' ? 'font-extrabold' : 'font-semibold'}`}>
          Program
        </span>
      </Link>

      {showFollowUp && (
        <Link
          to={`/form/takip/${token}`}
          onClick={() => onSelectTab?.()}
          className={`${baseClass} ${activeTab === 'takip' ? activeClass : inactiveClass}`}
        >
          <Activity className="w-5 h-5" />
          <span className={`text-[9.5px] sm:text-[10px] leading-tight truncate max-w-full ${activeTab === 'takip' ? 'font-extrabold' : 'font-semibold'}`}>
            Kontrol
          </span>
        </Link>
      )}

      <Link
        to={`/danis/${token}`}
        onClick={() => onSelectTab?.()}
        className={`${baseClass} ${activeTab === 'danis' ? activeClass : inactiveClass}`}
      >
        <div className="relative">
          <MessageCircle className="w-5 h-5" />
          {unreadMsgCount > 0 && (
            <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#D14334] text-white text-[9px] font-extrabold flex items-center justify-center">
              {unreadMsgCount > 9 ? '9+' : unreadMsgCount}
            </span>
          )}
        </div>
        <span className={`text-[9.5px] sm:text-[10px] leading-tight truncate max-w-full ${activeTab === 'danis' ? 'font-extrabold' : 'font-semibold'}`}>
          Danış
        </span>
      </Link>

      <button
        type="button"
        onClick={handleNotifClick}
        className={`${baseClass} ${activeTab === 'bildirim' ? activeClass : inactiveClass}`}
      >
        <div className="relative">
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#D14334] text-white text-[9px] font-extrabold flex items-center justify-center">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </div>
        <span className={`text-[10px] leading-tight truncate max-w-full ${activeTab === 'bildirim' ? 'font-extrabold' : 'font-semibold'}`}>
          Bildirim
        </span>
      </button>
    </nav>
  );
};
