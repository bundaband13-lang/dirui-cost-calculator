import React from "react";
import { Plus, Trash2 } from "lucide-react";

const formatIDR = (val) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(val) ? val : 0);

export default function BmhpOptionalTab({
  bmhpConfig,
  onToggleMaster,
  onToggleItem,
  onUpdateItem,
  onAddItem,
  onRemoveItem,
}) {
  const items = bmhpConfig.items || [];

  return (
    <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-bold text-red-950">
            Consumable Part / BMHP (Opsional)
          </h3>
          <p className="mt-1 text-xs text-slate-600">
            Gunakan menu ini untuk barang habis pakai per sampel maupun{" "}
            <em>consumable</em> berumur pakai seperti <strong>Halogen Lamp</strong> (mis. 2.000 jam /
            3 bulan) atau <strong>Cuvette</strong> (mis. 12–24 bulan). Jika dimatikan, biaya BMHP
            tidak memengaruhi <strong>Final Cost per Sample Pasien</strong>.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMaster}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold ${
              bmhpConfig.enabled
                ? "bg-red-700 text-white hover:bg-red-800"
                : "bg-slate-200 text-slate-700 hover:bg-slate-300"
            }`}
          >
            {bmhpConfig.enabled ? "BMHP Aktif" : "BMHP Nonaktif"}
          </button>

          <button
            type="button"
            onClick={onAddItem}
            className="inline-flex items-center gap-1 rounded-lg border border-red-700 bg-red-50 px-3 py-2 text-xs font-bold text-red-800 hover:bg-red-100"
          >
            <Plus className="h-3.5 w-3.5" /> Tambah BMHP
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[920px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-red-100 bg-red-50/70 text-red-950">
              <th className="p-2.5 font-bold">Aktif</th>
              <th className="p-2.5 font-bold">Nama Consumable / BMHP</th>
              <th className="p-2.5 font-bold">Mode Alokasi</th>
              <th className="p-2.5 font-bold">Harga Paket (Rp)</th>
              <th className="p-2.5 font-bold">Parameter Pemakaian</th>
              <th className="p-2.5 font-bold">Qty / Siklus</th>
              <th className="p-2.5 text-center font-bold">Hapus</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => {
              const mode = item.allocationMode || "per_sample";
              return (
                <tr key={item.id} className="hover:bg-red-50/20">
                  <td className="p-2.5">
                    <input
                      type="checkbox"
                      checked={item.enabled !== false}
                      onChange={() => onToggleItem(item.id)}
                      className="h-4 w-4 accent-red-700"
                    />
                  </td>

                  <td className="p-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => onUpdateItem(item.id, "name", e.target.value)}
                      className="w-44 rounded-md border border-slate-200 px-2 py-1.5 text-xs font-medium"
                    />
                  </td>

                  <td className="p-2">
                    <select
                      value={mode}
                      onChange={(e) => {
                        const nextMode = e.target.value;
                        onUpdateItem(item.id, "allocationMode", nextMode);
                        if (nextMode === "periodic_months" && !item.intervalMonths) {
                          onUpdateItem(item.id, "intervalMonths", 3);
                        }
                        if (nextMode === "operating_hours") {
                          if (!item.lifespanHours) onUpdateItem(item.id, "lifespanHours", 2000);
                          if (!item.hoursPerDay) onUpdateItem(item.id, "hoursPerDay", 8);
                        }
                      }}
                      className="w-36 rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium"
                    >
                      <option value="per_sample">Per Sampel</option>
                      <option value="periodic_months">Periodik (Bulan)</option>
                      <option value="operating_hours">Jam Kerja (Jam)</option>
                    </select>
                  </td>

                  <td className="p-2">
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={item.packPrice}
                      onChange={(e) => onUpdateItem(item.id, "packPrice", Number(e.target.value))}
                      className="w-28 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                    />
                  </td>

                  <td className="p-2">
                    {mode === "per_sample" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="number"
                          min="1"
                          step="any"
                          title="Isi Kemasan"
                          value={item.packSize ?? 100}
                          onChange={(e) =>
                            onUpdateItem(item.id, "packSize", Number(e.target.value))
                          }
                          className="w-16 rounded-md border border-slate-200 px-1.5 py-1 text-xs"
                        />
                        <select
                          value={item.unit || "test"}
                          onChange={(e) => onUpdateItem(item.id, "unit", e.target.value)}
                          className="w-16 rounded-md border border-slate-200 bg-white px-1 py-1 text-xs"
                        >
                          <option value="test">test</option>
                          <option value="pcs">pcs</option>
                          <option value="mL">mL</option>
                          <option value="L">L</option>
                        </select>
                        <input
                          type="number"
                          min="1"
                          max="100"
                          step="0.5"
                          title="Yield (%)"
                          value={item.yieldPct ?? 100}
                          onChange={(e) =>
                            onUpdateItem(item.id, "yieldPct", Number(e.target.value))
                          }
                          className="w-16 rounded-md border border-slate-200 px-1.5 py-1 text-xs"
                        />
                        <span className="text-[11px] text-slate-400">
                          ({formatIDR(item.packPrice)})
                        </span>
                      </div>
                    )}

                    {mode === "periodic_months" && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">Tiap</span>
                        <input
                          type="number"
                          min="1"
                          max="60"
                          step="1"
                          value={item.intervalMonths ?? 3}
                          onChange={(e) =>
                            onUpdateItem(item.id, "intervalMonths", Number(e.target.value))
                          }
                          className="w-16 rounded-md border border-slate-200 px-2 py-1 text-xs"
                        />
                        <span className="text-[11px] text-slate-600">bulan</span>
                      </div>
                    )}

                    {mode === "operating_hours" && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="number"
                          min="1"
                          step="50"
                          title="Umur Komponen (Jam)"
                          value={item.lifespanHours ?? 2000}
                          onChange={(e) =>
                            onUpdateItem(item.id, "lifespanHours", Number(e.target.value))
                          }
                          className="w-20 rounded-md border border-slate-200 px-1.5 py-1 text-xs"
                        />
                        <span className="text-[11px] text-slate-500">jam /</span>
                        <input
                          type="number"
                          min="0.5"
                          max="24"
                          step="0.5"
                          title="Jam Nyala Alat per Hari"
                          value={item.hoursPerDay ?? 8}
                          onChange={(e) =>
                            onUpdateItem(item.id, "hoursPerDay", Number(e.target.value))
                          }
                          className="w-16 rounded-md border border-slate-200 px-1.5 py-1 text-xs"
                        />
                        <span className="text-[11px] text-slate-600">jam/hr</span>
                      </div>
                    )}
                  </td>

                  <td className="p-2">
                    {mode === "per_sample" ? (
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.qtyPerSample ?? 1}
                        onChange={(e) =>
                          onUpdateItem(item.id, "qtyPerSample", Number(e.target.value))
                        }
                        className="w-20 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    ) : (
                      <input
                        type="number"
                        min="0.1"
                        step="any"
                        value={item.qtyPerCycle ?? 1}
                        onChange={(e) =>
                          onUpdateItem(item.id, "qtyPerCycle", Number(e.target.value))
                        }
                        className="w-20 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    )}
                  </td>

                  <td className="p-2 text-center">
                    <button
                      type="button"
                      onClick={() => onRemoveItem(item.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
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
}
