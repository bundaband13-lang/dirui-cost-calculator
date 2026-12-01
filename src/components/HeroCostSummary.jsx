import React from "react";
import { Calculator, PackageCheck } from "lucide-react";

const formatIDR = (val) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);

export default function HeroCostSummary({
  typeModelName,
  instrumentName,
  selectedMode,
  bmhpEnabled,
  onToggleBmhpMaster,
  summary,
}) {
  const breakdownItems = [
    { label: "Direct Reagent", value: summary.directPerSample },
    { label: "StartUp & ShutDown", value: summary.startupShutdownPerSample },
    { label: "QC (0–3 Level)", value: summary.qcPerSample },
    { label: "Maintenance", value: summary.maintPerSample },
    { label: "Kalibrasi Tahunan", value: summary.calibrationPerSample },
    { label: "Repeat Adjustment", value: summary.repeatAdjustmentPerSample },
    ...(bmhpEnabled
      ? [{ label: "Consumable / BMHP", value: summary.bmhpPerSample }]
      : []),
  ];

  return (
    <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-red-900 via-red-800 to-rose-700 p-6 text-white shadow-lg">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-red-50">
            <Calculator className="h-3.5 w-3.5" />
            <span>
              {typeModelName} • {instrumentName} • {selectedMode}
            </span>
          </div>

          <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-red-100">
            Final Cost per 1 Sample Pasien ({summary.samplesPerDay} Pasien / Hari)
          </p>

          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <span className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              {formatIDR(summary.finalCostPerSample)}
            </span>
            <span className="text-sm font-medium text-red-100">
              / sampel ({bmhpEnabled ? "Termasuk BMHP Opsional" : "Tanpa BMHP"})
            </span>
          </div>

          <div className="mt-2 flex flex-wrap gap-4 text-xs text-red-100">
            <span>Tanpa BMHP: {formatIDR(summary.costWithoutBmhp)}</span>
            <span>•</span>
            <span>Dengan BMHP: {formatIDR(summary.costWithoutBmhp + summary.bmhpPerSample)}</span>
          </div>
        </div>

        <div className="flex flex-col items-start gap-2 rounded-xl border border-white/20 bg-black/15 p-4 lg:items-end">
          <div className="flex items-center gap-2 text-xs font-semibold text-red-50">
            <PackageCheck className="h-4 w-4 text-amber-300" />
            <span>Consumable Part / BMHP (Opsional)</span>
          </div>
          <button
            type="button"
            onClick={onToggleBmhpMaster}
            className={`mt-1 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              bmhpEnabled
                ? "bg-white text-red-900 hover:bg-red-50"
                : "bg-red-950/60 text-red-100 ring-1 ring-white/30 hover:bg-red-950"
            }`}
          >
            Status BMHP: {bmhpEnabled ? "AKTIF (Diikutkan)" : "NONAKTIF (Opsional)"}
          </button>
          <span className="text-[11px] text-red-100/90">
            Estimasi volume tahunan: {summary.annualPatients.toLocaleString("id-ID")} sampel/tahun
          </span>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5 border-t border-white/15 pt-4 sm:grid-cols-3 lg:grid-cols-7">
        {breakdownItems.map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-white/10 px-3 py-2.5 backdrop-blur-xs"
          >
            <p className="text-[11px] font-medium text-red-100">{item.label}</p>
            <p className="mt-0.5 text-sm font-bold text-white">{formatIDR(item.value)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}