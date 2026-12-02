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

  const activeLevels = (qcConfig.levels || []).slice(0, Number(qcConfig.levelsActive) || 0);
  const qcRunsPerDay = Math.max(Number(qcConfig.runsPerDay) || 0, 0);
  const dailyQcCost = activeLevels.reduce((acc, lvl) => {
    const costPerMl = getEffectiveUnitCost(lvl.packPrice, lvl.packSize, "mL", 100);
    const volPerRun = Math.max(Number(lvl.aspirateVol) || 0, 0);
    return acc + costPerMl * volPerRun * qcRunsPerDay;
  }, 0);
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
  if (bmhpConfig?.enabled && Array.isArray(bmhpConfig.items)) {
    bmhpPerSample = bmhpConfig.items
      .filter((item) => item.enabled !== false)
      .reduce((sum, item) => {
        const unitCost = getEffectiveUnitCost(
          item.packPrice,
          item.packSize,
          item.unit || "test",
          item.yieldPct ?? 100
        );
        const qtyPerSample = Math.max(Number(item.qtyPerSample) || 0, 0);
        return sum + unitCost * qtyPerSample;
      }, 0);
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
    finalCostPerSample,
    reagentBreakdown,
  };
}