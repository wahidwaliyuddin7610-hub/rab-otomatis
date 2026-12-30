import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  FileUp,
  Lock,
  Move,
  Pentagon,
  Plus,
  Ruler,
  ScanText,
  Sparkles,
  Spline,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  DisciplineTag,
  PdfDocumentMeta,
  PdfMeasurement,
  PdfTableCandidate,
  Point2D,
  VolumeStatus,
} from '../types/rab';
import {
  distanceBetween,
  polygonAreaSquareMeters,
  polylineLengthMeters,
} from '../utils/calculations';
import { formatNumber, parseCsvRows, uid } from '../utils/format';
import {
  autoReadPdfPageDimensions,
  buildAutoCalibrationLine,
  PDF_RENDER_SCALE,
  type DetectedDimensionItem,
  type PageAutoReadResult,
} from '../utils/pdfDimensionReader';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type TakeoffMode = 'table' | 'measure' | 'counter';
type MeasureTool = 'pan' | 'calibrate' | 'polyline' | 'polygon' | 'counter';

const DISCIPLINES: DisciplineTag[] = ['Arsitektur', 'Struktur', 'MEP', 'Jadwal/Tabel'];

const CANVAS_W = 800;
const CANVAS_H = 580;

function drawDemoBlueprint(ctx: CanvasRenderingContext2D, pageNumber: number, w: number, h: number) {
  ctx.save();
  ctx.fillStyle = '#0e0e11';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid
  ctx.strokeStyle = '#1b1b20';
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Border & title block
  ctx.strokeStyle = '#3f3f46';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '600 12px Inter, sans-serif';
  const titles: Record<number, string> = {
    1: 'ARS-01 — DENAH LANTAI 1 (SKALA 1:100 • REFERENSI 12.0 m)',
    2: 'STR-01 — DENAH PONDASI & SLOOF (BELUM DIKALIBRASI)',
    3: 'MEP-01 — RENCANA TITIK LAMPU & PLUMBING',
    4: 'SCH-01 — JADWAL PINTU, JENDELA & REKAP LUASAN',
  };
  ctx.fillText(titles[pageNumber] ?? `GAMBAR KERJA HALAMAN ${pageNumber}`, 40, 48);

  if (pageNumber === 1 || pageNumber === 2 || pageNumber === 3) {
    // Outer wall rectangle 12m x 7m -> 480 x 280 px (40 px/m)
    ctx.strokeStyle = pageNumber === 2 ? '#a1a1aa' : '#e4e4e7';
    ctx.lineWidth = pageNumber === 2 ? 3 : 2.5;
    ctx.strokeRect(100, 140, 480, 280);

    // Interior room partitions
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(260, 140);
    ctx.lineTo(260, 420);
    ctx.moveTo(420, 140);
    ctx.lineTo(420, 290);
    ctx.moveTo(260, 290);
    ctx.lineTo(580, 290);
    ctx.moveTo(100, 260);
    ctx.lineTo(260, 260);
    ctx.stroke();

    // Room labels
    ctx.fillStyle = '#71717a';
    ctx.font = '500 11px Inter, sans-serif';
    ctx.fillText('R. TIDUR UTAMA', 130, 200);
    ctx.fillText('KAMAR MANDI', 135, 345);
    ctx.fillText('R. TAMU / KELUARGA', 285, 220);
    ctx.fillText('DAPUR & MAKAN', 295, 355);
    ctx.fillText('R. TIDUR 2', 465, 220);
    ctx.fillText('R. TIDUR 3', 465, 355);

    if (pageNumber === 2) {
      // Footing squares / column points
      ctx.fillStyle = '#27272a';
      ctx.strokeStyle = '#d4d4d8';
      ctx.lineWidth = 1.2;
      const xs = [100, 260, 420, 580];
      const ys = [140, 290, 420];
      for (const x of xs) {
        for (const y of ys) {
          ctx.fillRect(x - 10, y - 10, 20, 20);
          ctx.strokeRect(x - 10, y - 10, 20, 20);
        }
      }
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '500 10px JetBrains Mono, monospace';
      ctx.fillText('SLOOF 15×20 / PONDASI BATU BELAH', 100, 125);
    }

    if (pageNumber === 3) {
      // Plumbing dashed line
      ctx.save();
      ctx.strokeStyle = '#71717a';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(100, 380);
      ctx.lineTo(220, 380);
      ctx.lineTo(220, 310);
      ctx.lineTo(360, 310);
      ctx.stroke();
      ctx.restore();
    }

    // Bottom dimension bar (12.0 m reference)
    ctx.strokeStyle = '#a1a1aa';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(100, 520);
    ctx.lineTo(580, 520);
    ctx.moveTo(100, 512);
    ctx.lineTo(100, 528);
    ctx.moveTo(580, 512);
    ctx.lineTo(580, 528);
    ctx.stroke();

    ctx.fillStyle = '#f4f4f5';
    ctx.font = '600 12px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('12.00 m', 340, 510);
    ctx.textAlign = 'left';

    // Side dimension bar (7.0 m)
    ctx.beginPath();
    ctx.moveTo(620, 140);
    ctx.lineTo(620, 420);
    ctx.moveTo(612, 140);
    ctx.lineTo(628, 140);
    ctx.moveTo(612, 420);
    ctx.lineTo(628, 420);
    ctx.stroke();
    ctx.fillText('7.00 m', 636, 285);
  } else {
    // Schedule sheet preview
    ctx.strokeStyle = '#3f3f46';
    ctx.fillStyle = '#18181c';
    ctx.fillRect(60, 90, w - 120, 380);
    ctx.strokeRect(60, 90, w - 120, 380);

    const rows = [
      ['KODE', 'ITEM JADWAL', 'UKURAN / KETERANGAN', 'QTY'],
      ['P1', 'Pintu Utama Engineering', '90 × 210 cm', '1 unit'],
      ['P2', 'Pintu Kamar Tidur', '80 × 210 cm', '4 unit'],
      ['P3', 'Pintu Kamar Mandi', '70 × 200 cm', '2 unit'],
      ['J1', 'Jendela Aluminium', '150 × 120 cm', '5 unit'],
      ['J2', 'Jendela Ventilasi / Dapur', '80 × 120 cm', '3 unit'],
      ['ATAP', 'Rangka & Genteng Metal', 'Slope 30° (faktor 1,154)', '112,0 m²'],
    ];

    rows.forEach((r, idx) => {
      const y = 126 + idx * 44;
      if (idx === 0) {
        ctx.fillStyle = '#27272a';
        ctx.fillRect(60, y - 24, w - 120, 38);
      } else {
        ctx.strokeStyle = '#27272a';
        ctx.beginPath();
        ctx.moveTo(60, y + 14);
        ctx.lineTo(w - 60, y + 14);
        ctx.stroke();
      }
      ctx.fillStyle = idx === 0 ? '#f4f4f5' : '#d4d4d8';
      ctx.font = idx === 0 ? '600 11px Inter, sans-serif' : '400 12px Inter, sans-serif';
      ctx.fillText(r[0], 84, y);
      ctx.fillText(r[1], 160, y);
      ctx.fillText(r[2], 390, y);
      ctx.fillText(r[3], 615, y);
    });
  }

  // Title block footer
  ctx.fillStyle = '#52525b';
  ctx.font = '500 10px JetBrains Mono, monospace';
  ctx.fillText('DEMO BLUEPRINT INTERAKTIF — UPLOAD PDF ASLI KAPAN SAJA DI TOMBOL KANAN ATAS', 40, h - 32);
  ctx.restore();
}

export const PdfTakeoffPage: React.FC = () => {
  const {
    state,
    selectedPdfPage,
    setSelectedPdfPage,
    pdfBinary,
    setPdfBinary,
    setPdfDocumentMeta,
    setPageDiscipline,
    setPageCalibration,
    addOrUpdatePdfMeasurement,
    deletePdfMeasurement,
    saveMeasurementToVolume,
    addPdfTableCandidates,
    updatePdfTableCandidate,
    deletePdfTableCandidate,
    commitCandidateToVolume,
    addVolumeItem,
    showToast,
  } = useApp();

  const meta = state.pdfDocumentMeta;
  const pageCount = meta?.pageCount ?? 1;
  const currentPageMeta = meta?.pages[selectedPdfPage] ?? {
    pageNumber: selectedPdfPage,
    discipline: 'Arsitektur' as DisciplineTag,
    calibration: null,
    warnings: ['Skala belum dikalibrasi.'],
  };

  const [mode, setMode] = useState<TakeoffMode>('measure');
  const [tool, setTool] = useState<MeasureTool>('pan');
  const [zoom, setZoom] = useState<number>(0.85);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<Point2D>({ x: 0, y: 0 });

  // Active drawing draft points (in canvas logical coordinates)
  const [draftPoints, setDraftPoints] = useState<Point2D[]>([]);
  const [calibPending, setCalibPending] = useState<{ p1: Point2D; p2: Point2D } | null>(null);
  const [calibMeters, setCalibMeters] = useState<string>('12');

  // Form for finishing measurement
  const [measLabel, setMeasLabel] = useState('');
  const [measAhspCode, setMeasAhspCode] = useState(state.ahsp_coefficients[0]?.code ?? '');

  // Auto dimension reader state
  const [autoResults, setAutoResults] = useState<Record<number, PageAutoReadResult>>({});
  const [isAutoReading, setIsAutoReading] = useState(false);
  const [showAutoBadges, setShowAutoBadges] = useState(true);
  const [highlightedDimId, setHighlightedDimId] = useState<string | null>(null);
  const [quickScaleRatio, setQuickScaleRatio] = useState<number>(100);

  // pdf.js doc ref
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [canvasSize, setCanvasSize] = useState({ w: CANVAS_W, h: CANVAS_H });
  const [isExtractingText, setIsExtractingText] = useState(false);

  const mainCanvasRef = useRef<HTMLCanvasElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const fallbackInputRef = useRef<HTMLInputElement>(null);

  // Load pdf.js document when binary exists
  useEffect(() => {
    let active = true;
    if (!pdfBinary) {
      setPdfDoc(null);
      return;
    }
    const copy = pdfBinary.slice();
    const loadingTask = pdfjsLib.getDocument({ data: copy });
    loadingTask.promise
      .then((doc) => {
        if (active) setPdfDoc(doc);
      })
      .catch((err) => {
        console.error(err);
        showToast('Gagal memuat dokumen PDF dengan pdf.js.', 'error');
      });
    return () => {
      active = false;
    };
  }, [pdfBinary]);

  // Render active page to canvas
  useEffect(() => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (pdfDoc) {
      let cancelled = false;
      pdfDoc.getPage(Math.min(selectedPdfPage, pdfDoc.numPages)).then((page) => {
        if (cancelled) return;
        const viewport = page.getViewport({ scale: PDF_RENDER_SCALE });
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        setCanvasSize({ w: canvas.width, h: canvas.height });
        const renderCtx = {
          canvasContext: ctx,
          viewport,
          canvas,
        };
        page.render(renderCtx as Parameters<typeof page.render>[0]);
      });
      return () => {
        cancelled = true;
      };
    } else {
      canvas.width = CANVAS_W;
      canvas.height = CANVAS_H;
      setCanvasSize({ w: CANVAS_W, h: CANVAS_H });
      drawDemoBlueprint(ctx, selectedPdfPage, CANVAS_W, CANVAS_H);
    }
  }, [pdfDoc, selectedPdfPage]);

  // Run automatic dimension & scale reading for a given pdf.js page
  const runAutoReadPage = async (doc: pdfjsLib.PDFDocumentProxy, pageNumber: number, silent = false) => {
    setIsAutoReading(true);
    try {
      const page = await doc.getPage(Math.min(pageNumber, doc.numPages));
      const viewport = page.getViewport({ scale: PDF_RENDER_SCALE });
      const res = await autoReadPdfPageDimensions(page, PDF_RENDER_SCALE);
      setAutoResults((prev) => ({ ...prev, [pageNumber]: res }));

      // Automatically apply detected scale if present (or 1:100 fallback when page has no calibration yet)
      if (res.detectedScale) {
        setQuickScaleRatio(res.detectedScale.ratio);
        setPageCalibration(
          pageNumber,
          buildAutoCalibrationLine(res.detectedScale.ratio, viewport.width, viewport.height)
        );
      } else if (!state.pdfDocumentMeta?.pages[pageNumber]?.calibration) {
        setQuickScaleRatio(100);
        setPageCalibration(
          pageNumber,
          buildAutoCalibrationLine(100, viewport.width, viewport.height)
        );
      }

      if (!silent) {
        if (res.isLikelyScanned) {
          showToast(
            'PDF ini kemungkinan hasil scan gambar sehingga teks dimensi tidak terbaca. Anda tetap bisa memilih Skala Preset (1:50/1:100) atau upload CSV/JSON.',
            'warning'
          );
        } else {
          showToast(
            `Berhasil membaca ${res.areas.length} luas ruangan & ${res.lengths.length} dimensi panjang dari Hal. ${pageNumber}${res.detectedScale ? ` (Skala ${res.detectedScale.label})` : ''}.`,
            'success'
          );
        }
      }
    } catch (err) {
      console.error(err);
      if (!silent) showToast('Gagal membaca dimensi otomatis dari PDF.', 'error');
    } finally {
      setIsAutoReading(false);
    }
  };

  // Switch mode syncs default tool cleanly
  useEffect(() => {
    setDraftPoints([]);
    setCalibPending(null);
    if (mode === 'counter') setTool('counter');
    else if (mode === 'measure') {
      setTool('pan');
    } else {
      setTool('pan');
    }
  }, [mode, selectedPdfPage]);

  const pageMeasurements = useMemo(
    () => state.pdfMeasurements.filter((m) => m.pageNumber === selectedPdfPage),
    [state.pdfMeasurements, selectedPdfPage]
  );

  const pageCandidates = useMemo(
    () => state.pdfTableCandidates.filter((c) => c.pageNumber === selectedPdfPage),
    [state.pdfTableCandidates, selectedPdfPage]
  );

  const currentAuto = autoResults[selectedPdfPage] ?? null;

  const handleApplyPresetScale = (ratio: number) => {
    setQuickScaleRatio(ratio);
    setPageCalibration(selectedPdfPage, buildAutoCalibrationLine(ratio, canvasSize.w, canvasSize.h));
  };

  const handleSaveDetectedToVolume = (item: DetectedDimensionItem, status: VolumeStatus = 'Draft') => {
    const defaultAhsp =
      item.kind === 'area' ? 'A.4.4.3.35' : 'A.4.1.1.35';
    addVolumeItem({
      label: item.label,
      category: currentPageMeta.discipline,
      unit: item.unit,
      volume: item.value,
      source: 'PDF',
      status,
      ahspCode: defaultAhsp,
      pdfPageNumber: selectedPdfPage,
      pdfDiscipline: currentPageMeta.discipline,
      formulaDetail: `Baca Otomatis PDF Hal. ${selectedPdfPage} (${item.rawText})`,
    });
  };

  const handleSaveAllAreasToVolume = () => {
    if (!currentAuto || currentAuto.areas.length === 0) return;
    currentAuto.areas.forEach((area) => {
      addVolumeItem({
        label: area.label,
        category: currentPageMeta.discipline,
        unit: 'm2',
        volume: area.value,
        source: 'PDF',
        status: 'Draft',
        ahspCode: 'A.4.4.3.35',
        pdfPageNumber: selectedPdfPage,
        pdfDiscipline: currentPageMeta.discipline,
        formulaDetail: `Baca Otomatis PDF Hal. ${selectedPdfPage} (${area.rawText})`,
      });
    });
    showToast(`${currentAuto.areas.length} luas ruangan ditambahkan ke Kalkulator Volume.`, 'success');
  };

  const handleUploadPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const arrayBuf = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuf);
      const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;

      const pages: PdfDocumentMeta['pages'] = {};
      const initialAuto: Record<number, PageAutoReadResult> = {};

      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const vp = page.getViewport({ scale: PDF_RENDER_SCALE });
        const autoRes = await autoReadPdfPageDimensions(page, PDF_RENDER_SCALE);
        initialAuto[i] = autoRes;
        const ratio = autoRes.detectedScale?.ratio ?? 100;
        pages[i] = {
          pageNumber: i,
          discipline: i === 1 ? 'Arsitektur' : i === 2 ? 'Struktur' : i === 3 ? 'MEP' : 'Jadwal/Tabel',
          label: `Halaman ${i}`,
          calibration: buildAutoCalibrationLine(ratio, vp.width, vp.height),
          warnings: autoRes.isLikelyScanned
            ? ['Teks PDF tidak terbaca (kemungkinan hasil scan).']
            : [],
        };
      }

      setAutoResults(initialAuto);
      setPdfBinary(bytes);
      setPdfDocumentMeta(
        {
          fileName: file.name,
          pageCount: doc.numPages,
          uploadedAt: new Date().toISOString(),
          isDemoBlueprint: false,
          pages,
        },
        true
      );
      setSelectedPdfPage(1);
      setZoom(0.85);
      setPan({ x: 0, y: 0 });
      const p1 = initialAuto[1];
      if (p1?.detectedScale) setQuickScaleRatio(p1.detectedScale.ratio);
      showToast(
        `PDF "${file.name}" dimuat & dibaca otomatis: ${p1?.areas.length ?? 0} luas ruangan, ${p1?.lengths.length ?? 0} dimensi panjang${p1?.detectedScale ? ` (Skala ${p1.detectedScale.label})` : ' (Skala default 1:100)'}.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File PDF tidak dapat dibaca.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleExtractPageText = async () => {
    if (!pdfDoc) {
      showToast('Menggunakan contoh baris tabel dari Demo Blueprint.', 'info');
      return;
    }
    setIsExtractingText(true);
    try {
      const page = await pdfDoc.getPage(selectedPdfPage);
      const tc = await page.getTextContent();
      const lines = tc.items
        .map((it) => ('str' in it ? it.str.trim() : ''))
        .filter((s) => s.length > 0);
      const joined = lines.join(' ');
      if (joined.length < 25) {
        showToast(
          'Teks PDF sangat sedikit / kemungkinan hasil scan. Gunakan upload CSV/JSON fallback.',
          'warning'
        );
        return;
      }

      // Extract simple candidate rows matching numbers + units
      const candidates: PdfTableCandidate[] = [];
      const regex = /([A-Za-z0-9][A-Za-z0-9\s/().-]{3,42}?)\s+(\d+(?:[.,]\d+)?)\s*(m2|m²|m3|m³|m1|m|unit|titik|buah|bh|kg)\b/gi;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(joined)) !== null && candidates.length < 15) {
        const vol = Number(match[2].replace(',', '.'));
        if (!Number.isFinite(vol) || vol <= 0) continue;
        candidates.push({
          id: uid('cand'),
          pageNumber: selectedPdfPage,
          discipline: currentPageMeta.discipline,
          label: match[1].trim(),
          volume: vol,
          unit: match[3].replace('²', '2').replace('³', '3'),
          ahspCode: state.ahsp_coefficients[0]?.code ?? '',
          rawText: match[0],
          confidence: 'Sedang',
          status: 'Draft',
        });
      }

      if (candidates.length === 0) {
        candidates.push({
          id: uid('cand'),
          pageNumber: selectedPdfPage,
          discipline: currentPageMeta.discipline,
          label: 'Baris Teks Hasil Ekstraksi',
          volume: 1,
          unit: 'unit',
          ahspCode: state.ahsp_coefficients[0]?.code ?? '',
          rawText: joined.slice(0, 120),
          confidence: 'Rendah',
          status: 'Draft',
        });
      }

      addPdfTableCandidates(candidates);
      showToast(`${candidates.length} kandidat baris berhasil diekstrak dari halaman ${selectedPdfPage}.`, 'success');
    } catch {
      showToast('Gagal mengekstrak teks dari halaman PDF.', 'error');
    } finally {
      setIsExtractingText(false);
    }
  };

  const handleFallbackImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const incoming: PdfTableCandidate[] = [];
      if (text.trim().startsWith('[') || text.trim().startsWith('{')) {
        const parsed = JSON.parse(text);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        arr.forEach((row: Record<string, unknown>) => {
          incoming.push({
            id: uid('cand'),
            pageNumber: Number(row.pageNumber ?? selectedPdfPage),
            discipline: (row.discipline as DisciplineTag) ?? currentPageMeta.discipline,
            label: String(row.label ?? row.uraian ?? 'Item Import'),
            volume: Number(row.volume ?? 0),
            unit: String(row.unit ?? row.satuan ?? 'm2'),
            ahspCode: String(row.ahspCode ?? row.kode ?? state.ahsp_coefficients[0]?.code ?? ''),
            rawText: `Import JSON: ${file.name}`,
            confidence: 'Sedang',
            status: 'Draft',
          });
        });
      } else {
        const rows = parseCsvRows(text);
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          if (r.length < 2) continue;
          incoming.push({
            id: uid('cand'),
            pageNumber: selectedPdfPage,
            discipline: currentPageMeta.discipline,
            label: r[0] || 'Item CSV',
            volume: Number((r[1] ?? '0').replace(',', '.')) || 0,
            unit: r[2] || 'm2',
            ahspCode: r[3] || state.ahsp_coefficients[0]?.code || '',
            rawText: `Import CSV: ${file.name}`,
            confidence: 'Sedang',
            status: 'Draft',
          });
        }
      }
      if (incoming.length > 0) {
        addPdfTableCandidates(incoming);
        setMode('table');
        showToast(`${incoming.length} baris kandidat di-import dari ${file.name}.`, 'success');
      } else {
        showToast('Tidak ada baris valid yang ditemukan di file.', 'warning');
      }
    } catch {
      showToast('Gagal mem-parse file fallback CSV/JSON.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const getSvgCoords = (e: React.MouseEvent<SVGSVGElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvasSize.w,
      y: ((e.clientY - rect.top) / rect.height) * canvasSize.h,
    };
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (tool === 'pan') {
      setIsPanning(true);
      panStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
      return;
    }

    const pt = getSvgCoords(e);

    if (tool === 'calibrate') {
      if (draftPoints.length === 0) {
        setDraftPoints([pt]);
      } else {
        setCalibPending({ p1: draftPoints[0], p2: pt });
        setDraftPoints([]);
      }
      return;
    }

    if ((tool === 'polyline' || tool === 'polygon') && !currentPageMeta.calibration) {
      showToast('Kalibrasi skala terlebih dahulu dengan menarik 1 garis referensi!', 'warning');
      setTool('calibrate');
      return;
    }

    setDraftPoints((prev) => [...prev, pt]);
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!isPanning || tool !== 'pan') return;
    setPan({
      x: e.clientX - panStartRef.current.x,
      y: e.clientY - panStartRef.current.y,
    });
  };

  const handleSvgMouseUp = () => setIsPanning(false);

  const handleApplyCalibration = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calibPending) return;
    const realMeters = Number(calibMeters.replace(',', '.'));
    if (!Number.isFinite(realMeters) || realMeters <= 0) {
      showToast('Masukkan panjang referensi nyata dalam meter (> 0).', 'warning');
      return;
    }
    const px = distanceBetween(calibPending.p1, calibPending.p2);
    if (px < 5) {
      showToast('Garis referensi terlalu pendek.', 'warning');
      return;
    }
    setPageCalibration(selectedPdfPage, {
      p1: calibPending.p1,
      p2: calibPending.p2,
      realMeters,
      pixelsPerMeter: px / realMeters,
      calibratedAt: new Date().toISOString(),
    });
    setCalibPending(null);
    setTool('polyline');
  };

  const draftPreviewValue = useMemo(() => {
    if (tool === 'counter') return draftPoints.length;
    if (!currentPageMeta.calibration) return 0;
    if (tool === 'polyline') {
      return polylineLengthMeters(draftPoints, currentPageMeta.calibration.pixelsPerMeter);
    }
    if (tool === 'polygon') {
      return polygonAreaSquareMeters(draftPoints, currentPageMeta.calibration.pixelsPerMeter);
    }
    return 0;
  }, [tool, draftPoints, currentPageMeta.calibration]);

  const handleFinishMeasurement = (status: VolumeStatus) => {
    if (tool === 'counter' && draftPoints.length === 0) return;
    if (tool === 'polyline' && draftPoints.length < 2) return;
    if (tool === 'polygon' && draftPoints.length < 3) return;

    const unit = tool === 'polygon' ? 'm2' : tool === 'polyline' ? 'm1' : 'titik';
    const label =
      measLabel.trim() ||
      `${tool === 'polygon' ? 'Area' : tool === 'polyline' ? 'Jalur' : 'Titik'} Hal. ${selectedPdfPage}`;

    const newMeas: PdfMeasurement = {
      id: uid('meas'),
      pageNumber: selectedPdfPage,
      discipline: currentPageMeta.discipline,
      type: tool === 'polygon' ? 'polygon' : tool === 'polyline' ? 'polyline' : 'counter',
      label,
      points: draftPoints,
      value: Number(draftPreviewValue.toFixed(2)),
      unit,
      ahspCode: measAhspCode,
      status,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    addOrUpdatePdfMeasurement(newMeas);
    setTimeout(() => {
      saveMeasurementToVolume(newMeas.id, status);
    }, 0);
    setDraftPoints([]);
    setMeasLabel('');
  };

  return (
    <div className="flex h-[calc(100vh-6rem)] flex-col gap-3">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800/90 bg-[#111114] px-4 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold text-zinc-50">
                Multi-Discipline PDF Takeoff
              </h1>
              {meta?.isDemoBlueprint && (
                <span className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                  Demo Blueprint
                </span>
              )}
            </div>
            <div className="truncate text-[11px] text-zinc-500">
              {meta?.fileName ?? 'Belum ada dokumen'} · {pageCount} halaman (biner PDF tidak disimpan ke localStorage)
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
            {(
              [
                { id: 'table', label: 'Tabel / Teks', icon: ScanText },
                { id: 'measure', label: 'Baca & Ukur', icon: Ruler },
                { id: 'counter', label: 'Counter Titik', icon: Crosshair },
              ] as const
            ).map((m) => {
              const Icon = m.icon;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-medium transition-colors ${
                    mode === m.id
                      ? 'bg-zinc-100 text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          {pdfDoc && (
            <button
              type="button"
              disabled={isAutoReading}
              onClick={() => runAutoReadPage(pdfDoc, selectedPdfPage, false)}
              className="flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 hover:bg-zinc-800 disabled:opacity-50"
              title="Pindai ulang skala, luas ruangan (m²), dan dimensi panjang (mm/m) dari halaman PDF ini"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isAutoReading ? 'Membaca...' : 'Baca Dimensi'}
            </button>
          )}

          <button
            type="button"
            onClick={() => fallbackInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 hover:bg-zinc-800"
            title="Fallback import bila PDF berupa hasil scan buram"
          >
            <FileUp className="h-3.5 w-3.5" />
            CSV/JSON
          </button>
          <input
            ref={fallbackInputRef}
            type="file"
            accept=".csv,.json"
            onChange={handleFallbackImport}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => pdfInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-white"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload PDF
          </button>
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            onChange={handleUploadPdf}
            className="hidden"
          />
        </div>
      </div>

      {/* Compact info banner only if page is likely scanned */}
      {currentAuto?.isLikelyScanned && (
        <div className="flex items-center justify-between gap-3 rounded-md border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Teks dimensi tidak terdeteksi (kemungkinan PDF hasil scan). Pilih <strong>Skala</strong> cepat (1:50 / 1:100) di bawah atau gunakan upload <strong>CSV/JSON</strong>.
            </span>
          </div>
        </div>
      )}

      {/* Main 3-column Studio */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-[180px_1fr_340px]">
        {/* Left: Page Thumbnails */}
        <div className="flex flex-col overflow-hidden rounded-lg border border-zinc-800/90 bg-[#111114]">
          <div className="border-b border-zinc-800 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Halaman ({pageCount})
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto p-2">
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((pg) => {
              const pMeta = meta?.pages[pg];
              const active = pg === selectedPdfPage;
              const measCount = state.pdfMeasurements.filter((m) => m.pageNumber === pg).length;
              const autoCount =
                (autoResults[pg]?.areas.length ?? 0) + (autoResults[pg]?.lengths.length ?? 0);
              return (
                <button
                  key={pg}
                  type="button"
                  onClick={() => setSelectedPdfPage(pg)}
                  className={`w-full rounded-md border p-2 text-left transition-colors ${
                    active
                      ? 'border-zinc-200 bg-zinc-800/80'
                      : 'border-zinc-800 bg-zinc-950/70 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold tabular-nums text-zinc-100">Hal. {pg}</span>
                    {pMeta?.calibration ? (
                      <CheckCircle2 className="h-3 w-3 text-zinc-300" />
                    ) : (
                      <span className="text-[9px] text-amber-400">•</span>
                    )}
                  </div>
                  <div className="mt-1 truncate text-[10px] text-zinc-400">
                    {pMeta?.discipline ?? 'Arsitektur'}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[9px] text-zinc-500">
                    <span>{autoCount > 0 ? `${autoCount} terbaca` : `${measCount} ukur`}</span>
                    {pMeta?.calibration && (
                      <span className="tabular-nums">{pMeta.calibration.pixelsPerMeter.toFixed(0)} px/m</span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Center: Interactive Canvas */}
        <div className="relative flex min-h-[380px] flex-col overflow-hidden rounded-lg border border-zinc-800/90 bg-[#0c0c0f]">
          {/* Canvas sub-toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-[#111114] px-3 py-1.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTool('pan')}
                className={`flex items-center gap-1 rounded px-2 py-1 ${tool === 'pan' ? 'bg-zinc-200 text-zinc-950 font-medium' : 'text-zinc-400 hover:bg-zinc-800'}`}
              >
                <Move className="h-3.5 w-3.5" /> Pan
              </button>
              {mode === 'measure' && (
                <>
                  <select
                    value={quickScaleRatio}
                    onChange={(e) => handleApplyPresetScale(Number(e.target.value))}
                    className="rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-[11px] font-medium tabular-nums text-zinc-200"
                    title="Pilih skala gambar PDF secara instan (tanpa perlu tarik garis manual)"
                  >
                    {[25, 50, 75, 100, 125, 150, 200, 250].map((r) => (
                      <option key={r} value={r}>
                        Skala 1:{r}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => { setDraftPoints([]); setTool('polyline'); }}
                    className={`flex items-center gap-1 rounded px-2 py-1 ${tool === 'polyline' ? 'bg-zinc-200 text-zinc-950 font-medium' : 'text-zinc-400 hover:bg-zinc-800'}`}
                  >
                    <Spline className="h-3.5 w-3.5" /> Polyline (m1)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setDraftPoints([]); setTool('polygon'); }}
                    className={`flex items-center gap-1 rounded px-2 py-1 ${tool === 'polygon' ? 'bg-zinc-200 text-zinc-950 font-medium' : 'text-zinc-400 hover:bg-zinc-800'}`}
                  >
                    <Pentagon className="h-3.5 w-3.5" /> Polygon (m²)
                  </button>
                  <button
                    type="button"
                    onClick={() => { setDraftPoints([]); setTool('calibrate'); }}
                    className={`flex items-center gap-1 rounded px-2 py-1 ${tool === 'calibrate' ? 'bg-amber-400 text-zinc-950 font-semibold' : 'text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200'}`}
                    title="Opsional: kalibrasi manual dengan menarik 1 garis referensi"
                  >
                    <Ruler className="h-3.5 w-3.5" /> Manual
                  </button>
                  {currentAuto && (currentAuto.areas.length > 0 || currentAuto.lengths.length > 0) && (
                    <button
                      type="button"
                      onClick={() => setShowAutoBadges((v) => !v)}
                      className={`rounded px-2 py-1 text-[10px] font-medium ${showAutoBadges ? 'bg-zinc-800 text-zinc-100 border border-zinc-600' : 'text-zinc-500 hover:bg-zinc-800'}`}
                    >
                      {showAutoBadges ? 'Sorot Aktif' : 'Tampilkan Sorot'}
                    </button>
                  )}
                </>
              )}
              {mode === 'counter' && (
                <button
                  type="button"
                  onClick={() => setTool('counter')}
                  className={`flex items-center gap-1 rounded px-2 py-1 ${tool === 'counter' ? 'bg-zinc-200 text-zinc-950 font-medium' : 'text-zinc-400 hover:bg-zinc-800'}`}
                >
                  <Crosshair className="h-3.5 w-3.5" /> Klik Titik
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={currentPageMeta.discipline}
                onChange={(e) => setPageDiscipline(selectedPdfPage, e.target.value as DisciplineTag)}
                className="rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-200"
              >
                {DISCIPLINES.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <div className="flex items-center gap-1 border-l border-zinc-800 pl-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center tabular-nums text-zinc-300">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.8, Number((z + 0.15).toFixed(2))))}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1 border-l border-zinc-800 pl-2">
                <button
                  type="button"
                  disabled={selectedPdfPage <= 1}
                  onClick={() => setSelectedPdfPage(Math.max(1, selectedPdfPage - 1))}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 disabled:opacity-30"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="tabular-nums text-zinc-300">
                  {selectedPdfPage}/{pageCount}
                </span>
                <button
                  type="button"
                  disabled={selectedPdfPage >= pageCount}
                  onClick={() => setSelectedPdfPage(Math.min(pageCount, selectedPdfPage + 1))}
                  className="rounded p-1 text-zinc-400 hover:bg-zinc-800 disabled:opacity-30"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Viewport */}
          <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-[#08080a]">
            <div
              className="relative origin-center"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                width: canvasSize.w,
                height: canvasSize.h,
              }}
            >
              <canvas
                ref={mainCanvasRef}
                width={canvasSize.w}
                height={canvasSize.h}
                className="block h-full w-full rounded border border-zinc-800 shadow-2xl"
              />

              {/* SVG Interactive Overlay */}
              <svg
                viewBox={`0 0 ${canvasSize.w} ${canvasSize.h}`}
                className={`absolute inset-0 h-full w-full ${
                  tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
                }`}
                onMouseDown={handleSvgMouseDown}
                onMouseMove={handleSvgMouseMove}
                onMouseUp={handleSvgMouseUp}
                onMouseLeave={handleSvgMouseUp}
              >
                {/* Calibration reference line */}
                {currentPageMeta.calibration && (
                  <g>
                    <line
                      x1={currentPageMeta.calibration.p1.x}
                      y1={currentPageMeta.calibration.p1.y}
                      x2={currentPageMeta.calibration.p2.x}
                      y2={currentPageMeta.calibration.p2.y}
                      stroke="#fbbf24"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                    />
                    <circle cx={currentPageMeta.calibration.p1.x} cy={currentPageMeta.calibration.p1.y} r={4} fill="#fbbf24" />
                    <circle cx={currentPageMeta.calibration.p2.x} cy={currentPageMeta.calibration.p2.y} r={4} fill="#fbbf24" />
                  </g>
                )}

                {/* Saved measurements */}
                {pageMeasurements.map((m) => {
                  if (m.type === 'polygon' && m.points.length >= 3) {
                    const pts = m.points.map((p) => `${p.x},${p.y}`).join(' ');
                    return (
                      <polygon
                        key={m.id}
                        points={pts}
                        fill="rgba(244,244,245,0.12)"
                        stroke="#f4f4f5"
                        strokeWidth={2}
                      />
                    );
                  }
                  if (m.type === 'polyline' && m.points.length >= 2) {
                    const pts = m.points.map((p) => `${p.x},${p.y}`).join(' ');
                    return (
                      <polyline
                        key={m.id}
                        points={pts}
                        fill="none"
                        stroke="#e4e4e7"
                        strokeWidth={2.5}
                      />
                    );
                  }
                  return (
                    <g key={m.id}>
                      {m.points.map((p, idx) => (
                        <g key={idx}>
                          <circle cx={p.x} cy={p.y} r={8} fill="#18181b" stroke="#f4f4f5" strokeWidth={1.5} />
                          <text
                            x={p.x}
                            y={p.y + 3.5}
                            textAnchor="middle"
                            fontSize={9}
                            fill="#f4f4f5"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {idx + 1}
                          </text>
                        </g>
                      ))}
                    </g>
                  );
                })}

                {/* Active Draft Drawing */}
                {tool === 'polygon' && draftPoints.length >= 2 && (
                  <polygon
                    points={draftPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="rgba(251,191,36,0.15)"
                    stroke="#fbbf24"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                )}
                {(tool === 'polyline' || tool === 'calibrate') && draftPoints.length >= 2 && (
                  <polyline
                    points={draftPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth={2}
                  />
                )}
                {draftPoints.map((p, i) => (
                  <circle
                    key={i}
                    cx={p.x}
                    cy={p.y}
                    r={tool === 'counter' ? 8 : 4.5}
                    fill="#fbbf24"
                    stroke="#09090b"
                    strokeWidth={1.5}
                  />
                ))}

                {/* Auto-detected PDF dimensions & room areas highlight markers */}
                {showAutoBadges &&
                  currentAuto &&
                  [...currentAuto.areas, ...currentAuto.lengths].map((item) => {
                    const isHighlighted = highlightedDimId === item.id;
                    const color = item.kind === 'area' ? '#38bdf8' : '#a3e635';
                    return (
                      <g
                        key={item.id}
                        style={{ pointerEvents: 'none' }}
                      >
                        <circle
                          cx={item.x}
                          cy={item.y - 4}
                          r={isHighlighted ? 14 : 5}
                          fill={isHighlighted ? `${color}33` : `${color}22`}
                          stroke={color}
                          strokeWidth={isHighlighted ? 2.5 : 1.2}
                        />
                      </g>
                    );
                  })}
              </svg>
            </div>

            {/* Calibration Inline Modal */}
            {calibPending && (
              <form
                onSubmit={handleApplyCalibration}
                className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-amber-500/50 bg-[#141418] px-4 py-2.5 shadow-2xl"
              >
                <span className="text-xs font-medium text-amber-200">
                  Jarak asli garis referensi (m):
                </span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  autoFocus
                  value={calibMeters}
                  onChange={(e) => setCalibMeters(e.target.value)}
                  className="w-24 rounded border border-zinc-700 bg-zinc-950 px-2 py-1 text-xs tabular-nums text-zinc-100 outline-none"
                />
                <button
                  type="submit"
                  className="rounded bg-amber-400 px-3 py-1 text-xs font-semibold text-zinc-950"
                >
                  Terapkan Skala
                </button>
                <button
                  type="button"
                  onClick={() => setCalibPending(null)}
                  className="rounded px-2 py-1 text-xs text-zinc-400 hover:text-zinc-100"
                >
                  Batal
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Right: Inspector / Results Panel */}
        <div className="flex flex-col overflow-hidden rounded-lg border border-zinc-800/90 bg-[#111114]">
          <div className="border-b border-zinc-800 px-3.5 py-2.5">
            <div className="text-xs font-semibold text-zinc-100">
              {mode === 'table' ? 'Ekstraksi Tabel & Teks' : 'Dimensi & Mapping AHSP'}
            </div>
            <div className="mt-0.5 text-[10px] text-zinc-500">
              Hal. {selectedPdfPage} · {currentPageMeta.discipline}
              {currentAuto?.detectedScale
                ? ` · Skala otomatis ${currentAuto.detectedScale.label}`
                : currentPageMeta.calibration
                ? ` · Skala 1:${quickScaleRatio}`
                : ' · Skala belum diatur'}
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
            {mode !== 'table' ? (
              <>
                {/* Auto-Read Dimensions Section */}
                {currentAuto && (currentAuto.areas.length > 0 || currentAuto.lengths.length > 0) && (
                  <div className="space-y-2.5 rounded-md border border-zinc-700/80 bg-zinc-950/90 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-100">
                        <Sparkles className="h-3.5 w-3.5 text-zinc-300" />
                        Terbaca Otomatis ({currentAuto.areas.length + currentAuto.lengths.length})
                      </span>
                      {currentAuto.areas.length > 0 && (
                        <button
                          type="button"
                          onClick={handleSaveAllAreasToVolume}
                          className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-950 hover:bg-white"
                        >
                          Simpan Semua Luas
                        </button>
                      )}
                    </div>

                    {currentAuto.areas.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-sky-400">
                          Luas Ruangan ({currentAuto.areas.length})
                        </div>
                        <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                          {currentAuto.areas.map((item) => (
                            <div
                              key={item.id}
                              onMouseEnter={() => setHighlightedDimId(item.id)}
                              onMouseLeave={() => setHighlightedDimId(null)}
                              className="flex items-center justify-between gap-2 rounded border border-zinc-800 bg-[#111114] px-2 py-1.5 text-[11px] hover:border-sky-500/50"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium text-zinc-100">{item.label}</div>
                                <div className="text-[9px] text-zinc-500">{item.rawText}</div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="font-semibold tabular-nums text-sky-300">
                                  {formatNumber(item.value, 2)} m²
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleSaveDetectedToVolume(item, 'Draft')}
                                  className="rounded border border-zinc-700 bg-zinc-900 p-1 text-zinc-300 hover:bg-zinc-100 hover:text-zinc-950"
                                  title="Simpan ke Kalkulator Volume"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {currentAuto.lengths.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-lime-400">
                          Dimensi Panjang ({currentAuto.lengths.length})
                        </div>
                        <div className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                          {currentAuto.lengths.map((item) => (
                            <div
                              key={item.id}
                              onMouseEnter={() => setHighlightedDimId(item.id)}
                              onMouseLeave={() => setHighlightedDimId(null)}
                              className="flex items-center justify-between gap-2 rounded border border-zinc-800 bg-[#111114] px-2 py-1 text-[11px] hover:border-lime-500/50"
                            >
                              <span className="truncate text-zinc-300">{item.rawText}</span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="font-semibold tabular-nums text-lime-300">
                                  {formatNumber(item.value, 2)} m
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleSaveDetectedToVolume(item, 'Draft')}
                                  className="rounded border border-zinc-700 bg-zinc-900 p-1 text-zinc-300 hover:bg-zinc-100 hover:text-zinc-950"
                                  title="Simpan ke Kalkulator Volume"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Active Draft Saver */}
                {draftPoints.length > 0 && tool !== 'calibrate' && (
                  <div className="space-y-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-amber-200">
                        Draft {tool === 'polygon' ? 'Polygon' : tool === 'polyline' ? 'Polyline' : 'Counter'}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-amber-100">
                        {formatNumber(draftPreviewValue, tool === 'counter' ? 0 : 2)}{' '}
                        {tool === 'polygon' ? 'm²' : tool === 'polyline' ? 'm1' : 'titik'}
                      </span>
                    </div>
                    <input
                      type="text"
                      placeholder="Label pengukuran (mis. Dinding Utama)"
                      value={measLabel}
                      onChange={(e) => setMeasLabel(e.target.value)}
                      className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                    />
                    <select
                      value={measAhspCode}
                      onChange={(e) => setMeasAhspCode(e.target.value)}
                      className="w-full rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-[11px] text-zinc-100 outline-none"
                    >
                      {state.ahsp_coefficients.map((a) => (
                        <option key={a.id} value={a.code}>
                          {a.code} — {a.name}
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraftPoints([])}
                        className="rounded border border-zinc-700 px-2 py-1 text-[11px] text-zinc-300"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFinishMeasurement('Draft')}
                        className="rounded border border-zinc-600 bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-100"
                      >
                        Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => handleFinishMeasurement('Terkunci')}
                        className="rounded bg-zinc-100 px-2 py-1 text-[11px] font-semibold text-zinc-950"
                      >
                        Kunci
                      </button>
                    </div>
                  </div>
                )}

                {/* Existing page measurements */}
                <div className="space-y-2">
                  <div className="text-[11px] font-medium text-zinc-400">
                    Hasil Tersimpan Halaman {selectedPdfPage} ({pageMeasurements.length})
                  </div>
                  {pageMeasurements.length === 0 ? (
                    <div className="rounded border border-dashed border-zinc-800 p-4 text-center text-[11px] text-zinc-500">
                      Belum ada pengukuran. Klik pada canvas untuk mulai menggambar.
                    </div>
                  ) : (
                    pageMeasurements.map((m) => (
                      <div
                        key={m.id}
                        className="rounded-md border border-zinc-800 bg-zinc-950/70 p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate font-medium text-zinc-100">{m.label}</div>
                            <div className="text-[10px] font-mono text-zinc-500">
                              {m.type} · {m.ahspCode}
                            </div>
                          </div>
                          <span className="shrink-0 font-semibold tabular-nums text-zinc-100">
                            {formatNumber(m.value, m.type === 'counter' ? 0 : 2)} {m.unit}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-zinc-800/80">
                          <button
                            type="button"
                            onClick={() =>
                              saveMeasurementToVolume(
                                m.id,
                                m.status === 'Terkunci' ? 'Draft' : 'Terkunci'
                              )
                            }
                            className={`flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                              m.status === 'Terkunci'
                                ? 'bg-zinc-200 text-zinc-950'
                                : 'bg-zinc-800 text-zinc-300'
                            }`}
                          >
                            <Lock className="h-2.5 w-2.5" />
                            {m.status}
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePdfMeasurement(m.id)}
                            className="rounded p-1 text-zinc-600 hover:bg-zinc-800 hover:text-zinc-200"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isExtractingText}
                  onClick={handleExtractPageText}
                  className="w-full rounded-md border border-zinc-700 bg-zinc-900 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-800 disabled:opacity-50"
                >
                  {isExtractingText ? 'Mengekstrak teks...' : 'Ekstrak Teks Halaman Ini'}
                </button>

                <div className="space-y-2">
                  {pageCandidates.length === 0 ? (
                    <div className="rounded border border-dashed border-zinc-800 p-4 text-center text-[11px] text-zinc-500">
                      Belum ada baris kandidat pada halaman ini. Klik ekstrak teks atau upload CSV/JSON fallback.
                    </div>
                  ) : (
                    pageCandidates.map((c) => (
                      <div
                        key={c.id}
                        className="space-y-2 rounded-md border border-zinc-800 bg-zinc-950/80 p-2.5 text-xs"
                      >
                        <input
                          type="text"
                          value={c.label}
                          onChange={(e) => updatePdfTableCandidate(c.id, { label: e.target.value })}
                          className="w-full rounded border border-zinc-800 bg-[#111114] px-2 py-1 text-xs text-zinc-100"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={c.volume}
                            onChange={(e) =>
                              updatePdfTableCandidate(c.id, { volume: Number(e.target.value) || 0 })
                            }
                            className="rounded border border-zinc-800 bg-[#111114] px-2 py-1 text-xs tabular-nums text-zinc-100"
                          />
                          <input
                            type="text"
                            value={c.unit}
                            onChange={(e) => updatePdfTableCandidate(c.id, { unit: e.target.value })}
                            className="rounded border border-zinc-800 bg-[#111114] px-2 py-1 text-xs text-zinc-100"
                          />
                        </div>
                        <select
                          value={c.ahspCode}
                          onChange={(e) => updatePdfTableCandidate(c.id, { ahspCode: e.target.value })}
                          className="w-full rounded border border-zinc-800 bg-[#111114] px-2 py-1 text-[11px] text-zinc-200"
                        >
                          {state.ahsp_coefficients.map((a) => (
                            <option key={a.id} value={a.code}>
                              {a.code} — {a.name}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[10px] text-zinc-500">
                            Akurasi: {c.confidence}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => commitCandidateToVolume(c.id, 'Draft')}
                              className="rounded border border-zinc-700 px-2 py-0.5 text-[10px] text-zinc-300"
                            >
                              Draft
                            </button>
                            <button
                              type="button"
                              onClick={() => commitCandidateToVolume(c.id, 'Terkunci')}
                              className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold text-zinc-950"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePdfTableCandidate(c.id)}
                              className="p-0.5 text-zinc-600 hover:text-zinc-200"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
