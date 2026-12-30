export type NavPage =
  | 'dashboard'
  | 'database'
  | 'pdf-takeoff'
  | 'volume'
  | 'rab'
  | 'materials'
  | 'scurve';

export type ResourceCategory = 'Upah' | 'Bahan' | 'Alat';

export type DisciplineTag = 'Arsitektur' | 'Struktur' | 'MEP' | 'Jadwal/Tabel';

export type VolumeStatus = 'Draft' | 'Terkunci';

export interface ProjectInfo {
  name: string;
  client: string;
  location: string;
  date: string;
  buildingAreaM2: number;
  selectedIkkId: string;
  overheadPercent: number;
  ppnPercent: number;
  documentNumber: string;
}

export interface IkkRegion {
  id: string;
  region: string;
  province: string;
  ikk: number;
  year: number;
}

export interface PriceItem {
  id: string;
  code: string;
  name: string;
  category: ResourceCategory;
  unit: string;
  basePrice: number;
  source: string;
  lastUpdated: string;
}

export interface AhspCoefficient {
  id: string;
  priceItemId: string;
  type: ResourceCategory;
  coefficient: number;
}

export interface AhspItem {
  id: string;
  code: string;
  name: string;
  division: string;
  unit: string;
  sourceRef: string;
  coefficients: AhspCoefficient[];
}

export interface Point2D {
  x: number;
  y: number;
}

export interface PageCalibration {
  p1: Point2D;
  p2: Point2D;
  realMeters: number;
  pixelsPerMeter: number;
  calibratedAt: string;
}

export interface PdfPageMeta {
  pageNumber: number;
  discipline: DisciplineTag;
  label?: string;
  calibration: PageCalibration | null;
  warnings: string[];
}

export interface PdfDocumentMeta {
  fileName: string;
  pageCount: number;
  uploadedAt: string;
  isDemoBlueprint: boolean;
  pages: Record<number, PdfPageMeta>;
}

export type MeasurementType = 'polyline' | 'polygon' | 'counter';

export interface PdfMeasurement {
  id: string;
  pageNumber: number;
  discipline: DisciplineTag;
  type: MeasurementType;
  label: string;
  points: Point2D[];
  value: number;
  unit: string;
  ahspCode: string;
  status: VolumeStatus;
  linkedVolumeId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PdfTableCandidate {
  id: string;
  pageNumber: number;
  discipline: DisciplineTag;
  label: string;
  volume: number;
  unit: string;
  ahspCode: string;
  rawText: string;
  confidence: 'Tinggi' | 'Sedang' | 'Rendah';
  status: VolumeStatus;
  linkedVolumeId?: string;
}

export interface VolumeItem {
  id: string;
  label: string;
  category: string;
  unit: string;
  volume: number;
  source: 'Manual' | 'PDF';
  status: VolumeStatus;
  ahspCode?: string;
  pdfPageNumber?: number;
  pdfDiscipline?: DisciplineTag;
  pdfMeasurementId?: string;
  pdfCandidateId?: string;
  formulaDetail?: string;
  updatedAt: string;
}

export interface RabLineItem {
  id: string;
  division: string;
  ahspCode: string;
  description: string;
  unit: string;
  volume: number;
  linkedVolumeId: string | null;
  syncedVolumeValue: number | null;
  lastSyncedAt: string | null;
  note?: string;
}

export interface ScheduleItem {
  id: string;
  division: string;
  startWeek: number;
  durationWeeks: number;
}

export interface AppDataState {
  version: number;
  project: ProjectInfo;
  ikk_regions: IkkRegion[];
  price_catalog: PriceItem[];
  ahsp_coefficients: AhspItem[];
  pdfDocumentMeta: PdfDocumentMeta | null;
  pdfMeasurements: PdfMeasurement[];
  pdfTableCandidates: PdfTableCandidate[];
  volumeItems: VolumeItem[];
  rabItems: RabLineItem[];
  scheduleItems: ScheduleItem[];
  lastSavedAt: string;
}

export interface MaterialRecapRow {
  priceItemId: string;
  code: string;
  name: string;
  unit: string;
  totalQty: number;
  unitPriceWithIkk: number;
  totalCost: number;
  packNote: string;
  usedInCount: number;
}
