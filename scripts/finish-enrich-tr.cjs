const fs = require('node:fs');
const path = require('node:path');

const DATA_PATH = path.resolve(__dirname, '../public/data/exercisedb-gifs.json');
const CACHE_PATH = path.resolve(__dirname, '.enrich-cache.json');

const EN_RE =
  /\b(stand|sit|lie|place|hold|keep|lower|raise|push|pull|bend|extend|return|starting|position|shoulder|knees|feet|hands|arms|back|chest|repeat|slowly|inhale|exhale|barbell|dumbbell|cable|bench|floor|engage|slightly|toward|towards|straight|apart|hips|torso|elbows|wrists|ankles)\b/i;

const MUSCLE_TR = {
  abs: 'karın (core)',
  abductors: 'kalça dış açıcı (abdüktör)',
  adductors: 'iç bacak (addüktör)',
  biceps: 'ön kol (biseps)',
  calves: 'baldır',
  'cardiovascular system': 'kardiyovasküler sistem',
  delts: 'omuz (deltoid)',
  forearms: 'önkol',
  glutes: 'kalça (gluteus)',
  hamstrings: 'arka bacak (hamstring)',
  lats: 'sırt yan (latissimus dorsi)',
  'levator scapulae': 'boyun ve kürek kemiği kaldırıcı',
  pectorals: 'göğüs (pektoral)',
  quads: 'ön bacak (kuadriseps)',
  'serratus anterior': 'serratus anterior',
  spine: 'omurga stabilizatörleri',
  traps: 'trapez',
  triceps: 'arka kol (triseps)',
  'upper back': 'üst sırt',
};

function muscleTr(raw) {
  const k = String(raw || '').toLowerCase().trim();
  return MUSCLE_TR[k] || raw || 'hedef kas grubu';
}

function buildPatternCaution(ex) {
  const name = `${ex.englishName || ''} ${ex.name || ''}`.toLowerCase();
  const region = (ex.region || '').toLowerCase();
  const pregNote = ex.pregnancySafe
    ? ' Hamilelikte güvenli kategorisindedir; nefesinizi tutmadan uygulayın.'
    : ' Hamilelikte hekim/fizyoterapist onayı olmadan uygulanmamalıdır.';

  if (/squat|çömel/.test(name)) {
    return `Diz kapaklarınızın ayak parmak uçlarınızla aynı yönde kalmasına dikkat edin; ağırlığı topuk ve orta ayağa dağıtıp belinizi çukurlaştırmayın.${pregNote}`;
  }
  if (/lunge|split squat/.test(name)) {
    return `Ön dizin içe çökmesini engelleyin ve gövdenizi dik tutun; menisküs hassasiyetinde adım aralığını ve iniş derinliğini azaltın.${pregNote}`;
  }
  if (/deadlift|romanian|rdl|good morning|hinge/.test(name)) {
    return `Hareketi belden değil kalçadan başlatın; omurga boyunca nötr çizgiyi koruyun ve bacağa yayılan ağrı olursa durun.${pregNote}`;
  }
  if (/press|bench|push-up|push up|şınav|dip/.test(name)) {
    return `Omuz başlarını kulaklardan uzak tutun, dirsekleri aşırı dışa açmadan ve belinizi aşırı çukurlaştırmadan itin.${pregNote}`;
  }
  if (/row|kürek|pull-up|pulldown|chin-up|barfiks/.test(name)) {
    return `Çekişi kollarla değil kürek kemiklerinizi birbirine yaklaştırarak başlatın; gövdeyi geriye savurmayın.${pregNote}`;
  }
  if (/curl/.test(name)) {
    return `Dirseklerinizi gövdenizin yanında sabit tutun, belden momentum almadan kontrollü kaldırıp indirin.${pregNote}`;
  }
  if (/extension|kickback|skull|tricep/.test(name)) {
    return `Üst kolunuzu sabit tutun ve dirsek eklemini sertçe kilitlemekten kaçınarak ağrısız açıda çalışın.${pregNote}`;
  }
  if (/lateral raise|front raise|fly|açış|raise/.test(name)) {
    return `Omuzda sıkışma ağrısı olmaması için omuz hizasını kontrollü kullanın ve boyun/üst trapez kaslarınızı sıkmayın.${pregNote}`;
  }
  if (/stretch|esnet|pose|pozu/.test(name)) {
    return `Keskin batma veya uyuşma noktasına zorlamayın; hafif ve rahatlatıcı gerginlikte derin nefeslerle bekleyin.${pregNote}`;
  }
  if (/plank|bird dog|dead bug|hollow|hold|izometrik/.test(name)) {
    return `Belinizin aşağı sarkmasına veya aşırı çukurlaşmasına izin vermeyin; düzenli diyafram nefesini sürdürün.${pregNote}`;
  }
  if (/bridge|köprü|thrust/.test(name)) {
    return `Gücü belden değil kalça ve topuklardan alın; tepede aşırı bel çukuru oluşturmadan kontrolü koruyun.${pregNote}`;
  }
  if (/twist|rotation|rotasyon/.test(name)) {
    return `Dönüşü ani savurma olmadan üst sırt/gövde kontrolüyle yapın; akut bel fıtığında açıyı küçültün.${pregNote}`;
  }
  if (/crunch|sit-up|leg raise|mekik|v-up/.test(name)) {
    return `Boynunuzu ellerinizle çekmeyin; çene ile göğüs arasında yumuşak boşluk bırakıp belinizi koruyun.${pregNote}`;
  }
  if (/shrug/.test(name)) {
    return `Omuzlarınızı geriye yuvarlamadan dikey eksende kontrollü kaldırın; boynunuzu öne itmeyin.${pregNote}`;
  }
  if (/calf|baldır|ankle|ayak/.test(name)) {
    return `Denge için gerekirse sabit bir destek alın; topukları sertçe bırakmadan yavaşça indirin.${pregNote}`;
  }
  if (region.includes('boyun')) {
    return `Ani baş hareketlerinden kaçının; kolda uyuşma veya baş dönmesi hissederseniz hareketi sonlandırın.${pregNote}`;
  }
  if (region.includes('omuz')) {
    return `Omuz önünde sıkışma veya batma hissederseniz hareket açısını küçültün ve direnci azaltın.${pregNote}`;
  }
  if (region.includes('bel') || region.includes('omurga')) {
    return `Belde keskin ağrı veya bacağa yayılan uyuşma olursa hareketi durdurun; omurgayı nötr hizada tutun.${pregNote}`;
  }
  if (region.includes('diz') || region.includes('bacak')) {
    return `Diz kapağında batma veya eklemde kilitlenme hissi olursa açıyı azaltıp kontrolü önceliklendirin.${pregNote}`;
  }
  return `${ex.region} bölgesini ağrısız eklem açıklığında çalıştırın; eklemde keskin batma veya 3/10 üzeri ağrı olursa durun.${pregNote}`;
}

function buildClinicianNote(ex) {
  const mTr = muscleTr(ex.muscle);
  const name = `${ex.englishName || ''} ${ex.name || ''}`.toLowerCase();
  const eq = ex.equipment && ex.equipment !== 'Ekipmansız' ? ` ${ex.equipment} kullanırken` : '';
  if (/stretch|esnet|pose|pozu/.test(name)) {
    return `${mTr} bölgesindeki gerginliği nazikçe açmak için her nefes verişte biraz daha gevşemeye odaklanın; esnemede acele etmek yerine 25–30 saniye sakin kalın.`;
  }
  if (/plank|bird dog|dead bug|hold|izometrik/.test(name)) {
    return `Süreden çok kalite önemlidir; alt karnınızı hafifçe aktif tutup omuzlarınızı rahat bırakarak ${mTr} kontrolünü hissedin.`;
  }
  if (/row|kürek|pulldown|pull-up|band pull/.test(name)) {
    return `Son noktada kürek kemiklerinizi 1–2 saniye sıkıştırıp${eq} başlangıca yavaş dönmeniz dik duruşunuzu çok daha hızlı güçlendirir.`;
  }
  if (/squat|lunge|deadlift|bridge|thrust|hip/.test(name)) {
    return `Hareketi yavaş indirip güçlü ama kontrollü kalkmak ${mTr} kaslarını koruyarak çalıştırır; nefesinizi zorlanma anında verin.`;
  }
  if (/press|push-up|şınav|raise|fly|curl|extension|tricep/.test(name)) {
    return `${eq ? eq.trim() + ', ' : ''}${mTr} kasındaki kontrollü gerilimi hissederek 2 saniyede kaldırıp 3 saniyede indirmeye özen gösterin; omuz başlarınızı sakin tutun.`;
  }
  if (/calf|baldır|ankle/.test(name)) {
    return `Özellikle gün sonunda dolaşımı canlandırmak için topukların tepe noktasında 2 saniye bekleyip yumuşakça inin.`;
  }
  return `${mTr} aktivasyonunda hız değil doğru form belirleyicidir; hareket boyunca nefes ritminizi koruyup omurganızı uzun ve dengeli tutun.`;
}

function polishTurkish(str) {
  return String(str || '')
    .replace(/\s+/g, ' ')
    .replace(/tuzaklar/gi, 'trapez kasları')
    .replace(/başlangıç pozisyonuna yavaşça geri dönün/gi, 'başlangıç pozisyonuna kontrollü şekilde dönün')
    .replace(/tekrarlayın\.?$/i, 'belirtilen tekrar sayısında uygulayın.')
    .trim();
}

async function translateBatch(texts) {
  const sep = '\n###SEP###\n';
  const joined = texts.join(sep);
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=${encodeURIComponent(joined)}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!res.ok) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
        continue;
      }
      const data = await res.json();
      const translated = (data?.[0] || []).map((seg) => seg?.[0] || '').join('');
      const parts = translated.split(/\s*###\s*SEP\s*###\s*/i);
      if (parts.length === texts.length) {
        return parts.map(polishTurkish);
      }
      // Fallback per-item if delimiter shifted
      const out = [];
      for (const t of texts) {
        const u2 = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&q=${encodeURIComponent(t)}`;
        const r2 = await fetch(u2, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        const d2 = await r2.json();
        out.push(polishTurkish((d2?.[0] || []).map((seg) => seg?.[0] || '').join('')));
      }
      return out;
    } catch {
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  return texts;
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const cache = fs.existsSync(CACHE_PATH) ? JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8')) : {};

  let geminiApplied = 0;
  const toTranslate = [];
  for (const ex of catalog) {
    const c = cache[ex.id];
    if (c && Array.isArray(c.instructions) && c.instructions.length >= 2 && c.cautions && c.clinicianNote) {
      ex.instructions = c.instructions;
      ex.cautions = c.cautions;
      ex.clinicianNote = c.clinicianNote;
      geminiApplied++;
    } else {
      toTranslate.push(ex);
    }
  }
  console.log(`Applied Gemini cache: ${geminiApplied} | Remaining to translate: ${toTranslate.length}`);

  // Collect all step strings that contain English
  const stepJobs = [];
  for (const ex of toTranslate) {
    (ex.instructions || []).forEach((line, idx) => {
      if (EN_RE.test(line)) {
        stepJobs.push({ ex, idx, text: line });
      }
    });
  }
  console.log(`English step lines to translate: ${stepJobs.length}`);

  const CHUNK = 12;
  const chunks = [];
  for (let i = 0; i < stepJobs.length; i += CHUNK) {
    chunks.push(stepJobs.slice(i, i + CHUNK));
  }

  let next = 0;
  let done = 0;
  const CONCURRENCY = 6;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, Math.max(1, chunks.length)) }, async () => {
      while (true) {
        const i = next++;
        if (i >= chunks.length) break;
        const jobChunk = chunks[i];
        const translated = await translateBatch(jobChunk.map((j) => j.text));
        jobChunk.forEach((j, k) => {
          if (translated[k] && translated[k].trim()) {
            j.ex.instructions[j.idx] = translated[k].trim();
          }
        });
        done++;
        if (done % 40 === 0 || done === chunks.length) {
          console.log(`Translated chunks: ${done}/${chunks.length}`);
        }
      }
    })
  );

  // Fill specific Turkish cautions & Fzt. Hilal Kaleli notes for all remaining exercises
  for (const ex of toTranslate) {
    if (!ex.cautions || !ex.cautions.trim() || EN_RE.test(ex.cautions)) {
      ex.cautions = buildPatternCaution(ex);
    }
    if (!ex.clinicianNote || !ex.clinicianNote.trim()) {
      ex.clinicianNote = buildClinicianNote(ex);
    }
    // Also clean any leftover "Hedef kas: <english>"
    if (ex.cautions.includes('Hedef kas:')) {
      ex.cautions = buildPatternCaution(ex);
    }
  }

  // Final QA audit
  let emptyInst = 0;
  let emptyCaut = 0;
  let emptyNote = 0;
  let enRemain = 0;
  for (const ex of catalog) {
    const instStr = (ex.instructions || []).join(' ');
    if (!ex.instructions || ex.instructions.length === 0) emptyInst++;
    if (!ex.cautions || !ex.cautions.trim()) emptyCaut++;
    if (!ex.clinicianNote || !ex.clinicianNote.trim()) emptyNote++;
    if (EN_RE.test(instStr) || EN_RE.test(ex.cautions || '') || EN_RE.test(ex.clinicianNote || '')) enRemain++;
  }

  fs.writeFileSync(DATA_PATH, JSON.stringify(catalog, null, 2), 'utf8');
  console.log('FINAL AUDIT:', { total: catalog.length, geminiApplied, translatedCount: toTranslate.length, emptyInst, emptyCaut, emptyNote, enRemain });
  console.log('SAMPLES:', catalog.filter((_, i) => i % 400 === 50).map((e) => ({ id: e.id, name: e.name, inst: e.instructions.slice(0, 2), caut: e.cautions, note: e.clinicianNote })));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
