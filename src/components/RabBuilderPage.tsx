import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Link2,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { AhspItem } from '../types/rab';
import { isRabLineOutOfSync } from '../utils/calculations';
import {
  downloadFile,
  escapeCsvCell,
  formatNumber,
  formatRupiah,
} from '../utils/format';

export const RabBuilderPage: React.FC = () => {
  const {
    state,
    activeIkk,
    rabTotals,
    outOfSyncCount,
    addRabLine,
    updateRabLine,
    deleteRabLine,
    syncAllRabVolumes,
    syncSingleRabVolume,
    openPrint,
    showToast,
  } = useApp();

  const [showAddModal, setShowAddModal] = useState(false);
  const [ahspSearch, setAhspSearch] = useState('');

  const groupedLines = useMemo(() => {
    const map = new Map<string, typeof state.rabItems>();
    for (const line of state.rabItems) {
      const list = map.get(line.division) ?? [];
      list.push(line);
      map.set(line.division, list);
    }
    return Array.from(map.entries());
  }, [state.rabItems]);

  const modalAhspList = useMemo(() => {
    const q = ahspSearch.trim().toLowerCase();
    return state.ahsp_coefficients.filter(
      (a) =>
        !q ||
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.division.toLowerCase().includes(q)
    );
  }, [state.ahsp_coefficients, ahspSearch]);

  const handleSelectAhsp = (item: AhspItem) => {
    addRabLine({
      division: item.division,
      ahspCode: item.code,
      description: item.name,
      unit: item.unit,
      volume: 1,
      linkedVolumeId: null,
      syncedVolumeValue: null,
      lastSyncedAt: null,
    });
    setShowAddModal(false);
    setAhspSearch('');
  };

  const handleLinkVolume = (lineId: string, volumeId: string) => {
    if (!volumeId) {
      updateRabLine(lineId, {
        linkedVolumeId: null,
        syncedVolumeValue: null,
        lastSyncedAt: null,
      });
      return;
    }
    const vol = state.volumeItems.find((v) => v.id === volumeId);
    if (!vol) return;
    updateRabLine(lineId, {
      linkedVolumeId: vol.id,
      volume: vol.volume,
      syncedVolumeValue: vol.volume,
      lastSyncedAt: new Date().toISOString(),
    });
    showToast(`Volume di-link ke "${vol.label}".`, 'info');
  };

  const handleExportCsv = () => {
    const headers = [
      'Divisi',
      'Kode AHSP',
      'Uraian Pekerjaan',
      'Satuan',
      'Volume',
      `Harga Satuan (IKK ${activeIkk.ikk.toFixed(2)})`,
      'Jumlah Harga',
    ];
    const rows = state.rabItems.map((line) => {
      const hsp = rabTotals.hspMap.get(line.ahspCode) ?? 0;
      return [
        line.division,
        line.ahspCode,
        line.description,
        line.unit,
        line.volume,
        Math.round(hsp),
        Math.round(line.volume * hsp),
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    rows.push(
      ['', '', 'Subtotal Fisik', '', '', '', Math.round(rabTotals.directCost)].map(escapeCsvCell).join(',')
    );
    rows.push(
      ['', '', `Jasa / Overhead (${state.project.overheadPercent}%)`, '', '', '', Math.round(rabTotals.overheadAmount)]
        .map(escapeCsvCell)
        .join(',')
    );
    rows.push(
      ['', '', `PPN (${state.project.ppnPercent}%)`, '', '', '', Math.round(rabTotals.ppnAmount)]
        .map(escapeCsvCell)
        .join(',')
    );
    rows.push(
      ['', '', 'GRAND TOTAL', '', '', '', Math.round(rabTotals.grandTotal)].map(escapeCsvCell).join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    downloadFile(csv, 'rab-otomatis.csv', 'text/csv;charset=utf-8;');
    showToast('File CSV RAB berhasil diunduh.', 'success');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Penyusunan RAB (Rencana Anggaran Biaya)
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Terhubung real-time dengan Harga Dasar, pengali IKK ({activeIkk.region} ×{activeIkk.ikk.toFixed(2)}), dan Kalkulator Volume.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {outOfSyncCount > 0 && (
            <button
              type="button"
              id="btn-sync-all-rab"
              onClick={syncAllRabVolumes}
              className="flex items-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Sinkronkan Semua Volume ({outOfSyncCount})
            </button>
          )}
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
            onClick={() => openPrint('rab')}
            className="flex items-center gap-1.5 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak / PDF
          </button>
          <button
            type="button"
            id="btn-add-rab-work"
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Pekerjaan
          </button>
        </div>
      </div>

      {/* Grouped RAB Table */}
      <div className="space-y-4">
        {groupedLines.map(([division, lines]) => {
          const subtotal = lines.reduce(
            (sum, l) => sum + l.volume * (rabTotals.hspMap.get(l.ahspCode) ?? 0),
            0
          );
          return (
            <div
              key={division}
              className="overflow-hidden rounded-lg border border-zinc-800/90 bg-[#111114]"
            >
              <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/70 px-4 py-2.5">
                <span className="text-xs font-semibold text-zinc-100">{division}</span>
                <span className="text-xs font-semibold tabular-nums text-zinc-200">
                  {formatRupiah(subtotal)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-zinc-800/80 text-[10px] uppercase tracking-wider text-zinc-500">
                      <th className="px-3 py-2 font-medium w-24">Kode</th>
                      <th className="px-3 py-2 font-medium">Uraian Pekerjaan</th>
                      <th className="px-3 py-2 font-medium w-14">Sat.</th>
                      <th className="px-3 py-2 font-medium w-48">Link Volume</th>
                      <th className="px-3 py-2 text-right font-medium w-28">Volume</th>
                      <th className="px-3 py-2 text-right font-medium w-32">Harga Satuan</th>
                      <th className="px-3 py-2 text-right font-medium w-36">Jumlah Harga</th>
                      <th className="px-2 py-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/50">
                    {lines.map((line) => {
                      const hsp = rabTotals.hspMap.get(line.ahspCode) ?? 0;
                      const outOfSync = isRabLineOutOfSync(line, state.volumeItems);
                      const latestLinked = line.linkedVolumeId
                        ? state.volumeItems.find((v) => v.id === line.linkedVolumeId)
                        : null;
                      return (
                        <tr
                          key={line.id}
                          className={
                            outOfSync
                              ? 'bg-amber-500/[0.06] hover:bg-amber-500/[0.1]'
                              : 'hover:bg-zinc-900/40'
                          }
                        >
                          <td className="px-3 py-2.5 font-mono text-[11px] text-zinc-400">
                            {line.ahspCode}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-medium text-zinc-100">
                                {line.description}
                              </span>
                              {outOfSync && (
                                <button
                                  type="button"
                                  onClick={() => syncSingleRabVolume(line.id)}
                                  className="inline-flex items-center gap-1 rounded border border-amber-500/50 bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-amber-200 hover:bg-amber-500/30"
                                  title={`Nilai baru: ${latestLinked?.volume ?? '-'} ${line.unit}. Klik untuk sinkronkan.`}
                                >
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                  BERUBAH
                                </button>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-zinc-400">{line.unit}</td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-1">
                              <Link2 className="h-3 w-3 shrink-0 text-zinc-600" />
                              <select
                                value={line.linkedVolumeId ?? ''}
                                onChange={(e) => handleLinkVolume(line.id, e.target.value)}
                                className="w-full truncate rounded border border-zinc-800 bg-zinc-950 px-1.5 py-1 text-[11px] text-zinc-300 outline-none focus:border-zinc-500"
                              >
                                <option value="">Input Manual</option>
                                {state.volumeItems.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.label} ({formatNumber(v.volume, 2)} {v.unit})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={line.volume}
                              onChange={(e) =>
                                updateRabLine(line.id, {
                                  volume: Math.max(0, Number(e.target.value) || 0),
                                  linkedVolumeId: null,
                                  syncedVolumeValue: null,
                                })
                              }
                              className="w-24 rounded border border-zinc-800/80 bg-zinc-950 px-2 py-1 text-right text-xs font-medium tabular-nums text-zinc-100 outline-none focus:border-zinc-500"
                            />
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-zinc-400">
                            {formatRupiah(hsp)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-zinc-100">
                            {formatRupiah(line.volume * hsp)}
                          </td>
                          <td className="px-2 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => deleteRabLine(line.id)}
                              className="rounded p-1 text-zinc-600 hover:bg-zinc-800 hover:text-zinc-200"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </div>

      {/* Summary Footer */}
      <div className="ml-auto max-w-md rounded-lg border border-zinc-800/90 bg-[#111114] p-5 text-xs space-y-2">
        <div className="flex justify-between text-zinc-400">
          <span>Jumlah Biaya Fisik Pekerjaan</span>
          <span className="font-medium tabular-nums text-zinc-100">
            {formatRupiah(rabTotals.directCost)}
          </span>
        </div>
        <div className="flex items-center justify-between text-zinc-400">
          <span>Jasa Kontraktor / Overhead ({state.project.overheadPercent}%)</span>
          <span className="tabular-nums text-zinc-200">
            {formatRupiah(rabTotals.overheadAmount)}
          </span>
        </div>
        <div className="flex items-center justify-between text-zinc-400">
          <span>PPN ({state.project.ppnPercent}%)</span>
          <span className="tabular-nums text-zinc-200">
            {formatRupiah(rabTotals.ppnAmount)}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-zinc-800 pt-2.5 text-sm font-semibold text-zinc-50">
          <span>Grand Total RAB</span>
          <span className="tabular-nums">{formatRupiah(rabTotals.grandTotal)}</span>
        </div>
      </div>

      {/* Add Work Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[1px]">
          <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-lg border border-zinc-800 bg-[#111114] shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
              <h3 className="text-sm font-semibold text-zinc-100">
                Tambah Pekerjaan dari Database AHSP
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-zinc-800 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                <input
                  type="text"
                  autoFocus
                  placeholder="Cari kode AHSP atau nama pekerjaan..."
                  value={ahspSearch}
                  onChange={(e) => setAhspSearch(e.target.value)}
                  className="w-full rounded-md border border-zinc-800 bg-zinc-950 py-2 pl-9 pr-3 text-xs text-zinc-100 outline-none focus:border-zinc-500"
                />
              </div>
            </div>

            <div className="flex-1 divide-y divide-zinc-800/70 overflow-y-auto">
              {modalAhspList.map((item) => {
                const hsp = rabTotals.hspMap.get(item.code) ?? 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectAhsp(item)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left transition-colors hover:bg-zinc-900"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-zinc-400">
                          {item.code}
                        </span>
                        <span className="truncate text-xs font-medium text-zinc-100">
                          {item.name}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-zinc-500">
                        {item.division}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-xs font-semibold tabular-nums text-zinc-100">
                        {formatRupiah(hsp)}
                      </div>
                      <div className="text-[10px] text-zinc-500">per {item.unit}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
