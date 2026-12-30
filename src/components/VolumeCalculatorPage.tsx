import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  Lock,
  Plus,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { VolumeStatus } from '../types/rab';
import { formatDateTime, formatNumber } from '../utils/format';

type CalcTab = 'pondasi' | 'dinding' | 'lantai' | 'pembesian';

const BAR_WEIGHT_KG_PER_M: Record<number, number> = {
  6: 0.222,
  8: 0.395,
  10: 0.617,
  12: 0.888,
  13: 1.042,
  16: 1.578,
};

export const VolumeCalculatorPage: React.FC = () => {
  const {
    state,
    addVolumeItem,
    updateVolumeItem,
    deleteVolumeItem,
    jumpToPdfPage,
  } = useApp();

  const [calcTab, setCalcTab] = useState<CalcTab>('pondasi');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'Manual' | 'PDF'>('ALL');
  const [label, setLabel] = useState('');
  const [status, setStatus] = useState<VolumeStatus>('Terkunci');

  // Pondasi inputs
  const [pTop, setPTop] = useState(0.3);
  const [pBot, setPBot] = useState(0.6);
  const [pHeight, setPHeight] = useState(0.9);
  const [pLength, setPLength] = useState(40);

  // Dinding inputs
  const [dLength, setDLength] = useState(30);
  const [dHeight, setDHeight] = useState(3.2);
  const [dOpening, setDOpening] = useState(12);

  // Lantai inputs
  const [lLength, setLLength] = useState(6);
  const [lWidth, setLWidth] = useState(4);
  const [lCount, setLCount] = useState(1);
  const [lWaste, setLWaste] = useState(5);

  // Pembesian Sloof/Kolom inputs
  const [bLength, setBLength] = useState(40);
  const [bWidthCm, setBWidthCm] = useState(15);
  const [bHeightCm, setBHeightCm] = useState(20);
  const [bMainCount, setBMainCount] = useState(4);
  const [bMainDia, setBMainDia] = useState(10);
  const [bStirDia, setBStirDia] = useState(8);
  const [bStirSpacingCm, setBStirSpacingCm] = useState(15);

  const computed = useMemo(() => {
    if (calcTab === 'pondasi') {
      const vol = ((pTop + pBot) / 2) * pHeight * pLength;
      return {
        value: Number(vol.toFixed(2)),
        unit: 'm3',
        category: 'Tanah & Pondasi',
        ahspCode: 'A.3.2.1.2',
        defaultLabel: `Pondasi Batu Belah (${pLength} m)`,
        detail: `((${pTop} + ${pBot}) / 2) × ${pHeight} × ${pLength} = ${vol.toFixed(2)} m³`,
      };
    }
    if (calcTab === 'dinding') {
      const net = Math.max(0, dLength * dHeight - dOpening);
      return {
        value: Number(net.toFixed(2)),
        unit: 'm2',
        category: 'Dinding & Plesteran',
        ahspCode: 'A.4.4.1.10',
        defaultLabel: `Dinding Bata Ringan Netto (${dLength} m)`,
        detail: `(${dLength} × ${dHeight}) − ${dOpening} bukaan = ${net.toFixed(2)} m² (plesteran 2 sisi: ${(net * 2).toFixed(2)} m²)`,
      };
    }
    if (calcTab === 'lantai') {
      const base = lLength * lWidth * lCount;
      const total = base * (1 + lWaste / 100);
      return {
        value: Number(total.toFixed(2)),
        unit: 'm2',
        category: 'Lantai & Keramik',
        ahspCode: 'A.4.4.3.35',
        defaultLabel: `Keramik Lantai (${lLength}×${lWidth} m)`,
        detail: `${lLength} × ${lWidth} × ${lCount} ruang × (1 + ${lWaste}%) = ${total.toFixed(2)} m²`,
      };
    }
    // Pembesian
    const mainWeight = bMainCount * bLength * (BAR_WEIGHT_KG_PER_M[bMainDia] ?? 0.617);
    const stirCount = Math.ceil((bLength * 100) / Math.max(5, bStirSpacingCm)) + 1;
    const coverCm = 2.5;
    const stirPerimeterM =
      (2 * Math.max(5, bWidthCm - 2 * coverCm) + 2 * Math.max(5, bHeightCm - 2 * coverCm) + 10) /
      100;
    const stirWeight = stirCount * stirPerimeterM * (BAR_WEIGHT_KG_PER_M[bStirDia] ?? 0.395);
    const totalKg = mainWeight + stirWeight;
    return {
      value: Number(totalKg.toFixed(2)),
      unit: 'kg',
      category: 'Struktur Beton',
      ahspCode: 'A.4.1.1.17',
      defaultLabel: `Pembesian Sloof ${bWidthCm}×${bHeightCm} (${bLength} m)`,
      detail: `${bMainCount}Ø${bMainDia} (${mainWeight.toFixed(1)} kg) + ${stirCount} sengkang Ø${bStirDia}-${bStirSpacingCm} (${stirWeight.toFixed(1)} kg)`,
    };
  }, [
    calcTab,
    pTop, pBot, pHeight, pLength,
    dLength, dHeight, dOpening,
    lLength, lWidth, lCount, lWaste,
    bLength, bWidthCm, bHeightCm, bMainCount, bMainDia, bStirDia, bStirSpacingCm,
  ]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    addVolumeItem({
      label: label.trim() || computed.defaultLabel,
      category: computed.category,
      unit: computed.unit,
      volume: computed.value,
      source: 'Manual',
      status,
      ahspCode: computed.ahspCode,
      formulaDetail: computed.detail,
    });
    setLabel('');
  };

  const filteredVolumes = state.volumeItems.filter((v) =>
    sourceFilter === 'ALL' ? true : v.source === sourceFilter
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
          Kalkulator Volume (Hitung Volume)
        </h1>
        <p className="mt-1 text-xs text-zinc-400">
          Hitung volume dimensi nyata atau tinjau hasil pengukuran dari PDF Takeoff. Perubahan volume otomatis menandai baris RAB terkait sebagai <strong>BERUBAH</strong>.
        </p>
      </div>

      {/* Calculator Card */}
      <form
        onSubmit={handleSave}
        className="rounded-lg border border-zinc-800/90 bg-[#111114] p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-md border border-zinc-800 bg-zinc-950 p-0.5 text-xs">
            {(
              [
                { id: 'pondasi', label: 'Pondasi' },
                { id: 'dinding', label: 'Dinding / Plester' },
                { id: 'lantai', label: 'Lantai / Keramik' },
                { id: 'pembesian', label: 'Pembesian Sloof/Kolom' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setCalcTab(t.id)}
                className={`rounded px-3 py-1.5 font-medium transition-colors ${
                  calcTab === t.id
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-zinc-500">Hasil Kalkulasi</div>
            <div className="text-lg font-semibold tabular-nums text-zinc-50">
              {formatNumber(computed.value, 2)} {computed.unit}
            </div>
          </div>
        </div>

        {/* Inputs by tab */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {calcTab === 'pondasi' && (
            <>
              <NumberInput label="Lebar Atas (m)" value={pTop} onChange={setPTop} step={0.05} />
              <NumberInput label="Lebar Bawah (m)" value={pBot} onChange={setPBot} step={0.05} />
              <NumberInput label="Tinggi (m)" value={pHeight} onChange={setPHeight} step={0.05} />
              <NumberInput label="Panjang Total (m)" value={pLength} onChange={setPLength} step={0.5} />
            </>
          )}

          {calcTab === 'dinding' && (
            <>
              <NumberInput label="Panjang Dinding (m)" value={dLength} onChange={setDLength} step={0.5} />
              <NumberInput label="Tinggi Dinding (m)" value={dHeight} onChange={setDHeight} step={0.1} />
              <NumberInput label="Pengurangan Bukaan (m²)" value={dOpening} onChange={setDOpening} step={0.5} />
            </>
          )}

          {calcTab === 'lantai' && (
            <>
              <NumberInput label="Panjang (m)" value={lLength} onChange={setLLength} step={0.1} />
              <NumberInput label="Lebar (m)" value={lWidth} onChange={setLWidth} step={0.1} />
              <NumberInput label="Jumlah Ruang" value={lCount} onChange={setLCount} step={1} />
              <NumberInput label="Cadangan Potong (%)" value={lWaste} onChange={setLWaste} step={1} />
            </>
          )}

          {calcTab === 'pembesian' && (
            <>
              <NumberInput label="Panjang Total (m)" value={bLength} onChange={setBLength} step={0.5} />
              <NumberInput label="Lebar Penampang (cm)" value={bWidthCm} onChange={setBWidthCm} step={1} />
              <NumberInput label="Tinggi Penampang (cm)" value={bHeightCm} onChange={setBHeightCm} step={1} />
              <NumberInput label="Jumlah Besi Utama" value={bMainCount} onChange={setBMainCount} step={1} />
              <SelectDia label="Diameter Besi Utama" value={bMainDia} onChange={setBMainDia} />
              <SelectDia label="Diameter Sengkang" value={bStirDia} onChange={setBStirDia} />
              <NumberInput label="Jarak Sengkang (cm)" value={bStirSpacingCm} onChange={setBStirSpacingCm} step={1} />
            </>
          )}
        </div>

        <div className="rounded border border-zinc-800 bg-zinc-950/70 px-3 py-2 font-mono text-[11px] text-zinc-400">
          {computed.detail}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <input
            type="text"
            placeholder={`Label (default: ${computed.defaultLabel})`}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="min-w-[240px] flex-1 rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 outline-none focus:border-zinc-500"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as VolumeStatus)}
            className="rounded-md border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-zinc-200"
          >
            <option value="Terkunci">Terkunci</option>
            <option value="Draft">Draft</option>
          </select>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-md bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Simpan Volume
          </button>
        </div>
      </form>

      {/* Saved Volume List */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-zinc-100">
            Daftar Volume Tersimpan ({filteredVolumes.length})
          </h2>
          <div className="flex rounded-md border border-zinc-800 bg-[#111114] p-0.5 text-[11px]">
            {(['ALL', 'Manual', 'PDF'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSourceFilter(s)}
                className={`rounded px-2.5 py-1 font-medium ${
                  sourceFilter === s
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-200'
                }`}
              >
                {s === 'ALL' ? 'Semua Sumber' : s}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-zinc-800/90 bg-[#111114]">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 bg-zinc-900/50 text-[11px] uppercase tracking-wider text-zinc-500">
                <th className="px-3 py-2.5 font-medium">Label & Keterangan</th>
                <th className="px-3 py-2.5 font-medium">Kategori</th>
                <th className="px-3 py-2.5 font-medium">Sumber</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 text-right font-medium">Nilai Volume</th>
                <th className="px-3 py-2.5 font-medium">Sat.</th>
                <th className="px-3 py-2.5 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60">
              {filteredVolumes.map((v) => (
                <tr key={v.id} className="hover:bg-zinc-900/40">
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-zinc-100">{v.label}</div>
                    <div className="text-[11px] text-zinc-500">
                      {v.formulaDetail ?? formatDateTime(v.updatedAt)}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-zinc-400">{v.category}</td>
                  <td className="px-3 py-2.5">
                    {v.source === 'PDF' && v.pdfPageNumber ? (
                      <button
                        type="button"
                        onClick={() => jumpToPdfPage(v.pdfPageNumber!)}
                        className="inline-flex items-center gap-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-zinc-200 hover:border-zinc-500"
                      >
                        PDF Hal. {v.pdfPageNumber}
                        <ExternalLink className="h-2.5 w-2.5" />
                      </button>
                    ) : (
                      <span className="rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-400">
                        Manual
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateVolumeItem(v.id, {
                          status: v.status === 'Terkunci' ? 'Draft' : 'Terkunci',
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${
                        v.status === 'Terkunci'
                          ? 'bg-zinc-200 text-zinc-950'
                          : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      {v.status === 'Terkunci' ? (
                        <Lock className="h-2.5 w-2.5" />
                      ) : (
                        <Unlock className="h-2.5 w-2.5" />
                      )}
                      {v.status}
                    </button>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={v.volume}
                      onChange={(e) =>
                        updateVolumeItem(v.id, {
                          volume: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-24 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-right text-xs font-semibold tabular-nums text-zinc-100 outline-none hover:border-zinc-800 focus:border-zinc-500 focus:bg-zinc-950"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-zinc-400">{v.unit}</td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => deleteVolumeItem(v.id)}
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
      </div>
    </div>
  );
};

const NumberInput: React.FC<{
  label: string;
  value: number;
  onChange: (val: number) => void;
  step?: number;
}> = ({ label, value, onChange, step = 1 }) => (
  <div>
    <label className="mb-1 block text-[11px] text-zinc-400">{label}</label>
    <input
      type="number"
      step={step}
      min={0}
      value={value}
      onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
      className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm tabular-nums text-zinc-100 outline-none focus:border-zinc-500"
    />
  </div>
);

const SelectDia: React.FC<{
  label: string;
  value: number;
  onChange: (val: number) => void;
}> = ({ label, value, onChange }) => (
  <div>
    <label className="mb-1 block text-[11px] text-zinc-400">{label}</label>
    <select
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full rounded-md border border-zinc-800 bg-zinc-950 px-3 py-1.5 text-sm tabular-nums text-zinc-100 outline-none focus:border-zinc-500"
    >
      {[6, 8, 10, 12, 13, 16].map((d) => (
        <option key={d} value={d}>
          Ø{d} mm ({BAR_WEIGHT_KG_PER_M[d]} kg/m)
        </option>
      ))}
    </select>
  </div>
);
