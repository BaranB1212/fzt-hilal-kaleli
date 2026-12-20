/**
 * Lightweight client-side DICOM (.dcm) parser for MR / X-Ray / CT slices.
 * Extracts clinical metadata (Modality, StudyDate, BodyPartExamined, StudyDescription)
 * and renders uncompressed 8-bit / 16-bit grayscale PixelData to a compressed JPEG DataURL
 * 100% locally in the browser (0 TL, zero external server required).
 */

export interface ParsedDicomResult {
  dataUrl?: string;
  modality?: string;
  studyDate?: string;
  bodyPart?: string;
  description?: string;
  summary: string;
}

function readAscii(view: DataView, offset: number, len: number): string {
  let out = '';
  const end = Math.min(view.byteLength, offset + len);
  for (let i = offset; i < end; i++) {
    const c = view.getUint8(i);
    if (c === 0) break;
    if (c >= 32 && c <= 126) out += String.fromCharCode(c);
  }
  return out.trim();
}

const EXPLICIT_LONG_VRS = new Set(['OB', 'OD', 'OF', 'OL', 'OW', 'SQ', 'UC', 'UN', 'UR', 'UT']);

export async function parseDicomFile(file: File): Promise<ParsedDicomResult> {
  const buf = await file.arrayBuffer();
  const view = new DataView(buf);

  // Verify DICM magic at offset 128
  const hasDicm = buf.byteLength > 132 && readAscii(view, 128, 4) === 'DICM';
  let pos = hasDicm ? 132 : 0;

  let modality = '';
  let studyDate = '';
  let bodyPart = '';
  let description = '';
  let rows = 0;
  let cols = 0;
  let bitsAllocated = 16;
  let pixelRep = 0;
  let samplesPerPixel = 1;
  let pixelDataOffset = -1;
  let pixelDataLength = 0;
  let isEncapsulated = false;

  const limit = view.byteLength - 8;
  let safety = 0;

  while (pos < limit && safety < 5000) {
    safety++;
    const group = view.getUint16(pos, true);
    const elem = view.getUint16(pos + 2, true);
    pos += 4;

    // Check if Explicit VR (2 uppercase ASCII letters)
    const c1 = view.getUint8(pos);
    const c2 = view.getUint8(pos + 1);
    const isExplicit = c1 >= 65 && c1 <= 90 && c2 >= 65 && c2 <= 90;
    let vr = '';
    let len = 0;

    if (isExplicit) {
      vr = String.fromCharCode(c1, c2);
      pos += 2;
      if (EXPLICIT_LONG_VRS.has(vr)) {
        pos += 2; // reserved 2 bytes
        if (pos + 4 > view.byteLength) break;
        len = view.getUint32(pos, true);
        pos += 4;
      } else {
        if (pos + 2 > view.byteLength) break;
        len = view.getUint16(pos, true);
        pos += 2;
      }
    } else {
      if (pos + 4 > view.byteLength) break;
      len = view.getUint32(pos, true);
      pos += 4;
    }

    // Undefined length (0xFFFFFFFF) — common for SQ or encapsulated PixelData
    if (len === 0xffffffff) {
      if (group === 0x7fe0 && elem === 0x0010) {
        isEncapsulated = true;
        break;
      }
      // Skip sequence gently until sequence delimitation (FFFE,E0DD)
      let foundEnd = false;
      while (pos < limit) {
        if (view.getUint16(pos, true) === 0xfffe && view.getUint16(pos + 2, true) === 0xe0dd) {
          pos += 8;
          foundEnd = true;
          break;
        }
        pos += 2;
      }
      if (!foundEnd) break;
      continue;
    }

    if (pos + len > view.byteLength) break;

    // Extract key clinical tags
    if (group === 0x0008 && elem === 0x0060) modality = readAscii(view, pos, len);
    else if (group === 0x0008 && elem === 0x0020) studyDate = readAscii(view, pos, len);
    else if (group === 0x0008 && elem === 0x1030) description = readAscii(view, pos, len);
    else if (group === 0x0008 && elem === 0x103e && !description) description = readAscii(view, pos, len);
    else if (group === 0x0018 && elem === 0x0015) bodyPart = readAscii(view, pos, len);
    else if (group === 0x0028 && elem === 0x0002 && len >= 2) samplesPerPixel = view.getUint16(pos, true);
    else if (group === 0x0028 && elem === 0x0010 && len >= 2) rows = view.getUint16(pos, true);
    else if (group === 0x0028 && elem === 0x0011 && len >= 2) cols = view.getUint16(pos, true);
    else if (group === 0x0028 && elem === 0x0100 && len >= 2) bitsAllocated = view.getUint16(pos, true);
    else if (group === 0x0028 && elem === 0x0103 && len >= 2) pixelRep = view.getUint16(pos, true);
    else if (group === 0x7fe0 && elem === 0x0010) {
      pixelDataOffset = pos;
      pixelDataLength = len;
      break;
    }

    pos += len;
  }

  let dataUrl: string | undefined;

  // Render uncompressed grayscale slice onto canvas (auto min-max windowing)
  if (
    !isEncapsulated &&
    pixelDataOffset >= 0 &&
    rows > 16 &&
    cols > 16 &&
    rows <= 2048 &&
    cols <= 2048 &&
    samplesPerPixel === 1
  ) {
    try {
      const count = rows * cols;
      const is16 = bitsAllocated > 8;
      if (pixelDataLength >= count * (is16 ? 2 : 1)) {
        const pixels = new Float32Array(count);
        let min = Infinity;
        let max = -Infinity;
        for (let i = 0; i < count; i++) {
          const val = is16
            ? pixelRep === 1
              ? view.getInt16(pixelDataOffset + i * 2, true)
              : view.getUint16(pixelDataOffset + i * 2, true)
            : view.getUint8(pixelDataOffset + i);
          pixels[i] = val;
          if (val < min) min = val;
          if (val > max) max = val;
        }
        const range = Math.max(1, max - min);
        const canvas = document.createElement('canvas');
        canvas.width = cols;
        canvas.height = rows;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const imgData = ctx.createImageData(cols, rows);
          for (let i = 0; i < count; i++) {
            const norm = Math.max(0, Math.min(255, Math.round(((pixels[i] - min) / range) * 255)));
            const idx = i * 4;
            imgData.data[idx] = norm;
            imgData.data[idx + 1] = norm;
            imgData.data[idx + 2] = norm;
            imgData.data[idx + 3] = 255;
          }
          ctx.putImageData(imgData, 0, 0);
          // Scale down to max 720px for fast Supabase & Gemini Vision upload
          const maxDim = 720;
          const scale = Math.min(1, maxDim / Math.max(cols, rows));
          const outCanvas = document.createElement('canvas');
          outCanvas.width = Math.round(cols * scale);
          outCanvas.height = Math.round(rows * scale);
          outCanvas.getContext('2d')?.drawImage(canvas, 0, 0, outCanvas.width, outCanvas.height);
          dataUrl = outCanvas.toDataURL('image/jpeg', 0.8);
        }
      }
    } catch {
      // fallback to metadata-only
    }
  }

  const fmtDate =
    studyDate.length === 8
      ? `${studyDate.slice(6, 8)}.${studyDate.slice(4, 6)}.${studyDate.slice(0, 4)}`
      : studyDate;
  const parts = [
    modality ? `Modalite: ${modality}` : 'DICOM Kesit',
    bodyPart ? `Bölge: ${bodyPart}` : '',
    description ? `Seri: ${description}` : '',
    fmtDate ? `Tarih: ${fmtDate}` : '',
  ].filter(Boolean);

  return {
    dataUrl,
    modality,
    studyDate: fmtDate,
    bodyPart,
    description,
    summary: parts.join(' • '),
  };
}
