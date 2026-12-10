export function toBaseVolume(value, unit = "mL") {
  const num = Number(value) || 0;
  switch (unit) {
    case "L":
      return num * 1000;
    case "uL":
    case "µL":
      return num / 1000;
    case "mL":
    case "test":
    case "pcs":
    default:
      return num;
  }
}

export function getEffectiveUnitCost(packPrice, packSize, unit = "mL", yieldPct = 100) {
  const price = Number(packPrice) || 0;
  const basePack = toBaseVolume(packSize, unit);
  const yieldFactor = Math.max(Math.min(Number(yieldPct) || 100, 100), 1) / 100;
  const effectiveCapacity = basePack * yieldFactor;
  if (effectiveCapacity <= 0) return 0;
  return price / effectiveCapacity;
}

export function getTestsPerPack({ packSize, unit = "mL", perSampleVol, yieldPct = 100 }) {
  const basePack = toBaseVolume(packSize, unit);
  const sampleBase = toBaseVolume(perSampleVol, unit);
  const yieldFactor = Math.max(Math.min(Number(yieldPct) || 100, 100), 1) / 100;

  if (basePack <= 0 || sampleBase <= 0) {
    return { theoreticalTestsPerPack: 0, actualTestsPerPack: 0 };
  }

  const theoreticalTestsPerPack = basePack / sampleBase;
  const actualTestsPerPack = theoreticalTestsPerPack * yieldFactor;
  return { theoreticalTestsPerPack, actualTestsPerPack };
}

export function getBmhpItemCosts(
  item,
  { annualPatients = 18250, workDaysPerYear = 365 } = {}
) {
  const safeAnnualPatients = Math.max(Number(annualPatients) || 1, 1);
  const safeWorkDays = Math.max(Number(workDaysPerYear) || 365, 1);
  const mode = item?.allocationMode || "per_sample";
  const packPrice = Math.max(Number(item?.packPrice) || 0, 0);

  if (mode === "periodic_months") {
    const intervalMonths = Math.max(Number(item?.intervalMonths) || 1, 0.1);
    const qtyPerCycle = Math.max(Number(item?.qtyPerCycle) || 1, 0);
    const cyclesPerYear = 12 / intervalMonths;
    const annualCost = packPrice * qtyPerCycle * cyclesPerYear;
    const perSampleCost = annualCost / safeAnnualPatients;

    return {
      mode,
      cyclesPerYear,
      annualCost,
      perSampleCost,
    };
  }

  if (mode === "operating_hours") {
    const lifespanHours = Math.max(Number(item?.lifespanHours) || 1, 1);
    const hoursPerDay = Math.max(Number(item?.hoursPerDay) || 1, 0.1);
    const qtyPerCycle = Math.max(Number(item?.qtyPerCycle) || 1, 0);
    const daysPerCycle = lifespanHours / hoursPerDay;
    const cyclesPerYear = safeWorkDays / daysPerCycle;
    const annualCost = packPrice * qtyPerCycle * cyclesPerYear;
    const perSampleCost = annualCost / safeAnnualPatients;

    return {
      mode,
      daysPerCycle,
      cyclesPerYear,
      annualCost,
      perSampleCost,
    };
  }

  const unitCost = getEffectiveUnitCost(
    packPrice,
    item?.packSize,
    item?.unit || "test",
    item?.yieldPct ?? 100
  );
  const qtyPerSample = Math.max(Number(item?.qtyPerSample) || 0, 0);
  const perSampleCost = unitCost * qtyPerSample;
  const annualCost = perSampleCost * safeAnnualPatients;

  return {
    mode: "per_sample",
    cyclesPerYear: 0,
    annualCost,
    perSampleCost,
  };
}

function calcGroupDailyQcCost(groupObj, fallbackRunsPerDay = 1) {
  if (!groupObj) return 0;
  const activeCount = Math.max(Number(groupObj.levelsActive) || 0, 0);
  const runsPerDay = Math.max(
    Number(groupObj.runsPerDay ?? fallbackRunsPerDay) || 0,
    0
  );
  const activeLevels = (groupObj.levels || []).slice(0, activeCount);

  return activeLevels.reduce((acc, lvl) => {
    const costPerMl = getEffectiveUnitCost(lvl.packPrice, lvl.packSize, "mL", 100);
    const volPerRun = Math.max(Number(lvl.aspirateVol) || 0, 0);
    return acc + costPerMl * volPerRun * runsPerDay;
  }, 0);
}

export function calculateSampleCost({
  reagents = [],
  qcConfig = { levelsActive: 0, runsPerDay: 0, levels: [] },
  cycleConfig = {},
  bmhpConfig = { enabled: false, items: [] },
  volumeConfig = { samplesPerDay: 50, workDaysPerYear: 365 },
}) {
  const samplesPerDay = Math.max(Number(volumeConfig.samplesPerDay) || 1, 1);
  const workDaysPerYear = Math.max(Number(volumeConfig.workDaysPerYear) || 365, 1);
  const annualPatients = samplesPerDay * workDaysPerYear;

  const startupRunsPerDay = Math.max(Number(cycleConfig.startupRunsPerDay) || 0, 0);
  const shutdownRunsPerDay = Math.max(Number(cycleConfig.shutdownRunsPerDay) || 0, 0);
  const maintCostPerCycle = Math.max(Number(cycleConfig.maintCostPerCycle) || 0, 0);
  const maintCyclesPerMonth = Math.max(Number(cycleConfig.maintCyclesPerMonth) || 0, 0);
  const calCostPerSession = Math.max(Number(cycleConfig.calCostPerSession) || 0, 0);
  const calSessionsPerYear = Math.max(Number(cycleConfig.calSessionsPerYear) || 0, 0);
  const repeatRatePct = Math.max(Number(cycleConfig.repeatRatePct) || 0, 0);

  let directPerSample = 0;
  let dailyStartupShutdownCost = 0;

  const reagentBreakdown = reagents.map((r) => {
    const unitCost = getEffectiveUnitCost(r.packPrice, r.packSize, r.unit, r.yieldPct);
    const sampleBase = toBaseVolume(r.perSampleVol, r.unit);
    const startupBase = toBaseVolume(r.startupVol, r.unit);
    const shutdownBase = toBaseVolume(r.shutdownVol, r.unit);

    const perSampleCost = sampleBase * unitCost;
    const dailyCycleCost =
      (startupBase * startupRunsPerDay + shutdownBase * shutdownRunsPerDay) * unitCost;

    directPerSample += perSampleCost;
    dailyStartupShutdownCost += dailyCycleCost;

    const { theoreticalTestsPerPack, actualTestsPerPack } = getTestsPerPack({
      packSize: r.packSize,
      unit: r.unit,
      perSampleVol: r.perSampleVol,
      yieldPct: r.yieldPct,
    });

    const dailyTotalBaseVol =
      sampleBase * samplesPerDay +
      startupBase * startupRunsPerDay +
      shutdownBase * shutdownRunsPerDay;

    return {
      ...r,
      perSampleCost,
      dailyCycleCost,
      dailyTotalBaseVol,
      theoreticalTestsPerPack,
      actualTestsPerPack,
    };
  });

  const startupShutdownPerSample = dailyStartupShutdownCost / samplesPerDay;

  let dailyQcCost = 0;
  const groupsMap = qcConfig?.groups && typeof qcConfig.groups === "object" ? qcConfig.groups : null;
  const activeGroupsList = Array.isArray(qcConfig?.activeGroups) ? qcConfig.activeGroups : [];

  if (groupsMap && activeGroupsList.length > 0) {
    dailyQcCost = activeGroupsList.reduce((sum, grpKey) => {
      const grp = groupsMap[grpKey];
      if (!grp) return sum;
      return sum + calcGroupDailyQcCost(grp, qcConfig?.runsPerDay ?? 1);
    }, 0);
  } else {
    dailyQcCost = calcGroupDailyQcCost(qcConfig, qcConfig?.runsPerDay ?? 0);
  }

  const qcPerSample = dailyQcCost / samplesPerDay;

  const annualMaintCost = maintCostPerCycle * maintCyclesPerMonth * 12;
  const maintPerSample = annualMaintCost / annualPatients;

  const annualCalCost = calCostPerSession * calSessionsPerYear;
  const calibrationPerSample = annualCalCost / annualPatients;

  const basePreRepeat =
    directPerSample +
    startupShutdownPerSample +
    qcPerSample +
    maintPerSample +
    calibrationPerSample;

  const repeatAdjustmentPerSample = basePreRepeat * (repeatRatePct / 100);
  const costWithoutBmhp = basePreRepeat + repeatAdjustmentPerSample;

  let bmhpPerSample = 0;
  const bmhpBreakdown = [];

  if (Array.isArray(bmhpConfig?.items)) {
    bmhpConfig.items.forEach((item) => {
      const isEnabled = item.enabled !== false;
      const calcItem = getBmhpItemCosts(item, { annualPatients, workDaysPerYear });
      bmhpBreakdown.push({
        ...item,
        ...calcItem,
      });
      if (bmhpConfig.enabled && isEnabled) {
        bmhpPerSample += calcItem.perSampleCost;
      }
    });
  }

  const finalCostPerSample = bmhpConfig?.enabled
    ? costWithoutBmhp + bmhpPerSample
    : costWithoutBmhp;

  return {
    samplesPerDay,
    workDaysPerYear,
    annualPatients,
    directPerSample,
    startupShutdownPerSample,
    qcPerSample,
    maintPerSample,
    calibrationPerSample,
    repeatAdjustmentPerSample,
    costWithoutBmhp,
    bmhpPerSample,
    bmhpBreakdown,
    finalCostPerSample,
    reagentBreakdown,
  };
}
