import {
  ActivityLog,
  ClinicSettings,
  ExerciseItem,
  Patient,
  ServicePackage,
} from '../types/clinic';
import { DEFAULT_CLINIC_SETTINGS, DEFAULT_PACKAGES, DEMO_PATIENTS } from '../data/demoData';
import { PHYSIO_EXERCISES } from '../data/physioExercises';
import { getSupabaseClient } from './supabase';

// Auto-heal legacy/CSP-blocked exercise media URLs (e.g. old cdn.jsdelivr.net Dead Bug or 2-photo slideshows)
function healPatientMedia(patient: Patient): Patient {
  if (!Array.isArray(patient.programs) || patient.programs.length === 0) return patient;
  let changed = false;
  const programs = patient.programs.map((prg) => {
    if (!Array.isArray(prg.exercises) || prg.exercises.length === 0) return prg;
    let pChanged = false;
    const exercises = prg.exercises.map((ex) => {
      const blocked = (u?: string) => Boolean(u && /cdn\.jsdelivr\.net/i.test(u));
      const needsHeal = (!ex.videoUrl && !ex.gifUrl) || blocked(ex.gifUrl) || blocked(ex.videoUrl);
      if (!needsHeal) return ex;
      const lower = (ex.exerciseName || '').toLocaleLowerCase('tr-TR');
      let core = ex.exerciseId ? PHYSIO_EXERCISES.find((e) => e.id === ex.exerciseId) : undefined;
      if (!core) {
        core = PHYSIO_EXERCISES.find(
          (e) =>
            e.name.toLocaleLowerCase('tr-TR') === lower ||
            lower.includes(e.name.toLocaleLowerCase('tr-TR').split('(')[0].trim()) ||
            (e.englishName && lower.includes(e.englishName.toLocaleLowerCase('tr-TR')))
        );
      }
      if (!core) {
        const aliasId = lower.includes('dead bug')
          ? 'physio_dead_bug'
          : lower.includes('clamshell') || lower.includes('istiridye')
            ? 'physio_clamshell'
            : lower.includes('köprü') || lower.includes('glute bridge')
              ? 'physio_glute_bridge'
              : lower.includes('kedi') || lower.includes('cat-cow')
                ? 'physio_cat_cow'
                : lower.includes('pelvik tilt') || lower.includes('pelvic tilt')
                  ? 'physio_pelvic_tilt'
                  : lower.includes('kuadriseps') || lower.includes('slr')
                    ? 'physio_slr'
                    : undefined;
        if (aliasId) core = PHYSIO_EXERCISES.find((e) => e.id === aliasId);
      }
      if (!core || (!core.videoUrl && !core.gifUrl)) return ex;
      pChanged = true;
      return {
        ...ex,
        videoUrl: core.videoUrl,
        gifUrl: core.gifUrl,
        photoFrames: undefined,
      };
    });
    if (!pChanged) return prg;
    changed = true;
    return { ...prg, exercises };
  });
  return changed ? { ...patient, programs } : patient;
}

const KEYS = {
  PATIENTS: 'fzt_hilal_patients_v1',
  PACKAGES: 'fzt_hilal_packages_v1',
  SETTINGS: 'fzt_hilal_settings_v1',
  CUSTOM_EXERCISES: 'fzt_hilal_custom_exercises_v1',
};

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function generateToken(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 18);
  const rand = Math.random().toString(36).slice(2, 7);
  return `${slug || 'danisan'}-${rand}`;
}

export function normalizeUsername(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/Ğ/g, 'g')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'u')
    .replace(/ü/g, 'u')
    .replace(/Ş/g, 's')
    .replace(/ş/g, 's')
    .replace(/Ö/g, 'o')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'c')
    .replace(/ç/g, 'c')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '');
}

export function generateUsername(fullName: string, existing?: { username?: string }[]): string {
  const base =
    normalizeUsername(fullName)
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.|\.$/g, '')
      .slice(0, 20) || `danisan.${Math.floor(100 + Math.random() * 899)}`;
  if (!existing || existing.length === 0) return base;
  const taken = new Set(existing.map((p) => normalizeUsername(p.username || '')));
  if (!taken.has(normalizeUsername(base))) return base;
  let suffix = 2;
  while (taken.has(normalizeUsername(`${base}${suffix}`))) suffix += 1;
  return `${base}${suffix}`;
}

export function generatePassword(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// ================= LOCAL READ/WRITE =================
function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error('LocalStorage yazma hatası:', err);
  }
}

// ================= SETTINGS =================
// Dedicated device-only key slot: nothing else in the app ever overwrites it (fixes "API key kayboluyor").
const GEMINI_LOCAL_KEY = 'fzt_gemini_api_key_v2';
function readDedicatedGeminiKey(): string {
  try {
    return localStorage.getItem(GEMINI_LOCAL_KEY) || '';
  } catch {
    return '';
  }
}
export function writeDedicatedGeminiKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem(GEMINI_LOCAL_KEY, key.trim());
    else localStorage.removeItem(GEMINI_LOCAL_KEY);
  } catch {
    /* ignore */
  }
}

export async function loadSettings(): Promise<ClinicSettings> {
  const localRaw = { ...DEFAULT_CLINIC_SETTINGS, ...readLocal<Partial<ClinicSettings>>(KEYS.SETTINGS, {}) };
  const local: ClinicSettings = { ...localRaw, geminiApiKey: readDedicatedGeminiKey() || localRaw.geminiApiKey || '' };
  const sb = getSupabaseClient();
  if (!sb) return local;
  try {
    const { data } = await sb.from('clinic_settings').select('data').eq('id', 'default').maybeSingle();
    if (data?.data) {
      const cloud = data.data as Partial<ClinicSettings>;
      // Preserve device-local secrets (never overwritten by empty cloud placeholders!)
      const merged: ClinicSettings = {
        ...local,
        ...cloud,
        geminiApiKey: local.geminiApiKey || cloud.geminiApiKey || '',
        adminPassword: local.adminPassword || cloud.adminPassword || '',
        adminPasscode: local.adminPasscode || cloud.adminPasscode || '',
      };
      writeLocal(KEYS.SETTINGS, merged);
      return merged;
    }
  } catch {
    // fallback to local
  }
  return local;
}

export async function saveSettings(settings: ClinicSettings): Promise<void> {
  writeDedicatedGeminiKey(settings.geminiApiKey || '');
  writeLocal(KEYS.SETTINGS, settings);
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    // SECURITY: Never persist API keys or admin passwords in public Supabase clinic_settings!
    const publicSafeSettings: ClinicSettings = {
      ...settings,
      geminiApiKey: '',
      adminPassword: '',
      adminPasscode: '',
    };
    await sb.from('clinic_settings').upsert({
      id: 'default',
      data: publicSafeSettings,
      updated_at: new Date().toISOString(),
    });
  } catch (e) {
    console.warn('Supabase settings sync error:', e);
  }
}

// ================= PACKAGES =================
function ensureHomeServicesMerged(list: ServicePackage[]): { merged: ServicePackage[]; changed: boolean } {
  const hasHome = list.some((p) => p.category === 'evde_terapi');
  if (hasHome) return { merged: list, changed: false };
  const existingIds = new Set(list.map((p) => p.id));
  const additions = DEFAULT_PACKAGES.filter((d) => !existingIds.has(d.id));
  if (additions.length === 0) return { merged: list, changed: false };
  return { merged: [...list, ...additions], changed: true };
}

export async function loadPackages(): Promise<ServicePackage[]> {
  let local = readLocal<ServicePackage[] | null>(KEYS.PACKAGES, null);
  if (!local) {
    local = DEFAULT_PACKAGES;
    writeLocal(KEYS.PACKAGES, local);
  } else {
    const check = ensureHomeServicesMerged(local);
    if (check.changed) {
      local = check.merged;
      writeLocal(KEYS.PACKAGES, local);
    }
  }
  const sb = getSupabaseClient();
  if (!sb) return local;
  try {
    const { data } = await sb.from('service_packages').select('data');
    if (data && data.length > 0) {
      const remoteList = data.map((r) => r.data as ServicePackage);
      const check = ensureHomeServicesMerged(remoteList);
      writeLocal(KEYS.PACKAGES, check.merged);
      if (check.changed) {
        await savePackages(check.merged);
      }
      return check.merged;
    }
  } catch {
    // fallback
  }
  return local;
}

export async function savePackages(packages: ServicePackage[]): Promise<void> {
  writeLocal(KEYS.PACKAGES, packages);
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    // Delete any packages removed by Admin so Landing Page reflects deletions immediately
    const { data: existingRows } = await sb.from('service_packages').select('id');
    const keepIds = new Set(packages.map((p) => p.id));
    if (existingRows) {
      for (const row of existingRows) {
        if (!keepIds.has(row.id)) {
          await sb.from('service_packages').delete().eq('id', row.id);
        }
      }
    }
    for (const pkg of packages) {
      await sb.from('service_packages').upsert({
        id: pkg.id,
        data: pkg,
        show_in_patient_form: pkg.showInPatientForm,
        active: pkg.active,
        updated_at: new Date().toISOString(),
      });
    }
  } catch (e) {
    console.warn('Supabase packages sync error:', e);
  }
}

// ================= PATIENTS =================
async function upsertPatientRowToSupabase(patient: Patient): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const { error } = await sb.from('patients').upsert({
      id: patient.id,
      token: patient.token,
      full_name: patient.fullName,
      phone: patient.phone,
      status: patient.status,
      data: patient,
      last_patient_activity_at: patient.lastPatientActivityAt || null,
      last_clinician_touch_at: patient.lastClinicianTouchAt,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      console.warn('Supabase patient upsert error:', error.message);
      return false;
    }
    return true;
  } catch (e) {
    console.warn('Supabase patient sync error:', e);
    return false;
  }
}

export async function loadPatients(): Promise<Patient[]> {
  let local = readLocal<Patient[] | null>(KEYS.PATIENTS, null);
  const hadLocalCustom = Boolean(local && local.length > 0);
  if (!local) {
    local = DEMO_PATIENTS;
    writeLocal(KEYS.PATIENTS, local);
  }
  const sb = getSupabaseClient();
  if (!sb) return local.map(healPatientMedia);
  try {
    const { data } = await sb
      .from('patients')
      .select('data')
      .order('updated_at', { ascending: false });
    if (data && data.length > 0) {
      const remoteList = data.map((r) => healPatientMedia(r.data as Patient));
      const remoteIds = new Set(remoteList.map((p) => p.id));
      // Merge any locally created non-demo patients that weren't synced yet
      const unsyncedLocal = (local || []).filter(
        (p) => !remoteIds.has(p.id) && !p.id.startsWith('pat_demo_')
      );
      if (unsyncedLocal.length > 0) {
        for (const p of unsyncedLocal) {
          await upsertPatientRowToSupabase(p);
        }
        const merged = [...unsyncedLocal, ...remoteList];
        writeLocal(KEYS.PATIENTS, merged);
        return merged;
      }
      writeLocal(KEYS.PATIENTS, remoteList);
      return remoteList;
    } else if (hadLocalCustom && local) {
      // Cloud table is empty — automatically push existing local patients to cloud!
      for (const p of local) {
        await upsertPatientRowToSupabase(p);
      }
      return local;
    }
  } catch {
    // fallback
  }
  return local;
}

export async function savePatient(patient: Patient): Promise<Patient[]> {
  const current = await loadPatients();
  const idx = current.findIndex((p) => p.id === patient.id);
  const next = idx >= 0 ? current.map((p) => (p.id === patient.id ? patient : p)) : [patient, ...current];
  writeLocal(KEYS.PATIENTS, next);
  await upsertPatientRowToSupabase(patient);
  return next;
}

export async function deletePatientById(patientId: string): Promise<Patient[]> {
  const current = await loadPatients();
  const next = current.filter((p) => p.id !== patientId);
  writeLocal(KEYS.PATIENTS, next);
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.from('patients').delete().eq('id', patientId);
    } catch (e) {
      console.warn('Supabase delete error:', e);
    }
  }
  return next;
}

export async function findPatientByToken(token: string): Promise<Patient | null> {
  const sb = getSupabaseClient();
  if (sb) {
    try {
      const { data } = await sb.from('patients').select('data').eq('token', token).maybeSingle();
      if (data?.data) return healPatientMedia(data.data as Patient);
    } catch {
      // fallback
    }
  }
  const all = await loadPatients();
  return all.find((p) => p.token === token) || null;
}

/**
 * Safely applies a patient-side update (notifications read, message, workout log, presence, account info)
 * on top of the LATEST row fetched from Supabase, while preserving clinician-owned fields
 * (programs, subscriptions, payments, reports, AI analyses) so stale browser tabs NEVER overwrite
 * a newly published exercise program.
 */
export async function patchPatientFromPortal(
  token: string,
  mutator: (latest: Patient) => Patient
): Promise<Patient | null> {
  const latest = await findPatientByToken(token);
  if (!latest) return null;
  const mutated = mutator(latest);
  const safeNext: Patient = {
    ...mutated,
    programs: latest.programs,
    draftProgram: latest.draftProgram,
    subscriptions: latest.subscriptions,
    payments: latest.payments,
    clinicianReport: latest.clinicianReport,
    aiAnalyses: latest.aiAnalyses,
    assignedPackageId: latest.assignedPackageId,
    agreedFee: latest.agreedFee,
    status: latest.status,
  };
  await savePatient(safeNext);
  return safeNext;
}

export async function authenticatePatient(
  username: string,
  password: string
): Promise<Patient | null> {
  const u = normalizeUsername(username);
  const pw = password.trim();
  if (!u || !pw) return null;

  // Always check live Supabase first so newly created patients work from ANY phone/device immediately
  const all = await loadPatients();
  const found =
    all.find(
      (p) =>
        normalizeUsername(p.username || '') === u &&
        (p.password || '').trim() === pw
    ) || null;

  if (found) {
    // Record live login activity so Fzt. Hilal Kaleli sees when the patient logs in!
    const logged = appendActivity(
      found,
      'danisan',
      'Danışan portalına giriş yaptı',
      `Kullanıcı: ${found.username}`
    );
    await savePatient(logged);
    return logged;
  }
  return null;
}

export async function recordPatientPresence(
  patient: Patient,
  action: string,
  detail?: string
): Promise<Patient> {
  // Always refresh lastPatientActivityAt so the live "● Çevrimiçi" indicator stays accurate,
  // while still throttling duplicate activity log rows within 5 minutes.
  const updated = await patchPatientFromPortal(patient.token, (latest) => {
    const now = new Date().toISOString();
    const lastAct = latest.activities?.[0];
    if (
      lastAct &&
      lastAct.actor === 'danisan' &&
      lastAct.action === action &&
      Date.now() - new Date(lastAct.timestamp).getTime() < 5 * 60 * 1000
    ) {
      return { ...latest, lastPatientActivityAt: now };
    }
    return appendActivity(latest, 'danisan', action, detail);
  });
  return updated || patient;
}

export function appendActivity(
  patient: Patient,
  actor: ActivityLog['actor'],
  action: string,
  detail?: string
): Patient {
  const now = new Date().toISOString();
  const entry: ActivityLog = {
    id: generateId('act'),
    patientId: patient.id,
    timestamp: now,
    actor,
    action,
    detail,
  };
  return {
    ...patient,
    lastPatientActivityAt: actor === 'danisan' ? now : patient.lastPatientActivityAt,
    lastClinicianTouchAt: actor === 'fizyoterapist' ? now : patient.lastClinicianTouchAt,
    activities: [entry, ...(patient.activities || [])].slice(0, 200),
  };
}

// ================= CUSTOM EXERCISES =================
export async function loadCustomExercises(): Promise<ExerciseItem[]> {
  const local = readLocal<ExerciseItem[]>(KEYS.CUSTOM_EXERCISES, []);
  const sb = getSupabaseClient();
  if (!sb) return local;
  try {
    const { data } = await sb.from('custom_exercises').select('data');
    if (data && data.length > 0) {
      const list = data.map((r) => r.data as ExerciseItem);
      writeLocal(KEYS.CUSTOM_EXERCISES, list);
      return list;
    }
  } catch {
    // fallback
  }
  return local;
}

export async function saveCustomExercise(ex: ExerciseItem): Promise<ExerciseItem[]> {
  const current = await loadCustomExercises();
  const next = [ex, ...current.filter((e) => e.id !== ex.id)];
  writeLocal(KEYS.CUSTOM_EXERCISES, next);
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.from('custom_exercises').upsert({ id: ex.id, data: ex });
    } catch (e) {
      console.warn('Supabase custom exercise error:', e);
    }
  }
  return next;
}

export async function deleteCustomExercise(id: string): Promise<ExerciseItem[]> {
  const current = await loadCustomExercises();
  const next = current.filter((e) => e.id !== id);
  writeLocal(KEYS.CUSTOM_EXERCISES, next);
  const sb = getSupabaseClient();
  if (sb) {
    try {
      await sb.from('custom_exercises').delete().eq('id', id);
    } catch (e) {
      console.warn('Supabase custom exercise delete error:', e);
    }
  }
  return next;
}

// ================= HEIC / HEIF SUPPORT (iPhone/iPad -> JPEG, lazy-loaded) =================
export function isHeicFile(file: File | Blob, fileName?: string): boolean {
  const name = (fileName || (file instanceof File ? file.name : '')).toLowerCase();
  const mime = (file.type || '').toLowerCase();
  return (
    name.endsWith('.heic') ||
    name.endsWith('.heif') ||
    mime === 'image/heic' ||
    mime === 'image/heif' ||
    mime === 'image/heic-sequence' ||
    mime === 'image/heif-sequence'
  );
}

export async function convertHeicBlobToJpeg(blob: Blob, quality = 0.82): Promise<Blob> {
  const mod = await import('heic2any');
  const heic2any = (mod.default || mod) as unknown as (opts: {
    blob: Blob;
    toType: string;
    quality?: number;
  }) => Promise<Blob | Blob[]>;
  const converted = await heic2any({ blob, toType: 'image/jpeg', quality });
  return Array.isArray(converted) ? converted[0] : converted;
}

// ================= IMAGE COMPRESSION (Client-Side ~220KB) =================
export async function compressImageFile(file: File, maxWidth = 1280, quality = 0.78): Promise<string> {
  let sourceBlob: Blob = file;
  if (isHeicFile(file, file.name)) {
    try {
      sourceBlob = await convertHeicBlobToJpeg(file, quality);
    } catch (err) {
      console.warn('HEIC conversion fallback:', err);
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Dosya okunamadı'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(String(reader.result));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(sourceBlob);
  });
}

// ================= BACKUP / RESTORE =================
const LAST_BACKUP_KEY = 'fzt_last_backup_at';

export function getLastBackupAt(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY);
  } catch {
    return null;
  }
}

export function markBackupDone(): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
  } catch {
    // ignore storage errors
  }
}

export async function exportFullBackup(): Promise<string> {
  const [patients, packages, settings, customExercises] = await Promise.all([
    loadPatients(),
    loadPackages(),
    loadSettings(),
    loadCustomExercises(),
  ]);
  markBackupDone();
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Fzt. Hilal Kaleli Klinik Sistemi',
      patients,
      packages,
      settings,
      customExercises,
    },
    null,
    2
  );
}

export async function importFullBackup(jsonText: string): Promise<void> {
  const parsed = JSON.parse(jsonText);
  if (Array.isArray(parsed.patients)) writeLocal(KEYS.PATIENTS, parsed.patients);
  if (Array.isArray(parsed.packages)) writeLocal(KEYS.PACKAGES, parsed.packages);
  if (parsed.settings) writeLocal(KEYS.SETTINGS, parsed.settings);
  if (Array.isArray(parsed.customExercises)) writeLocal(KEYS.CUSTOM_EXERCISES, parsed.customExercises);
}

// ================= HELPERS =================
export function formatRelativeTr(iso?: string): string {
  if (!iso) return 'Henüz yok';
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Az önce';
  if (mins < 60) return `${mins} dk önce`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} saat önce`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Dün';
  if (days < 30) return `${days} gün önce`;
  return new Date(iso).toLocaleDateString('tr-TR');
}

export function formatDateTr(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function daysSince(iso?: string): number {
  if (!iso) return 999;
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
}

export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  let normalized = digits;
  if (normalized.startsWith('0')) normalized = '90' + normalized.slice(1);
  else if (normalized.length === 10) normalized = '90' + normalized;
  const base = normalized ? `https://wa.me/${normalized}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}

export function getShareLink(type: 'portal' | 'anamnez' | 'takip' | 'program', token: string): string {
  const origin = window.location.origin;
  const path =
    type === 'portal'
      ? `/danisan/${token}`
      : type === 'anamnez'
        ? `/form/anamnez/${token}`
        : type === 'takip'
          ? `/form/takip/${token}`
          : `/program/${token}`;
  return `${origin}${path}`;
}
