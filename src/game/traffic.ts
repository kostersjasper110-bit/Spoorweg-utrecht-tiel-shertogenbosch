import {
  DEN_BOSCH_END_M,
  getSpeedLimitAt,
  SCENARIO_1_DELAYED_TRAIN_S,
  SIGNALS_FULL,
  STATIONS_FULL,
  SWITCH_1_TO_2_TIEL_START_M,
  SWITCH_2_TO_1_START_M,
  SWITCH_4_TO_2_END_M,
  SWITCH_4_TO_2_START_M,
} from './routeData';
import type {
  CorridorBranch,
  ScenarioId,
  SignalAspect,
  SignalDef,
  SltUnitVariant,
  TrackRole,
  TrainKind,
  TrainLiveryId,
  TrainModelId,
} from './types';

export const FREIGHT_TRAIN_LENGTH_M = 696;

export type { SignalAspect };

export interface AiTrainState {
  id: string;
  kind: TrainKind;
  label: string;
  model: TrainModelId;
  consist: SltUnitVariant[];
  livery: TrainLiveryId;
  destinationText: string;
  direction: 1 | -1;
  role: TrackRole;
  branch: 'common' | CorridorBranch;
  distanceM: number;
  speedMs: number;
  maxSpeedMs: number;
  wheelAngle: number;
  doorsOpen: boolean;
  doorOpenFraction: number;
  dwellTimerS: number;
  dwellTargetS: number;
  stopIds: string[];
  servedStopIds: Record<string, boolean>;
  holdingReason: 'none' | 'signal' | 'traffic' | 'station';
  lengthM?: number;
  isScenarioCouplingTarget?: boolean;
  freightPhaseS?: number;
}

const SINGLE_TRACK_GUARD_START_M = SWITCH_2_TO_1_START_M - 80;
const SINGLE_TRACK_GUARD_END_M = SWITCH_1_TO_2_TIEL_START_M + 120;
const BRANCH_SPLIT_M = 30200;

// Pre-cached sorted signal slices for fast per-frame computation
const ORDERED_SIGNAL_CACHE = new WeakMap<
  SignalDef[],
  Partial<Record<string, SignalDef[]>>
>();

function getOrderedSignals(
  signals: SignalDef[],
  direction: 1 | -1,
  branch: CorridorBranch,
): SignalDef[] {
  let byKey = ORDERED_SIGNAL_CACHE.get(signals);
  if (!byKey) {
    byKey = {};
    ORDERED_SIGNAL_CACHE.set(signals, byKey);
  }
  const key = `${branch}:${direction}`;
  const cached = byKey[key];
  if (cached) return cached;

  const filtered = signals
    .filter((s) => !s.branch || s.branch === 'common' || s.branch === branch)
    .sort((a, b) => (a.distanceM - b.distanceM) * direction);
  byKey[key] = filtered;
  return filtered;
}

export function tracksConflictAt(
  s: number,
  roleA: TrackRole,
  roleB: TrackRole,
  branchA: 'common' | CorridorBranch = 'tiel',
  branchB: 'common' | CorridorBranch = 'tiel',
): boolean {
  if (
    s > BRANCH_SPLIT_M &&
    branchA !== 'common' &&
    branchB !== 'common' &&
    branchA !== branchB
  ) {
    return false;
  }
  if (
    branchA !== 'den_bosch' &&
    branchB !== 'den_bosch' &&
    s >= SINGLE_TRACK_GUARD_START_M &&
    s <= SINGLE_TRACK_GUARD_END_M
  ) {
    return true;
  }
  if (roleA === roleB) return true;
  if (s >= SWITCH_4_TO_2_END_M) {
    const rightA = roleA === 'ic_right' || roleA === 'spr_right';
    const rightB = roleB === 'ic_right' || roleB === 'spr_right';
    if (rightA === rightB) return true;
  }
  return false;
}

export function getEffectiveAiTrackRole(ai: AiTrainState): TrackRole {
  if (
    ai.branch !== 'den_bosch' &&
    ai.distanceM >= SWITCH_2_TO_1_START_M + 90 &&
    ai.distanceM < SWITCH_1_TO_2_TIEL_START_M
  ) {
    return 'single';
  }
  return ai.role;
}

export function createInitialAiTraffic(
  playerStartM: number,
  playerRole: TrackRole,
  scenarioId: ScenarioId = 'free_drive',
  playerBranch: CorridorBranch = 'tiel',
): AiTrainState[] {
  const sprStopsNorth = [
    'geldermalsen',
    'culemborg',
    'houten_castellum',
    'houten',
    'utrecht_lunetten',
    'utrecht_vaartsche_rijn',
    'utrecht_centraal',
  ];
  const sprStopsSouth = [
    'utrecht_vaartsche_rijn',
    'utrecht_lunetten',
    'houten',
    'houten_castellum',
    'culemborg',
    'geldermalsen',
    'tiel_passewaaij',
    'tiel',
  ];
  const dbSprStopsSouth = [
    'utrecht_vaartsche_rijn',
    'utrecht_lunetten',
    'houten',
    'houten_castellum',
    'culemborg',
    'geldermalsen',
    'zaltbommel',
    's_hertogenbosch',
  ];

  const candidates: AiTrainState[] = [
    {
      id: 'ai_ic_north',
      kind: 'passenger',
      label: 'Sprinter → Ut',
      model: 'slt',
      consist: ['slt6'],
      livery: 'slt_sprinter',
      destinationText: 'Utrecht Centraal',
      direction: -1,
      role: 'spr_left',
      branch: 'tiel',
      distanceM: 6800,
      speedMs: 28,
      maxSpeedMs: 36.5,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 14,
      stopIds: sprStopsNorth,
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: 102,
    },
    {
      id: 'ai_spr_north',
      kind: 'passenger',
      label: 'Sprinter 4 → Ut',
      model: 'slt',
      consist: ['slt4'],
      livery: 'slt_sprinter',
      destinationText: 'Utrecht Centraal',
      direction: -1,
      role: 'spr_left',
      branch: 'tiel',
      distanceM: 2950,
      speedMs: 22,
      maxSpeedMs: 34,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 12,
      stopIds: sprStopsNorth,
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: 70,
    },
    {
      id: 'ai_south_ahead',
      kind: 'passenger',
      label: 'Sprinter → Tl',
      model: 'slt',
      consist: ['slt6'],
      livery: 'slt_sprinter',
      destinationText: 'Tiel',
      direction: 1,
      role: 'spr_right',
      branch: 'tiel',
      distanceM: 5250,
      speedMs: 24,
      maxSpeedMs: 34,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 12,
      stopIds: sprStopsSouth,
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: 102,
    },
    {
      id: 'ai_freight_south',
      kind: 'freight',
      label: 'Goederen (700m) → Gdm',
      model: 'slt',
      consist: ['slt6'],
      livery: 'slt_sprinter',
      destinationText: 'Goederen',
      direction: 1,
      role: 'ic_right',
      branch: 'tiel',
      distanceM: 2480,
      speedMs: 17.5,
      maxSpeedMs: 23.5,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 0,
      stopIds: [],
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: FREIGHT_TRAIN_LENGTH_M,
      freightPhaseS: 0,
    },
    {
      id: 'ai_freight_north',
      kind: 'freight',
      label: 'Goederen (700m) → Ut',
      model: 'slt',
      consist: ['slt6'],
      livery: 'slt_sprinter',
      destinationText: 'Goederen',
      direction: -1,
      role: 'ic_left',
      branch: 'tiel',
      distanceM: scenarioId === 'scenario_1' ? 7600 : 18400,
      speedMs: 21,
      maxSpeedMs: 24.5,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 0,
      stopIds: [],
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: FREIGHT_TRAIN_LENGTH_M,
      freightPhaseS: 14,
    },
    // Den Bosch Branch Fleet (VIRM Intercity + Sprinter + 700m Freight)
    {
      id: 'ai_virm_db_south',
      kind: 'passenger',
      label: 'IC VIRM → Ht',
      model: 'virm',
      consist: ['slt4'],
      livery: 'virm_flow',
      destinationText: "'s-Hertogenbosch",
      direction: 1,
      role: 'ic_right',
      branch: 'den_bosch',
      distanceM: 14200,
      speedMs: 36,
      maxSpeedMs: 39.5,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 14,
      stopIds: ['s_hertogenbosch'],
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: 104,
    },
    {
      id: 'ai_virm_db_north',
      kind: 'passenger',
      label: 'IC VIRM → Ut',
      model: 'virm',
      consist: ['slt4'],
      livery: 'virm_classic',
      destinationText: 'Utrecht Centraal',
      direction: -1,
      role: 'ic_left',
      branch: 'den_bosch',
      distanceM: 43800,
      speedMs: 36,
      maxSpeedMs: 39.5,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 14,
      stopIds: ['utrecht_centraal'],
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: 104,
    },
    {
      id: 'ai_spr_db_south',
      kind: 'passenger',
      label: 'Sprinter → Ht',
      model: 'slt',
      consist: ['slt4'],
      livery: 'slt_sprinter',
      destinationText: "'s-Hertogenbosch",
      direction: 1,
      role: 'spr_right',
      branch: 'den_bosch',
      distanceM: 33200,
      speedMs: 30,
      maxSpeedMs: 35,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 12,
      stopIds: dbSprStopsSouth,
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: 70,
    },
    {
      id: 'ai_freight_db_south',
      kind: 'freight',
      label: 'Goederen (700m) → Ht',
      model: 'slt',
      consist: ['slt6'],
      livery: 'slt_sprinter',
      destinationText: 'Goederen',
      direction: 1,
      role: 'ic_right',
      branch: 'den_bosch',
      distanceM: 45400,
      speedMs: 21,
      maxSpeedMs: 24.5,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 0,
      stopIds: [],
      servedStopIds: {},
      holdingReason: 'none',
      lengthM: FREIGHT_TRAIN_LENGTH_M,
      freightPhaseS: 7,
    },
  ];

  if (scenarioId === 'scenario_1') {
    candidates.push({
      id: 'scenario_culemborg_slt',
      kind: 'passenger',
      label: 'Vertraagde SLT-4 (Culemborg)',
      model: 'slt',
      consist: ['slt4'],
      livery: 'slt_sprinter',
      destinationText: 'Utrecht Centraal',
      direction: -1,
      role: 'ic_left',
      branch: 'tiel',
      distanceM: SCENARIO_1_DELAYED_TRAIN_S,
      speedMs: 0,
      maxSpeedMs: 0,
      wheelAngle: 0,
      doorsOpen: false,
      doorOpenFraction: 0,
      dwellTimerS: 0,
      dwellTargetS: 0,
      stopIds: [],
      servedStopIds: {},
      holdingReason: 'station',
      lengthM: 69.8,
      isScenarioCouplingTarget: true,
    });
  }

  for (const ai of candidates) {
    if (ai.isScenarioCouplingTarget) continue;
    const aiBranch: CorridorBranch = ai.branch === 'den_bosch' ? 'den_bosch' : 'tiel';
    if (
      Math.abs(ai.distanceM - playerStartM) < 460 &&
      tracksConflictAt(playerStartM, ai.role, playerRole, aiBranch, playerBranch)
    ) {
      const endLim = aiBranch === 'den_bosch' ? DEN_BOSCH_END_M - 1000 : 41600;
      ai.distanceM =
        ai.direction === 1
          ? Math.min(endLim, playerStartM + 1650)
          : Math.max(600, playerStartM - 1650);
    }
    for (const stId of ai.stopIds) {
      const st = STATIONS_FULL.find((s) => s.id === stId);
      if (!st) continue;
      if ((st.distanceM - ai.distanceM) * ai.direction < -40) {
        ai.servedStopIds[stId] = true;
      }
    }
  }

  return candidates;
}

export interface TrafficOccupant {
  distanceM: number;
  direction: 1 | -1;
  role: TrackRole;
  branch?: 'common' | CorridorBranch;
  lengthM?: number;
}

function occupantConflictsSignalBlock(
  sigS: number,
  nextSigS: number | undefined,
  trackRole: TrackRole | undefined,
  occ: TrafficOccupant,
  branch: CorridorBranch,
): boolean {
  const occBranch = occ.branch ?? branch;
  const occTail = occ.distanceM - occ.direction * (occ.lengthM ?? 90);
  if (
    sigS > BRANCH_SPLIT_M &&
    occBranch !== 'common' &&
    occBranch !== branch
  ) {
    return false;
  }
  if (!trackRole) return true;
  if (
    tracksConflictAt(occ.distanceM, trackRole, occ.role, branch, occBranch) ||
    tracksConflictAt(occTail, trackRole, occ.role, branch, occBranch)
  ) {
    return true;
  }

  if (nextSigS !== undefined) {
    const blockMin = Math.min(sigS, nextSigS);
    const blockMax = Math.max(sigS, nextSigS);
    if (blockMin <= SWITCH_4_TO_2_END_M && blockMax >= SWITCH_4_TO_2_START_M) {
      const targetRight = trackRole === 'ic_right' || trackRole === 'spr_right';
      const occRight = occ.role === 'ic_right' || occ.role === 'spr_right';
      if (targetRight === occRight) return true;
    }
  }
  return false;
}

export function computeSignalAspects(
  signals: SignalDef[],
  occupants: TrafficOccupant[],
  direction: 1 | -1,
  trackRole?: TrackRole,
  branch: CorridorBranch = 'tiel',
): Record<string, SignalAspect> {
  const ordered = getOrderedSignals(signals, direction, branch);
  const aspects: Record<string, SignalAspect> = {};

  const singleTrackOccupied =
    branch === 'tiel' &&
    occupants.some((occ) => {
      if (occ.branch === 'den_bosch') return false;
      const tail = occ.distanceM - occ.direction * (occ.lengthM ?? 90);
      const minS = Math.min(occ.distanceM, tail);
      const maxS = Math.max(occ.distanceM, tail);
      return maxS >= SINGLE_TRACK_GUARD_START_M && minS <= SINGLE_TRACK_GUARD_END_M;
    });
  const conflictingDir =
    branch === 'tiel' &&
    occupants.some(
      (occ) =>
        occ.branch !== 'den_bosch' &&
        occ.direction !== direction &&
        occ.distanceM >= SINGLE_TRACK_GUARD_START_M - 350 &&
        occ.distanceM <= SINGLE_TRACK_GUARD_END_M + 350,
    );

  for (let i = ordered.length - 1; i >= 0; i--) {
    const sig = ordered[i];
    const nextSig = ordered[i + 1];
    const blockEndAhead = nextSig ? (nextSig.distanceM - sig.distanceM) * direction : 1450;

    let blockOccupied = false;
    for (const occ of occupants) {
      const occTail = occ.distanceM - occ.direction * (occ.lengthM ?? 90);
      const aheadFront = (occ.distanceM - sig.distanceM) * direction;
      const aheadTail = (occTail - sig.distanceM) * direction;
      const minAhead = Math.min(aheadFront, aheadTail);
      const maxAhead = Math.max(aheadFront, aheadTail);
      if (maxAhead > 1 && minAhead <= blockEndAhead + 65) {
        if (
          (occ.direction === direction ||
            (branch === 'tiel' && sig.distanceM >= SINGLE_TRACK_GUARD_START_M - 300)) &&
          occupantConflictsSignalBlock(sig.distanceM, nextSig?.distanceM, trackRole, occ, branch)
        ) {
          blockOccupied = true;
          break;
        }
      }
    }

    if (branch === 'tiel') {
      if (
        direction === 1 &&
        sig.distanceM >= 39800 &&
        sig.distanceM <= 40180 &&
        (singleTrackOccupied || conflictingDir)
      ) {
        blockOccupied = true;
      } else if (
        direction === -1 &&
        sig.distanceM >= 42020 &&
        sig.distanceM <= 42360 &&
        (singleTrackOccupied || conflictingDir)
      ) {
        blockOccupied = true;
      }
    }

    if (blockOccupied) {
      aspects[sig.id] = 'red';
      continue;
    }

    const nextAspect = nextSig ? aspects[nextSig.id] : 'green';
    if (nextAspect === 'red' || sig.speedLimitKmh <= 45) {
      aspects[sig.id] = 'orange';
    } else if (nextAspect === 'orange' || sig.speedLimitKmh <= 65) {
      aspects[sig.id] = 'orange_6';
    } else {
      aspects[sig.id] = 'green';
    }
  }

  return aspects;
}

export function computePassedSignalAspect(
  signals: SignalDef[],
  nonPlayerOccupants: TrafficOccupant[],
  distanceM: number,
  direction: 1 | -1,
  trackRole: TrackRole,
  branch: CorridorBranch = 'tiel',
): SignalAspect {
  const ordered = getOrderedSignals(signals, direction, branch);
  let lastPassedSig: SignalDef | null = null;
  let smallestBehind = Infinity;
  for (const sig of ordered) {
    const behind = (distanceM - sig.distanceM) * direction;
    if (behind >= 0 && behind < smallestBehind) {
      smallestBehind = behind;
      lastPassedSig = sig;
    }
  }
  if (!lastPassedSig || smallestBehind > 2600) {
    return 'green';
  }
  const aspectsNoPlayer = computeSignalAspects(signals, nonPlayerOccupants, direction, trackRole, branch);
  return aspectsNoPlayer[lastPassedSig.id] ?? 'green';
}

export function stepAiTraffic(
  aiTrains: AiTrainState[],
  dt: number,
  playerDistM: number,
  playerDir: 1 | -1,
  playerRole: TrackRole,
  _signalAspectsSouth: Record<string, SignalAspect>,
  _signalAspectsNorth: Record<string, SignalAspect>,
  playerConsistLenM = 102,
  aspectsByRole?: Partial<Record<TrackRole, Record<string, SignalAspect>>>,
  scenarioId: ScenarioId = 'free_drive',
  playerBranch: CorridorBranch = 'tiel',
): void {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  if (clampedDt <= 0) return;

  const allOccupants: TrafficOccupant[] = [
    {
      distanceM: playerDistM,
      direction: playerDir,
      role: playerRole,
      branch: playerBranch,
      lengthM: playerConsistLenM,
    },
    ...aiTrains.map((a) => ({
      distanceM: a.distanceM,
      direction: a.direction,
      role: a.role,
      branch: a.branch,
      lengthM: a.lengthM,
    })),
  ];

  const roleSignalCache: Record<string, Record<string, SignalAspect>> = {};
  if (aspectsByRole) {
    for (const r of Object.keys(aspectsByRole) as TrackRole[]) {
      const m = aspectsByRole[r];
      if (m) {
        const d = r === 'ic_left' || r === 'spr_left' ? -1 : 1;
        roleSignalCache[`${playerBranch}:${d}:${r}`] = m;
      }
    }
  }

  for (let idx = 0; idx < aiTrains.length; idx++) {
    const ai = aiTrains[idx];
    const aiBranch: CorridorBranch = ai.branch === 'den_bosch' ? 'den_bosch' : 'tiel';

    if (ai.isScenarioCouplingTarget) {
      ai.speedMs = 0;
      ai.doorsOpen = false;
      ai.doorOpenFraction = 0;
      ai.holdingReason = 'station';
      continue;
    }

    const targetDoor = ai.kind === 'passenger' && ai.doorsOpen ? 1 : 0;
    ai.doorOpenFraction += (targetDoor - ai.doorOpenFraction) * Math.min(1, 7.5 * clampedDt);

    if (ai.kind === 'passenger' && ai.doorsOpen) {
      ai.speedMs = 0;
      ai.holdingReason = 'station';
      ai.dwellTimerS -= clampedDt;
      if (ai.dwellTimerS <= 0) {
        ai.doorsOpen = false;
        ai.dwellTimerS = 0;
        ai.holdingReason = 'none';
      } else {
        continue;
      }
    }

    const endDist = aiBranch === 'den_bosch' ? DEN_BOSCH_END_M - 60 : 42540;
    const southMaxM =
      scenarioId === 'scenario_1' && (ai.role === 'ic_right' || ai.role === 'spr_right')
        ? 8900
        : endDist;
    if (ai.direction === 1 && ai.distanceM >= southMaxM) {
      const respawnM = ai.kind === 'freight' ? 850 : 400;
      const clearToWrap = allOccupants.every((o) => Math.abs(o.distanceM - respawnM) > 1050);
      if (clearToWrap) {
        ai.distanceM = respawnM;
        ai.speedMs = 15;
        ai.servedStopIds = {};
        ai.holdingReason = 'none';
      } else {
        ai.speedMs = 0;
        ai.holdingReason = 'traffic';
        continue;
      }
    } else if (ai.direction === -1 && ai.distanceM <= 85) {
      const respawnM =
        scenarioId === 'scenario_1'
          ? ai.kind === 'freight'
            ? 8500
            : 8900
          : aiBranch === 'den_bosch'
            ? DEN_BOSCH_END_M - 1200
            : ai.kind === 'freight'
              ? 38800
              : 39850;
      const clearToWrap = allOccupants.every((o) => Math.abs(o.distanceM - respawnM) > 1050);
      if (clearToWrap) {
        ai.distanceM = respawnM;
        ai.speedMs = 18;
        ai.servedStopIds = {};
        ai.holdingReason = 'none';
      } else {
        ai.speedMs = 0;
        ai.holdingReason = 'traffic';
        continue;
      }
    }

    const routeEnd = aiBranch === 'den_bosch' ? DEN_BOSCH_END_M : 42600;
    const routeLimitMs = getSpeedLimitAt(ai.distanceM, 'full', ai.model, 0, routeEnd, 'free_drive', aiBranch) / 3.6;
    let effectiveCap = ai.maxSpeedMs;
    if (ai.kind === 'freight') {
      ai.freightPhaseS = (ai.freightPhaseS ?? 0) + clampedDt;
      const cycle = ai.freightPhaseS % 44;
      effectiveCap = cycle < 20 ? 17.2 : 26.5;
    }
    let targetSpeedMs = Math.min(effectiveCap, routeLimitMs);
    ai.holdingReason = 'none';

    if (ai.kind === 'passenger') {
      for (const stId of ai.stopIds) {
        if (ai.servedStopIds[stId]) continue;
        const st = STATIONS_FULL.find((s) => s.id === stId);
        if (!st) continue;
        const d = (st.distanceM - ai.distanceM) * ai.direction;
        if (d >= -6 && d <= 850) {
          if (d <= 6 && ai.speedMs < 2.5) {
            ai.distanceM = st.distanceM;
            ai.speedMs = 0;
            ai.doorsOpen = true;
            ai.dwellTimerS = ai.dwellTargetS;
            ai.servedStopIds[stId] = true;
            ai.holdingReason = 'station';
            break;
          }
          const brakeLimit = Math.sqrt(2 * 0.62 * Math.max(0, d));
          if (brakeLimit < targetSpeedMs) {
            targetSpeedMs = brakeLimit;
            ai.holdingReason = 'station';
          }
        }
      }
      if (ai.doorsOpen) continue;
    }

    const cacheKey = `${aiBranch}:${ai.direction}:${ai.role}`;
    let sigMap = roleSignalCache[cacheKey];
    if (!sigMap) {
      sigMap = computeSignalAspects(SIGNALS_FULL, allOccupants, ai.direction, ai.role, aiBranch);
      roleSignalCache[cacheKey] = sigMap;
    }
    const branchSignals = getOrderedSignals(SIGNALS_FULL, ai.direction, aiBranch);
    for (const sig of branchSignals) {
      const d = (sig.distanceM - ai.distanceM) * ai.direction;
      if (d <= 0 || d > 950) continue;
      const asp = sigMap[sig.id] ?? 'green';
      if (asp === 'red') {
        const stopDist = Math.max(0, d - 38);
        const sigSpeed = stopDist <= 2 ? 0 : Math.sqrt(2 * 0.65 * stopDist);
        if (sigSpeed < targetSpeedMs) {
          targetSpeedMs = sigSpeed;
          ai.holdingReason = 'signal';
        }
      } else if (asp === 'orange' && d < 650) {
        const approachCap = Math.max(11.0, Math.sqrt(2 * 0.55 * d));
        if (approachCap < targetSpeedMs) {
          targetSpeedMs = approachCap;
        }
      } else if (asp === 'orange_6' && d < 650) {
        const approachCap = Math.max(16.6, Math.sqrt(2 * 0.6 * d));
        if (approachCap < targetSpeedMs) {
          targetSpeedMs = approachCap;
        }
      }
    }

    let emergencyHold = false;
    for (let j = 0; j < allOccupants.length; j++) {
      if (j === idx + 1) continue;
      const other = allOccupants[j];
      const otherBranch = other.branch ?? playerBranch;
      const otherRearM = other.distanceM - other.direction * (other.lengthM ?? 90);
      const dFront = (other.distanceM - ai.distanceM) * ai.direction;
      const dRear = (otherRearM - ai.distanceM) * ai.direction;
      const dAhead = Math.min(dFront, dRear);
      const safeGapM = 95;
      if (Math.max(dFront, dRear) > 0 && dAhead < 950) {
        const midS = (ai.distanceM + other.distanceM) * 0.5;
        if (
          tracksConflictAt(ai.distanceM, ai.role, other.role, aiBranch, otherBranch) ||
          tracksConflictAt(other.distanceM, ai.role, other.role, aiBranch, otherBranch) ||
          tracksConflictAt(midS, ai.role, other.role, aiBranch, otherBranch)
        ) {
          const usableGap = Math.max(0, dAhead - safeGapM);
          const trafficCap = usableGap <= 2 ? 0 : Math.sqrt(2 * 0.65 * usableGap);
          if (dAhead <= safeGapM + 2) {
            emergencyHold = true;
          }
          if (trafficCap < targetSpeedMs) {
            targetSpeedMs = trafficCap;
            ai.holdingReason = 'traffic';
          }
        }
      }
    }

    const accelRate = ai.kind === 'freight' ? 0.42 : 0.74;
    if (emergencyHold) {
      ai.speedMs = 0;
    } else if (ai.speedMs < targetSpeedMs) {
      ai.speedMs = Math.min(targetSpeedMs, ai.speedMs + accelRate * clampedDt);
    } else if (ai.speedMs > targetSpeedMs) {
      const decelRate = ai.holdingReason === 'traffic' || ai.holdingReason === 'signal' ? 2.2 : 1.45;
      ai.speedMs = Math.max(targetSpeedMs, ai.speedMs - decelRate * clampedDt);
    }
    if (targetSpeedMs <= 0.05 && ai.speedMs < 0.25) {
      ai.speedMs = 0;
    }

    ai.distanceM += ai.direction * ai.speedMs * clampedDt;
    ai.wheelAngle -= (ai.speedMs * clampedDt) / 0.44;
  }
}
