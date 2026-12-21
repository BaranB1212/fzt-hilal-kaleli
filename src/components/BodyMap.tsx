import React, { useId, useMemo, useRef, useState } from 'react';
import { RotateCcw, Search, X } from 'lucide-react';
import { BODY_ANATOMY, type AnatomyGroup, type AnatomyView } from '../data/bodyAnatomy';

/* =====================================================================
 * Fzt. Hilal Kaleli — Klinik Ağrı Haritası
 * Anatomik kas çizimleri: react-native-body-highlighter (MIT) yolları
 * + klinik eklem / omurga seviyesi noktaları (TME, menisküs, L4-L5, SI...)
 * ===================================================================== */

type View = 'front' | 'back';
type Sex = 'male' | 'female';
export type PainLevel = 1 | 2 | 3;

interface Hotspot {
  id: string;
  label: string;
  group: AnatomyGroup;
  side: View;
  x: number;
  y: number;
}

const LEVELS: Record<PainLevel, { label: string; fill: string; stroke: string; dur: string }> = {
  1: { label: 'Hafif', fill: '#F08A6C', stroke: '#B4553C', dur: '2.4s' },
  2: { label: 'Orta', fill: '#DE4A36', stroke: '#8F2617', dur: '1.5s' },
  3: { label: 'Şiddetli', fill: '#B01E14', stroke: '#5E0E08', dur: '0.85s' },
};

/* ---------- Eski (v1) bölge kimlikleri: geriye dönük uyumluluk ---------- */
const LEGACY: Record<string, { label: string; maps: string[] }> = {
  bas_sakak: { label: 'Baş / Şakak', maps: ['on_head'] },
  cene_tme: { label: 'Çene (TME)', maps: ['hs_tme_sag', 'hs_tme_sol'] },
  boyun: { label: 'Boyun (Ön)', maps: ['on_neck'] },
  sag_omuz: { label: 'Sağ Omuz', maps: ['on_deltoids_sag'] },
  sol_omuz: { label: 'Sol Omuz', maps: ['on_deltoids_sol'] },
  gogus: { label: 'Göğüs / Kaburga', maps: ['on_chest_sag', 'on_chest_sol'] },
  ust_karin: { label: 'Üst Karın', maps: ['on_abs_sag', 'on_abs_sol'] },
  karin_pelvis: { label: 'Alt Karın / Pelvis', maps: ['on_obliques_sag', 'on_obliques_sol'] },
  kasik_simfizis: { label: 'Kasık / Simfizis Pubis', maps: ['hs_pubis'] },
  sag_ust_kol: { label: 'Sağ Üst Kol', maps: ['on_biceps_sag'] },
  sol_ust_kol: { label: 'Sol Üst Kol', maps: ['on_biceps_sol'] },
  sag_dirsek: { label: 'Sağ Dirsek', maps: ['hs_dirsek_on_sag'] },
  sol_dirsek: { label: 'Sol Dirsek', maps: ['hs_dirsek_on_sol'] },
  sag_el_bilek: { label: 'Sağ Önkol / Bilek / El', maps: ['on_forearm_sag', 'on_hands_sag'] },
  sol_el_bilek: { label: 'Sol Önkol / Bilek / El', maps: ['on_forearm_sol', 'on_hands_sol'] },
  sag_uyluk: { label: 'Sağ Ön Uyluk (Kuadriseps)', maps: ['on_quadriceps_sag'] },
  sol_uyluk: { label: 'Sol Ön Uyluk (Kuadriseps)', maps: ['on_quadriceps_sol'] },
  sag_diz: { label: 'Sağ Diz', maps: ['on_knees_sag'] },
  sol_diz: { label: 'Sol Diz', maps: ['on_knees_sol'] },
  sag_alt_bacak: { label: 'Sağ Alt Bacak (Kaval)', maps: ['on_tibialis_sag'] },
  sol_alt_bacak: { label: 'Sol Alt Bacak (Kaval)', maps: ['on_tibialis_sol'] },
  sag_ayak: { label: 'Sağ Ayak Bileği & Ayak', maps: ['on_ankles_sag', 'on_feet_sag'] },
  sol_ayak: { label: 'Sol Ayak Bileği & Ayak', maps: ['on_ankles_sol', 'on_feet_sol'] },
  ense: { label: 'Ense / Baş Arkası', maps: ['arka_head'] },
  boyun_arka: { label: 'Boyun Arka (Servikal)', maps: ['arka_neck_sol', 'arka_neck_sag', 'hs_servikal'] },
  sag_trapez: { label: 'Sol Trapez / Omuz Arka', maps: ['arka_trapezius_sol'] },
  sol_trapez: { label: 'Sağ Trapez / Omuz Arka', maps: ['arka_trapezius_sag'] },
  ust_sirt: { label: 'Üst Sırt & Kürek Kemikleri', maps: ['arka_upper-back_sol', 'arka_upper-back_sag'] },
  orta_sirt: { label: 'Orta Sırt (Torakal)', maps: ['hs_torakal_alt'] },
  bel: { label: 'Bel (Lomber Omurga)', maps: ['arka_lower-back_sol', 'arka_lower-back_sag'] },
  sakroiliak: { label: 'Sakroiliak / Kuyruk Sokumu', maps: ['hs_sakrum'] },
  kalca: { label: 'Sol Kalça (Gluteal)', maps: ['arka_gluteal_sol'] },
  sag_kalca: { label: 'Sağ Kalça (Gluteal)', maps: ['arka_gluteal_sag'] },
  arka_bacak: { label: 'Sol Arka Uyluk (Hamstring)', maps: ['arka_hamstring_sol'] },
  sag_arka_bacak: { label: 'Sağ Arka Uyluk (Hamstring)', maps: ['arka_hamstring_sag'] },
  sol_diz_arkasi: { label: 'Sol Diz Arkası', maps: ['hs_popliteal_sol'] },
  sag_diz_arkasi: { label: 'Sağ Diz Arkası', maps: ['hs_popliteal_sag'] },
  baldir: { label: 'Sol Baldır & Aşil', maps: ['arka_calves_sol'] },
  sag_baldir: { label: 'Sağ Baldır & Aşil', maps: ['arka_calves_sag'] },
  sol_topuk: { label: 'Sol Topuk / Taban', maps: ['arka_feet_sol'] },
  sag_topuk: { label: 'Sağ Topuk / Taban', maps: ['arka_feet_sag'] },
};

/* ---------- Klinik eklem / omurga noktaları (kas yollarına göre konumlanır) ---------- */
type BBox = [number, number, number, number];
function computeHotspots(view: AnatomyView, side: View): Hotspot[] {
  const B = (id: string): BBox | undefined => view.zones.find((z) => z.id === id)?.bbox as BBox | undefined;
  const U = (ids: string[]): BBox | undefined => {
    const bs = ids.map(B).filter(Boolean) as BBox[];
    if (!bs.length) return undefined;
    return bs.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
  };
  const cx = (b: BBox) => (b[0] + b[2]) / 2;
  const cy = (b: BBox) => (b[1] + b[3]) / 2;
  const h = (b: BBox) => b[3] - b[1];
  const mid = view.mid;
  // f=0 dış kenar, f=1 orta hatta bakan iç kenar
  const toward = (b: BBox, f: number) => {
    const outerLeft = cx(b) < mid;
    const outer = outerLeft ? b[0] : b[2];
    const inner = outerLeft ? b[2] : b[0];
    return outer + (inner - outer) * f;
  };
  const out: Hotspot[] = [];
  const push = (id: string, label: string, group: AnatomyGroup, x: number | undefined, y: number | undefined) => {
    if (x === undefined || y === undefined || Number.isNaN(x) || Number.isNaN(y)) return;
    out.push({ id, label, group, side, x, y });
  };
  const SIDES = [
    { s: 'sag', tr: 'Sağ' },
    { s: 'sol', tr: 'Sol' },
  ] as const;

  if (side === 'front') {
    const head = B('on_head');
    const chest = U(['on_chest_sag', 'on_chest_sol']);
    const abs = U(['on_abs_sag', 'on_abs_sol']);
    const add = U(['on_adductors_sag', 'on_adductors_sol']);
    if (chest) push('hs_sternum', 'Göğüs Kemiği (Sternum)', 'Gövde & Sırt & Bel', mid, cy(chest) - h(chest) * 0.05);
    if (abs) push('hs_diastaz', 'Göbek Çevresi (Diastazis Rekti)', 'Gövde & Sırt & Bel', mid, abs[1] + h(abs) * 0.42);
    if (add) push('hs_pubis', 'Kasık Ortası (Simfizis Pubis)', 'Kalça & Bacak & Diz & Ayak', mid, add[1] + 10);
    for (const { s, tr } of SIDES) {
      const sign = s === 'sag' ? -1 : 1; // önden bakışta danışanın sağı ekranın solunda
      if (head) push(`hs_tme_${s}`, `${tr} Çene Eklemi (TME)`, 'Baş & Boyun', mid + sign * (head[2] - head[0]) * 0.33, head[1] + h(head) * 0.74);
      const del = B(`on_deltoids_${s}`);
      if (del) push(`hs_omuz_on_${s}`, `${tr} Omuz Ön Eklem (Bisipital Oluk)`, 'Omuz & Kol', toward(del, 0.62), del[1] + h(del) * 0.42);
      const bic = B(`on_biceps_${s}`);
      const fore = B(`on_forearm_${s}`);
      if (bic && fore) push(`hs_dirsek_on_${s}`, `${tr} Dirsek İç / Ön`, 'Omuz & Kol', cx(bic), (bic[3] + fore[1]) / 2);
      const hand = B(`on_hands_${s}`);
      if (hand) push(`hs_bilek_${s}`, `${tr} El Bileği (Karpal Tünel)`, 'Omuz & Kol', toward(hand, 0.6), hand[1] + 10);
      const quad = B(`on_quadriceps_${s}`);
      if (quad) push(`hs_kalca_on_${s}`, `${tr} Kalça Eklemi Ön / Kasık Yanı`, 'Kalça & Bacak & Diz & Ayak', toward(quad, 0.45), quad[1] + h(quad) * 0.07);
      const knee = B(`on_knees_${s}`);
      if (knee) {
        push(`hs_diz_medial_${s}`, `${tr} Diz İç Yan (Medial Menisküs)`, 'Kalça & Bacak & Diz & Ayak', toward(knee, 1.02), cy(knee) + h(knee) * 0.08);
        push(`hs_diz_lateral_${s}`, `${tr} Diz Dış Yan (Lateral / IT Bant)`, 'Kalça & Bacak & Diz & Ayak', toward(knee, -0.02), cy(knee) + h(knee) * 0.08);
      }
    }
  } else {
    const neck = U(['arka_neck_sol', 'arka_neck_sag']);
    const ub = U(['arka_upper-back_sol', 'arka_upper-back_sag']);
    const lb = U(['arka_lower-back_sol', 'arka_lower-back_sag']);
    const gl = U(['arka_gluteal_sol', 'arka_gluteal_sag']);
    if (neck) push('hs_servikal', 'Boyun Omurgası (C1–C7)', 'Baş & Boyun', mid, cy(neck) + h(neck) * 0.1);
    if (ub) {
      push('hs_torakal_ust', 'Üst Sırt Omurgası (T1–T6)', 'Gövde & Sırt & Bel', mid, ub[1] + h(ub) * 0.22);
      push('hs_torakal_alt', 'Orta Sırt Omurgası (T7–T12)', 'Gövde & Sırt & Bel', mid, ub[1] + h(ub) * 0.62);
    }
    if (lb) {
      push('hs_lomber_ust', 'Bel Omurgası (L1–L3)', 'Gövde & Sırt & Bel', mid, lb[1] + h(lb) * 0.3);
      push('hs_lomber_alt', 'Bel Alt Omurga (L4–L5 / S1)', 'Gövde & Sırt & Bel', mid, lb[1] + h(lb) * 0.78);
    }
    if (gl) {
      push('hs_sakrum', 'Sakrum', 'Gövde & Sırt & Bel', mid, gl[1] + h(gl) * 0.17);
      push('hs_koksiks', 'Kuyruk Sokumu (Koksiks)', 'Gövde & Sırt & Bel', mid, gl[1] + h(gl) * 0.4);
    }
    for (const { s, tr } of SIDES) {
      const ubs = B(`arka_upper-back_${s}`);
      if (ubs) push(`hs_skapula_${s}`, `${tr} Kürek Kemiği İç Kenarı (Rhomboid)`, 'Gövde & Sırt & Bel', toward(ubs, 0.8), ubs[1] + h(ubs) * 0.28);
      const g = B(`arka_gluteal_${s}`);
      if (g) {
        push(`hs_si_${s}`, `${tr} Sakroiliak Eklem`, 'Kalça & Bacak & Diz & Ayak', toward(g, 0.74), g[1] + h(g) * 0.15);
        push(`hs_siyatik_${s}`, `${tr} Siyatik Hattı / Piriformis`, 'Kalça & Bacak & Diz & Ayak', cx(g), g[1] + h(g) * 0.5);
        push(`hs_trokanter_${s}`, `${tr} Kalça Dış Yanı (Trokanter)`, 'Kalça & Bacak & Diz & Ayak', toward(g, 0.04), g[1] + h(g) * 0.66);
      }
      const tri = B(`arka_triceps_${s}`);
      const fa = B(`arka_forearm_${s}`);
      if (tri && fa) push(`hs_dirsek_arka_${s}`, `${tr} Dirsek Dış / Arka (Lateral Epikondil)`, 'Omuz & Kol', cx(tri), (tri[3] + fa[1]) / 2);
      const ham = B(`arka_hamstring_${s}`);
      const cal = B(`arka_calves_${s}`);
      if (ham && cal) push(`hs_popliteal_${s}`, `${tr} Diz Arkası (Popliteal)`, 'Kalça & Bacak & Diz & Ayak', cx(cal), (ham[3] + cal[1]) / 2);
      if (cal && !B(`arka_ankles_${s}`)) push(`hs_asil_${s}`, `${tr} Aşil Tendonu`, 'Kalça & Bacak & Diz & Ayak', cx(cal), cal[3] - 18);
    }
  }
  return out;
}

const HOTSPOTS: Record<Sex, Record<View, Hotspot[]>> = {
  male: { front: computeHotspots(BODY_ANATOMY.male.front, 'front'), back: computeHotspots(BODY_ANATOMY.male.back, 'back') },
  female: { front: computeHotspots(BODY_ANATOMY.female.front, 'front'), back: computeHotspots(BODY_ANATOMY.female.back, 'back') },
};

/* ---------- Etiket sözlüğü (tüm cinsiyet/görünüm + eski kimlikler) ---------- */
const LABEL_MAP: Record<string, string> = {};
const GROUP_MAP: Record<string, AnatomyGroup> = {};
(['male', 'female'] as Sex[]).forEach((sx) =>
  (['front', 'back'] as View[]).forEach((v) => {
    BODY_ANATOMY[sx][v].zones.forEach((z) => {
      LABEL_MAP[z.id] = z.label;
      GROUP_MAP[z.id] = z.group;
    });
    HOTSPOTS[sx][v].forEach((hs) => {
      LABEL_MAP[hs.id] = hs.label;
      GROUP_MAP[hs.id] = hs.group;
    });
  })
);
Object.entries(LEGACY).forEach(([id, v]) => {
  if (!LABEL_MAP[id]) LABEL_MAP[id] = v.label;
});

export function getRegionLabel(id: string): string {
  return LABEL_MAP[id] || id;
}

/** Bölge + şiddet açıklaması (rapor / analiz metinleri için) */
export function describePainAreas(ids: string[], intensity?: Record<string, number>): string {
  return ids
    .map((id) => {
      const lvl = intensity?.[id] as PainLevel | undefined;
      return lvl ? `${getRegionLabel(id)} (${LEVELS[lvl].label})` : getRegionLabel(id);
    })
    .join(', ');
}

/** Egzersiz eşleştirme için klinik kategori çıkarımı (yeni + eski kimlikler) */
export function painCategorySet(ids: string[]): Set<'diz' | 'bel' | 'kalca' | 'boyun' | 'sirt' | 'omuz' | 'kol' | 'ayak'> {
  const out = new Set<'diz' | 'bel' | 'kalca' | 'boyun' | 'sirt' | 'omuz' | 'kol' | 'ayak'>();
  const expanded = ids.flatMap((id) => [id, ...(LEGACY[id]?.maps || [])]);
  for (const id of expanded) {
    if (/knees|diz_|popliteal|quadriceps|hamstring|tibialis|_diz$|uyluk/.test(id)) out.add('diz');
    if (/lower-back|lomber|sakrum|koksiks|hs_si_|^bel$|sakroiliak/.test(id)) out.add('bel');
    if (/gluteal|trokanter|kalca|siyatik|adductors|pubis/.test(id)) out.add('kalca');
    if (/neck|servikal|tme|head|boyun|ense/.test(id)) out.add('boyun');
    if (/upper-back|torakal|skapula|sirt|arka_trapezius/.test(id)) out.add('sirt');
    if (/deltoids|omuz|trapezius|trapez/.test(id)) out.add('omuz');
    if (/biceps|triceps|forearm|hands|dirsek|bilek|ust_kol/.test(id)) out.add('kol');
    if (/ankles|feet|calves|asil|ayak|topuk|baldir/.test(id)) out.add('ayak');
  }
  return out;
}

interface BodyMapProps {
  selected: string[];
  onChange?: (next: string[]) => void;
  intensities?: Record<string, PainLevel>;
  onIntensityChange?: (next: Record<string, PainLevel>) => void;
  readOnly?: boolean;
  compact?: boolean;
  gender?: string; // 'Kadin' | 'Erkek' | ...
}

export const BodyMap: React.FC<BodyMapProps> = ({
  selected,
  onChange,
  intensities,
  onIntensityChange,
  readOnly = false,
  compact = false,
  gender,
}) => {
  const uid = useId().replace(/:/g, '');
  const [sex, setSex] = useState<Sex>(gender === 'Erkek' ? 'male' : 'female');
  const [viewMode, setViewMode] = useState<'both' | 'front' | 'back'>('both');
  const [hovered, setHovered] = useState<string | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [taps, setTaps] = useState<Record<string, { x: number; y: number; t: number; view: View }>>({});
  const svgRefs = useRef<Record<View, SVGSVGElement | null>>({ front: null, back: null });

  // Cinsiyet prop'u değişirse silueti senkronla
  const lastGender = useRef(gender);
  if (lastGender.current !== gender) {
    lastGender.current = gender;
    const next: Sex = gender === 'Erkek' ? 'male' : 'female';
    if (next !== sex) setSex(next);
  }

  // Eski kimlikleri yeni anatomik bölgelere yansıt (yalnızca görselleştirme)
  const highlighted = useMemo(() => {
    const set = new Set<string>();
    selected.forEach((id) => {
      set.add(id);
      LEGACY[id]?.maps.forEach((m) => set.add(m));
    });
    return set;
  }, [selected]);

  const levelOf = (id: string): PainLevel => {
    const direct = intensities?.[id];
    if (direct) return direct;
    const legacyOwner = selected.find((s) => LEGACY[s]?.maps.includes(id));
    return (legacyOwner && intensities?.[legacyOwner]) || 2;
  };

  const interactive = !readOnly && !!onChange;

  const toggle = (id: string, view?: View, evt?: React.MouseEvent) => {
    if (!interactive || !onChange) return;
    if (selected.includes(id)) {
      onChange(selected.filter((s) => s !== id));
      if (intensities?.[id] && onIntensityChange) {
        const next = { ...intensities };
        delete next[id];
        onIntensityChange(next);
      }
      if (active === id) setActive(null);
      return;
    }
    onChange([...selected, id]);
    if (onIntensityChange) onIntensityChange({ ...(intensities || {}), [id]: 2 });
    setActive(id);
    // Dokunulan noktayı SVG koordinatına çevir → zonklama halkası tam parmağın altında
    const svg = view ? svgRefs.current[view] : null;
    if (view && svg && evt && typeof svg.createSVGPoint === 'function') {
      const pt = svg.createSVGPoint();
      pt.x = evt.clientX;
      pt.y = evt.clientY;
      const ctm = svg.getScreenCTM();
      if (ctm) {
        const p = pt.matrixTransform(ctm.inverse());
        setTaps((prev) => ({ ...prev, [id]: { x: p.x, y: p.y, t: Date.now(), view } }));
      }
    }
  };

  const setLevel = (id: string, lvl: PainLevel) => {
    if (!onIntensityChange) return;
    onIntensityChange({ ...(intensities || {}), [id]: lvl });
  };

  const clearAll = () => {
    if (!onChange) return;
    onChange([]);
    onIntensityChange?.({});
    setActive(null);
    setTaps({});
  };

  const animate = !compact;

  const renderBody = (view: View) => {
    const data = BODY_ANATOMY[sex][view];
    const hotspots = HOTSPOTS[sex][view];
    const [, , vbW, vbH] = data.viewBox.split(' ').map(Number);
    const title = view === 'front' ? 'Ön Görünüm' : 'Arka Görünüm';
    const leftHint = view === 'front' ? 'SAĞ' : 'SOL';
    const rightHint = view === 'front' ? 'SOL' : 'SAĞ';
    const hsR = 16;
    const isHidden = !compact && viewMode !== 'both' && viewMode !== view;
    if (isHidden) return null;

    // Seçili bölgeler için zonklama merkezi (dokunulan nokta yoksa bölge merkezi)
    const pulseCenters: { id: string; x: number; y: number; lvl: PainLevel }[] = [];
    data.zones.forEach((z) => {
      if (!highlighted.has(z.id)) return;
      const tap = taps[z.id];
      const x = tap && tap.view === view ? tap.x : (z.bbox[0] + z.bbox[2]) / 2;
      const y = tap && tap.view === view ? tap.y : (z.bbox[1] + z.bbox[3]) / 2;
      pulseCenters.push({ id: z.id, x, y, lvl: levelOf(z.id) });
    });

    return (
      <div key={view} className="flex flex-col items-center w-full min-w-0 overflow-hidden">
        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#25423B] mb-1.5">{title}</div>
        <div className="relative w-full min-w-0 flex justify-center">
          <span className="absolute top-[18%] left-1 sm:left-2 text-[9px] sm:text-[10px] font-bold text-[#6E7A75] tracking-wider">{leftHint}</span>
          <span className="absolute top-[18%] right-1 sm:right-2 text-[9px] sm:text-[10px] font-bold text-[#6E7A75] tracking-wider">{rightHint}</span>
          <svg
            ref={(el) => {
              svgRefs.current[view] = el;
            }}
            viewBox={data.viewBox}
            preserveAspectRatio="xMidYMid meet"
            style={{ aspectRatio: `${vbW} / ${vbH}`, width: '100%', height: 'auto' }}
            className={
              compact
                ? 'max-w-[130px] select-none'
                : viewMode === 'both'
                  ? 'max-w-[270px] sm:max-w-[260px] select-none touch-manipulation'
                  : 'max-w-[320px] select-none touch-manipulation'
            }
            role="img"
            aria-label={`Ağrı haritası – ${title}`}
          >
            <defs>
              <radialGradient id={`${uid}-bg-${view}`} cx="50%" cy="40%" r="65%">
                <stop offset="0%" stopColor="#FAF6F0" />
                <stop offset="100%" stopColor="#E6DDD0" />
              </radialGradient>
              <filter id={`${uid}-glow`} x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="7" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Siluet arka planı (net görünür kontur) */}
            {data.outline && (
              <path
                d={data.outline}
                fill={`url(#${uid}-bg-${view})`}
                stroke="#7A8A84"
                strokeWidth={2.4}
                vectorEffect="non-scaling-stroke"
              />
            )}
            {data.decor.map((d, i) => (
              <path key={`decor-${i}`} d={d} fill="#B8AC9B" pointerEvents="none" />
            ))}

            {/* Anatomik kas bölgeleri */}
            {data.zones.map((z) => {
              const isSel = highlighted.has(z.id);
              const isHover = hovered === z.id;
              const lvl = levelOf(z.id);
              const fill = isSel ? LEVELS[lvl].fill : isHover ? '#F5CDBF' : '#D9D0C3';
              const stroke = isSel ? LEVELS[lvl].stroke : isHover ? '#C94A38' : '#FAF8F5';
              return (
                <g
                  key={z.id}
                  onClick={(e) => toggle(z.id, view, e)}
                  onMouseEnter={() => interactive && setHovered(z.id)}
                  onMouseLeave={() => interactive && setHovered(null)}
                  className={interactive ? 'cursor-pointer' : ''}
                  filter={isSel && animate ? `url(#${uid}-glow)` : undefined}
                >
                  <title>{z.label}</title>
                  {z.paths.map((d, i) => (
                    <path
                      key={i}
                      d={d}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSel ? 1.6 : 1.1}
                      vectorEffect="non-scaling-stroke"
                      strokeLinejoin="round"
                      className={isSel && animate ? 'bm-throb' : 'transition-[fill] duration-150'}
                      style={isSel && animate ? { animationDuration: LEVELS[lvl].dur } : undefined}
                    />
                  ))}
                </g>
              );
            })}

            {/* Omurga kılavuz çizgisi (arka) */}
            {view === 'back' && hotspots.some((h) => h.id === 'hs_servikal') && (
              <line
                x1={data.mid}
                x2={data.mid}
                y1={hotspots.find((h) => h.id === 'hs_servikal')!.y}
                y2={hotspots.find((h) => h.id === 'hs_koksiks')?.y || 0}
                stroke="#3B665B"
                strokeOpacity={0.35}
                strokeWidth={2}
                strokeDasharray="6 7"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            )}

            {/* Zonklama halkaları (seçili kas bölgeleri) */}
            {animate &&
              pulseCenters.map((p) => (
                <g key={`pulse-${p.id}`} pointerEvents="none">
                  <circle cx={p.x} cy={p.y} r={22} fill="none" stroke={LEVELS[p.lvl].fill} strokeWidth={5} className="bm-ripple" style={{ animationDuration: LEVELS[p.lvl].dur }} />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={22}
                    fill="none"
                    stroke={LEVELS[p.lvl].fill}
                    strokeWidth={4}
                    className="bm-ripple"
                    style={{ animationDuration: LEVELS[p.lvl].dur, animationDelay: `calc(${LEVELS[p.lvl].dur} / 2)` }}
                  />
                  <circle cx={p.x} cy={p.y} r={9} fill="#FFFFFF" stroke={LEVELS[p.lvl].stroke} strokeWidth={4} />
                </g>
              ))}
            {!animate &&
              pulseCenters.map((p) => (
                <circle key={`dot-${p.id}`} cx={p.x} cy={p.y} r={10} fill="#FFFFFF" stroke={LEVELS[p.lvl].stroke} strokeWidth={4} pointerEvents="none" />
              ))}

            {/* Klinik eklem & omurga noktaları */}
            {hotspots.map((hs) => {
              const isSel = highlighted.has(hs.id);
              if (!interactive && !isSel) return null;
              const isHover = hovered === hs.id;
              const lvl = levelOf(hs.id);
              const tap = taps[hs.id];
              return (
                <g
                  key={hs.id}
                  onClick={(e) => toggle(hs.id, view, e)}
                  onMouseEnter={() => interactive && setHovered(hs.id)}
                  onMouseLeave={() => interactive && setHovered(null)}
                  className={interactive ? 'cursor-pointer' : ''}
                >
                  <title>{hs.label}</title>
                  {isSel && animate && (
                    <>
                      <circle cx={hs.x} cy={hs.y} r={hsR} fill={LEVELS[lvl].fill} className="bm-ripple" style={{ animationDuration: LEVELS[lvl].dur }} />
                      <circle
                        cx={hs.x}
                        cy={hs.y}
                        r={hsR}
                        fill={LEVELS[lvl].fill}
                        className="bm-ripple"
                        style={{ animationDuration: LEVELS[lvl].dur, animationDelay: `calc(${LEVELS[lvl].dur} / 2)` }}
                      />
                    </>
                  )}
                  {tap && isSel && animate && Date.now() - tap.t < 1500 && (
                    <circle cx={hs.x} cy={hs.y} r={hsR} fill="none" stroke={LEVELS[lvl].fill} strokeWidth={6} className="bm-burst" />
                  )}
                  {/* geniş, görünmez dokunma alanı */}
                  <circle cx={hs.x} cy={hs.y} r={hsR + 6} fill="transparent" />
                  <circle
                    cx={hs.x}
                    cy={hs.y}
                    r={isSel ? hsR : isHover ? hsR + 2 : hsR - 3}
                    fill={isSel ? LEVELS[lvl].fill : '#FFFFFF'}
                    fillOpacity={isSel ? 1 : 0.92}
                    stroke={isSel ? '#FFFFFF' : isHover ? '#C94A38' : '#C8A97E'}
                    strokeWidth={isSel ? 4 : 3.2}
                    strokeDasharray={isSel ? undefined : '5 4'}
                    className="transition-all duration-150"
                  />
                  {!isSel && <circle cx={hs.x} cy={hs.y} r={3.5} fill={isHover ? '#C94A38' : '#B08F62'} pointerEvents="none" />}
                </g>
              );
            })}

            {/* Dokunma anı patlama efekti (kas bölgeleri) */}
            {animate &&
              Object.entries(taps)
                .filter(([id, t]) => t.view === view && highlighted.has(id) && Date.now() - t.t < 1500 && !id.startsWith('hs_'))
                .map(([id, t]) => (
                  <circle key={`burst-${id}-${t.t}`} cx={t.x} cy={t.y} r={18} fill="none" stroke={LEVELS[levelOf(id)].fill} strokeWidth={6} className="bm-burst" pointerEvents="none" />
                ))}
          </svg>
        </div>
      </div>
    );
  };

  /* -------- Listeden seçim için tüm bölgeler (seçili cinsiyet) -------- */
  const allOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: { id: string; label: string; group: AnatomyGroup; kind: 'kas' | 'nokta' }[] = [];
    (['front', 'back'] as View[]).forEach((v) => {
      BODY_ANATOMY[sex][v].zones.forEach((z) => {
        if (seen.has(z.id)) return;
        seen.add(z.id);
        list.push({ id: z.id, label: `${z.label}${v === 'back' ? '' : ''}`, group: z.group, kind: 'kas' });
      });
      HOTSPOTS[sex][v].forEach((hs) => {
        if (seen.has(hs.id)) return;
        seen.add(hs.id);
        list.push({ id: hs.id, label: hs.label, group: hs.group, kind: 'nokta' });
      });
    });
    return list;
  }, [sex]);

  const normalize = (s: string) =>
    s
      .toLocaleLowerCase('tr-TR')
      .replace(/ı/g, 'i')
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ş/g, 's')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c');
  const filtered = query.trim() ? allOptions.filter((o) => normalize(o.label).includes(normalize(query.trim()))) : allOptions;

  const groups: AnatomyGroup[] = ['Baş & Boyun', 'Omuz & Kol', 'Gövde & Sırt & Bel', 'Kalça & Bacak & Diz & Ayak'];
  const activeId = active && selected.includes(active) ? active : null;

  return (
    <div className="space-y-4">
      {/* Üst kontrol çubuğu — HEM Admin (readOnly) HEM Danışan tarafında Siluet & Ön/Arka seçimi görünür! */}
      {!compact && (
        <div className="rounded-2xl bg-gradient-to-r from-[#F3F7F5] to-[#FAF8F5] border border-[#DDE7E2] px-3.5 py-3 space-y-2.5">
          {interactive && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[#25423B] font-medium leading-relaxed min-h-[18px]">
                {hovered ? (
                  <>
                    Dokunun: <strong className="text-[#C94A38]">{getRegionLabel(hovered)}</strong>
                  </>
                ) : activeId ? (
                  <>
                    ✓ <strong className="text-[#B01E14]">{getRegionLabel(activeId)}</strong> işaretlendi — aşağıdan şiddetini seçin
                  </>
                ) : (
                  <>Ağrı, sızı, uyuşma veya gerginlik hissettiğiniz <strong>tüm kas bölgelerine ve eklem noktalarına</strong> dokunun.</>
                )}
              </div>
              <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#DDE7E2] text-[11px] font-bold text-[#3B665B]">
                <span className="w-2 h-2 rounded-full bg-[#DE4A36] animate-pulse" /> {selected.length} bölge
              </span>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full bg-white border border-[#DDD6CC] p-0.5 text-[11px] font-bold">
              {(['female', 'male'] as Sex[]).map((sx) => (
                <button
                  key={sx}
                  type="button"
                  onClick={() => setSex(sx)}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${sex === sx ? 'bg-[#3B665B] text-white' : 'text-[#5C6763]'}`}
                >
                  {sx === 'female' ? 'Kadın' : 'Erkek'}
                </button>
              ))}
            </div>
            <div className="inline-flex rounded-full bg-white border border-[#DDD6CC] p-0.5 text-[11px] font-bold">
              {(
                [
                  { id: 'both', label: 'Ön + Arka' },
                  { id: 'front', label: 'Ön' },
                  { id: 'back', label: 'Arka' },
                ] as const
              ).map((vm) => (
                <button
                  key={vm.id}
                  type="button"
                  onClick={() => setViewMode(vm.id)}
                  className={`px-2.5 py-1 rounded-full cursor-pointer transition-colors ${
                    viewMode === vm.id ? 'bg-[#C8A97E] text-white' : 'text-[#5C6763]'
                  }`}
                >
                  {vm.label}
                </button>
              ))}
            </div>
            {!interactive && (
              <span className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-[#DDE7E2] text-[11px] font-bold text-[#3B665B]">
                <span className="w-2 h-2 rounded-full bg-[#DE4A36]" /> {selected.length} bölge
              </span>
            )}
            {interactive && selected.length > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#9E3223] hover:bg-[#FDF4F2] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Temizle
              </button>
            )}
          </div>
        </div>
      )}

      {/* Anatomik görünümler — Ön ve Arka HER ZAMAN görünür */}
      <div
        className={`grid ${
          compact
            ? 'grid-cols-2 gap-2 p-2'
            : viewMode === 'both'
              ? 'grid-cols-1 sm:grid-cols-2 gap-4 p-3 sm:p-4'
              : 'grid-cols-1 gap-4 p-3 sm:p-5'
        } bg-[#FAF8F5] rounded-3xl border border-[#E5E0D8] justify-items-center overflow-hidden`}
      >
        {renderBody('front')}
        {renderBody('back')}
      </div>

      {/* Lejant */}
      {!compact && (
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-[#5C6763]">
          {([1, 2, 3] as PainLevel[]).map((l) => (
            <span key={l} className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full" style={{ background: LEVELS[l].fill }} /> {LEVELS[l].label}
            </span>
          ))}
          {interactive && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full border-2 border-dashed border-[#C8A97E] bg-white" /> Eklem / omurga noktası
            </span>
          )}
        </div>
      )}

      {/* Seçili bölgeler + şiddet */}
      {selected.length > 0 && (
        <div className="bg-[#FDF4F2] border border-[#F2CFC9] rounded-2xl p-3.5 space-y-3">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#9E3223]">Seçili Ağrı Bölgeleri ({selected.length})</div>
          <div className="flex flex-wrap gap-1.5">
            {selected.map((id) => {
              const lvl = levelOf(id);
              const isActive = activeId === id;
              return (
                <span
                  key={id}
                  onClick={() => interactive && setActive(id)}
                  className={`inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full text-xs font-bold text-white shadow-xs ${interactive ? 'cursor-pointer' : ''} ${isActive ? 'ring-2 ring-offset-1 ring-[#1C352E]' : ''}`}
                  style={{ background: LEVELS[lvl].fill }}
                >
                  {getRegionLabel(id)}
                  {intensities?.[id] && <span className="text-[10px] font-semibold opacity-90">• {LEVELS[lvl].label}</span>}
                  {interactive && (
                    <button
                      type="button"
                      aria-label="Kaldır"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggle(id);
                      }}
                      className="hover:bg-white/25 rounded-full p-0.5 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              );
            })}
          </div>
          {interactive && onIntensityChange && activeId && (
            <div className="flex flex-wrap items-center gap-2 bg-white rounded-xl border border-[#F2CFC9] px-3 py-2">
              <span className="text-[11px] font-bold text-[#4A2520]">{getRegionLabel(activeId)} – ağrı şiddeti:</span>
              {([1, 2, 3] as PainLevel[]).map((l) => {
                const on = levelOf(activeId) === l;
                return (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLevel(activeId, l)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer transition-all ${on ? 'text-white shadow-sm' : 'bg-white text-[#4A5551]'}`}
                    style={on ? { background: LEVELS[l].fill, borderColor: LEVELS[l].fill } : { borderColor: '#E7C9C2' }}
                  >
                    {LEVELS[l].label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Listeden arama & hızlı seçim */}
      {interactive && (
        <details className="bg-white rounded-2xl border border-[#E5E0D8] p-3.5 group">
          <summary className="text-xs font-bold text-[#3B665B] cursor-pointer select-none">
            Bölgeyi bulamadınız mı? Listeden ara & seç ({allOptions.length} bölge)
          </summary>
          <div className="mt-3 space-y-3">
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#DDD6CC] bg-[#FAF8F5]">
              <Search className="w-4 h-4 text-[#7C8A85]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ara: diz, bel, L4, kürek, çene..."
                className="flex-1 bg-transparent outline-none text-sm"
              />
            </label>
            {groups.map((grp) => {
              const items = filtered.filter((o) => o.group === grp);
              if (!items.length) return null;
              return (
                <div key={grp} className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#5C6763]">{grp}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((o) => {
                      const on = selected.includes(o.id);
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => toggle(o.id)}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                            on ? 'bg-[#DE4A36] text-white border-[#DE4A36]' : 'bg-[#FAF8F5] text-[#4A5551] border-[#DDD6CC] hover:border-[#C94A38]'
                          }`}
                        >
                          {o.kind === 'nokta' ? '◎ ' : ''}
                          {o.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      )}

      {!compact && (
        <p className="text-[10px] text-center text-[#A3ACA8]">
          Anatomik çizim: react-native-body-highlighter (MIT) • Klinik bölge haritalaması: Fzt. Hilal Kaleli
        </p>
      )}
    </div>
  );
};
