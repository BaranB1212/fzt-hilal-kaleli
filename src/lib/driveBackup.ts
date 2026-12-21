import { ClinicSettings, Patient } from '../types/clinic';
import { appendActivity, markBackupDone } from './storage';

// Supabase Free Tier database capacity limit
export const STORAGE_LIMIT_BYTES = 500 * 1024 * 1024; // 500 MB
const PG_OVERHEAD_FACTOR = 1.35; // Postgres JSONB / index / WAL overhead estimate

export interface ExtractedMediaFile {
  id: string;
  source: 'anamnez' | 'takip';
  fileName: string;
  mimeType: string;
  dataUrl: string;
  byteSize: number;
  uploadedAt?: string;
}

export interface PatientStorageBreakdown {
  patientId: string;
  fullName: string;
  folderName: string;
  mediaCount: number;
  totalBytes: number;
  mediaBytes: number;
  patient: Patient;
}

export interface ClinicStorageStats {
  totalBytes: number;
  estimatedDbBytes: number;
  limitBytes: number;
  percentUsed: number;
  isWarning: boolean; // >= 70%
  isCritical: boolean; // >= 85%
  totalMediaFiles: number;
  patientBreakdown: PatientStorageBreakdown[];
}

export function sanitizeDriveName(name: string): string {
  const cleaned = String(name || 'Dosya')
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ü/g, 'u')
    .replace(/Ü/g, 'U')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .replace(/ö/g, 'o')
    .replace(/Ö/g, 'O')
    .replace(/ç/g, 'c')
    .replace(/Ç/g, 'C')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
  return cleaned.slice(0, 64) || 'Dosya';
}

export function formatBytesTr(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function estimateStringBytes(str: string): number {
  if (!str) return 0;
  try {
    return new TextEncoder().encode(str).length;
  } catch {
    return str.length;
  }
}

function parseDataUrlMeta(dataUrl: string): { mimeType: string; base64: string; ext: string } {
  const match = /^data:([^;,]+)?(?:;base64)?,(.*)$/s.exec(dataUrl || '');
  const mimeType = (match?.[1] || 'application/octet-stream').trim();
  const base64 = match?.[2] || '';
  const extMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'application/pdf': 'pdf',
    'application/dicom': 'dcm',
  };
  return { mimeType, base64, ext: extMap[mimeType.toLowerCase()] || 'bin' };
}

function base64ToBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function extractPatientMediaFiles(patient: Patient): ExtractedMediaFile[] {
  const out: ExtractedMediaFile[] = [];
  const usedNames = new Set<string>();

  const uniqueName = (rawName: string, fallbackPrefix: string, ext: string): string => {
    let base = sanitizeDriveName(rawName || fallbackPrefix);
    if (!/\.[a-zA-Z0-9]{2,5}$/.test(base)) {
      base = `${base}.${ext}`;
    }
    let candidate = base;
    let i = 2;
    while (usedNames.has(candidate.toLowerCase())) {
      const dot = base.lastIndexOf('.');
      candidate =
        dot > 0 ? `${base.slice(0, dot)}_${i}${base.slice(dot)}` : `${base}_${i}`;
      i += 1;
    }
    usedNames.add(candidate.toLowerCase());
    return candidate;
  };

  const imgs = patient.anamnesis?.imaging?.images || [];
  imgs.forEach((img, idx) => {
    if (!img.dataUrl) return;
    const { mimeType, ext } = parseDataUrlMeta(img.dataUrl);
    const isPdf = String(img.type) === 'pdf_rapor' || String(img.type) === 'rapor_pdf' || mimeType === 'application/pdf';
    const prefix = isPdf ? `Rapor_${idx + 1}` : img.type === 'dicom' ? `DICOM_${idx + 1}` : `MR_${idx + 1}`;
    out.push({
      id: img.id,
      source: 'anamnez',
      fileName: uniqueName(img.name, prefix, ext),
      mimeType: img.mimeType || mimeType,
      dataUrl: img.dataUrl,
      byteSize: estimateStringBytes(img.dataUrl),
      uploadedAt: img.uploadedAt,
    });
  });

  (patient.followUps || []).forEach((fu, fi) => {
    (fu.photos || []).forEach((ph, pi) => {
      if (!ph.dataUrl) return;
      const { mimeType, ext } = parseDataUrlMeta(ph.dataUrl);
      const dateTag = (fu.date || '').slice(0, 10) || `Takip_${fi + 1}`;
      out.push({
        id: ph.id,
        source: 'takip',
        fileName: uniqueName(ph.name, `Takip_${dateTag}_${pi + 1}`, ext),
        mimeType: ph.mimeType || mimeType,
        dataUrl: ph.dataUrl,
        byteSize: estimateStringBytes(ph.dataUrl),
        uploadedAt: ph.uploadedAt || fu.date,
      });
    });
  });

  return out;
}

export function computeClinicStorageStats(patients: Patient[]): ClinicStorageStats {
  let totalBytes = 0;
  let totalMediaFiles = 0;

  const patientBreakdown: PatientStorageBreakdown[] = patients.map((p) => {
    const serialized = JSON.stringify(p);
    const pBytes = estimateStringBytes(serialized);
    const media = extractPatientMediaFiles(p);
    const mediaBytes = media.reduce((s, m) => s + m.byteSize, 0);
    totalBytes += pBytes;
    totalMediaFiles += media.length;
    return {
      patientId: p.id,
      fullName: p.fullName,
      folderName: sanitizeDriveName(p.fullName),
      mediaCount: media.length,
      totalBytes: pBytes,
      mediaBytes,
      patient: p,
    };
  });

  patientBreakdown.sort((a, b) => b.mediaBytes - a.mediaBytes || b.totalBytes - a.totalBytes);

  const estimatedDbBytes = Math.round(totalBytes * PG_OVERHEAD_FACTOR);
  const percentUsed = Math.min(100, (estimatedDbBytes / STORAGE_LIMIT_BYTES) * 100);

  return {
    totalBytes,
    estimatedDbBytes,
    limitBytes: STORAGE_LIMIT_BYTES,
    percentUsed,
    isWarning: percentUsed >= 70,
    isCritical: percentUsed >= 85,
    totalMediaFiles,
    patientBreakdown,
  };
}

// ================= ZERO-DEPENDENCY PURE-TS ZIP BUILDER (STORE) =================
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  path: string; // e.g. "Ayse_Yilmaz/MR_1.jpg"
  data: Uint8Array;
}

export function buildZipBlob(entries: ZipEntry[]): Blob {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = enc.encode(entry.path);
    const data = entry.data;
    const crc = crc32(data);

    // Local file header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); // signature
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 flag
    lv.setUint16(8, 0, true); // compression: STORE
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0x5421, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true); // compressed size
    lv.setUint32(22, data.length, true); // uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    lh.set(nameBytes, 30);

    localParts.push(lh, data);

    // Central directory header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); // signature
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // compression: STORE
    cv.setUint16(12, 0, true); // mod time
    cv.setUint16(14, 0x5421, true); // mod date
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // extra
    cv.setUint16(32, 0, true); // comment
    cv.setUint16(34, 0, true); // disk
    cv.setUint16(36, 0, true); // internal attrs
    cv.setUint32(38, 0, true); // external attrs
    cv.setUint32(42, offset, true); // local header offset
    ch.set(nameBytes, 46);

    centralParts.push(ch);
    offset += lh.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
}

export function supportsFolderPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as any).showDirectoryPicker === 'function';
}

export function supportsNativeFileShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export async function shareOrDownloadFile(file: File): Promise<'shared' | 'downloaded' | 'cancelled'> {
  try {
    const nav = navigator as any;
    if (nav?.share && (!nav.canShare || nav.canShare({ files: [file] }))) {
      await nav.share({ files: [file], title: file.name });
      return 'shared';
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') return 'cancelled';
    // Fall through to standard download on unsupported devices/browsers
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  URL.revokeObjectURL(url);
  return 'downloaded';
}

export async function saveToLocalDriveFolder(
  files: { name: string; data: Blob | Uint8Array | string }[],
  subFolderName?: string
): Promise<{ ok: boolean; count: number; folderName?: string; error?: string; cancelled?: boolean }> {
  const picker = (window as any)?.showDirectoryPicker;
  if (typeof picker !== 'function') {
    return {
      ok: false,
      count: 0,
      error: 'Bu tarayıcı doğrudan klasör seçimini desteklemiyor. ZIP / Paylaş butonunu kullanın.',
    };
  }
  try {
    const rootHandle = await picker({ mode: 'readwrite' });
    let targetHandle = rootHandle;
    if (subFolderName) {
      targetHandle = await rootHandle.getDirectoryHandle(sanitizeDriveName(subFolderName), { create: true });
    }
    let count = 0;
    for (const f of files) {
      const fh = await targetHandle.getFileHandle(f.name, { create: true });
      const writable = await fh.createWritable();
      await writable.write(f.data);
      await writable.close();
      count += 1;
    }
    return {
      ok: true,
      count,
      folderName: subFolderName ? `${rootHandle.name}/${sanitizeDriveName(subFolderName)}` : rootHandle.name,
    };
  } catch (err: any) {
    if (err?.name === 'AbortError') return { ok: false, count: 0, cancelled: true };
    return { ok: false, count: 0, error: err?.message || 'Klasöre yazılamadı.' };
  }
}

export async function buildPatientMediaEntries(patient: Patient): Promise<{
  folder: string;
  files: ExtractedMediaFile[];
  entries: ZipEntry[];
}> {
  const files = extractPatientMediaFiles(patient);
  const folder = sanitizeDriveName(patient.fullName);
  const enc = new TextEncoder();
  const entries: ZipEntry[] = [];

  for (const f of files) {
    const { base64 } = parseDataUrlMeta(f.dataUrl);
    if (!base64) continue;
    try {
      const bytes = base64ToBytes(base64);
      entries.push({ path: `${folder}/${f.fileName}`, data: bytes });
    } catch {
      // skip corrupted data URL
    }
  }

  const summary = [
    `Fzt. Hilal Kaleli — Danışan Dosya Arşivi`,
    `Danışan: ${patient.fullName}`,
    `Telefon: ${patient.phone || '—'}`,
    `E-Posta: ${patient.email || '—'}`,
    `Arşiv Tarihi: ${new Date().toLocaleString('tr-TR')}`,
    `Toplam Dosya: ${entries.length}`,
    '',
    'Dosya Listesi:',
    ...files.map((f, i) => `${i + 1}. ${f.fileName} (${f.source === 'anamnez' ? 'Anamnez/MR' : 'Takip'})`),
  ].join('\n');

  entries.push({ path: `${folder}/Bilgi_Ozeti.txt`, data: enc.encode(summary) });
  return { folder, files, entries };
}

export async function downloadPatientMediaZip(
  patient: Patient,
  mode: 'download' | 'share' = 'download'
): Promise<{ count: number; result: 'shared' | 'downloaded' | 'cancelled' | 'empty' }> {
  const { folder, files, entries } = await buildPatientMediaEntries(patient);
  if (files.length === 0) return { count: 0, result: 'empty' };

  const zipBlob = buildZipBlob(entries);
  const fileName = `${folder}_Dosyalar_${new Date().toISOString().slice(0, 10)}.zip`;
  const zipFile = new File([zipBlob], fileName, { type: 'application/zip' });

  if (mode === 'share') {
    const res = await shareOrDownloadFile(zipFile);
    return { count: files.length, result: res };
  }

  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
  return { count: files.length, result: 'downloaded' };
}

export function stripPatientMediaAfterArchive(patient: Patient): Patient {
  const mediaCount = extractPatientMediaFiles(patient).length;
  const nextAnamnesis = patient.anamnesis
    ? {
        ...patient.anamnesis,
        imaging: {
          ...patient.anamnesis.imaging,
          images: [],
        },
      }
    : undefined;
  const nextFollowUps = (patient.followUps || []).map((fu) => ({
    ...fu,
    photos: [],
  }));

  return appendActivity(
    {
      ...patient,
      anamnesis: nextAnamnesis,
      followUps: nextFollowUps,
    },
    'fizyoterapist',
    `${mediaCount} adet MR/PDF/fotoğraf dosyası arşivlendi ve veritabanından temizlendi`,
    'Metin özetleri, AI analizleri, programlar ve ödeme kayıtları korundu.'
  );
}

// ================= GOOGLE DRIVE WEBHOOK CLIENT =================
export async function pingDriveWebhook(
  settings: Pick<ClinicSettings, 'driveWebhookUrl' | 'driveWebhookSecret'>
): Promise<{ ok: boolean; error?: string; rootFolderUrl?: string }> {
  const webhookUrl = (settings.driveWebhookUrl || '').trim();
  if (!webhookUrl) return { ok: false, error: 'Önce Google Drive Web App URL giriniz.' };
  const res = await fetch('/api/drive-backup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      webhookUrl,
      secret: (settings.driveWebhookSecret || '').trim(),
      action: 'ping',
      payload: {},
    }),
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Geçersiz sunucu yanıtı.' }));
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Google Drive testi başarısız.' };
  }
  return { ok: true, rootFolderUrl: data.rootFolderUrl };
}

export async function uploadFullBackupToDrive(
  settings: Pick<ClinicSettings, 'driveWebhookUrl' | 'driveWebhookSecret'>,
  jsonText: string
): Promise<{ ok: boolean; error?: string; fileUrl?: string; fileName?: string }> {
  const webhookUrl = (settings.driveWebhookUrl || '').trim();
  if (!webhookUrl) {
    return { ok: false, error: 'Google Drive Web App URL ayarlı değil.' };
  }
  const fileName = `fzt-hilal-kaleli-yedek-${new Date().toISOString().slice(0, 10)}.json`;
  const res = await fetch('/api/drive-backup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      webhookUrl,
      secret: (settings.driveWebhookSecret || '').trim(),
      action: 'full_backup',
      payload: {
        fileName,
        content: jsonText,
      },
    }),
  });
  const data = await res.json().catch(() => ({ ok: false, error: 'Geçersiz sunucu yanıtı.' }));
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Google Drive yedeklemesi başarısız.' };
  }
  markBackupDone();
  return { ok: true, fileUrl: data.fileUrl, fileName: data.fileName || fileName };
}

export async function uploadPatientFilesToDrive(
  settings: Pick<ClinicSettings, 'driveWebhookUrl' | 'driveWebhookSecret'>,
  patient: Patient,
  onProgress?: (current: number, total: number, fileName: string) => void
): Promise<{ ok: boolean; uploadedCount: number; folderUrl?: string; error?: string }> {
  const webhookUrl = (settings.driveWebhookUrl || '').trim();
  if (!webhookUrl) {
    return { ok: false, uploadedCount: 0, error: 'Önce Ayarlar sayfasından Google Drive bağlantısını kurun.' };
  }
  const files = extractPatientMediaFiles(patient);
  if (files.length === 0) {
    return { ok: true, uploadedCount: 0 };
  }

  const folderName = sanitizeDriveName(patient.fullName);
  let uploadedCount = 0;
  let folderUrl: string | undefined;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    onProgress?.(i + 1, files.length, f.fileName);
    const { mimeType, base64 } = parseDataUrlMeta(f.dataUrl);
    if (!base64) continue;

    const res = await fetch('/api/drive-backup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhookUrl,
        secret: (settings.driveWebhookSecret || '').trim(),
        action: 'patient_file',
        payload: {
          patientFolder: folderName,
          fileName: f.fileName,
          mimeType: f.mimeType || mimeType,
          base64,
        },
      }),
    });
    const data = await res.json().catch(() => ({ ok: false, error: 'Geçersiz sunucu yanıtı.' }));
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        uploadedCount,
        folderUrl,
        error: `${f.fileName} yüklenemedi: ${data.error || 'Bilinmeyen hata'}`,
      };
    }
    uploadedCount += 1;
    if (data.folderUrl) folderUrl = data.folderUrl;
  }

  return { ok: true, uploadedCount, folderUrl };
}

export const GOOGLE_DRIVE_APPS_SCRIPT = `// Fzt. Hilal Kaleli — Ücretsiz Google Drive Otomatik Yedekleme Scripti
// 1. https://script.google.com adresinde "Yeni Proje" oluşturun.
// 2. Bu kodu yapıştırın ve isteğe bağlı SECRET değerini belirleyin.
// 3. Dağıt -> Yeni Dağıtım -> Tür: Web Uygulaması -> Erişimi olan: Herkes (Anyone) -> Dağıt.
// 4. Oluşan https://script.google.com/macros/s/.../exec URL'sini Ayarlar'a yapıştırın.

var SECRET = ''; // İsteğe bağlı: Ayarlar'daki Güvenlik Anahtarı ile aynı yazın.
var ROOT_FOLDER_NAME = 'Fzt_Hilal_Kaleli_Yedekler';

function getOrCreateFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent.createFolder(name);
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var body = JSON.parse((e.postData && e.postData.contents) || '{}');
    if (SECRET && String(body.secret || '') !== SECRET) {
      return jsonOut_({ ok: false, error: 'Güvenlik anahtarı hatalı.' });
    }

    var root = getOrCreateFolder_(DriveApp.getRootFolder(), ROOT_FOLDER_NAME);
    var action = body.action || '';
    var payload = body.payload || {};

    if (action === 'ping') {
      return jsonOut_({ ok: true, rootFolderUrl: root.getUrl() });
    }

    if (action === 'full_backup') {
      var backupFolder = getOrCreateFolder_(root, 'Yedekler');
      var fileName = payload.fileName || ('yedek-' + new Date().toISOString().slice(0, 10) + '.json');
      var blob = Utilities.newBlob(String(payload.content || '{}'), 'application/json', fileName);
      var file = backupFolder.createFile(blob);
      return jsonOut_({ ok: true, fileName: file.getName(), fileUrl: file.getUrl() });
    }

    if (action === 'patient_file') {
      var patientsRoot = getOrCreateFolder_(root, 'Danisanlar');
      var pFolder = getOrCreateFolder_(patientsRoot, payload.patientFolder || 'Diger');
      var bytes = Utilities.base64Decode(String(payload.base64 || ''));
      var pBlob = Utilities.newBlob(bytes, payload.mimeType || 'application/octet-stream', payload.fileName || 'dosya');
      var pFile = pFolder.createFile(pBlob);
      return jsonOut_({ ok: true, fileName: pFile.getName(), fileUrl: pFile.getUrl(), folderUrl: pFolder.getUrl() });
    }

    return jsonOut_({ ok: false, error: 'Bilinmeyen işlem: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}
`;
