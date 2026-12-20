/*
 * Generates src/data/bodyAnatomy.ts from the MIT-licensed
 * react-native-body-highlighter (HichamELBSI) anatomical SVG path assets.
 * Usage: node scripts/gen-body-anatomy.cjs <path-to-package/dist>
 */
const fs = require('fs');
const path = require('path');

const dist = process.argv[2];
if (!dist) throw new Error('dist path required');

// ---- Approximate path bbox (control-point hull, good enough for centroids) ----
function bbox(d) {
  let pos = 0;
  const skip = () => { while (pos < d.length && /[\s,]/.test(d[pos])) pos++; };
  const peekIsNum = () => { skip(); return pos < d.length && /[-+.\d]/.test(d[pos]); };
  const readNum = () => {
    skip();
    const m = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(d.slice(pos));
    if (!m) throw new Error('bad number at ' + pos + ' in ' + d.slice(pos, pos + 20));
    pos += m[0].length; return parseFloat(m[0]);
  };
  const readFlag = () => { skip(); const c = d[pos++]; return c === '1' ? 1 : 0; };
  let cmd = '', x = 0, y = 0, sx = 0, sy = 0;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const add = (px, py) => { minX = Math.min(minX, px); maxX = Math.max(maxX, px); minY = Math.min(minY, py); maxY = Math.max(maxY, py); };
  const num = readNum;
  while (true) {
    skip();
    if (pos >= d.length) break;
    if (!peekIsNum()) cmd = d[pos++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const bx = rel ? x : 0, by = rel ? y : 0;
    if (C === 'M' || C === 'L' || C === 'T') {
      x = bx + num(); y = by + num(); add(x, y);
      if (C === 'M') { sx = x; sy = y; cmd = rel ? 'l' : 'L'; }
    } else if (C === 'H') { x = bx + num(); add(x, y); }
    else if (C === 'V') { y = (rel ? y : 0) + num(); add(x, y); }
    else if (C === 'C') { add(bx + num(), by + num()); add(bx + num(), by + num()); x = bx + num(); y = by + num(); add(x, y); }
    else if (C === 'S' || C === 'Q') { add(bx + num(), by + num()); x = bx + num(); y = by + num(); add(x, y); }
    else if (C === 'A') { num(); num(); num(); readFlag(); readFlag(); x = bx + num(); y = by + num(); add(x, y); }
    else if (C === 'Z') { x = sx; y = sy; }
    else { throw new Error('unknown cmd ' + cmd); }
  }
  return [minX, minY, maxX, maxY];
}
const union = (bs) => bs.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);

const LABELS = {
  front: {
    head: 'Baş / Yüz', neck: 'Boyun (Ön)', trapezius: 'Trapez (Omuz Üstü)', deltoids: 'Omuz (Ön Deltoid)',
    chest: 'Göğüs (Pektoral)', biceps: 'Üst Kol Ön (Biseps)', triceps: 'Üst Kol İç (Triseps)', forearm: 'Önkol',
    hands: 'El & Parmaklar', abs: 'Karın (Rektus)', obliques: 'Yan Karın / Kaburga Altı (Oblik)',
    adductors: 'İç Uyluk / Kasık (Addüktör)', quadriceps: 'Ön Uyluk (Kuadriseps)', knees: 'Diz (Ön / Patella)',
    tibialis: 'Kaval Kemiği (Tibialis)', calves: 'Baldır (İç Yan)', ankles: 'Ayak Bileği', feet: 'Ayak Üstü / Parmaklar',
  },
  back: {
    head: 'Baş Arkası', neck: 'Ense / Boyun Arka', trapezius: 'Trapez (Sırt Üstü)', deltoids: 'Omuz (Arka Deltoid)',
    'upper-back': 'Sırt / Kürek Kemiği', 'lower-back': 'Bel (Lomber Kaslar)', triceps: 'Üst Kol Arka (Triseps)',
    forearm: 'Önkol Arka', hands: 'El Sırtı', gluteal: 'Kalça (Gluteal)', adductors: 'İç Uyluk Arka',
    hamstring: 'Arka Uyluk (Hamstring)', calves: 'Baldır (Gastroknemius)', ankles: 'Aşil / Topuk Arkası', feet: 'Topuk / Taban',
  },
};
const GROUP = {
  head: 'Baş & Boyun', neck: 'Baş & Boyun', trapezius: 'Omuz & Kol', deltoids: 'Omuz & Kol', biceps: 'Omuz & Kol',
  triceps: 'Omuz & Kol', forearm: 'Omuz & Kol', hands: 'Omuz & Kol', chest: 'Gövde & Sırt & Bel', abs: 'Gövde & Sırt & Bel',
  obliques: 'Gövde & Sırt & Bel', 'upper-back': 'Gövde & Sırt & Bel', 'lower-back': 'Gövde & Sırt & Bel',
  gluteal: 'Kalça & Bacak & Diz & Ayak', adductors: 'Kalça & Bacak & Diz & Ayak', quadriceps: 'Kalça & Bacak & Diz & Ayak',
  hamstring: 'Kalça & Bacak & Diz & Ayak', knees: 'Kalça & Bacak & Diz & Ayak', tibialis: 'Kalça & Bacak & Diz & Ayak',
  calves: 'Kalça & Bacak & Diz & Ayak', ankles: 'Kalça & Bacak & Diz & Ayak', feet: 'Kalça & Bacak & Diz & Ayak',
};

function readWrapper(file) {
  const s = fs.readFileSync(path.join(dist, 'components', file), 'utf8');
  const vb = s.match(/side === "front" \? "([^"]+)" : "([^"]+)"/);
  const outline = {};
  for (const side of ['front', 'back']) {
    const re = new RegExp('side === "' + side + '" && \\(<react_native_svg_1\\.Path[^>]*?d="([^"]+)"');
    const m = s.match(re);
    outline[side] = m ? m[1] : '';
  }
  return { viewBox: { front: vb[1], back: vb[2] }, outline };
}

function buildView(assetFile, side, wrapper) {
  const mod = require(path.join(dist, 'assets', assetFile));
  const parts = mod[Object.keys(mod)[0]];
  const prefix = side === 'front' ? 'on' : 'arka';
  const all = union(parts.flatMap((p) => [...(p.path.common || []), ...(p.path.left || []), ...(p.path.right || [])]).map(bbox));
  const mid = (all[0] + all[2]) / 2;
  const zones = [];
  const decor = []; // non-clickable (hair)
  for (const p of parts) {
    if (p.slug === 'hair') { decor.push(...(p.path.common || [])); continue; }
    const label = LABELS[side][p.slug] || p.slug;
    const group = GROUP[p.slug] || 'Gövde & Sırt & Bel';
    const common = p.path.common || [];
    if (common.length) {
      const b = union(common.map(bbox));
      zones.push({ id: `${prefix}_${p.slug}`, slug: p.slug, label, group, side, paths: common, bbox: b.map((v) => +v.toFixed(1)) });
    }
    for (const key of ['left', 'right']) {
      const arr = p.path[key] || [];
      if (!arr.length) continue;
      const b = union(arr.map(bbox));
      const cx = (b[0] + b[2]) / 2;
      // Anatomical side: front view mirrors (viewer-left = patient right); back view does not.
      const viewerLeft = cx < mid;
      const anat = side === 'front' ? (viewerLeft ? 'sag' : 'sol') : (viewerLeft ? 'sol' : 'sag');
      const anatTr = anat === 'sag' ? 'Sağ' : 'Sol';
      zones.push({ id: `${prefix}_${p.slug}_${anat}`, slug: p.slug, label: `${anatTr} ${label}`, group, side, paths: arr, bbox: b.map((v) => +v.toFixed(1)) });
    }
  }
  return { viewBox: wrapper.viewBox[side], outline: wrapper.outline[side], decor, mid: +mid.toFixed(1), zones };
}

const male = readWrapper('SvgMaleWrapper.js');
const female = readWrapper('SvgFemaleWrapper.js');
const data = {
  male: { front: buildView('bodyFront.js', 'front', male), back: buildView('bodyBack.js', 'back', male) },
  female: { front: buildView('bodyFemaleFront.js', 'front', female), back: buildView('bodyFemaleBack.js', 'back', female) },
};

const out = `/* AUTO-GENERATED by scripts/gen-body-anatomy.cjs — do not edit by hand.
 * Anatomical SVG paths: react-native-body-highlighter v3.2.0 (MIT License,
 * Copyright (c) HichamELBSI — https://github.com/HichamELBSI/react-native-body-highlighter).
 * Turkish clinical labels & anatomical left/right mapping: Fzt. Hilal Kaleli portal.
 */
export type AnatomyGroup = 'Baş & Boyun' | 'Omuz & Kol' | 'Gövde & Sırt & Bel' | 'Kalça & Bacak & Diz & Ayak';
export interface AnatomyZone { id: string; slug: string; label: string; group: AnatomyGroup; side: 'front' | 'back'; paths: string[]; bbox: [number, number, number, number]; }
export interface AnatomyView { viewBox: string; outline: string; decor: string[]; mid: number; zones: AnatomyZone[]; }
export const BODY_ANATOMY: Record<'male' | 'female', Record<'front' | 'back', AnatomyView>> = ${JSON.stringify(data)} as Record<'male' | 'female', Record<'front' | 'back', AnatomyView>>;
`;
const target = path.join(__dirname, '..', 'src', 'data', 'bodyAnatomy.ts');
fs.writeFileSync(target, out, 'utf8');
for (const g of ['male', 'female']) for (const s of ['front', 'back']) {
  const v = data[g][s];
  console.log(g, s, 'mid', v.mid, 'vb', v.viewBox, 'zones', v.zones.length);
  console.log('  ' + v.zones.map((z) => z.id + '[' + z.bbox.map(Math.round).join(',') + ']').join(' '));
}
console.log('bytes', out.length);
