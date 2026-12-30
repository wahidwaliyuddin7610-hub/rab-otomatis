import type * as pdfjsLib from 'pdfjs-dist';
import type { Point2D } from '../types/rab';

export const PDF_RENDER_SCALE = 1.35;
// 1 PDF point = 1/72 inch = 25.4/72 mm
const PDF_POINTS_PER_METER = 72 / 0.0254;

export interface DetectedDimensionItem {
  id: string;
  kind: 'area' | 'length';
  label: string;
  value: number;
  unit: 'm2' | 'm1';
  rawText: string;
  x: number;
  y: number;
  sourceUnit: 'm2' | 'm' | 'cm' | 'mm';
}

export interface DetectedScaleResult {
  ratio: number; // e.g., 100 for 1:100
  label: string; // e.g., "1:100"
  pixelsPerMeter: number;
  sourceText: string;
}

export interface PageAutoReadResult {
  detectedScale: DetectedScaleResult | null;
  areas: DetectedDimensionItem[];
  lengths: DetectedDimensionItem[];
  totalTextItems: number;
  isLikelyScanned: boolean;
}

interface PositionedText {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Convert architectural scale ratio (e.g. 100 for 1:100) into canvas pixels per real meter
 * at the active pdf.js render scale.
 */
export function scaleRatioToPixelsPerMeter(
  ratio: number,
  renderScale = PDF_RENDER_SCALE
): number {
  const safeRatio = Math.max(1, ratio);
  return (PDF_POINTS_PER_METER / safeRatio) * renderScale;
}

const KNOWN_SCALES = [10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500];

const ROOM_NAME_HINTS =
  /^(living|dining|kitchen|dapur|bedroom|kamar|bathroom|bath|toilet|wc|km|foyer|entrance|terrace|teras|hallway|koridor|garage|garasi|carport|courtyard|taman|laundry|service|gudang|storage|balcony|balkon|master|r\.\s*\w+|ruang\s+\w+|study|office|mushola|tangga|stair|void|deck|patio|porch)/i;

const EXCLUDE_LABEL =
  /^(skala|scale|date|tanggal|drawn|checked|sheet|no\.?|rev|project|client|floor\s*plan|denah|a\.\d+|s\.\d+|m\.\d+|e\.\d+)/i;

function parseLocaleNumber(raw: string): number {
  const cleaned = raw.replace(/\s+/g, '');
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      return Number(cleaned.replace(/\./g, '').replace(',', '.'));
    }
    return Number(cleaned.replace(/,/g, ''));
  }
  if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts[1] && parts[1].length <= 2) {
      return Number(parts[0] + '.' + parts[1]);
    }
    return Number(cleaned.replace(/,/g, ''));
  }
  return Number(cleaned);
}

function findNearestRoomLabel(
  target: PositionedText,
  allTexts: PositionedText[]
): string | null {
  let best: { text: string; dist: number } | null = null;
  for (const t of allTexts) {
    if (t === target) continue;
    const s = t.str.trim();
    if (s.length < 3 || s.length > 32) continue;
    if (!/[a-zA-Z]{3,}/.test(s)) continue;
    if (EXCLUDE_LABEL.test(s)) continue;
    if (/^\d+([.,]\d+)?\s*(m2|m²|mm|cm|m|sqm)?$/i.test(s)) continue;

    const dx = Math.abs(t.x - target.x);
    const dy = target.y - t.y; // positive means t is above target in screen coords
    if (dx > 95) continue;
    if (dy < -18 || dy > 68) continue;

    const weight = ROOM_NAME_HINTS.test(s) ? 0.55 : 1.0;
    const dist = Math.hypot(dx, Math.abs(dy)) * weight;
    if (!best || dist < best.dist) {
      best = { text: s, dist };
    }
  }
  return best ? best.text : null;
}

/**
 * Automatically read scale ratio (1:100, 1:50, etc.), room areas (m²),
 * and CAD dimension lines (mm / cm / m) from a pdf.js page.
 */
export async function autoReadPdfPageDimensions(
  page: pdfjsLib.PDFPageProxy,
  renderScale = PDF_RENDER_SCALE
): Promise<PageAutoReadResult> {
  const viewport = page.getViewport({ scale: renderScale });
  const textContent = await page.getTextContent();

  const items: PositionedText[] = [];
  for (const raw of textContent.items) {
    if (!('str' in raw)) continue;
    const str = raw.str.trim();
    if (!str) continue;
    // Transform PDF coords to viewport canvas coords
    const tx = raw.transform;
    const pdfX = tx[4];
    const pdfY = tx[5];
    const [vx, vy] = viewport.convertToViewportPoint(pdfX, pdfY);
    items.push({
      str,
      x: vx,
      y: vy,
      w: Math.max(10, (raw.width ?? 10) * renderScale),
      h: Math.max(8, Math.abs(tx[3] || tx[0] || 10) * renderScale),
    });
  }

  const fullText = items.map((i) => i.str).join(' ');
  const isLikelyScanned = items.length < 6 || fullText.length < 24;

  // 1. Detect Scale (e.g. "SCALE 1:100", "SKALA 1 : 50", "1:100")
  let detectedScale: DetectedScaleResult | null = null;
  const scaleRegex = /(?:skala|scale)\s*[:.]?\s*1\s*[:/]\s*(\d{2,3})\b|\b1\s*[:/]\s*(20|25|50|75|100|125|150|200|250|500)\b/i;
  const scaleMatch = scaleRegex.exec(fullText);
  if (scaleMatch) {
    const ratio = Number(scaleMatch[1] ?? scaleMatch[2]);
    if (Number.isFinite(ratio) && ratio >= 5 && ratio <= 1000) {
      detectedScale = {
        ratio: KNOWN_SCALES.includes(ratio) ? ratio : ratio,
        label: `1:${ratio}`,
        pixelsPerMeter: scaleRatioToPixelsPerMeter(ratio, renderScale),
        sourceText: scaleMatch[0].trim(),
      };
    }
  }

  // 2. Detect Room Areas (e.g. "26.80 m²", "14,30 m2", "12.5 SQM")
  const areas: DetectedDimensionItem[] = [];
  const seenAreaKey = new Set<string>();
  const areaRegex = /(\d{1,4}(?:[.,]\d{1,2})?)\s*(m2|m²|sqm|sq\.?m)\b/i;

  for (let i = 0; i < items.length; i++) {
    const t = items[i];
    const m = areaRegex.exec(t.str);
    let areaVal = NaN;
    let rawLabel = t.str;

    if (m) {
      areaVal = parseLocaleNumber(m[1]);
    } else if (/^(m2|m²|sqm)$/i.test(t.str) && i > 0) {
      const prev = items[i - 1];
      if (/^\d{1,4}(?:[.,]\d{1,2})?$/.test(prev.str)) {
        areaVal = parseLocaleNumber(prev.str);
        rawLabel = `${prev.str} ${t.str}`;
      }
    }

    if (Number.isFinite(areaVal) && areaVal >= 0.5 && areaVal <= 2000) {
      const key = `${areaVal.toFixed(2)}-${Math.round(t.x / 20)}-${Math.round(t.y / 20)}`;
      if (seenAreaKey.has(key)) continue;
      seenAreaKey.add(key);

      const roomName = findNearestRoomLabel(t, items);
      areas.push({
        id: `auto-area-${i}-${Math.round(t.x)}-${Math.round(t.y)}`,
        kind: 'area',
        label: roomName ? `Luas ${roomName}` : `Luas Area (${areaVal.toFixed(2)} m²)`,
        value: Number(areaVal.toFixed(2)),
        unit: 'm2',
        rawText: rawLabel,
        x: t.x,
        y: t.y,
        sourceUnit: 'm2',
      });
    }
  }

  // 3. Detect CAD Lengths (explicit m/cm OR pure mm integers 500–50000)
  const lengths: DetectedDimensionItem[] = [];
  const seenLenKey = new Set<string>();

  for (let i = 0; i < items.length; i++) {
    const t = items[i];
    const s = t.str.trim();

    // Explicit meters: "3.60 m", "12,5m"
    const mExp = /^(\d{1,3}(?:[.,]\d{1,2})?)\s*m$/i.exec(s);
    if (mExp) {
      const val = parseLocaleNumber(mExp[1]);
      if (val >= 0.3 && val <= 150) {
        const key = `m-${val.toFixed(2)}-${Math.round(t.x / 18)}-${Math.round(t.y / 18)}`;
        if (!seenLenKey.has(key)) {
          seenLenKey.add(key);
          lengths.push({
            id: `auto-len-${i}-${Math.round(t.x)}-${Math.round(t.y)}`,
            kind: 'length',
            label: `Dimensi ${val.toFixed(2)} m`,
            value: Number(val.toFixed(2)),
            unit: 'm1',
            rawText: s,
            x: t.x,
            y: t.y,
            sourceUnit: 'm',
          });
        }
      }
      continue;
    }

    // Explicit cm: "450 cm"
    const cmExp = /^(\d{2,5}(?:[.,]\d{1,2})?)\s*cm$/i.exec(s);
    if (cmExp) {
      const val = parseLocaleNumber(cmExp[1]) / 100;
      if (val >= 0.3 && val <= 150) {
        const key = `cm-${val.toFixed(2)}-${Math.round(t.x / 18)}-${Math.round(t.y / 18)}`;
        if (!seenLenKey.has(key)) {
          seenLenKey.add(key);
          lengths.push({
            id: `auto-len-${i}-${Math.round(t.x)}-${Math.round(t.y)}`,
            kind: 'length',
            label: `Dimensi ${val.toFixed(2)} m`,
            value: Number(val.toFixed(2)),
            unit: 'm1',
            rawText: s,
            x: t.x,
            y: t.y,
            sourceUnit: 'cm',
          });
        }
      }
      continue;
    }

    // CAD millimeter integer: e.g. 3600, 2035, 2985, 4075, 4000, 5340, 6390, 3595, 1480
    if (/^\d{3,5}$/.test(s)) {
      const mm = Number(s);
      // Exclude likely years (2000-2035 if isolated near date? keep 2035 if CAD!)
      const nearYearLabel = items.some(
        (other) =>
          Math.abs(other.x - t.x) < 60 &&
          Math.abs(other.y - t.y) < 16 &&
          /(date|tanggal|tahun|year|rev|202\d)/i.test(other.str)
      );
      if (nearYearLabel) continue;

      if (mm >= 500 && mm <= 40000) {
        const valM = Number((mm / 1000).toFixed(2));
        const key = `mm-${mm}-${Math.round(t.x / 18)}-${Math.round(t.y / 18)}`;
        if (!seenLenKey.has(key)) {
          seenLenKey.add(key);
          lengths.push({
            id: `auto-len-${i}-${Math.round(t.x)}-${Math.round(t.y)}`,
            kind: 'length',
            label: `Dimensi ${s} mm (${valM.toFixed(2)} m)`,
            value: valM,
            unit: 'm1',
            rawText: `${s} mm`,
            x: t.x,
            y: t.y,
            sourceUnit: 'mm',
          });
        }
      }
    }
  }

  return {
    detectedScale,
    areas: areas.sort((a, b) => b.value - a.value).slice(0, 40),
    lengths: lengths.sort((a, b) => b.value - a.value).slice(0, 50),
    totalTextItems: items.length,
    isLikelyScanned,
  };
}

export function buildAutoCalibrationLine(ratio: number, canvasW: number, canvasH: number): {
  p1: Point2D;
  p2: Point2D;
  realMeters: number;
  pixelsPerMeter: number;
  calibratedAt: string;
} {
  const ppm = scaleRatioToPixelsPerMeter(ratio);
  const realMeters = 5;
  const linePx = Math.min(canvasW * 0.4, realMeters * ppm);
  const actualRealMeters = Number((linePx / ppm).toFixed(2));
  const y = canvasH - 28;
  return {
    p1: { x: 40, y },
    p2: { x: 40 + linePx, y },
    realMeters: actualRealMeters,
    pixelsPerMeter: ppm,
    calibratedAt: new Date().toISOString(),
  };
}
