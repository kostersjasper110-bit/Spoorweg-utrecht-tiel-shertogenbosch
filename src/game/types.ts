export type TrainModelId = 'slt' | 'virm';

export type SltUnitVariant = 'slt4' | 'slt6';

export const MAX_CONSIST_CARS = 16;

export type TrainLiveryId = 'slt_sprinter' | 'virm_classic' | 'virm_flow';

export type WeatherType = 'clear' | 'morning_mist' | 'rain' | 'storm' | 'golden_dusk';

export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night';

export type SignalAspect = 'green' | 'orange_6' | 'orange' | 'red';

export type TrainKind = 'passenger' | 'freight';

export type CameraMode = 'cab' | 'chase' | 'nose' | 'aerial';

export type RouteMode = 'initial' | 'full';

export type CorridorBranch = 'tiel' | 'den_bosch';

export type GameState = 'title' | 'playing' | 'paused' | 'gameover';

export type TrackRole = 'ic_left' | 'spr_left' | 'spr_right' | 'ic_right' | 'single';

export type ScenarioId = 'free_drive' | 'scenario_1';

export type ScenarioPhase =
  | 'tiel_to_culemborg'
  | 'couple_at_culemborg'
  | 'cross_to_left_track'
  | 'left_track_bridge_to_castellum'
  | 'back_to_right_to_utrecht'
  | 'completed';

export interface LiveMapTrain {
  id: string;
  kind: TrainKind | 'player';
  label: string;
  distanceM: number;
  direction: 1 | -1;
  role: TrackRole;
  branch?: 'common' | CorridorBranch;
  speedKmh: number;
  holdingReason: 'none' | 'signal' | 'traffic' | 'station';
  lengthM?: number;
}

export interface LiveMapSignal {
  id: string;
  distanceM: number;
  branch?: 'common' | CorridorBranch;
  aspect: SignalAspect;
}

export interface ConsistCarDescriptor {
  globalIndex: number;
  unitIndex: number;
  carInUnitIndex: number;
  unitSize: 4 | 6;
  lengthM: number;
  bogieHalfSpanM: number;
  offsetM: number;
  isUnitFrontCab: boolean;
  isUnitRearCab: boolean;
  isTrainLead: boolean;
  isTrainTail: boolean;
  connectionToPrev: 'none' | 'gangway' | 'coupler';
  hasPantograph: boolean;
  classNumber: 1 | 2;
}

export interface ConsistLayout {
  consist: SltUnitVariant[];
  totalCars: number;
  totalLengthM: number;
  leadCarLengthM: number;
  cars: ConsistCarDescriptor[];
}

export interface StationDef {
  id: string;
  name: string;
  shortCode: string;
  distanceM: number;
  branch: 'common' | CorridorBranch;
  platformSide: 'left' | 'right';
  isIslandStation?: boolean;
  platformLengthM: number;
  waitingPassengers: number;
  speedLimitAfterKmh: number;
  biome:
    | 'urban_hub'
    | 'canal_viaduct'
    | 'motorway_park'
    | 'suburban_arch'
    | 'castellum_polder'
    | 'river_town'
    | 'orchard_junction'
    | 'betuwe_suburb'
    | 'terminus';
  landmark: string;
}

export interface CrossingDef {
  id: string;
  name: string;
  distanceM: number;
  branch: 'common' | CorridorBranch;
  roadAngleRad: number;
  roadWidthM: number;
}

export interface SignalDef {
  id: string;
  distanceM: number;
  branch: 'common' | CorridorBranch;
  speedLimitKmh: number;
  stationId?: string;
}

export interface TrackPose {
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

export interface EngineUpgrades {
  tractionLevel: number; // 1..5
  brakeLevel: number; // 1..5
  topSpeedLevel: number; // 1..5
  comfortLevel: number; // 1..5
  unlockedVirm: boolean;
  credits: number;
  bestScore: number;
  completedInitial: boolean;
  completedFull: boolean;
}

export interface TrainSpec {
  id: TrainModelId;
  livery: TrainLiveryId;
  consist: SltUnitVariant[];
  name: string;
  subtitle: string;
  massKg: number;
  basePowerKw: number;
  baseMaxForceN: number;
  baseBrakeForceN: number;
  baseMaxSpeedKmh: number;
  passengerCapacity: number;
  carCount: number;
  carLengthM: number;
  totalLengthM: number;
  bodyHeightM: number;
  doubleDeck: boolean;
  farePerPassenger: number;
}

export interface StopEventFeedback {
  stationName: string;
  errorM: number;
  rating: 'Bullseye' | 'Precise' | 'Good' | 'Acceptable';
  bonusCredits: number;
  passengersBoarded: number;
  timestamp: number;
}

export interface CrossingState {
  id: string;
  distanceM: number;
  isClosed: boolean;
  barrierAngle: number; // 0 = open (vertical), 1 = closed (horizontal)
  bellActive: boolean;
  hornBonusAwarded: boolean;
}

export type HornTone = 'high' | 'low';

export interface SimulationState {
  routeMode: RouteMode;
  scenarioId: ScenarioId;
  scenarioPhase: ScenarioPhase;
  scenarioCoupled: boolean;
  originStationId: string;
  destinationStationId: string;
  direction: 1 | -1;
  branch: CorridorBranch;
  trainModel: TrainModelId;
  consist: SltUnitVariant[];
  livery: TrainLiveryId;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  distanceM: number;
  speedMs: number;
  throttle: number; // -1..+1 (negative = brake, positive = power)
  emergencyBrake: boolean;
  wheelSlip: boolean;
  overspeedSeconds: number;
  atbIntervening: boolean;
  passedSignalAspect: SignalAspect;
  nextStationIndex: number;
  doorsOpen: boolean;
  doorSide: 'left' | 'right';
  boardingProgress: number; // 0..1
  boardingRemainingS: number; // >= 40s minimum station dwell countdown
  wipersOn: boolean;
  lightsOn: boolean;
  interiorLightsOn: boolean;
  stationServed: boolean[];
  passengersOnBoard: number;
  totalPassengersBoarded: number;
  creditsEarnedRun: number;
  score: number;
  elapsedTimeS: number;
  hornActive: boolean;
  hornTone: HornTone;
  hornTimerS: number;
  crossingHornRewardedIds: Record<string, boolean>;
  lastStopFeedback: StopEventFeedback | null;
  routeFinished: boolean;
  perfectStopsCount: number;
  switchBounceVelocity: number;
  switchBounceOffset: number;
  switchRollJolt: number;
  switchClankSeq: number;
  lastSwitchZoneId: string | null;
}

export interface HudSnapshot {
  speedKmh: number;
  speedLimitKmh: number;
  throttle: number;
  distanceM: number;
  totalRouteDistanceM: number;
  routeProgressPct: number;
  nextStationName: string;
  nextStationLandmark: string;
  distToNextStopM: number;
  inStopZone: boolean;
  doorsOpen: boolean;
  doorsCanOpen: boolean;
  doorsCanClose: boolean;
  doorSide: 'left' | 'right';
  stationServed: boolean;
  boardingProgress: number;
  boardingRemainingS: number;
  wipersOn: boolean;
  lightsOn: boolean;
  interiorLightsOn: boolean;
  passengersOnBoard: number;
  totalPassengersBoarded: number;
  stopsCompleted: number;
  totalStops: number;
  creditsEarnedRun: number;
  score: number;
  elapsedTimeS: number;
  wheelSlip: boolean;
  overspeedWarning: boolean;
  atbBrakeCountdownS: number | null;
  atbIntervening: boolean;
  nextCrossingName: string | null;
  nextCrossingDistM: number | null;
  nextCrossingClosed: boolean;
  nextSignalAspect: SignalAspect;
  nextSignalDistM: number | null;
  passedSignalAspect: SignalAspect;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  cameraMode: CameraMode;
  lastStopFeedback: StopEventFeedback | null;
  routeFinished: boolean;
  perfectStopsCount: number;
  originStationId: string;
  destinationStationId: string;
  direction: 1 | -1;
  branch: CorridorBranch;
  scenarioId: ScenarioId;
  scenarioPhase: ScenarioPhase;
  scenarioCoupled: boolean;
  canCouple: boolean;
  couplerGapM: number | null;
  scenarioInstruction: string | null;
  activeTrackSideLabel: 'Rechterspoor' | 'Linkerspoor' | 'Wissel' | 'Enkelspoor';
  consist: SltUnitVariant[];
  consistTotalCars: number;
  consistLengthM: number;
  liveMapTrains: LiveMapTrain[];
  liveMapSignals: LiveMapSignal[];
}
