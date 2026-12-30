import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createInitialState } from '../data/seedData';
import type {
  AhspItem,
  AppDataState,
  DisciplineTag,
  NavPage,
  PageCalibration,
  PdfDocumentMeta,
  PdfMeasurement,
  PdfTableCandidate,
  PriceItem,
  ProjectInfo,
  RabLineItem,
  ScheduleItem,
  VolumeItem,
  VolumeStatus,
} from '../types/rab';
import {
  calculateRabTotals,
  isRabLineOutOfSync,
  polygonAreaSquareMeters,
  polylineLengthMeters,
} from '../utils/calculations';
import { uid } from '../utils/format';
import { exportStateAsJson, loadState, parseImportedProjectJson, saveState } from '../utils/storage';

export interface ToastMessage {
  id: string;
  text: string;
  kind: 'info' | 'success' | 'warning' | 'error';
}

interface AppContextValue {
  state: AppDataState;
  activePage: NavPage;
  setActivePage: (page: NavPage) => void;
  selectedPdfPage: number;
  setSelectedPdfPage: (page: number) => void;
  jumpToPdfPage: (page: number) => void;
  // In-memory PDF binary (never persisted to localStorage)
  pdfBinary: Uint8Array | null;
  setPdfBinary: (data: Uint8Array | null) => void;
  // Derived helpers
  activeIkk: { id: string; region: string; province: string; ikk: number; year: number };
  rabTotals: ReturnType<typeof calculateRabTotals>;
  outOfSyncCount: number;
  materialRecapVersion: number;
  triggerMaterialRecap: () => void;
  // Print mode
  printTarget: 'rab' | 'materials' | null;
  openPrint: (target: 'rab' | 'materials') => void;
  // Toast
  toast: ToastMessage | null;
  showToast: (text: string, kind?: ToastMessage['kind']) => void;
  // Actions
  updateProject: (patch: Partial<ProjectInfo>) => void;
  addPriceItem: (item: Omit<PriceItem, 'id' | 'lastUpdated'>) => void;
  updatePriceItem: (id: string, patch: Partial<Omit<PriceItem, 'id'>>) => void;
  deletePriceItem: (id: string) => void;
  addAhspItem: (item: Omit<AhspItem, 'id'>) => void;
  updateAhspItem: (id: string, patch: Partial<Omit<AhspItem, 'id'>>) => void;
  deleteAhspItem: (id: string) => void;
  commitImportedAhsp: (items: AhspItem[]) => void;
  // PDF Takeoff
  setPdfDocumentMeta: (meta: PdfDocumentMeta | null, clearOldTakeoff?: boolean) => void;
  setPageDiscipline: (pageNumber: number, discipline: DisciplineTag) => void;
  setPageCalibration: (pageNumber: number, calibration: PageCalibration) => void;
  addOrUpdatePdfMeasurement: (measurement: PdfMeasurement) => void;
  deletePdfMeasurement: (id: string) => void;
  saveMeasurementToVolume: (measurementId: string, status: VolumeStatus) => void;
  addPdfTableCandidates: (candidates: PdfTableCandidate[]) => void;
  updatePdfTableCandidate: (id: string, patch: Partial<PdfTableCandidate>) => void;
  deletePdfTableCandidate: (id: string) => void;
  commitCandidateToVolume: (candidateId: string, status: VolumeStatus) => void;
  // Volume Calculator
  addVolumeItem: (item: Omit<VolumeItem, 'id' | 'updatedAt'>) => VolumeItem;
  updateVolumeItem: (id: string, patch: Partial<Omit<VolumeItem, 'id'>>) => void;
  deleteVolumeItem: (id: string) => void;
  // RAB
  addRabLine: (line: Omit<RabLineItem, 'id'>) => void;
  updateRabLine: (id: string, patch: Partial<Omit<RabLineItem, 'id'>>) => void;
  deleteRabLine: (id: string) => void;
  syncAllRabVolumes: () => void;
  syncSingleRabVolume: (lineId: string) => void;
  // Schedule
  updateScheduleItem: (division: string, patch: Partial<Pick<ScheduleItem, 'startWeek' | 'durationWeeks'>>) => void;
  // Import/Export/Reset
  exportProjectJson: () => string;
  importProjectJson: (raw: string) => void;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppDataState>(() => loadState());
  const [activePage, setActivePage] = useState<NavPage>('dashboard');
  const [selectedPdfPage, setSelectedPdfPage] = useState<number>(1);
  const [pdfBinary, setPdfBinary] = useState<Uint8Array | null>(null);
  const [materialRecapVersion, setMaterialRecapVersion] = useState<number>(1);
  const [printTarget, setPrintTarget] = useState<'rab' | 'materials' | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Auto-save to localStorage
  useEffect(() => {
    const id = window.setTimeout(() => {
      saveState(state);
    }, 200);
    return () => window.clearTimeout(id);
  }, [state]);

  const showToast = (text: string, kind: ToastMessage['kind'] = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const msg: ToastMessage = { id: uid('toast'), text, kind };
    setToast(msg);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  };

  const activeIkk = useMemo(() => {
    return (
      state.ikk_regions.find((r) => r.id === state.project.selectedIkkId) ??
      state.ikk_regions[0] ?? {
        id: 'ikk-none',
        region: 'Tanpa IKK / Base (1.00)',
        province: '-',
        ikk: 1.0,
        year: 2026,
      }
    );
  }, [state.ikk_regions, state.project.selectedIkkId]);

  const rabTotals = useMemo(() => {
    return calculateRabTotals(
      state.rabItems,
      state.ahsp_coefficients,
      state.price_catalog,
      activeIkk.ikk,
      state.project.overheadPercent,
      state.project.ppnPercent
    );
  }, [
    state.rabItems,
    state.ahsp_coefficients,
    state.price_catalog,
    activeIkk.ikk,
    state.project.overheadPercent,
    state.project.ppnPercent,
  ]);

  const outOfSyncCount = useMemo(() => {
    return state.rabItems.filter((line) => isRabLineOutOfSync(line, state.volumeItems)).length;
  }, [state.rabItems, state.volumeItems]);

  const touch = (prev: AppDataState, patch: Partial<AppDataState>): AppDataState => ({
    ...prev,
    ...patch,
    lastSavedAt: new Date().toISOString(),
  });

  const jumpToPdfPage = (page: number) => {
    setSelectedPdfPage(page);
    setActivePage('pdf-takeoff');
  };

  const openPrint = (target: 'rab' | 'materials') => {
    setPrintTarget(target);
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => setPrintTarget(null), 300);
    }, 150);
  };

  const triggerMaterialRecap = () => {
    setMaterialRecapVersion((v) => v + 1);
    showToast('Rekap kebutuhan bahan berhasil dihitung ulang dari RAB aktif.', 'success');
  };

  const updateProject = (patch: Partial<ProjectInfo>) => {
    setState((prev) => touch(prev, { project: { ...prev.project, ...patch } }));
  };

  const addPriceItem = (item: Omit<PriceItem, 'id' | 'lastUpdated'>) => {
    const newItem: PriceItem = {
      ...item,
      id: uid('prc'),
      lastUpdated: new Date().toISOString(),
    };
    setState((prev) => touch(prev, { price_catalog: [newItem, ...prev.price_catalog] }));
    showToast(`Item harga "${newItem.name}" ditambahkan.`, 'success');
  };

  const updatePriceItem = (id: string, patch: Partial<Omit<PriceItem, 'id'>>) => {
    setState((prev) =>
      touch(prev, {
        price_catalog: prev.price_catalog.map((p) =>
          p.id === id ? { ...p, ...patch, lastUpdated: new Date().toISOString() } : p
        ),
      })
    );
  };

  const deletePriceItem = (id: string) => {
    setState((prev) =>
      touch(prev, {
        price_catalog: prev.price_catalog.filter((p) => p.id !== id),
      })
    );
    showToast('Item harga dasar dihapus.', 'info');
  };

  const addAhspItem = (item: Omit<AhspItem, 'id'>) => {
    const newItem: AhspItem = { ...item, id: uid('ahsp') };
    setState((prev) => touch(prev, { ahsp_coefficients: [newItem, ...prev.ahsp_coefficients] }));
    showToast(`AHSP ${newItem.code} ditambahkan.`, 'success');
  };

  const updateAhspItem = (id: string, patch: Partial<Omit<AhspItem, 'id'>>) => {
    setState((prev) =>
      touch(prev, {
        ahsp_coefficients: prev.ahsp_coefficients.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      })
    );
  };

  const deleteAhspItem = (id: string) => {
    setState((prev) =>
      touch(prev, {
        ahsp_coefficients: prev.ahsp_coefficients.filter((a) => a.id !== id),
      })
    );
    showToast('Item AHSP dihapus.', 'info');
  };

  const commitImportedAhsp = (items: AhspItem[]) => {
    setState((prev) => {
      const existingByCode = new Map(prev.ahsp_coefficients.map((a) => [a.code, a]));
      for (const incoming of items) {
        existingByCode.set(incoming.code, incoming);
      }
      return touch(prev, { ahsp_coefficients: Array.from(existingByCode.values()) });
    });
    showToast(`${items.length} item AHSP berhasil di-import ke Database Master.`, 'success');
  };

  const setPdfDocumentMeta = (meta: PdfDocumentMeta | null, clearOldTakeoff = false) => {
    setState((prev) =>
      touch(prev, {
        pdfDocumentMeta: meta,
        ...(clearOldTakeoff
          ? {
              pdfMeasurements: [],
              pdfTableCandidates: [],
            }
          : {}),
      })
    );
  };

  const setPageDiscipline = (pageNumber: number, discipline: DisciplineTag) => {
    setState((prev) => {
      if (!prev.pdfDocumentMeta) return prev;
      const current = prev.pdfDocumentMeta.pages[pageNumber] ?? {
        pageNumber,
        discipline,
        calibration: null,
        warnings: [],
      };
      return touch(prev, {
        pdfDocumentMeta: {
          ...prev.pdfDocumentMeta,
          pages: {
            ...prev.pdfDocumentMeta.pages,
            [pageNumber]: { ...current, discipline },
          },
        },
        pdfMeasurements: prev.pdfMeasurements.map((m) =>
          m.pageNumber === pageNumber ? { ...m, discipline } : m
        ),
      });
    });
  };

  const setPageCalibration = (pageNumber: number, calibration: PageCalibration) => {
    const now = new Date().toISOString();
    setState((prev) => {
      if (!prev.pdfDocumentMeta) return prev;
      const existingPage = prev.pdfDocumentMeta.pages[pageNumber] ?? {
        pageNumber,
        discipline: 'Arsitektur' as DisciplineTag,
        calibration: null,
        warnings: [],
      };

      // Recompute every polyline & polygon measurement on this page
      const updatedMeasurements = prev.pdfMeasurements.map((m) => {
        if (m.pageNumber !== pageNumber) return m;
        if (m.type === 'polyline') {
          const val = Number(polylineLengthMeters(m.points, calibration.pixelsPerMeter).toFixed(2));
          return { ...m, value: val, updatedAt: now };
        }
        if (m.type === 'polygon') {
          const val = Number(polygonAreaSquareMeters(m.points, calibration.pixelsPerMeter).toFixed(2));
          return { ...m, value: val, updatedAt: now };
        }
        return m;
      });

      // Propagate new measured values to any linked VolumeItem (this triggers BERUBAH badge in RAB!)
      const measValueById = new Map(updatedMeasurements.map((m) => [m.id, m.value]));
      const updatedVolumes = prev.volumeItems.map((v) => {
        if (v.pdfMeasurementId && measValueById.has(v.pdfMeasurementId)) {
          const nextVal = measValueById.get(v.pdfMeasurementId)!;
          if (Math.abs(nextVal - v.volume) > 0.0005) {
            return { ...v, volume: nextVal, updatedAt: now };
          }
        }
        return v;
      });

      return touch(prev, {
        pdfDocumentMeta: {
          ...prev.pdfDocumentMeta,
          pages: {
            ...prev.pdfDocumentMeta.pages,
            [pageNumber]: {
              ...existingPage,
              calibration,
              warnings: existingPage.warnings.filter((w) => !w.toLowerCase().includes('skala')),
            },
          },
        },
        pdfMeasurements: updatedMeasurements,
        volumeItems: updatedVolumes,
      });
    });
    showToast(`Skala halaman ${pageNumber} dikalibrasi (${calibration.pixelsPerMeter.toFixed(1)} px/m).`, 'success');
  };

  const addOrUpdatePdfMeasurement = (measurement: PdfMeasurement) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const exists = prev.pdfMeasurements.some((m) => m.id === measurement.id);
      const nextMeas = exists
        ? prev.pdfMeasurements.map((m) => (m.id === measurement.id ? { ...measurement, updatedAt: now } : m))
        : [measurement, ...prev.pdfMeasurements];

      const nextVolumes = measurement.linkedVolumeId
        ? prev.volumeItems.map((v) =>
            v.id === measurement.linkedVolumeId
              ? {
                  ...v,
                  label: measurement.label,
                  volume: measurement.value,
                  unit: measurement.unit,
                  ahspCode: measurement.ahspCode,
                  status: measurement.status,
                  updatedAt: now,
                }
              : v
          )
        : prev.volumeItems;

      return touch(prev, { pdfMeasurements: nextMeas, volumeItems: nextVolumes });
    });
  };

  const deletePdfMeasurement = (id: string) => {
    setState((prev) =>
      touch(prev, {
        pdfMeasurements: prev.pdfMeasurements.filter((m) => m.id !== id),
      })
    );
    showToast('Pengukuran PDF dihapus.', 'info');
  };

  const saveMeasurementToVolume = (measurementId: string, status: VolumeStatus) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const meas = prev.pdfMeasurements.find((m) => m.id === measurementId);
      if (!meas) return prev;

      if (meas.linkedVolumeId && prev.volumeItems.some((v) => v.id === meas.linkedVolumeId)) {
        return touch(prev, {
          pdfMeasurements: prev.pdfMeasurements.map((m) =>
            m.id === measurementId ? { ...m, status, updatedAt: now } : m
          ),
          volumeItems: prev.volumeItems.map((v) =>
            v.id === meas.linkedVolumeId
              ? {
                  ...v,
                  label: meas.label,
                  volume: meas.value,
                  unit: meas.unit,
                  status,
                  ahspCode: meas.ahspCode,
                  updatedAt: now,
                }
              : v
          ),
        });
      }

      const newVolId = uid('vol');
      const newVol: VolumeItem = {
        id: newVolId,
        label: meas.label,
        category: meas.discipline,
        unit: meas.unit,
        volume: meas.value,
        source: 'PDF',
        status,
        ahspCode: meas.ahspCode,
        pdfPageNumber: meas.pageNumber,
        pdfDiscipline: meas.discipline,
        pdfMeasurementId: meas.id,
        formulaDetail: `${meas.type === 'polygon' ? 'Polygon Luas' : meas.type === 'polyline' ? 'Polyline Panjang' : 'Counter Titik'} — Hal. ${meas.pageNumber}`,
        updatedAt: now,
      };
      return touch(prev, {
        pdfMeasurements: prev.pdfMeasurements.map((m) =>
          m.id === measurementId ? { ...m, status, linkedVolumeId: newVolId, updatedAt: now } : m
        ),
        volumeItems: [newVol, ...prev.volumeItems],
      });
    });
    showToast(`Pengukuran disimpan ke Kalkulator Volume (${status}).`, 'success');
  };

  const addPdfTableCandidates = (candidates: PdfTableCandidate[]) => {
    setState((prev) => touch(prev, { pdfTableCandidates: [...candidates, ...prev.pdfTableCandidates] }));
  };

  const updatePdfTableCandidate = (id: string, patch: Partial<PdfTableCandidate>) => {
    setState((prev) =>
      touch(prev, {
        pdfTableCandidates: prev.pdfTableCandidates.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      })
    );
  };

  const deletePdfTableCandidate = (id: string) => {
    setState((prev) =>
      touch(prev, {
        pdfTableCandidates: prev.pdfTableCandidates.filter((c) => c.id !== id),
      })
    );
  };

  const commitCandidateToVolume = (candidateId: string, status: VolumeStatus) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const cand = prev.pdfTableCandidates.find((c) => c.id === candidateId);
      if (!cand) return prev;

      if (cand.linkedVolumeId && prev.volumeItems.some((v) => v.id === cand.linkedVolumeId)) {
        return touch(prev, {
          pdfTableCandidates: prev.pdfTableCandidates.map((c) =>
            c.id === candidateId ? { ...c, status } : c
          ),
          volumeItems: prev.volumeItems.map((v) =>
            v.id === cand.linkedVolumeId
              ? {
                  ...v,
                  label: cand.label,
                  volume: cand.volume,
                  unit: cand.unit,
                  ahspCode: cand.ahspCode,
                  status,
                  updatedAt: now,
                }
              : v
          ),
        });
      }

      const newVolId = uid('vol');
      const newVol: VolumeItem = {
        id: newVolId,
        label: cand.label,
        category: cand.discipline,
        unit: cand.unit,
        volume: cand.volume,
        source: 'PDF',
        status,
        ahspCode: cand.ahspCode,
        pdfPageNumber: cand.pageNumber,
        pdfDiscipline: cand.discipline,
        pdfCandidateId: cand.id,
        formulaDetail: `Ekstraksi Tabel Hal. ${cand.pageNumber}: ${cand.rawText}`,
        updatedAt: now,
      };
      return touch(prev, {
        pdfTableCandidates: prev.pdfTableCandidates.map((c) =>
          c.id === candidateId ? { ...c, status, linkedVolumeId: newVolId } : c
        ),
        volumeItems: [newVol, ...prev.volumeItems],
      });
    });
    showToast(`Baris tabel diverifikasi & masuk ke Kalkulator Volume (${status}).`, 'success');
  };

  const addVolumeItem = (item: Omit<VolumeItem, 'id' | 'updatedAt'>): VolumeItem => {
    const created: VolumeItem = {
      ...item,
      id: uid('vol'),
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => touch(prev, { volumeItems: [created, ...prev.volumeItems] }));
    showToast(`Volume "${created.label}" disimpan.`, 'success');
    return created;
  };

  const updateVolumeItem = (id: string, patch: Partial<Omit<VolumeItem, 'id'>>) => {
    setState((prev) =>
      touch(prev, {
        volumeItems: prev.volumeItems.map((v) =>
          v.id === id ? { ...v, ...patch, updatedAt: new Date().toISOString() } : v
        ),
      })
    );
  };

  const deleteVolumeItem = (id: string) => {
    setState((prev) =>
      touch(prev, {
        volumeItems: prev.volumeItems.filter((v) => v.id !== id),
        rabItems: prev.rabItems.map((r) =>
          r.linkedVolumeId === id ? { ...r, linkedVolumeId: null, syncedVolumeValue: null } : r
        ),
      })
    );
    showToast('Item volume dihapus.', 'info');
  };

  const addRabLine = (line: Omit<RabLineItem, 'id'>) => {
    const created: RabLineItem = { ...line, id: uid('rab') };
    setState((prev) => {
      const hasSchedule = prev.scheduleItems.some((s) => s.division === line.division);
      const scheduleItems = hasSchedule
        ? prev.scheduleItems
        : [
            ...prev.scheduleItems,
            { id: uid('sch'), division: line.division, startWeek: 1, durationWeeks: 2 },
          ];
      return touch(prev, {
        rabItems: [...prev.rabItems, created],
        scheduleItems,
      });
    });
    showToast(`Pekerjaan "${line.description}" ditambahkan ke RAB.`, 'success');
  };

  const updateRabLine = (id: string, patch: Partial<Omit<RabLineItem, 'id'>>) => {
    setState((prev) =>
      touch(prev, {
        rabItems: prev.rabItems.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      })
    );
  };

  const deleteRabLine = (id: string) => {
    setState((prev) => touch(prev, { rabItems: prev.rabItems.filter((r) => r.id !== id) }));
    showToast('Baris pekerjaan dihapus dari RAB.', 'info');
  };

  const syncAllRabVolumes = () => {
    const now = new Date().toISOString();
    const volMap = new Map(state.volumeItems.map((v) => [v.id, v]));
    let count = 0;
    const nextRab = state.rabItems.map((line) => {
      if (!line.linkedVolumeId) return line;
      const vol = volMap.get(line.linkedVolumeId);
      if (!vol) return line;
      if (line.syncedVolumeValue === null || Math.abs(vol.volume - line.syncedVolumeValue) > 0.0005) {
        count += 1;
        return {
          ...line,
          volume: vol.volume,
          syncedVolumeValue: vol.volume,
          lastSyncedAt: now,
        };
      }
      return line;
    });
    if (count > 0) {
      setState((prev) => touch(prev, { rabItems: nextRab }));
    }
    showToast(
      count > 0
        ? `${count} item volume di RAB berhasil disinkronkan.`
        : 'Semua volume di RAB sudah mutakhir.',
      'success'
    );
  };

  const syncSingleRabVolume = (lineId: string) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const volMap = new Map(prev.volumeItems.map((v) => [v.id, v]));
      const nextRab = prev.rabItems.map((line) => {
        if (line.id !== lineId || !line.linkedVolumeId) return line;
        const vol = volMap.get(line.linkedVolumeId);
        if (!vol) return line;
        return {
          ...line,
          volume: vol.volume,
          syncedVolumeValue: vol.volume,
          lastSyncedAt: now,
        };
      });
      return touch(prev, { rabItems: nextRab });
    });
    showToast('Volume baris RAB disinkronkan.', 'success');
  };

  const updateScheduleItem = (
    division: string,
    patch: Partial<Pick<ScheduleItem, 'startWeek' | 'durationWeeks'>>
  ) => {
    setState((prev) => {
      const exists = prev.scheduleItems.some((s) => s.division === division);
      const next = exists
        ? prev.scheduleItems.map((s) => (s.division === division ? { ...s, ...patch } : s))
        : [
            ...prev.scheduleItems,
            {
              id: uid('sch'),
              division,
              startWeek: patch.startWeek ?? 1,
              durationWeeks: patch.durationWeeks ?? 2,
            },
          ];
      return touch(prev, { scheduleItems: next });
    });
  };

  const exportProjectJson = () => exportStateAsJson(state);

  const importProjectJson = (raw: string) => {
    const imported = parseImportedProjectJson(raw);
    setState(imported);
    showToast('Proyek JSON berhasil di-import.', 'success');
  };

  const resetDemoData = () => {
    const fresh = createInitialState();
    setState(fresh);
    setPdfBinary(null);
    setSelectedPdfPage(1);
    showToast('Data proyek dikembalikan ke template demo awal.', 'info');
  };

  return (
    <AppContext.Provider
      value={{
        state,
        activePage,
        setActivePage,
        selectedPdfPage,
        setSelectedPdfPage,
        jumpToPdfPage,
        pdfBinary,
        setPdfBinary,
        activeIkk,
        rabTotals,
        outOfSyncCount,
        materialRecapVersion,
        triggerMaterialRecap,
        printTarget,
        openPrint,
        toast,
        showToast,
        updateProject,
        addPriceItem,
        updatePriceItem,
        deletePriceItem,
        addAhspItem,
        updateAhspItem,
        deleteAhspItem,
        commitImportedAhsp,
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
        updateVolumeItem,
        deleteVolumeItem,
        addRabLine,
        updateRabLine,
        deleteRabLine,
        syncAllRabVolumes,
        syncSingleRabVolume,
        updateScheduleItem,
        exportProjectJson,
        importProjectJson,
        resetDemoData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus dipanggil di dalam AppProvider');
  return ctx;
}
