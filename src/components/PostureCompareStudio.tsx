import React, { useMemo, useState } from 'react';
import { Columns, Grid, Upload } from 'lucide-react';
import { UploadedImage } from '../types/clinic';

interface PostureCompareStudioProps {
  photos: UploadedImage[];
  onUploadPhoto?: (file: File, label: string) => Promise<void>;
}

export const PostureCompareStudio: React.FC<PostureCompareStudioProps> = ({
  photos,
  onUploadPhoto,
}) => {
  const sortedPhotos = useMemo(
    () =>
      [...photos].sort(
        (a, b) => new Date(a.uploadedAt).getTime() - new Date(b.uploadedAt).getTime()
      ),
    [photos]
  );

  const [beforeId, setBeforeId] = useState<string>(sortedPhotos[0]?.id || '');
  const [afterId, setAfterId] = useState<string>(
    sortedPhotos[sortedPhotos.length - 1]?.id || ''
  );
  const [splitPct, setSplitPct] = useState(50);
  const [showGrid, setShowGrid] = useState(true);
  const [uploading, setUploading] = useState(false);

  const beforePhoto = sortedPhotos.find((p) => p.id === beforeId) || sortedPhotos[0];
  const afterPhoto =
    sortedPhotos.find((p) => p.id === afterId) || sortedPhotos[sortedPhotos.length - 1];

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUploadPhoto) return;
    setUploading(true);
    await onUploadPhoto(file, `Postür Kontrol (${new Date().toLocaleDateString('tr-TR')})`);
    setUploading(false);
    e.target.value = '';
  };

  return (
    <div className="bg-white rounded-3xl border border-[#E5E0D8] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-base text-[#1E2422] flex items-center gap-2">
            <Columns className="w-4 h-4 text-[#3B665B]" /> Postür &amp; Görsel İlerleme Stüdyosu (Öncesi / Sonrası)
          </h3>
          <p className="text-xs text-[#5C6763]">
            Omuz, pelvis ve omurga hizasını çekül ızgarasıyla karşılaştırın.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGrid((g) => !g)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
              showGrid
                ? 'bg-[#EBF2EF] border-[#3B665B] text-[#25423B]'
                : 'bg-white border-[#E5E0D8] text-[#5C6763]'
            }`}
          >
            <Grid className="w-3.5 h-3.5" /> {showGrid ? 'Hizalama Izgarası Açık' : 'Izgara Kapalı'}
          </button>

          {onUploadPhoto && (
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2B5046] hover:bg-[#1C352E] text-white text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploading ? 'Yükleniyor...' : 'Postür Fotoğrafı Ekle'}
              <input
                type="file"
                accept="image/*,.heic,.heif,image/heic,image/heif"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          )}
        </div>
      </div>

      {sortedPhotos.length < 2 ? (
        <div className="rounded-2xl bg-[#FAF8F5] border border-dashed border-[#D5CEC2] p-6 text-center text-xs text-[#6C7773] space-y-2">
          <p>
            Öncesi / Sonrası kaydırmalı karşılaştırma için en az <strong>2 adet</strong> postür veya kontrol fotoğrafı gereklidir.
          </p>
          <p className="text-[11px]">
            Mevcut fotoğraf sayısı: <strong>{sortedPhotos.length}</strong>. Yukarıdan yeni postür fotoğrafı ekleyebilir veya danışanın haftalık kontrol fotoğraflarını kullanabilirsiniz.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-[#5C6763] mb-1">Öncesi (Sol Taraf)</label>
              <select
                value={beforePhoto?.id || ''}
                onChange={(e) => setBeforeId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD9CE] bg-[#FAF8F5]"
              >
                {sortedPhotos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {new Date(p.uploadedAt).toLocaleDateString('tr-TR')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[#5C6763] mb-1">Sonrası (Sağ Taraf)</label>
              <select
                value={afterPhoto?.id || ''}
                onChange={(e) => setAfterId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#DFD9CE] bg-[#FAF8F5]"
              >
                {sortedPhotos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {new Date(p.uploadedAt).toLocaleDateString('tr-TR')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Interactive Split Comparison Box */}
          {beforePhoto && afterPhoto && (
            <div className="relative w-full h-80 sm:h-96 rounded-2xl overflow-hidden bg-[#111514] border border-[#E5E0D8] select-none">
              {/* After Image (Full background) */}
              <img
                src={afterPhoto.dataUrl}
                alt="Sonrası"
                className="absolute inset-0 w-full h-full object-contain"
              />
              {/* Before Image (Clipped to splitPct) */}
              <div
                className="absolute inset-0 overflow-hidden"
                style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
              >
                <img
                  src={beforePhoto.dataUrl}
                  alt="Öncesi"
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Plumb-Line Posture Grid Overlay */}
              {showGrid && (
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none opacity-55"
                >
                  <line x1="50" y1="0" x2="50" y2="100" stroke="#C8A97E" strokeWidth="0.6" strokeDasharray="2 2" />
                  <line x1="25" y1="0" x2="25" y2="100" stroke="#FFFFFF" strokeWidth="0.25" strokeDasharray="1.5 2" />
                  <line x1="75" y1="0" x2="75" y2="100" stroke="#FFFFFF" strokeWidth="0.25" strokeDasharray="1.5 2" />
                  <line x1="0" y1="25" x2="100" y2="25" stroke="#6BD1AE" strokeWidth="0.4" strokeDasharray="2 2" />
                  <line x1="0" y1="50" x2="100" y2="50" stroke="#6BD1AE" strokeWidth="0.4" strokeDasharray="2 2" />
                  <line x1="0" y1="75" x2="100" y2="75" stroke="#6BD1AE" strokeWidth="0.4" strokeDasharray="2 2" />
                </svg>
              )}

              {/* Split Handle Line */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#C8A97E] shadow-lg pointer-events-none"
                style={{ left: `${splitPct}%` }}
              />

              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-bold">
                ÖNCESİ • {new Date(beforePhoto.uploadedAt).toLocaleDateString('tr-TR')}
              </span>
              <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-[#2B5046]/90 text-white text-[10px] font-bold">
                SONRASI • {new Date(afterPhoto.uploadedAt).toLocaleDateString('tr-TR')}
              </span>
            </div>
          )}

          <div className="flex items-center gap-3">
            <span className="text-[11px] font-bold text-[#5C6763]">Öncesi</span>
            <input
              type="range"
              min={0}
              max={100}
              value={splitPct}
              onChange={(e) => setSplitPct(Number(e.target.value))}
              className="flex-1 accent-[#3B665B]"
            />
            <span className="text-[11px] font-bold text-[#3B665B]">Sonrası</span>
          </div>
        </div>
      )}
    </div>
  );
};
