import React, { useMemo } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { calculateSCurveData } from '../utils/calculations';
import { formatPercent, formatRupiah } from '../utils/format';

export const SCurvePage: React.FC = () => {
  const { state, rabTotals, updateScheduleItem } = useApp();

  const { rows, maxWeek, divisionWeights } = useMemo(
    () => calculateSCurveData(rabTotals.divisions, state.scheduleItems),
    [rabTotals.divisions, state.scheduleItems]
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Kurva-S Otomatis & Jadwal Pelaksanaan
          </h1>
          <p className="mt-1 text-xs text-zinc-400">
            Atur minggu mulai dan durasi setiap divisi pekerjaan. Grafik bobot mingguan dan kumulatif (0%–100%) diperbarui seketika.
          </p>
        </div>
        <div className="rounded-md border border-zinc-800 bg-[#111114] px-3 py-1.5 text-xs tabular-nums text-zinc-300">
          Total Durasi: <strong className="text-zinc-50">{maxWeek} Minggu</strong>
        </div>
      </div>

      {/* Recharts S-Curve */}
      <div className="rounded-lg border border-zinc-800/90 bg-[#111114] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              Grafik Bobot Mingguan & Kurva Kumulatif
            </h2>
            <p className="text-[11px] text-zinc-500">
              Batang: rencana progres per minggu (%) · Garis: progres kumulatif (%)
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rounded-sm bg-zinc-600" />
              Mingguan (%)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-0.5 w-4 bg-zinc-100" />
              Kumulatif (%)
            </span>
          </div>
        </div>

        <div className="h-[340px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
              <XAxis
                dataKey="week"
                stroke="#71717a"
                fontSize={11}
                tickLine={false}
                axisLine={{ stroke: '#27272a' }}
              />
              <YAxis
                yAxisId="left"
                stroke="#71717a"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 100]}
                stroke="#71717a"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#111114',
                  borderColor: '#3f3f46',
                  borderRadius: 6,
                  fontSize: 12,
                  color: '#f4f4f5',
                }}
                formatter={(value, name) => [
                  `${Number(value ?? 0).toFixed(2)}%`,
                  name === 'weekly' ? 'Bobot Mingguan' : 'Kumulatif',
                ]}
              />
              <Bar
                yAxisId="left"
                dataKey="weekly"
                fill="#52525b"
                radius={[3, 3, 0, 0]}
                maxBarSize={36}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cumulative"
                stroke="#f4f4f5"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#f4f4f5', stroke: '#09090b', strokeWidth: 1.5 }}
                activeDot={{ r: 5 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Interactive Schedule Table with Mini Gantt */}
      <div className="overflow-x-auto rounded-lg border border-zinc-800/90 bg-[#111114]">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-800 bg-zinc-900/50 text-[11px] uppercase tracking-wider text-zinc-500">
              <th className="px-3 py-2.5 font-medium">Divisi Pekerjaan</th>
              <th className="px-3 py-2.5 text-right font-medium">Subtotal</th>
              <th className="px-3 py-2.5 text-right font-medium">Bobot</th>
              <th className="px-3 py-2.5 text-center font-medium w-28">Minggu Mulai</th>
              <th className="px-3 py-2.5 text-center font-medium w-28">Durasi (Mgg)</th>
              <th className="px-3 py-2.5 font-medium w-60">Timeline ({maxWeek} Mgg)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/60">
            {divisionWeights.map((dw) => {
              const leftPct = ((dw.startWeek - 1) / maxWeek) * 100;
              const widthPct = (dw.durationWeeks / maxWeek) * 100;
              return (
                <tr key={dw.division} className="hover:bg-zinc-900/40">
                  <td className="px-3 py-2.5 font-medium text-zinc-100">{dw.division}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-zinc-300">
                    {formatRupiah(dw.subtotal)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium tabular-nums text-zinc-200">
                    {formatPercent(dw.weightPercent, 2)}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <input
                      type="number"
                      min={1}
                      max={52}
                      value={dw.startWeek}
                      onChange={(e) =>
                        updateScheduleItem(dw.division, {
                          startWeek: Math.max(1, Math.min(52, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-16 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-center text-xs tabular-nums text-zinc-100 outline-none focus:border-zinc-500"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <input
                      type="number"
                      min={1}
                      max={52}
                      value={dw.durationWeeks}
                      onChange={(e) =>
                        updateScheduleItem(dw.division, {
                          durationWeeks: Math.max(1, Math.min(52, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-16 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-center text-xs tabular-nums text-zinc-100 outline-none focus:border-zinc-500"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="relative h-3 w-full overflow-hidden rounded bg-zinc-900">
                      <div
                        className="absolute top-0 bottom-0 rounded bg-zinc-200 transition-all duration-200"
                        style={{
                          left: `${leftPct}%`,
                          width: `${Math.max(3, widthPct)}%`,
                        }}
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
  );
};
