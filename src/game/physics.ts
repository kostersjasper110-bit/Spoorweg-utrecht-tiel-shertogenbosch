import {
  DEN_BOSCH_END_M,
  findSwitchZoneAt,
  FULL_ROUTE_END_M,
  getActiveTrackPose,
  getActiveTrackRole,
  getBranchForRoute,
  getCrossingsForRoute,
  getDefaultDestinationForOrigin,
  getPlatformBoundsS,
  getPlatformDoorSide,
  getSpeedLimitAt,
  getStationsForSegment,
  isInPlatformStopZone,
  SCENARIO_1_DELAYED_TRAIN_S,
  STATIONS_FULL,
  SWITCH_1_TO_2_TIEL_END_M,
  SWITCH_1_TO_2_TIEL_START_M,
  SWITCH_2_TO_1_END_M,
  SWITCH_2_TO_1_START_M,
  SWITCH_4_TO_2_END_M,
  SWITCH_4_TO_2_START_M,
  SWITCH_CASTELLUM_REJOIN_END_M,
  SWITCH_CASTELLUM_REJOIN_START_M,
  SWITCH_CUL_CROSS_END_M,
  SWITCH_CUL_CROSS_START_M,
  SWITCH_ZONES,
  type SwitchZoneDef,
} from './routeData';
import {
  getConsistLayout,
  getConsistTotalCars,
  getTrainLayout,
  getTrainSpec,
  getUnitCarCount,
  getUpgradedTrainStats,
  normalizeConsist,
} from './storage';
import type {
  CorridorBranch,
  CrossingState,
  EngineUpgrades,
  HornTone,
  RouteMode,
  ScenarioId,
  ScenarioPhase,
  SignalAspect,
  SimulationState,
  SltUnitVariant,
  StopEventFeedback,
  TimeOfDay,
  TrackRole,
  TrainLiveryId,
  TrainModelId,
  WeatherType,
} from './types';

export const MIN_STATION_DWELL_S = 40;

export interface StepInput {
  dt: number;
  throttleDelta: number; // -1..1 rate from keys
  setThrottle?: number; // direct notch target from UI slider
  hornPressed: boolean;
  hornTone?: HornTone;
  doorsTogglePressed: boolean;
  emergencyBrakePressed: boolean;
  wipersTogglePressed?: boolean;
  lightsTogglePressed?: boolean;
  interiorLightsTogglePressed?: boolean;
  redSignalDistAheadM?: number;
  nextSignalAspect?: SignalAspect;
  nextSignalDistAheadM?: number;
  passedSignalAspect?: SignalAspect;
  leadTrainGapM?: number;
  couplingPressed?: boolean;
  couplingTargetDistM?: number;
  couplingTargetConsist?: SltUnitVariant[];
}

export function getWeatherAdhesion(weather: WeatherType): number {
  switch (weather) {
    case 'clear':
      return 1.0;
    case 'golden_dusk':
      return 0.98;
    case 'morning_mist':
      return 0.9;
    case 'rain':
      return 0.78;
    case 'storm':
      return 0.64;
  }
}

function capConsistMaxCars(consist: readonly SltUnitVariant[], maxCars: number): SltUnitVariant[] {
  const norm = normalizeConsist(consist);
  const res: SltUnitVariant[] = [];
  let sum = 0;
  for (const unit of norm) {
    const c = getUnitCarCount(unit);
    if (sum + c <= maxCars) {
      res.push(unit);
      sum += c;
    }
  }
  return res.length > 0 ? res : ['slt4'];
}

export function computeScenarioCouplerGapM(
  playerDistM: number,
  playerConsist: readonly SltUnitVariant[],
  targetDistM = SCENARIO_1_DELAYED_TRAIN_S,
  targetConsist: readonly SltUnitVariant[] = ['slt4'],
): number {
  const playerLayout = getConsistLayout(playerConsist);
  const targetLayout = getConsistLayout(targetConsist);
  const targetTailM = targetDistM + (targetLayout.totalLengthM - targetLayout.leadCarLengthM * 0.5);
  const playerNoseM = playerDistM - playerLayout.leadCarLengthM * 0.5;
  return playerNoseM - targetTailM;
}

export function canTriggerScenarioCoupling(
  sim: Pick<SimulationState, 'scenarioId' | 'scenarioCoupled' | 'distanceM' | 'speedMs' | 'consist' | 'doorsOpen'>,
  targetDistM = SCENARIO_1_DELAYED_TRAIN_S,
  targetConsist: readonly SltUnitVariant[] = ['slt4'],
): boolean {
  if (sim.scenarioId !== 'scenario_1' || sim.scenarioCoupled || sim.doorsOpen) return false;
  const gapM = computeScenarioCouplerGapM(sim.distanceM, sim.consist, targetDistM, targetConsist);
  return gapM >= -1.0 && gapM <= 8.5 && sim.speedMs * 3.6 <= 14;
}

export function performScenarioCoupling(
  sim: SimulationState,
  targetDistM = SCENARIO_1_DELAYED_TRAIN_S,
  targetConsist: readonly SltUnitVariant[] = ['slt4'],
): void {
  const combined = normalizeConsist([...targetConsist, ...sim.consist]);
  sim.consist = combined;
  sim.distanceM = targetDistM;
  sim.speedMs = 0;
  sim.throttle = 0;
  sim.emergencyBrake = false;
  sim.atbIntervening = false;
  sim.overspeedSeconds = 0;
  sim.scenarioCoupled = true;
  sim.scenarioPhase = 'cross_to_left_track';
  const culStation = STATIONS_FULL.find((s) => s.id === 'culemborg');
  if (culStation) {
    sim.doorSide = getPlatformDoorSide(
      culStation,
      sim.trainModel,
      sim.direction,
      getActiveTrackRole(sim.trainModel, sim.direction, culStation.distanceM, sim.scenarioId, sim.branch),
      sim.branch,
    );
  }
}

export function getScenario1Instruction(
  phase: ScenarioPhase,
  coupled: boolean,
  distanceM: number,
): string {
  if (!coupled) {
    if (distanceM > 22400) {
      return 'Scenario 1: Rijd vanaf Tiel naar Culemborg; een vertraagde SLT-4 staat daar vast.';
    }
    if (distanceM > 20820) {
      return 'Nader Culemborg voorzichtig (<30 km/u) om aan te koppelen op de SLT-4.';
    }
    return 'Koppel aan achterop de stilstaande SLT-4 bij Culemborg ([G] of rijd zacht tot aan de koppeling).';
  }
  if (phase === 'cross_to_left_track') {
    return 'Gekoppeld! Rijd uit de voorcabine weg en neem het wissel naar het LINKERSPOOR (80 km/u).';
  }
  if (phase === 'left_track_bridge_to_castellum') {
    return 'Rijd op het LINKERSPOOR over Spoorbrug Culemborg door t/m Houten Castellum.';
  }
  if (phase === 'back_to_right_to_utrecht') {
    return 'Na Houten Castellum via het wissel terug naar het RECHTERspoor richting Utrecht Centraal.';
  }
  return 'Scenario 1 voltooid op Utrecht Centraal!';
}

export function createInitialSimulation(params: {
  routeMode: RouteMode;
  scenarioId?: ScenarioId;
  originStationId?: string;
  destinationStationId?: string;
  trainModel: TrainModelId;
  consist?: SltUnitVariant[];
  livery: TrainLiveryId;
  weather: WeatherType;
  timeOfDay?: TimeOfDay;
}): SimulationState {
  const scenarioId: ScenarioId = params.scenarioId ?? 'free_drive';
  const isScen1 = scenarioId === 'scenario_1';
  const trainModel: TrainModelId = isScen1 ? 'slt' : params.trainModel;
  const routeMode: RouteMode = isScen1 || trainModel === 'virm' ? 'full' : params.routeMode;
  const originId = isScen1
    ? 'tiel'
    : trainModel === 'virm'
      ? params.originStationId === 's_hertogenbosch'
        ? 's_hertogenbosch'
        : 'utrecht_centraal'
      : (params.originStationId ?? 'utrecht_centraal');
  const destId = isScen1
    ? 'utrecht_centraal'
    : (params.destinationStationId ?? getDefaultDestinationForOrigin(originId, routeMode, trainModel));

  const consist = isScen1
    ? capConsistMaxCars(params.consist ?? ['slt4'], 12)
    : normalizeConsist(params.consist);
  if (getConsistTotalCars(consist) === 0) consist.push('slt4');

  const layout = getTrainLayout(trainModel, consist);
  const { stations, direction } = getStationsForSegment(originId, destId, trainModel);
  const branch = getBranchForRoute(
    stations[0]?.id ?? originId,
    stations[stations.length - 1]?.id ?? destId,
    trainModel,
  );
  const startStation = stations[0];
  const endStation = stations[stations.length - 1];
  const served = stations.map((_, idx) => idx === 0);
  const initialPassengers = startStation?.waitingPassengers ?? 45;

  let initialDistM = startStation?.distanceM ?? 0;
  if (startStation) {
    const { minS, maxS } = getPlatformBoundsS(startStation);
    const tailBehindM = layout.totalLengthM - layout.leadCarLengthM * 0.5;
    const rearSpaceM =
      direction === 1 ? initialDistM - minS : maxS - initialDistM;
    const frontSpaceM =
      direction === 1 ? maxS - initialDistM : initialDistM - minS;
    if (tailBehindM > rearSpaceM - 10) {
      const maxAdvanceM = Math.max(0, frontSpaceM - layout.leadCarLengthM * 0.5 - 8);
      const neededAdvanceM = tailBehindM - (rearSpaceM - 10);
      initialDistM += direction * Math.min(maxAdvanceM, neededAdvanceM);
    }
  }

  return {
    routeMode,
    scenarioId,
    scenarioPhase: isScen1 ? 'tiel_to_culemborg' : 'completed',
    scenarioCoupled: false,
    originStationId: startStation?.id ?? originId,
    destinationStationId: endStation?.id ?? destId,
    direction,
    branch,
    trainModel,
    consist,
    livery: params.livery,
    weather: params.weather,
    timeOfDay: params.timeOfDay ?? 'day',
    distanceM: initialDistM,
    speedMs: 0,
    throttle: 0,
    emergencyBrake: false,
    wheelSlip: false,
    overspeedSeconds: 0,
    atbIntervening: false,
    passedSignalAspect: 'green',
    nextStationIndex: Math.min(1, stations.length - 1),
    doorsOpen: false,
    doorSide: startStation
      ? getPlatformDoorSide(
          startStation,
          trainModel,
          direction,
          getActiveTrackRole(trainModel, direction, startStation.distanceM, scenarioId, branch),
          branch,
        )
      : 'right',
    boardingProgress: 0,
    boardingRemainingS: 0,
    wipersOn: params.weather === 'rain' || params.weather === 'storm',
    lightsOn: true,
    interiorLightsOn: true,
    stationServed: served,
    passengersOnBoard: initialPassengers,
    totalPassengersBoarded: initialPassengers,
    creditsEarnedRun: 0,
    score: 0,
    elapsedTimeS: 0,
    hornActive: false,
    hornTone: 'high',
    hornTimerS: 0,
    crossingHornRewardedIds: {},
    lastStopFeedback: null,
    routeFinished: false,
    perfectStopsCount: 0,
    switchBounceVelocity: 0,
    switchBounceOffset: 0,
    switchRollJolt: 0,
    switchClankSeq: 0,
    lastSwitchZoneId: null,
  };
}

export function evaluateStopPrecision(errorM: number): {
  rating: StopEventFeedback['rating'];
  bonusCredits: number;
  scoreBonus: number;
} {
  const absErr = Math.abs(errorM);
  if (absErr <= 4.5) {
    return { rating: 'Bullseye', bonusCredits: 220, scoreBonus: 500 };
  }
  if (absErr <= 12) {
    return { rating: 'Precise', bonusCredits: 140, scoreBonus: 320 };
  }
  if (absErr <= 22) {
    return { rating: 'Good', bonusCredits: 80, scoreBonus: 180 };
  }
  return { rating: 'Acceptable', bonusCredits: 40, scoreBonus: 90 };
}

export function computeCrossingStates(
  trainDistanceM: number,
  trainSpeedMs: number,
  routeMode: RouteMode,
  rewardedIds: Record<string, boolean>,
  direction: 1 | -1 = 1,
  branch: CorridorBranch = 'tiel',
): CrossingState[] {
  const crossings = getCrossingsForRoute(direction === -1 ? 'full' : routeMode, branch);
  return crossings.map((c) => {
    const distAhead = (c.distanceM - trainDistanceM) * direction;
    const triggerDist = Math.max(460, trainSpeedMs * 14);
    const isClosed = distAhead <= triggerDist && distAhead >= -125;
    return {
      id: c.id,
      distanceM: c.distanceM,
      isClosed,
      barrierAngle: isClosed ? 1 : 0,
      bellActive: distAhead <= triggerDist && distAhead >= -45,
      hornBonusAwarded: Boolean(rewardedIds[c.id]),
    };
  });
}

function updateScenarioPhase(sim: SimulationState): void {
  if (sim.scenarioId !== 'scenario_1') return;
  if (sim.routeFinished) {
    sim.scenarioPhase = 'completed';
    return;
  }
  if (!sim.scenarioCoupled) {
    sim.scenarioPhase = sim.distanceM <= 22200 ? 'couple_at_culemborg' : 'tiel_to_culemborg';
    return;
  }
  if (sim.distanceM > SWITCH_CUL_CROSS_START_M) {
    sim.scenarioPhase = 'cross_to_left_track';
  } else if (sim.distanceM > SWITCH_CASTELLUM_REJOIN_END_M) {
    sim.scenarioPhase = 'left_track_bridge_to_castellum';
  } else {
    sim.scenarioPhase = 'back_to_right_to_utrecht';
  }
}

export function stepSimulation(
  sim: SimulationState,
  input: StepInput,
  upgrades: EngineUpgrades,
): void {
  if (sim.routeFinished) return;

  const dt = Math.min(Math.max(input.dt, 0), 0.05);
  if (dt <= 0) return;

  sim.elapsedTimeS += dt;

  const spec = getTrainSpec(sim.trainModel, sim.livery, sim.consist);
  const layout = getTrainLayout(sim.trainModel, sim.consist);
  const stats = getUpgradedTrainStats(spec, upgrades);
  const adhesion = getWeatherAdhesion(sim.weather);
  const { stations, direction } = getStationsForSegment(
    sim.originStationId,
    sim.destinationStationId,
    sim.trainModel,
  );
  const branch = sim.branch ?? getBranchForRoute(sim.originStationId, sim.destinationStationId, sim.trainModel);
  sim.direction = direction;
  sim.branch = branch;

  const originDistM = stations[0]?.distanceM ?? 0;
  const destDistM =
    stations[stations.length - 1]?.distanceM ??
    (branch === 'den_bosch' ? DEN_BOSCH_END_M : FULL_ROUTE_END_M);
  const crossings = getCrossingsForRoute('full', branch);

  if (input.wipersTogglePressed) {
    sim.wipersOn = !sim.wipersOn;
  }
  if (input.lightsTogglePressed) {
    sim.lightsOn = !sim.lightsOn;
  }
  if (input.interiorLightsTogglePressed) {
    sim.interiorLightsOn = !sim.interiorLightsOn;
  }

  const springK = 145;
  const damp = 9.5;
  const bounceAcc = -springK * sim.switchBounceOffset - damp * sim.switchBounceVelocity;
  sim.switchBounceVelocity += bounceAcc * dt;
  sim.switchBounceOffset = Math.max(
    -0.18,
    Math.min(0.18, sim.switchBounceOffset + sim.switchBounceVelocity * dt),
  );
  sim.switchRollJolt *= Math.exp(-7.5 * dt);

  if (input.hornPressed) {
    sim.hornActive = true;
    sim.hornTone = input.hornTone ?? 'high';
    sim.hornTimerS = 0.65;
  } else if (sim.hornTimerS > 0) {
    sim.hornTimerS = Math.max(0, sim.hornTimerS - dt);
    if (sim.hornTimerS === 0) sim.hornActive = false;
  }

  if (sim.hornActive) {
    for (const c of crossings) {
      const d = (c.distanceM - sim.distanceM) * direction;
      if (d > 30 && d < 360 && !sim.crossingHornRewardedIds[c.id]) {
        sim.crossingHornRewardedIds[c.id] = true;
        sim.creditsEarnedRun += 25;
        sim.score += 60;
      }
    }
  }

  const targetStation = stations[sim.nextStationIndex] ?? stations[stations.length - 1];
  const halfPlatM = targetStation ? targetStation.platformLengthM * 0.5 : 160;
  const tailBehindM = layout.totalLengthM - layout.leadCarLengthM * 0.5;
  const idealAdvanceM = targetStation
    ? Math.max(
        0,
        Math.min(
          halfPlatM - layout.leadCarLengthM * 0.5 - 10,
          tailBehindM - (halfPlatM - 14),
        ),
      )
    : 0;
  const idealStopDistM = targetStation ? targetStation.distanceM + direction * idealAdvanceM : 0;
  const distToStop = targetStation ? (idealStopDistM - sim.distanceM) * direction : 99999;
  const inStopZone =
    Boolean(targetStation) &&
    isInPlatformStopZone(sim.distanceM, targetStation, direction, layout.leadCarLengthM) &&
    !sim.stationServed[sim.nextStationIndex];
  const isStopped = sim.speedMs < 0.35;

  if (targetStation) {
    const activeRoleAtTarget = getActiveTrackRole(
      sim.trainModel,
      direction,
      targetStation.distanceM,
      sim.scenarioId,
      branch,
    );
    sim.doorSide = getPlatformDoorSide(
      targetStation,
      sim.trainModel,
      direction,
      activeRoleAtTarget,
      branch,
    );
  }

  if (input.doorsTogglePressed && inStopZone && isStopped && !sim.doorsOpen) {
    sim.doorsOpen = true;
    sim.boardingProgress = 0;
    sim.boardingRemainingS = MIN_STATION_DWELL_S;
    sim.throttle = Math.min(0, sim.throttle);
    return;
  }

  if (sim.doorsOpen) {
    sim.speedMs = 0;
    sim.throttle = 0;
    sim.boardingProgress = Math.min(1, sim.boardingProgress + dt / MIN_STATION_DWELL_S);
    sim.boardingRemainingS = Math.max(0, MIN_STATION_DWELL_S * (1 - sim.boardingProgress));

    if (sim.boardingProgress >= 1 && targetStation && !sim.stationServed[sim.nextStationIndex]) {
      sim.stationServed[sim.nextStationIndex] = true;
      sim.boardingRemainingS = 0;

      const alighting = Math.min(sim.passengersOnBoard, Math.round(sim.passengersOnBoard * 0.25));
      const boarding = targetStation.waitingPassengers;
      sim.passengersOnBoard = Math.min(
        spec.passengerCapacity,
        sim.passengersOnBoard - alighting + boarding,
      );
      sim.totalPassengersBoarded += boarding;

      const precision = evaluateStopPrecision(distToStop);
      const passengerCredits = Math.round(boarding * spec.farePerPassenger * stats.fareBonusMult);
      const totalCredits = passengerCredits + precision.bonusCredits;

      sim.creditsEarnedRun += totalCredits;
      sim.score += precision.scoreBonus + boarding * 15;
      if (precision.rating === 'Bullseye' || precision.rating === 'Precise') {
        sim.perfectStopsCount += 1;
      }

      sim.lastStopFeedback = {
        stationName: targetStation.name,
        errorM: Math.round(distToStop * 10) / 10,
        rating: precision.rating,
        bonusCredits: totalCredits,
        passengersBoarded: boarding,
        timestamp: sim.elapsedTimeS,
      };
    }

    if (input.doorsTogglePressed && sim.boardingRemainingS <= 0) {
      sim.doorsOpen = false;
      if (sim.nextStationIndex >= stations.length - 1) {
        sim.routeFinished = true;
        if (sim.scenarioId === 'scenario_1') sim.scenarioPhase = 'completed';
        const spanKm = Math.abs(destDistM - originDistM) / 1000;
        const completionBonus = Math.round(250 + spanKm * 10);
        sim.creditsEarnedRun += completionBonus;
        sim.score += completionBonus * 2;
      } else {
        sim.nextStationIndex += 1;
      }
    }
    updateScenarioPhase(sim);
    return;
  }

  const targetDistM = input.couplingTargetDistM ?? SCENARIO_1_DELAYED_TRAIN_S;
  const targetConsist = input.couplingTargetConsist ?? ['slt4'];
  if (input.couplingPressed && canTriggerScenarioCoupling(sim, targetDistM, targetConsist)) {
    performScenarioCoupling(sim, targetDistM, targetConsist);
    return;
  }

  if (input.emergencyBrakePressed || sim.atbIntervening) {
    sim.emergencyBrake = true;
    sim.throttle = -1;
  } else if (typeof input.setThrottle === 'number') {
    sim.throttle = Math.max(-1, Math.min(1, input.setThrottle));
    if (sim.throttle > -0.8) sim.emergencyBrake = false;
  } else if (input.throttleDelta !== 0) {
    sim.throttle = Math.max(-1, Math.min(1, sim.throttle + input.throttleDelta * dt * 1.45));
    if (sim.throttle > -0.8) sim.emergencyBrake = false;
  }

  const speedKmh = sim.speedMs * 3.6;
  if (input.passedSignalAspect !== undefined) {
    sim.passedSignalAspect = input.passedSignalAspect;
  }
  let speedLimitKmh = getSpeedLimitAt(
    sim.distanceM,
    sim.routeMode,
    sim.trainModel,
    originDistM,
    destDistM,
    sim.scenarioId,
    branch,
  );
  if (sim.passedSignalAspect === 'orange_6') {
    speedLimitKmh = Math.min(speedLimitKmh, 60);
  } else if (sim.passedSignalAspect === 'orange' || sim.passedSignalAspect === 'red') {
    speedLimitKmh = Math.min(speedLimitKmh, 40);
  }

  const nextSigDist = input.nextSignalDistAheadM;
  const nextSigAspect = input.nextSignalAspect;
  const redDist = input.redSignalDistAheadM ?? (nextSigAspect === 'red' ? nextSigDist : undefined);
  const gapAhead = input.leadTrainGapM;

  const isCouplingApproach =
    sim.scenarioId === 'scenario_1' &&
    !sim.scenarioCoupled &&
    sim.distanceM <= 21050 &&
    sim.distanceM >= targetDistM - 20;

  if (isCouplingApproach) {
    const gapCoup = computeScenarioCouplerGapM(sim.distanceM, sim.consist, targetDistM, targetConsist);
    if (gapCoup <= 160) {
      speedLimitKmh = Math.min(speedLimitKmh, gapCoup <= 22 ? 15 : 30);
    }
  }

  const hardAtbStop =
    (!isCouplingApproach && redDist !== undefined && redDist > 0 && redDist <= 34) ||
    (!isCouplingApproach && gapAhead !== undefined && gapAhead > 0 && gapAhead <= 155);

  if (hardAtbStop && sim.speedMs > 0.2) {
    sim.atbIntervening = true;
    sim.emergencyBrake = true;
    sim.throttle = -1;
  } else if (speedKmh > speedLimitKmh + 5) {
    const brakeAtLeast30 = sim.throttle <= -0.3;
    if (!sim.atbIntervening) {
      if (brakeAtLeast30) {
        sim.overspeedSeconds = Math.max(0, sim.overspeedSeconds - dt * 0.5);
      } else {
        sim.overspeedSeconds += dt;
        if (sim.overspeedSeconds >= 2.0) {
          sim.atbIntervening = true;
          sim.emergencyBrake = true;
          sim.throttle = -1;
        }
      }
    }
  } else {
    sim.overspeedSeconds = 0;
    if (speedKmh <= speedLimitKmh + 2) {
      sim.atbIntervening = false;
    }
  }

  const pose = getActiveTrackPose(sim.distanceM, sim.trainModel, direction, sim.scenarioId, branch);
  const maxSpeedMs = stats.maxSpeedKmh / 3.6;
  let driveForce = 0;

  sim.wheelSlip = false;

  if (sim.throttle > 0.01) {
    if (sim.speedMs < maxSpeedMs) {
      const speedClamped = Math.max(2.5, sim.speedMs);
      const powerLimitedForce = stats.powerW / speedClamped;
      const rawForce = Math.min(stats.maxForceN, powerLimitedForce) * sim.throttle;

      const adhesionLimitN = spec.massKg * 9.81 * 0.24 * adhesion;
      if (rawForce > adhesionLimitN) {
        sim.wheelSlip = true;
        driveForce = adhesionLimitN * 0.88;
      } else {
        driveForce = rawForce;
      }

      if (sim.speedMs > maxSpeedMs - 3) {
        const taper = Math.max(0, (maxSpeedMs - sim.speedMs) / 3);
        driveForce *= taper;
      }
    }
  } else if (sim.throttle < -0.01) {
    const brakeIntensity = Math.abs(sim.throttle);
    const emergencyMult = sim.emergencyBrake ? 1.35 : 1.0;
    const rawBrake = stats.brakeForceN * brakeIntensity * emergencyMult;
    const adhesionBrakeCap = spec.massKg * 9.81 * 0.28 * adhesion;
    if (rawBrake > adhesionBrakeCap && sim.speedMs > 3) {
      sim.wheelSlip = true;
      driveForce = -adhesionBrakeCap * 0.92;
    } else {
      driveForce = -rawBrake;
    }
  }

  const rollingResistance = spec.massKg * 0.011;
  const aeroDrag = 9.5 * sim.speedMs * sim.speedMs;
  const dragForce = sim.speedMs > 0.05 ? -(rollingResistance + aeroDrag) : 0;

  const gradeForce = -spec.massKg * 9.81 * pose.ty * direction;

  const netForce = driveForce + dragForce + gradeForce;
  const accel = netForce / spec.massKg;

  sim.speedMs = Math.max(0, sim.speedMs + accel * dt);

  const nextDist = sim.distanceM + direction * sim.speedMs * dt;
  const minTrackM = -120;
  const maxTrackM = (branch === 'den_bosch' ? DEN_BOSCH_END_M : FULL_ROUTE_END_M) + 175;
  const clampedDist = Math.max(minTrackM, Math.min(maxTrackM, nextDist));
  if (clampedDist !== nextDist) {
    sim.speedMs = 0;
    sim.throttle = 0;
  }
  sim.distanceM = clampedDist;

  if (sim.scenarioId === 'scenario_1' && !sim.scenarioCoupled) {
    const gapAfter = computeScenarioCouplerGapM(
      sim.distanceM,
      sim.consist,
      targetDistM,
      targetConsist,
    );
    if (gapAfter <= 0.65) {
      if (sim.speedMs * 3.6 <= 14 && sim.speedMs > 0.05) {
        performScenarioCoupling(sim, targetDistM, targetConsist);
        return;
      }
      const targetLayout = getConsistLayout(targetConsist);
      const targetTailM = targetDistM + (targetLayout.totalLengthM - targetLayout.leadCarLengthM * 0.5);
      sim.distanceM = targetTailM + 0.5 + layout.leadCarLengthM * 0.5;
      sim.speedMs = 0;
      sim.throttle = -1;
      sim.emergencyBrake = true;
    }
  }

  const leadBogieS = sim.distanceM + direction * (layout.cars[0]?.bogieHalfSpanM ?? 6.1);
  const sw = findSwitchZoneAt(leadBogieS, SWITCH_ZONES, branch);
  if (sw) {
    if (sim.lastSwitchZoneId !== sw.id && sim.speedMs > 1.2) {
      sim.lastSwitchZoneId = sw.id;
      const speedImpulse = Math.min(1.15, 0.55 + sim.speedMs * 0.025);
      sim.switchBounceVelocity -= speedImpulse * 2.15;
      sim.switchRollJolt =
        (sim.switchClankSeq % 2 === 0 ? 1 : -1) * Math.min(0.032, 0.012 + sim.speedMs * 0.0006);
      sim.switchClankSeq += 1;
    }
  } else {
    sim.lastSwitchZoneId = null;
  }

  if (targetStation && sim.nextStationIndex < stations.length - 1 && !sim.stationServed[sim.nextStationIndex]) {
    const { minS, maxS } = getPlatformBoundsS(targetStation);
    const noseS = sim.distanceM + direction * (layout.leadCarLengthM * 0.5 + 1.2);
    const passedPlatformEnd = direction === 1 ? noseS > maxS + 35 : noseS < minS - 35;
    if (passedPlatformEnd) {
      sim.stationServed[sim.nextStationIndex] = true;
      sim.lastStopFeedback = {
        stationName: targetStation.name,
        errorM: Math.round((sim.distanceM - targetStation.distanceM) * direction),
        rating: 'Acceptable',
        bonusCredits: 0,
        passengersBoarded: 0,
        timestamp: sim.elapsedTimeS,
      };
      sim.nextStationIndex += 1;
    }
  }

  updateScenarioPhase(sim);
}

export interface BogieSwitchCrossing {
  carIndex: number;
  bogieIndex: number;
  switchId: string;
  frogM: number;
}

export function collectBogieSwitchCrossings(
  prevDistanceM: number,
  nextDistanceM: number,
  direction: 1 | -1,
  carOffsetsM: readonly number[],
  carBogieHalfSpansM: readonly number[],
  zones: readonly SwitchZoneDef[] = SWITCH_ZONES,
  branch: CorridorBranch = 'tiel',
): BogieSwitchCrossing[] {
  if (Math.abs(nextDistanceM - prevDistanceM) < 0.001) return [];
  const hits: BogieSwitchCrossing[] = [];

  for (let i = 0; i < carOffsetsM.length; i++) {
    const offset = carOffsetsM[i];
    const halfSpan = carBogieHalfSpansM[i] ?? 6.1;
    for (let b = 0; b < 2; b++) {
      const bogieSign = b === 0 ? 1 : -1;
      const prevS = prevDistanceM - direction * offset + direction * bogieSign * halfSpan;
      const nextS = nextDistanceM - direction * offset + direction * bogieSign * halfSpan;
      const minS = Math.min(prevS, nextS);
      const maxS = Math.max(prevS, nextS);

      for (const sw of zones) {
        if (sw.branch && sw.branch !== 'common' && sw.branch !== branch) continue;
        if (direction === 1 ? sw.frogM > minS && sw.frogM <= maxS : sw.frogM >= minS && sw.frogM < maxS) {
          hits.push({
            carIndex: i,
            bogieIndex: b,
            switchId: sw.id,
            frogM: sw.frogM,
          });
        }
      }
    }
  }

  return hits;
}

export function computeSharpTrackIntensity(
  distanceM: number,
  direction: 1 | -1,
  carOffsetsM: readonly number[],
  _trackRole: TrackRole,
  scenarioId: ScenarioId = 'free_drive',
  branch: CorridorBranch = 'tiel',
): number {
  let maxSharp = 0;
  const sampleCount = Math.max(1, carOffsetsM.length);
  for (let i = 0; i < sampleCount; i++) {
    const s = distanceM - direction * (carOffsetsM[i] ?? 0);

    if (s >= SWITCH_4_TO_2_START_M - 8 && s <= SWITCH_4_TO_2_END_M + 8) {
      maxSharp = Math.max(maxSharp, 1.0);
    } else if (
      scenarioId === 'scenario_1' &&
      ((s >= SWITCH_CUL_CROSS_START_M - 6 && s <= SWITCH_CUL_CROSS_END_M + 6) ||
        (s >= SWITCH_CASTELLUM_REJOIN_START_M - 6 && s <= SWITCH_CASTELLUM_REJOIN_END_M + 6))
    ) {
      maxSharp = Math.max(maxSharp, 0.92);
    } else if (
      (branch === 'tiel' &&
        ((s >= SWITCH_2_TO_1_START_M - 6 && s <= SWITCH_2_TO_1_END_M + 6) ||
          (s >= SWITCH_1_TO_2_TIEL_START_M - 6 && s <= SWITCH_1_TO_2_TIEL_END_M + 6))) ||
      (s >= 250 && s <= 415) ||
      (s >= 1460 && s <= 1780)
    ) {
      maxSharp = Math.max(maxSharp, 0.8);
    }

    const curv = Math.abs(getActiveTrackPose(s, 'slt', direction, scenarioId, branch).curvature);
    if (curv > 0.00048) {
      const cLevel = Math.min(1.0, (curv - 0.00048) / 0.00062);
      maxSharp = Math.max(maxSharp, cLevel);
    }
  }
  return maxSharp;
}
