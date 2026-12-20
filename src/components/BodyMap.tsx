import React, { useState } from 'react';
import { X } from 'lucide-react';

export interface BodyZone {
  id: string;
  label: string;
  group: 'Baş & Boyun' | 'Omuz & Kol' | 'Gövde & Sırt & Bel' | 'Kalça & Bacak & Diz & Ayak';
  side: 'front' | 'back';
  d: string; // SVG anatomical path
  cx: number;
  cy: number;
}

export const BODY_REGIONS: BodyZone[] = [
  // ================= ÖN GÖRÜNÜM (FRONT — 22 BÖLGE) =================
  {
    id: 'bas_sakak',
    label: 'Baş / Şakak',
    group: 'Baş & Boyun',
    side: 'front',
    d: 'M82 14 C82 6 118 6 118 14 C121 24 118 36 114 41 L86 41 C82 36 79 24 82 14 Z',
    cx: 100,
    cy: 24,
  },
  {
    id: 'cene_tme',
    label: 'Çene (TME)',
    group: 'Baş & Boyun',
    side: 'front',
    d: 'M86 41 L114 41 C111 49 106 53 100 53 C94 53 89 49 86 41 Z',
    cx: 100,
    cy: 47,
  },
  {
    id: 'boyun',
    label: 'Boyun (Ön)',
    group: 'Baş & Boyun',
    side: 'front',
    d: 'M90 53 L110 53 L113 69 L87 69 Z',
    cx: 100,
    cy: 61,
  },
  {
    id: 'sag_omuz',
    label: 'Sağ Omuz',
    group: 'Omuz & Kol',
    side: 'front',
    d: 'M87 69 L65 73 C56 76 52 84 51 96 L67 98 L73 84 Z',
    cx: 65,
    cy: 84,
  },
  {
    id: 'sol_omuz',
    label: 'Sol Omuz',
    group: 'Omuz & Kol',
    side: 'front',
    d: 'M113 69 L135 73 C144 76 148 84 149 96 L133 98 L127 84 Z',
    cx: 135,
    cy: 84,
  },
  {
    id: 'gogus',
    label: 'Göğüs / Kaburga',
    group: 'Gövde & Sırt & Bel',
    side: 'front',
    d: 'M73 84 L87 69 L113 69 L127 84 L128 118 L72 118 Z',
    cx: 100,
    cy: 98,
  },
  {
    id: 'ust_karin',
    label: 'Üst Karın',
    group: 'Gövde & Sırt & Bel',
    side: 'front',
    d: 'M72 118 L128 118 L126 150 L74 150 Z',
    cx: 100,
    cy: 134,
  },
  {
    id: 'karin_pelvis',
    label: 'Alt Karın / Pelvis',
    group: 'Gövde & Sırt & Bel',
    side: 'front',
    d: 'M74 150 L126 150 L130 176 L70 176 Z',
    cx: 100,
    cy: 163,
  },
  {
    id: 'kasik_simfizis',
    label: 'Kasık / Simfizis Pubis',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M70 176 L130 176 L124 196 L100 202 L76 196 Z',
    cx: 100,
    cy: 188,
  },
  {
    id: 'sag_ust_kol',
    label: 'Sağ Üst Kol',
    group: 'Omuz & Kol',
    side: 'front',
    d: 'M51 96 L67 98 L62 138 L46 136 Z',
    cx: 56,
    cy: 117,
  },
  {
    id: 'sol_ust_kol',
    label: 'Sol Üst Kol',
    group: 'Omuz & Kol',
    side: 'front',
    d: 'M133 98 L149 96 L154 136 L138 138 Z',
    cx: 144,
    cy: 117,
  },
  {
    id: 'sag_dirsek',
    label: 'Sağ Dirsek',
    group: 'Omuz & Kol',
    side: 'front',
    d: 'M46 136 L62 138 L59 156 L43 154 Z',
    cx: 52,
    cy: 146,
  },
  {
    id: 'sol_dirsek',
    label: 'Sol Dirsek',
    group: 'Omuz & Kol',
    side: 'front',
    d: 'M138 138 L154 136 L157 154 L141 156 Z',
    cx: 148,
    cy: 146,
  },
  {
    id: 'sag_el_bilek',
    label: 'Sağ Önkol / Bilek / El',
    group: 'Omuz & Kol',
    side: 'front',
    d: 'M43 154 L59 156 L51 208 C47 215 36 213 35 204 Z',
    cx: 47,
    cy: 184,
  },
  {
    id: 'sol_el_bilek',
    label: 'Sol Önkol / Bilek / El',
    group: 'Omuz & Kol',
    side: 'front',
    d: 'M141 156 L157 154 L165 204 C164 213 153 215 149 208 Z',
    cx: 153,
    cy: 184,
  },
  {
    id: 'sag_uyluk',
    label: 'Sağ Ön Uyluk (Kuadriseps)',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M70 196 L97 202 L94 268 L71 268 Z',
    cx: 83,
    cy: 234,
  },
  {
    id: 'sol_uyluk',
    label: 'Sol Ön Uyluk (Kuadriseps)',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M103 202 L130 196 L129 268 L106 268 Z',
    cx: 117,
    cy: 234,
  },
  {
    id: 'sag_diz',
    label: 'Sağ Diz',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M71 268 L94 268 L93 298 L72 298 Z',
    cx: 83,
    cy: 283,
  },
  {
    id: 'sol_diz',
    label: 'Sol Diz',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M106 268 L129 268 L128 298 L107 298 Z',
    cx: 117,
    cy: 283,
  },
  {
    id: 'sag_alt_bacak',
    label: 'Sağ Alt Bacak (Kaval)',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M72 298 L93 298 L90 356 L74 356 Z',
    cx: 83,
    cy: 327,
  },
  {
    id: 'sol_alt_bacak',
    label: 'Sol Alt Bacak (Kaval)',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M107 298 L128 298 L126 356 L110 356 Z',
    cx: 117,
    cy: 327,
  },
  {
    id: 'sag_ayak',
    label: 'Sağ Ayak Bileği & Ayak',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M74 356 L90 356 L92 384 C88 390 68 390 66 382 Z',
    cx: 80,
    cy: 372,
  },
  {
    id: 'sol_ayak',
    label: 'Sol Ayak Bileği & Ayak',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'front',
    d: 'M110 356 L126 356 L134 382 C132 390 112 390 108 384 Z',
    cx: 120,
    cy: 372,
  },

  // ================= ARKA GÖRÜNÜM (BACK — 18 BÖLGE) =================
  {
    id: 'ense',
    label: 'Ense / Baş Arkası',
    group: 'Baş & Boyun',
    side: 'back',
    d: 'M82 14 C82 6 118 6 118 14 C121 26 117 44 111 49 L89 49 C83 44 79 26 82 14 Z',
    cx: 100,
    cy: 29,
  },
  {
    id: 'boyun_arka',
    label: 'Boyun Arka (Servikal)',
    group: 'Baş & Boyun',
    side: 'back',
    d: 'M89 49 L111 49 L115 69 L85 69 Z',
    cx: 100,
    cy: 59,
  },
  {
    id: 'sag_trapez',
    label: 'Sol Trapez / Omuz Arka',
    group: 'Omuz & Kol',
    side: 'back',
    d: 'M85 69 L63 74 C55 77 51 86 51 98 L72 98 L76 82 Z',
    cx: 65,
    cy: 85,
  },
  {
    id: 'sol_trapez',
    label: 'Sağ Trapez / Omuz Arka',
    group: 'Omuz & Kol',
    side: 'back',
    d: 'M115 69 L137 74 C145 77 149 86 149 98 L128 98 L124 82 Z',
    cx: 135,
    cy: 85,
  },
  {
    id: 'ust_sirt',
    label: 'Üst Sırt & Kürek Kemikleri',
    group: 'Gövde & Sırt & Bel',
    side: 'back',
    d: 'M76 82 L85 69 L115 69 L124 82 L128 118 L72 118 Z',
    cx: 100,
    cy: 98,
  },
  {
    id: 'orta_sirt',
    label: 'Orta Sırt (Torakal)',
    group: 'Gövde & Sırt & Bel',
    side: 'back',
    d: 'M72 118 L128 118 L126 146 L74 146 Z',
    cx: 100,
    cy: 132,
  },
  {
    id: 'bel',
    label: 'Bel (Lomber Omurga)',
    group: 'Gövde & Sırt & Bel',
    side: 'back',
    d: 'M74 146 L126 146 L128 172 L72 172 Z',
    cx: 100,
    cy: 159,
  },
  {
    id: 'sakroiliak',
    label: 'Sakroiliak / Kuyruk Sokumu',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M86 172 L114 172 L110 198 L90 198 Z',
    cx: 100,
    cy: 185,
  },
  {
    id: 'kalca',
    label: 'Sol Kalça (Gluteal)',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M72 172 L86 172 L90 206 L69 206 Z',
    cx: 79,
    cy: 189,
  },
  {
    id: 'sag_kalca',
    label: 'Sağ Kalça (Gluteal)',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M114 172 L128 172 L131 206 L110 206 Z',
    cx: 121,
    cy: 189,
  },
  {
    id: 'arka_bacak',
    label: 'Sol Arka Uyluk (Hamstring)',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M69 206 L96 206 L94 268 L71 268 Z',
    cx: 83,
    cy: 237,
  },
  {
    id: 'sag_arka_bacak',
    label: 'Sağ Arka Uyluk (Hamstring)',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M104 206 L131 206 L129 268 L106 268 Z',
    cx: 117,
    cy: 237,
  },
  {
    id: 'sol_diz_arkasi',
    label: 'Sol Diz Arkası',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M71 268 L94 268 L93 296 L72 296 Z',
    cx: 83,
    cy: 282,
  },
  {
    id: 'sag_diz_arkasi',
    label: 'Sağ Diz Arkası',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M106 268 L129 268 L128 296 L107 296 Z',
    cx: 117,
    cy: 282,
  },
  {
    id: 'baldir',
    label: 'Sol Baldır & Aşil',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M72 296 L93 296 L90 356 L74 356 Z',
    cx: 83,
    cy: 326,
  },
  {
    id: 'sag_baldir',
    label: 'Sağ Baldır & Aşil',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M107 296 L128 296 L126 356 L110 356 Z',
    cx: 117,
    cy: 326,
  },
  {
    id: 'sol_topuk',
    label: 'Sol Topuk / Taban',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M74 356 L90 356 L91 384 C86 389 72 389 70 382 Z',
    cx: 81,
    cy: 372,
  },
  {
    id: 'sag_topuk',
    label: 'Sağ Topuk / Taban',
    group: 'Kalça & Bacak & Diz & Ayak',
    side: 'back',
    d: 'M110 356 L126 356 L130 382 C128 389 114 389 109 384 Z',
    cx: 119,
    cy: 372,
  },
];

export function getRegionLabel(id: string): string {
  return BODY_REGIONS.find((r) => r.id === id)?.label || id;
}

interface BodyMapProps {
  selected: string[];
  onChange?: (next: string[]) => void;
  readOnly?: boolean;
  compact?: boolean;
}

export const BodyMap: React.FC<BodyMapProps> = ({
  selected,
  onChange,
  readOnly = false,
  compact = false,
}) => {
  const [hovered, setHovered] = useState<string | null>(null);

  const toggle = (id: string) => {
    if (readOnly || !onChange) return;
    if (selected.includes(id)) {
      onChange(selected.filter((item) => item !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  const renderBody = (side: 'front' | 'back', title: string, leftHint: string, rightHint: string) => {
    const zones = BODY_REGIONS.filter((z) => z.side === side);
    return (
      <div className="flex flex-col items-center">
        <div className="text-xs font-bold uppercase tracking-wider text-[#25423B] mb-1">
          {title}
        </div>
        <div className="relative">
          <span className="absolute top-14 left-0 text-[10px] font-bold text-[#7C8A85]">
            {leftHint}
          </span>
          <span className="absolute top-14 right-0 text-[10px] font-bold text-[#7C8A85]">
            {rightHint}
          </span>

          <svg
            viewBox="0 0 200 400"
            className={compact ? 'w-36 h-64' : 'w-52 sm:w-60 h-[360px] sm:h-[400px]'}
            fill="none"
          >
            {/* Subtle non-clickable arm backdrop on back view so silhouette looks complete */}
            {side === 'back' && (
              <g fill="#EEF3F0" stroke="#B6C9C1" strokeWidth="1.2">
                <path d="M51 98 L67 98 L51 208 C47 215 36 213 35 204 Z" />
                <path d="M133 98 L149 98 L165 204 C164 213 153 215 149 208 Z" />
              </g>
            )}

            {/* Spine dashed guide on back view */}
            {side === 'back' && (
              <line
                x1="100"
                y1="52"
                x2="100"
                y2="195"
                stroke="#3B665B"
                strokeOpacity="0.25"
                strokeWidth="2"
                strokeDasharray="4 4"
                pointerEvents="none"
              />
            )}

            {/* Interactive anatomical zones */}
            {zones.map((zone) => {
              const isSelected = selected.includes(zone.id);
              const isHover = hovered === zone.id;
              return (
                <g
                  key={zone.id}
                  onClick={() => toggle(zone.id)}
                  onMouseEnter={() => !readOnly && setHovered(zone.id)}
                  onMouseLeave={() => !readOnly && setHovered(null)}
                  className={readOnly ? '' : 'cursor-pointer'}
                >
                  <path
                    d={zone.d}
                    fill={
                      isSelected
                        ? '#D14334'
                        : isHover
                          ? '#F3C7BF'
                          : '#E6F0EC'
                    }
                    fillOpacity={isSelected ? 0.92 : 1}
                    stroke={isSelected ? '#7A1C12' : isHover ? '#C94A38' : '#7FA195'}
                    strokeWidth={isSelected ? 2.2 : 1.3}
                    strokeLinejoin="round"
                    className="transition-all duration-150"
                  />
                  {isSelected && (
                    <circle
                      cx={zone.cx}
                      cy={zone.cy}
                      r="5"
                      fill="#FFFFFF"
                      stroke="#7A1C12"
                      strokeWidth="2"
                      pointerEvents="none"
                    />
                  )}
                  <title>{zone.label}</title>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Live hover / instruction banner */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F3F7F5] border border-[#DDE7E2] rounded-2xl px-4 py-2.5 text-xs">
          <span className="text-[#25423B] font-medium">
            {hovered
              ? `Seçmek için dokunun: `
              : 'Vücut haritasında ağrı hissettiğiniz tüm bölgelere doğrudan dokunun:'}
            {hovered && <strong className="text-[#C94A38]">{getRegionLabel(hovered)}</strong>}
          </span>
          <span className="font-bold text-[#3B665B]">
            {selected.length} bölge seçildi
          </span>
        </div>
      )}

      {/* Dual Anatomical Views */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#FAF8F5] rounded-3xl p-4 sm:p-5 border border-[#E5E0D8] justify-items-center">
        {renderBody('front', 'Ön Görünüm', 'SAĞ', 'SOL')}
        {renderBody('back', 'Arka Görünüm', 'SOL', 'SAĞ')}
      </div>

      {/* Selected Zones Highlight Bar */}
      {selected.length > 0 && (
        <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-2xl p-3.5 space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#9E3223]">
            Seçili Ağrı Bölgeleri ({selected.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selected.map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#D14334] text-white shadow-xs"
              >
                {getRegionLabel(id)}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => toggle(id)}
                    className="hover:bg-white/20 rounded-full p-0.5 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Grouped Quick-Select Buttons for fast touch selection */}
      {!readOnly && (
        <details className="bg-white rounded-2xl border border-[#E5E0D8] p-3.5">
          <summary className="text-xs font-bold text-[#3B665B] cursor-pointer select-none">
            Tüm 41 Bölgeyi Listeden Hızlı Seç / Düzenle
          </summary>
          <div className="mt-3 space-y-3">
            {(
              ['Baş & Boyun', 'Omuz & Kol', 'Gövde & Sırt & Bel', 'Kalça & Bacak & Diz & Ayak'] as const
            ).map((grp) => (
              <div key={grp} className="space-y-1.5">
                <div className="text-[11px] font-bold text-[#5C6763]">{grp}</div>
                <div className="flex flex-wrap gap-1.5">
                  {BODY_REGIONS.filter((r) => r.group === grp).map((r) => {
                    const active = selected.includes(r.id);
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => toggle(r.id)}
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                          active
                            ? 'bg-[#D14334] text-white border-[#D14334]'
                            : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC] hover:border-[#C94A38]'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
};
