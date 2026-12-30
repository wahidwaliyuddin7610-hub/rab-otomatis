import React, { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { aggregateMaterialRecap } from '../utils/calculations';
import { formatDateShort, formatNumber, formatRupiah } from '../utils/format';

export const PrintView: React.FC = () => {
  const { state, activeIkk, rabTotals, printTarget } = useApp();

  const groupedRab = useMemo(() => {
    const map = new Map<string, typeof state.rabItems>();
    for (const line of state.rabItems) {
      const list = map.get(line.division) ?? [];
      list.push(line);
      map.set(line.division, list);
    }
    return Array.from(map.entries());
  }, [state.rabItems]);

  const materialRows = useMemo(
    () =>
      aggregateMaterialRecap(
        state.rabItems,
        state.ahsp_coefficients,
        state.price_catalog,
        activeIkk.ikk
      ),
    [state.rabItems, state.ahsp_coefficients, state.price_catalog, activeIkk.ikk]
  );

  const mode = printTarget ?? 'rab';

  return (
    <div className="print-only hidden bg-white text-black font-sans text-[11px] leading-snug">
      {/* Professional Letterhead */}
      <div className="border-b-2 border-black pb-3 mb-4 flex items-start justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-neutral-600">
            {mode === 'rab'
              ? 'Rencana Anggaran Biaya (RAB)'
              : 'Rekapitulasi Kebutuhan Bahan Material'}
          </div>
          <h1 className="text-lg font-bold tracking-tight mt-0.5">{state.project.name}</h1>
          <div className="text-[10px] text-neutral-700 mt-0.5">{state.project.location}</div>
        </div>
        <div className="text-right text-[10px] tabular-nums space-y-0.5">
          <div>
            <span className="text-neutral-500">No. Dok:</span>{' '}
            <strong>{state.project.documentNumber}</strong>
          </div>
          <div>
            <span className="text-neutral-500">Klien:</span> {state.project.client}
          </div>
          <div>
            <span className="text-neutral-500">Tanggal:</span> {formatDateShort(state.project.date)}
          </div>
          <div>
            <span className="text-neutral-500">Referensi IKK:</span> {activeIkk.region} (×
            {activeIkk.ikk.toFixed(2)})
          </div>
        </div>
      </div>

      {mode === 'rab' ? (
        <>
          <table className="w-full border-collapse text-[10px]">
            <thead>
              <tr className="border-y border-black bg-neutral-100">
                <th className="py-1.5 px-2 text-left w-20">Kode</th>
                <th className="py-1.5 px-2 text-left">Uraian Pekerjaan</th>
                <th className="py-1.5 px-2 text-center w-12">Sat.</th>
                <th className="py-1.5 px-2 text-right w-16">Vol.</th>
                <th className="py-1.5 px-2 text-right w-24">Harga Satuan</th>
                <th className="py-1.5 px-2 text-right w-28">Jumlah Harga</th>
              </tr>
            </thead>
            <tbody>
              {groupedRab.map(([division, lines]) => {
                const sub = lines.reduce(
                  (s, l) => s + l.volume * (rabTotals.hspMap.get(l.ahspCode) ?? 0),
                  0
                );
                return (
                  <React.Fragment key={division}>
                    <tr className="bg-neutral-50 border-y border-neutral-300 font-bold">
                      <td colSpan={5} className="py-1 px-2">
                        {division}
                      </td>
                      <td className="py-1 px-2 text-right tabular-nums">
                        {formatRupiah(sub)}
                      </td>
                    </tr>
                    {lines.map((l) => {
                      const hsp = rabTotals.hspMap.get(l.ahspCode) ?? 0;
                      return (
                        <tr key={l.id} className="border-b border-neutral-200">
                          <td className="py-1 px-2 font-mono text-[9px] text-neutral-600">
                            {l.ahspCode}
                          </td>
                          <td className="py-1 px-2">{l.description}</td>
                          <td className="py-1 px-2 text-center">{l.unit}</td>
                          <td className="py-1 px-2 text-right tabular-nums">
                            {formatNumber(l.volume, 2)}
                          </td>
                          <td className="py-1 px-2 text-right tabular-nums">
                            {formatRupiah(hsp)}
                          </td>
                          <td className="py-1 px-2 text-right tabular-nums">
                            {formatRupiah(l.volume * hsp)}
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>

          <div className="mt-4 ml-auto w-72 border border-black p-2.5 text-[10px] space-y-1">
            <div className="flex justify-between">
              <span>Jumlah Biaya Fisik</span>
              <span className="tabular-nums font-medium">{formatRupiah(rabTotals.directCost)}</span>
            </div>
            <div className="flex justify-between">
              <span>Jasa / Overhead ({state.project.overheadPercent}%)</span>
              <span className="tabular-nums">{formatRupiah(rabTotals.overheadAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span>PPN ({state.project.ppnPercent}%)</span>
              <span className="tabular-nums">{formatRupiah(rabTotals.ppnAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-black pt-1 font-bold text-[11px]">
              <span>GRAND TOTAL RAB</span>
              <span className="tabular-nums">{formatRupiah(rabTotals.grandTotal)}</span>
            </div>
          </div>
        </>
      ) : (
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr className="border-y border-black bg-neutral-100">
              <th className="py-1.5 px-2 text-left w-16">Kode</th>
              <th className="py-1.5 px-2 text-left">Nama Material</th>
              <th className="py-1.5 px-2 text-right w-20">Qty</th>
              <th className="py-1.5 px-2 text-center w-12">Sat.</th>
              <th className="py-1.5 px-2 text-left">Estimasi Kemasan</th>
              <th className="py-1.5 px-2 text-right w-24">Estimasi Biaya</th>
            </tr>
          </thead>
          <tbody>
            {materialRows.map((r) => (
              <tr key={r.priceItemId} className="border-b border-neutral-200">
                <td className="py-1 px-2 font-mono text-[9px]">{r.code}</td>
                <td className="py-1 px-2">{r.name}</td>
                <td className="py-1 px-2 text-right tabular-nums">{formatNumber(r.totalQty, 2)}</td>
                <td className="py-1 px-2 text-center">{r.unit}</td>
                <td className="py-1 px-2 text-neutral-700">{r.packNote}</td>
                <td className="py-1 px-2 text-right tabular-nums">{formatRupiah(r.totalCost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="mt-10 grid grid-cols-2 gap-12 text-center text-[10px]">
        <div>
          <div className="mb-14">Menyetujui, Pemilik Proyek</div>
          <div className="font-semibold underline">{state.project.client}</div>
        </div>
        <div>
          <div className="mb-14">Dibuat oleh, Arsitek / Estimator</div>
          <div className="font-semibold underline">Tim Perencana & RAB</div>
        </div>
      </div>
    </div>
  );
};
