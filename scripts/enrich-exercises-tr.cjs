const fs = require('node:fs');
const path = require('node:path');

const API_KEY = (process.env.GEMINI_API_KEY || '').trim();
if (!API_KEY) {
  console.error('ERROR: GEMINI_API_KEY environment variable is required.');
  process.exit(1);
}

const DATA_PATH = path.resolve(__dirname, '../public/data/exercisedb-gifs.json');
const CACHE_PATH = path.resolve(__dirname, '.enrich-cache.json');

const BATCH_SIZE = Number(process.env.BATCH_SIZE || 35);
const CONCURRENCY = Number(process.env.CONCURRENCY || 2);
const ONLY_IDS = process.env.ONLY_IDS ? new Set(process.env.ONLY_IDS.split(',').map((s) => s.trim())) : null;

const EN_RE =
  /\b(stand|sit|lie|place|hold|keep|lower|raise|push|pull|bend|extend|return|starting|position|shoulder|knees|feet|hands|arms|back|chest|repeat|slowly|inhale|exhale|barbell|dumbbell|cable|bench|floor|engage|slightly|toward|towards|straight|apart|hips|torso|elbows|wrists|ankles)\b/i;

const MODELS = [
  { model: 'gemini-3-flash-preview', thinkingLevel: 'minimal', timeoutMs: 45_000 },
  { model: 'gemini-3.5-flash', thinkingLevel: 'minimal', timeoutMs: 45_000 },
  { model: 'gemini-3.5-flash-lite', timeoutMs: 35_000 },
];

function loadCache() {
  try {
    if (fs.existsSync(CACHE_PATH)) {
      return JSON.parse(fs.readFileSync(CACHE_PATH, 'utf8'));
    }
  } catch {
    /* ignore corrupt cache */
  }
  return {};
}

function saveCache(cache) {
  fs.writeFileSync(CACHE_PATH, JSON.stringify(cache, null, 2), 'utf8');
}

function needsEnrich(ex, cache) {
  if (ONLY_IDS && !ONLY_IDS.has(ex.id)) return false;
  const c = cache[ex.id];
  if (c && Array.isArray(c.instructions) && c.instructions.length >= 3 && c.cautions && c.clinicianNote) {
    if (!EN_RE.test(c.instructions.join(' ')) && !EN_RE.test(c.cautions)) return false;
  }
  return true;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function callGeminiBatch(batch) {
  const payloadItems = batch.map((e) => ({
    id: e.id,
    name: e.name,
    englishName: e.englishName || e.name,
    region: e.region,
    muscle: e.muscle,
    equipment: e.equipment,
    domain: e.domain,
    pregnancySafe: Boolean(e.pregnancySafe),
    existingSteps: (e.instructions || []).slice(0, 6),
  }));

  const prompt = `Sen Fizyoterapist Hilal Kaleli'nin kliniğinde uzman bir fizyoterapist ve egzersiz bilimcisisin.
Aşağıdaki her egzersiz için birebir O HAREKETE ÖZEL, anatomik olarak doğru, %100 TÜRKÇE içerik üret. Asla genel/şablon cümle veya İngilizce kelime bırakma.

Her öğe için JSON alanları:
- "id": girdiyle birebir aynı id
- "instructions": 3 ile 4 madde arasında, kısa ve net Türkçe adım adım yapılış tarifi (başlangıç pozisyonu, hareketin uygulanışı, nefes/tempo, başlangıca dönüş)
- "cautions": 1-2 cümlelik o harekete özgü klinik dikkat uyarısı (eklem koruması, bel/boyun hizası, ağrı sınırı vb.)
- "clinicianNote": 1-2 cümlelik Fzt. Hilal Kaleli üslubunda sıcak, motive edici, nefes ve postür odaklı klinik ipucu ("yapay zeka", "AI" kelimeleri asla geçmesin)

YALNIZCA geçerli bir JSON dizisi döndür:
[{"id":"...","instructions":["...","...","..."],"cautions":"...","clinicianNote":"..."}]

EGZERSİZLER:
${JSON.stringify(payloadItems)}`;

  let lastErr = '';
  for (let attempt = 1; attempt <= 4; attempt++) {
    for (const cfg of MODELS) {
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), cfg.timeoutMs);
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${cfg.model}:generateContent?key=${encodeURIComponent(API_KEY)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ac.signal,
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                responseMimeType: 'application/json',
                temperature: 0.2,
                maxOutputTokens: 16384,
                ...(cfg.thinkingLevel ? { thinkingConfig: { thinkingLevel: cfg.thinkingLevel } } : {}),
              },
            }),
          }
        );
        clearTimeout(timer);
        if (!res.ok) {
          lastErr = `${cfg.model} HTTP ${res.status}`;
          if (res.status === 429 || res.status === 503) await sleep(6000 * attempt);
          continue;
        }
        const data = await res.json();
        const raw = (data?.candidates?.[0]?.content?.parts || [])
          .map((p) => (!p.thought && typeof p.text === 'string' ? p.text : ''))
          .join('');
        const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        const parsed = JSON.parse(cleaned);
        if (!Array.isArray(parsed)) {
          lastErr = `${cfg.model} not array`;
          continue;
        }
        return parsed;
      } catch (err) {
        clearTimeout(timer);
        lastErr = `${cfg.model} ${err?.name || ''} ${err?.message || ''}`.slice(0, 100);
      }
    }
    await sleep(1500 * attempt);
  }
  throw new Error(`Batch failed after retries: ${lastErr}`);
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const cache = loadCache();

  const todo = catalog.filter((ex) => needsEnrich(ex, cache));
  console.log(`Catalog total: ${catalog.length} | Need enrichment: ${todo.length}`);

  const batches = [];
  for (let i = 0; i < todo.length; i += BATCH_SIZE) {
    batches.push(todo.slice(i, i + BATCH_SIZE));
  }

  let completed = 0;
  let failed = 0;
  let nextIdx = 0;

  async function worker(workerId) {
    while (true) {
      const idx = nextIdx++;
      if (idx >= batches.length) break;
      const batch = batches[idx];
      const t0 = Date.now();
      try {
        const result = await callGeminiBatch(batch);
        let applied = 0;
        for (const item of result) {
          if (!item || typeof item.id !== 'string') continue;
          const inst = Array.isArray(item.instructions)
            ? item.instructions.map((s) => String(s || '').trim()).filter(Boolean)
            : [];
          const cautions = String(item.cautions || '').trim();
          const clinicianNote = String(item.clinicianNote || '').trim();
          if (inst.length >= 2 && cautions && clinicianNote) {
            cache[item.id] = { instructions: inst, cautions, clinicianNote };
            applied++;
          }
        }
        saveCache(cache);
        completed++;
        console.log(
          `[W${workerId}] batch ${idx + 1}/${batches.length} OK (${applied}/${batch.length}) in ${Math.round(
            (Date.now() - t0) / 1000
          )}s`
        );
        await sleep(1500);
      } catch (err) {
        failed++;
        console.error(`[W${workerId}] batch ${idx + 1}/${batches.length} FAIL: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, batches.length)) }, (_, i) => worker(i + 1)));

  // Apply cache back to catalog
  let emptyInst = 0;
  let emptyCaut = 0;
  let emptyNote = 0;
  let enRemain = 0;
  let updated = 0;
  for (const ex of catalog) {
    const c = cache[ex.id];
    if (c) {
      ex.instructions = c.instructions;
      ex.cautions = c.cautions;
      ex.clinicianNote = c.clinicianNote;
      updated++;
    }
    const instStr = (ex.instructions || []).join(' ');
    if (!ex.instructions || ex.instructions.length === 0) emptyInst++;
    if (!ex.cautions || !ex.cautions.trim()) emptyCaut++;
    if (!ex.clinicianNote || !ex.clinicianNote.trim()) emptyNote++;
    if (EN_RE.test(instStr) || EN_RE.test(ex.cautions || '') || EN_RE.test(ex.clinicianNote || '')) enRemain++;
  }

  fs.writeFileSync(DATA_PATH, JSON.stringify(catalog, null, 2), 'utf8');
  console.log('SUMMARY:', { total: catalog.length, updated, failedBatches: failed, emptyInst, emptyCaut, emptyNote, enRemain });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
