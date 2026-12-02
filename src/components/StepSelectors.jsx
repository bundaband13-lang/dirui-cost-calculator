import React, { useState } from "react";
import { Plus, Sliders, Users } from "lucide-react";

export default function StepSelectors({
  typeModels,
  selectedTypeModelId,
  onSelectTypeModel,
  onAddTypeModel,
  instruments,
  selectedInstrumentId,
  onSelectInstrument,
  onAddInstrument,
  modes,
  selectedMode,
  onSelectMode,
  onAddMode,
  volumeConfig,
  onChangeVolumeConfig,
  repeatRatePct,
  onChangeRepeatRate,
}) {
  const [newTypeName, setNewTypeName] = useState("");
  const [showAddType, setShowAddType] = useState(false);

  const [newInstName, setNewInstName] = useState("");
  const [showAddInst, setShowAddInst] = useState(false);

  const [newModeName, setNewModeName] = useState("");
  const [showAddMode, setShowAddMode] = useState(false);

  const filteredInstruments = instruments.filter(
    (item) => item.typeModelId === selectedTypeModelId
  );

  const handleAddType = (e) => {
    e.preventDefault();
    if (!newTypeName.trim()) return;
    onAddTypeModel(newTypeName.trim());
    setNewTypeName("");
    setShowAddType(false);
  };

  const handleAddInst = (e) => {
    e.preventDefault();
    if (!newInstName.trim()) return;
    onAddInstrument(newInstName.trim());
    setNewInstName("");
    setShowAddInst(false);
  };

  const handleAddMode = (e) => {
    e.preventDefault();
    if (!newModeName.trim()) return;
    onAddMode(newModeName.trim());
    setNewModeName("");
    setShowAddMode(false);
  };

  return (
    <section className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2 text-red-900">
        <Sliders className="h-5 w-5 text-red-700" />
        <h2 className="text-base font-bold tracking-tight">
          Tahapan Pemilihan Alat, Mode/Parameter &amp; Volume Pasien
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Step 1: Type Model Alat */}
        <div className="rounded-xl border border-red-100 bg-red-50/40 p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-red-900">
              1. Type Model Alat
            </label>
            <button
              type="button"
              onClick={() => setShowAddType((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md bg-red-700 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-red-800"
            >
              <Plus className="h-3 w-3" /> Add Type
            </button>
          </div>
          <select
            value={selectedTypeModelId}
            onChange={(e) => onSelectTypeModel(e.target.value)}
            className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-red-600 focus:outline-none"
          >
            {typeModels.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>

          {showAddType && (
            <form onSubmit={handleAddType} className="mt-2 flex gap-1.5">
              <input
                type="text"
                placeholder="Contoh: Blood Gas / POCT"
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                className="w-full rounded-lg border border-red-300 bg-white px-2.5 py-1.5 text-xs focus:border-red-600 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-red-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-900"
              >
                Simpan
              </button>
            </form>
          )}
        </div>

        {/* Step 2: Instrument Type */}
        <div className="rounded-xl border border-red-100 bg-red-50/40 p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-red-900">
              2. Instrument Type
            </label>
            <button
              type="button"
              onClick={() => setShowAddInst((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md bg-red-700 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-red-800"
            >
              <Plus className="h-3 w-3" /> Add Alat
            </button>
          </div>
          <select
            value={selectedInstrumentId}
            onChange={(e) => onSelectInstrument(e.target.value)}
            className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-red-600 focus:outline-none"
          >
            {filteredInstruments.length === 0 ? (
              <option value="">-- Tambah instrument baru --</option>
            ) : (
              filteredInstruments.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.name}
                </option>
              ))
            )}
          </select>

          {showAddInst && (
            <form onSubmit={handleAddInst} className="mt-2 flex gap-1.5">
              <input
                type="text"
                placeholder="Contoh: BF-6000 / CS-680"
                value={newInstName}
                onChange={(e) => setNewInstName(e.target.value)}
                className="w-full rounded-lg border border-red-300 bg-white px-2.5 py-1.5 text-xs focus:border-red-600 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-red-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-900"
              >
                Simpan
              </button>
            </form>
          )}
        </div>

        {/* Step 3: Mode / Parameter */}
        <div className="rounded-xl border border-red-100 bg-red-50/40 p-3.5">
          <div className="mb-1.5 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-red-900">
              3. Mode / Parameter
            </label>
            <button
              type="button"
              onClick={() => setShowAddMode((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-md bg-red-700 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-red-800"
            >
              <Plus className="h-3 w-3" /> Add Mode
            </button>
          </div>
          <select
            value={selectedMode}
            onChange={(e) => onSelectMode(e.target.value)}
            className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-medium text-slate-800 focus:border-red-600 focus:outline-none"
          >
            {(modes || ["Standard Mode"]).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {showAddMode && (
            <form onSubmit={handleAddMode} className="mt-2 flex gap-1.5">
              <input
                type="text"
                placeholder="Contoh: CBC+DIFF+RET / HbA1c"
                value={newModeName}
                onChange={(e) => setNewModeName(e.target.value)}
                className="w-full rounded-lg border border-red-300 bg-white px-2.5 py-1.5 text-xs focus:border-red-600 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-red-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-900"
              >
                Simpan
              </button>
            </form>
          )}
        </div>

        {/* Step 4: Pasien / Hari & Hari Kerja Aktif */}
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5">
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-red-900">
            <Users className="h-3.5 w-3.5 text-red-700" />
            4. Sampel Pasien / Hari
          </label>
          <input
            type="number"
            min="1"
            step="1"
            value={volumeConfig.samplesPerDay}
            onChange={(e) =>
              onChangeVolumeConfig({
                ...volumeConfig,
                samplesPerDay: Math.max(Number(e.target.value) || 1, 1),
              })
            }
            className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-base font-bold text-red-900 focus:border-red-700 focus:outline-none"
          />

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div>
              <span className="block text-[11px] font-medium text-red-800">
                Hari Aktif / Tahun
              </span>
              <input
                type="number"
                min="1"
                max="366"
                value={volumeConfig.workDaysPerYear}
                onChange={(e) =>
                  onChangeVolumeConfig({
                    ...volumeConfig,
                    workDaysPerYear: Math.max(Number(e.target.value) || 1, 1),
                  })
                }
                className="mt-0.5 w-full rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
              />
            </div>
            <div>
              <span className="block text-[11px] font-medium text-red-800">
                Repeat Test (%)
              </span>
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={repeatRatePct}
                onChange={(e) => onChangeRepeatRate(Math.max(Number(e.target.value) || 0, 0))}
                className="mt-0.5 w-full rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}