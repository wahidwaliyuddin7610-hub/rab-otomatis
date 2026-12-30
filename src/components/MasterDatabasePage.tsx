import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DIVISION_ORDER } from '../data/seedData';
import type { AhspCoefficient, AhspItem, ResourceCategory } from '../types/rab';
import { calculateAhspBreakdown } from '../utils/calculations';
import {
  downloadFile,
  formatCoeff,
  formatDateTime,
  formatRupiah,
  parseCsvRows,
  uid,
} from '../utils/format';

type MasterTab = 'prices' | 'ahsp' | 'import';

interface ParsedImportPreview {
  items: AhspItem[];
  errors: string[];
  rowCount: number;
}

const SAMPLE_CSV = `kode,uraian,satuan,divisi,tipe_koefisien,nama_komponen,nilai
A.4.4.1.99,Pasangan Dinding Roster Beton 20x20,m2,IV. Pekerjaan Dinding & Plesteran,Upah,Pekerja,0.25
A.4.4.1.99,Pasangan Dinding Roster Beton 20x20,m2,IV. Pekerjaan Dinding & Plesteran,Upah,Tukang Batu,0.12
A.4.4.1.99,Pasangan Dinding Roster Beton 20x20,m2,IV. Pekerjaan Dinding & Plesteran,Bahan,Semen Portland (PC),9.5
A.4.4.1.99,Pasangan Dinding Roster Beton 20x20,m2,IV. Pekerjaan Dinding & Plesteran,Bahan,Pasir Pasang,0.035`;

export const MasterDatabasePage: React.FC = () => {
  const {
    state,
    activeIkk,
    addPriceItem,
    updatePriceItem,
    deletePriceItem,
    addAhspItem,
    updateAhspItem,
    deleteAhspItem,
    commitImportedAhsp,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<MasterTab>('prices');
  const [priceSearch, setPriceSearch] = useState('');
  const [priceCategory, setPriceCategory] = useState<'ALL' | ResourceCategory>('ALL');
  const [showAddPrice, setShowAddPrice] = useState(false);
  const [newPrice, setNewPrice] = useState({
    code: '',
    name: '',
    category: 'Bahan' as ResourceCategory,
    unit: 'bh',
    basePrice: 0,
    source: 'Survei Lokal',
  });

  // AHSP state
  const [ahspSearch, setAhspSearch] = useState('');
  const [selectedAhspId, setSelectedAhspId] = useState<string | null>(null);
  const [showAddAhsp, setShowAddAhsp] = useState(false);
  const [newAhsp, setNewAhsp] = useState({
    code: '',
    name: '',
    division: DIVISION_ORDER[3],
    unit: 'm2',
    sourceRef: 'Custom / AHSP Internal',
  });
  const [newCoefPriceId, setNewCoefPriceId] = useState<string>(state.price_catalog[0]?.id ?? '');
  const [newCoefVal, setNewCoefVal] = useState<number>(0.1);

  // Import state
  const [importText, setImportText] = useState('');
  const [preview, setPreview] = useState<ParsedImportPreview | null>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  const filteredPrices = useMemo(() => {
    const q = priceSearch.trim().toLowerCase();
    return state.price_catalog.filter((p) => {
      if (priceCategory !== 'ALL' && p.category !== priceCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.source.toLowerCase().includes(q)
      );
    });
  }, [state.price_catalog, priceSearch, priceCategory]);

  const filteredAhsp = useMemo(() => {
    const q = ahspSearch.trim().toLowerCase();
    return state.ahsp_coefficients.filter((a) => {
      if (!q) return true;
      return (
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.division.toLowerCase().includes(q)
      );
    });
  }, [state.ahsp_coefficients, ahspSearch]);

  const selectedAhsp = useMemo(
    () => state.ahsp_coefficients.find((a) => a.id === selectedAhspId) ?? null,
    [state.ahsp_coefficients, selectedAhspId]
  );

  const handleAddPrice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrice.code.trim() || !newPrice.name.trim()) {
      showToast('Kode dan nama item wajib diisi.', 'warning');
      return;
    }
    addPriceItem({ ...newPrice, code: newPrice.code.trim(), name: newPrice.name.trim() });
    setNewPrice({ code: '', name: '', category: 'Bahan', unit: 'bh', basePrice: 0, source: 'Survei Lokal' });
    setShowAddPrice(false);
  };

  const handleAddAhsp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAhsp.code.trim() || !newAhsp.name.trim()) {
      showToast('Kode dan uraian AHSP wajib diisi.', 'warning');
      return;
    }
    addAhspItem({
      ...newAhsp,
      code: newAhsp.code.trim(),
      name: newAhsp.name.trim(),
      coefficients: [],
    });
    setNewAhsp({
      code: '',
      name: '',
      division: DIVISION_ORDER[3],
      unit: 'm2',
      sourceRef: 'Custom / AHSP Internal',
    });
    setShowAddAhsp(false);
  };

  const handleAddCoefficientToDrawer = () => {
    if (!selectedAhsp) return;
    const priceItem = state.price_catalog.find((p) => p.id === newCoefPriceId);
    if (!priceItem || newCoefVal <= 0) return;

    const coef: AhspCoefficient = {
      id: uid('c'),
      priceItemId: priceItem.id,
      type: priceItem.category,
      coefficient: newCoefVal,
    };
    updateAhspItem(selectedAhsp.id, {
      coefficients: [...selectedAhsp.coefficients, coef],
    });
    showToast(`Koefisien ${priceItem.name} ditambahkan.`, 'success');
  };

  const handleUpdateCoefficientValue = (coefId: string, val: number) => {
    if (!selectedAhsp) return;
    updateAhspItem(selectedAhsp.id, {
      coefficients: selectedAhsp.coefficients.map((c) =>
        c.id === coefId ? { ...c, coefficient: Math.max(0, val) } : c
      ),
    });
  };

  const handleRemoveCoefficient = (coefId: string) => {
    if (!selectedAhsp) return;
    updateAhspItem(selectedAhsp.id, {
      coefficients: selectedAhsp.coefficients.filter((c) => c.id !== coefId),
    });
  };

  const findPriceByNameOrFallback = (name: string, type: ResourceCategory): string => {
    const lower = name.toLowerCase();
    const exact = state.price_catalog.find(
      (p) => p.name.toLowerCase() === lower || p.code.toLowerCase() === lower
    );
    if (exact) return exact.id;
    const partial = state.price_catalog.find(
      (p) => p.category === type && p.name.toLowerCase().includes(lower.split(' ')[0])
    );
    if (partial) return partial.id;
    const firstSameType = state.price_catalog.find((p) => p.category === type);
    return firstSameType?.id ?? state.price_catalog[0]?.id ?? '';
  };

  const validateAndPreviewImport = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      setPreview({ items: [], errors: ['Input dataset kosong.'], rowCount: 0 });
      return;
    }

    const errors: string[] = [];
    const grouped = new Map<string, AhspItem>();

    // Try JSON first
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed);
        const arr = Array.isArray(parsed) ? parsed : [parsed];
        arr.forEach((row: Record<string, unknown>, idx: number) => {
          const code = String(row.kode ?? row.code ?? '').trim();
          const name = String(row.uraian ?? row.name ?? '').trim();
          const unit = String(row.satuan ?? row.unit ?? '').trim();
          const division = String(row.divisi ?? row.division ?? DIVISION_ORDER[3]).trim();

          if (!code || !name || !unit) {
            errors.push(`Baris JSON #${idx + 1}: kolom kode/uraian/satuan wajib diisi.`);
            return;
          }

          if (Array.isArray(row.coefficients)) {
            const coefs: AhspCoefficient[] = [];
            row.coefficients.forEach((c: Record<string, unknown>) => {
              const typeRaw = String(c.type ?? c.tipe_koefisien ?? 'Bahan');
              const type: ResourceCategory =
                typeRaw.toLowerCase().includes('upah')
                  ? 'Upah'
                  : typeRaw.toLowerCase().includes('alat')
                  ? 'Alat'
                  : 'Bahan';
              const val = Number(c.coefficient ?? c.nilai ?? 0);
              const priceId =
                String(c.priceItemId ?? '').trim() ||
                findPriceByNameOrFallback(String(c.nama_komponen ?? c.name ?? ''), type);
              if (val > 0 && priceId) {
                coefs.push({ id: uid('c'), priceItemId: priceId, type, coefficient: val });
              }
            });
            grouped.set(code, {
              id: uid('ahsp'),
              code,
              name,
              unit,
              division,
              sourceRef: 'Import JSON',
              coefficients: coefs,
            });
          } else {
            const typeRaw = String(row.tipe_koefisien ?? row.type ?? '');
            const nilai = Number(row.nilai ?? row.value ?? row.coefficient ?? NaN);
            if (!typeRaw || !Number.isFinite(nilai) || nilai <= 0) {
              errors.push(`Baris JSON #${idx + 1}: tipe_koefisien dan nilai > 0 wajib valid.`);
              return;
            }
            const type: ResourceCategory =
              typeRaw.toLowerCase().includes('upah')
                ? 'Upah'
                : typeRaw.toLowerCase().includes('alat')
                ? 'Alat'
                : 'Bahan';
            const compName = String(row.nama_komponen ?? row.component ?? type);
            const priceItemId = findPriceByNameOrFallback(compName, type);

            const existing = grouped.get(code) ?? {
              id: uid('ahsp'),
              code,
              name,
              unit,
              division,
              sourceRef: 'Import JSON',
              coefficients: [],
            };
            existing.coefficients.push({ id: uid('c'), priceItemId, type, coefficient: nilai });
            grouped.set(code, existing);
          }
        });
        setPreview({ items: Array.from(grouped.values()), errors, rowCount: arr.length });
        return;
      } catch (e) {
        setPreview({
          items: [],
          errors: [`JSON tidak valid: ${e instanceof Error ? e.message : 'parse error'}`],
          rowCount: 0,
        });
        return;
      }
    }

    // CSV parsing
    const rows = parseCsvRows(trimmed);
    if (rows.length < 2) {
      setPreview({
        items: [],
        errors: ['CSV harus memiliki baris header dan minimal 1 baris data.'],
        rowCount: 0,
      });
      return;
    }

    const header = rows[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'));
    const idxKode = header.findIndex((h) => h === 'kode' || h === 'code');
    const idxUraian = header.findIndex((h) => h === 'uraian' || h === 'name' || h === 'deskripsi');
    const idxSatuan = header.findIndex((h) => h === 'satuan' || h === 'unit');
    const idxTipe = header.findIndex((h) => h.includes('tipe') || h === 'type' || h === 'kategori');
    const idxNilai = header.findIndex((h) => h === 'nilai' || h === 'value' || h === 'koefisien');
    const idxDiv = header.findIndex((h) => h === 'divisi' || h === 'division');
    const idxComp = header.findIndex((h) => h.includes('komponen') || h.includes('nama_item') || h === 'material');

    const missing: string[] = [];
    if (idxKode === -1) missing.push('kode');
    if (idxUraian === -1) missing.push('uraian');
    if (idxSatuan === -1) missing.push('satuan');
    if (idxTipe === -1) missing.push('tipe_koefisien');
    if (idxNilai === -1) missing.push('nilai');

    if (missing.length > 0) {
      setPreview({
        items: [],
        errors: [`Kolom wajib CSV tidak ditemukan: ${missing.join(', ')}`],
        rowCount: rows.length - 1,
      });
      return;
    }

    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const code = r[idxKode]?.trim() ?? '';
      const name = r[idxUraian]?.trim() ?? '';
      const unit = r[idxSatuan]?.trim() ?? '';
      const tipeRaw = r[idxTipe]?.trim() ?? '';
      const nilai = Number((r[idxNilai] ?? '').replace(',', '.'));
      const div = idxDiv >= 0 && r[idxDiv] ? r[idxDiv].trim() : DIVISION_ORDER[3];
      const compName = idxComp >= 0 && r[idxComp] ? r[idxComp].trim() : tipeRaw;

      if (!code || !name || !unit) {
        errors.push(`Baris ${i + 1}: kode, uraian, dan satuan tidak boleh kosong.`);
        continue;
      }
      if (!Number.isFinite(nilai) || nilai <= 0) {
        errors.push(`Baris ${i + 1}: nilai koefisien "${r[idxNilai]}" tidak valid (harus angka > 0).`);
        continue;
      }
      const lowerTipe = tipeRaw.toLowerCase();
      if (!lowerTipe.includes('upah') && !lowerTipe.includes('bahan') && !lowerTipe.includes('alat')) {
        errors.push(`Baris ${i + 1}: tipe_koefisien "${tipeRaw}" harus Upah, Bahan, atau Alat.`);
        continue;
      }
      const type: ResourceCategory = lowerTipe.includes('upah')
        ? 'Upah'
        : lowerTipe.includes('alat')
        ? 'Alat'
        : 'Bahan';

      const existing = grouped.get(code) ?? {
        id: uid('ahsp'),
        code,
        name,
        unit,
        division: div,
        sourceRef: 'Import CSV',
        coefficients: [],
      };
      existing.coefficients.push({
        id: uid('c'),
        priceItemId: findPriceByNameOrFallback(compName, type),
        type,
        coefficient: nilai,
      });
      grouped.set(code, existing);
    }

    setPreview({ items: Array.from(grouped.values()), errors, rowCount: rows.length - 1 });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    validateAndPreviewImport(text);
    e.target.value = '';
  };

  const drawerBreakdown = selectedAhsp
    ? calculateAhspBreakdown(selectedAhsp, state.price_catalog, activeIkk.ikk)
    : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Database Master (Harga & AHSP)
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Struktur terpisah <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300">price_catalog</code>,{' '}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300">ahsp_coefficients</code>, dan{' '}
            <code className="rounded bg-zinc-900 px-1.5 py-0.5 text-zinc-300">ikk_regions</code>. Pembaruan harga tidak merusak koefisien.
          </p>
        </div>

        <div className="flex rounded-md border border-zinc-800 bg-[#111114] p-0.5 text-xs">
          {(
            [
              { id: 'prices', label: 'Harga Dasar' },
              { id: 'ahsp', label: 'Database AHSP' },
              { id: 'import', label: 'Import AHSP' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded px-3 py-1.5 font-medium transition-colors ${
                tab === t.id
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: HARGA DASAR */}
      {tab === 'prices' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  placeholder="Cari kode, item, sumber..."
                  value={priceSearch}
                  onChange={(e) => setPriceSearch(e.target.value)}
                  className="w-64 rounded-md border border-zinc-800 bg-[#111114] py-1.5 pl-8 pr-3 text-xs text-zinc-100 outline-none focus:border-zinc-500"
                />
              </div>
              <div className="flex rounded-md border border-zinc-800 bg-[#111114] p-0.5 text-[11px]">
                {(['ALL', 'Upah', 'Bahan', 'Alat'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPriceCategory(cat)}
                    className={`rounded px-2.5 py-1 font-medium ${
                      priceCategory === cat
                        ? 'bg-zinc-800 text-zinc-100'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {cat === 'ALL' ? 'Semua' : cat}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddPrice((v) => !v)}
              className="flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Item Harga
            </button>
          </div>

          {showAddPrice && (
            <form
              onSubmit={handleAddPrice}
              className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-700 bg-[#141418] p-4 sm:grid-cols-6"
            >
              <input
                type="text"
                placeholder="Kode (M.31)"
                value={newPrice.code}
                onChange={(e) => setNewPrice({ ...newPrice, code: e.target.value })}
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-zinc-500"
              />
              <input
                type="text"
                placeholder="Nama Upah / Bahan / Alat"
                value={newPrice.name}
                onChange={(e) => setNewPrice({ ...newPrice, name: e.target.value })}
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-zinc-500 sm:col-span-2"
              />
              <select
                value={newPrice.category}
                onChange={(e) =>
                  setNewPrice({ ...newPrice, category: e.target.value as ResourceCategory })
                }
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              >
                <option value="Upah">Upah</option>
                <option value="Bahan">Bahan</option>
                <option value="Alat">Alat</option>
              </select>
              <input
                type="text"
                placeholder="Satuan"
                value={newPrice.unit}
                onChange={(e) => setNewPrice({ ...newPrice, unit: e.target.value })}
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              />
              <input
                type="number"
                min={0}
                placeholder="Harga Dasar"
                value={newPrice.basePrice || ''}
                onChange={(e) =>
                  setNewPrice({ ...newPrice, basePrice: Number(e.target.value) || 0 })
                }
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs tabular-nums text-zinc-100 outline-none"
              />
              <input
                type="text"
                placeholder="Sumber Referensi"
                value={newPrice.source}
                onChange={(e) => setNewPrice({ ...newPrice, source: e.target.value })}
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none sm:col-span-4"
              />
              <div className="flex items-center justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setShowAddPrice(false)}
                  className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950"
                >
                  Simpan
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-lg border border-zinc-800/90 bg-[#111114]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/50 text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="px-3 py-2.5 font-medium">Kode</th>
                  <th className="px-3 py-2.5 font-medium">Uraian (Edit Inline)</th>
                  <th className="px-3 py-2.5 font-medium">Kategori</th>
                  <th className="px-3 py-2.5 font-medium">Satuan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Harga Dasar</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    × IKK ({activeIkk.ikk.toFixed(2)})
                  </th>
                  <th className="px-3 py-2.5 font-medium">Sumber & Diperbarui</th>
                  <th className="px-3 py-2.5 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filteredPrices.map((p) => (
                  <tr key={p.id} className="hover:bg-zinc-900/40">
                    <td className="px-3 py-2 font-mono text-[11px] text-zinc-400">{p.code}</td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={p.name}
                        onChange={(e) => updatePriceItem(p.id, { name: e.target.value })}
                        className="w-full min-w-[180px] rounded bg-transparent px-1.5 py-0.5 text-xs text-zinc-100 outline-none focus:bg-zinc-950 focus:ring-1 focus:ring-zinc-600"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <span className="rounded border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-300">
                        {p.category}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={p.unit}
                        onChange={(e) => updatePriceItem(p.id, { unit: e.target.value })}
                        className="w-14 rounded bg-transparent px-1 py-0.5 text-xs text-zinc-300 outline-none focus:bg-zinc-950 focus:ring-1 focus:ring-zinc-600"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        value={p.basePrice}
                        onChange={(e) =>
                          updatePriceItem(p.id, { basePrice: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-28 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-right text-xs font-medium tabular-nums text-zinc-100 outline-none hover:border-zinc-800 focus:border-zinc-500 focus:bg-zinc-950"
                      />
                    </td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums text-zinc-300">
                      {formatRupiah(p.basePrice * activeIkk.ikk)}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        value={p.source}
                        onChange={(e) => updatePriceItem(p.id, { source: e.target.value })}
                        className="w-full min-w-[140px] rounded bg-transparent px-1 py-0.5 text-[11px] text-zinc-300 outline-none focus:bg-zinc-950 focus:ring-1 focus:ring-zinc-600"
                      />
                      <div className="px-1 text-[10px] text-zinc-500">
                        {formatDateTime(p.lastUpdated)}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => deletePriceItem(p.id)}
                        className="rounded p-1 text-zinc-600 hover:bg-zinc-800 hover:text-zinc-200"
                        title="Hapus item harga"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DATABASE AHSP */}
      {tab === 'ahsp' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
              <input
                type="text"
                placeholder="Cari kode AHSP, uraian, divisi..."
                value={ahspSearch}
                onChange={(e) => setAhspSearch(e.target.value)}
                className="w-72 rounded-md border border-zinc-800 bg-[#111114] py-1.5 pl-8 pr-3 text-xs text-zinc-100 outline-none focus:border-zinc-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowAddAhsp((v) => !v)}
              className="flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Analisa AHSP
            </button>
          </div>

          {showAddAhsp && (
            <form
              onSubmit={handleAddAhsp}
              className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-700 bg-[#141418] p-4 sm:grid-cols-6"
            >
              <input
                type="text"
                placeholder="Kode (A.4.x.x)"
                value={newAhsp.code}
                onChange={(e) => setNewAhsp({ ...newAhsp, code: e.target.value })}
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100 outline-none"
              />
              <input
                type="text"
                placeholder="Uraian Pekerjaan"
                value={newAhsp.name}
                onChange={(e) => setNewAhsp({ ...newAhsp, name: e.target.value })}
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none sm:col-span-2"
              />
              <select
                value={newAhsp.division}
                onChange={(e) => setNewAhsp({ ...newAhsp, division: e.target.value })}
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none sm:col-span-2"
              >
                {DIVISION_ORDER.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Satuan"
                value={newAhsp.unit}
                onChange={(e) => setNewAhsp({ ...newAhsp, unit: e.target.value })}
                className="rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
              />
              <div className="flex justify-end gap-2 sm:col-span-6">
                <button
                  type="button"
                  onClick={() => setShowAddAhsp(false)}
                  className="rounded border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950"
                >
                  Simpan Analisa
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto rounded-lg border border-zinc-800/90 bg-[#111114]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-800 bg-zinc-900/50 text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="px-3 py-2.5 font-medium">Kode AHSP</th>
                  <th className="px-3 py-2.5 font-medium">Uraian Pekerjaan</th>
                  <th className="px-3 py-2.5 font-medium">Sat.</th>
                  <th className="px-3 py-2.5 text-right font-medium">Upah</th>
                  <th className="px-3 py-2.5 text-right font-medium">Bahan</th>
                  <th className="px-3 py-2.5 text-right font-medium">Alat</th>
                  <th className="px-3 py-2.5 text-right font-medium">HSP (×IKK)</th>
                  <th className="px-3 py-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filteredAhsp.map((item) => {
                  const bd = calculateAhspBreakdown(item, state.price_catalog, activeIkk.ikk);
                  return (
                    <tr
                      key={item.id}
                      className="cursor-pointer hover:bg-zinc-900/50"
                      onClick={() => setSelectedAhspId(item.id)}
                    >
                      <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-300">
                        {item.code}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-zinc-100">{item.name}</div>
                        <div className="text-[11px] text-zinc-500">{item.division}</div>
                      </td>
                      <td className="px-3 py-2.5 text-zinc-400">{item.unit}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums text-zinc-400">
                        {formatRupiah(bd.upah)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums text-zinc-400">
                        {formatRupiah(bd.bahan)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums text-zinc-400">
                        {formatRupiah(bd.alat)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap font-semibold tabular-nums text-zinc-50">
                        {formatRupiah(bd.hsp)}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedAhspId(item.id)}
                            className="flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
                          >
                            <Eye className="h-3 w-3" />
                            Koefisien
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteAhspItem(item.id)}
                            className="rounded p-1 text-zinc-600 hover:bg-zinc-800 hover:text-zinc-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: IMPORT DATASET AHSP */}
      {tab === 'import' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-lg border border-zinc-800/90 bg-[#111114] p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Import Dataset AHSP (JSON / CSV)
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Kolom wajib CSV: <code className="text-zinc-200">kode</code>,{' '}
                  <code className="text-zinc-200">uraian</code>,{' '}
                  <code className="text-zinc-200">satuan</code>,{' '}
                  <code className="text-zinc-200">tipe_koefisien</code>,{' '}
                  <code className="text-zinc-200">nilai</code>. Opsional: <code className="text-zinc-200">divisi</code>,{' '}
                  <code className="text-zinc-200">nama_komponen</code>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => downloadFile(SAMPLE_CSV, 'template-ahsp.csv', 'text/csv')}
                className="flex shrink-0 items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800"
              >
                <Download className="h-3 w-3" />
                Template CSV
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => importFileRef.current?.click()}
                className="flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
              >
                <Upload className="h-3.5 w-3.5" />
                Pilih File CSV / JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportText(SAMPLE_CSV);
                  validateAndPreviewImport(SAMPLE_CSV);
                }}
                className="text-xs text-zinc-400 underline hover:text-zinc-200"
              >
                Muat contoh data
              </button>
              <input
                ref={importFileRef}
                type="file"
                accept=".csv,.json,.txt"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            <textarea
              rows={11}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Tempel konten CSV atau JSON AHSP di sini..."
              className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-200 outline-none focus:border-zinc-500"
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => validateAndPreviewImport(importText)}
                className="rounded-md bg-zinc-100 px-4 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
              >
                Validasi & Pratinjau
              </button>
            </div>
          </div>

          <div className="space-y-4 rounded-lg border border-zinc-800/90 bg-[#111114] p-5">
            <h2 className="text-sm font-semibold text-zinc-100">Pratinjau & Hasil Validasi</h2>

            {!preview ? (
              <div className="flex h-64 flex-col items-center justify-center rounded-md border border-dashed border-zinc-800 text-xs text-zinc-500">
                Upload file atau klik "Validasi & Pratinjau" untuk melihat hasil parsing.
              </div>
            ) : (
              <div className="space-y-3">
                {preview.errors.length > 0 ? (
                  <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="h-3.5 w-3.5" />
                      Ditemukan {preview.errors.length} catatan validasi:
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                      {preview.errors.slice(0, 6).map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-md border border-zinc-700 bg-zinc-900 p-3 text-xs text-zinc-200">
                    <CheckCircle2 className="h-4 w-4 text-zinc-100" />
                    <span>
                      Valid! {preview.items.length} analisa AHSP dari {preview.rowCount} baris siap di-commit.
                    </span>
                  </div>
                )}

                {preview.items.length > 0 && (
                  <>
                    <div className="max-h-72 overflow-y-auto rounded border border-zinc-800">
                      <table className="w-full text-left text-[11px]">
                        <thead className="bg-zinc-900 text-zinc-500">
                          <tr>
                            <th className="px-2.5 py-2">Kode</th>
                            <th className="px-2.5 py-2">Uraian</th>
                            <th className="px-2.5 py-2">Sat.</th>
                            <th className="px-2.5 py-2 text-right">Koef.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-800/70">
                          {preview.items.map((item) => (
                            <tr key={item.code}>
                              <td className="px-2.5 py-2 font-mono text-zinc-300">{item.code}</td>
                              <td className="px-2.5 py-2 text-zinc-100">{item.name}</td>
                              <td className="px-2.5 py-2 text-zinc-400">{item.unit}</td>
                              <td className="px-2.5 py-2 text-right tabular-nums text-zinc-300">
                                {item.coefficients.length} item
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          commitImportedAhsp(preview.items);
                          setPreview(null);
                          setImportText('');
                          setTab('ahsp');
                        }}
                        className="rounded-md bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
                      >
                        Commit {preview.items.length} Item ke Database AHSP
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* AHSP COEFFICIENT DRAWER */}
      {selectedAhsp && drawerBreakdown && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-[1px]">
          <div className="flex h-full w-full max-w-xl flex-col border-l border-zinc-800 bg-[#0f0f12] shadow-2xl">
            <div className="flex items-start justify-between border-b border-zinc-800 px-5 py-4">
              <div>
                <div className="font-mono text-[11px] text-zinc-400">{selectedAhsp.code}</div>
                <h3 className="mt-0.5 text-base font-semibold text-zinc-50">
                  {selectedAhsp.name}
                </h3>
                <div className="mt-1 text-xs text-zinc-500">
                  {selectedAhsp.division} · Satuan: {selectedAhsp.unit}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAhspId(null)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {/* Summary Totals */}
              <div className="grid grid-cols-4 gap-2 text-xs">
                <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5">
                  <div className="text-[10px] text-zinc-500">Upah</div>
                  <div className="mt-1 font-medium tabular-nums text-zinc-200">
                    {formatRupiah(drawerBreakdown.upah)}
                  </div>
                </div>
                <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5">
                  <div className="text-[10px] text-zinc-500">Bahan</div>
                  <div className="mt-1 font-medium tabular-nums text-zinc-200">
                    {formatRupiah(drawerBreakdown.bahan)}
                  </div>
                </div>
                <div className="rounded border border-zinc-800 bg-zinc-950 p-2.5">
                  <div className="text-[10px] text-zinc-500">Alat</div>
                  <div className="mt-1 font-medium tabular-nums text-zinc-200">
                    {formatRupiah(drawerBreakdown.alat)}
                  </div>
                </div>
                <div className="rounded border border-zinc-700 bg-zinc-900 p-2.5">
                  <div className="text-[10px] text-zinc-400">HSP (×{activeIkk.ikk.toFixed(2)})</div>
                  <div className="mt-1 font-semibold tabular-nums text-zinc-50">
                    {formatRupiah(drawerBreakdown.hsp)}
                  </div>
                </div>
              </div>

              {/* Coefficient Table */}
              <div className="overflow-x-auto rounded-md border border-zinc-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-900/70 text-[10px] uppercase tracking-wider text-zinc-500">
                    <tr>
                      <th className="px-3 py-2">Komponen</th>
                      <th className="px-3 py-2">Tipe</th>
                      <th className="px-3 py-2 text-right">Koefisien</th>
                      <th className="px-3 py-2 text-right">Subtotal</th>
                      <th className="px-2 py-2 w-8"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {drawerBreakdown.lines.map((line) => (
                      <tr key={line.id}>
                        <td className="px-3 py-2">
                          <div className="text-zinc-100">
                            {line.priceItem?.name ?? line.priceItemId}
                          </div>
                          <div className="text-[10px] tabular-nums text-zinc-500">
                            {formatRupiah(line.adjustedPrice)} / {line.priceItem?.unit ?? '-'}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-zinc-400">{line.type}</td>
                        <td className="px-3 py-2 text-right">
                          <input
                            type="number"
                            step="0.001"
                            min={0}
                            value={line.coefficient}
                            onChange={(e) =>
                              handleUpdateCoefficientValue(
                                line.id,
                                Number(e.target.value) || 0
                              )
                            }
                            className="w-20 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-right text-xs tabular-nums text-zinc-100 outline-none focus:border-zinc-500"
                          />
                        </td>
                        <td className="px-3 py-2 text-right font-medium tabular-nums text-zinc-200">
                          {formatRupiah(line.subtotal)}
                        </td>
                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveCoefficient(line.id)}
                            className="rounded p-1 text-zinc-600 hover:bg-zinc-800 hover:text-zinc-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Add new coefficient */}
              <div className="rounded-md border border-zinc-800 bg-zinc-950 p-3.5 space-y-3">
                <div className="text-xs font-medium text-zinc-300">Tambah Koefisien Baru</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <select
                    value={newCoefPriceId}
                    onChange={(e) => setNewCoefPriceId(e.target.value)}
                    className="rounded border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-100 sm:col-span-2"
                  >
                    {state.price_catalog.map((p) => (
                      <option key={p.id} value={p.id}>
                        [{p.category}] {p.name} ({p.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={newCoefVal}
                    onChange={(e) => setNewCoefVal(Number(e.target.value) || 0)}
                    className="rounded border border-zinc-800 bg-[#111114] px-2.5 py-1.5 text-xs tabular-nums text-zinc-100"
                    placeholder="Nilai"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] tabular-nums text-zinc-500">
                    Koefisien input: {formatCoeff(newCoefVal)}
                  </span>
                  <button
                    type="button"
                    onClick={handleAddCoefficientToDrawer}
                    className="rounded bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
                  >
                    + Tambah Komponen
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
