import type {
  AhspItem,
  MaterialRecapRow,
  Point2D,
  PriceItem,
  RabLineItem,
  ScheduleItem,
  VolumeItem,
} from '../types/rab';

export function calculateAhspBreakdown(
  ahsp: AhspItem,
  priceCatalog: PriceItem[],
  ikkFactor: number
) {
  const priceMap = new Map(priceCatalog.map((p) => [p.id, p]));
  let upah = 0;
  let bahan = 0;
  let alat = 0;

  const lines = ahsp.coefficients.map((coef) => {
    const priceItem = priceMap.get(coef.priceItemId);
    const basePrice = priceItem?.basePrice ?? 0;
    const adjustedPrice = basePrice * ikkFactor;
    const subtotal = coef.coefficient * adjustedPrice;
    if (coef.type === 'Upah') upah += subtotal;
    else if (coef.type === 'Bahan') bahan += subtotal;
    else alat += subtotal;

    return {
      ...coef,
      priceItem,
      basePrice,
      adjustedPrice,
      subtotal,
    };
  });

  const hsp = upah + bahan + alat;
  return { lines, upah, bahan, alat, hsp };
}

export function getAhspHsp(
  ahspCode: string,
  ahspList: AhspItem[],
  priceCatalog: PriceItem[],
  ikkFactor: number
): number {
  const found = ahspList.find((a) => a.code === ahspCode);
  if (!found) return 0;
  return calculateAhspBreakdown(found, priceCatalog, ikkFactor).hsp;
}

export function isRabLineOutOfSync(
  line: RabLineItem,
  volumeItems: VolumeItem[]
): boolean {
  if (!line.linkedVolumeId) return false;
  const vol = volumeItems.find((v) => v.id === line.linkedVolumeId);
  if (!vol) return false;
  if (line.syncedVolumeValue === null) return true;
  return Math.abs(vol.volume - line.syncedVolumeValue) > 0.0005;
}

export function calculateRabTotals(
  rabItems: RabLineItem[],
  ahspList: AhspItem[],
  priceCatalog: PriceItem[],
  ikkFactor: number,
  overheadPercent: number,
  ppnPercent: number
) {
  const hspMap = new Map<string, number>();
  for (const a of ahspList) {
    hspMap.set(a.code, calculateAhspBreakdown(a, priceCatalog, ikkFactor).hsp);
  }

  const divisionMap = new Map<string, { division: string; subtotal: number; itemCount: number }>();
  let directCost = 0;

  for (const line of rabItems) {
    const hsp = hspMap.get(line.ahspCode) ?? 0;
    const total = line.volume * hsp;
    directCost += total;
    const existing = divisionMap.get(line.division);
    if (existing) {
      existing.subtotal += total;
      existing.itemCount += 1;
    } else {
      divisionMap.set(line.division, {
        division: line.division,
        subtotal: total,
        itemCount: 1,
      });
    }
  }

  const overheadAmount = directCost * (overheadPercent / 100);
  const subtotalBeforeTax = directCost + overheadAmount;
  const ppnAmount = subtotalBeforeTax * (ppnPercent / 100);
  const grandTotal = subtotalBeforeTax + ppnAmount;

  return {
    directCost,
    overheadAmount,
    subtotalBeforeTax,
    ppnAmount,
    grandTotal,
    divisions: Array.from(divisionMap.values()),
    hspMap,
  };
}

function getPackNote(name: string, unit: string, qty: number): string {
  const lowerName = name.toLowerCase();
  const lowerUnit = unit.toLowerCase();

  if (lowerName.includes('semen') && lowerUnit === 'kg') {
    const zak50 = Math.ceil(qty / 50);
    const zak40 = Math.ceil(qty / 40);
    return `± ${zak50} zak (50 kg) / ${zak40} zak (40 kg)`;
  }
  if (lowerName.includes('keramik') && (lowerUnit === 'bh' || lowerUnit === 'buah')) {
    const dus = Math.ceil(qty / 6);
    return `± ${dus} dus (isi 6 bh/dus)`;
  }
  if (lowerName.includes('keramik') && lowerUnit === 'm2') {
    return `± ${Math.ceil(qty * 1.05)} dus (cadangan 5%)`;
  }
  if (lowerName.includes('bata ringan') && lowerUnit === 'm3') {
    return `± ${Math.ceil(qty * 83)} buah (ukuran 60×20×10)`;
  }
  if (lowerName.includes('besi beton') && lowerUnit === 'kg') {
    const batangD10 = Math.ceil(qty / 7.4);
    return `± ${batangD10} batang (setara Ø10 - 12m)`;
  }
  if (lowerName.includes('cat') && lowerUnit === 'kg') {
    const pail25 = Math.ceil(qty / 25);
    const galon5 = Math.ceil(qty / 5);
    return `± ${galon5} galon (5 kg) / ${pail25} pail (25 kg)`;
  }
  if (lowerName.includes('pasir') && lowerUnit === 'm3') {
    const truk = (qty / 6).toFixed(1);
    return `± ${truk} rit dump truck (6 m³)`;
  }
  if (lowerName.includes('batu belah') && lowerUnit === 'm3') {
    const truk = (qty / 6).toFixed(1);
    return `± ${truk} rit dump truck (6 m³)`;
  }
  return '-';
}

export function aggregateMaterialRecap(
  rabItems: RabLineItem[],
  ahspList: AhspItem[],
  priceCatalog: PriceItem[],
  ikkFactor: number
): MaterialRecapRow[] {
  const ahspMap = new Map(ahspList.map((a) => [a.code, a]));
  const priceMap = new Map(priceCatalog.map((p) => [p.id, p]));
  const totals = new Map<string, { qty: number; usedIn: Set<string> }>();

  for (const line of rabItems) {
    const ahsp = ahspMap.get(line.ahspCode);
    if (!ahsp || line.volume <= 0) continue;

    for (const coef of ahsp.coefficients) {
      if (coef.type !== 'Bahan') continue;
      const qty = line.volume * coef.coefficient;
      if (qty <= 0) continue;
      const existing = totals.get(coef.priceItemId);
      if (existing) {
        existing.qty += qty;
        existing.usedIn.add(line.id);
      } else {
        totals.set(coef.priceItemId, {
          qty,
          usedIn: new Set([line.id]),
        });
      }
    }
  }

  const rows: MaterialRecapRow[] = [];
  for (const [priceItemId, agg] of totals.entries()) {
    const item = priceMap.get(priceItemId);
    if (!item) continue;
    const unitPriceWithIkk = item.basePrice * ikkFactor;
    rows.push({
      priceItemId,
      code: item.code,
      name: item.name,
      unit: item.unit,
      totalQty: agg.qty,
      unitPriceWithIkk,
      totalCost: agg.qty * unitPriceWithIkk,
      packNote: getPackNote(item.name, item.unit, agg.qty),
      usedInCount: agg.usedIn.size,
    });
  }

  return rows.sort((a, b) => b.totalCost - a.totalCost);
}

export function calculateSCurveData(
  divisions: { division: string; subtotal: number }[],
  scheduleItems: ScheduleItem[]
) {
  const totalDirect = divisions.reduce((s, d) => s + d.subtotal, 0);
  if (totalDirect <= 0) return { rows: [], maxWeek: 12, divisionWeights: [] };

  const schedMap = new Map(scheduleItems.map((s) => [s.division, s]));
  let maxWeek = 1;

  const divisionWeights = divisions.map((d) => {
    const s = schedMap.get(d.division) ?? {
      startWeek: 1,
      durationWeeks: 2,
    };
    const endWeek = s.startWeek + s.durationWeeks - 1;
    if (endWeek > maxWeek) maxWeek = endWeek;
    return {
      division: d.division,
      subtotal: d.subtotal,
      weightPercent: (d.subtotal / totalDirect) * 100,
      startWeek: Math.max(1, s.startWeek),
      durationWeeks: Math.max(1, s.durationWeeks),
    };
  });

  const rows = [];
  let cumulative = 0;

  for (let w = 1; w <= maxWeek; w++) {
    let weeklyWeight = 0;
    for (const dw of divisionWeights) {
      const endWeek = dw.startWeek + dw.durationWeeks - 1;
      if (w >= dw.startWeek && w <= endWeek) {
        weeklyWeight += dw.weightPercent / dw.durationWeeks;
      }
    }
    cumulative += weeklyWeight;
    rows.push({
      week: `M${w}`,
      weekNum: w,
      weekly: Number(weeklyWeight.toFixed(2)),
      cumulative: Number(Math.min(100, cumulative).toFixed(2)),
    });
  }

  return { rows, maxWeek, divisionWeights };
}

export function distanceBetween(p1: Point2D, p2: Point2D): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.hypot(dx, dy);
}

export function polylineLengthMeters(
  points: Point2D[],
  pixelsPerMeter: number
): number {
  if (points.length < 2 || pixelsPerMeter <= 0) return 0;
  let totalPx = 0;
  for (let i = 1; i < points.length; i++) {
    totalPx += distanceBetween(points[i - 1], points[i]);
  }
  return totalPx / pixelsPerMeter;
}

export function polygonAreaSquareMeters(
  points: Point2D[],
  pixelsPerMeter: number
): number {
  if (points.length < 3 || pixelsPerMeter <= 0) return 0;
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const j = (i + 1) % points.length;
    area += points[i].x * points[j].y;
    area -= points[j].x * points[i].y;
  }
  const areaPx = Math.abs(area) / 2;
  return areaPx / (pixelsPerMeter * pixelsPerMeter);
}
