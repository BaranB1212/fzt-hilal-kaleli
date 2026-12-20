/*
 * Builds public/data/exercisedb-gifs.json (1,500 smooth animated ExerciseDB GIFs
 * + 25 real HD trainer MP4 videos from ymove-app/exercise-api/free-videos)
 * with Turkish categories, equipment translations, and clinical safety tags.
 */
const fs = require('fs');
const path = require('path');

const EQUIP_TR = {
  'body weight': 'Vücut Ağırlığı',
  band: 'Direnç Bandı',
  'resistance band': 'Direnç Bandı',
  dumbbell: 'Dambıl',
  kettlebell: 'Kettlebell',
  barbell: 'Halter',
  cable: 'Kablo',
  'stability ball': 'Pilates Topu',
  'medicine ball': 'Sağlık Topu',
  'bosu ball': 'Bosu Topu',
  roller: 'Foam Roller',
  'wheel roller': 'Karın Tekerleği',
  'ez barbell': 'EZ Bar',
  'olympic barbell': 'Olimpik Bar',
  'smith machine': 'Smith Makinesi',
  'leverage machine': 'Makine',
  'sled machine': 'Makine',
  assisted: 'Destekli Makine',
  weighted: 'Ağırlıklı',
  rope: 'İp',
  elliptical: 'Eliptik',
  'stationary bike': 'Kondisyon Bisikleti',
  'stepmill machine': 'Step Makinesi',
  'upper body ergometer': 'Üst Gövde Ergometresi',
  'skierg machine': 'SkiErg',
  'trap bar': 'Trap Bar',
  tire: 'Lastik',
  hammer: 'Balyoz',
};

function mapRegion(bodyPart, target, name) {
  const n = `${name} ${target} ${bodyPart}`.toLowerCase();
  if (bodyPart === 'neck' || n.includes('neck') || n.includes('cervical')) return 'Boyun';
  if (n.includes('glute') || n.includes('hip ') || n.includes('clamshell') || n.includes('bridge') || n.includes('abductor') || n.includes('adductor')) return 'Kalça';
  if (n.includes('lower back') || n.includes('lumbar') || n.includes('spine') || n.includes('hyperextension') || n.includes('superman') || n.includes('bird dog')) return 'Bel & Omurga';
  if (bodyPart === 'shoulders' || n.includes('rotator') || n.includes('deltoid') || n.includes('scapula')) return 'Omuz';
  if (bodyPart === 'back') return 'Sırt & Postür';
  if (bodyPart === 'waist' || n.includes('plank') || n.includes('dead bug') || n.includes('abs')) return 'Core & Stabilizasyon';
  if (bodyPart === 'upper legs' || n.includes('quad') || n.includes('hamstring') || n.includes('squat') || n.includes('lunge')) return 'Bacak & Diz';
  if (bodyPart === 'lower legs' || n.includes('calf') || n.includes('calves') || n.includes('ankle') || n.includes('tibialis')) return 'Ayak Bileği & Baldır';
  if (bodyPart === 'chest') return 'Göğüs & Üst Gövde';
  if (bodyPart === 'upper arms' || bodyPart === 'lower arms') return 'Kol & Dirsek & Bilek';
  if (bodyPart === 'cardio') return 'Kardiyo & Mobilite';
  return 'Tüm Vücut';
}

function mapDomain(equip, name, bodyPart) {
  const n = name.toLowerCase();
  if (n.includes('stretch') || n.includes('mobility') || n.includes('bridge') || n.includes('bird dog') || n.includes('clamshell') || n.includes('dead bug') || n.includes('cat') || n.includes('pelvic') || n.includes('band ') || bodyPart === 'neck') {
    return 'fizyoterapi';
  }
  if (n.includes('scapula') || n.includes('posture') || n.includes('face pull') || n.includes('wall') || n.includes('thoracic')) {
    return 'postur';
  }
  if (equip === 'body weight' || equip === 'band' || equip === 'resistance band' || equip === 'stability ball' || equip === 'roller') {
    return 'fizyoterapi';
  }
  return 'fitness';
}

function isPregnancySafe(name, equip, bodyPart) {
  const n = name.toLowerCase();
  if (n.includes('jump') || n.includes('burpee') || n.includes('crunch') || n.includes('sit-up') || n.includes('sit up') || n.includes('lying') || n.includes('decline') || n.includes('barbell') || n.includes('v-up') || n.includes('russian twist') || n.includes('plank') || n.includes('hanging')) {
    return false;
  }
  if (equip === 'barbell' || equip === 'olympic barbell' || equip === 'sled machine') return false;
  if (bodyPart === 'cardio' && !n.includes('walk')) return false;
  return equip === 'body weight' || equip === 'band' || equip === 'resistance band' || equip === 'stability ball' || equip === 'dumbbell';
}

function titleCase(s) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

const YMOVE_META = {
  'barbell-back-squat.mp4': { tr: 'Halter ile Squat (Barbell Back Squat)', region: 'Bacak & Diz', equip: 'Halter', domain: 'fitness', preg: false },
  'barbell-bench-press-122b71.mp4': { tr: 'Halter Göğüs Presi (Bench Press)', region: 'Göğüs & Üst Gövde', equip: 'Halter', domain: 'fitness', preg: false },
  'barbell-deadlift.mp4': { tr: 'Halter Deadlift (Arka Zincir Kuvvetlendirme)', region: 'Bel & Omurga', equip: 'Halter', domain: 'fitness', preg: false },
  'cable-bicep-curl-rope-23790c.mp4': { tr: 'Kablo Halat ile Biseps Curl', region: 'Kol & Dirsek & Bilek', equip: 'Kablo', domain: 'fitness', preg: true },
  'cable-crossover-mid-b24dfe.mp4': { tr: 'Kablo Göğüs Sıkıştırma (Cable Crossover)', region: 'Göğüs & Üst Gövde', equip: 'Kablo', domain: 'fitness', preg: true },
  'cable-lateral-raise.mp4': { tr: 'Kablo ile Yana Omuz Açış (Lateral Raise)', region: 'Omuz', equip: 'Kablo', domain: 'fizyoterapi', preg: true },
  'cable-rope-face-pull.mp4': { tr: 'Kablo Face Pull (Postür & Rotator Kaf)', region: 'Sırt & Postür', equip: 'Kablo', domain: 'postur', preg: true },
  'cable-tricep-pushdown.mp4': { tr: 'Kablo Triseps İtiş (Pushdown)', region: 'Kol & Dirsek & Bilek', equip: 'Kablo', domain: 'fitness', preg: true },
  'cable-woodchop-high-to-low-842bc7.mp4': { tr: 'Kablo Woodchop (Gövde Rotasyon & Core)', region: 'Core & Stabilizasyon', equip: 'Kablo', domain: 'fizyoterapi', preg: false },
  'dumbbell-goblet-squat-202e4f.mp4': { tr: 'Dambıl Goblet Squat (Diz & Kalça Kuvvet)', region: 'Bacak & Diz', equip: 'Dambıl', domain: 'fizyoterapi', preg: true },
  'dumbbell-lateral-raise-27a4de.mp4': { tr: 'Dambıl Yana Omuz Açış (Deltoid)', region: 'Omuz', equip: 'Dambıl', domain: 'fizyoterapi', preg: true },
  'glute-kickback-machine.mp4': { tr: 'Makinede Kalça Geriye İtiş (Glute Kickback)', region: 'Kalça', equip: 'Makine', domain: 'fitness', preg: true },
  'goblet-squat-with-kettlebell.mp4': { tr: 'Kettlebell Goblet Squat', region: 'Bacak & Diz', equip: 'Kettlebell', domain: 'fitness', preg: true },
  'hammer-curls.mp4': { tr: 'Dambıl Çekiç Curl (Hammer Curl)', region: 'Kol & Dirsek & Bilek', equip: 'Dambıl', domain: 'fitness', preg: true },
  'kettlebell-push-press.mp4': { tr: 'Kettlebell Omuz Pres (Push Press)', region: 'Omuz', equip: 'Kettlebell', domain: 'fitness', preg: false },
  'kettlebell-romanian-deadlift.mp4': { tr: 'Kettlebell Romen Deadlift (Hamstring & Kalça)', region: 'Kalça', equip: 'Kettlebell', domain: 'fizyoterapi', preg: false },
  'kettlebell-swing.mp4': { tr: 'Kettlebell Swing (Kalça Menteşesi)', region: 'Kalça', equip: 'Kettlebell', domain: 'fitness', preg: false },
  'lat-pulldown.mp4': { tr: 'Lat Pulldown (Sırt & Skapula Çekiş)', region: 'Sırt & Postür', equip: 'Makine', domain: 'postur', preg: true },
  'leg-extension.mp4': { tr: 'Diz Ekstansiyon Makinesi (Kuadriseps)', region: 'Bacak & Diz', equip: 'Makine', domain: 'fizyoterapi', preg: true },
  'leg-press.mp4': { tr: 'Leg Press (Bacak & Diz Kuvvetlendirme)', region: 'Bacak & Diz', equip: 'Makine', domain: 'fitness', preg: false },
  'lying-cable-leg-curl.mp4': { tr: 'Yatarak Arka Bacak Curl (Hamstring)', region: 'Bacak & Diz', equip: 'Kablo', domain: 'fizyoterapi', preg: false },
  'overhead-cable-rope-extension.mp4': { tr: 'Baş Üstü Kablo Triseps Uzatma', region: 'Kol & Dirsek & Bilek', equip: 'Kablo', domain: 'fitness', preg: true },
  'seated-cable-row-close-v-bar-bccf4f.mp4': { tr: 'Oturarak Kablo Kürek Çekiş (Skapular Retraksiyon)', region: 'Sırt & Postür', equip: 'Kablo', domain: 'postur', preg: true },
  'seated-machine-chest-press.mp4': { tr: 'Oturarak Göğüs Pres Makinesi', region: 'Göğüs & Üst Gövde', equip: 'Makine', domain: 'fitness', preg: true },
  'single-arm-dumbbell-row-legs-apart.mp4': { tr: 'Tek Kol Dambıl Kürek Çekiş (Sırt & Core)', region: 'Sırt & Postür', equip: 'Dambıl', domain: 'postur', preg: true },
};

async function fetchWgerVideoItems() {
  console.log('Fetching Wger open-source real-human HD MP4 exercise videos...');
  const vidRes = await fetch('https://wger.de/api/v2/video/?limit=200');
  if (!vidRes.ok) {
    console.warn('Wger video API unavailable:', vidRes.status);
    return [];
  }
  const vidData = await vidRes.json();
  const byExercise = new Map();
  for (const v of vidData.results || []) {
    if (!v.exercise || !v.video) continue;
    const url = String(v.video);
    if (!/\.(mp4|webm|mov)(\?.*)?$/i.test(url)) continue;
    // Prefer .mp4 over .mov for universal browser playback
    const existing = byExercise.get(v.exercise);
    if (!existing || (/\.mov$/i.test(existing.video) && /\.mp4$/i.test(url))) {
      byExercise.set(v.exercise, v);
    }
  }

  const WGER_CAT_TO_REGION = {
    Abs: 'Core & Stabilizasyon',
    Arms: 'Kol & Dirsek & Bilek',
    Back: 'Sırt & Postür',
    Calves: 'Ayak Bileği & Baldır',
    Cardio: 'Kardiyo & Mobilite',
    Chest: 'Göğüs & Üst Gövde',
    Legs: 'Bacak & Diz',
    Shoulders: 'Omuz',
  };

  const WGER_EQ_TR = {
    Barbell: 'Halter',
    'SZ-Bar': 'EZ Bar',
    Dumbbell: 'Dambıl',
    'Gym mat': 'Mat',
    'Swiss Ball': 'Pilates Topu',
    'Pull-up bar': 'Barfiks Barı',
    'none (bodyweight exercise)': 'Vücut Ağırlığı',
    Bench: 'Sehpa',
    'Incline bench': 'Eğimli Sehpa',
    Kettlebell: 'Kettlebell',
  };

  const ids = Array.from(byExercise.keys());
  const items = [];
  const stripHtml = (s) =>
    String(s || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  // Fetch exerciseinfo in parallel batches of 12
  for (let i = 0; i < ids.length; i += 12) {
    const batch = ids.slice(i, i + 12);
    const infos = await Promise.all(
      batch.map(async (exId) => {
        try {
          const r = await fetch(`https://wger.de/api/v2/exerciseinfo/${exId}/`);
          if (!r.ok) return null;
          return await r.json();
        } catch {
          return null;
        }
      })
    );
    for (let j = 0; j < batch.length; j++) {
      const exId = batch[j];
      const info = infos[j];
      const vid = byExercise.get(exId);
      if (!info || !vid) continue;
      const translations = Array.isArray(info.translations) ? info.translations : [];
      const trTrans = translations.find((t) => t.language === 16); // Turkish if available
      const enTrans = translations.find((t) => t.language === 2) || translations[0];
      const chosen = trTrans && trTrans.name ? trTrans : enTrans;
      if (!chosen || !chosen.name) continue;

      const enName = (enTrans && enTrans.name) || chosen.name;
      const displayName = chosen.name.trim();
      const catName = (info.category && info.category.name) || '';
      const eqRaw =
        Array.isArray(info.equipment) && info.equipment[0] ? info.equipment[0].name : 'none (bodyweight exercise)';
      const equipTr = WGER_EQ_TR[eqRaw] || EQUIP_TR[eqRaw.toLowerCase()] || eqRaw;
      const muscleRaw =
        Array.isArray(info.muscles) && info.muscles[0] ? info.muscles[0].name_en || info.muscles[0].name : catName;
      const region = mapRegion(catName.toLowerCase(), muscleRaw, enName) || WGER_CAT_TO_REGION[catName] || 'Tüm Vücut';
      const domain = mapDomain(eqRaw.toLowerCase().includes('bodyweight') ? 'body weight' : eqRaw.toLowerCase(), enName, catName.toLowerCase());
      const preg = isPregnancySafe(enName, eqRaw.toLowerCase().includes('bodyweight') ? 'body weight' : eqRaw.toLowerCase(), catName.toLowerCase());
      const desc = stripHtml(chosen.description || (enTrans && enTrans.description) || '');
      const steps = desc
        ? desc
            .split(/(?<=[.!?])\s+/)
            .map((s) => s.trim())
            .filter((s) => s.length > 10)
            .slice(0, 4)
        : [];

      items.push({
        id: `wger_${exId}`,
        name: displayName,
        englishName: enName,
        domain,
        region,
        muscle: muscleRaw || region,
        difficulty: equipTr === 'Vücut Ağırlığı' || equipTr === 'Mat' ? 'Başlangıç' : 'Orta',
        equipment: equipTr,
        pregnancySafe: preg,
        videoUrl: vid.video,
        instructions: steps.length
          ? steps
          : [
              'Hareketi videodaki form ve tempoya sadık kalarak kontrollü şekilde uygulayın.',
              'Zorlanma fazında nefes verin, başlangıç pozisyonuna yavaşça dönün.',
              'Eklemde keskin batma veya 3/10 üzeri ağrı hissederseniz hareketi durdurun.',
            ],
        cautions: `Hedef kas: ${muscleRaw || region}. Omurga hizasını koruyun, nefesinizi tutmayın.`,
        source: 'Wger HD Video',
      });
    }
  }
  console.log(`Loaded ${items.length} verified Wger HD MP4/WebM videos.`);
  return items;
}

async function main() {
  console.log('Fetching ExerciseDB 1500 animated GIF dataset...');
  const [res, wgerItems] = await Promise.all([
    fetch('https://raw.githubusercontent.com/bootstrapping-lab/exercisedb-api/main/src/data/exercises.json'),
    fetchWgerVideoItems(),
  ]);
  if (!res.ok) throw new Error('ExerciseDB fetch failed: ' + res.status);
  const raw = await res.json();

  const ymoveBase = 'https://raw.githubusercontent.com/ymove-app/exercise-api/main/free-videos/';
  const ymoveItems = Object.entries(YMOVE_META).map(([file, meta]) => {
    const slug = file.replace(/\.mp4$/, '');
    return {
      id: `ymove_${slug}`,
      name: meta.tr,
      englishName: titleCase(slug.replace(/-[a-f0-9]{6}$/, '').replace(/-/g, ' ')),
      domain: meta.domain,
      region: meta.region,
      muscle: meta.region,
      difficulty: 'Orta',
      equipment: meta.equip,
      pregnancySafe: meta.preg,
      videoUrl: `${ymoveBase}${file}`,
      thumbUrl: `${ymoveBase}${slug}.jpg`,
      instructions: [
        'Hareketi ayna karşısında veya kontrollü bir tempoda, omurga nötr pozisyondayken uygulayın.',
        'Zorlanma fazında nefes verin, başlangıç pozisyonuna yavaşça dönerken nefes alın.',
        'Eklemde keskin batma veya 3/10 üzeri ağrı hissederseniz hareketi durdurun.',
      ],
      cautions: 'Kontrollü tempo ve tam eklem hizası ile uygulayın; nefes tutmayın.',
      source: 'YMove HD Video',
    };
  });

  const exdbItems = raw
    .filter((e) => e && e.exerciseId && e.gifUrl && e.name)
    .map((e) => {
      const bp = (e.bodyParts && e.bodyParts[0]) || '';
      const target = (e.targetMuscles && e.targetMuscles[0]) || '';
      const eqRaw = (e.equipments && e.equipments[0]) || 'body weight';
      const region = mapRegion(bp, target, e.name);
      const equipTr = EQUIP_TR[eqRaw.toLowerCase()] || titleCase(eqRaw);
      const domain = mapDomain(eqRaw.toLowerCase(), e.name, bp);
      const preg = isPregnancySafe(e.name, eqRaw.toLowerCase(), bp);
      const cleanName = titleCase(e.name);
      const steps = Array.isArray(e.instructions)
        ? e.instructions.slice(0, 4).map((st) => String(st).replace(/^Step:\d+\s*/i, '').trim())
        : [];
      return {
        id: `exdb_${e.exerciseId}`,
        name: cleanName,
        englishName: cleanName,
        domain,
        region,
        muscle: target ? titleCase(target) : region,
        difficulty: eqRaw === 'body weight' || eqRaw === 'band' ? 'Başlangıç' : 'Orta',
        equipment: equipTr,
        pregnancySafe: preg,
        gifUrl: e.gifUrl,
        instructions: steps.length
          ? steps
          : ['Hareketi animasyondaki formda, kontrollü ve nefesle uyumlu uygulayın.'],
        cautions: `Hedef kas: ${target || region}. Ağrısız eklem açıklığında, nefesinizi tutmadan uygulayın.`,
        source: 'ExerciseDB Akıcı Animasyon',
      };
    });

  // Put ALL real HD MP4 videos FIRST, followed by smooth animated GIFs (ZERO 2-photo slideshows!)
  const combined = [...ymoveItems, ...wgerItems, ...exdbItems];
  const outPath = path.join(__dirname, '..', 'public', 'data', 'exercisedb-gifs.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(combined), 'utf8');
  console.log(
    `Wrote ${combined.length} exercises (${ymoveItems.length + wgerItems.length} HD MP4 videos + ${exdbItems.length} smooth animated GIFs) -> ${outPath} (${(
      fs.statSync(outPath).size / 1024
    ).toFixed(0)} KB)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
