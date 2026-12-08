import type {
  CorridorBranch,
  CrossingDef,
  RouteMode,
  ScenarioId,
  SignalDef,
  StationDef,
  TrackPose,
  TrackRole,
  TrainModelId,
} from './types';

export const INITIAL_SEGMENT_END_M = 9700;
export const FULL_ROUTE_END_M = 42600;
export const DEN_BOSCH_END_M = 53200;

export const STATIONS_FULL: StationDef[] = [
  {
    id: 'utrecht_centraal',
    name: 'Utrecht Centraal',
    shortCode: 'Ut',
    distanceM: 0,
    branch: 'common',
    platformSide: 'right',
    isIslandStation: false,
    platformLengthM: 420,
    waitingPassengers: 48,
    speedLimitAfterKmh: 80,
    biome: 'urban_hub',
    landmark: 'Grand Steel Canopy, 21 Tracks & Dom Tower',
  },
  {
    id: 'utrecht_vaartsche_rijn',
    name: 'Utrecht Vaartsche Rijn',
    shortCode: 'Utvr',
    distanceM: 1300,
    branch: 'common',
    platformSide: 'left',
    isIslandStation: true,
    platformLengthM: 320,
    waitingPassengers: 34,
    speedLimitAfterKmh: 100,
    biome: 'canal_viaduct',
    landmark: 'Vaartsche Rijn Canal Viaduct · Island Platform',
  },
  {
    id: 'utrecht_lunetten',
    name: 'Utrecht Lunetten',
    shortCode: 'Utl',
    distanceM: 3300,
    branch: 'common',
    platformSide: 'left',
    isIslandStation: true,
    platformLengthM: 320,
    waitingPassengers: 28,
    speedLimitAfterKmh: 140,
    biome: 'motorway_park',
    landmark: 'A27 Ring Underpass · Island Platform',
  },
  {
    id: 'houten',
    name: 'Houten',
    shortCode: 'Htn',
    distanceM: 7800,
    branch: 'common',
    platformSide: 'left',
    isIslandStation: true,
    platformLengthM: 340,
    waitingPassengers: 42,
    speedLimitAfterKmh: 140,
    biome: 'suburban_arch',
    landmark: 'Houten Viaduct & Grounded Arch Canopy · Island Platform',
  },
  {
    id: 'houten_castellum',
    name: 'Houten Castellum',
    shortCode: 'Htnc',
    distanceM: 9700,
    branch: 'common',
    platformSide: 'left',
    isIslandStation: true,
    platformLengthM: 320,
    waitingPassengers: 36,
    speedLimitAfterKmh: 80,
    biome: 'castellum_polder',
    landmark: 'Roman Castellum Spoordijk & 80 km/h Switch',
  },
  {
    id: 'culemborg',
    name: 'Culemborg',
    shortCode: 'Cl',
    distanceM: 20700,
    branch: 'common',
    platformSide: 'right',
    isIslandStation: false,
    platformLengthM: 340,
    waitingPassengers: 38,
    speedLimitAfterKmh: 130,
    biome: 'river_town',
    landmark: 'Spoorbrug Culemborg & Culemborg Town',
  },
  {
    id: 'geldermalsen',
    name: 'Geldermalsen',
    shortCode: 'Gdm',
    distanceM: 30000,
    branch: 'common',
    platformSide: 'left',
    isIslandStation: true,
    platformLengthM: 340,
    waitingPassengers: 46,
    speedLimitAfterKmh: 130,
    biome: 'orchard_junction',
    landmark: 'Knooppunt Geldermalsen · 9 Sporen & 3 Perrons',
  },
  {
    id: 'tiel_passewaaij',
    name: 'Tiel Passewaaij',
    shortCode: 'Tlpw',
    distanceM: 39900,
    branch: 'tiel',
    platformSide: 'right',
    isIslandStation: false,
    platformLengthM: 320,
    waitingPassengers: 30,
    speedLimitAfterKmh: 90,
    biome: 'betuwe_suburb',
    landmark: 'Passewaaij & Single-Track Transition',
  },
  {
    id: 'tiel',
    name: 'Tiel',
    shortCode: 'Tl',
    distanceM: 42600,
    branch: 'tiel',
    platformSide: 'left',
    isIslandStation: true,
    platformLengthM: 360,
    waitingPassengers: 24,
    speedLimitAfterKmh: 40,
    biome: 'terminus',
    landmark: 'Betuwe Terminus · Island Platform',
  },
  {
    id: 'zaltbommel',
    name: 'Zaltbommel',
    shortCode: 'Zbm',
    distanceM: 39500,
    branch: 'den_bosch',
    platformSide: 'left',
    isIslandStation: true,
    platformLengthM: 340,
    waitingPassengers: 36,
    speedLimitAfterKmh: 140,
    biome: 'river_town',
    landmark: 'Waal Spoorbrug & Bommelerwaard Spoordijk · Eilandperron',
  },
  {
    id: 's_hertogenbosch',
    name: "'s-Hertogenbosch",
    shortCode: 'Ht',
    distanceM: DEN_BOSCH_END_M,
    branch: 'den_bosch',
    platformSide: 'left',
    isIslandStation: true,
    platformLengthM: 400,
    waitingPassengers: 54,
    speedLimitAfterKmh: 40,
    biome: 'terminus',
    landmark: "Stationshal 's-Hertogenbosch · 12 Sporen & 5 Perrons",
  },
];

export const CROSSINGS_FULL: CrossingDef[] = [
  {
    id: 'cr_lunetten_zuid',
    name: 'Overweg Laagravenseweg',
    distanceM: 4550,
    branch: 'common',
    roadAngleRad: -0.1,
    roadWidthM: 12,
  },
  {
    id: 'cr_schalkwijk_noord',
    name: 'Overweg Kanaaldijk',
    distanceM: 6150,
    branch: 'common',
    roadAngleRad: 0.08,
    roadWidthM: 11,
  },
  {
    id: 'cr_houten_zuid',
    name: 'Overweg Schalkwijkseweg',
    distanceM: 8820,
    branch: 'common',
    roadAngleRad: -0.07,
    roadWidthM: 11,
  },
  {
    id: 'cr_tull_waal',
    name: 'Overweg Tull en t Waal',
    distanceM: 13400,
    branch: 'common',
    roadAngleRad: 0.12,
    roadWidthM: 10,
  },
  {
    id: 'cr_lekdijk_noord',
    name: 'Overweg Lekdijk Noord',
    distanceM: 16400,
    branch: 'common',
    roadAngleRad: -0.08,
    roadWidthM: 10,
  },
  {
    id: 'cr_culemborg_rijks',
    name: 'Overweg Kuilenburgseveld',
    distanceM: 22200,
    branch: 'common',
    roadAngleRad: 0.06,
    roadWidthM: 12,
  },
  {
    id: 'cr_beesd',
    name: 'Overweg Beesdseweg',
    distanceM: 23800,
    branch: 'common',
    roadAngleRad: 0.1,
    roadWidthM: 11,
  },
  {
    id: 'cr_tielerweg',
    name: 'Overweg Kuilenburgseweg',
    distanceM: 27400,
    branch: 'common',
    roadAngleRad: -0.09,
    roadWidthM: 10,
  },
  // Tiel branch (>30.2 km)
  {
    id: 'cr_lingedijk',
    name: 'Overweg Lingedijk',
    distanceM: 32600,
    branch: 'tiel',
    roadAngleRad: -0.11,
    roadWidthM: 11,
  },
  {
    id: 'cr_wadenoijen',
    name: 'Overweg Wadenoijenlaan',
    distanceM: 36500,
    branch: 'tiel',
    roadAngleRad: 0.07,
    roadWidthM: 10,
  },
  {
    id: 'cr_passewaaij_single',
    name: 'Overweg Teisterbantlaan',
    distanceM: 41250,
    branch: 'tiel',
    roadAngleRad: -0.08,
    roadWidthM: 12,
  },
  // 's-Hertogenbosch branch (>30.2 km)
  {
    id: 'cr_waardenburg_db',
    name: 'Overweg Waardenburg',
    distanceM: 33800,
    branch: 'den_bosch',
    roadAngleRad: -0.09,
    roadWidthM: 11,
  },
  {
    id: 'cr_zaltbommel_noord',
    name: 'Overweg Steenweg Zaltbommel',
    distanceM: 36200,
    branch: 'den_bosch',
    roadAngleRad: 0.08,
    roadWidthM: 11,
  },
  {
    id: 'cr_maasdriel',
    name: 'Overweg Maasdriel',
    distanceM: 43200,
    branch: 'den_bosch',
    roadAngleRad: -0.08,
    roadWidthM: 11,
  },
  {
    id: 'cr_hedel',
    name: 'Overweg Hedelseweg',
    distanceM: 46200,
    branch: 'den_bosch',
    roadAngleRad: 0.09,
    roadWidthM: 11,
  },
  {
    id: 'cr_orthen',
    name: 'Overweg Orthenseweg',
    distanceM: 50400,
    branch: 'den_bosch',
    roadAngleRad: -0.07,
    roadWidthM: 12,
  },
];

function computeBlockLimitAt(s: number, branch: 'common' | CorridorBranch = 'tiel'): number {
  if (s < 1550) return 80;
  if (s < 2350) return 100;
  if (s < 3500) return 120;
  if (s >= 9820 && s <= 10260) return 80;
  if (s >= 29400 && s <= 30350) return 100;
  if (branch === 'den_bosch') {
    if (s >= 52650) return 60;
    return 140;
  }
  if (s >= 40050 && s <= 42150) return 90;
  if (s >= 42150) return 60;
  return 140;
}

function buildBranchSignalChain(branch: CorridorBranch): SignalDef[] {
  const raw: SignalDef[] = [];
  const branchStations = STATIONS_FULL.filter(
    (s) => s.branch === 'common' || s.branch === branch,
  ).sort((a, b) => a.distanceM - b.distanceM);

  const isTerminus = (id: string) => id === 'tiel' || id === 's_hertogenbosch';

  for (const st of branchStations) {
    const half = st.platformLengthM * 0.5;
    const minS = st.id === 'utrecht_centraal' ? -290 : st.distanceM - half;
    const maxS = st.id === 'utrecht_centraal' ? st.platformLengthM - 290 : st.distanceM + half;
    const sigBranch: 'common' | CorridorBranch =
      st.distanceM <= 30000 ? 'common' : branch;

    if (st.id !== 'utrecht_centraal') {
      const nPos = Math.round(minS - 18);
      raw.push({
        id: `sig_plat_${st.id}_n`,
        distanceM: nPos,
        branch: sigBranch,
        speedLimitKmh: computeBlockLimitAt(nPos, branch),
        stationId: st.id,
      });
    }
    if (!isTerminus(st.id)) {
      const sPos = Math.round(maxS + 18);
      raw.push({
        id: `sig_plat_${st.id}_s`,
        distanceM: sPos,
        branch: sigBranch,
        speedLimitKmh: computeBlockLimitAt(sPos, branch),
        stationId: st.id,
      });
    }
  }

  raw.sort((a, b) => a.distanceM - b.distanceM);

  const chain: SignalDef[] = [];
  let blockIdx = 1;
  for (let i = 0; i < raw.length; i++) {
    const cur = raw[i];
    chain.push(cur);
    const next = raw[i + 1];
    if (!next) continue;
    const gap = next.distanceM - cur.distanceM;
    if (gap > 1150) {
      const segments = Math.max(2, Math.round(gap / 1000));
      for (let k = 1; k < segments; k++) {
        const d = Math.round(cur.distanceM + (gap * k) / segments);
        const segBranch: 'common' | CorridorBranch = d <= 30200 ? 'common' : branch;
        const prefix = segBranch === 'den_bosch' ? 'sig_db_blk_' : 'sig_blk_';
        chain.push({
          id: `${prefix}${blockIdx++}`,
          distanceM: d,
          branch: segBranch,
          speedLimitKmh: computeBlockLimitAt(d, segBranch),
        });
      }
    }
  }

  return chain;
}

function buildCorridorSignals(): SignalDef[] {
  const tielChain = buildBranchSignalChain('tiel');
  const dbChain = buildBranchSignalChain('den_bosch');

  const byId = new Map<string, SignalDef>();
  for (const s of tielChain) byId.set(s.id, s);
  for (const s of dbChain) {
    if (!byId.has(s.id)) byId.set(s.id, s);
  }
  return [...byId.values()].sort((a, b) => a.distanceM - b.distanceM);
}

// Sharp switch right past Houten Castellum (120m crisp S-curve crossover extending all the way into IC track)
export const SWITCH_4_TO_2_START_M = 10040;
export const SWITCH_4_TO_2_END_M = 10160;
// Scenario 1 diversion crossovers
export const SWITCH_CUL_CROSS_START_M = 20200;
export const SWITCH_CUL_CROSS_END_M = 20360;
export const SWITCH_CASTELLUM_REJOIN_START_M = 9220;
export const SWITCH_CASTELLUM_REJOIN_END_M = 9380;
export const SCENARIO_1_DELAYED_TRAIN_S = 20595;
// Tighter switches elsewhere
export const SWITCH_2_TO_1_START_M = 40160;
export const SWITCH_2_TO_1_END_M = 40310;
export const SWITCH_1_TO_2_TIEL_START_M = 42110;
export const SWITCH_1_TO_2_TIEL_END_M = 42260;

export interface SwitchZoneDef {
  id: string;
  frogM: number;
  startM: number;
  endM: number;
  branch?: 'common' | CorridorBranch;
  speedLimitSltKmh?: number;
}

export function findSwitchZoneAt(
  distanceM: number,
  zones: readonly SwitchZoneDef[] = SWITCH_ZONES,
  branch: CorridorBranch = 'tiel',
): SwitchZoneDef | null {
  for (const sw of zones) {
    if (sw.branch && sw.branch !== 'common' && sw.branch !== branch) continue;
    if (distanceM >= sw.startM && distanceM <= sw.endM) return sw;
  }
  return null;
}

export function getStationById(id: string): StationDef {
  return STATIONS_FULL.find((s) => s.id === id) ?? STATIONS_FULL[0];
}

export function getBranchForRoute(
  originId: string,
  destinationId: string,
  trainModel: TrainModelId = 'slt',
): CorridorBranch {
  if (trainModel === 'virm') return 'den_bosch';
  if (
    originId === 'zaltbommel' ||
    originId === 's_hertogenbosch' ||
    destinationId === 'zaltbommel' ||
    destinationId === 's_hertogenbosch'
  ) {
    return 'den_bosch';
  }
  return 'tiel';
}

export function getDefaultDestinationForOrigin(
  originId: string,
  routeMode: RouteMode = 'full',
  trainModel: TrainModelId = 'slt',
): string {
  if (trainModel === 'virm') {
    return originId === 's_hertogenbosch' ? 'utrecht_centraal' : 's_hertogenbosch';
  }
  if (originId === 'utrecht_centraal' && routeMode === 'initial') return 'houten_castellum';
  if (originId === 'tiel' || originId === 's_hertogenbosch' || originId === 'zaltbommel') {
    return 'utrecht_centraal';
  }
  return 'tiel';
}

export function getStationsForSegment(
  originId: string,
  destinationId: string,
  trainModel: TrainModelId = 'slt',
): { stations: StationDef[]; direction: 1 | -1 } {
  if (trainModel === 'virm') {
    const northBound = originId === 's_hertogenbosch' || (destinationId === 'utrecht_centraal' && originId !== 'utrecht_centraal');
    const utrecht = getStationById('utrecht_centraal');
    const denBosch = getStationById('s_hertogenbosch');
    return northBound
      ? { stations: [denBosch, utrecht], direction: -1 }
      : { stations: [utrecht, denBosch], direction: 1 };
  }

  const branch = getBranchForRoute(originId, destinationId, trainModel);
  const branchList = STATIONS_FULL.filter(
    (s) => s.branch === 'common' || s.branch === branch,
  ).sort((a, b) => a.distanceM - b.distanceM);

  const oIdxRaw = branchList.findIndex((s) => s.id === originId);
  const dIdxRaw = branchList.findIndex((s) => s.id === destinationId);
  const oIdx = oIdxRaw >= 0 ? oIdxRaw : 0;
  let dIdx = dIdxRaw >= 0 ? dIdxRaw : branchList.length - 1;
  if (dIdx === oIdx) {
    dIdx = oIdx === branchList.length - 1 ? 0 : branchList.length - 1;
  }

  const direction: 1 | -1 = dIdx > oIdx ? 1 : -1;
  const slice =
    direction === 1
      ? branchList.slice(oIdx, dIdx + 1)
      : branchList.slice(dIdx, oIdx + 1).reverse();

  return { stations: slice, direction };
}

export function getStationsForRoute(
  mode: RouteMode,
  trainModel: TrainModelId = 'slt',
  branch: CorridorBranch = 'tiel',
): StationDef[] {
  const destId =
    mode === 'initial'
      ? 'houten_castellum'
      : branch === 'den_bosch'
        ? 's_hertogenbosch'
        : 'tiel';
  return getStationsForSegment('utrecht_centraal', destId, trainModel).stations;
}

export function getCrossingsForRoute(
  mode: RouteMode,
  branch: CorridorBranch = 'tiel',
): CrossingDef[] {
  if (mode === 'initial') {
    return CROSSINGS_FULL.filter((c) => c.distanceM < INITIAL_SEGMENT_END_M + 100);
  }
  return CROSSINGS_FULL.filter((c) => c.branch === 'common' || c.branch === branch);
}

export function getSignalsForBranch(branch: CorridorBranch = 'tiel'): SignalDef[] {
  return SIGNALS_FULL.filter((s) => s.branch === 'common' || s.branch === branch);
}

export function getRouteEndDistanceM(
  mode: RouteMode,
  branch: CorridorBranch = 'tiel',
): number {
  if (mode === 'initial') return INITIAL_SEGMENT_END_M;
  return branch === 'den_bosch' ? DEN_BOSCH_END_M : FULL_ROUTE_END_M;
}

export function getPlayerTrackRole(trainModel: TrainModelId, direction: 1 | -1 = 1): TrackRole {
  if (direction === -1) {
    return trainModel === 'virm' ? 'ic_left' : 'spr_left';
  }
  return trainModel === 'virm' ? 'ic_right' : 'spr_right';
}

export function getPlatformBoundsS(st: StationDef): { minS: number; maxS: number } {
  if (st.id === 'utrecht_centraal') {
    return { minS: -290, maxS: st.platformLengthM - 290 };
  }
  const half = st.platformLengthM * 0.5;
  return { minS: st.distanceM - half, maxS: st.distanceM + half };
}

export function isInPlatformStopZone(
  distanceM: number,
  st: StationDef,
  direction: 1 | -1 = 1,
  leadCarLengthM = 18.6,
): boolean {
  const { minS, maxS } = getPlatformBoundsS(st);
  const noseS = distanceM + direction * (leadCarLengthM * 0.5);
  if (direction === 1) {
    return noseS >= minS + 18 && noseS <= maxS + 6;
  }
  return noseS <= maxS - 18 && noseS >= minS - 6;
}

export function getPlatformCenterLatForDirection(st: StationDef, direction: 1 | -1): number {
  if (st.id === 'utrecht_centraal') {
    return direction === 1 ? 11.2 : -10.8;
  }
  if (st.isIslandStation) {
    return 0;
  }
  return direction === 1 ? 6.86 : -6.86;
}

export function getPlatformDoorSide(
  st: StationDef,
  trainModel: TrainModelId,
  direction: 1 | -1 = 1,
  overrideTrackRole?: TrackRole,
  branch: CorridorBranch = 'tiel',
): 'left' | 'right' {
  const role = overrideTrackRole ?? getPlayerTrackRole(trainModel, direction);
  const trainLat = getTrackLateralOffset(st.distanceM, role, branch);
  const platLat = getPlatformCenterLatForDirection(st, direction);
  const delta = (platLat - trainLat) * direction;
  return delta >= 0 ? 'right' : 'left';
}

export function getSpeedLimitAt(
  distanceM: number,
  mode: RouteMode,
  trainModel: TrainModelId = 'slt',
  originDistanceM = 0,
  destinationDistanceM = getRouteEndDistanceM(mode),
  scenarioId: ScenarioId = 'free_drive',
  branch: CorridorBranch = 'tiel',
): number {
  if (Math.abs(distanceM - destinationDistanceM) < 350) return 60;
  if (Math.abs(distanceM - originDistanceM) < 280) return 80;

  if (scenarioId === 'scenario_1') {
    if (
      (distanceM >= SWITCH_CUL_CROSS_START_M - 70 && distanceM <= SWITCH_CUL_CROSS_END_M + 70) ||
      (distanceM >= SWITCH_CASTELLUM_REJOIN_START_M - 70 && distanceM <= SWITCH_CASTELLUM_REJOIN_END_M + 70)
    ) {
      return 80;
    }
  }

  if (distanceM < 1550) return 80;
  if (distanceM < 2350) return 100;
  if (distanceM < 3500) return 120;

  if (distanceM >= 9820 && distanceM <= 10260) {
    return trainModel === 'slt' ? 80 : 140;
  }

  if (distanceM >= 29400 && distanceM <= 30350) return 100;

  if (branch === 'tiel' && distanceM >= 40050 && distanceM <= 42150) return 90;

  return 140;
}

export function isBuildingZoneAt(s: number, branch: CorridorBranch = 'tiel'): boolean {
  if (s >= -140 && s <= 3550) return true;
  if (s >= 7450 && s <= 9950) return true;
  if (s >= 18360 && s <= 21450) return true;
  if (s >= 29300 && s <= 30700) return true;
  if (branch === 'den_bosch') {
    if (s >= 38750 && s <= 40350) return true; // Zaltbommel
    if (s >= 51800 && s <= 53650) return true; // 's-Hertogenbosch
    return false;
  }
  if (s >= 39550 && s <= 42780) return true;
  return false;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function stationSplayFactor(
  s: number,
  stationCenterM: number,
  platformLenM: number,
  frontReach = platformLenM * 0.5 + 32,
  ramp = 126,
): number {
  const backReach = platformLenM * 0.5 + 32;
  const up = smoothstep(stationCenterM - backReach - ramp, stationCenterM - backReach, s);
  const down = 1 - smoothstep(stationCenterM + frontReach, stationCenterM + frontReach + ramp, s);
  return up * down;
}

export function getTrackCountAt(s: number, branch: CorridorBranch = 'tiel'): 4 | 2 | 1 {
  if (s <= SWITCH_4_TO_2_END_M) return 4;
  if (branch === 'tiel' && s >= SWITCH_2_TO_1_END_M && s < SWITCH_1_TO_2_TIEL_START_M) return 1;
  return 2;
}

export interface UtrechtYardTrackDef {
  trackNumber: number; // 1..21
  group: 'west_branch' | 'main_feeder' | 'east_parallel';
  startM: number;
  endM: number;
  getLateralAt: (s: number) => number;
  signalAtM: number;
  signalLateralOffset: number;
}

export function generateUtrechtYardTracks(): UtrechtYardTrackDef[] {
  const tracks: UtrechtYardTrackDef[] = [];

  const westStarts = [-90.0, -84.8, -74.0, -68.8, -58.0, -52.8, -42.0, -36.8, -26.0, -20.8];
  const westSignalOffsets = [-2.5, 2.5, -2.5, 2.5, -2.5, 2.5, -2.5, 2.5, -2.5, 2.4];

  for (let i = 0; i < 10; i++) {
    const startLat = westStarts[i];
    const ladderTarget = i < 5 ? -66.0 : -36.0;
    const mergeStart = 215 + (i % 5) * 28;
    const mergeEnd = 335 + (i % 5) * 28;
    const branchStart = 620;
    const branchEnd = 1480;
    tracks.push({
      trackNumber: i + 1,
      group: 'west_branch',
      startM: -360,
      endM: i === 0 || i === 5 ? 1480 : 840,
      signalAtM: 142,
      signalLateralOffset: westSignalOffsets[i],
      getLateralAt: (s: number) => {
        const mT = smoothstep(mergeStart, mergeEnd, s);
        const latMerged = startLat + (ladderTarget - startLat) * mT;
        const bT = smoothstep(branchStart, branchEnd, s);
        return latMerged - bT * bT * 210;
      },
    });
  }

  const feederDefs: Array<{ num: number; role: TrackRole | 'extra_13'; sigOff: number }> = [
    { num: 11, role: 'ic_left', sigOff: 2.5 },
    { num: 12, role: 'spr_left', sigOff: -2.5 },
    { num: 13, role: 'extra_13', sigOff: 2.9 },
    { num: 14, role: 'spr_right', sigOff: 2.5 },
    { num: 15, role: 'ic_right', sigOff: -2.5 },
  ];
  for (const fd of feederDefs) {
    if (fd.role === 'extra_13') {
      tracks.push({
        trackNumber: 13,
        group: 'main_feeder',
        startM: -360,
        endM: 520,
        signalAtM: 142,
        signalLateralOffset: fd.sigOff,
        getLateralAt: (s: number) => {
          const mergeT = smoothstep(250, 410, s);
          const target = getTrackLateralOffset(s, 'spr_right');
          return target * mergeT;
        },
      });
    } else {
      const role = fd.role;
      tracks.push({
        trackNumber: fd.num,
        group: 'main_feeder',
        startM: -360,
        endM: 1400,
        signalAtM: 142,
        signalLateralOffset: fd.sigOff,
        getLateralAt: (s: number) => getTrackLateralOffset(s, role),
      });
    }
  }

  const eastStarts = [21.8, 27.0, 37.8, 43.0, 53.8, 59.0];
  const eastSignalOffsets = [-2.5, 2.5, -2.5, 2.5, -2.5, 2.5];
  for (let i = 0; i < 6; i++) {
    const startLat = eastStarts[i];
    const isEastBranchOut = i >= 3;
    const vaartLat = 15.5 + i * 5.0;

    tracks.push({
      trackNumber: 16 + i,
      group: 'east_parallel',
      startM: -360,
      endM: isEastBranchOut ? (i === 3 ? 2480 : 1960) : 1860,
      signalAtM: 142,
      signalLateralOffset: eastSignalOffsets[i],
      getLateralAt: (s: number) => {
        const throatT = smoothstep(220, 740, s);
        const baseLat = startLat + (vaartLat - startLat) * throatT;
        if (s < 1440) return baseLat;

        if (isEastBranchOut) {
          const mT = smoothstep(1460, 1680, s);
          const mergedLat = vaartLat + (34.0 - vaartLat) * mT;
          const bT = smoothstep(1700, 2480, s);
          return mergedLat + bT * bT * 195;
        } else {
          const targetRole: TrackRole = i === 0 ? 'spr_right' : 'ic_right';
          const targetLat = getTrackLateralOffset(s, targetRole);
          const cT = smoothstep(1460 + i * 45, 1680 + i * 25, s);
          return baseLat + (targetLat - baseLat) * cT;
        }
      },
    });
  }

  return tracks;
}

export const UTRECHT_YARD_TRACKS = generateUtrechtYardTracks();

export interface StationYardTrackDef {
  trackNumber: number;
  kind: 'branch_off' | 'converging';
  startM: number;
  endM: number;
  getLateralAt: (s: number) => number;
}

// Geldermalsen: 9 tracks (T1 branches off map west; T2..T9 converge north & south onto mainline without crossing)
export function generateGeldermalsenYardTracks(): StationYardTrackDef[] {
  const stationLats = [-26.4, -22.0, -13.2, -8.8, -4.4, 4.4, 8.8, 17.6, 22.0];
  // North/south ladder ranks strictly increase outward from mainline feeders T5 (-4.4) and T6 (+4.4)
  // Left feeder T5 -> T4 (rank 1), T3 (rank 2), T2 (rank 3). Right feeder T6 -> T7 (rank 1), T8 (rank 2), T9 (rank 3).
  const t2Fn = (s: number) => {
    const targetLat = getTrackLateralOffset(s, 'ic_left', 'tiel');
    if (s < 30000) {
      const t = smoothstep(29515, 29820, s);
      return targetLat + (-22.0 - targetLat) * t;
    }
    const t = smoothstep(30180, 30350, s);
    return -22.0 + (targetLat - -22.0) * t;
  };

  return stationLats.map((stLat, idx) => {
    const trackNumber = idx + 1;
    if (trackNumber === 1) {
      return {
        trackNumber,
        kind: 'branch_off',
        startM: 29680,
        endM: 31150,
        getLateralAt: (s: number) => {
          if (s < 30000) {
            // North side smoothly diverges west off T2 without crossing T2
            const baseT2 = t2Fn(s);
            const divergeT = smoothstep(29680, 29830, s);
            return baseT2 + (stLat - baseT2) * divergeT;
          }
          const branchT = smoothstep(30190, 31120, s);
          return stLat - branchT * branchT * 215;
        },
      };
    }

    const feederRole: TrackRole = stLat < 0 ? 'ic_left' : 'ic_right';
    const rank = stLat < 0 ? 4 - idx : idx - 5; // 1 (innermost extra), 2 (mid), 3 (outermost)
    const fanNorthStart = 29680 - rank * 55; // 29625, 29570, 29515
    const fanNorthEnd = 29820;
    const fanSouthStart = 30180;
    const fanSouthEnd = 30260 + rank * 30; // 30290, 30320, 30350

    return {
      trackNumber,
      kind: 'converging',
      startM: fanNorthStart,
      endM: fanSouthEnd,
      getLateralAt: (s: number) => {
        const targetLat = getTrackLateralOffset(s, feederRole, 'tiel');
        if (s < 30000) {
          const t = smoothstep(fanNorthStart, fanNorthEnd, s);
          return targetLat + (stLat - targetLat) * t;
        }
        const t = smoothstep(fanSouthStart, fanSouthEnd, s);
        return stLat + (targetLat - stLat) * t;
      },
    };
  });
}

// 's-Hertogenbosch: 12 tracks (T1..T12) across 5 island platforms converging into the Den Bosch double-track
export function generateDenBoschYardTracks(): StationYardTrackDef[] {
  const stationLats = [
    -35.2, -30.8, -22.0, -17.6, -8.8, -4.4, 4.4, 8.8, 17.6, 22.0, 30.8, 35.2,
  ];
  return stationLats.map((stLat, idx) => {
    const trackNumber = idx + 1;
    const feederRole: TrackRole = stLat < 0 ? 'ic_left' : 'ic_right';
    const rank = stLat < 0 ? 5 - idx : idx - 6; // 0 for T6/T7 feeders, 1..5 outward
    const fanStart = 52790 - rank * 50; // outer tracks diverge earlier -> strictly non-crossing
    const fanEnd = 52980;
    return {
      trackNumber,
      kind: 'converging',
      startM: fanStart,
      endM: 53560,
      getLateralAt: (s: number) => {
        const targetLat = getTrackLateralOffset(s, feederRole, 'den_bosch');
        const t = smoothstep(fanStart, fanEnd, s);
        return targetLat + (stLat - targetLat) * t;
      },
    };
  });
}

export const GELDERMALSEN_YARD_TRACKS: StationYardTrackDef[] = generateGeldermalsenYardTracks();
export const DEN_BOSCH_YARD_TRACKS: StationYardTrackDef[] = generateDenBoschYardTracks();

export const SIGNALS_FULL: SignalDef[] = buildCorridorSignals();

function findFrogCrossingM(
  sStart: number,
  sEnd: number,
  fnA: (s: number) => number,
  fnB: (s: number) => number,
  targetSepM = 1.435,
): number {
  let bestS = (sStart + sEnd) * 0.5;
  let bestDiff = Infinity;
  for (let s = sStart; s <= sEnd; s += 0.5) {
    const sep = Math.abs(fnA(s) - fnB(s));
    const diff = Math.abs(sep - targetSepM);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestS = s;
    }
  }
  return Math.round(bestS * 10) / 10;
}

function makeFrogZone(
  id: string,
  frogM: number,
  speedLimitSltKmh?: number,
  branch: 'common' | CorridorBranch = 'common',
): SwitchZoneDef {
  return {
    id,
    frogM,
    startM: frogM - 3.0,
    endM: frogM + 3.0,
    branch,
    ...(speedLimitSltKmh !== undefined ? { speedLimitSltKmh } : {}),
  };
}

export const SWITCH_ZONES: SwitchZoneDef[] = (() => {
  const track13 = UTRECHT_YARD_TRACKS.find((t) => t.trackNumber === 13)!;
  const track16 = UTRECHT_YARD_TRACKS.find((t) => t.trackNumber === 16)!;
  const track17 = UTRECHT_YARD_TRACKS.find((t) => t.trackNumber === 17)!;

  return [
    makeFrogZone(
      'sw_ut_13',
      findFrogCrossingM(250, 410, (s) => track13.getLateralAt(s), (s) => getTrackLateralOffset(s, 'spr_right')),
    ),
    makeFrogZone(
      'sw_vr_16',
      findFrogCrossingM(1460, 1740, (s) => track16.getLateralAt(s), (s) => getTrackLateralOffset(s, 'spr_right')),
    ),
    makeFrogZone(
      'sw_vr_17',
      findFrogCrossingM(1490, 1780, (s) => track17.getLateralAt(s), (s) => getTrackLateralOffset(s, 'ic_right')),
    ),
    makeFrogZone(
      'sw_htnc_40',
      findFrogCrossingM(
        SWITCH_4_TO_2_START_M,
        SWITCH_4_TO_2_END_M,
        (s) => getTrackLateralOffset(s, 'spr_right'),
        (s) => getTrackLateralOffset(s, 'ic_right'),
      ),
      80,
    ),
    makeFrogZone('sw_gdm_in', 29725),
    makeFrogZone('sw_gdm_out', 30275),
    makeFrogZone('sw_gdm_db_fork', 30560, undefined, 'den_bosch'),
    makeFrogZone(
      'sw_cul_cross_r',
      findFrogCrossingM(
        SWITCH_CUL_CROSS_START_M,
        SWITCH_CUL_CROSS_START_M + 80,
        (s) => getCulemborgCrossoverLateralAt(s),
        (s) => getTrackLateralOffset(s, 'ic_right'),
      ),
      80,
    ),
    makeFrogZone(
      'sw_cul_cross_l',
      findFrogCrossingM(
        SWITCH_CUL_CROSS_START_M + 80,
        SWITCH_CUL_CROSS_END_M,
        (s) => getCulemborgCrossoverLateralAt(s),
        (s) => getTrackLateralOffset(s, 'ic_left'),
      ),
      80,
    ),
    makeFrogZone(
      'sw_cast_rejoin_l',
      findFrogCrossingM(
        SWITCH_CASTELLUM_REJOIN_START_M,
        SWITCH_CASTELLUM_REJOIN_START_M + 80,
        (s) => getCastellumCrossoverLateralAt(s),
        (s) => getTrackLateralOffset(s, 'spr_left'),
      ),
      80,
    ),
    makeFrogZone(
      'sw_cast_rejoin_r',
      findFrogCrossingM(
        SWITCH_CASTELLUM_REJOIN_START_M + 80,
        SWITCH_CASTELLUM_REJOIN_END_M,
        (s) => getCastellumCrossoverLateralAt(s),
        (s) => getTrackLateralOffset(s, 'spr_right'),
      ),
      80,
    ),
    makeFrogZone(
      'sw_tlpw_2to1',
      findFrogCrossingM(
        SWITCH_2_TO_1_START_M,
        SWITCH_2_TO_1_END_M,
        (s) => getTrackLateralOffset(s, 'ic_right'),
        (s) => getTrackLateralOffset(s, 'ic_left'),
      ),
      undefined,
      'tiel',
    ),
    makeFrogZone(
      'sw_tl_1to2',
      findFrogCrossingM(
        SWITCH_1_TO_2_TIEL_START_M,
        SWITCH_1_TO_2_TIEL_END_M,
        (s) => getTrackLateralOffset(s, 'ic_right'),
        (s) => getTrackLateralOffset(s, 'ic_left'),
      ),
      undefined,
      'tiel',
    ),
    makeFrogZone('sw_ht_approach', 52740, undefined, 'den_bosch'),
  ];
})();

export function getCorridorTrackBoundsAt(
  s: number,
  branch: CorridorBranch = 'tiel',
): { minLat: number; maxLat: number } {
  const tc = getTrackCountAt(s, branch);
  const activeRoles: TrackRole[] =
    tc === 4
      ? ['ic_left', 'spr_left', 'spr_right', 'ic_right']
      : tc === 1
        ? ['single']
        : ['ic_left', 'ic_right'];

  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const r of activeRoles) {
    const l = getTrackLateralOffset(s, r, branch);
    if (l < minLat) minLat = l;
    if (l > maxLat) maxLat = l;
  }
  if (s <= 2600) {
    for (const yt of UTRECHT_YARD_TRACKS) {
      if (s >= yt.startM - 20 && s <= yt.endM + 20) {
        const l = yt.getLateralAt(s);
        if (l < minLat) minLat = l;
        if (l > maxLat) maxLat = l;
      }
    }
  }
  if (s >= 29480 && s <= 30380) {
    for (const yt of GELDERMALSEN_YARD_TRACKS) {
      if (s >= yt.startM - 15 && s <= yt.endM + 15) {
        const l = yt.getLateralAt(s);
        if (l < minLat) minLat = l;
        if (l > maxLat) maxLat = l;
      }
    }
  }
  if (branch === 'den_bosch' && s >= 52500) {
    for (const yt of DEN_BOSCH_YARD_TRACKS) {
      if (s >= yt.startM - 15 && s <= yt.endM + 15) {
        const l = yt.getLateralAt(s);
        if (l < minLat) minLat = l;
        if (l > maxLat) maxLat = l;
      }
    }
  }
  return { minLat, maxLat };
}

export function getMinTrackClearanceAt(
  s: number,
  lat: number,
  excludeTrackNumber?: number,
  branch: CorridorBranch = 'tiel',
): number {
  let minD = Infinity;
  for (const yt of UTRECHT_YARD_TRACKS) {
    if (yt.trackNumber === excludeTrackNumber) continue;
    if (s >= yt.startM && s <= yt.endM) {
      minD = Math.min(minD, Math.abs(lat - yt.getLateralAt(s)));
    }
  }
  if (s >= 29480 && s <= 31180) {
    for (const yt of GELDERMALSEN_YARD_TRACKS) {
      if (s >= yt.startM && s <= yt.endM) {
        minD = Math.min(minD, Math.abs(lat - yt.getLateralAt(s)));
      }
    }
  }
  if (branch === 'den_bosch' && s >= 52500) {
    for (const yt of DEN_BOSCH_YARD_TRACKS) {
      if (s >= yt.startM && s <= yt.endM) {
        minD = Math.min(minD, Math.abs(lat - yt.getLateralAt(s)));
      }
    }
  }
  const tc = getTrackCountAt(s, branch);
  const roles: TrackRole[] =
    tc === 4
      ? ['ic_left', 'spr_left', 'spr_right', 'ic_right']
      : tc === 1
        ? ['single']
        : ['ic_left', 'ic_right'];
  for (const r of roles) {
    if (excludeTrackNumber === 11 && r === 'ic_left') continue;
    if (excludeTrackNumber === 12 && r === 'spr_left') continue;
    if (excludeTrackNumber === 14 && r === 'spr_right') continue;
    if (excludeTrackNumber === 15 && r === 'ic_right') continue;
    minD = Math.min(minD, Math.abs(lat - getTrackLateralOffset(s, r, branch)));
  }
  return minD;
}

export function getTrackLateralOffset(
  s: number,
  role: TrackRole,
  branch: CorridorBranch = 'tiel',
): number {
  if (role === 'single') {
    if (branch === 'tiel' && s >= SWITCH_1_TO_2_TIEL_START_M) {
      const splitT = smoothstep(SWITCH_1_TO_2_TIEL_START_M, SWITCH_1_TO_2_TIEL_END_M, s);
      return splitT * 4.4;
    }
    return 0;
  }

  const isLeft = role === 'ic_left' || role === 'spr_left';
  const sign = isLeft ? -1 : 1;
  const isSpr = role === 'spr_left' || role === 'spr_right';

  if (branch === 'den_bosch' && s >= 30000) {
    const narrowT = smoothstep(10420, 11720, s);
    const baseLat = 7.0 - (7.0 - 2.4) * narrowT;
    const gdmSplay = stationSplayFactor(s, 30000, 340, 185, 65);
    const zbmSplay = stationSplayFactor(s, 39500, 340, 185, 65);
    const htSplay = stationSplayFactor(s, DEN_BOSCH_END_M, 400, 380, 160);
    const splayMax = Math.max(gdmSplay, zbmSplay, htSplay);
    return sign * (baseLat + splayMax * (4.4 - 2.4));
  }

  if (s >= SWITCH_2_TO_1_START_M) {
    const mergeToSingle = smoothstep(SWITCH_2_TO_1_START_M, SWITCH_2_TO_1_END_M, s);
    const splitTiel = smoothstep(SWITCH_1_TO_2_TIEL_START_M, SWITCH_1_TO_2_TIEL_END_M, s);
    const baseTwo = 2.4 * (1 - mergeToSingle);
    const tielIsland = splitTiel * 4.4;
    return sign * (baseTwo + tielIsland);
  }

  if (s >= SWITCH_4_TO_2_END_M) {
    const narrowT = smoothstep(10420, 11720, s);
    const baseLat = 7.0 - (7.0 - 2.4) * narrowT;
    const gdmSplay = stationSplayFactor(s, 30000, 340, 185, 65);
    return sign * (baseLat + gdmSplay * (4.4 - 2.4));
  }

  const utrechtSplay = stationSplayFactor(s, -60, 420, 195, 130);
  const island4 = Math.max(
    stationSplayFactor(s, 1300, 320, 178, 68),
    stationSplayFactor(s, 3300, 320, 185, 72),
    stationSplayFactor(s, 7800, 340, 195, 72),
    stationSplayFactor(s, 9700, 320, 178, 68),
  );

  const utrechtIcExtra = isLeft ? utrechtSplay * 8.4 : utrechtSplay * 9.2;
  const icBase = 7.0 + island4 * 2.0 + utrechtIcExtra;
  if (!isSpr) {
    return sign * icBase;
  }

  const sprStationLat = 2.6 + island4 * (4.4 - 2.6) + utrechtSplay * (6.2 - 2.6);
  const switchT = smoothstep(SWITCH_4_TO_2_START_M, SWITCH_4_TO_2_END_M, s);
  const sprMerged = sprStationLat + (icBase - sprStationLat) * switchT;
  return sign * sprMerged;
}

export function getCulemborgCrossoverLateralAt(s: number): number {
  const latR = getTrackLateralOffset(s, 'ic_right');
  const latL = getTrackLateralOffset(s, 'ic_left');
  const t = smoothstep(SWITCH_CUL_CROSS_START_M, SWITCH_CUL_CROSS_END_M, s);
  return latR + (latL - latR) * t;
}

export function getCastellumCrossoverLateralAt(s: number): number {
  const latL = getTrackLateralOffset(s, 'spr_left');
  const latR = getTrackLateralOffset(s, 'spr_right');
  const t = smoothstep(SWITCH_CASTELLUM_REJOIN_START_M, SWITCH_CASTELLUM_REJOIN_END_M, s);
  return latL + (latR - latL) * t;
}

export function getActiveTrackRole(
  trainModel: TrainModelId,
  direction: 1 | -1,
  distanceM: number,
  scenarioId: ScenarioId = 'free_drive',
  branch: CorridorBranch = 'tiel',
): TrackRole {
  if (
    branch === 'tiel' &&
    distanceM >= SWITCH_2_TO_1_START_M + 90 &&
    distanceM < SWITCH_1_TO_2_TIEL_START_M
  ) {
    return 'single';
  }
  if (scenarioId === 'scenario_1' && direction === -1) {
    if (distanceM >= SWITCH_CUL_CROSS_END_M) return 'ic_left';
    if (distanceM >= SWITCH_CUL_CROSS_START_M) {
      return distanceM >= (SWITCH_CUL_CROSS_START_M + SWITCH_CUL_CROSS_END_M) * 0.5
        ? 'ic_left'
        : 'ic_right';
    }
    if (distanceM >= SWITCH_4_TO_2_END_M) return 'ic_right';
    if (distanceM >= SWITCH_CASTELLUM_REJOIN_END_M) return 'spr_right';
    if (distanceM >= SWITCH_CASTELLUM_REJOIN_START_M) {
      return distanceM >= (SWITCH_CASTELLUM_REJOIN_START_M + SWITCH_CASTELLUM_REJOIN_END_M) * 0.5
        ? 'spr_right'
        : 'spr_left';
    }
    return 'spr_left';
  }
  return getPlayerTrackRole(trainModel, direction);
}

export function getActiveTrackLateralOffset(
  s: number,
  trainModel: TrainModelId,
  direction: 1 | -1,
  scenarioId: ScenarioId = 'free_drive',
  branch: CorridorBranch = 'tiel',
): number {
  if (branch === 'tiel' && s >= SWITCH_2_TO_1_START_M + 90 && s < SWITCH_1_TO_2_TIEL_START_M) {
    return getTrackLateralOffset(s, 'single', branch);
  }
  if (scenarioId === 'scenario_1' && direction === -1) {
    if (s >= SWITCH_CUL_CROSS_END_M) return getTrackLateralOffset(s, 'ic_left', branch);
    if (s >= SWITCH_CUL_CROSS_START_M) return getCulemborgCrossoverLateralAt(s);
    if (s >= SWITCH_4_TO_2_END_M) return getTrackLateralOffset(s, 'ic_right', branch);
    if (s >= SWITCH_CASTELLUM_REJOIN_END_M) return getTrackLateralOffset(s, 'spr_right', branch);
    if (s >= SWITCH_CASTELLUM_REJOIN_START_M) return getCastellumCrossoverLateralAt(s);
    return getTrackLateralOffset(s, 'spr_left', branch);
  }
  return getTrackLateralOffset(s, getPlayerTrackRole(trainModel, direction), branch);
}

// Smooth deterministic spline LUTs sampled every 5 meters
const LUT_START_M = -420;
const LUT_STEP_M = 5;
const LUT_END_M = 43200;
const LUT_COUNT = Math.floor((LUT_END_M - LUT_START_M) / LUT_STEP_M) + 1;

const DB_LUT_START_M = 29900;
const DB_LUT_END_M = 53800;
const DB_LUT_COUNT = Math.floor((DB_LUT_END_M - DB_LUT_START_M) / LUT_STEP_M) + 1;

interface LutEntry {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  yaw: number;
  pitch: number;
  curvature: number;
}

export function getTrackElevationAt(s: number, branch: CorridorBranch = 'tiel'): number {
  const vaartscheViaduct =
    smoothstep(580, 1020, s) * (1 - smoothstep(2800, 3120, s)) * 4.8 +
    smoothstep(1980, 2240, s) * (1 - smoothstep(2790, 3050, s)) * 1.1;
  const houtenViaductRise =
    smoothstep(6900, 7380, s) * (1 - smoothstep(8120, 8540, s)) * 5.6;
  const houtenCastellumDikeRise =
    smoothstep(9060, 9460, s) * (1 - smoothstep(10420, 10960, s)) * 5.4;
  const spoorbrugHoutenRise =
    smoothstep(11480, 11920, s) * (1 - smoothstep(12280, 12720, s)) * 8.4;
  const culemborgSpoordijk =
    smoothstep(16600, 17480, s) * (1 - smoothstep(21000, 21750, s)) * 10.6 +
    smoothstep(17550, 17750, s) * (1 - smoothstep(18150, 18350, s)) * 0.2;
  const lingeBridgeRise = smoothstep(30520, 30680, s) * (1 - smoothstep(30840, 31020, s)) * 3.4;

  let branchElev = 0;
  if (branch === 'den_bosch' && s > 31200) {
    // Waal Spoorbrug (37600..38420m, y ~ 10.8m) + Zaltbommel dike (39500m, y ~ 3.6m)
    const waalAndZbm =
      smoothstep(36300, 37420, s) * (1 - smoothstep(39750, 40500, s)) * 3.6 +
      smoothstep(37100, 37620, s) * (1 - smoothstep(38420, 38950, s)) * 7.2;
    // Maas Spoorbrug (47500..48180m, y ~ 9.8m)
    const maasBridge =
      smoothstep(46500, 47460, s) * (1 - smoothstep(48220, 49100, s)) * 9.8;
    branchElev = waalAndZbm + maasBridge;
  }

  return (
    vaartscheViaduct +
    houtenViaductRise +
    houtenCastellumDikeRise +
    spoorbrugHoutenRise +
    culemborgSpoordijk +
    lingeBridgeRise +
    branchElev
  );
}

function getTrackHeadingAt(s: number): number {
  let heading = 0;
  heading -= 0.14 * smoothstep(380, 1680, s);
  heading += 0.24 * smoothstep(2350, 4850, s);
  heading -= 0.08 * smoothstep(6100, 9100, s);
  heading += 0.12 * smoothstep(13200, 16300, s);
  heading -= 0.16 * smoothstep(17500, 21600, s);
  heading += 0.28 * smoothstep(24200, 29400, s);
  // Tiel bends east starting AFTER Geldermalsen south yard ladder finishes converging (30350m)
  heading -= 1.12 * smoothstep(30370, 34300, s);
  heading += 0.14 * smoothstep(35500, 38300, s);
  heading -= 0.62 * smoothstep(39850, 42150, s);
  return heading;
}

function getDenBoschHeadingAt(s: number): number {
  let heading = getTrackHeadingAt(30000);
  // Diverges south-southwest from Geldermalsen AFTER yard tracks converge (30370m), with crisp initial junction turnout
  heading += 0.18 * smoothstep(30370, 30820, s);
  heading += 0.36 * smoothstep(30820, 33600, s);
  heading -= 0.28 * smoothstep(34400, 37400, s);
  heading += 0.16 * smoothstep(40400, 44200, s);
  heading -= 0.24 * smoothstep(45200, 47300, s);
  heading += 0.12 * smoothstep(48600, 52000, s);
  return heading;
}

function buildTrackLut(): LutEntry[] {
  const entries: LutEntry[] = new Array(LUT_COUNT);
  let cx = 0;
  let cz = 0;

  const zeroIdx = Math.round((0 - LUT_START_M) / LUT_STEP_M);
  const rawPts: Array<{ x: number; y: number; z: number; yaw: number }> = new Array(LUT_COUNT);
  rawPts[zeroIdx] = { x: 0, y: getTrackElevationAt(0, 'tiel'), z: 0, yaw: getTrackHeadingAt(0) };

  cx = 0;
  cz = 0;
  for (let i = zeroIdx + 1; i < LUT_COUNT; i++) {
    const s = LUT_START_M + i * LUT_STEP_M;
    const h = getTrackHeadingAt(s - LUT_STEP_M * 0.5);
    cx += Math.sin(h) * LUT_STEP_M;
    cz -= Math.cos(h) * LUT_STEP_M;
    rawPts[i] = { x: cx, y: getTrackElevationAt(s, 'tiel'), z: cz, yaw: h };
  }

  cx = 0;
  cz = 0;
  for (let i = zeroIdx - 1; i >= 0; i--) {
    const s = LUT_START_M + i * LUT_STEP_M;
    const h = getTrackHeadingAt(s + LUT_STEP_M * 0.5);
    cx -= Math.sin(h) * LUT_STEP_M;
    cz += Math.cos(h) * LUT_STEP_M;
    rawPts[i] = { x: cx, y: getTrackElevationAt(s, 'tiel'), z: cz, yaw: h };
  }

  for (let i = 0; i < LUT_COUNT; i++) {
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(LUT_COUNT - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const tz = dz / len;
    const yaw = Math.atan2(tx, -tz);
    const pitch = Math.asin(Math.max(-1, Math.min(1, ty)));
    const dYaw = next.yaw - prev.yaw;
    const span = Math.max(1, (Math.min(LUT_COUNT - 1, i + 1) - Math.max(0, i - 1)) * LUT_STEP_M);
    entries[i] = {
      x: rawPts[i].x,
      y: rawPts[i].y,
      z: rawPts[i].z,
      tx,
      ty,
      tz,
      yaw,
      pitch,
      curvature: dYaw / span,
    };
  }

  return entries;
}

const TRACK_LUT = buildTrackLut();

function buildDenBoschLut(): LutEntry[] {
  const entries: LutEntry[] = new Array(DB_LUT_COUNT);
  const rawPts: Array<{ x: number; y: number; z: number; yaw: number }> = new Array(DB_LUT_COUNT);
  const joinIdx = Math.round((30000 - DB_LUT_START_M) / LUT_STEP_M);
  const joinTrunkIdx = Math.round((30000 - LUT_START_M) / LUT_STEP_M);
  const joinPt = TRACK_LUT[joinTrunkIdx];

  rawPts[joinIdx] = {
    x: joinPt.x,
    y: getTrackElevationAt(30000, 'den_bosch'),
    z: joinPt.z,
    yaw: getDenBoschHeadingAt(30000),
  };

  let cx = joinPt.x;
  let cz = joinPt.z;
  for (let i = joinIdx + 1; i < DB_LUT_COUNT; i++) {
    const s = DB_LUT_START_M + i * LUT_STEP_M;
    const h = getDenBoschHeadingAt(s - LUT_STEP_M * 0.5);
    cx += Math.sin(h) * LUT_STEP_M;
    cz -= Math.cos(h) * LUT_STEP_M;
    rawPts[i] = { x: cx, y: getTrackElevationAt(s, 'den_bosch'), z: cz, yaw: h };
  }

  for (let i = joinIdx - 1; i >= 0; i--) {
    const s = DB_LUT_START_M + i * LUT_STEP_M;
    const tIdx = Math.round((s - LUT_START_M) / LUT_STEP_M);
    const pt = TRACK_LUT[Math.max(0, tIdx)];
    rawPts[i] = { x: pt.x, y: pt.y, z: pt.z, yaw: pt.yaw };
  }

  for (let i = 0; i < DB_LUT_COUNT; i++) {
    const prev = rawPts[Math.max(0, i - 1)];
    const next = rawPts[Math.min(DB_LUT_COUNT - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const tz = dz / len;
    const yaw = Math.atan2(tx, -tz);
    const pitch = Math.asin(Math.max(-1, Math.min(1, ty)));
    const dYaw = next.yaw - prev.yaw;
    const span = Math.max(1, (Math.min(DB_LUT_COUNT - 1, i + 1) - Math.max(0, i - 1)) * LUT_STEP_M);
    entries[i] = {
      x: rawPts[i].x,
      y: rawPts[i].y,
      z: rawPts[i].z,
      tx,
      ty,
      tz,
      yaw,
      pitch,
      curvature: dYaw / span,
    };
  }

  return entries;
}

const DEN_BOSCH_LUT = buildDenBoschLut();

export function getTrackPoseAt(
  distanceM: number,
  branch: CorridorBranch = 'tiel',
): TrackPose {
  if (branch === 'den_bosch' && distanceM > 30000) {
    const clamped = Math.max(DB_LUT_START_M, Math.min(DB_LUT_END_M - 0.001, distanceM));
    const fIdx = (clamped - DB_LUT_START_M) / LUT_STEP_M;
    const i0 = Math.floor(fIdx);
    const i1 = Math.min(DB_LUT_COUNT - 1, i0 + 1);
    const t = fIdx - i0;
    const a = DEN_BOSCH_LUT[i0];
    const b = DEN_BOSCH_LUT[i1];

    const tx = a.tx + (b.tx - a.tx) * t;
    const ty = a.ty + (b.ty - a.ty) * t;
    const tz = a.tz + (b.tz - a.tz) * t;
    const invLen = 1 / (Math.hypot(tx, ty, tz) || 1);

    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t,
      tx: tx * invLen,
      ty: ty * invLen,
      tz: tz * invLen,
      yaw: a.yaw + (b.yaw - a.yaw) * t,
      pitch: a.pitch + (b.pitch - a.pitch) * t,
      curvature: a.curvature + (b.curvature - a.curvature) * t,
    };
  }

  const clamped = Math.max(LUT_START_M, Math.min(LUT_END_M - 0.001, distanceM));
  const fIdx = (clamped - LUT_START_M) / LUT_STEP_M;
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(LUT_COUNT - 1, i0 + 1);
  const t = fIdx - i0;
  const a = TRACK_LUT[i0];
  const b = TRACK_LUT[i1];

  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tz = a.tz + (b.tz - a.tz) * t;
  const invLen = 1 / (Math.hypot(tx, ty, tz) || 1);

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    tx: tx * invLen,
    ty: ty * invLen,
    tz: tz * invLen,
    yaw: a.yaw + (b.yaw - a.yaw) * t,
    pitch: a.pitch + (b.pitch - a.pitch) * t,
    curvature: a.curvature + (b.curvature - a.curvature) * t,
  };
}

function getWorldPointByLat(
  s: number,
  lat: number,
  branch: CorridorBranch = 'tiel',
): { x: number; y: number; z: number } {
  const p = getTrackPoseAt(s, branch);
  const rLen = Math.hypot(p.tz, p.tx) || 1;
  const rx = -p.tz / rLen;
  const rz = p.tx / rLen;
  return {
    x: p.x + rx * lat,
    y: p.y,
    z: p.z + rz * lat,
  };
}

export function getTrackPoseByLateralFn(
  distanceM: number,
  latFn: (s: number) => number,
  branch: CorridorBranch = 'tiel',
): TrackPose {
  const ds = 2.0;
  const pMid = getTrackPoseAt(distanceM, branch);
  const center = getWorldPointByLat(distanceM, latFn(distanceM), branch);
  const prev = getWorldPointByLat(distanceM - ds, latFn(distanceM - ds), branch);
  const next = getWorldPointByLat(distanceM + ds, latFn(distanceM + ds), branch);

  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const dz = next.z - prev.z;
  const len = Math.hypot(dx, dy, dz) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const tz = dz / len;
  const yaw = Math.atan2(tx, -tz);
  const pitch = Math.asin(Math.max(-1, Math.min(1, ty)));

  const prevYaw = Math.atan2(center.x - prev.x, -(center.z - prev.z));
  const nextYaw = Math.atan2(next.x - center.x, -(next.z - center.z));
  let dYaw = nextYaw - prevYaw;
  while (dYaw > Math.PI) dYaw -= Math.PI * 2;
  while (dYaw < -Math.PI) dYaw += Math.PI * 2;

  return {
    x: center.x,
    y: center.y,
    z: center.z,
    tx,
    ty,
    tz,
    yaw,
    pitch,
    curvature: pMid.curvature + dYaw / (2 * ds),
  };
}

export function getTrackPoseForRole(
  distanceM: number,
  role: TrackRole,
  branch: CorridorBranch = 'tiel',
): TrackPose {
  return getTrackPoseByLateralFn(
    distanceM,
    (s) => getTrackLateralOffset(s, role, branch),
    branch,
  );
}

export function getActiveTrackPose(
  distanceM: number,
  trainModel: TrainModelId,
  direction: 1 | -1,
  scenarioId: ScenarioId = 'free_drive',
  branch: CorridorBranch = 'tiel',
): TrackPose {
  if (scenarioId !== 'scenario_1') {
    return getTrackPoseForRole(distanceM, getPlayerTrackRole(trainModel, direction), branch);
  }
  return getTrackPoseByLateralFn(
    distanceM,
    (s) => getActiveTrackLateralOffset(s, trainModel, direction, scenarioId, branch),
    branch,
  );
}

export interface TrackSpatialClearanceIndex {
  minDistanceToAnyTrackXZ: (wx: number, wz: number, searchRadiusM?: number) => number;
  isClearOfAllTracksXZ: (wx: number, wz: number, minClearM: number) => boolean;
}

// Fast 24m spatial grid covering EVERY mainline, branch, and yard track in world XZ coordinates
export function createTrackSpatialClearanceIndex(): TrackSpatialClearanceIndex {
  const cellSize = 24;
  const cells = new Map<string, Array<{ x: number; z: number }>>();

  const addPt = (wx: number, wz: number) => {
    const gx = Math.floor(wx / cellSize);
    const gz = Math.floor(wz / cellSize);
    const key = `${gx}:${gz}`;
    let list = cells.get(key);
    if (!list) {
      list = [];
      cells.set(key, list);
    }
    list.push({ x: wx, z: wz });
  };

  const sampleLat = (s: number, lat: number, branch: CorridorBranch) => {
    const pt = getWorldPointByLat(s, lat, branch);
    addPt(pt.x, pt.z);
  };

  // 1. Main Tiel corridor active roles (-380..42940m)
  for (let s = -380; s <= 42940; s += 8) {
    const tc = getTrackCountAt(s, 'tiel');
    const roles: TrackRole[] =
      tc === 4
        ? ['ic_left', 'spr_left', 'spr_right', 'ic_right']
        : tc === 1
          ? ['single']
          : ['ic_left', 'ic_right'];
    for (const role of roles) {
      sampleLat(s, getTrackLateralOffset(s, role, 'tiel'), 'tiel');
    }
  }

  // 2. 's-Hertogenbosch branch (30350..53580m)
  for (let s = 30350; s <= 53580; s += 8) {
    sampleLat(s, getTrackLateralOffset(s, 'ic_left', 'den_bosch'), 'den_bosch');
    sampleLat(s, getTrackLateralOffset(s, 'ic_right', 'den_bosch'), 'den_bosch');
  }

  // 3. Yard & branch-off tracks (Utrecht, Geldermalsen including T1 branch-off, 's-Hertogenbosch)
  for (const yt of UTRECHT_YARD_TRACKS) {
    if (yt.trackNumber === 11 || yt.trackNumber === 12 || yt.trackNumber === 14 || yt.trackNumber === 15) {
      continue;
    }
    for (let s = yt.startM; s <= yt.endM; s += 8) {
      sampleLat(s, yt.getLateralAt(s), 'tiel');
    }
  }
  for (const yt of GELDERMALSEN_YARD_TRACKS) {
    if (yt.trackNumber === 5 || yt.trackNumber === 6) continue;
    for (let s = yt.startM; s <= yt.endM; s += 8) {
      sampleLat(s, yt.getLateralAt(s), 'tiel');
    }
  }
  for (const yt of DEN_BOSCH_YARD_TRACKS) {
    if (yt.trackNumber === 6 || yt.trackNumber === 7) continue;
    for (let s = yt.startM; s <= yt.endM; s += 8) {
      sampleLat(s, yt.getLateralAt(s), 'den_bosch');
    }
  }

  const minDistanceToAnyTrackXZ = (wx: number, wz: number, searchRadiusM = 32): number => {
    const gx0 = Math.floor(wx / cellSize);
    const gz0 = Math.floor(wz / cellSize);
    const span = Math.max(1, Math.ceil(searchRadiusM / cellSize));
    let bestSq = Infinity;
    for (let dx = -span; dx <= span; dx++) {
      for (let dz = -span; dz <= span; dz++) {
        const bucket = cells.get(`${gx0 + dx}:${gz0 + dz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i];
          const ddx = wx - p.x;
          const ddz = wz - p.z;
          const dSq = ddx * ddx + ddz * ddz;
          if (dSq < bestSq) bestSq = dSq;
        }
      }
    }
    return bestSq === Infinity ? Infinity : Math.sqrt(bestSq);
  };

  const isClearOfAllTracksXZ = (wx: number, wz: number, minClearM: number): boolean => {
    const gx0 = Math.floor(wx / cellSize);
    const gz0 = Math.floor(wz / cellSize);
    const span = Math.max(1, Math.ceil(minClearM / cellSize));
    const minSq = minClearM * minClearM;
    for (let dx = -span; dx <= span; dx++) {
      for (let dz = -span; dz <= span; dz++) {
        const bucket = cells.get(`${gx0 + dx}:${gz0 + dz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const p = bucket[i];
          const ddx = wx - p.x;
          const ddz = wz - p.z;
          if (ddx * ddx + ddz * ddz < minSq) return false;
        }
      }
    }
    return true;
  };

  return { minDistanceToAnyTrackXZ, isClearOfAllTracksXZ };
}
