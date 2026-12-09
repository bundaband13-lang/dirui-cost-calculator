import { collection, doc, getDocs, onSnapshot, setDoc } from "firebase/firestore";
import { db } from "../firebase";

const CACHE_KEY = "dirui_ivd_catalog_cache_v1";
const MASTER_PROFILES_DOC_REF = () => doc(db, "ruang_dirui_master", "reagents_by_mode");
const MASTER_QC_DOC_REF = () => doc(db, "ruang_dirui_master", "qc_config");

export function loadLocalState(key, fallbackValue) {
  try {
    const raw = localStorage.getItem(`dirui_calc_${key}`);
    return raw !== null ? JSON.parse(raw) : fallbackValue;
  } catch {
    return fallbackValue;
  }
}

export function saveLocalState(key, value) {
  try {
    localStorage.setItem(`dirui_calc_${key}`, JSON.stringify(value));
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi
  }
}

function readRawCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) {
      return {
        instruments: [],
        reagents: [],
        typeModels: [],
        reagentCatalog: [],
        masterByInstMode: {},
        masterQc: {
          defaultQc: null,
          byProfile: {},
        },
      };
    }
    const parsed = JSON.parse(raw);
    return {
      instruments: Array.isArray(parsed.instruments) ? parsed.instruments : [],
      reagents: Array.isArray(parsed.reagents) ? parsed.reagents : [],
      typeModels: Array.isArray(parsed.typeModels) ? parsed.typeModels : [],
      reagentCatalog: Array.isArray(parsed.reagentCatalog) ? parsed.reagentCatalog : [],
      masterByInstMode:
        parsed.masterByInstMode && typeof parsed.masterByInstMode === "object"
          ? parsed.masterByInstMode
          : {},
      masterQc:
        parsed.masterQc && typeof parsed.masterQc === "object"
          ? {
              defaultQc: parsed.masterQc.defaultQc || null,
              byProfile:
                parsed.masterQc.byProfile && typeof parsed.masterQc.byProfile === "object"
                  ? parsed.masterQc.byProfile
                  : {},
            }
          : {
              defaultQc: null,
              byProfile: {},
            },
    };
  } catch {
    return {
      instruments: [],
      reagents: [],
      typeModels: [],
      reagentCatalog: [],
      masterByInstMode: {},
      masterQc: {
        defaultQc: null,
        byProfile: {},
      },
    };
  }
}

function writeRawCache(cacheObj) {
  try {
    localStorage.setItem(
      CACHE_KEY,
      JSON.stringify({
        ...cacheObj,
        syncedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi
  }
}

function mergeItemsById(baseItems = [], remoteItems = []) {
  const map = new Map();

  for (const item of baseItems) {
    if (!item?.id) continue;
    map.set(item.id, {
      ...item,
      active: item.active ?? true,
      reagents: Array.isArray(item.reagents) ? [...item.reagents] : [],
    });
  }

  for (const remote of remoteItems) {
    if (!remote?.id) continue;
    const prev = map.get(remote.id) || {};
    const prevUpdated = Date.parse(prev.updatedAt || 0) || 0;
    const remUpdated = Date.parse(remote.updatedAt || 0) || 0;

    // Jika dokumen remote punya timestamp lebih baru atau sama, utamakan data remote
    const chosenReagents = Array.isArray(remote.reagents)
      ? remote.reagents
      : Array.isArray(prev.reagents)
      ? prev.reagents
      : [];

    const chosenModes = Array.isArray(remote.modes)
      ? remote.modes
      : Array.isArray(prev.modes)
      ? prev.modes
      : undefined;

    map.set(remote.id, {
      ...prev,
      ...remote,
      ...(chosenModes ? { modes: chosenModes } : {}),
      reagents: chosenReagents,
      updatedAt:
        remUpdated >= prevUpdated
          ? remote.updatedAt || prev.updatedAt || new Date().toISOString()
          : prev.updatedAt,
    });
  }

  return Array.from(map.values()).filter((item) => item.active !== false);
}

function attachRemoteReagentsToInstruments(instruments = [], remoteReagents = []) {
  const activeRemoteReagents = (remoteReagents || []).filter(
    (r) => r && r.active !== false
  );

  return instruments.map((inst) => {
    const existingReagents = Array.isArray(inst.reagents) ? inst.reagents : [];
    const reagentMap = new Map();

    for (const r of existingReagents) {
      if (r?.id) reagentMap.set(r.id, r);
    }

    for (const rem of activeRemoteReagents) {
      const matchByInstrument =
        rem.instrumentId &&
        (rem.instrumentId === inst.id ||
          rem.instrumentId.replace(/-/g, "_") === inst.id.replace(/-/g, "_"));
      const matchByType =
        !rem.instrumentId && rem.typeModelId && rem.typeModelId === inst.typeModelId;

      if (matchByInstrument || matchByType) {
        const normalizedReagent = {
          ...rem,
          packSize: Number(rem.packSize ?? 1),
          packPrice: Number(rem.packPrice ?? rem.price ?? 0),
          unit: rem.unit || "test",
          yieldPct: Number(rem.yieldPct ?? 95),
          startupVol: Number(rem.startupVol ?? 0),
          shutdownVol: Number(rem.shutdownVol ?? 0),
          perSampleVol: Number(rem.perSampleVol ?? 1),
        };
        const prev = reagentMap.get(normalizedReagent.id) || {};
        reagentMap.set(normalizedReagent.id, { ...prev, ...normalizedReagent });
      }
    }

    return {
      ...inst,
      reagents: Array.from(reagentMap.values()),
    };
  });
}

export function buildMergedPresets(
  initialPresets,
  remoteInstruments = [],
  remoteReagents = [],
  remoteTypeModels = [],
  remoteReagentCatalog = []
) {
  const baseInstruments = Array.isArray(initialPresets?.instruments)
    ? initialPresets.instruments
    : [];

  const mergedInstruments = mergeItemsById(baseInstruments, remoteInstruments);
  const finalInstruments = attachRemoteReagentsToInstruments(mergedInstruments, remoteReagents);

  const typeMap = new Map();
  (initialPresets?.typeModels || []).forEach((t) => t?.id && typeMap.set(t.id, t));
  (remoteTypeModels || []).forEach((t) => t?.id && typeMap.set(t.id, t));

  const catalogSet = new Set([
    ...(initialPresets?.reagentCatalog || []),
    ...(remoteReagentCatalog || []),
  ]);

  return {
    ...initialPresets,
    typeModels: Array.from(typeMap.values()),
    instruments: finalInstruments,
    reagentCatalog: Array.from(catalogSet),
  };
}

export function loadCachedPresets(initialPresets) {
  const parsed = readRawCache();
  return buildMergedPresets(
    initialPresets,
    parsed.instruments,
    parsed.reagents,
    parsed.typeModels,
    parsed.reagentCatalog
  );
}

export function loadCachedMasterByInstMode() {
  const parsed = readRawCache();
  return parsed.masterByInstMode || {};
}

export function loadCachedMasterQc() {
  const parsed = readRawCache();
  return (
    parsed.masterQc || {
      defaultQc: null,
      byProfile: {},
    }
  );
}

export async function syncPresetsFromFirebase(initialPresets) {
  const [instSnap, reagSnap, typeSnap, catSnap] = await Promise.all([
    getDocs(collection(db, "dirui_instruments")),
    getDocs(collection(db, "dirui_reagents")),
    getDocs(collection(db, "dirui_type_models")).catch(() => null),
    getDocs(collection(db, "dirui_reagent_catalog")).catch(() => null),
  ]);

  const remoteInstruments = instSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  }));

  const remoteReagents = reagSnap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
  }));

  const remoteTypeModels = typeSnap
    ? typeSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
    : [];

  const remoteReagentCatalog = catSnap
    ? catSnap.docs.map((d) => d.data()?.name || d.id).filter(Boolean)
    : [];

  const prevCache = readRawCache();
  const mergedCacheInstruments = mergeItemsById(prevCache.instruments, remoteInstruments);
  const mergedCacheReagents = mergeItemsById(prevCache.reagents, remoteReagents);

  const typeMap = new Map((prevCache.typeModels || []).map((t) => [t.id, t]));
  remoteTypeModels.forEach((t) => t?.id && typeMap.set(t.id, t));
  const mergedTypeModels = Array.from(typeMap.values());

  const mergedCatalog = Array.from(
    new Set([...(prevCache.reagentCatalog || []), ...remoteReagentCatalog])
  );

  writeRawCache({
    ...prevCache,
    instruments: mergedCacheInstruments,
    reagents: mergedCacheReagents,
    typeModels: mergedTypeModels,
    reagentCatalog: mergedCatalog,
  });

  return buildMergedPresets(
    initialPresets,
    mergedCacheInstruments,
    mergedCacheReagents,
    mergedTypeModels,
    mergedCatalog
  );
}

export function subscribeInstrumentsFromFirebase(initialPresets, onUpdate) {
  return onSnapshot(
    collection(db, "dirui_instruments"),
    (snap) => {
      const remoteInstruments = snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      }));

      const prevCache = readRawCache();
      const mergedCacheInstruments = mergeItemsById(prevCache.instruments, remoteInstruments);

      writeRawCache({
        ...prevCache,
        instruments: mergedCacheInstruments,
      });

      const mergedPresets = buildMergedPresets(
        initialPresets,
        mergedCacheInstruments,
        prevCache.reagents,
        prevCache.typeModels,
        prevCache.reagentCatalog
      );

      if (typeof onUpdate === "function") {
        onUpdate(mergedPresets, remoteInstruments);
      }
    },
    () => {
      // Tetap memakai cache lokal jika koneksi terputus
    }
  );
}

export async function saveMasterProfilesToFirebase(masterByInstMode) {
  if (!masterByInstMode || typeof masterByInstMode !== "object") return;
  const cache = readRawCache();
  writeRawCache({
    ...cache,
    masterByInstMode,
  });

  await setDoc(
    MASTER_PROFILES_DOC_REF(),
    {
      masterByInstMode,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export function subscribeMasterProfilesFromFirebase(onUpdate) {
  return onSnapshot(
    MASTER_PROFILES_DOC_REF(),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() || {};
      const remoteMaster =
        data.masterByInstMode && typeof data.masterByInstMode === "object"
          ? data.masterByInstMode
          : {};

      const cache = readRawCache();
      writeRawCache({
        ...cache,
        masterByInstMode: remoteMaster,
      });

      if (typeof onUpdate === "function") {
        onUpdate(remoteMaster);
      }
    },
    () => {
      // Tetap memakai cache lokal jika koneksi terputus
    }
  );
}

export async function saveMasterQcToFirebase(masterQcData) {
  if (!masterQcData || typeof masterQcData !== "object") return;
  const normalizedMasterQc = {
    defaultQc: masterQcData.defaultQc || null,
    byProfile:
      masterQcData.byProfile && typeof masterQcData.byProfile === "object"
        ? masterQcData.byProfile
        : {},
  };

  const cache = readRawCache();
  writeRawCache({
    ...cache,
    masterQc: normalizedMasterQc,
  });

  await setDoc(
    MASTER_QC_DOC_REF(),
    {
      ...normalizedMasterQc,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export function subscribeMasterQcFromFirebase(onUpdate) {
  return onSnapshot(
    MASTER_QC_DOC_REF(),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() || {};
      const remoteMasterQc = {
        defaultQc: data.defaultQc || null,
        byProfile:
          data.byProfile && typeof data.byProfile === "object" ? data.byProfile : {},
      };

      const cache = readRawCache();
      writeRawCache({
        ...cache,
        masterQc: remoteMasterQc,
      });

      if (typeof onUpdate === "function") {
        onUpdate(remoteMasterQc);
      }
    },
    () => {
      // Tetap memakai cache lokal jika koneksi terputus
    }
  );
}

export async function saveInstrumentToFirebase(instrument) {
  if (!instrument?.id) return;
  const cache = readRawCache();
  const nextInstruments = mergeItemsById(cache.instruments, [instrument]);
  writeRawCache({ ...cache, instruments: nextInstruments });

  await setDoc(
    doc(db, "dirui_instruments", instrument.id),
    {
      ...instrument,
      active: instrument.active ?? true,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function saveTypeModelToFirebase(typeModel) {
  if (!typeModel?.id) return;
  const cache = readRawCache();
  const typeMap = new Map(cache.typeModels.map((t) => [t.id, t]));
  typeMap.set(typeModel.id, typeModel);
  writeRawCache({ ...cache, typeModels: Array.from(typeMap.values()) });

  await setDoc(
    doc(db, "dirui_type_models", typeModel.id),
    {
      ...typeModel,
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export async function saveReagentCatalogToFirebase(name) {
  if (!name) return;
  const cache = readRawCache();
  const catalogSet = new Set([...cache.reagentCatalog, name]);
  writeRawCache({ ...cache, reagentCatalog: Array.from(catalogSet) });

  const docId = String(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_");
  if (docId) {
    await setDoc(
      doc(db, "dirui_reagent_catalog", docId),
      {
        name,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  }
}
