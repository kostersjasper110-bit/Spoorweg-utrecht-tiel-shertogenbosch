import {
  MAX_CONSIST_CARS,
  type ConsistCarDescriptor,
  type ConsistLayout,
  type EngineUpgrades,
  type SltUnitVariant,
  type TrainLiveryId,
  type TrainModelId,
  type TrainSpec,
} from './types';

export const DEFAULT_SLT_CONSIST: SltUnitVariant[] = ['slt6'];

export const SLT_CAB_CAR_LEN_M = 18.6;
export const SLT_MID_CAR_LEN_M = 15.6;
export const SLT_GANGWAY_GAP_M = 0.46;
export const SLT_UNIT_COUPLER_GAP_M = 1.12;

export const VIRM_CAR_LEN_M = 25.5;
export const VIRM_GANGWAY_GAP_M = 0.68;

export function getUnitCarCount(unit: SltUnitVariant): 4 | 6 {
  return unit === 'slt4' ? 4 : 6;
}

export function getConsistTotalCars(consist: readonly SltUnitVariant[]): number {
  return consist.reduce((sum, unit) => sum + getUnitCarCount(unit), 0);
}

export function canAddConsistUnit(
  consist: readonly SltUnitVariant[],
  unit: SltUnitVariant,
): boolean {
  return getConsistTotalCars(consist) + getUnitCarCount(unit) <= MAX_CONSIST_CARS;
}

export function normalizeConsist(consist?: readonly SltUnitVariant[]): SltUnitVariant[] {
  if (!consist || consist.length === 0) return [...DEFAULT_SLT_CONSIST];
  const result: SltUnitVariant[] = [];
  let count = 0;
  for (const unit of consist) {
    const valid: SltUnitVariant = unit === 'slt4' ? 'slt4' : 'slt6';
    const cars = getUnitCarCount(valid);
    if (count + cars <= MAX_CONSIST_CARS) {
      result.push(valid);
      count += cars;
    }
  }
  return result.length > 0 ? result : [...DEFAULT_SLT_CONSIST];
}

export function formatConsistLabel(consist: readonly SltUnitVariant[]): string {
  const norm = normalizeConsist(consist);
  const total = getConsistTotalCars(norm);
  const parts = norm.map((u) => (u === 'slt4' ? 'SLT-4' : 'SLT-6')).join(' + ');
  return `${parts} (${total} bakken)`;
}

export function getConsistLayout(consistInput?: readonly SltUnitVariant[]): ConsistLayout {
  const consist = normalizeConsist(consistInput);
  const cars: ConsistCarDescriptor[] = [];

  let globalIndex = 0;
  let prevOffsetM = 0;
  let prevLenM = 0;

  const totalCars = getConsistTotalCars(consist);

  for (let uIdx = 0; uIdx < consist.length; uIdx++) {
    const unitSize = getUnitCarCount(consist[uIdx]);
    for (let cInUnit = 0; cInUnit < unitSize; cInUnit++) {
      const isUnitFrontCab = cInUnit === 0;
      const isUnitRearCab = cInUnit === unitSize - 1;
      const lengthM = isUnitFrontCab || isUnitRearCab ? SLT_CAB_CAR_LEN_M : SLT_MID_CAR_LEN_M;
      const bogieHalfSpanM = isUnitFrontCab || isUnitRearCab ? 6.1 : 5.3;

      let connectionToPrev: 'none' | 'gangway' | 'coupler' = 'none';
      let offsetM = 0;
      if (globalIndex > 0) {
        connectionToPrev = isUnitFrontCab ? 'coupler' : 'gangway';
        const gap = connectionToPrev === 'coupler' ? SLT_UNIT_COUPLER_GAP_M : SLT_GANGWAY_GAP_M;
        offsetM = prevOffsetM + prevLenM * 0.5 + gap + lengthM * 0.5;
      }

      cars.push({
        globalIndex,
        unitIndex: uIdx,
        carInUnitIndex: cInUnit,
        unitSize,
        lengthM,
        bogieHalfSpanM,
        offsetM,
        isUnitFrontCab,
        isUnitRearCab,
        isTrainLead: globalIndex === 0,
        isTrainTail: globalIndex === totalCars - 1,
        connectionToPrev,
        hasPantograph: cInUnit === 1,
        classNumber: isUnitFrontCab ? 1 : 2,
      });

      prevOffsetM = offsetM;
      prevLenM = lengthM;
      globalIndex += 1;
    }
  }

  const first = cars[0];
  const last = cars[cars.length - 1];
  const totalLengthM = last.offsetM + first.lengthM * 0.5 + last.lengthM * 0.5;

  return {
    consist,
    totalCars,
    totalLengthM,
    leadCarLengthM: first.lengthM,
    cars,
  };
}

export function getTrainLayout(
  trainModel: TrainModelId,
  consistInput?: readonly SltUnitVariant[],
): ConsistLayout {
  if (trainModel === 'virm') {
    const cars: ConsistCarDescriptor[] = [];
    for (let i = 0; i < 4; i++) {
      cars.push({
        globalIndex: i,
        unitIndex: 0,
        carInUnitIndex: i,
        unitSize: 4,
        lengthM: VIRM_CAR_LEN_M,
        bogieHalfSpanM: 8.95,
        offsetM: i * (VIRM_CAR_LEN_M + VIRM_GANGWAY_GAP_M),
        isUnitFrontCab: i === 0,
        isUnitRearCab: i === 3,
        isTrainLead: i === 0,
        isTrainTail: i === 3,
        connectionToPrev: i === 0 ? 'none' : 'gangway',
        hasPantograph: i === 1,
        classNumber: i === 1 ? 1 : 2,
      });
    }
    const last = cars[cars.length - 1];
    return {
      consist: ['slt4'],
      totalCars: 4,
      totalLengthM: last.offsetM + VIRM_CAR_LEN_M,
      leadCarLengthM: VIRM_CAR_LEN_M,
      cars,
    };
  }
  return getConsistLayout(consistInput);
}

export const DEFAULT_UPGRADES: EngineUpgrades = {
  tractionLevel: 1,
  brakeLevel: 1,
  topSpeedLevel: 1,
  comfortLevel: 1,
  unlockedVirm: true,
  credits: 450,
  bestScore: 0,
  completedInitial: false,
  completedFull: false,
};

export const VIRM_UNLOCK_COST = 900;

export function getUpgradeCost(currentLevel: number): number {
  if (currentLevel >= 5) return 0;
  return 250 * currentLevel;
}

export function getTrainSpec(
  model: TrainModelId,
  livery: TrainLiveryId,
  consistInput?: readonly SltUnitVariant[],
): TrainSpec {
  if (model === 'virm') {
    return {
      id: 'virm',
      livery: livery === 'slt_sprinter' ? 'virm_flow' : livery,
      consist: ['slt4'],
      name: livery === 'virm_classic' ? 'NS VIRM Klassiek' : 'NS VIRM Flow',
      subtitle: 'Intercity Dubbeldekker · 4 bakken · Ut ↔ Ht',
      massKg: 215000,
      basePowerKw: 2200,
      baseMaxForceN: 195000,
      baseBrakeForceN: 225000,
      baseMaxSpeedKmh: 145,
      passengerCapacity: 420,
      carCount: 4,
      carLengthM: VIRM_CAR_LEN_M,
      totalLengthM: 104.04,
      bodyHeightM: 4.55,
      doubleDeck: true,
      farePerPassenger: 14,
    };
  }

  const layout = getConsistLayout(consistInput);
  let massKg = 0;
  let basePowerKw = 0;
  let baseMaxForceN = 0;
  let baseBrakeForceN = 0;
  let passengerCapacity = 0;

  for (const unit of layout.consist) {
    if (unit === 'slt4') {
      massKg += 122000;
      basePowerKw += 1350;
      baseMaxForceN += 135000;
      baseBrakeForceN += 155000;
      passengerCapacity += 210;
    } else {
      massKg += 168000;
      basePowerKw += 1850;
      baseMaxForceN += 185000;
      baseBrakeForceN += 215000;
      passengerCapacity += 320;
    }
  }

  return {
    id: 'slt',
    livery: 'slt_sprinter',
    consist: layout.consist,
    name: `NS ${formatConsistLabel(layout.consist)}`,
    subtitle: `Sprinter Lighttrain · ${Math.round(layout.totalLengthM)} m · ${layout.consist.length} stel${layout.consist.length > 1 ? 'len' : ''}`,
    massKg,
    basePowerKw,
    baseMaxForceN,
    baseBrakeForceN,
    baseMaxSpeedKmh: 140,
    passengerCapacity,
    carCount: layout.totalCars,
    carLengthM: layout.leadCarLengthM,
    totalLengthM: layout.totalLengthM,
    bodyHeightM: 3.85,
    doubleDeck: false,
    farePerPassenger: 10,
  };
}

export function getUpgradedTrainStats(spec: TrainSpec, upgrades: EngineUpgrades) {
  const tractionMult = 1 + (upgrades.tractionLevel - 1) * 0.16;
  const brakeMult = 1 + (upgrades.brakeLevel - 1) * 0.15;
  const topSpeedBonusKmh = (upgrades.topSpeedLevel - 1) * 10;
  const boardingSpeedMult = 1 + (upgrades.comfortLevel - 1) * 0.25;
  const fareBonusMult = 1 + (upgrades.comfortLevel - 1) * 0.12;

  return {
    powerW: spec.basePowerKw * 1000 * tractionMult,
    maxForceN: spec.baseMaxForceN * tractionMult,
    brakeForceN: spec.baseBrakeForceN * brakeMult,
    maxSpeedKmh: spec.baseMaxSpeedKmh + topSpeedBonusKmh,
    boardingSpeedMult,
    fareBonusMult,
  };
}

const STORAGE_KEY = 'spoorweg_utrecht_tiel_upgrades_v1';

export function loadUpgrades(): EngineUpgrades {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_UPGRADES };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UPGRADES };
    const parsed = JSON.parse(raw) as Partial<EngineUpgrades>;
    return {
      tractionLevel: 1,
      brakeLevel: 1,
      topSpeedLevel: 1,
      comfortLevel: 1,
      unlockedVirm: true,
      credits: Math.max(0, Number(parsed.credits ?? 0)),
      bestScore: Math.max(0, Number(parsed.bestScore ?? 0)),
      completedInitial: Boolean(parsed.completedInitial),
      completedFull: Boolean(parsed.completedFull),
    };
  } catch {
    return { ...DEFAULT_UPGRADES };
  }
}

export function saveUpgrades(upgrades: EngineUpgrades): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(upgrades));
  } catch {
    // Ignore storage quota errors
  }
}
