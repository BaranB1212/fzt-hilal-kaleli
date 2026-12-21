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

function inferNormalizedEquip(name, rawEquip) {
  const n = String(name || '').toLowerCase();
  const eq = String(rawEquip || '').toLowerCase();
  if (n.includes('barbell') || n.includes('deadlift') || n.includes('ez-bar') || n.includes('sz-bar') || n.includes('olympic')) {
    return 'barbell';
  }
  if (n.includes('smith machine') || n.includes('multipress') || n.includes('hackenschmidt') || n.includes('hack squat') || n.includes('leg press') || n.includes('pec deck') || n.includes('leverage machine') || n.includes('plate-loaded') || n.includes('machine')) {
    return 'leverage machine';
  }
  if (n.includes('cable') || n.includes('pulley') || n.includes('pulldown') || n.includes('pushdown') || n.includes('facepull') || n.includes('face pull')) {
    return 'cable';
  }
  if (n.includes('kettlebell')) return 'kettlebell';
  if (n.includes('dumbbell')) return 'dumbbell';
  if (n.includes('band')) return 'band';
  if (n.includes('pull-up') || n.includes('pull up') || n.includes('chin-up') || n.includes('chin up')) return 'pull-up bar';
  if (eq.includes('bodyweight') || eq === 'none' || !eq) return 'body weight';
  return eq;
}

const HIGH_IMPACT_OR_RISKY_RE =
  /\b(jump|jumping|hop|skip|burpee|sprint|run|running|jog|plyo|plyometric|explosive|box\s|skater|thruster|clean|snatch|jerk|swing|slam|toss|muscle[\s-]?up|handstand|headstand|dragon|planche|flag|pistol|sissy|nordic|wheel|rollout|windshield|v-up|v-sit|jackknife|flutter|scissor|hollow|mountain climber|bicycle|russian twist|woodchop|hanging|suspended|inverted|decline|neck bridge|wrestler)\b/i;

const PREGNANCY_DENY_RE =
  /\b(lying|supine|prone|floor|bench|pullover|crunch|sit[\s-]?up|abs|abdominal|waist|plank|dead bug|bridge|hip thrust|superman|swan|cobra|back extension|hyperextension|reverse hyper|lunge|split squat|bulgarian|single leg squat|step[\s-]?up|hack squat|smith|leg press|deadlift|good morning|dip|dips|pull[\s-]?up|chin[\s-]?up|push[\s-]?up|push press|overhead press|military|arnold|shoulder press|upright row|shrug|bent[\s-]?over|pendlay|meadows|t-bar|barbell|ez[\s-]?bar|sz[\s-]?bar|olympic|trap bar|weighted|heavy|kettlebell|sled|tire|hammer|battle rope|rope climb|bosu|balance board|twist|rotation|cross[\s-]?body|skullcrusher|preacher|kickback machine|squat|press|fly|flye|pullover|extension)\b/i;

const PREGNANCY_ALLOW_RE =
  /\b(cat|cow|child'?s? pose|standing pelvic tilt|pelvic tilt|bird dog|quadruped|wall push|wall sit|wall squat|chair squat|side lying hip|clamshell|standing hip abduction|band hip|calf raise|heel raise|calf stretch|chest stretch|pectoral stretch|neck stretch|isometric neck|shoulder roll|wrist|ankle|seated.*row|band row|band pull[\s-]?apart|face[\s-]?pull|external rotation|biceps? curl|hammer curl|triceps? pushdown|lateral raise|seated hip abduction|seated leg extension|lat pull[\s-]?down|standing lateral stretch|doorway)\b/i;

const HEAVY_AXIAL_EQUIP = new Set([
  'barbell',
  'olympic barbell',
  'ez barbell',
  'sz-bar',
  'trap bar',
  'smith machine',
  'sled machine',
  'kettlebell',
  'weighted',
  'tire',
  'hammer',
  'wheel roller',
  'pull-up bar',
]);

const PREG_EXTRA_DENY_RE =
  /(skin the cat|donkey|step up|step-up|bosu|stork|smith|hip lift|leg raised|rear lateral|rear delt|incline one arm lateral|incline rear|on a dumbbell|staircase|twisting|with leg raised|v sit|single leg balance|one leg floor|press\b|and press)/i;

function isPregnancySafeStrict(name, normEquip, bodyPart) {
  const n = String(name || '').toLowerCase();
  if (PREG_EXTRA_DENY_RE.test(n)) return false;
  if (HIGH_IMPACT_OR_RISKY_RE.test(n)) return false;
  if (HEAVY_AXIAL_EQUIP.has(normEquip)) return false;
  if (bodyPart === 'cardio' && !/\bwalk/i.test(n)) return false;
  if (bodyPart === 'waist' || bodyPart === 'abs') {
    return /\b(cat|cow|standing pelvic tilt|bird dog|quadruped)\b/i.test(n);
  }
  // Allow wall push-ups and specific safe seated/standing/band movements explicitly
  const isWallPush = /\bwall push/i.test(n);
  const isSafeCurlOrRowOrRaise =
    /\b(seated.*row|band pull[\s-]?apart|face[\s-]?pull|external rotation|standing lateral stretch|calf raise|heel raise|calf stretch|chest stretch|neck stretch|isometric neck|biceps? curl|hammer curl|triceps? pushdown|lateral raise|lat pull[\s-]?down|seated hip abduction|side lying hip|standing hip abduction|standing pelvic tilt|cat|cow|child'?s? pose|bird dog|clamshell)\b/i.test(
      n
    );
  if (isWallPush) return true;
  if (
    /\b(lying|supine|prone|decline|bench|pullover|crunch|sit[\s-]?up|plank|deadlift|lunge|squat|dip|pull[\s-]?up|chin[\s-]?up|overhead press|shoulder press|military|arnold|upright row|shrug|bent[\s-]?over|twist|skullcrusher|preacher|leg press|hip thrust|bridge|superman|hyperextension)\b/i.test(
      n
    )
  ) {
    // Only side lying hip abduction/adduction is allowed among "lying"
    if (!/\bside lying hip/i.test(n)) return false;
  }
  if (isSafeCurlOrRowOrRaise) {
    return (
      normEquip === 'body weight' ||
      normEquip === 'band' ||
      normEquip === 'resistance band' ||
      normEquip === 'stability ball' ||
      normEquip === 'dumbbell' ||
      normEquip === 'cable' ||
      normEquip === 'leverage machine' ||
      normEquip === 'roller' ||
      normEquip === 'gym mat'
    );
  }
  if (PREGNANCY_DENY_RE.test(n)) return false;
  return PREGNANCY_ALLOW_RE.test(n);
}

function computeClinicalTags(name, normEquip, bodyPart, target) {
  const n = `${name} ${target || ''}`.toLowerCase();
  const tags = new Set();
  const isHeavyEquip = HEAVY_AXIAL_EQUIP.has(normEquip);
  const isLowImpactEquip =
    normEquip === 'body weight' ||
    normEquip === 'band' ||
    normEquip === 'resistance band' ||
    normEquip === 'stability ball' ||
    normEquip === 'roller' ||
    normEquip === 'gym mat';
  const isHighImpact = HIGH_IMPACT_OR_RISKY_RE.test(n);

  // 1. Hamilelik (Prenatal)
  const preg = isPregnancySafeStrict(name, normEquip, bodyPart);
  if (preg) {
    tags.add('hamilelik');
    tags.add('dogum_sonrasi');
  }

  // 2. Doğum Sonrası (Postpartum & Diastasis dostu — sırtüstü pelvik tilt / köprü / clamshell / nefes dahil, crunch/plank/zıplama hariç)
  if (
    !isHighImpact &&
    !isHeavyEquip &&
    !/\b(crunch|sit[\s-]?up|v-up|leg raise|plank|rollout|push[\s-]?up|dip|pull[\s-]?up|deadlift|lunge|bench press|overhead press|shrug|twist|bent[\s-]?over)\b/i.test(
      n
    ) &&
    /\b(pelvic tilt|bridge|glute|clamshell|hip abduction|bird dog|cat|cow|child|band|row|face[\s-]?pull|external rotation|calf|stretch|neck|wall)\b/i.test(
      n
    )
  ) {
    tags.add('dogum_sonrasi');
  }

  // 3. Bel Fıtığı / Lomber Disk Uygun (Omurga nötr, ağır fleksiyon/aksiyal yük/deadlift/crunch/bent-over YASAK)
  const belDeny =
    isHighImpact ||
    isHeavyEquip ||
    /\b(deadlift|good morning|bent[\s-]?over|pendlay|meadows|t-bar|sit[\s-]?up|crunch|leg raise|toe touch|twist|woodchop|squat|leg press|overhead press|shoulder press|military|arnold|hyperextension|back extension|shrug|rowing|row\b(?!.*seated)(?!.*band)(?!.*cable)|preacher|skullcrusher)\b/i.test(
      n
    );
  if (
    !belDeny &&
    /\b(bird dog|bridge|glute|pelvic tilt|cat|cow|child|dead bug|clamshell|hip abduction|hip adduction|band pull|face[\s-]?pull|seated.*row|calf raise|calf stretch|hamstring|piriformis|external rotation|neck|wall sit|wall push|lateral raise|biceps? curl|triceps? pushdown|lat pull[\s-]?down|chest stretch|stretch)\b/i.test(
      n
    )
  ) {
    tags.add('bel_fitigi');
  }

  // 4. Boyun Fıtığı / Servikal Uygun (Shrug, overhead press, upright row, crunch, dip, pull-up, bench press YASAK)
  const boyunDeny =
    isHighImpact ||
    isHeavyEquip ||
    /\b(shrug|upright row|overhead|shoulder press|military|arnold|behind the neck|neck bridge|pull[\s-]?up|chin[\s-]?up|dip|bench press|crunch|sit[\s-]?up|push[\s-]?up|skullcrusher|pullover|front raise|lateral raise)\b/i.test(
      n
    );
  if (
    !boyunDeny &&
    /\b(isometric neck|chin tuck|neck stretch|band pull|face[\s-]?pull|external rotation|scapula|wall angel|chest stretch|cat|cow|bridge|glute|clamshell|calf|hip abduction|hip adduction|bird dog|pelvic tilt|seated.*row|quad|hamstring|piriformis|child)\b/i.test(
      n
    )
  ) {
    tags.add('boyun_fitigi');
  }

  // 5. Skolyoz / Omurga Dengesi Uygun (Aksiyal ağır yük YASAK; omurga uzatma, simetrik/unilateral core & sırt stabilizasyonu)
  const skolyozDeny =
    isHighImpact ||
    isHeavyEquip ||
    /\b(deadlift|good morning|squat|leg press|overhead press|shoulder press|military|shrug|sit[\s-]?up|crunch|dip|bench press|upright row)\b/i.test(
      n
    );
  if (
    !skolyozDeny &&
    /\b(cat|cow|bird dog|side plank|dead bug|bridge|pelvic tilt|child|thoracic|scapula|band pull|face[\s-]?pull|seated.*row|single[\s-]?arm.*row|one[\s-]?arm.*row|wall angel|clamshell|hip abduction|lateral stretch|side bend|external rotation|calf|lat pull[\s-]?down|chest stretch|stretch)\b/i.test(
      n
    )
  ) {
    tags.add('skolyoz');
  }

  // 6. Kifoz & Masa Başı Postür Uygun (Sırt açıcı, skapular retraksiyon, göğüs esnetme, torasik mobilizasyon)
  const kifozDeny =
    isHighImpact ||
    /\b(crunch|sit[\s-]?up|bench press|chest press|decline|shrug|dip|push[\s-]?up)\b/i.test(n);
  if (
    !kifozDeny &&
    !isHeavyEquip &&
    /\b(face[\s-]?pull|band pull|seated.*row|rear delt|external rotation|wall angel|chin tuck|isometric neck|neck|cat|cow|bird dog|thoracic|chest stretch|pectoral|lat pull[\s-]?down|scapula|superman|bridge|pelvic tilt|lateral stretch|child)\b/i.test(
      n
    )
  ) {
    tags.add('kifoz_postur');
  }

  // 7. Diz & Menisküs Koruyucu (Derin squat, lunge, jump, leg press, split squat, step-up YASAK)
  const dizDeny =
    isHighImpact ||
    /\b(squat|lunge|split|bulgarian|leg press|step[\s-]?up|duck walk|kneeling|leg extension|sissy|nordic|deadlift|box)\b/i.test(
      n
    );
  if (
    !dizDeny &&
    !isHeavyEquip &&
    (/\b(straight leg raise|quad|bridge|glute|clamshell|hip abduction|hip adduction|calf raise|calf stretch|hamstring|piriformis|pelvic tilt|dead bug|bird dog)\b/i.test(
      n
    ) ||
      (bodyPart !== 'upper legs' &&
        bodyPart !== 'legs' &&
        bodyPart !== 'cardio' &&
        /\b(seated.*row|band pull|face[\s-]?pull|external rotation|lat pull[\s-]?down|biceps? curl|hammer curl|triceps? pushdown|lateral raise|neck|chest stretch)\b/i.test(
          n
        )))
  ) {
    tags.add('diz_meniskus');
  }

  // 8. Omuz & Rotator Manşet Uygun (Baş üstü ağır itiş, dip, upright row, bench press, pull-up YASAK)
  const omuzDeny =
    isHighImpact ||
    isHeavyEquip ||
    /\b(overhead|shoulder press|military|arnold|upright row|behind the neck|dip|bench press|incline press|decline|chest press|fly|flye|pull[\s-]?up|chin[\s-]?up|push[\s-]?up|front raise|lateral raise|skullcrusher|pullover)\b/i.test(
      n
    );
  if (
    !omuzDeny &&
    /\b(external rotation|internal rotation|pendulum|face[\s-]?pull|band pull|scapula|seated.*row|wall angel|chest stretch|shoulder stretch|rear delt|isometric neck|bridge|clamshell|pelvic tilt|calf|hip abduction|straight leg raise|hamstring|piriformis)\b/i.test(
      n
    )
  ) {
    tags.add('omuz');
  }

  // 9. Eklem Dostu / Düşük Darbeli
  if (!isHighImpact && isLowImpactEquip && !/\b(pull[\s-]?up|chin[\s-]?up|dip|handstand|muscle[\s-]?up|dragon|pistol)\b/i.test(n)) {
    tags.add('eklem_dostu');
  }

  return { pregnancySafe: preg, safeFor: Array.from(tags) };
}

function titleCase(s) {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

const YMOVE_META = {
  'barbell-back-squat.mp4': { tr: 'Halter ile Squat (Barbell Back Squat)', region: 'Bacak & Diz', equip: 'Halter', domain: 'fitness', preg: false, safeFor: [] },
  'barbell-bench-press-122b71.mp4': { tr: 'Halter Göğüs Presi (Bench Press)', region: 'Göğüs & Üst Gövde', equip: 'Halter', domain: 'fitness', preg: false, safeFor: [] },
  'barbell-deadlift.mp4': { tr: 'Halter Deadlift (Arka Zincir Kuvvetlendirme)', region: 'Bel & Omurga', equip: 'Halter', domain: 'fitness', preg: false, safeFor: [] },
  'cable-bicep-curl-rope-23790c.mp4': { tr: 'Kablo Halat ile Biseps Curl', region: 'Kol & Dirsek & Bilek', equip: 'Kablo', domain: 'fitness', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'diz_meniskus', 'eklem_dostu'] },
  'cable-crossover-mid-b24dfe.mp4': { tr: 'Kablo Göğüs Sıkıştırma (Cable Crossover)', region: 'Göğüs & Üst Gövde', equip: 'Kablo', domain: 'fitness', preg: false, safeFor: ['diz_meniskus'] },
  'cable-lateral-raise.mp4': { tr: 'Kablo ile Yana Omuz Açış (Lateral Raise)', region: 'Omuz', equip: 'Kablo', domain: 'fizyoterapi', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'diz_meniskus'] },
  'cable-rope-face-pull.mp4': { tr: 'Kablo Face Pull (Postür & Rotator Kaf)', region: 'Sırt & Postür', equip: 'Kablo', domain: 'postur', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'boyun_fitigi', 'skolyoz', 'kifoz_postur', 'diz_meniskus', 'omuz', 'eklem_dostu'] },
  'cable-tricep-pushdown.mp4': { tr: 'Kablo Triseps İtiş (Pushdown)', region: 'Kol & Dirsek & Bilek', equip: 'Kablo', domain: 'fitness', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'diz_meniskus', 'eklem_dostu'] },
  'cable-woodchop-high-to-low-842bc7.mp4': { tr: 'Kablo Woodchop (Gövde Rotasyon & Core)', region: 'Core & Stabilizasyon', equip: 'Kablo', domain: 'fizyoterapi', preg: false, safeFor: [] },
  'dumbbell-goblet-squat-202e4f.mp4': { tr: 'Dambıl Goblet Squat (Diz & Kalça Kuvvet)', region: 'Bacak & Diz', equip: 'Dambıl', domain: 'fizyoterapi', preg: false, safeFor: ['boyun_fitigi'] },
  'dumbbell-lateral-raise-27a4de.mp4': { tr: 'Dambıl Yana Omuz Açış (Deltoid)', region: 'Omuz', equip: 'Dambıl', domain: 'fizyoterapi', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'diz_meniskus'] },
  'glute-kickback-machine.mp4': { tr: 'Makinede Kalça Geriye İtiş (Glute Kickback)', region: 'Kalça', equip: 'Makine', domain: 'fitness', preg: false, safeFor: ['boyun_fitigi', 'diz_meniskus'] },
  'goblet-squat-with-kettlebell.mp4': { tr: 'Kettlebell Goblet Squat', region: 'Bacak & Diz', equip: 'Kettlebell', domain: 'fitness', preg: false, safeFor: [] },
  'hammer-curls.mp4': { tr: 'Dambıl Çekiç Curl (Hammer Curl)', region: 'Kol & Dirsek & Bilek', equip: 'Dambıl', domain: 'fitness', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'diz_meniskus', 'eklem_dostu'] },
  'kettlebell-push-press.mp4': { tr: 'Kettlebell Omuz Pres (Push Press)', region: 'Omuz', equip: 'Kettlebell', domain: 'fitness', preg: false, safeFor: [] },
  'kettlebell-romanian-deadlift.mp4': { tr: 'Kettlebell Romen Deadlift (Hamstring & Kalça)', region: 'Kalça', equip: 'Kettlebell', domain: 'fizyoterapi', preg: false, safeFor: [] },
  'kettlebell-swing.mp4': { tr: 'Kettlebell Swing (Kalça Menteşesi)', region: 'Kalça', equip: 'Kettlebell', domain: 'fitness', preg: false, safeFor: [] },
  'lat-pulldown.mp4': { tr: 'Lat Pulldown (Sırt & Skapula Çekiş)', region: 'Sırt & Postür', equip: 'Makine', domain: 'postur', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'skolyoz', 'kifoz_postur', 'diz_meniskus'] },
  'leg-extension.mp4': { tr: 'Diz Ekstansiyon Makinesi (Kuadriseps)', region: 'Bacak & Diz', equip: 'Makine', domain: 'fizyoterapi', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'boyun_fitigi'] },
  'leg-press.mp4': { tr: 'Leg Press (Bacak & Diz Kuvvetlendirme)', region: 'Bacak & Diz', equip: 'Makine', domain: 'fitness', preg: false, safeFor: [] },
  'lying-cable-leg-curl.mp4': { tr: 'Yatarak Arka Bacak Curl (Hamstring)', region: 'Bacak & Diz', equip: 'Kablo', domain: 'fizyoterapi', preg: false, safeFor: ['diz_meniskus'] },
  'overhead-cable-rope-extension.mp4': { tr: 'Baş Üstü Kablo Triseps Uzatma', region: 'Kol & Dirsek & Bilek', equip: 'Kablo', domain: 'fitness', preg: false, safeFor: ['diz_meniskus'] },
  'seated-cable-row-close-v-bar-bccf4f.mp4': { tr: 'Oturarak Kablo Kürek Çekiş (Skapular Retraksiyon)', region: 'Sırt & Postür', equip: 'Kablo', domain: 'postur', preg: true, safeFor: ['hamilelik', 'dogum_sonrasi', 'bel_fitigi', 'boyun_fitigi', 'skolyoz', 'kifoz_postur', 'diz_meniskus', 'omuz', 'eklem_dostu'] },
  'seated-machine-chest-press.mp4': { tr: 'Oturarak Göğüs Pres Makinesi', region: 'Göğüs & Üst Gövde', equip: 'Makine', domain: 'fitness', preg: false, safeFor: ['bel_fitigi', 'diz_meniskus'] },
  'single-arm-dumbbell-row-legs-apart.mp4': { tr: 'Tek Kol Dambıl Kürek Çekiş (Sırt & Core)', region: 'Sırt & Postür', equip: 'Dambıl', domain: 'postur', preg: false, safeFor: ['skolyoz', 'kifoz_postur', 'diz_meniskus'] },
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
      const normEq = inferNormalizedEquip(enName, eqRaw.toLowerCase().includes('bodyweight') ? 'body weight' : eqRaw.toLowerCase());
      const domain = mapDomain(normEq, enName, catName.toLowerCase());
      const clin = computeClinicalTags(enName, normEq, catName.toLowerCase(), muscleRaw);
      const preg = clin.pregnancySafe;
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
        equipment: normEq === 'leverage machine' && equipTr === 'Vücut Ağırlığı' ? 'Makine' : normEq === 'cable' && equipTr === 'Vücut Ağırlığı' ? 'Kablo' : equipTr === 'Cable machine' ? 'Kablo' : equipTr,
        pregnancySafe: preg,
        safeFor: clin.safeFor,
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
      safeFor: meta.safeFor || [],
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
      const clin = computeClinicalTags(e.name, inferNormalizedEquip(e.name, eqRaw.toLowerCase()), bp, target);
      const preg = clin.pregnancySafe;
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
        safeFor: clin.safeFor,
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
