import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  Layers,
  MapPin,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatPercent, formatRupiah } from '../utils/format';

export const DashboardPage: React.FC = () => {
  const {
    state,
    activeIkk,
    rabTotals,
    outOfSyncCount,
    updateProject,
    setActivePage,
    syncAllRabVolumes,
  } = useApp();

  const costPerM2 =
    state.project.buildingAreaM2 > 0
      ? rabTotals.grandTotal / state.project.buildingAreaM2
      : 0;

  const linkedCount = state.rabItems.filter((r) => r.linkedVolumeId).length;
  const pdfCount = state.volumeItems.filter((v) => v.source === 'PDF').length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Dashboard & Info Proyek
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Ringkasan anggaran biaya rumah tinggal berbasis koefisien AHSP Cipta Karya & pengali IKK daerah.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActivePage('pdf-takeoff')}
            className="flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-zinc-700 hover:bg-zinc-800"
          >
            <FileText className="h-3.5 w-3.5" />
            Buka PDF Takeoff
          </button>
          <button
            type="button"
            onClick={() => setActivePage('rab')}
            className="flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Susun RAB
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Biaya RAB</span>
            <Building2 className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-50">
            {formatRupiah(rabTotals.grandTotal)}
          </div>
          <div className="mt-1.5 text-[11px] tabular-nums text-zinc-500">
            Fisik: {formatRupiah(rabTotals.directCost)} · Termasuk Overhead & PPN
          </div>
        </div>

        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Biaya per m²</span>
            <MapPin className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-50">
            {formatRupiah(costPerM2)}
          </div>
          <div className="mt-1.5 text-[11px] tabular-nums text-zinc-500">
            Luas bangunan: {state.project.buildingAreaM2} m² · IKK ×{activeIkk.ikk.toFixed(2)}
          </div>
        </div>

        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Total Divisi Pekerjaan</span>
            <Layers className="h-4 w-4 text-zinc-500" />
          </div>
          <div className="mt-2.5 text-2xl font-semibold tracking-tight tabular-nums text-zinc-50">
            {rabTotals.divisions.length} Divisi
          </div>
          <div className="mt-1.5 text-[11px] tabular-nums text-zinc-500">
            {state.rabItems.length} item RAB · {state.ahsp_coefficients.length} analisa AHSP
          </div>
        </div>

        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-4">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Status Sinkronisasi Volume</span>
            {outOfSyncCount > 0 ? (
              <AlertTriangle className="h-4 w-4 text-amber-400" />
            ) : (
              <CheckCircle2 className="h-4 w-4 text-zinc-300" />
            )}
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            <span
              className={`text-xl font-semibold tracking-tight tabular-nums ${
                outOfSyncCount > 0 ? 'text-amber-300' : 'text-zinc-50'
              }`}
            >
              {outOfSyncCount > 0 ? `${outOfSyncCount} Berubah` : 'Tersinkron'}
            </span>
            {outOfSyncCount > 0 && (
              <button
                type="button"
                onClick={syncAllRabVolumes}
                className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 text-[10px] font-medium text-amber-200 hover:bg-amber-500/25"
              >
                <RefreshCw className="h-3 w-3" />
                Sinkronkan
              </button>
            )}
          </div>
          <div className="mt-1.5 text-[11px] tabular-nums text-zinc-500">
            {linkedCount} baris ter-link · {pdfCount} sumber PDF Takeoff
          </div>
        </div>
      </div>

      {/* Project Info & IKK Selector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-5 lg:col-span-3">
          <h2 className="text-sm font-semibold text-zinc-100">Informasi Proyek</h2>
          <p className="mt-0.5 text-xs text-zinc-500">
            Digunakan pada kop dokumen cetak RAB dan Rekap Kebutuhan Bahan.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Nama Proyek
              </label>
              <input
                type="text"
                value={state.project.name}
                onChange={(e) => updateProject({ name: e.target.value })}
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-zinc-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Nama Klien / Pemilik
              </label>
              <input
                type="text"
                value={state.project.client}
                onChange={(e) => updateProject({ client: e.target.value })}
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-zinc-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Nomor Dokumen
              </label>
              <input
                type="text"
                value={state.project.documentNumber}
                onChange={(e) => updateProject({ documentNumber: e.target.value })}
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm text-zinc-100 outline-none transition-colors focus:border-zinc-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Lokasi Proyek
              </label>
              <input
                type="text"
                value={state.project.location}
                onChange={(e) => updateProject({ location: e.target.value })}
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-zinc-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Tanggal Dokumen
              </label>
              <input
                type="date"
                value={state.project.date}
                onChange={(e) => updateProject({ date: e.target.value })}
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm tabular-nums text-zinc-100 outline-none transition-colors focus:border-zinc-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Luas Bangunan (m²)
              </label>
              <input
                type="number"
                min={1}
                step="0.5"
                value={state.project.buildingAreaM2}
                onChange={(e) =>
                  updateProject({ buildingAreaM2: Math.max(1, Number(e.target.value) || 0) })
                }
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm tabular-nums text-zinc-100 outline-none transition-colors focus:border-zinc-500"
              />
            </div>
          </div>
        </div>

        {/* IKK Region & Fee Settings */}
        <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-5 lg:col-span-2 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Pengali Wilayah IKK
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Indeks Kemahalan Konstruksi diterapkan otomatis ke seluruh Harga Dasar (Upah, Bahan, Alat) tanpa mengubah koefisien AHSP.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Pilih Daerah / Referensi IKK
              </label>
              <select
                id="select-ikk-region"
                value={state.project.selectedIkkId}
                onChange={(e) => updateProject({ selectedIkkId: e.target.value })}
                className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 outline-none transition-colors focus:border-zinc-500"
              >
                {state.ikk_regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.region} — IKK {r.ikk.toFixed(2)} ({r.province})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  Jasa / Overhead (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={state.project.overheadPercent}
                  onChange={(e) =>
                    updateProject({ overheadPercent: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm tabular-nums text-zinc-100 outline-none focus:border-zinc-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                  PPN (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={25}
                  step="0.5"
                  value={state.project.ppnPercent}
                  onChange={(e) =>
                    updateProject({ ppnPercent: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm tabular-nums text-zinc-100 outline-none focus:border-zinc-500"
                />
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-md border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between text-zinc-400">
              <span>Biaya Pekerjaan (Direct Cost)</span>
              <span className="tabular-nums text-zinc-200">{formatRupiah(rabTotals.directCost)}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Jasa Kontraktor / Overhead ({state.project.overheadPercent}%)</span>
              <span className="tabular-nums text-zinc-200">{formatRupiah(rabTotals.overheadAmount)}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>PPN ({state.project.ppnPercent}%)</span>
              <span className="tabular-nums text-zinc-200">{formatRupiah(rabTotals.ppnAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-zinc-800 pt-2 font-semibold text-zinc-50">
              <span>Grand Total RAB</span>
              <span className="tabular-nums">{formatRupiah(rabTotals.grandTotal)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Division Cost Breakdown */}
      <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Distribusi Biaya per Divisi</h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              Bobot persentase dihitung langsung dari subtotal biaya fisik pekerjaan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActivePage('scurve')}
            className="text-xs font-medium text-zinc-300 hover:text-zinc-100"
          >
            Atur Jadwal Kurva-S →
          </button>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-500">
                <th className="py-2 pr-4 font-medium">Divisi Pekerjaan</th>
                <th className="py-2 px-3 text-right font-medium">Item</th>
                <th className="py-2 px-3 text-right font-medium">Subtotal</th>
                <th className="py-2 px-3 text-right font-medium">Bobot</th>
                <th className="py-2 pl-3 w-44 font-medium">Proporsi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {rabTotals.divisions.map((div) => {
                const weight =
                  rabTotals.directCost > 0
                    ? (div.subtotal / rabTotals.directCost) * 100
                    : 0;
                return (
                  <tr key={div.division} className="hover:bg-zinc-900/50">
                    <td className="py-2.5 pr-4 font-medium text-zinc-200">{div.division}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-zinc-400">
                      {div.itemCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium tabular-nums text-zinc-100">
                      {formatRupiah(div.subtotal)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-zinc-400">
                      {formatPercent(weight, 1)}
                    </td>
                    <td className="py-2.5 pl-3">
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div
                          className="h-full rounded-full bg-zinc-200 transition-all duration-300"
                          style={{ width: `${Math.min(100, Math.max(1, weight))}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
