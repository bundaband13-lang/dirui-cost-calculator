import React, { useMemo, useRef, useState, useEffect, useCallback } from "react";
import { Plus, Trash2, Info, Search, X, Check } from "lucide-react";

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

const CATEGORY_FILTERS = [
  { id: "all", label: "Semua" },
  { id: "chemistry", label: "Chemistry" },
  { id: "hematology", label: "Hematology" },
  { id: "urinalysis", label: "Urinalysis / Strip" },
  { id: "cleaner", label: "Cleaner/Diluent" },
];

function classifyReagentCategory(name = "") {
  const n = String(name).toLowerCase();
  if (/(strip|urine|urinalysis|sediment|sheath|focus)/.test(n)) {
    return "urinalysis";
  }
  if (/(diluent|lyse|cleaner|rinse|probe|wash|hypoclean|detergent|sheath)/.test(n)) {
    return "cleaner";
  }
  if (/(cbc|diff|wbc|rbc|plt|hgb|ret|mcv|mch|bf-)/.test(n)) {
    return "hematology";
  }
  return "chemistry";
}

function toGroupKey(label = "") {
  return (
    String(label || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || `qc_custom_${Date.now()}`
  );
}

function buildDefaultLevelsForGroup(label = "QC") {
  return [
    { id: `${toGroupKey(label)}_l1`, name: `${label} Level 1 (Low)`, packPrice: 450000, packSize: 3, aspirateVol: 0.1 },
    { id: `${toGroupKey(label)}_l2`, name: `${label} Level 2 (Normal)`, packPrice: 450000, packSize: 3, aspirateVol: 0.1 },
    { id: `${toGroupKey(label)}_l3`, name: `${label} Level 3 (High)`, packPrice: 450000, packSize: 3, aspirateVol: 0.1 },
  ];
}

function ReagentSearchCombobox({
  value,
  options,
  onChange,
  onAddAndSelect,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value || "");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0, width: 264 });
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setQuery(value || "");
  }, [value]);

  const updateMenuPosition = useCallback(() => {
    if (!inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    const menuWidth = Math.max(rect.width, 264);
    const clampedLeft = Math.min(
      Math.max(8, rect.left),
      window.innerWidth - menuWidth - 8
    );
    setMenuPos({
      top: rect.bottom + 4,
      left: clampedLeft,
      width: menuWidth,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updateMenuPosition();
    window.addEventListener("scroll", updateMenuPosition, true);
    window.addEventListener("resize", updateMenuPosition);
    return () => {
      window.removeEventListener("scroll", updateMenuPosition, true);
      window.removeEventListener("resize", updateMenuPosition);
    };
  }, [open, updateMenuPosition]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
        setQuery(value || "");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [value]);

  const filteredOptions = useMemo(() => {
    const unique = Array.from(new Set((options || []).filter(Boolean)));
    const trimmed = query.trim().toLowerCase();

    return unique.filter((item) => {
      const matchSearch = !trimmed || item.toLowerCase().includes(trimmed);
      const matchCategory =
        trimmed.length > 0 ||
        categoryFilter === "all" ||
        classifyReagentCategory(item) === categoryFilter;
      return matchSearch && matchCategory;
    });
  }, [options, query, categoryFilter]);

  const exactMatch = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return true;
    return (options || []).some((item) => String(item).toLowerCase() === trimmed);
  }, [options, query]);

  const handleSelectOption = (opt) => {
    onChange(opt);
    setQuery(opt);
    setOpen(false);
  };

  const handleCreateNew = () => {
    const cleanName = query.trim();
    if (!cleanName) return;
    if (onAddAndSelect) {
      onAddAndSelect(cleanName);
    } else {
      onChange(cleanName);
    }
    setQuery(cleanName);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative w-44">
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-400" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          placeholder="Cari / ketik reagen..."
          onFocus={() => {
            updateMenuPosition();
            setOpen(true);
            setQuery("");
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) {
              updateMenuPosition();
              setOpen(true);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              setQuery(value || "");
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (filteredOptions.length > 0) {
                handleSelectOption(filteredOptions[0]);
              } else if (!exactMatch && query.trim()) {
                handleCreateNew();
              }
            }
          }}
          className="w-full rounded-md border border-slate-200 bg-white py-1.5 pr-6 pl-7 text-xs font-medium text-slate-800 focus:border-red-500 focus:outline-none"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCategoryFilter("all");
              updateMenuPosition();
              setOpen(true);
            }}
            className="absolute right-1.5 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            title="Bersihkan pencarian"
          >
            <X className="h-3 w-3" />
          </button>
        ) : null}
      </div>

      {open && (
        <div
          style={{
            top: `${menuPos.top}px`,
            left: `${menuPos.left}px`,
            width: `${menuPos.width}px`,
          }}
          className="fixed z-40 rounded-lg border border-red-200 bg-white py-1.5 shadow-xl"
        >
          <div className="flex flex-wrap gap-1 border-b border-slate-100 px-2 pb-1.5">
            {CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat.id && !query.trim();
              return (
                <button
                  key={cat.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setQuery("");
                    setCategoryFilter(cat.id);
                  }}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold transition ${
                    active
                      ? "bg-red-700 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-800"
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="mt-1 max-h-48 overflow-y-auto">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt) => {
                const isSelected = opt === value;
                return (
                  <button
                    key={opt}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectOption(opt);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition ${
                      isSelected
                        ? "bg-red-50 font-bold text-red-900"
                        : "text-slate-700 hover:bg-red-50/60"
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-red-700" />}
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2 text-[11px] text-slate-500">
                Tidak ada reagen cocok dengan filter/pencarian.
              </div>
            )}
          </div>

          {!exactMatch && query.trim() && (
            <div className="mt-1 border-t border-slate-100 pt-1">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleCreateNew();
                }}
                className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-xs font-semibold text-red-800 hover:bg-red-50"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Tambah &ldquo;{query.trim()}&rdquo; &amp; Pakai</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ReagentAndCycleTab({
  reagents,
  reagentCatalog,
  reagentBreakdown,
  onAddReagentCatalogName,
  onAddReagentRow,
  onUpdateReagentRow,
  onRemoveReagentRow,
  qcConfig,
  onChangeQcConfig,
  cycleConfig,
  onChangeCycleConfig,
}) {
  const [newCatalogName, setNewCatalogName] = useState("");
  const [newQcTypeName, setNewQcTypeName] = useState("");

  const handleAddCatalog = (e) => {
    e.preventDefault();
    if (!newCatalogName.trim()) return;
    onAddReagentCatalogName(newCatalogName.trim());
    setNewCatalogName("");
  };

  const handleAddAndSelectForRow = (rowId, cleanName) => {
    onAddReagentCatalogName(cleanName);
    onUpdateReagentRow(rowId, "name", cleanName);
  };

  const groupsMap = useMemo(() => {
    if (qcConfig?.groups && Object.keys(qcConfig.groups).length > 0) {
      return qcConfig.groups;
    }
    return {
      standard: {
        label: "Standard QC",
        levelsActive: Number(qcConfig?.levelsActive ?? 2),
        runsPerDay: Number(qcConfig?.runsPerDay ?? 1),
        levels:
          Array.isArray(qcConfig?.levels) && qcConfig.levels.length > 0
            ? qcConfig.levels
            : buildDefaultLevelsForGroup("QC"),
      },
    };
  }, [qcConfig]);

  const groupEntries = useMemo(() => Object.entries(groupsMap), [groupsMap]);

  const checkedGroupKeys = useMemo(() => {
    if (Array.isArray(qcConfig?.activeGroups)) {
      return qcConfig.activeGroups.filter((k) => Boolean(groupsMap[k]));
    }
    const fallbackKey = qcConfig?.activeGroup || groupEntries[0]?.[0];
    return fallbackKey ? [fallbackKey] : [];
  }, [qcConfig?.activeGroups, qcConfig?.activeGroup, groupsMap, groupEntries]);

  const handleToggleQcGroupCheckbox = (groupKey) => {
    const isChecked = checkedGroupKeys.includes(groupKey);
    const nextChecked = isChecked
      ? checkedGroupKeys.filter((k) => k !== groupKey)
      : [...checkedGroupKeys, groupKey];

    const firstChecked = nextChecked[0] || qcConfig?.activeGroup || groupKey;
    const primaryGroup = groupsMap[firstChecked] || {};

    onChangeQcConfig({
      ...qcConfig,
      activeGroups: nextChecked,
      activeGroup: firstChecked,
      levelsActive: Number(primaryGroup.levelsActive ?? qcConfig?.levelsActive ?? 2),
      runsPerDay: Number(primaryGroup.runsPerDay ?? qcConfig?.runsPerDay ?? 1),
      levels: Array.isArray(primaryGroup.levels)
        ? primaryGroup.levels.map((lvl) => ({ ...lvl }))
        : qcConfig?.levels || [],
      groups: groupsMap,
    });
  };

  const handleUpdateGroupField = (groupKey, field, value) => {
    const currentGrp = groupsMap[groupKey] || {
      label: groupKey,
      levelsActive: 2,
      runsPerDay: 1,
      levels: buildDefaultLevelsForGroup(groupKey),
    };

    const updatedGrp = {
      ...currentGrp,
      [field]: value,
    };

    const nextGroups = {
      ...groupsMap,
      [groupKey]: updatedGrp,
    };

    const isPrimary = (checkedGroupKeys[0] || qcConfig?.activeGroup) === groupKey;

    onChangeQcConfig({
      ...qcConfig,
      groups: nextGroups,
      activeGroups: checkedGroupKeys,
      activeGroup: isPrimary ? groupKey : qcConfig?.activeGroup || groupKey,
      ...(isPrimary
        ? {
            levelsActive: Number(updatedGrp.levelsActive ?? 2),
            runsPerDay: Number(updatedGrp.runsPerDay ?? 1),
            levels: Array.isArray(updatedGrp.levels)
              ? updatedGrp.levels.map((lvl) => ({ ...lvl }))
              : [],
          }
        : {}),
    });
  };

  const handleUpdateGroupLevel = (groupKey, levelIdx, field, value) => {
    const currentGrp = groupsMap[groupKey] || {
      label: groupKey,
      levelsActive: 2,
      runsPerDay: 1,
      levels: buildDefaultLevelsForGroup(groupKey),
    };

    const nextLevels = (currentGrp.levels || []).map((lvl, idx) =>
      idx === levelIdx ? { ...lvl, [field]: value } : { ...lvl }
    );

    handleUpdateGroupField(groupKey, "levels", nextLevels);
  };

  const handleAddCustomQcGroup = (e) => {
    e.preventDefault();
    const cleanLabel = newQcTypeName.trim();
    if (!cleanLabel) return;

    const baseKey = toGroupKey(cleanLabel);
    let uniqueKey = baseKey;
    let counter = 2;
    while (groupsMap[uniqueKey]) {
      uniqueKey = `${baseKey}_${counter}`;
      counter += 1;
    }

    const newGrpObj = {
      label: cleanLabel,
      levelsActive: 2,
      runsPerDay: 1,
      levels: buildDefaultLevelsForGroup(cleanLabel),
    };

    const nextGroups = {
      ...groupsMap,
      [uniqueKey]: newGrpObj,
    };

    const nextChecked = [...checkedGroupKeys, uniqueKey];

    onChangeQcConfig({
      ...qcConfig,
      groups: nextGroups,
      activeGroups: nextChecked,
      activeGroup: uniqueKey,
      levelsActive: newGrpObj.levelsActive,
      runsPerDay: newGrpObj.runsPerDay,
      levels: newGrpObj.levels.map((lvl) => ({ ...lvl })),
    });

    setNewQcTypeName("");
  };

  const handleRemoveCustomQcGroup = (groupKey) => {
    if (groupEntries.length <= 1) return;
    const nextGroups = { ...groupsMap };
    delete nextGroups[groupKey];
    const nextChecked = checkedGroupKeys.filter((k) => k !== groupKey);
    const remainingKeys = Object.keys(nextGroups);
    const nextActive = nextChecked[0] || remainingKeys[0] || "standard";
    const nextGrp = nextGroups[nextActive] || {};

    onChangeQcConfig({
      ...qcConfig,
      groups: nextGroups,
      activeGroups: nextChecked,
      activeGroup: nextActive,
      levelsActive: Number(nextGrp.levelsActive ?? 2),
      runsPerDay: Number(nextGrp.runsPerDay ?? 1),
      levels: Array.isArray(nextGrp.levels)
        ? nextGrp.levels.map((lvl) => ({ ...lvl }))
        : [],
    });
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-base font-bold text-red-950">
              Konfigurasi Reagen &amp; Strip, Kemasan, Yield % &amp; Kapasitas Tes / Kemasan
            </h3>
            <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-600">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-700" />
              <span>
                <strong>Yield %</strong> adalah persentase pemanfaatan efektif kemasan (termasuk{" "}
                <em>Urine Test Strip</em>, reagen kimia, dan hematologi) setelah memperhitungkan{" "}
                <em>dead volume</em>, <em>priming/flush</em>, atau sisa lot.
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <form onSubmit={handleAddCatalog} className="flex gap-1.5">
              <input
                type="text"
                placeholder="Nama reagen / strip baru..."
                value={newCatalogName}
                onChange={(e) => setNewCatalogName(e.target.value)}
                className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs focus:border-red-600 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg border border-red-700 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100"
              >
                + Katalog
              </button>
            </form>

            <button
              type="button"
              onClick={onAddReagentRow}
              className="inline-flex items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
            >
              <Plus className="h-3.5 w-3.5" /> Tambah Reagen
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-red-100 bg-red-50/70 text-red-950">
                <th className="p-2.5 font-bold">Nama Reagen</th>
                <th className="p-2.5 font-bold">Kemasan</th>
                <th className="p-2.5 font-bold">Satuan</th>
                <th className="p-2.5 font-bold">Harga Kemasan (Rp)</th>
                <th className="p-2.5 font-bold">Yield (%)</th>
                <th className="p-2.5 font-bold">StartUp</th>
                <th className="p-2.5 font-bold">ShutDown</th>
                <th className="p-2.5 font-bold">Per Sample</th>
                <th className="p-2.5 font-bold">1 Kemasan = Berapa Test</th>
                <th className="p-2.5 font-bold">Biaya / Test</th>
                <th className="p-2.5 text-center font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reagents.map((r) => {
                const stat = reagentBreakdown.find((b) => b.id === r.id) || {};
                const options = Array.from(
                  new Set([...(reagentCatalog || []), r.name].filter(Boolean))
                );
                return (
                  <tr key={r.id} className="hover:bg-red-50/20">
                    <td className="p-2">
                      <ReagentSearchCombobox
                        value={r.name}
                        options={options}
                        onChange={(val) => onUpdateReagentRow(r.id, "name", val)}
                        onAddAndSelect={(val) => handleAddAndSelectForRow(r.id, val)}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={r.packSize}
                        onChange={(e) => onUpdateReagentRow(r.id, "packSize", Number(e.target.value))}
                        className="w-20 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2">
                      <select
                        value={r.unit}
                        onChange={(e) => onUpdateReagentRow(r.id, "unit", e.target.value)}
                        className="w-20 rounded-md border border-slate-200 bg-white px-1.5 py-1.5 text-xs"
                      >
                        <option value="L">L</option>
                        <option value="mL">mL</option>
                        <option value="uL">uL</option>
                        <option value="test">test</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        value={r.packPrice}
                        onChange={(e) => onUpdateReagentRow(r.id, "packPrice", Number(e.target.value))}
                        className="w-28 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min="1"
                        max="100"
                        step="0.1"
                        value={r.yieldPct}
                        onChange={(e) => onUpdateReagentRow(r.id, "yieldPct", Number(e.target.value))}
                        className="w-20 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={r.startupVol}
                        onChange={(e) => onUpdateReagentRow(r.id, "startupVol", Number(e.target.value))}
                        className="w-20 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={r.shutdownVol}
                        onChange={(e) =>
                          onUpdateReagentRow(r.id, "shutdownVol", Number(e.target.value))
                        }
                        className="w-20 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={r.perSampleVol}
                        onChange={(e) =>
                          onUpdateReagentRow(r.id, "perSampleVol", Number(e.target.value))
                        }
                        className="w-20 rounded-md border border-slate-200 px-2 py-1.5 text-xs"
                      />
                    </td>
                    <td className="p-2">
                      {Number(r.perSampleVol) > 0 ? (
                        <div>
                          <div className="font-bold text-red-900">
                            Actual: {formatNum(stat.actualTestsPerPack)} test
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Theo: {formatNum(stat.theoreticalTestsPerPack)} test
                          </div>
                        </div>
                      ) : (
                        <span className="text-slate-400">Siklus / Cleaning</span>
                      )}
                    </td>
                    <td className="p-2 font-semibold text-slate-800">
                      {formatIDR(stat.perSampleCost)}
                    </td>
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => onRemoveReagentRow(r.id)}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                        title="Hapus reagen"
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h4 className="text-sm font-bold text-red-950">
                Pengaturan QC (Checkbox Tipe QC) &amp; Frekuensi Siklus Harian
              </h4>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Centang tipe QC yang dipakai (bisa lebih dari satu, misal Fluorescent &amp; Body Fluid)
                untuk menampilkan input level, harga, dan volume.
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-red-100 bg-red-50/40 p-2.5">
            {groupEntries.map(([grpKey, grpVal]) => {
              const isChecked = checkedGroupKeys.includes(grpKey);
              return (
                <div
                  key={grpKey}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition ${
                    isChecked
                      ? "border-red-700 bg-red-800 font-bold text-white shadow-2xs"
                      : "border-slate-200 bg-white font-medium text-slate-700 hover:border-red-300"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => handleToggleQcGroupCheckbox(grpKey)}
                    className="h-3.5 w-3.5 cursor-pointer accent-amber-300"
                  />
                  <span
                    onClick={() => handleToggleQcGroupCheckbox(grpKey)}
                    className="cursor-pointer select-none"
                  >
                    {grpVal?.label || grpKey}
                  </span>
                  {groupEntries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomQcGroup(grpKey)}
                      title="Hapus tipe QC"
                      className={`ml-0.5 rounded p-0.5 ${
                        isChecked
                          ? "text-red-100 hover:bg-red-900 hover:text-white"
                          : "text-slate-400 hover:bg-slate-100 hover:text-red-700"
                      }`}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}

            <form onSubmit={handleAddCustomQcGroup} className="flex items-center gap-1.5">
              <input
                type="text"
                placeholder="Nama QC baru (mis. RET QC)..."
                value={newQcTypeName}
                onChange={(e) => setNewQcTypeName(e.target.value)}
                className="w-40 rounded-lg border border-red-200 bg-white px-2 py-1 text-xs focus:border-red-600 focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg border border-red-700 bg-white px-2.5 py-1 text-xs font-bold text-red-800 hover:bg-red-50"
              >
                <Plus className="h-3 w-3" /> Add QC
              </button>
            </form>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-600">StartUp / Hari</label>
              <input
                type="number"
                min="0"
                step="1"
                value={cycleConfig.startupRunsPerDay}
                onChange={(e) =>
                  onChangeCycleConfig({
                    ...cycleConfig,
                    startupRunsPerDay: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600">ShutDown / Hari</label>
              <input
                type="number"
                min="0"
                step="1"
                value={cycleConfig.shutdownRunsPerDay}
                onChange={(e) =>
                  onChangeCycleConfig({
                    ...cycleConfig,
                    shutdownRunsPerDay: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </div>
          </div>

          {checkedGroupKeys.length > 0 ? (
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-3">
              {checkedGroupKeys.map((grpKey) => {
                const grp = groupsMap[grpKey];
                if (!grp) return null;
                const levelsActive = Number(grp.levelsActive ?? 2);
                const runsPerDay = Number(grp.runsPerDay ?? 1);
                const levelsList = Array.isArray(grp.levels) ? grp.levels : [];

                return (
                  <div
                    key={grpKey}
                    className="rounded-xl border border-red-200/80 bg-red-50/35 p-3 text-xs"
                  >
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-red-100 pb-2">
                      <span className="font-bold text-red-950">
                        {grp.label || grpKey}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
                          <span>Level:</span>
                          <select
                            value={levelsActive}
                            onChange={(e) =>
                              handleUpdateGroupField(grpKey, "levelsActive", Number(e.target.value))
                            }
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold"
                          >
                            <option value={0}>0 Level</option>
                            <option value={1}>1 Level</option>
                            <option value={2}>2 Level</option>
                            <option value={3}>3 Level</option>
                          </select>
                        </label>

                        <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
                          <span>Run / Hari:</span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={runsPerDay}
                            onChange={(e) =>
                              handleUpdateGroupField(grpKey, "runsPerDay", Number(e.target.value))
                            }
                            className="w-16 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                          />
                        </label>
                      </div>
                    </div>

                    {levelsActive > 0 ? (
                      <div className="space-y-2">
                        {levelsList.slice(0, levelsActive).map((lvl, idx) => (
                          <div
                            key={lvl.id || `${grpKey}_${idx}`}
                            className="grid grid-cols-1 gap-2 rounded-lg bg-white p-2.5 ring-1 ring-slate-200/80 sm:grid-cols-3"
                          >
                            <div>
                              <span className="text-[11px] font-semibold text-red-900">
                                {lvl.name || `${grp.label || grpKey} Level ${idx + 1}`}
                              </span>
                              <input
                                type="number"
                                min="0"
                                step="1000"
                                placeholder="Harga botol QC (Rp)"
                                value={lvl.packPrice}
                                onChange={(e) =>
                                  handleUpdateGroupLevel(
                                    grpKey,
                                    idx,
                                    "packPrice",
                                    Number(e.target.value)
                                  )
                                }
                                className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1"
                              />
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-600">Isi Kemasan (mL)</span>
                              <input
                                type="number"
                                min="0.1"
                                step="any"
                                value={lvl.packSize}
                                onChange={(e) =>
                                  handleUpdateGroupLevel(
                                    grpKey,
                                    idx,
                                    "packSize",
                                    Number(e.target.value)
                                  )
                                }
                                className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1"
                              />
                            </div>
                            <div>
                              <span className="text-[11px] text-slate-600">
                                Vol Aspirasi / Run (mL)
                              </span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={lvl.aspirateVol}
                                onChange={(e) =>
                                  handleUpdateGroupLevel(
                                    grpKey,
                                    idx,
                                    "aspirateVol",
                                    Number(e.target.value)
                                  )
                                }
                                className="mt-1 w-full rounded border border-slate-200 bg-white px-2 py-1"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Level QC untuk tipe ini diset ke 0 Level.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 p-3 text-center text-xs text-slate-500">
              Belum ada tipe QC yang dicentang. Centang salah satu tipe QC di atas atau klik{" "}
              <strong>+ Add QC</strong> untuk memunculkan form input.
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
          <h4 className="text-sm font-bold text-red-950">
            Maintenance (As Needed) &amp; Kalibrasi Tahunan
          </h4>
          <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div>
              <label className="block font-medium text-slate-600">
                Biaya Maintenance / Siklus (Rp)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={cycleConfig.maintCostPerCycle}
                onChange={(e) =>
                  onChangeCycleConfig({
                    ...cycleConfig,
                    maintCostPerCycle: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600">
                Frekuensi Maintenance / Bulan
              </label>
              <input
                type="number"
                min="0"
                step="0.5"
                value={cycleConfig.maintCyclesPerMonth}
                onChange={(e) =>
                  onChangeCycleConfig({
                    ...cycleConfig,
                    maintCyclesPerMonth: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600">
                Biaya Kalibrasi / Sesi (Rp)
              </label>
              <input
                type="number"
                min="0"
                step="1000"
                value={cycleConfig.calCostPerSession}
                onChange={(e) =>
                  onChangeCycleConfig({
                    ...cycleConfig,
                    calCostPerSession: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-600">
                Frekuensi Kalibrasi / Tahun
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={cycleConfig.calSessionsPerYear}
                onChange={(e) =>
                  onChangeCycleConfig({
                    ...cycleConfig,
                    calSessionsPerYear: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
