import React, { useState } from 'react';
import { ArrowRight, Lock, ShieldCheck, User } from 'lucide-react';
import { ClinicSettings, Patient } from '../types/clinic';
import { authenticatePatient } from '../lib/storage';
import { BrandLogo } from '../components/BrandLogo';

interface LoginPageProps {
  settings: ClinicSettings;
  onAdminLogin: () => void;
  onPatientLogin: (patient: Patient) => void;
}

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (role === 'admin') {
        const expectedUser = (settings.adminUsername || 'hilalkaleli').trim().toLowerCase();
        const expectedPass = (settings.adminPassword || 'FztHilal2026!').trim();
        if (username.trim().toLowerCase() === expectedUser && password.trim() === expectedPass) {
          onAdminLogin();
        } else {
          setError('Fizyoterapist kullanıcı adı veya şifre hatalı.');
        }
      } else {
        const found = await authenticatePatient(username, password);
        if (found) {
          onPatientLogin(found);
        } else {
          setError('Danışan kullanıcı adı veya şifre bulunamadı. Lütfen Fzt. Hilal Kaleli’den aldığınız bilgileri kontrol ediniz.');
        }
      }
    } finally {
      setLoading(false);
    }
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

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">
                Kullanıcı Adı
              </label>
              <input
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={role === 'danisan' ? 'Örn. ayse.yilmaz' : 'Fizyoterapist kullanıcı adı'}
                className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4A5551] mb-1.5">Şifre</label>
              <input
                required
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-4 py-3 rounded-2xl border border-[#DDD6CC] bg-[#FAF8F5] focus:bg-white focus:border-[#2B5046] outline-none text-sm"
              />
            </div>

            {error && (
              <div className="text-xs font-semibold text-[#9E3223] bg-[#FDF4F2] border border-[#F2CFC9] rounded-xl p-3">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-2xl bg-[#2B5046] hover:bg-[#1C352E] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Lock className="w-4 h-4" />
              {loading
                ? 'Kontrol ediliyor...'
                : role === 'danisan'
                  ? 'Portalıma Giriş Yap'
                  : 'Klinik Paneline Giriş Yap'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        <p className="text-[11px] text-center text-[#7C8A85]">
          Tüm sağlık verileri gizlilik ilkeleriyle korunmaktadır.
        </p>
      </div>
    </div>
  );
};
