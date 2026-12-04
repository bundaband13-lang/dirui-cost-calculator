import React, { useEffect, useMemo, useState } from "react";
import { RotateCcw, Layers, Download } from "lucide-react";
import { INITIAL_PRESETS } from "./engine/presetsDirui";
import { calculateSampleCost } from "./engine/costCalculator";
import { DEFAULT_PATIENT_MULTIPLES, projectStockNeeds, simulateVolumeMultiples } from "./engine/stockProjection";
import {
  loadCachedPresets,
  syncPresetsFromFirebase,
  loadLocalState,
  saveLocalState,
  saveInstrumentToFirebase,
  saveTypeModelToFirebase,
  saveReagentCatalogToFirebase,
} from "./utils/catalogSync";
import { exportReport } from "./utils/exportReport";
import StepSelectors from "./components/StepSelectors";
import HeroCostSummary from "./components/HeroCostSummary";
import ReagentAndCycleTab from "./components/ReagentAndCycleTab";
import BmhpOptionalTab from "./components/BmhpOptionalTab";
import {
  CompetitorComparisonSection,
  StockProjectionSection,
  VolumeSimulationSection,
} from "./components/SimulationAndStockTabs";

const CREATOR_CREDIT = "Created by Aziz Subarkah • Service Manager Dirui";

function calcWorkDaysPerYear(workDaysPerWeek) {
  const days = Math.min(7, Math.max(1, Number(workDaysPerWeek) || 7));
  return days === 7 ? 365 : Math.round(days * 52);
}

function normalizeReagentsForEngine(reagents = []) {
  return (reagents || []).map((r) => {
    const unit = String(r.unit || "mL").trim();
    const rawPack = Number(r.packSize ?? r.volume ?? 0);
    if (unit === "L") {
      return {
        ...r,
        packSize: rawPack * 1000,
        unit: "mL",
        originalPackSize: rawPack,
        originalUnit: "L",
      };
    }
    return {
      ...r,
      packSize: rawPack,
      unit,
      originalPackSize: rawPack,
      originalUnit: unit,
    };
  });
}

export default function App() {
  const [presets, setPresets] = useState(() => loadCachedPresets(INITIAL_PRESETS));
  const [selectedTypeModelId, setSelectedTypeModelId] = useState(() =>
    loadLocalState("selectedTypeModelId", INITIAL_PRESETS.typeModels[0].id)
  );

  const initialInst =
    presets.instruments.find((i) => i.typeModelId === selectedTypeModelId) ||
    presets.instruments[0];

  const [selectedInstrumentId, setSelectedInstrumentId] = useState(() =>
    loadLocalState("selectedInstrumentId", initialInst?.id || "")
  );

  const activeInstrument = useMemo(
    () =>
      presets.instruments.find((i) => i.id === selectedInstrumentId) ||
      presets.instruments.find((i) => i.typeModelId === selectedTypeModelId) ||
      presets.instruments[0],
    [presets.instruments, selectedInstrumentId, selectedTypeModelId]
  );

  const [selectedMode, setSelectedMode] = useState(
    () => activeInstrument?.modes?.[0] || "Standard Mode"
  );

  useEffect(() => {
    if (activeInstrument?.modes?.length && !activeInstrument.modes.includes(selectedMode)) {
      setSelectedMode(activeInstrument.modes[0]);
    }
  }, [activeInstrument, selectedMode]);

  const [reagentsByInst, setReagentsByInst] = useState(() => {
    const map = {};
    presets.instruments.forEach((inst) => {
      map[inst.id] = inst.reagents || [];
    });
    return loadLocalState("reagentsByInst", map);
  });

  useEffect(() => {
    let isMounted = true;

    syncPresetsFromFirebase(INITIAL_PRESETS)
      .then((mergedPresets) => {
        if (!isMounted) return;
        setPresets(mergedPresets);
        setReagentsByInst((prev) => {
          const next = { ...prev };
          (mergedPresets.instruments || []).forEach((inst) => {
            if (!next[inst.id] || next[inst.id].length === 0) {
              next[inst.id] = inst.reagents || [];
            }
          });
          return next;
        });
      })
      .catch(() => {
        // Tetap memakai cache / INITIAL_PRESETS jika gagal koneksi
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const currentReagents = reagentsByInst[activeInstrument?.id] || [];

  const normalizedReagentsForCalc = useMemo(
    () => normalizeReagentsForEngine(currentReagents),
    [currentReagents]
  );

  const [volumeConfig, setVolumeConfig] = useState(() => {
    const saved = loadLocalState("volumeConfig", {
      samplesPerDay: 50,
      workDaysPerWeek: 7,
      workDaysPerYear: 365,
    });
    const daysPerWeek = Math.min(7, Math.max(1, Number(saved.workDaysPerWeek) || 7));
    return {
      ...saved,
      workDaysPerWeek: daysPerWeek,
      workDaysPerYear: calcWorkDaysPerYear(daysPerWeek),
    };
  });

  const handleVolumeConfigChange = (updater) => {
    setVolumeConfig((prev) => {
      const next = typeof updater === "function" ? updater(prev) : { ...prev, ...updater };
      const daysPerWeek = Math.min(7, Math.max(1, Number(next.workDaysPerWeek) || 7));
      return {
        ...next,
        workDaysPerWeek: daysPerWeek,
        workDaysPerYear: calcWorkDaysPerYear(daysPerWeek),
      };
    });
  };

  const [qcConfig, setQcConfig] = useState(() =>
    loadLocalState("qcConfig", {
      levelsActive: 2,
      runsPerDay: 1,
      levels: INITIAL_PRESETS.defaultQcLevels,
    })
  );

  const [cycleConfig, setCycleConfig] = useState(() =>
    loadLocalState("cycleConfig", {
      startupRunsPerDay: 1,
      shutdownRunsPerDay: 1,
      maintCostPerCycle: 0,
      maintCyclesPerMonth: 4,
      calCostPerSession: 0,
      calSessionsPerYear: 1,
      repeatRatePct: 0,
    })
  );

  const [bmhpConfig, setBmhpConfig] = useState(() =>
    loadLocalState("bmhpConfig", {
      enabled: false,
      items: INITIAL_PRESETS.bmhpCatalog,
    })
  );

  const [competitorName, setCompetitorName] = useState(() =>
    loadLocalState("competitorName", "Kompetitor A")
  );
  const [competitorCostPerSample, setCompetitorCostPerSample] = useState(() =>
    loadLocalState("competitorCostPerSample", 45000)
  );
  const [customMultiple, setCustomMultiple] = useState(250);
  const [activeTab, setActiveTab] = useState("reagent");
  const [exportFormat, setExportFormat] = useState("pdf");
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => saveLocalState("presets", presets), [presets]);
  useEffect(() => saveLocalState("selectedTypeModelId", selectedTypeModelId), [selectedTypeModelId]);
  useEffect(() => saveLocalState("selectedInstrumentId", activeInstrument?.id || ""), [activeInstrument]);
  useEffect(() => saveLocalState("reagentsByInst", reagentsByInst), [reagentsByInst]);
  useEffect(() => saveLocalState("volumeConfig", volumeConfig), [volumeConfig]);
  useEffect(() => saveLocalState("qcConfig", qcConfig), [qcConfig]);
  useEffect(() => saveLocalState("cycleConfig", cycleConfig), [cycleConfig]);
  useEffect(() => saveLocalState("bmhpConfig", bmhpConfig), [bmhpConfig]);
  useEffect(() => saveLocalState("competitorName", competitorName), [competitorName]);
  useEffect(() => saveLocalState("competitorCostPerSample", competitorCostPerSample), [competitorCostPerSample]);

  const summary = useMemo(
    () =>
      calculateSampleCost({
        reagents: normalizedReagentsForCalc,
        qcConfig,
        cycleConfig: { ...cycleConfig, repeatRatePct: cycleConfig.repeatRatePct },
        bmhpConfig,
        volumeConfig,
      }),
    [normalizedReagentsForCalc, qcConfig, cycleConfig, bmhpConfig, volumeConfig]
  );

  const simulationRows = useMemo(
    () =>
      simulateVolumeMultiples(
        {
          reagents: normalizedReagentsForCalc,
          qcConfig,
          cycleConfig,
          bmhpConfig,
          volumeConfig,
        },
        [...DEFAULT_PATIENT_MULTIPLES, customMultiple]
      ),
    [normalizedReagentsForCalc, qcConfig, cycleConfig, bmhpConfig, volumeConfig, customMultiple]
  );

  const stockProjection = useMemo(
    () =>
      projectStockNeeds({
        reagents: normalizedReagentsForCalc,
        qcConfig,
        cycleConfig,
        bmhpConfig,
        volumeConfig,
      }),
    [normalizedReagentsForCalc, qcConfig, cycleConfig, bmhpConfig, volumeConfig]
  );

  const handleAddTypeModel = (name) => {
    const id = `type_${Date.now()}`;
    const newType = { id, name };
    setPresets((prev) => ({
      ...prev,
      typeModels: [...prev.typeModels, newType],
    }));
    setSelectedTypeModelId(id);
    saveTypeModelToFirebase(newType).catch(() => {});
  };

  const handleAddInstrument = (name) => {
    const id = `inst_${Date.now()}`;
    const newInst = {
      id,
      typeModelId: selectedTypeModelId,
      name,
      modes: ["Standard Mode"],
      reagents: [],
      active: true,
    };
    setPresets((prev) => ({
      ...prev,
      instruments: [...prev.instruments, newInst],
    }));
    setReagentsByInst((prev) => ({
      ...prev,
      [id]: [],
    }));
    setSelectedInstrumentId(id);
    setSelectedMode("Standard Mode");
    saveInstrumentToFirebase(newInst).catch(() => {});
  };

  const handleAddMode = (modeName) => {
    if (!activeInstrument) return;
    const updatedModes = Array.from(new Set([...(activeInstrument.modes || []), modeName]));
    const updatedInst = { ...activeInstrument, modes: updatedModes };
    setPresets((prev) => ({
      ...prev,
      instruments: prev.instruments.map((inst) =>
        inst.id === activeInstrument.id ? updatedInst : inst
      ),
    }));
    setSelectedMode(modeName);
    saveInstrumentToFirebase(updatedInst).catch(() => {});
  };

  const handleAddReagentCatalogName = (name) => {
    setPresets((prev) => ({
      ...prev,
      reagentCatalog: Array.from(new Set([...prev.reagentCatalog, name])),
    }));
    saveReagentCatalogToFirebase(name).catch(() => {});
  };

  const syncInstrumentReagents = (instId, nextReagents) => {
    const targetInst = presets.instruments.find((i) => i.id === instId);
    if (!targetInst) return;
    const updatedInst = { ...targetInst, reagents: nextReagents };
    setPresets((prev) => ({
      ...prev,
      instruments: prev.instruments.map((i) => (i.id === instId ? updatedInst : i)),
    }));
    saveInstrumentToFirebase(updatedInst).catch(() => {});
  };

  const handleAddReagentRow = () => {
    if (!activeInstrument) return;
    const newRow = {
      id: `r_${Date.now()}`,
      name: presets.reagentCatalog[0] || "Diluent",
      packSize: 1000,
      unit: "mL",
      packPrice: 500000,
      yieldPct: 100,
      startupVol: 0,
      shutdownVol: 0,
      perSampleVol: 1,
    };
    const nextReagents = [...(reagentsByInst[activeInstrument.id] || []), newRow];
    setReagentsByInst((prev) => ({
      ...prev,
      [activeInstrument.id]: nextReagents,
    }));
    syncInstrumentReagents(activeInstrument.id, nextReagents);
  };

  const handleUpdateReagentRow = (rowId, field, value) => {
    if (!activeInstrument) return;
    const nextReagents = (reagentsByInst[activeInstrument.id] || []).map((r) =>
      r.id === rowId ? { ...r, [field]: value } : r
    );
    setReagentsByInst((prev) => ({
      ...prev,
      [activeInstrument.id]: nextReagents,
    }));
    syncInstrumentReagents(activeInstrument.id, nextReagents);
  };

  const handleRemoveReagentRow = (rowId) => {
    if (!activeInstrument) return;
    const nextReagents = (reagentsByInst[activeInstrument.id] || []).filter((r) => r.id !== rowId);
    setReagentsByInst((prev) => ({
      ...prev,
      [activeInstrument.id]: nextReagents,
    }));
    syncInstrumentReagents(activeInstrument.id, nextReagents);
  };

  const handleToggleBmhpItem = (itemId) => {
    setBmhpConfig((prev) => ({
      ...prev,
      items: (prev.items || []).map((b) =>
        b.id === itemId ? { ...b, enabled: b.enabled === false ? true : false } : b
      ),
    }));
  };

  const handleUpdateBmhpItem = (itemId, field, value) => {
    setBmhpConfig((prev) => ({
      ...prev,
      items: (prev.items || []).map((b) => (b.id === itemId ? { ...b, [field]: value } : b)),
    }));
  };

  const handleAddBmhpItem = () => {
    setBmhpConfig((prev) => ({
      ...prev,
      items: [
        ...(prev.items || []),
        {
          id: `b_${Date.now()}`,
          name: "Consumable Tambahan",
          enabled: true,
          allocationMode: "per_sample",
          qtyPerSample: 1,
          packSize: 100,
          unit: "test",
          packPrice: 100000,
          yieldPct: 100,
        },
      ],
    }));
  };

  const handleRemoveBmhpItem = (itemId) => {
    setBmhpConfig((prev) => ({
      ...prev,
      items: (prev.items || []).filter((b) => b.id !== itemId),
    }));
  };

  const handleResetAll = () => {
    const catalogCacheRaw = window.localStorage.getItem("dirui_ivd_catalog_cache_v1");

    window.localStorage.clear();

    if (catalogCacheRaw) {
      window.localStorage.setItem("dirui_ivd_catalog_cache_v1", catalogCacheRaw);
    }

    const baseCatalog = loadCachedPresets(INITIAL_PRESETS);
    setPresets(baseCatalog);

    const resetReagentsMap = {};
    (baseCatalog.instruments || []).forEach((inst) => {
      resetReagentsMap[inst.id] = inst.reagents || [];
    });
    setReagentsByInst(resetReagentsMap);

    setSelectedTypeModelId(baseCatalog.typeModels?.[0]?.id || INITIAL_PRESETS.typeModels[0].id);
    setSelectedInstrumentId(baseCatalog.instruments?.[0]?.id || "");
    setSelectedMode(baseCatalog.instruments?.[0]?.modes?.[0] || "Standard Mode");

    setVolumeConfig({
      samplesPerDay: 50,
      workDaysPerWeek: 7,
      workDaysPerYear: 365,
    });

    setQcConfig({
      levelsActive: 2,
      runsPerDay: 1,
      levels: INITIAL_PRESETS.defaultQcLevels,
    });

    setCycleConfig({
      startupRunsPerDay: 1,
      shutdownRunsPerDay: 1,
      maintCostPerCycle: 0,
      maintCyclesPerMonth: 4,
      calCostPerSession: 0,
      calSessionsPerYear: 1,
      repeatRatePct: 0,
    });

    setBmhpConfig({
      enabled: false,
      items: INITIAL_PRESETS.bmhpCatalog,
    });

    setCompetitorName("Kompetitor A");
    setCompetitorCostPerSample(45000);
    setCustomMultiple(250);
    setActiveTab("reagent");

    syncPresetsFromFirebase(INITIAL_PRESETS)
      .then((mergedPresets) => {
        setPresets(mergedPresets);
      })
      .catch(() => {});
  };

  const activeTypeModelName =
    presets.typeModels.find((t) => t.id === selectedTypeModelId)?.name || "IVD";

  const handleExportReport = async () => {
    setIsExporting(true);
    try {
      await exportReport({
        format: exportFormat,
        captureElementId: "report-export-area",
        meta: {
          typeModelName: activeTypeModelName,
          instrumentName: activeInstrument?.name || "-",
          mode: selectedMode,
          serviceManager: "Aziz Subarkah (Service Manager - Dirui)",
        },
        volumeConfig: {
          ...volumeConfig,
          repeatRatePct: cycleConfig.repeatRatePct,
        },
        summary,
        reagents: currentReagents,
        simulationRows,
        stockProjection,
        competitor: {
          name: competitorName,
          costPerSample: competitorCostPerSample,
        },
      });
    } finally {
      setIsExporting(false);
    }
  };

  const tabs = [
    { id: "reagent", label: "Reagen, QC & Siklus" },
    { id: "bmhp", label: "Consumable / BMHP (Opsional)" },
    { id: "simulation", label: "Simulasi Kelipatan Pasien" },
    { id: "stock", label: "Stok 1 & 3 Bulan" },
    { id: "competitor", label: "Komparasi Kompetitor" },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-b from-red-50/70 via-rose-50/30 to-slate-50 text-slate-900">
      {/* Header Merah DIRUI */}
      <header className="sticky top-0 z-20 border-b border-red-800/30 bg-red-800 text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-red-800 shadow-xs">
              <Layers className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight sm:text-lg">
                DIRUI IVD Cost per Sample Calculator
              </h1>
              <p className="text-xs text-red-100">
                Analisis Biaya per Sampel, Kapasitas Kit, Stok 1–3 Bulan &amp; Simulasi Kompetitor
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-red-100/95">
                {CREATOR_CREDIT}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Pilih Format Export"
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value)}
              className="rounded-lg bg-red-950/60 px-2.5 py-1.5 text-xs font-semibold text-white ring-1 ring-white/25 focus:outline-none"
            >
              <option value="pdf" className="text-slate-900">PDF (.pdf)</option>
              <option value="xlsx" className="text-slate-900">Excel (.xlsx)</option>
              <option value="docx" className="text-slate-900">Word (.docx)</option>
              <option value="jpeg" className="text-slate-900">JPEG (.jpg)</option>
            </select>

            <button
              type="button"
              disabled={isExporting}
              onClick={handleExportReport}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-red-900 shadow-xs hover:bg-red-50 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              {isExporting ? "Menyimpan..." : `Save ${exportFormat.toUpperCase()}`}
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-950/60 px-3 py-1.5 text-xs font-semibold text-red-50 ring-1 ring-white/25 hover:bg-red-950"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Data
            </button>
          </div>
        </div>
      </header>

      <main id="report-export-area" className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Step-by-step Dropdown & Input Pasien */}
        <StepSelectors
          typeModels={presets.typeModels}
          selectedTypeModelId={selectedTypeModelId}
          onSelectTypeModel={(id) => {
            setSelectedTypeModelId(id);
            const firstInst = presets.instruments.find((i) => i.typeModelId === id);
            if (firstInst) setSelectedInstrumentId(firstInst.id);
          }}
          onAddTypeModel={handleAddTypeModel}
          instruments={presets.instruments}
          selectedInstrumentId={activeInstrument?.id || ""}
          onSelectInstrument={setSelectedInstrumentId}
          onAddInstrument={handleAddInstrument}
          modes={activeInstrument?.modes || ["Standard Mode"]}
          selectedMode={selectedMode}
          onSelectMode={setSelectedMode}
          onAddMode={handleAddMode}
          volumeConfig={volumeConfig}
          onChangeVolumeConfig={handleVolumeConfigChange}
          repeatRatePct={cycleConfig.repeatRatePct}
          onChangeRepeatRate={(val) => setCycleConfig((prev) => ({ ...prev, repeatRatePct: val }))}
        />

        {/* Final Cost per 1 Sample Pasien langsung di bagian awal */}
        <HeroCostSummary
          typeModelName={activeTypeModelName}
          instrumentName={activeInstrument?.name || "-"}
          selectedMode={selectedMode}
          bmhpEnabled={bmhpConfig.enabled}
          onToggleBmhpMaster={() =>
            setBmhpConfig((prev) => ({ ...prev, enabled: !prev.enabled }))
          }
          summary={summary}
        />

        {/* Navigasi Tab Modul */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeTab === t.id
                  ? "bg-red-800 text-white shadow-xs"
                  : "border border-red-200 bg-white text-red-900 hover:bg-red-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Konten Tab Aktif */}
        {activeTab === "reagent" && (
          <ReagentAndCycleTab
            reagents={currentReagents}
            reagentCatalog={presets.reagentCatalog}
            reagentBreakdown={summary.reagentBreakdown}
            onAddReagentCatalogName={handleAddReagentCatalogName}
            onAddReagentRow={handleAddReagentRow}
            onUpdateReagentRow={handleUpdateReagentRow}
            onRemoveReagentRow={handleRemoveReagentRow}
            qcConfig={qcConfig}
            onChangeQcConfig={setQcConfig}
            cycleConfig={cycleConfig}
            onChangeCycleConfig={setCycleConfig}
          />
        )}

        {activeTab === "bmhp" && (
          <BmhpOptionalTab
            bmhpConfig={bmhpConfig}
            onToggleMaster={() =>
              setBmhpConfig((prev) => ({ ...prev, enabled: !prev.enabled }))
            }
            onToggleItem={handleToggleBmhpItem}
            onUpdateItem={handleUpdateBmhpItem}
            onAddItem={handleAddBmhpItem}
            onRemoveItem={handleRemoveBmhpItem}
          />
        )}

        {activeTab === "simulation" && (
          <VolumeSimulationSection
            simulationRows={simulationRows}
            customMultiple={customMultiple}
            onChangeCustomMultiple={setCustomMultiple}
          />
        )}

        {activeTab === "stock" && (
          <StockProjectionSection
            stockProjection={stockProjection}
            bmhpEnabled={bmhpConfig.enabled}
          />
        )}

        {activeTab === "competitor" && (
          <CompetitorComparisonSection
            instrumentName={activeInstrument?.name || "DIRUI"}
            diruiCostPerSample={summary.finalCostPerSample}
            samplesPerDay={volumeConfig.samplesPerDay}
            workDaysPerYear={volumeConfig.workDaysPerYear}
            competitorName={competitorName}
            onChangeCompetitorName={setCompetitorName}
            competitorCostPerSample={competitorCostPerSample}
            onChangeCompetitorCost={setCompetitorCostPerSample}
          />
        )}
      </main>

      <footer className="border-t border-red-100 bg-white py-4 text-center text-xs text-slate-600">
        <p className="font-semibold text-red-900">{CREATOR_CREDIT}</p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Ruang Dirui • DIRUI IVD Cost per Sample Calculator
        </p>
      </footer>
    </div>
  );
}
