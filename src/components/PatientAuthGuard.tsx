import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Eye, EyeOff, Lock, ShieldCheck, User } from 'lucide-react';
import { authenticatePatient } from '../lib/storage';
import {
  getLoginLockStatus,
  isPatientSessionAuthorized,
  recordFailedLoginAttempt,
  resetLoginAttempts,
  setAuthenticatedPatientSession,
  setRememberedPatient,
} from '../lib/security';
import { BrandLogo } from './BrandLogo';

interface PatientAuthGuardProps {
  children: React.ReactNode;
}

/**
 * Şifresiz doğrudan URL erişimini engeller.
 * Danışan yalnızca kendi kullanıcı adı ve şifresiyle doğrulama yaptıktan sonra
 * (veya Fzt. Hilal Kaleli admin oturumuyla) bu sayfaya erişebilir.
 */
export const PatientAuthGuard: React.FC<PatientAuthGuardProps> = ({ children }) => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const [authorized, setAuthorized] = useState<boolean>(() =>
    isPatientSessionAuthorized(token)
  );
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  if (authorized || isPatientSessionAuthorized(token)) {
    return <>{children}</>;
  }

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const lock = getLoginLockStatus();
    if (lock.locked) {
      setError(`Çok fazla hatalı deneme. Lütfen ${Math.ceil(lock.remainingSec / 60)} dakika sonra tekrar deneyin.`);
      return;
    }
    setLoading(true);
    try {
      const matched = await authenticatePatient(username.trim(), password.trim());
      if (!matched) {
        const res = recordFailedLoginAttempt();
        setError(
          res.locked
            ? 'Güvenlik kilidi aktifleşti. 15 dakika sonra tekrar deneyin.'
            : `Kullanıcı adı veya şifre hatalı. (Kalan deneme: ${res.attemptsLeft})`
        );
        return;
      }
      resetLoginAttempts();
      setAuthenticatedPatientSession(matched.token, rememberMe);
      if (rememberMe) {
        setRememberedPatient({
          token: matched.token,
          fullName: matched.fullName,
          username: matched.username,
        });
      }
      if (matched.token !== token) {
        navigate(`/danisan/${matched.token}`, { replace: true });
      } else {
        setAuthorized(true);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[#E5E0D8] p-6 sm:p-8 shadow-xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <BrandLogo size="md" showText={false} />
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EBF2EF] text-[#25423B] text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Kişisel Sağlık Verisi Koruması
          </div>
          <h1 className="font-editorial text-2xl font-bold text-[#1E2422]">
            Danışan Güvenlik Doğrulaması
          </h1>
          <p className="text-xs text-[#5C6763] leading-relaxed">
            Kişisel sağlık bilgilerinizin ve egzersiz programınızın gizliliği için bu sayfaya yalnızca kullanıcı adı ve şifrenizle giriş yapabilirsiniz.
          </p>
        </div>

        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Kullanıcı Adınız</label>
            <div className="relative">
              <User className="w-4 h-4 text-[#7C8A85] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Örn. ayse.yilmaz"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#4A5551] mb-1">Şifreniz</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#7C8A85] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                required
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#3B665B] outline-none text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Şifreyi gizle' : 'Şifreyi göster'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6C7773] hover:text-[#25423B] p-1 cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-[#4A5551] cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 accent-[#3B665B]"
            />
            Bu cihazda beni hatırla
          </label>

          {error && (
            <div className="text-xs font-semibold text-[#9E3223] bg-[#FDF4F2] border border-[#F2CFC9] rounded-xl px-3.5 py-2.5">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-2xl bg-[#3B665B] hover:bg-[#25423B] text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Doğrulanıyor...' : 'Giriş Yap ve Sayfayı Aç'}
          </button>
        </form>
      </div>
    </div>
  );
};
