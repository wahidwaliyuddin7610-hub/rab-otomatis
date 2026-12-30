import { createInitialState } from '../data/seedData';
import type { AppDataState } from '../types/rab';

export const STORAGE_KEY = 'rab_otomatis_ahsp_v1';

export function loadState(): AppDataState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<AppDataState>;
    if (
      !parsed ||
      !parsed.project ||
      !Array.isArray(parsed.price_catalog) ||
      !Array.isArray(parsed.ahsp_coefficients) ||
      !Array.isArray(parsed.ikk_regions)
    ) {
      return createInitialState();
    }
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      project: { ...base.project, ...parsed.project },
    };
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppDataState): void {
  try {
    const payload = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, payload);
  } catch (err) {
    console.warn('Gagal menyimpan state ke localStorage:', err);
  }
}

export function exportStateAsJson(state: AppDataState): string {
  return JSON.stringify(
    {
      ...state,
      exportedAt: new Date().toISOString(),
    },
    null,
    2
  );
}

export function parseImportedProjectJson(rawText: string): AppDataState {
  const parsed = JSON.parse(rawText) as Partial<AppDataState>;
  if (!parsed || !parsed.project || !Array.isArray(parsed.price_catalog) || !Array.isArray(parsed.ahsp_coefficients)) {
    throw new Error('Format JSON proyek tidak valid. Pastikan file berasal dari Export RAB Otomatis.');
  }
  const base = createInitialState();
  return {
    ...base,
    ...parsed,
    project: { ...base.project, ...parsed.project },
    lastSavedAt: new Date().toISOString(),
  };
}
