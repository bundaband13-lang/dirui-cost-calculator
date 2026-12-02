import { calculateSampleCost, toBaseVolume } from "./costCalculator";

export const DEFAULT_PATIENT_MULTIPLES = [10, 30, 50, 100, 150, 200];

export function simulateVolumeMultiples(baseParams, multiples = DEFAULT_PATIENT_MULTIPLES) {
  const uniqueMultiples = Array.from(
    new Set(
      (multiples || [])
        .map((m) => Math.max(Number(m) || 0, 0))
        .filter((m) => m > 0)
    )
  ).sort((a, b) => a - b);

  return uniqueMultiples.map((samplesPerDay) => {
    const calc = calculateSampleCost({
      ...baseParams,
      volumeConfig: {
        ...(baseParams.volumeConfig || {}),
        samplesPerDay,
      },
    });
    return {
      samplesPerDay,
      costWithoutBmhp: calc.costWithoutBmhp,
      bmhpPerSample: calc.bmhpPerSample,
      finalCostPerSample: calc.finalCostPerSample,
    };
  });
}

export function projectStockNeeds({
  reagents = [],
  qcConfig,
  cycleConfig,
  bmhpConfig,
  volumeConfig = { samplesPerDay: 50, workDaysPerYear: 365 },
}) {
  const workDaysPerYear = Math.max(Number(volumeConfig.workDaysPerYear) || 365, 1);
  const days1Month = workDaysPerYear / 12;
  const days3Months = (workDaysPerYear / 12) * 3;

  const calc = calculateSampleCost({
    reagents,
    qcConfig,
    cycleConfig,
    bmhpConfig,
    volumeConfig,
  });

  let totalReagentCost1Month = 0;
  let totalReagentCost3Months = 0;

  const reagentStock = calc.reagentBreakdown.map((r) => {
    const unit = r.unit || "mL";
    const dailyBaseVol = r.dailyTotalBaseVol || 0;
    const vol1MonthBase = dailyBaseVol * days1Month;
    const vol3MonthsBase = dailyBaseVol * days3Months;

    const packBase = Math.max(toBaseVolume(r.packSize, unit), 1);
    const yieldFactor = Math.max(Math.min(Number(r.yieldPct) || 100, 100), 1) / 100;
    const effectivePackBase = packBase * yieldFactor;

    const packs1MonthExact = vol1MonthBase / effectivePackBase;
    const packs3MonthsExact = vol3MonthsBase / effectivePackBase;

    const packs1MonthOrder = Math.max(Math.ceil(packs1MonthExact), 0);
    const packs3MonthsOrder = Math.max(Math.ceil(packs3MonthsExact), 0);

    const packPrice = Number(r.packPrice) || 0;
    const cost1Month = packs1MonthOrder * packPrice;
    const cost3Months = packs3MonthsOrder * packPrice;

    totalReagentCost1Month += cost1Month;
    totalReagentCost3Months += cost3Months;

    const fromBase = (baseVal) => {
      if (unit === "L") return baseVal / 1000;
      if (unit === "uL" || unit === "µL") return baseVal * 1000;
      return baseVal;
    };

    return {
      id: r.id,
      name: r.name,
      unit,
      dailyTotalVol: fromBase(dailyBaseVol),
      vol1Month: fromBase(vol1MonthBase),
      vol3Months: fromBase(vol3MonthsBase),
      packs1MonthExact,
      packs3MonthsExact,
      packs1MonthOrder,
      packs3MonthsOrder,
      cost1Month,
      cost3Months,
    };
  });

  const samplesPerDay = Math.max(Number(volumeConfig.samplesPerDay) || 1, 1);
  const bmhpStock = (bmhpConfig?.items || []).map((item) => {
    const qtyPerSample = Math.max(Number(item.qtyPerSample) || 0, 0);
    const yieldFactor = Math.max(Math.min(Number(item.yieldPct) || 100, 100), 1) / 100;
    const packSize = Math.max(Number(item.packSize) || 1, 1);
    const effectivePack = packSize * yieldFactor;
    const packPrice = Number(item.packPrice) || 0;

    const qty1Month = qtyPerSample * samplesPerDay * days1Month;
    const qty3Months = qtyPerSample * samplesPerDay * days3Months;

    const packs1MonthOrder = Math.max(Math.ceil(qty1Month / effectivePack), 0);
    const packs3MonthsOrder = Math.max(Math.ceil(qty3Months / effectivePack), 0);

    return {
      ...item,
      qty1Month,
      qty3Months,
      packs1MonthOrder,
      packs3MonthsOrder,
      cost1Month: packs1MonthOrder * packPrice,
      cost3Months: packs3MonthsOrder * packPrice,
    };
  });

  return {
    days1Month,
    days3Months,
    reagentStock,
    bmhpStock,
    totalReagentCost1Month,
    totalReagentCost3Months,
  };
}