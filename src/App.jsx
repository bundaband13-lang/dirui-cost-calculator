import React, { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Layers, Download, ShieldCheck, UserCheck, Lock, X } from "lucide-react";
import { INITIAL_PRESETS } from "./engine/presetsDirui";
import { calculateSampleCost } from "./engine/costCalculator";
import { DEFAULT_PATIENT_MULTIPLES, projectStockNeeds, simulateVolumeMultiples } from "./engine/stockProjection";
import {
  loadCachedPresets,
  loadCachedMasterByInstMode,
  loadCachedMasterQc,
  syncPresetsFromFirebase,
  subscribeInstrumentsFromFirebase,
  saveMasterProfilesToFirebase,
  subscribeMasterProfilesFromFirebase,
  saveMasterQcToFirebase,
  subscribeMasterQcFromFirebase,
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
const ADMIN_PIN = "123456"; // Ganti dengan PIN rahasia Admin Master Ruang Dirui Anda

const DEFAULT_FALLBACK_QC = {
  activeGroup: "standard",
  activeGroups: ["standard"],
  levelsActive: 2,
  runsPerDay: 1,
  levels: INITIAL_PRESETS.defaultQcLevels,
  groups: {},
};

function calcWorkDaysPerYear(workDaysPerWeek) {
  const days = Math.min(7, Math.max(1, Number(workDaysPerWeek) || 7));
  return days === 7 ? 365 : Math.round(days * 52);
}

function getModeKey(modeName) {
  return String(modeName || "Standard Mode")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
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

function buildModeProfileKey(instId, modeName) {
  return `${instId || "default"}::${getModeKey(modeName)}`;
}

function buildMasterMapFromInstruments(instruments = [], existingMap = {}) {
  const next = { ...existingMap };
  (instruments || []).forEach((inst) => {
    const modes = inst.modes?.length ? inst.modes : ["Standard Mode"];
    modes.forEach((m) => {
      const key = buildModeProfileKey(inst.id, m);
      const modeSpecificList = inst.modePresets?.[getModeKey(m)];
      if (Array.isArray(modeSpecificList) && modeSpecificList.length > 0) {
        next[key] = modeSpecificList;
      } else if (Array.isArray(inst.reagents) && inst.reagents.length > 0) {
        const factor = getModeKey(m).includes("diff") ? 1.15 : 1;
        next[key] = inst.reagents.map((r) => ({
          ...r,
          perSampleVol:
            r.perSampleVol !== undefined
              ? Number((Number(r.perSampleVol) * factor).toFixed(4))
              : r.perSampleVol,
        }));
      }
    });
  });
  return next;
}

function resolveQcForTypeModel(baseQc, typeModelId) {
  const safeBase = baseQc || DEFAULT_FALLBACK_QC;
  const typePreset = INITIAL_PRESETS.qcProfilesByType?.[typeModelId];

  const baseGroups =
    safeBase?.groups && typeof safeBase.groups === "object" ? safeBase.groups : {};

  if (!typePreset?.groups) {
    const fallbackGroups =
      Object.keys(baseGroups).length > 0
        ? baseGroups
        : {
            standard: {
              label: "Standard QC",
              levelsActive: Number(safeBase.levelsActive ?? 2),
              runsPerDay: Number(safeBase.runsPerDay ?? 1),
              levels:
                Array.isArray(safeBase.levels) && safeBase.levels.length > 0
                  ? safeBase.levels.map((lvl) => ({ ...lvl }))
                  : DEFAULT_FALLBACK_QC.levels,
            },
          };

    const activeGroups = Array.isArray(safeBase.activeGroups)
      ? safeBase.activeGroups.filter((k) => Boolean(fallbackGroups[k]))
      : [safeBase.activeGroup || Object.keys(fallbackGroups)[0]];

    const primaryKey = activeGroups[0] || Object.keys(fallbackGroups)[0];
    const primaryGrp = fallbackGroups[primaryKey] || {};

    return {
      ...DEFAULT_FALLBACK_QC,
      ...safeBase,
      groups: fallbackGroups,
      activeGroups,
      activeGroup: primaryKey,
      levelsActive: Number(primaryGrp.levelsActive ?? safeBase.levelsActive ?? 2),
      runsPerDay: Number(primaryGrp.runsPerDay ?? safeBase.runsPerDay ?? 1),
      levels:
        Array.isArray(primaryGrp.levels) && primaryGrp.levels.length > 0
          ? primaryGrp.levels
          : DEFAULT_FALLBACK_QC.levels,
    };
  }

  const mergedGroups = Object.fromEntries(
    Object.entries(typePreset.groups).map(([key, grp]) => {
      const savedGrp = baseGroups[key] || {};
      return [
        key,
        {
          ...grp,
          ...savedGrp,
          label: savedGrp.label || grp.label || key,
          levelsActive: Number(savedGrp.levelsActive ?? grp.levelsActive ?? 2),
          runsPerDay: Number(savedGrp.runsPerDay ?? grp.runsPerDay ?? 1),
          levels:
            Array.isArray(savedGrp.levels) && savedGrp.levels.length > 0
              ? savedGrp.levels.map((lvl) => ({ ...lvl }))
              : (grp.levels || []).map((lvl) => ({ ...lvl })),
        },
      ];
    })
  );

  Object.entries(baseGroups).forEach(([key, savedGrp]) => {
    if (!mergedGroups[key] && savedGrp) {
      mergedGroups[key] = {
        ...savedGrp,
        label: savedGrp.label || key,
        levelsActive: Number(savedGrp.levelsActive ?? 2),
        runsPerDay: Number(savedGrp.runsPerDay ?? 1),
        levels:
          Array.isArray(savedGrp.levels) && savedGrp.levels.length > 0
            ? savedGrp.levels.map((lvl) => ({ ...lvl }))
            : DEFAULT_FALLBACK_QC.levels,
      };
    }
  });

  const activeGroups = Array.isArray(safeBase.activeGroups)
    ? safeBase.activeGroups.filter((k) => Boolean(mergedGroups[k]))
    : mergedGroups[safeBase.activeGroup]
    ? [safeBase.activeGroup]
    : [typePreset.activeGroup];

  const primaryKey = activeGroups[0] || typePreset.activeGroup;
  const primaryGrp = mergedGroups[primaryKey] || {};

  return {
    ...safeBase,
    activeGroups,
    activeGroup: primaryKey,
    groups: mergedGroups,
    levelsActive: Number(primaryGrp.levelsActive ?? safeBase.levelsActive ?? 2),
    runsPerDay: Number(primaryGrp.runsPerDay ?? safeBase.runsPerDay ?? 1),
    levels:
      Array.isArray(primaryGrp.levels) && primaryGrp.levels.length > 0
        ? primaryGrp.levels
        : DEFAULT_FALLBACK_QC.levels,
  };
}

export default function App() {
  const [presets, setPresets] = useState(() => loadCachedPresets(INITIAL_PRESETS));
  const [roleMode, setRoleMode] = useState(() => loadLocalState("ruang_dirui_role_mode", "user"));

  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");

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

  const [masterByInstMode, setMasterByInstMode] = useState(() => {
    const cachedMaster = loadCachedMasterByInstMode();
    const initialMap = {
      ...loadLocalState("ruang_dirui_master_by_inst_mode_v1", {}),
      ...cachedMaster,
    };
    return buildMasterMapFromInstruments(presets.instruments || [], initialMap);
  });

  const [userOverridesByInstMode, setUserOverridesByInstMode] = useState(() =>
    loadLocalState("ruang_dirui_user_overrides_by_inst_mode_v1", {})
  );

  const [masterQc, setMasterQc] = useState(() => {
    const cachedQc = loadCachedMasterQc();
    const localSavedQc = loadLocalState("ruang_dirui_master_qc_v1", null);
    return {
      defaultQc: cachedQc?.defaultQc || localSavedQc?.defaultQc || DEFAULT_FALLBACK_QC,
      byProfile: {
        ...(localSavedQc?.byProfile || {}),
        ...(cachedQc?.byProfile || {}),
      },
      updatedAt: cachedQc?.updatedAt || localSavedQc?.updatedAt || "",
    };
  });

  const masterQcUpdatedAtRef = useRef(masterQc?.updatedAt || "");
  useEffect(() => {
    masterQcUpdatedAtRef.current = masterQc?.updatedAt || "";
  }, [masterQc?.updatedAt]);

  const [userQcOverrideByProfile, setUserQcOverrideByProfile] = useState(() =>
    loadLocalState("ruang_dirui_user_qc_override_v1", {})
  );

  useEffect(() => {
    let isMounted = true;

    syncPresetsFromFirebase(INITIAL_PRESETS)
      .then((mergedPresets) => {
        if (!isMounted) return;
        setPresets(mergedPresets);
        setMasterByInstMode((prev) =>
          buildMasterMapFromInstruments(mergedPresets.instruments || [], prev)
        );
      })
      .catch(() => {
        // Tetap memakai cache / INITIAL_PRESETS jika gagal koneksi
      });

    const unsubscribeInstruments = subscribeInstrumentsFromFirebase(
      INITIAL_PRESETS,
      (mergedPresets, remoteInstruments) => {
        if (!isMounted) return;
        setPresets(mergedPresets);
        setMasterByInstMode((prev) =>
          buildMasterMapFromInstruments(remoteInstruments || mergedPresets.instruments || [], prev)
        );
      }
    );

    const unsubscribeMaster = subscribeMasterProfilesFromFirebase((remoteMaster) => {
      if (!isMounted || !remoteMaster) return;
      setMasterByInstMode((prev) => ({
        ...prev,
        ...remoteMaster,
      }));
      setUserOverridesByInstMode({});
    });

    const unsubscribeMasterQc = subscribeMasterQcFromFirebase((remoteMasterQc) => {
      if (!isMounted || !remoteMasterQc) return;
      const remoteUpdatedAt = Date.parse(remoteMasterQc.updatedAt || 0) || 0;
      const prevUpdatedAt = Date.parse(masterQcUpdatedAtRef.current || 0) || 0;

      setMasterQc((prev) => ({
        defaultQc: remoteMasterQc.defaultQc || prev.defaultQc || DEFAULT_FALLBACK_QC,
        byProfile: {
          ...(prev.byProfile || {}),
          ...(remoteMasterQc.byProfile || {}),
        },
        updatedAt: remoteMasterQc.updatedAt || prev.updatedAt || "",
      }));

      if (remoteUpdatedAt >= prevUpdatedAt) {
        setUserQcOverrideByProfile({});
      }
    });

    return () => {
      isMounted = false;
      if (typeof unsubscribeInstruments === "function") {
        unsubscribeInstruments();
      }
      if (typeof unsubscribeMaster === "function") {
        unsubscribeMaster();
      }
      if (typeof unsubscribeMasterQc === "function") {
        unsubscribeMasterQc();
      }
    };
  }, []);

  const currentProfileKey = buildModeProfileKey(activeInstrument?.id, selectedMode);

  const masterReagentsForMode = useMemo(() => {
    if (masterByInstMode[currentProfileKey]) {
      return masterByInstMode[currentProfileKey];
    }
    const baseReagents = activeInstrument?.reagents || [];
    const factor = getModeKey(selectedMode).includes("diff") ? 1.15 : 1;
    return baseReagents.map((r) => ({
      ...r,
      perSampleVol:
        r.perSampleVol !== undefined
          ? Number((Number(r.perSampleVol) * factor).toFixed(4))
          : r.perSampleVol,
    }));
  }, [masterByInstMode, currentProfileKey, activeInstrument, selectedMode]);

  const currentReagents = useMemo(() => {
    if (roleMode === "admin") {
      return masterReagentsForMode;
    }
    if (userOverridesByInstMode[currentProfileKey]) {
      return userOverridesByInstMode[currentProfileKey];
    }
    return masterReagentsForMode;
  }, [roleMode, masterReagentsForMode, userOverridesByInstMode, currentProfileKey]);

  const activeQcConfig = useMemo(() => {
    const baseQc =
      masterQc?.byProfile?.[currentProfileKey] ||
      masterQc?.defaultQc ||
      DEFAULT_FALLBACK_QC;

    const resolvedBase = resolveQcForTypeModel(baseQc, selectedTypeModelId);

    if (roleMode === "admin") {
      return resolvedBase;
    }
    const userOverride = userQcOverrideByProfile[currentProfileKey];
    if (!userOverride) return resolvedBase;
    return resolveQcForTypeModel(userOverride, selectedTypeModelId);
  }, [masterQc, currentProfileKey, selectedTypeModelId, roleMode, userQcOverrideByProfile]);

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

  const handleChangeQcConfig = (updater) => {
    const rawNext = typeof updater === "function" ? updater(activeQcConfig) : updater;
    const resolvedNext = resolveQcForTypeModel(rawNext, selectedTypeModelId);
    const nextQc = {
      ...resolvedNext,
      levelsActive: Number(resolvedNext?.levelsActive ?? 0),
      runsPerDay: Number(resolvedNext?.runsPerDay ?? 0),
      levels: Array.isArray(resolvedNext?.levels)
        ? resolvedNext.levels.map((lvl) => ({ ...lvl }))
        : [],
    };

    if (roleMode === "admin") {
      const nowIso = new Date().toISOString();
      const updatedMasterQc = {
        defaultQc: nextQc,
        byProfile: {
          ...(masterQc?.byProfile || {}),
          [currentProfileKey]: nextQc,
        },
        updatedAt: nowIso,
      };
      masterQcUpdatedAtRef.current = nowIso;
      setMasterQc(updatedMasterQc);
      saveMasterQcToFirebase(updatedMasterQc).catch((err) => {
        console.error("Gagal simpan Master QC ke Firebase:", err);
      });

      setUserQcOverrideByProfile((prev) => {
        const copy = { ...prev };
        delete copy[currentProfileKey];
        return copy;
      });
    } else {
      setUserQcOverrideByProfile((prev) => ({
        ...prev,
        [currentProfileKey]: nextQc,
      }));
    }
  };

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

  useEffect(() => saveLocalState("ruang_dirui_role_mode", roleMode), [roleMode]);
  useEffect(() => saveLocalState("presets", presets), [presets]);
  useEffect(() => saveLocalState("selectedTypeModelId", selectedTypeModelId), [selectedTypeModelId]);
  useEffect(() => saveLocalState("selectedInstrumentId", activeInstrument?.id || ""), [activeInstrument]);
  useEffect(
    () => saveLocalState("ruang_dirui_master_by_inst_mode_v1", masterByInstMode),
    [masterByInstMode]
  );
  useEffect(
    () => saveLocalState("ruang_dirui_user_overrides_by_inst_mode_v1", userOverridesByInstMode),
    [userOverridesByInstMode]
  );
  useEffect(() => saveLocalState("ruang_dirui_master_qc_v1", masterQc), [masterQc]);
  useEffect(
    () => saveLocalState("ruang_dirui_user_qc_override_v1", userQcOverrideByProfile),
    [userQcOverrideByProfile]
  );
  useEffect(() => saveLocalState("volumeConfig", volumeConfig), [volumeConfig]);
  useEffect(() => saveLocalState("cycleConfig", cycleConfig), [cycleConfig]);
  useEffect(() => saveLocalState("bmhpConfig", bmhpConfig), [bmhpConfig]);
  useEffect(() => saveLocalState("competitorName", competitorName), [competitorName]);
  useEffect(() => saveLocalState("competitorCostPerSample", competitorCostPerSample), [competitorCostPerSample]);

  const handleSelectUserMode = () => {
    setRoleMode("user");
    setPinError("");
  };

  const handleOpenAdminPinModal = () => {
    if (roleMode === "admin") return;
    setPinInput("");
    setPinError("");
    setIsPinModalOpen(true);
  };

  const handleVerifyAdminPin = (e) => {
    e.preventDefault();
    if (pinInput.trim() === ADMIN_PIN) {
      setRoleMode("admin");
      setIsPinModalOpen(false);
      setPinInput("");
      setPinError("");
    } else {
      setPinError("PIN Admin Master salah. Silakan coba lagi.");
    }
  };

  const summary = useMemo(
    () =>
      calculateSampleCost({
        reagents: normalizedReagentsForCalc,
        qcConfig: activeQcConfig,
        cycleConfig: { ...cycleConfig, repeatRatePct: cycleConfig.repeatRatePct },
        bmhpConfig,
        volumeConfig,
      }),
    [normalizedReagentsForCalc, activeQcConfig, cycleConfig, bmhpConfig, volumeConfig]
  );

  const simulationRows = useMemo(
    () =>
      simulateVolumeMultiples(
        {
          reagents: normalizedReagentsForCalc,
          qcConfig: activeQcConfig,
          cycleConfig,
          bmhpConfig,
          volumeConfig,
        },
        [...DEFAULT_PATIENT_MULTIPLES, customMultiple]
      ),
    [normalizedReagentsForCalc, activeQcConfig, cycleConfig, bmhpConfig, volumeConfig, customMultiple]
  );

  const stockProjection = useMemo(
    () =>
      projectStockNeeds({
        reagents: normalizedReagentsForCalc,
        qcConfig: activeQcConfig,
        cycleConfig,
        bmhpConfig,
        volumeConfig,
      }),
    [normalizedReagentsForCalc, activeQcConfig, cycleConfig, bmhpConfig, volumeConfig]
  );

  const handleAddTypeModel = (name) => {
    const id = `type_${Date.now()}`;
    const newType = { id, name };
    setPresets((prev) => ({
      ...prev,
      typeModels: [...prev.typeModels, newType],
    }));
    setSelectedTypeModelId(id);
    saveTypeModelToFirebase(newType).catch((err) => {
      console.error("Gagal simpan Type/Model ke Firebase:", err);
    });
  };

  const handleAddInstrument = (name) => {
    const id = `inst_${Date.now()}`;
    const newInst = {
      id,
      typeModelId: selectedTypeModelId,
      name,
      modes: ["Standard Mode", "CBC", "CBC+DIFF"],
      reagents: [],
      active: true,
    };
    setPresets((prev) => ({
      ...prev,
      instruments: [...prev.instruments, newInst],
    }));
    setSelectedInstrumentId(id);
    setSelectedMode(newInst.modes[0]);
    saveInstrumentToFirebase(newInst).catch((err) => {
      console.error("Gagal simpan Instrument ke Firebase:", err);
    });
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
    saveInstrumentToFirebase(updatedInst).catch((err) => {
      console.error("Gagal simpan Mode ke Firebase:", err);
    });
  };

  const handleAddReagentCatalogName = (name) => {
    setPresets((prev) => ({
      ...prev,
      reagentCatalog: Array.from(new Set([...prev.reagentCatalog, name])),
    }));
    saveReagentCatalogToFirebase(name).catch((err) => {
      console.error("Gagal simpan Katalog Reagen ke Firebase:", err);
    });
  };

  const commitModeReagents = (instId, modeName, nextReagents) => {
    const profileKey = buildModeProfileKey(instId, modeName);

    if (roleMode === "admin") {
      const updatedMaster = {
        ...masterByInstMode,
        [profileKey]: nextReagents,
      };
      setMasterByInstMode(updatedMaster);
      saveMasterProfilesToFirebase(updatedMaster).catch((err) => {
        console.error("Gagal simpan Master Profiles ke Firebase:", err);
      });

      setUserOverridesByInstMode((prev) => {
        const copy = { ...prev };
        delete copy[profileKey];
        return copy;
      });

      const targetInst = presets.instruments.find((i) => i.id === instId);
      if (targetInst) {
        const updatedInst = {
          ...targetInst,
          reagents: nextReagents,
          modePresets: {
            ...(targetInst.modePresets || {}),
            [getModeKey(modeName)]: nextReagents,
          },
        };
        setPresets((prev) => ({
          ...prev,
          instruments: prev.instruments.map((i) => (i.id === instId ? updatedInst : i)),
        }));
        saveInstrumentToFirebase(updatedInst).catch((err) => {
          console.error("Gagal update Instrument reagents ke Firebase:", err);
        });
      }
    } else {
      setUserOverridesByInstMode((prev) => ({
        ...prev,
        [profileKey]: nextReagents,
      }));
    }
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
    const nextReagents = [...currentReagents, newRow];
    commitModeReagents(activeInstrument.id, selectedMode, nextReagents);
  };

  const handleUpdateReagentRow = (rowId, field, value) => {
    if (!activeInstrument) return;
    const nextReagents = currentReagents.map((r) =>
      r.id === rowId ? { ...r, [field]: value } : r
    );
    commitModeReagents(activeInstrument.id, selectedMode, nextReagents);
  };

  const handleRemoveReagentRow = (rowId) => {
    if (!activeInstrument) return;
    const nextReagents = currentReagents.filter((r) => r.id !== rowId);
    commitModeReagents(activeInstrument.id, selectedMode, nextReagents);
  };

  const handleResetModeToMaster = () => {
    setUserOverridesByInstMode((prev) => {
      const copy = { ...prev };
      delete copy[currentProfileKey];
      return copy;
    });
    setUserQcOverrideByProfile((prev) => {
      const copy = { ...prev };
      delete copy[currentProfileKey];
      return copy;
    });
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
    const masterQcRaw = window.localStorage.getItem("dirui_calc_ruang_dirui_master_qc_v1");

    window.localStorage.clear();

    if (catalogCacheRaw) {
      window.localStorage.setItem("dirui_ivd_catalog_cache_v1", catalogCacheRaw);
    }
    if (masterQcRaw) {
      window.localStorage.setItem("dirui_calc_ruang_dirui_master_qc_v1", masterQcRaw);
    }

    const baseCatalog = loadCachedPresets(INITIAL_PRESETS);
    const cachedQc = loadCachedMasterQc();
    setPresets(baseCatalog);
    setUserOverridesByInstMode({});
    setUserQcOverrideByProfile({});
    setMasterQc({
      defaultQc: cachedQc?.defaultQc || DEFAULT_FALLBACK_QC,
      byProfile: cachedQc?.byProfile || {},
      updatedAt: cachedQc?.updatedAt || "",
    });

    setSelectedTypeModelId(baseCatalog.typeModels?.[0]?.id || INITIAL_PRESETS.typeModels[0].id);
    setSelectedInstrumentId(baseCatalog.instruments?.[0]?.id || "");
    setSelectedMode(baseCatalog.instruments?.[0]?.modes?.[0] || "Standard Mode");

    setVolumeConfig({
      samplesPerDay: 50,
      workDaysPerWeek: 7,
      workDaysPerYear: 365,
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

  const hasUserOverrideInMode = Boolean(
    userOverridesByInstMode[currentProfileKey] || userQcOverrideByProfile[currentProfileKey]
  );

  return (
    <div className="min-h-screen bg-gradient-to-b from-red-50/70 via-rose-50/30 to-slate-50 text-slate-900">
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
            <div className="flex items-center rounded-lg bg-red-950/60 p-0.5 text-xs ring-1 ring-white/25">
              <button
                type="button"
                onClick={handleSelectUserMode}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  roleMode === "user"
                    ? "bg-white text-red-900"
                    : "text-red-100 hover:text-white"
                }`}
              >
                <UserCheck className="h-3.5 w-3.5" /> User
              </button>
              <button
                type="button"
                onClick={handleOpenAdminPinModal}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  roleMode === "admin"
                    ? "bg-amber-300 text-red-950 font-bold"
                    : "text-red-100 hover:text-white"
                }`}
                title={roleMode === "admin" ? "Sedang aktif di Admin Master" : "Masukkan PIN Admin Master"}
              >
                {roleMode === "admin" ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                Admin Master
              </button>
            </div>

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

      {isPinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-red-200 bg-white p-5 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-100 text-red-800">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Akses Admin Master
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Masukkan PIN untuk menyetel baseline master Ruang Dirui
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPinModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Tutup modal PIN"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleVerifyAdminPin} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  PIN Admin Master
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (pinError) setPinError("");
                  }}
                  placeholder="Masukkan PIN..."
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-red-700 focus:outline-none"
                />
                {pinError && (
                  <p className="mt-1 text-xs font-semibold text-red-700">{pinError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsPinModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-red-800 px-4 py-1.5 text-xs font-bold text-white hover:bg-red-900"
                >
                  Masuk Admin
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <main id="report-export-area" className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-white px-4 py-3 text-xs shadow-2xs">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 font-bold ${
                roleMode === "admin"
                  ? "bg-amber-100 text-amber-900 ring-1 ring-amber-300"
                  : "bg-red-50 text-red-900 ring-1 ring-red-200"
              }`}
            >
              {roleMode === "admin"
                ? "MODE ADMIN MASTER (Setting Awal Reagen & QC Tersinkron ke Semua User)"
                : "MODE USER (Cukup Ubah Harga, Total Pasien & Mode)"}
            </span>
            <span className="text-slate-600">
              Mode Aktif: <strong className="text-slate-900">{selectedMode}</strong> (tersimpan terpisah per mode)
            </span>
          </div>

          {roleMode === "user" && hasUserOverrideInMode && (
            <button
              type="button"
              onClick={handleResetModeToMaster}
              className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 font-semibold text-red-900 hover:bg-red-100"
            >
              Kembalikan Mode {selectedMode} ke Setting Master
            </button>
          )}
        </div>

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

        {activeTab === "reagent" && (
          <ReagentAndCycleTab
            reagents={currentReagents}
            reagentCatalog={presets.reagentCatalog}
            reagentBreakdown={summary.reagentBreakdown}
            onAddReagentCatalogName={handleAddReagentCatalogName}
            onAddReagentRow={handleAddReagentRow}
            onUpdateReagentRow={handleUpdateReagentRow}
            onRemoveReagentRow={handleRemoveReagentRow}
            qcConfig={activeQcConfig}
            onChangeQcConfig={handleChangeQcConfig}
            cycleConfig={cycleConfig}
            onChangeCycleConfig={setCycleConfig}
            isAdminMaster={roleMode === "admin"}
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
