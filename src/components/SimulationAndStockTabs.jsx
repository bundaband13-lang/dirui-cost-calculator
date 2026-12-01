import React, { useState } from "react";

const formatIDR = (val) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);

const formatNum = (val) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 }).format(
    Number.isFinite(val) ? val : 0
  );

export function VolumeSimulationSection({ simulationRows, customMultiple, onChangeCustomMultiple }) {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-bold text-red-950">
              Simulasi Kelipatan Pasien / Hari (10, 30, 50, 100, 150, 200+)
            </h3>
            <p className="text-xs text-slate-600">
              Memperlihatkan perubahan <em>cost per sample</em> ketika jumlah sampel pasien per hari
              meningkat dan biaya tetap/siklus terbagi lebih luas.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label className="font-semibold text-red-900">Kelipatan Tambahan:</label>
            <input
              type="number"
              min="1"
              step="10"
              value={customMultiple}
              onChange={(e) => onChangeCustomMultiple(Math.max(Number(e.target.value) || 250, 1))}
              className="w-24 rounded-lg border border-red-300 px-2.5 py-1.5 font-bold text-red-900"
            />
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          {simulationRows.map((row) => (
            <div
              key={row.samplesPerDay}
              className="rounded-xl border border-red-100 bg-red-50/50 p-3.5"
            >
              <span className="text-xs font-bold text-red-800">
                {row.samplesPerDay} Pasien / Hari
              </span>
              <p className="mt-1 text-base font-extrabold text-slate-900">
                {formatIDR(row.finalCostPerSample)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Tanpa BMHP: {formatIDR(row.costWithoutBmhp)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StockProjectionSection({ stockProjection, bmhpEnabled }) {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-bold text-red-950">
              Proyeksi Kebutuhan Stok Reagen (1 Bulan &amp; 3 Bulan)
            </h3>
            <p className="text-xs text-slate-600">
              Estimasi 1 Bulan = {formatNum(stockProjection.days1Month)} hari kerja aktif • Estimasi
              3 Bulan = {formatNum(stockProjection.days3Months)} hari kerja aktif.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs">
            <span className="rounded-lg bg-red-50 px-3 py-1.5 font-bold text-red-900">
              Est. Stok 1 Bulan: {formatIDR(stockProjection.totalReagentCost1Month)}
            </span>
            <span className="rounded-lg bg-red-100 px-3 py-1.5 font-bold text-red-950">
              Est. Stok 3 Bulan: {formatIDR(stockProjection.totalReagentCost3Months)}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-red-100 bg-red-50/70 text-red-950">
                <th className="p-2.5 font-bold">Nama Reagen</th>
                <th className="p-2.5 font-bold">Vol / Hari</th>
                <th className="p-2.5 font-bold">Vol 1 Bulan</th>
                <th className="p-2.5 font-bold">Order 1 Bulan</th>
                <th className="p-2.5 font-bold">Vol 3 Bulan</th>
                <th className="p-2.5 font-bold">Order 3 Bulan</th>
                <th className="p-2.5 font-bold">Biaya Stok 3 Bulan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stockProjection.reagentStock.map((item) => (
                <tr key={item.id} className="hover:bg-red-50/20">
                  <td className="p-2.5 font-semibold text-slate-800">{item.name}</td>
                  <td className="p-2.5">
                    {formatNum(item.dailyTotalVol)} {item.unit}
                  </td>
                  <td className="p-2.5">
                    {formatNum(item.vol1Month)} {item.unit}
                  </td>
                  <td className="p-2.5 font-bold text-red-900">
                    {item.packs1MonthOrder} pack ({formatNum(item.packs1MonthExact)})
                  </td>
                  <td className="p-2.5">
                    {formatNum(item.vol3Months)} {item.unit}
                  </td>
                  <td className="p-2.5 font-bold text-red-950">
                    {item.packs3MonthsOrder} pack ({formatNum(item.packs3MonthsExact)})
                  </td>
                  <td className="p-2.5 font-semibold text-slate-900">
                    {formatIDR(item.cost3Months)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {bmhpEnabled && stockProjection.bmhpStock.length > 0 && (
        <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
          <h4 className="mb-3 text-sm font-bold text-red-950">
            Proyeksi Kebutuhan Stok Consumable / BMHP (1 Bulan &amp; 3 Bulan)
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-red-100 bg-red-50/70 text-red-950">
                  <th className="p-2.5 font-bold">Item BMHP</th>
                  <th className="p-2.5 font-bold">Kebutuhan 1 Bulan</th>
                  <th className="p-2.5 font-bold">Order 1 Bulan</th>
                  <th className="p-2.5 font-bold">Kebutuhan 3 Bulan</th>
                  <th className="p-2.5 font-bold">Order 3 Bulan</th>
                  <th className="p-2.5 font-bold">Biaya 3 Bulan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {stockProjection.bmhpStock
                  .filter((b) => b.enabled)
                  .map((b) => (
                    <tr key={b.id}>
                      <td className="p-2.5 font-semibold">{b.name}</td>
                      <td className="p-2.5">
                        {formatNum(b.qty1Month)} {b.unit}
                      </td>
                      <td className="p-2.5 font-bold text-red-900">{b.packs1MonthOrder} pack</td>
                      <td className="p-2.5">
                        {formatNum(b.qty3Months)} {b.unit}
                      </td>
                      <td className="p-2.5 font-bold text-red-950">{b.packs3MonthsOrder} pack</td>
                      <td className="p-2.5 font-semibold">{formatIDR(b.cost3Months)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export function CompetitorComparisonSection({
  instrumentName,
  diruiCostPerSample,
  samplesPerDay,
  workDaysPerYear,
  competitorName,
  onChangeCompetitorName,
  competitorCostPerSample,
  onChangeCompetitorCost,
}) {
  const diffPerSample = competitorCostPerSample - diruiCostPerSample;
  const monthlySavings = diffPerSample * samplesPerDay * (workDaysPerYear / 12);
  const annualSavings = diffPerSample * samplesPerDay * workDaysPerYear;

  return (
    <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
      <h3 className="text-base font-bold text-red-950">
        Komparasi Cost per Sample vs Kompetitor
      </h3>
      <p className="mt-1 text-xs text-slate-600">
        Bandingkan biaya per sampel {instrumentName} dengan skenario kompetitor pada volume pasien
        yang sama ({samplesPerDay} pasien/hari).
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-red-200 bg-red-50/60 p-4">
          <span className="text-xs font-semibold text-red-800">Biaya / Sampel ({instrumentName})</span>
          <p className="mt-1 text-2xl font-extrabold text-red-950">
            {formatIDR(diruiCostPerSample)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <label className="block text-xs font-semibold text-slate-700">Nama Kompetitor</label>
          <input
            type="text"
            value={competitorName}
            onChange={(e) => onChangeCompetitorName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
          />
          <label className="mt-2 block text-xs font-semibold text-slate-700">
            Estimasi Biaya / Sampel Kompetitor (Rp)
          </label>
          <input
            type="number"
            min="0"
            step="100"
            value={competitorCostPerSample}
            onChange={(e) => onChangeCompetitorCost(Math.max(Number(e.target.value) || 0, 0))}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold"
          />
        </div>

        <div className="rounded-xl border border-red-200 bg-red-900 p-4 text-white">
          <span className="text-xs font-semibold text-red-100">
            Selisih / Sampel ({competitorName} - {instrumentName})
          </span>
          <p className="mt-1 text-2xl font-extrabold">{formatIDR(diffPerSample)}</p>
          <div className="mt-2 space-y-0.5 text-xs text-red-100">
            <p>Est. Selisih / Bulan: {formatIDR(monthlySavings)}</p>
            <p>Est. Selisih / Tahun: {formatIDR(annualSavings)}</p>
          </div>
        </div>
      </div>
    </div>
  );
}