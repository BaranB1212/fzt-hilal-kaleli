import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Lock, ShieldAlert, ShieldCheck, User } from 'lucide-react';
import { ClinicSettings, Patient } from '../types/clinic';
import { authenticatePatient } from '../lib/storage';
import {
  getLoginLockStatus,
  recordFailedLoginAttempt,
  resetLoginAttempts,
  setSessionToken,
  sha256Hex,
} from '../lib/security';
import { BrandLogo } from '../components/BrandLogo';

interface LoginPageProps {
  settings: ClinicSettings;
  onAdminLogin: () => void;
  onPatientLogin: (patient: Patient) => void;
}

// SHA-256 hash of default local dev fallback (never plaintext in JS bundle!)
const DEFAULT_ADMIN_HASH = '1923a61ed3f27aa0009baf69b065962417f06340531099ed70cc81f1b1240acd';

export const LoginPage: React.FC<LoginPageProps> = ({
  settings,
  onAdminLogin,
  onPatientLogin,
}) => {
  const [role, setRole] = useState<'danisan' | 'admin'>('danisan');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [lockSec, setLockSec] = useState(() => getLoginLockStatus().remainingSec);

  useEffect(() => {
    if (lockSec <= 0) return;
    const t = window.setInterval(() => {
      const st = getLoginLockStatus();
      setLockSec(st.remainingSec);
    }, 1000);
    return () => window.clearInterval(t);
  }, [lockSec]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const lock = getLoginLockStatus();
    if (lock.locked) {
      setLockSec(lock.remainingSec);
      setError(`Çok fazla hatalı deneme. Lütfen ${Math.ceil(lock.remainingSec / 60)} dakika sonra tekrar deneyin.`);
      return;
    }

    setError('');
    setLoading(true);
    try {
      if (role === 'admin') {
        // 1. Primary: Server-side brute-force protected auth (/api/auth on Vercel)
        let serverHandled = false;
        try {
          const resp = await fetch('/api/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'admin_login',
              username: username.trim(),
              password: password.trim(),
            }),
          });
          if (resp.ok) {
            const data = await resp.json();
            if (data?.ok && data?.token) {
              setSessionToken(data.token);
              resetLoginAttempts();
              onAdminLogin();
              return;
            }
          } else if (resp.status === 401 || resp.status === 429) {
            serverHandled = true;
            const data = await resp.json().catch(() => ({}));
            const st = recordFailedLoginAttempt();
            if (st.locked) setLockSec(st.remainingSec);
            setError(data?.error || 'Fizyoterapist kullanıcı adı veya şifre hatalı.');
            return;
          }
          // 404 (local Vite dev without Vercel API) or 503 (env not configured yet) falls through to hashed local check
        } catch {
          // network/local fallback
        }

        if (!serverHandled) {
          const expectedUser = (settings.adminUsername || 'hilalkaleli').trim().toLowerCase();
          const inputHash = await sha256Hex(password.trim());
          const customPlain = (settings.adminPassword || '').trim();
          const expectedHash = customPlain ? await sha256Hex(customPlain) : DEFAULT_ADMIN_HASH;

          if (username.trim().toLowerCase() === expectedUser && inputHash === expectedHash) {
            resetLoginAttempts();
            onAdminLogin();
            return;
          }
          await new Promise((r) => setTimeout(r, 650));
          const st = recordFailedLoginAttempt();
          if (st.locked) {
            setLockSec(st.remainingSec);
            setError('5 hatalı deneme yapıldı. Güvenlik nedeniyle 15 dakika kilitlendi.');
          } else {
            setError(`Fizyoterapist kullanıcı adı veya şifre hatalı. (Kalan deneme: ${st.attemptsLeft})`);
          }
        }
      } else {
        const found = await authenticatePatient(username, password);
        if (found) {
          resetLoginAttempts();
          onPatientLogin(found);
        } else {
          await new Promise((r) => setTimeout(r, 650));
          const st = recordFailedLoginAttempt();
          if (st.locked) {
            setLockSec(st.remainingSec);
            setError('5 hatalı deneme yapıldı. Güvenlik nedeniyle 15 dakika kilitlendi.');
          } else {
            setError(
              `Danışan kullanıcı adı veya şifre bulunamadı. (Kalan deneme: ${st.attemptsLeft})`
            );
          }
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const formatLock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="max-w-md w-full space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandLogo size="lg" showText={false} />
          <div>
            <h1 className="font-editorial text-3xl font-bold text-[#1E2422]">
              {settings.clinicianName}
            </h1>
            <p className="text-xs text-[#5C6763] mt-0.5">{settings.brandSubtitle}</p>
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-[#E5E0D8] p-6 sm:p-7 shadow-lg space-y-5">
          {/* Role Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#FAF8F5] rounded-2xl border border-[#EAE5DC]">
            <button
              type="button"
              onClick={() => {
                setRole('danisan');
                setError('');
              }}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                role === 'danisan'
                  ? 'bg-[#2B5046] text-white shadow-sm'
                  : 'text-[#5C6763] hover:text-[#1E2422]'
              }`}
            >
              <User className="w-3.5 h-3.5" /> Danışan Girişi
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('admin');
                setError('');
              }}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                role === 'admin'
                  ? 'bg-[#2B5046] text-white shadow-sm'
                  : 'text-[#5C6763] hover:text-[#1E2422]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Fzt. Hilal Girişi
            </button>
          </div>

          <div className="text-xs text-[#5C6763] text-center">
            {role === 'danisan'
              ? 'Size iletilen kullanıcı adı ve şifre ile yalnızca kendi anamnez, egzersiz ve takip portalınıza giriş yapabilirsiniz.'
              : 'Klinik yönetim paneli, danışan dosyaları ve paket/ödeme takibi için fizyoterapist girişi.'}
          </div>

          {lockSec > 0 && (
            <div className="flex items-center gap-2.5 text-xs font-bold text-[#9E3223] bg-[#FDF4F2] border border-[#F2CFC9] rounded-2xl p-3.5">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>
                Brute-Force Koruması Aktif: Hesap {formatLock(lockSec)} süreyle geçici olarak kilitlendi.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                Kullanıcı Adı
              </label>
              <input
                required
                disabled={lockSec > 0}
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={role === 'danisan' ? 'Örn. ayse.yilmaz' : 'Fizyoterapist kullanıcı adı'}
                className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-sm disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">Şifre</label>
              <input
                required
                disabled={lockSec > 0}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-sm disabled:opacity-50"
              />
            </div>

            {error && (
              <div className="text-xs font-semibold text-[#9E3223] bg-[#FDF4F2] border border-[#F2CFC9] rounded-xl p-3">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || lockSec > 0}
              className="w-full py-3.5 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              {loading
                ? 'Güvenli doğrulama yapılıyor...'
                : role === 'danisan'
                  ? 'Portalıma Giriş Yap'
                  : 'Klinik Paneline Giriş Yap'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        <div className="text-center space-y-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#3B665B] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Ana Web Sitesine Dön
          </Link>
          <p className="text-[11px] text-[#7C8A85]">
            Brute-Force Koruması &amp; Şifreli Oturum ile korunmaktadır.
          </p>
        </div>
      </div>
    </div>
  );
};
