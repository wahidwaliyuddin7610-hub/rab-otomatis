import React, { useMemo, useState } from 'react';
import { Calculator, Download, Printer, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { aggregateMaterialRecap } from '../utils/calculations';
import {
  downloadFile,
  escapeCsvCell,
  formatNumber,
  formatRupiah,
} from '../utils/format';

export const MaterialRecapPage: React.FC = () => {
  const {
    state,
    activeIkk,
    materialRecapVersion,
    triggerMaterialRecap,
    openPrint,
    showToast,
  } = useApp();
  const [search, setSearch] = useState('');

  const rows = useMemo(() => {
    void materialRecapVersion;
    return aggregateMaterialRecap(
      state.rabItems,
      state.ahsp_coefficients,
      state.price_catalog,
      activeIkk.ikk
    );
  }, [state.rabItems, state.ahsp_coefficients, state.price_catalog, activeIkk.ikk, materialRecapVersion]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        r.packNote.toLowerCase().includes(q)
    );
  }, [rows, search]);

  const totalMaterialCost = rows.reduce((s, r) => s + r.totalCost, 0);

  const handleExportCsv = () => {
    const headers = [
      'Kode',
      'Nama Material',
      'Satuan',
      'Total Kebutuhan',
      'Estimasi Kemasan',
      `Harga Satuan (IKK ${activeIkk.ikk.toFixed(2)})`,
      'Estimasi Biaya',
    ];
    const csvRows = rows.map((r) =>
      [
        r.code,
        r.name,
        r.unit,
        r.totalQty.toFixed(2),
        r.packNote,
        Math.round(r.unitPriceWithIkk),
        Math.round(r.totalCost),
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    downloadFile(
      [headers.join(','), ...csvRows].join('\n'),
      'rekap-kebutuhan-bahan.csv',
      'text/csv;charset=utf-8;'
    );
    showToast('File CSV rekap bahan berhasil diunduh.', 'success');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Rekap Kebutuhan Bahan
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Agregasi otomatis (Volume × Koefisien Bahan AHSP) dari seluruh item di tabel RAB untuk daftar belanja proyek.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => openPrint('materials')}
            className="flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak / PDF
          </button>
          <button
            type="button"
            id="btn-calc-materials"
            onClick={triggerMaterialRecap}
            className="flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            <Calculator className="h-3.5 w-3.5" />
            Hitung Rekap Bahan
          </button>
        </div>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-4">
          <div className="text-xs text-zinc-500">Total Jenis Material</div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-zinc-50">
            {rows.length} Item
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-4">
          <div className="text-xs text-zinc-500">Estimasi Total Belanja Material</div>
          <div className="mt-1.5 text-2xl font-semibold tabular-nums text-zinc-50">
            {formatRupiah(totalMaterialCost)}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-4">
          <div className="text-xs text-zinc-500">Wilayah Harga Aktif</div>
          <div className="mt-1.5 text-base font-semibold text-zinc-100">
            {activeIkk.region}
          </div>
          <div className="text-[11px] tabular-nums text-zinc-500">IKK ×{activeIkk.ikk.toFixed(2)}</div>
        </div>
      </div>

      <div className="relative w-72">
        <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-zinc-500" />
        <input
          type="text"
          placeholder="Cari material..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-md border border-zinc-800 bg-[#111114] py-1.5 pl-8 pr-3 text-xs text-zinc-100 outline-none focus:border-zinc-500"
        />
      </div>

      <div className="overflow-x-auto rounded-lg border border-zinc-800/90 bg-[#111114]">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-800 bg-zinc-900/50 text-[11px] uppercase tracking-wider text-zinc-500">
              <th className="px-3 py-2.5 font-medium">Kode</th>
              <th className="px-3 py-2.5 font-medium">Nama Material</th>
              <th className="px-3 py-2.5 text-right font-medium">Qty Total</th>
              <th className="px-3 py-2.5 font-medium">Sat.</th>
              <th className="px-3 py-2.5 font-medium">Konversi Belanja</th>
              <th className="px-3 py-2.5 text-right font-medium">Harga (×IKK)</th>
              <th className="px-3 py-2.5 text-right font-medium">Estimasi Biaya</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {filtered.map((r) => (
              <tr key={r.priceItemId} className="hover:bg-zinc-900/40">
                <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-400">{r.code}</td>
                <td className="px-3 py-2.5">
                  <div className="font-medium text-zinc-100">{r.name}</div>
                  <div className="text-[10px] text-zinc-500">Dipakai di {r.usedInCount} item RAB</div>
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-zinc-100">
                  {formatNumber(r.totalQty, 2)}
                </td>
                <td className="px-3 py-2.5 text-zinc-400">{r.unit}</td>
                <td className="px-3 py-2.5 text-[11px] text-zinc-300">{r.packNote}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-zinc-400">
                  {formatRupiah(r.unitPriceWithIkk)}
                </td>
                <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-zinc-100">
                  {formatRupiah(r.totalCost)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-zinc-800 bg-zinc-900/50">
              <td colSpan={6} className="px-3 py-3 text-right font-semibold text-zinc-300">
                Total Estimasi Belanja Material
              </td>
              <td className="px-3 py-3 text-right font-semibold tabular-nums text-zinc-50">
                {formatRupiah(totalMaterialCost)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};
