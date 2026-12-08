import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TrainAudioEngine } from '../game/audio';
import {
  canTriggerScenarioCoupling,
  collectBogieSwitchCrossings,
  computeCrossingStates,
  computeScenarioCouplerGapM,
  computeSharpTrackIntensity,
  createInitialSimulation,
  getScenario1Instruction,
  stepSimulation,
} from '../game/physics';
import {
  getActiveTrackPose,
  getActiveTrackRole,
  getPlatformDoorSide,
  getSpeedLimitAt,
  getStationsForSegment,
  getTrackPoseForRole,
  isInPlatformStopZone,
  SCENARIO_1_DELAYED_TRAIN_S,
  SIGNALS_FULL,
  STATIONS_FULL,
  SWITCH_4_TO_2_END_M,
  SWITCH_4_TO_2_START_M,
  SWITCH_CASTELLUM_REJOIN_END_M,
  SWITCH_CASTELLUM_REJOIN_START_M,
  SWITCH_CUL_CROSS_END_M,
  SWITCH_CUL_CROSS_START_M,
  SWITCH_ZONES,
} from '../game/routeData';
import {
  type AiTrainState,
  computePassedSignalAspect,
  computeSignalAspects,
  createInitialAiTraffic,
  getEffectiveAiTrackRole,
  stepAiTraffic,
  tracksConflictAt,
} from '../game/traffic';
import {
  getTrainLayout,
  normalizeConsist,
} from '../game/storage';
import type {
  CameraMode,
  CorridorBranch,
  EngineUpgrades,
  GameState,
  HornTone,
  HudSnapshot,
  LiveMapSignal,
  LiveMapTrain,
  RouteMode,
  ScenarioId,
  SignalAspect,
  SimulationState,
  SltUnitVariant,
  TimeOfDay,
  TrackRole,
  TrainLiveryId,
  TrainModelId,
  WeatherType,
} from '../game/types';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import { buildDutchTrain, buildFreightTrain, type BuiltTrain } from './trainBuilder';
import { buildDutchWorld, type BuiltWorld } from './worldBuilder';

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _carPos = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

export interface SceneControllerCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onRouteFinished: (hud: HudSnapshot) => void;
  onTogglePause: () => void;
  onCycleCamera: () => void;
  onCycleWeather?: () => void;
  onCycleTimeOfDay?: () => void;
  onToggleMute: () => void;
}

interface WeatherVisualConfig {
  skyColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  headlightIntensity: number;
  rainOpacity: number;
  rainSpeed: number;
}

const WEATHER_CONFIGS: Record<WeatherType, WeatherVisualConfig> = {
  clear: {
    skyColor: 0x8ec5ea,
    fogDensity: 0.00085,
    sunColor: 0xfff5e0,
    sunIntensity: 1.85,
    hemiSky: 0x93c5fd,
    hemiGround: 0x4b5e3b,
    hemiIntensity: 0.85,
    headlightIntensity: 14,
    rainOpacity: 0,
    rainSpeed: 0,
  },
  morning_mist: {
    skyColor: 0xc2d1de,
    fogDensity: 0.0032,
    sunColor: 0xfde68a,
    sunIntensity: 1.15,
    hemiSky: 0xdbeafe,
    hemiGround: 0x5b6b58,
    hemiIntensity: 0.9,
    headlightIntensity: 28,
    rainOpacity: 0,
    rainSpeed: 0,
  },
  rain: {
    skyColor: 0x627387,
    fogDensity: 0.0024,
    sunColor: 0xcbd5e1,
    sunIntensity: 0.85,
    hemiSky: 0x94a3b8,
    hemiGround: 0x334155,
    hemiIntensity: 0.78,
    headlightIntensity: 36,
    rainOpacity: 0.82,
    rainSpeed: 32,
  },
  storm: {
    skyColor: 0x344152,
    fogDensity: 0.0038,
    sunColor: 0x94a3b8,
    sunIntensity: 0.55,
    hemiSky: 0x64748b,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.65,
    headlightIntensity: 48,
    rainOpacity: 0.94,
    rainSpeed: 46,
  },
  golden_dusk: {
    skyColor: 0xd98a5c,
    fogDensity: 0.0014,
    sunColor: 0xffa45b,
    sunIntensity: 1.55,
    hemiSky: 0xfdba74,
    hemiGround: 0x312e47,
    hemiIntensity: 0.75,
    headlightIntensity: 42,
    rainOpacity: 0,
    rainSpeed: 0,
  },
};

interface TimeOfDayConfig {
  skyColor: number;
  skyMix: number;
  sunColor: number;
  sunColorMix: number;
  sunIntensityMult: number;
  hemiIntensityMult: number;
  envIntensity: number;
  headlightBoost: number;
  exposure: number;
  fogMult: number;
}

const TIME_OF_DAY_CONFIGS: Record<TimeOfDay, TimeOfDayConfig> = {
  morning: {
    skyColor: 0xf4b98a,
    skyMix: 0.45,
    sunColor: 0xffcfa0,
    sunColorMix: 0.55,
    sunIntensityMult: 0.72,
    hemiIntensityMult: 0.88,
    envIntensity: 0.68,
    headlightBoost: 24,
    exposure: 1.04,
    fogMult: 1.15,
  },
  day: {
    skyColor: 0x8ec5ea,
    skyMix: 0,
    sunColor: 0xfff5e0,
    sunColorMix: 0,
    sunIntensityMult: 1,
    hemiIntensityMult: 1,
    envIntensity: 0.95,
    headlightBoost: 0,
    exposure: 1.08,
    fogMult: 1,
  },
  evening: {
    skyColor: 0x45355a,
    skyMix: 0.68,
    sunColor: 0xff8a4c,
    sunColorMix: 0.78,
    sunIntensityMult: 0.44,
    hemiIntensityMult: 0.48,
    envIntensity: 0.42,
    headlightBoost: 42,
    exposure: 0.95,
    fogMult: 1.15,
  },
  night: {
    skyColor: 0x040916,
    skyMix: 0.96,
    sunColor: 0x6b8fd0,
    sunColorMix: 0.92,
    sunIntensityMult: 0.12,
    hemiIntensityMult: 0.16,
    envIntensity: 0.14,
    headlightBoost: 76,
    exposure: 0.88,
    fogMult: 1.3,
  },
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TrainSceneController {
  private mountEl: HTMLElement;
  private callbacks: SceneControllerCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private world: BuiltWorld;
  private train: BuiltTrain;
  private aiTraffic: AiTrainState[] = [];
  private aiBuiltTrains: BuiltTrain[] = [];
  private audio: TrainAudioEngine;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private fog: THREE.FogExp2;
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainMaterial: THREE.LineBasicMaterial;
  private rainCount: number;

  private sim: SimulationState;
  private upgrades: EngineUpgrades;
  private gameState: GameState = 'title';
  private cameraMode: CameraMode = 'chase';
  private cameraCutPending = true;

  private heldKeys = new Set<string>();
  private pendingHorn = false;
  private pendingHornTone: HornTone | null = null;
  private pendingDoors = false;
  private pendingWipersToggle = false;
  private pendingLightsToggle = false;
  private pendingInteriorLightsToggle = false;
  private pendingEmergency = false;
  private pendingCouple = false;
  private targetThrottleSlider: number | null = null;

  private frameId = 0;
  private lastTimeMs = 0;
  private lastHudEmitMs = 0;
  private disposed = false;
  private lightningTimer = 4.5;
  private lightningFlash = 0;
  private wiperPhase = 0;
  private wheelAngle = 0;
  private leftDoorOpenFraction = 0;
  private rightDoorOpenFraction = 0;
  private aiDoorSides: Array<'left' | 'right'> = [];
  private lastTitleEvalMs = -10000;
  private cachedAspectsByBranch: Partial<
    Record<CorridorBranch, Partial<Record<TrackRole, Record<string, SignalAspect>>>>
  > | null = null;
  private cachedCrossingStates: ReturnType<typeof computeCrossingStates> = [];
  private cachedPassedSignalAspect: SignalAspect = 'green';
  private cachedNextSignalDistAheadM: number | undefined;
  private cachedNextSignalAspect: SignalAspect = 'green';
  private cachedRedSignalDistAheadM: number | undefined;
  private wasAtbCountdownActive = false;
  private currentLookAt = new THREE.Vector3();
  private lastSwitchClankSeq = 0;
  private resizeObserver: ResizeObserver;

  private camYawOffset = 0;
  private camPitchOffset = 0;
  private camZoomFactor = 1;
  private isDraggingCam = false;
  private dragLastX = 0;
  private dragLastY = 0;

  constructor(
    mountEl: HTMLElement,
    initialConfig: {
      routeMode: RouteMode;
      scenarioId?: ScenarioId;
      originStationId?: string;
      destinationStationId?: string;
      trainModel: TrainModelId;
      consist?: SltUnitVariant[];
      livery: TrainLiveryId;
      weather: WeatherType;
      timeOfDay?: TimeOfDay;
      upgrades: EngineUpgrades;
      cameraMode: CameraMode;
      gameState: GameState;
      initialDistanceM?: number;
    },
    callbacks: SceneControllerCallbacks,
  ) {
    this.mountEl = mountEl;
    this.callbacks = callbacks;
    this.upgrades = initialConfig.upgrades;
    this.cameraMode = initialConfig.cameraMode;
    this.gameState = initialConfig.gameState;
    this.isSoftwareGl = detectSoftwareGl();

    this.sim = createInitialSimulation({
      routeMode: initialConfig.routeMode,
      scenarioId: initialConfig.scenarioId,
      originStationId: initialConfig.originStationId,
      destinationStationId: initialConfig.destinationStationId,
      trainModel: initialConfig.trainModel,
      consist: initialConfig.consist,
      livery: initialConfig.livery,
      weather: initialConfig.weather,
      timeOfDay: initialConfig.timeOfDay,
    });
    if (typeof initialConfig.initialDistanceM === 'number' && Number.isFinite(initialConfig.initialDistanceM)) {
      this.sim.distanceM = initialConfig.initialDistanceM;
      if (this.sim.scenarioId === 'scenario_1' && this.sim.distanceM < 20450) {
        this.sim.scenarioCoupled = true;
        this.sim.consist = normalizeConsist(['slt4', ...this.sim.consist]);
        this.sim.scenarioPhase =
          this.sim.distanceM > SWITCH_CASTELLUM_REJOIN_END_M
            ? 'left_track_bridge_to_castellum'
            : 'back_to_right_to_utrecht';
      } else if (this.sim.scenarioId === 'scenario_1' && this.sim.distanceM <= 22200) {
        this.sim.scenarioPhase = 'couple_at_culemborg';
      }
      const { stations, direction } = getStationsForSegment(
        this.sim.originStationId,
        this.sim.destinationStationId,
        this.sim.trainModel,
      );
      while (
        this.sim.nextStationIndex < stations.length - 1 &&
        (stations[this.sim.nextStationIndex].distanceM - this.sim.distanceM) * direction < -45
      ) {
        this.sim.stationServed[this.sim.nextStationIndex] = true;
        this.sim.nextStationIndex++;
      }
    }

    this.audio = new TrainAudioEngine();

    // 1. WebGLRenderer setup per Three.js skill
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const w = mountEl.clientWidth || window.innerWidth;
    const h = mountEl.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    mountEl.appendChild(this.renderer.domElement);

    // 2. Scene, Camera, RoomEnvironment IBL & Fog
    this.scene = new THREE.Scene();
    const wCfg = WEATHER_CONFIGS[this.sim.weather];
    this.scene.background = new THREE.Color(wCfg.skyColor);
    this.fog = new THREE.FogExp2(wCfg.skyColor, wCfg.fogDensity);
    this.scene.fog = this.fog;

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    this.camera = new THREE.PerspectiveCamera(60, w / Math.max(1, h), 0.25, 1600);

    // 3. Warm/Cool 3-Point Outdoor Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(wCfg.hemiSky, wCfg.hemiGround, wCfg.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(wCfg.sunColor, wCfg.sunIntensity);
    this.sunLight.position.set(60, 85, 45);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.camera.left = -75;
    this.sunLight.shadow.camera.right = 75;
    this.sunLight.shadow.camera.top = 75;
    this.sunLight.shadow.camera.bottom = -75;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // 4. Procedural Textures, World & Train
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.world = buildDutchWorld(this.textures, maxAniso, this.isSoftwareGl);
    this.scene.add(this.world.group);

    const destObj = STATIONS_FULL.find((s) => s.id === this.sim.destinationStationId);
    this.train = buildDutchTrain({
      model: this.sim.trainModel,
      livery: this.sim.livery,
      consist: this.sim.consist,
      textures: this.textures,
      destinationText: destObj?.name ?? 'Tiel',
      isSoftwareGl: this.isSoftwareGl,
    });
    for (const car of this.train.cars) {
      this.scene.add(car);
    }
    for (const gw of this.train.gangways) {
      if (gw) this.scene.add(gw);
    }
    for (const bar of this.train.couplerBars) {
      if (bar) this.scene.add(bar);
    }

    // 4b. Full-detail SLT/VIRM Passenger & 700m Red Freight AI NPC Trains
    const playerRole = getActiveTrackRole(
      this.sim.trainModel,
      this.sim.direction,
      this.sim.distanceM,
      this.sim.scenarioId,
      this.sim.branch,
    );
    const rawAi = createInitialAiTraffic(
      this.sim.distanceM,
      playerRole,
      this.sim.scenarioId,
      this.sim.branch,
    );
    this.aiTraffic = this.sim.scenarioCoupled
      ? rawAi.filter((a) => !a.isScenarioCouplingTarget)
      : rawAi;
    this.aiBuiltTrains = this.buildAiFleet(this.aiTraffic);

    // 5. Pooled Zero-GC Falling Raindrop Line-Streak Cloud around Camera
    this.rainCount = this.isSoftwareGl ? 700 : 1800;
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 64;
      const ry = Math.random() * 28;
      const rz = (Math.random() - 0.5) * 64;
      const idx = i * 6;
      this.rainPositions[idx] = rx;
      this.rainPositions[idx + 1] = ry;
      this.rainPositions[idx + 2] = rz;
      this.rainPositions[idx + 3] = rx - 0.14;
      this.rainPositions[idx + 4] = ry - 1.05;
      this.rainPositions[idx + 5] = rz - 0.05;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMaterial = new THREE.LineBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: wCfg.rainOpacity,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMaterial);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Position player & AI trains + camera + time-of-day lighting initially and render first frame synchronously
    this.syncTrainToTrack(0);
    this.syncAiTrainsToTrack(0);
    this.updateWeatherVisuals(10, 'green');
    this.world.updateWorldAnimations(
      10,
      0,
      [],
      {},
      this.sim.distanceM,
      null,
      0,
      this.sim.direction,
      this.sim.timeOfDay,
      undefined,
      undefined,
      undefined,
      playerRole,
      this.sim.branch,
    );
    this.snapCameraImmediate();
    this.renderer.render(this.scene, this.camera);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 6. Event Listeners & ResizeObserver
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: false });
    this.renderer.domElement.addEventListener('dblclick', this.handleDblClick);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(mountEl);

    // Start loop
    this.lastTimeMs = performance.now();
    this.emitHud();
    this.scheduleNextTick();
  }

  public setGameState(state: GameState): void {
    const prev = this.gameState;
    this.gameState = state;
    this.renderer.domElement.style.cursor = state === 'playing' ? 'grab' : 'default';
    if (state === 'playing') {
      this.audio.unlock();
      if (prev === 'title') {
        this.cameraCutPending = true;
      }
    }
    if (state !== 'playing') {
      this.heldKeys.clear();
      this.isDraggingCam = false;
    }
  }

  public setUpgrades(upgrades: EngineUpgrades): void {
    this.upgrades = upgrades;
  }

  public setWeather(weather: WeatherType): void {
    this.sim.weather = weather;
    this.updateWeatherVisuals(10, 'green');
    this.emitHud();
  }

  public setTimeOfDay(timeOfDay: TimeOfDay): void {
    this.sim.timeOfDay = timeOfDay;
    this.lastTitleEvalMs = -10000;
    this.updateWeatherVisuals(10, 'green');
    this.world.updateWorldAnimations(
      10,
      0,
      [],
      {},
      this.sim.distanceM,
      null,
      0,
      this.sim.direction,
      this.sim.timeOfDay,
      undefined,
      undefined,
      undefined,
      undefined,
      this.sim.branch,
    );
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    this.camZoomFactor = 1;
    this.cameraCutPending = true;
    this.emitHud();
  }

  public resetCameraLook(): void {
    this.camYawOffset = 0;
    this.camPitchOffset = 0;
    this.camZoomFactor = 1;
  }

  public setThrottleTarget(val: number): void {
    this.targetThrottleSlider = Math.max(-1, Math.min(1, val));
  }

  public triggerHorn(tone: HornTone = 'high'): void {
    this.pendingHorn = true;
    this.pendingHornTone = tone;
    this.audio.playHorn(tone);
  }

  public triggerDoors(): void {
    this.pendingDoors = true;
  }

  public toggleWipers(): void {
    this.pendingWipersToggle = true;
  }

  public toggleLights(): void {
    this.pendingLightsToggle = true;
  }

  public toggleInteriorLights(): void {
    this.pendingInteriorLightsToggle = true;
    this.sim.interiorLightsOn = !this.sim.interiorLightsOn;
    this.pendingInteriorLightsToggle = false;
    this.emitHud();
  }

  public triggerEmergencyBrake(): void {
    this.pendingEmergency = true;
    this.targetThrottleSlider = -1;
  }

  public triggerCouple(): void {
    this.pendingCouple = true;
  }

  public toggleMute(): boolean {
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    return next;
  }

  private buildAiFleet(aiTraffic: AiTrainState[]): BuiltTrain[] {
    return aiTraffic.map((ai) => {
      const built =
        ai.kind === 'freight'
          ? buildFreightTrain({ textures: this.textures })
          : buildDutchTrain({
              model: ai.model,
              livery: ai.livery,
              consist: ai.consist,
              textures: this.textures,
              destinationText: ai.destinationText,
              isSoftwareGl: true,
              isAi: true,
            });
      for (const car of built.cars) this.scene.add(car);
      for (const gw of built.gangways) if (gw) this.scene.add(gw);
      for (const bar of built.couplerBars) if (bar) this.scene.add(bar);
      return built;
    });
  }

  public resetRun(config: {
    routeMode: RouteMode;
    scenarioId?: ScenarioId;
    originStationId?: string;
    destinationStationId?: string;
    trainModel: TrainModelId;
    consist?: SltUnitVariant[];
    livery: TrainLiveryId;
    weather: WeatherType;
    timeOfDay?: TimeOfDay;
    upgrades: EngineUpgrades;
  }): void {
    this.upgrades = config.upgrades;
    const prevDest = this.sim.destinationStationId;
    const prevConsistKey = this.sim.consist.join(',');
    const prevModel = this.sim.trainModel;
    const prevLivery = this.sim.livery;

    this.sim = createInitialSimulation({
      routeMode: config.routeMode,
      scenarioId: config.scenarioId,
      originStationId: config.originStationId,
      destinationStationId: config.destinationStationId,
      trainModel: config.trainModel,
      consist: config.consist,
      livery: config.livery,
      weather: config.weather,
      timeOfDay: config.timeOfDay ?? this.sim.timeOfDay,
    });
    const modelChanged =
      prevModel !== this.sim.trainModel ||
      prevLivery !== this.sim.livery ||
      prevConsistKey !== this.sim.consist.join(',') ||
      prevDest !== this.sim.destinationStationId;
    this.lastSwitchClankSeq = 0;

    if (modelChanged) {
      this.rebuildPlayerTrainMesh();
    }

    // Reset platform passengers visibility
    for (const stList of this.world.passengersByStation) {
      for (const pax of stList) {
        pax.mesh.position.copy(pax.homePos);
        pax.mesh.visible = true;
        pax.boarded = false;
      }
    }

    // Reset AI Traffic cleanly away from chosen player origin; reuse existing 3D AI fleet if composition matches
    const fleetKey = (arr: AiTrainState[]): string =>
      arr
        .map((a) => `${a.kind}:${a.model}:${a.livery}:${a.consist.join(',')}:${a.destinationText}`)
        .join('|');
    const prevFleetKey = fleetKey(this.aiTraffic);

    const resetRole = getActiveTrackRole(
      this.sim.trainModel,
      this.sim.direction,
      this.sim.distanceM,
      this.sim.scenarioId,
      this.sim.branch,
    );
    const nextAi = createInitialAiTraffic(
      this.sim.distanceM,
      resetRole,
      this.sim.scenarioId,
      this.sim.branch,
    );
    const nextFleetKey = fleetKey(nextAi);
    this.aiTraffic = nextAi;
    this.aiDoorSides = [];

    if (nextFleetKey !== prevFleetKey || this.aiBuiltTrains.length !== nextAi.length) {
      for (const oldAi of this.aiBuiltTrains) {
        for (const car of oldAi.cars) this.scene.remove(car);
        for (const gw of oldAi.gangways) if (gw) this.scene.remove(gw);
        for (const bar of oldAi.couplerBars) if (bar) this.scene.remove(bar);
        oldAi.dispose();
      }
      this.aiBuiltTrains = this.buildAiFleet(this.aiTraffic);
    }

    this.lastTitleEvalMs = -10000;

    this.targetThrottleSlider = null;
    this.pendingHorn = false;
    this.pendingHornTone = null;
    this.pendingDoors = false;
    this.pendingWipersToggle = false;
    this.pendingLightsToggle = false;
    this.pendingInteriorLightsToggle = false;
    this.pendingEmergency = false;
    this.pendingCouple = false;
    this.cameraCutPending = true;
    this.syncTrainToTrack(0);
    this.syncAiTrainsToTrack(0);
    this.updateWeatherVisuals(10, 'green');
    this.snapCameraImmediate();
    this.emitHud();
  }

  private rebuildPlayerTrainMesh(): void {
    for (const car of this.train.cars) this.scene.remove(car);
    for (const gw of this.train.gangways) if (gw) this.scene.remove(gw);
    for (const bar of this.train.couplerBars) if (bar) this.scene.remove(bar);
    this.train.dispose();
    const destObj = STATIONS_FULL.find((s) => s.id === this.sim.destinationStationId);
    this.train = buildDutchTrain({
      model: this.sim.trainModel,
      livery: this.sim.livery,
      consist: this.sim.consist,
      textures: this.textures,
      destinationText: destObj?.name ?? 'Tiel',
      isSoftwareGl: this.isSoftwareGl,
    });
    for (const car of this.train.cars) this.scene.add(car);
    for (const gw of this.train.gangways) if (gw) this.scene.add(gw);
    for (const bar of this.train.couplerBars) if (bar) this.scene.add(bar);
  }

  private removeScenarioCouplingTargetAi(): void {
    for (let i = this.aiTraffic.length - 1; i >= 0; i--) {
      if (!this.aiTraffic[i].isScenarioCouplingTarget) continue;
      const built = this.aiBuiltTrains[i];
      if (built) {
        for (const car of built.cars) this.scene.remove(car);
        for (const gw of built.gangways) if (gw) this.scene.remove(gw);
        for (const bar of built.couplerBars) if (bar) this.scene.remove(bar);
        built.dispose();
      }
      this.aiTraffic.splice(i, 1);
      this.aiBuiltTrains.splice(i, 1);
      this.aiDoorSides.splice(i, 1);
    }
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.mountEl.clientWidth || window.innerWidth;
    const h = this.mountEl.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.gameState !== 'playing') return;
    if (e.button !== 0 && e.button !== 2) return;
    this.isDraggingCam = true;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
    this.renderer.domElement.setPointerCapture?.(e.pointerId);
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCam || this.gameState !== 'playing') return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;

    this.camYawOffset -= dx * 0.006;
    this.camPitchOffset = THREE.MathUtils.clamp(this.camPitchOffset + dy * 0.005, -0.35, 0.85);
  };

  private handlePointerUp = (e: PointerEvent) => {
    this.isDraggingCam = false;
    if (this.renderer.domElement.hasPointerCapture?.(e.pointerId)) {
      this.renderer.domElement.releasePointerCapture(e.pointerId);
    }
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.gameState !== 'playing') return;
    e.preventDefault();
    this.camZoomFactor = THREE.MathUtils.clamp(this.camZoomFactor * (1 + e.deltaY * 0.001), 0.45, 2.4);
  };

  private handleDblClick = () => {
    if (this.gameState === 'playing') {
      this.resetCameraLook();
    }
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const key = e.code;
    if (this.gameState !== 'playing') return;

    if (key === 'KeyW' || key === 'ArrowUp' || key === 'KeyS' || key === 'ArrowDown' || key === 'KeyA' || key === 'KeyD') {
      this.targetThrottleSlider = null;
    }

    if (!e.repeat) {
      if (key === 'KeyH') {
        this.triggerHorn('high');
      } else if (key === 'KeyJ') {
        this.triggerHorn('low');
      } else if (key === 'KeyK') {
        this.toggleWipers();
      } else if (key === 'KeyL') {
        this.toggleLights();
      } else if (key === 'KeyI') {
        this.toggleInteriorLights();
      } else if (key === 'KeyF' || key === 'KeyE') {
        this.triggerDoors();
      } else if (key === 'KeyG') {
        this.triggerCouple();
      } else if (key === 'Space') {
        e.preventDefault();
        this.triggerEmergencyBrake();
      } else if (key === 'KeyC') {
        this.callbacks.onCycleCamera();
      } else if (key === 'KeyV') {
        this.resetCameraLook();
      } else if (key === 'Digit1') {
        this.setCameraMode('cab');
      } else if (key === 'Digit2') {
        this.setCameraMode('chase');
      } else if (key === 'Digit3') {
        this.setCameraMode('nose');
      } else if (key === 'Digit4') {
        this.setCameraMode('aerial');
      } else if (key === 'KeyM') {
        this.callbacks.onToggleMute();
      } else if (key === 'Escape' || key === 'KeyP') {
        this.callbacks.onTogglePause();
      }
    }

    this.heldKeys.add(key);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.heldKeys.delete(e.code);
  };

  private handleWindowBlur = () => {
    this.heldKeys.clear();
    this.isDraggingCam = false;
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.heldKeys.clear();
      this.isDraggingCam = false;
    }
  };

  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => {
        if (!this.disposed) this.tick();
      });
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick() {
    if (this.disposed) return;
    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    const prevFinished = this.sim.routeFinished;

    const playerRoleNow = getActiveTrackRole(
      this.sim.trainModel,
      this.sim.direction,
      this.sim.distanceM,
      this.sim.scenarioId,
      this.sim.branch,
    );
    const playerConsistLenM = getTrainLayout(this.sim.trainModel, this.sim.consist).totalLengthM;
    const isTitleMenu = this.gameState === 'title';
    const reuseTitleSignals =
      isTitleMenu && this.cachedAspectsByBranch !== null && nowMs - this.lastTitleEvalMs < 500;

    let aspectsByBranch: Partial<
      Record<CorridorBranch, Partial<Record<TrackRole, Record<string, SignalAspect>>>>
    >;
    let passedSignalAspect: SignalAspect;
    let nextSignalDistAheadM: number | undefined;
    let nextSignalAspect: SignalAspect;
    let redSignalDistAheadM: number | undefined;
    let nonPlayerOccupants: Array<{
      distanceM: number;
      direction: 1 | -1;
      role: TrackRole;
      branch?: CorridorBranch | 'common';
      lengthM?: number;
    }> = [];

    if (reuseTitleSignals && this.cachedAspectsByBranch) {
      aspectsByBranch = this.cachedAspectsByBranch;
      passedSignalAspect = this.cachedPassedSignalAspect;
      nextSignalDistAheadM = this.cachedNextSignalDistAheadM;
      nextSignalAspect = this.cachedNextSignalAspect;
      redSignalDistAheadM = this.cachedRedSignalDistAheadM;
    } else {
      nonPlayerOccupants = this.aiTraffic.map((a) => ({
        distanceM: a.distanceM,
        direction: a.direction,
        role: getEffectiveAiTrackRole(a),
        branch: a.branch,
        lengthM: a.lengthM,
      }));
      const occupants = [
        {
          distanceM: this.sim.distanceM,
          direction: this.sim.direction,
          role: playerRoleNow,
          branch: this.sim.branch,
          lengthM: playerConsistLenM,
        },
        ...nonPlayerOccupants,
      ];
      aspectsByBranch = {
        tiel: {
          spr_right: computeSignalAspects(SIGNALS_FULL, occupants, 1, 'spr_right', 'tiel'),
          ic_right: computeSignalAspects(SIGNALS_FULL, occupants, 1, 'ic_right', 'tiel'),
          spr_left: computeSignalAspects(SIGNALS_FULL, occupants, -1, 'spr_left', 'tiel'),
          ic_left: computeSignalAspects(SIGNALS_FULL, occupants, -1, 'ic_left', 'tiel'),
        },
        den_bosch: {
          spr_right: computeSignalAspects(SIGNALS_FULL, occupants, 1, 'spr_right', 'den_bosch'),
          ic_right: computeSignalAspects(SIGNALS_FULL, occupants, 1, 'ic_right', 'den_bosch'),
          spr_left: computeSignalAspects(SIGNALS_FULL, occupants, -1, 'spr_left', 'den_bosch'),
          ic_left: computeSignalAspects(SIGNALS_FULL, occupants, -1, 'ic_left', 'den_bosch'),
        },
      };
      if (
        this.sim.scenarioId === 'scenario_1' &&
        (playerRoleNow === 'ic_right' || playerRoleNow === 'spr_right')
      ) {
        const activeRoleMap = aspectsByBranch[this.sim.branch]!;
        activeRoleMap[playerRoleNow] = computeSignalAspects(
          SIGNALS_FULL,
          occupants,
          this.sim.direction,
          playerRoleNow,
          this.sim.branch,
        );
      }

      const activeAspectsByRole = aspectsByBranch[this.sim.branch]!;
      const activeAspects =
        activeAspectsByRole[playerRoleNow] ??
        (this.sim.direction === 1 ? activeAspectsByRole.ic_right! : activeAspectsByRole.ic_left!);

      passedSignalAspect = computePassedSignalAspect(
        SIGNALS_FULL,
        nonPlayerOccupants,
        this.sim.distanceM,
        this.sim.direction,
        playerRoleNow,
        this.sim.branch,
      );

      // Nearest signal ahead of player (visual HUD & red stop guard; speed limit changes only AFTER passing!)
      nextSignalDistAheadM = undefined;
      nextSignalAspect = 'green';
      redSignalDistAheadM = undefined;
      for (const sig of SIGNALS_FULL) {
        if (sig.branch && sig.branch !== 'common' && sig.branch !== this.sim.branch) continue;
        const d = (sig.distanceM - this.sim.distanceM) * this.sim.direction;
        if (d > 0 && d <= 1200) {
          const asp = activeAspects[sig.id] ?? 'green';
          if (nextSignalDistAheadM === undefined || d < nextSignalDistAheadM) {
            nextSignalDistAheadM = d;
            nextSignalAspect = asp;
          }
          if (d <= 450 && asp === 'red' && (redSignalDistAheadM === undefined || d < redSignalDistAheadM)) {
            redSignalDistAheadM = d;
          }
        }
      }

      this.cachedAspectsByBranch = aspectsByBranch;
      this.cachedPassedSignalAspect = passedSignalAspect;
      this.cachedNextSignalDistAheadM = nextSignalDistAheadM;
      this.cachedNextSignalAspect = nextSignalAspect;
      this.cachedRedSignalDistAheadM = redSignalDistAheadM;
      this.lastTitleEvalMs = nowMs;
    }

    const aspectsByRole = aspectsByBranch[this.sim.branch]!;
    const signalAspectsSouth = aspectsByRole.ic_right!;
    const signalAspectsNorth = aspectsByRole.ic_left!;
    const activeSignalAspects: Record<string, SignalAspect> =
      aspectsByRole[playerRoleNow] ??
      (this.sim.direction === 1 ? signalAspectsSouth : signalAspectsNorth);

    let coupledJustNow = false;
    if (this.gameState === 'playing') {
      // Derive throttle delta from held keys
      let throttleDelta = 0;
      if (this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp')) throttleDelta += 1;
      if (this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown') || this.heldKeys.has('KeyA')) throttleDelta -= 1;
      if (this.heldKeys.has('KeyD')) throttleDelta += 0.6;

      // Keyboard camera panning with Left / Right arrows
      if (this.heldKeys.has('ArrowLeft')) this.camYawOffset += dt * 1.75;
      if (this.heldKeys.has('ArrowRight')) this.camYawOffset -= dt * 1.75;

      let leadTrainGapM: number | undefined;
      for (const ai of this.aiTraffic) {
        if (this.sim.scenarioId === 'scenario_1' && ai.isScenarioCouplingTarget && !this.sim.scenarioCoupled) {
          continue;
        }
        const d = (ai.distanceM - this.sim.distanceM) * this.sim.direction;
        if (
          d > 0 &&
          d < 450 &&
          (tracksConflictAt(this.sim.distanceM, playerRoleNow, ai.role, this.sim.branch, ai.branch) ||
            tracksConflictAt(ai.distanceM, playerRoleNow, ai.role, this.sim.branch, ai.branch))
        ) {
          if (leadTrainGapM === undefined || d < leadTrainGapM) {
            leadTrainGapM = d;
          }
        }
      }

      const prevDoorsOpen = this.sim.doorsOpen;
      const prevCoupled = this.sim.scenarioCoupled;
      const prevDistM = this.sim.distanceM;
      const couplingTargetAi = this.aiTraffic.find((a) => a.isScenarioCouplingTarget);
      stepSimulation(
        this.sim,
        {
          dt,
          throttleDelta,
          setThrottle: this.targetThrottleSlider ?? undefined,
          hornPressed: this.pendingHorn,
          hornTone: this.pendingHornTone ?? undefined,
          doorsTogglePressed: this.pendingDoors,
          wipersTogglePressed: this.pendingWipersToggle,
          lightsTogglePressed: this.pendingLightsToggle,
          interiorLightsTogglePressed: this.pendingInteriorLightsToggle,
          emergencyBrakePressed: this.pendingEmergency,
          redSignalDistAheadM,
          nextSignalAspect,
          nextSignalDistAheadM,
          passedSignalAspect,
          leadTrainGapM,
          couplingPressed: this.pendingCouple,
          couplingTargetDistM: couplingTargetAi?.distanceM ?? SCENARIO_1_DELAYED_TRAIN_S,
          couplingTargetConsist: couplingTargetAi?.consist ?? ['slt4'],
        },
        this.upgrades,
      );
      if (!prevCoupled && this.sim.scenarioCoupled) {
        coupledJustNow = true;
        this.removeScenarioCouplingTargetAi();
        this.rebuildPlayerTrainMesh();
        this.cameraCutPending = true;
        this.resetCameraLook();
        this.audio.playSwitchWheelPass(4.5);
        this.audio.playDoorChime();
      }
      if (prevDoorsOpen !== this.sim.doorsOpen) {
        this.audio.playDoorChime();
      }
      const bogieHits = collectBogieSwitchCrossings(
        prevDistM,
        this.sim.distanceM,
        this.sim.direction,
        this.train.carOffsetsM,
        this.train.carBogieHalfSpansM,
        SWITCH_ZONES,
        this.sim.branch,
      );
      for (let h = 0; h < bogieHits.length; h++) {
        this.audio.playSwitchWheelPass(this.sim.speedMs);
      }
      this.lastSwitchClankSeq = this.sim.switchClankSeq;
      const { stations: segStations } = getStationsForSegment(
        this.sim.originStationId,
        this.sim.destinationStationId,
        this.sim.trainModel,
      );
      const speedKmhNow = this.sim.speedMs * 3.6;
      const limitNow = this.computeEffectiveSpeedLimitKmh(
        segStations[0]?.distanceM ?? 0,
        segStations[segStations.length - 1]?.distanceM ?? 9700,
        this.sim.passedSignalAspect,
      );
      const atbCountdownActive =
        speedKmhNow > limitNow + 5 && !this.sim.atbIntervening && this.sim.throttle > -0.3;
      if (atbCountdownActive && !this.wasAtbCountdownActive) {
        this.audio.playAtbWarningGong();
      }
      this.wasAtbCountdownActive = atbCountdownActive;
      if (this.targetThrottleSlider !== null && (this.sim.doorsOpen || coupledJustNow)) {
        this.targetThrottleSlider = 0;
      }
      this.pendingHorn = false;
      this.pendingHornTone = null;
      this.pendingDoors = false;
      this.pendingWipersToggle = false;
      this.pendingLightsToggle = false;
      this.pendingInteriorLightsToggle = false;
      this.pendingEmergency = false;
      this.pendingCouple = false;

      stepAiTraffic(
        this.aiTraffic,
        dt,
        this.sim.distanceM,
        this.sim.direction,
        playerRoleNow,
        signalAspectsSouth,
        signalAspectsNorth,
        playerConsistLenM,
        aspectsByRole,
        this.sim.scenarioId,
        this.sim.branch,
      );
    }

    const crossingStates = reuseTitleSignals
      ? this.cachedCrossingStates
      : computeCrossingStates(
          this.sim.distanceM,
          this.sim.speedMs,
          this.sim.routeMode,
          this.sim.crossingHornRewardedIds,
          this.sim.direction,
          this.sim.branch,
        );
    if (!reuseTitleSignals) {
      this.cachedCrossingStates = crossingStates;
    }

    if (this.gameState === 'playing' && this.sim.switchClankSeq > this.lastSwitchClankSeq) {
      this.lastSwitchClankSeq = this.sim.switchClankSeq;
      this.audio.playSwitchWheelPass(this.sim.speedMs);
    }

    // Sync Player & AI Full-Detail Train Meshes to Spline
    this.syncTrainToTrack(dt);
    this.syncAiTrainsToTrack(dt);

    // Update World Animations (AHOB crossings, dynamic signals, night windows/lamps, boarding passengers)
    let activeBoardingIdx: number | null = null;
    if (this.sim.doorsOpen) {
      const { stations } = getStationsForSegment(
        this.sim.originStationId,
        this.sim.destinationStationId,
        this.sim.trainModel,
      );
      const activeSt = stations[this.sim.nextStationIndex];
      if (activeSt) {
        const fullIdx = STATIONS_FULL.findIndex((s) => s.id === activeSt.id);
        if (fullIdx >= 0) activeBoardingIdx = fullIdx;
      }
    }
    this.world.updateWorldAnimations(
      dt,
      nowMs * 0.001,
      crossingStates,
      activeSignalAspects,
      this.sim.distanceM,
      activeBoardingIdx,
      this.sim.boardingProgress,
      this.sim.direction,
      this.sim.timeOfDay,
      signalAspectsSouth,
      signalAspectsNorth,
      aspectsByRole,
      playerRoleNow,
      this.sim.branch,
      aspectsByBranch,
    );

    // Update Weather, Time-of-Day, Interior Lights & Rain Particles
    this.updateWeatherVisuals(dt, nextSignalAspect);

    // Update Camera Rig (Title Tour vs Playing 4 Camera Modes)
    this.updateCamera(dt, nowMs * 0.001);

    // Keep sun shadow frustum centered near lead train car
    const leadPos = this.train.cars[0].position;
    this.sunLight.position.set(leadPos.x + 55, leadPos.y + 82, leadPos.z + 45);
    this.sunLight.target.position.copy(leadPos);
    this.sunLight.target.updateMatrixWorld();

    // Update Web Audio Engine (real MP3 switch/curve/brake audio + SLT/VIRM synthesis)
    let nearestBellDist: number | null = null;
    for (const c of crossingStates) {
      if (c.bellActive) {
        const d = Math.abs(c.distanceM - this.sim.distanceM);
        if (nearestBellDist === null || d < nearestBellDist) nearestBellDist = d;
      }
    }
    const sharpTrackIntensity =
      this.gameState === 'playing'
        ? computeSharpTrackIntensity(
            this.sim.distanceM,
            this.sim.direction,
            this.train.carOffsetsM,
            playerRoleNow,
            this.sim.scenarioId,
            this.sim.branch,
          )
        : 0;
    this.audio.update({
      playing: this.gameState === 'playing',
      trainModel: this.sim.trainModel,
      speedMs: this.sim.speedMs,
      throttle: this.sim.throttle,
      distanceM: this.sim.distanceM,
      weather: this.sim.weather,
      nearestBellDistM: nearestBellDist,
      sharpTrackIntensity,
    });

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // Emit HUD snapshot at <= 12Hz while playing, <= 2Hz on title screen (or immediately on finish/coupling)
    const hudIntervalMs = isTitleMenu ? 500 : 85;
    if (!prevFinished && this.sim.routeFinished) {
      const snap = this.buildHudSnapshot(
        crossingStates,
        activeSignalAspects,
        nextSignalAspect,
        nextSignalDistAheadM,
        aspectsByBranch,
      );
      this.callbacks.onHudUpdate(snap);
      this.callbacks.onRouteFinished(snap);
    } else if (coupledJustNow || nowMs - this.lastHudEmitMs > hudIntervalMs) {
      this.lastHudEmitMs = nowMs;
      this.callbacks.onHudUpdate(
        this.buildHudSnapshot(
          crossingStates,
          activeSignalAspects,
          nextSignalAspect,
          nextSignalDistAheadM,
          aspectsByBranch,
        ),
      );
    }

    this.scheduleNextTick();
  }

  private syncTrainToTrack(dt: number) {
    // Two-bogie chord spline placement using getActiveTrackPose so multi-car consists trail smoothly across crossovers!
    const dir = this.sim.direction;
    for (let i = 0; i < this.train.cars.length; i++) {
      const halfBogie = this.train.carBogieHalfSpansM[i] ?? this.train.bogieHalfSpanM;
      const carS = this.sim.distanceM - dir * this.train.carOffsetsM[i];
      const pFront = getActiveTrackPose(carS + dir * halfBogie, this.sim.trainModel, dir, this.sim.scenarioId, this.sim.branch);
      const pRear = getActiveTrackPose(carS - dir * halfBogie, this.sim.trainModel, dir, this.sim.scenarioId, this.sim.branch);
      const pMid = getActiveTrackPose(carS, this.sim.trainModel, dir, this.sim.scenarioId, this.sim.branch);

      // Phase-lagged vertical switch bounce ("stuiter") per coach so front cars hit first
      const bounceWeight = i === 0 ? 1.0 : Math.max(0.45, 1.0 - i * 0.08);
      const bounceY = this.sim.switchBounceOffset * bounceWeight;

      const car = this.train.cars[i];
      car.position.set(
        (pFront.x + pRear.x) * 0.5,
        (pFront.y + pRear.y) * 0.5 + bounceY,
        (pFront.z + pRear.z) * 0.5,
      );

      const fwdX = pFront.x - pRear.x;
      const fwdY = pFront.y - pRear.y;
      const fwdZ = pFront.z - pRear.z;
      const len = Math.hypot(fwdX, fwdY, fwdZ) || 1;
      const chordYaw = Math.atan2(fwdX, -fwdZ);
      const chordPitch = Math.asin(THREE.MathUtils.clamp(fwdY / len, -1, 1));
      const roll =
        THREE.MathUtils.clamp(pMid.curvature * dir * this.sim.speedMs * 0.14, -0.04, 0.04) +
        this.sim.switchRollJolt * bounceWeight;

      car.rotation.order = 'YXZ';
      car.rotation.set(chordPitch, -chordYaw, roll);
      car.updateMatrixWorld(true);
    }

    // Bridge every pair of adjacent cars dynamically (ribbed gangway within unit, Scharfenberg coupler bar between units!)
    const interCarCount = Math.max(this.train.gangways.length, this.train.couplerBars.length);
    for (let g = 0; g < interCarCount; g++) {
      const rAnchor = this.train.rearCouplerAnchors[g];
      const fAnchor = this.train.frontCouplerAnchors[g];
      if (!rAnchor || !fAnchor) continue;

      rAnchor.getWorldPosition(_vecA);
      fAnchor.getWorldPosition(_vecB);
      _vecC.addVectors(_vecA, _vecB).multiplyScalar(0.5);
      const gapDist = _vecA.distanceTo(_vecB);

      const gw = this.train.gangways[g];
      if (gw) {
        gw.position.copy(_vecC);
        gw.lookAt(_vecB);
        gw.scale.set(1, 1, Math.max(0.25, gapDist + 0.22));
      }

      const bar = this.train.couplerBars[g];
      if (bar) {
        bar.position.copy(_vecC);
        bar.lookAt(_vecB);
        bar.scale.set(1, 1, Math.max(0.3, gapDist + 0.1));
      }
    }

    // Spin wheels proportionally to distance traveled
    this.wheelAngle -= (this.sim.speedMs * dt) / 0.44;
    for (const w of this.train.wheels) {
      w.rotation.x = this.wheelAngle;
    }

    // Animate ONLY platform-side doors plugging outward and sliding along car exterior
    const targetLeftDoor = this.sim.doorsOpen && this.sim.doorSide === 'left' ? 1 : 0;
    const targetRightDoor = this.sim.doorsOpen && this.sim.doorSide === 'right' ? 1 : 0;
    this.leftDoorOpenFraction = THREE.MathUtils.damp(this.leftDoorOpenFraction, targetLeftDoor, 7.5, dt);
    this.rightDoorOpenFraction = THREE.MathUtils.damp(this.rightDoorOpenFraction, targetRightDoor, 7.5, dt);

    const leftPlugOut = Math.min(1, this.leftDoorOpenFraction / 0.25) * 0.15;
    const leftSlideAmt = Math.max(0, (this.leftDoorOpenFraction - 0.12) / 0.88) * 0.66;
    for (const ld of this.train.leftDoors) {
      const { baseX = -1.448, baseZ = ld.position.z, slideDir = 1 } = ld.userData as {
        baseX?: number;
        baseZ?: number;
        slideDir?: number;
      };
      ld.position.x = baseX - leftPlugOut;
      ld.position.z = baseZ + slideDir * leftSlideAmt;
    }

    const rightPlugOut = Math.min(1, this.rightDoorOpenFraction / 0.25) * 0.15;
    const rightSlideAmt = Math.max(0, (this.rightDoorOpenFraction - 0.12) / 0.88) * 0.66;
    for (const rd of this.train.rightDoors) {
      const { baseX = 1.448, baseZ = rd.position.z, slideDir = 1 } = rd.userData as {
        baseX?: number;
        baseZ?: number;
        slideDir?: number;
      };
      rd.position.x = baseX + rightPlugOut;
      rd.position.z = baseZ + slideDir * rightSlideAmt;
    }

    // Animate cab throttle lever angle
    this.train.throttleLever.rotation.x = THREE.MathUtils.damp(
      this.train.throttleLever.rotation.x,
      -this.sim.throttle * 0.55,
      10,
      dt,
    );

    // Animate windshield wipers from explicit cab wiper switch
    if (this.sim.wipersOn) {
      const speed = this.sim.weather === 'storm' ? 5.4 : 3.6;
      this.wiperPhase += dt * speed;
      const sweep = -0.35 + Math.sin(this.wiperPhase) * 0.78;
      for (const wp of this.train.wipers) {
        wp.rotation.z = sweep;
      }
    } else {
      for (const wp of this.train.wipers) {
        wp.rotation.z = THREE.MathUtils.damp(wp.rotation.z, -1.32, 8, dt);
      }
    }
  }

  private syncAiTrainsToTrack(_dt: number) {
    for (let tIdx = 0; tIdx < this.aiTraffic.length; tIdx++) {
      const ai = this.aiTraffic[tIdx];
      const built = this.aiBuiltTrains[tIdx];
      if (!built) continue;

      const aiBranch: CorridorBranch = ai.branch === 'den_bosch' ? 'den_bosch' : 'tiel';
      const onActiveBranch =
        ai.distanceM <= 30200 || ai.branch === 'common' || aiBranch === this.sim.branch;
      const inRange = onActiveBranch && Math.abs(ai.distanceM - this.sim.distanceM) <= 1850;
      for (const car of built.cars) car.visible = inRange;
      for (const gw of built.gangways) if (gw) gw.visible = inRange;
      for (const bar of built.couplerBars) if (bar) bar.visible = inRange;
      if (!inRange) continue;

      const dir = ai.direction;
      const role = getEffectiveAiTrackRole(ai);

      for (let i = 0; i < built.cars.length; i++) {
        const halfBogie = built.carBogieHalfSpansM[i] ?? built.bogieHalfSpanM;
        const carS = ai.distanceM - dir * built.carOffsetsM[i];
        const pFront = getTrackPoseForRole(carS + dir * halfBogie, role, aiBranch);
        const pRear = getTrackPoseForRole(carS - dir * halfBogie, role, aiBranch);
        const pMid = getTrackPoseForRole(carS, role, aiBranch);

        const car = built.cars[i];
        car.position.set(
          (pFront.x + pRear.x) * 0.5,
          (pFront.y + pRear.y) * 0.5,
          (pFront.z + pRear.z) * 0.5,
        );

        const fwdX = pFront.x - pRear.x;
        const fwdY = pFront.y - pRear.y;
        const fwdZ = pFront.z - pRear.z;
        const len = Math.hypot(fwdX, fwdY, fwdZ) || 1;
        const chordYaw = Math.atan2(fwdX, -fwdZ);
        const chordPitch = Math.asin(THREE.MathUtils.clamp(fwdY / len, -1, 1));
        const roll = THREE.MathUtils.clamp(pMid.curvature * dir * ai.speedMs * 0.14, -0.04, 0.04);

        car.rotation.order = 'YXZ';
        car.rotation.set(chordPitch, -chordYaw, roll);
        car.updateMatrixWorld(true);
      }

      const aiJointCount = Math.max(built.gangways.length, built.couplerBars.length);
      for (let g = 0; g < aiJointCount; g++) {
        const rAnchor = built.rearCouplerAnchors[g];
        const fAnchor = built.frontCouplerAnchors[g];
        if (!rAnchor || !fAnchor) continue;

        rAnchor.getWorldPosition(_vecA);
        fAnchor.getWorldPosition(_vecB);
        _vecC.addVectors(_vecA, _vecB).multiplyScalar(0.5);
        const gapDist = _vecA.distanceTo(_vecB);

        const gw = built.gangways[g];
        if (gw) {
          gw.position.copy(_vecC);
          gw.lookAt(_vecB);
          gw.scale.set(1, 1, Math.max(0.25, gapDist + 0.22));
        }

        const bar = built.couplerBars[g];
        if (bar) {
          bar.position.copy(_vecC);
          bar.lookAt(_vecB);
          bar.scale.set(1, 1, Math.max(0.3, gapDist + 0.1));
        }
      }

      for (const w of built.wheels) {
        w.rotation.x = ai.wheelAngle;
      }

      if (ai.doorsOpen || !this.aiDoorSides[tIdx]) {
        const nearestSt = STATIONS_FULL.find(
          (s) =>
            (!s.branch || s.branch === 'common' || s.branch === aiBranch) &&
            Math.abs(s.distanceM - ai.distanceM) < 75,
        );
        this.aiDoorSides[tIdx] = nearestSt
          ? getPlatformDoorSide(nearestSt, ai.model, ai.direction, role, aiBranch)
          : 'left';
      }
      const aiSide = this.aiDoorSides[tIdx] ?? 'left';
      const df = Math.max(0, Math.min(1, ai.doorOpenFraction));
      const dfLeft = aiSide === 'left' ? df : 0;
      const dfRight = aiSide === 'right' ? df : 0;
      const aiLeftPlug = Math.min(1, dfLeft / 0.25) * 0.15;
      const aiLeftSlide = Math.max(0, (dfLeft - 0.12) / 0.88) * 0.66;
      for (const ld of built.leftDoors) {
        const { baseX = -1.448, baseZ = ld.position.z, slideDir = 1 } = ld.userData as {
          baseX?: number;
          baseZ?: number;
          slideDir?: number;
        };
        ld.position.x = baseX - aiLeftPlug;
        ld.position.z = baseZ + slideDir * aiLeftSlide;
      }
      const aiRightPlug = Math.min(1, dfRight / 0.25) * 0.15;
      const aiRightSlide = Math.max(0, (dfRight - 0.12) / 0.88) * 0.66;
      for (const rd of built.rightDoors) {
        const { baseX = 1.448, baseZ = rd.position.z, slideDir = 1 } = rd.userData as {
          baseX?: number;
          baseZ?: number;
          slideDir?: number;
        };
        rd.position.x = baseX + aiRightPlug;
        rd.position.z = baseZ + slideDir * aiRightSlide;
      }
    }
  }

  private updateWeatherVisuals(dt: number, nextSignalAspect: SignalAspect = 'green') {
    const cfg = WEATHER_CONFIGS[this.sim.weather];
    const tod = TIME_OF_DAY_CONFIGS[this.sim.timeOfDay];
    const immediate = dt >= 5;
    const colorAlpha = immediate ? 1 : 1 - Math.exp(-3.5 * dt);

    // Smoothly blend Weather + Time-of-Day sky, fog, sun lighting, IBL intensity, headlights & interior lights
    _colorA.setHex(cfg.skyColor);
    if (tod.skyMix > 0) {
      _colorB.setHex(tod.skyColor);
      _colorA.lerp(_colorB, tod.skyMix);
    }
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerp(_colorA, colorAlpha);
    }
    this.fog.color.lerp(_colorA, colorAlpha);
    this.fog.density = immediate
      ? cfg.fogDensity * tod.fogMult
      : THREE.MathUtils.damp(this.fog.density, cfg.fogDensity * tod.fogMult, 2.8, dt);

    _colorA.setHex(cfg.sunColor);
    if (tod.sunColorMix > 0) {
      _colorB.setHex(tod.sunColor);
      _colorA.lerp(_colorB, tod.sunColorMix);
    }
    this.sunLight.color.lerp(_colorA, colorAlpha);

    // Storm lightning flash
    if (this.sim.weather === 'storm' && !immediate) {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 4 + Math.random() * 7;
        this.lightningFlash = 1.8;
      }
    }
    this.lightningFlash = immediate ? 0 : Math.max(0, this.lightningFlash - dt * 5.5);

    this.sunLight.intensity = immediate
      ? cfg.sunIntensity * tod.sunIntensityMult
      : THREE.MathUtils.damp(
          this.sunLight.intensity,
          cfg.sunIntensity * tod.sunIntensityMult + this.lightningFlash,
          4,
          dt,
        );
    this.hemiLight.intensity = immediate
      ? cfg.hemiIntensity * tod.hemiIntensityMult
      : THREE.MathUtils.damp(
          this.hemiLight.intensity,
          cfg.hemiIntensity * tod.hemiIntensityMult,
          3.0,
          dt,
        );
    this.scene.environmentIntensity = immediate
      ? tod.envIntensity
      : THREE.MathUtils.damp(this.scene.environmentIntensity, tod.envIntensity, 4.0, dt);
    this.renderer.toneMappingExposure = immediate
      ? tod.exposure
      : THREE.MathUtils.damp(this.renderer.toneMappingExposure, tod.exposure, 3.0, dt);

    const targetHeadlight = cfg.headlightIntensity + tod.headlightBoost;
    if (!this.isSoftwareGl) {
      this.train.headlightLight.intensity = immediate
        ? this.sim.lightsOn
          ? targetHeadlight
          : 0
        : THREE.MathUtils.damp(
            this.train.headlightLight.intensity,
            this.sim.lightsOn ? targetHeadlight : 0,
            5,
            dt,
          );
    }
    this.train.headlightMat.emissiveIntensity = this.sim.lightsOn ? 3.2 : 0.05;
    this.train.taillightMat.emissiveIntensity = this.sim.lightsOn ? 2.6 : 0.05;

    // Independent Interior Saloon + Cab Lighting toggle
    const isDarkTime = this.sim.timeOfDay === 'night' || this.sim.timeOfDay === 'evening';
    const targetInteriorEmissive = this.sim.interiorLightsOn ? (isDarkTime ? 3.2 : 1.75) : 0.03;
    this.train.interiorLightMat.emissiveIntensity = immediate
      ? targetInteriorEmissive
      : THREE.MathUtils.damp(
          this.train.interiorLightMat.emissiveIntensity,
          targetInteriorEmissive,
          8,
          dt,
        );
    const targetCabLight = this.sim.interiorLightsOn ? (isDarkTime ? 3.0 : 0.45) : 0;
    if (this.train.cabInteriorLight) {
      this.train.cabInteriorLight.intensity = immediate
        ? targetCabLight
        : THREE.MathUtils.damp(this.train.cabInteriorLight.intensity, targetCabLight, 8, dt);
    }
    const targetSaloonLight = this.sim.interiorLightsOn ? (isDarkTime ? 3.4 : 2.0) : 0;
    for (const sl of this.train.saloonLights) {
      sl.intensity = immediate
        ? targetSaloonLight
        : THREE.MathUtils.damp(sl.intensity, targetSaloonLight, 8, dt);
    }
    const targetBounceEmissive = this.sim.interiorLightsOn ? (isDarkTime ? 0.24 : 0.11) : 0;
    for (const mat of this.train.interiorLitMaterials) {
      mat.emissive.setHex(0xfff1cc);
      mat.emissiveIntensity = immediate
        ? targetBounceEmissive
        : THREE.MathUtils.damp(mat.emissiveIntensity, targetBounceEmissive, 8, dt);
    }

    // Cab desk ATB aspect indicator lamp
    const atbColorHex =
      this.sim.atbIntervening || nextSignalAspect === 'red'
        ? 0xef4444
        : nextSignalAspect === 'orange' || nextSignalAspect === 'orange_6'
          ? 0xf59e0b
          : 0x22c55e;
    this.train.cabAtbLampMat.color.setHex(atbColorHex);
    this.train.cabAtbLampMat.emissive.setHex(atbColorHex);

    // Update Falling Wind-Streaked Rain Lines around Camera
    this.rainMaterial.opacity = THREE.MathUtils.damp(this.rainMaterial.opacity, cfg.rainOpacity, 3.5, dt);
    this.rainLines.visible = this.rainMaterial.opacity > 0.02;
    if (this.rainLines.visible) {
      this.rainLines.position.set(this.camera.position.x, this.camera.position.y - 12, this.camera.position.z);
      const fall = cfg.rainSpeed * dt;
      const driftX = (this.sim.weather === 'storm' ? 12 : 4.2) * dt;
      const streakLen = this.sim.weather === 'storm' ? 1.55 : 1.05;
      const windTiltX = this.sim.weather === 'storm' ? -0.34 : -0.14;
      const windTiltZ = -0.06;
      for (let i = 0; i < this.rainCount; i++) {
        const idx = i * 6;
        let rx = this.rainPositions[idx] + driftX;
        let ry = this.rainPositions[idx + 1] - fall;
        let rz = this.rainPositions[idx + 2];
        if (ry < 0) {
          ry = 28;
          rx = (Math.random() - 0.5) * 64;
          rz = (Math.random() - 0.5) * 64;
        } else if (rx > 32) {
          rx -= 64;
        }
        this.rainPositions[idx] = rx;
        this.rainPositions[idx + 1] = ry;
        this.rainPositions[idx + 2] = rz;
        this.rainPositions[idx + 3] = rx + windTiltX;
        this.rainPositions[idx + 4] = ry - streakLen;
        this.rainPositions[idx + 5] = rz + windTiltZ;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    }
  }

  private snapCameraImmediate() {
    this.updateCamera(0.05, 0, true);
    this.cameraCutPending = false;
  }

  private updateCamera(dt: number, elapsedS: number, forceSnap = false) {
    const leadCar = this.train.cars[0];
    leadCar.updateMatrixWorld(true);
    _carPos.copy(leadCar.position);
    const dir = this.sim.direction;
    const pose = getActiveTrackPose(
      this.sim.distanceM,
      this.sim.trainModel,
      dir,
      this.sim.scenarioId,
      this.sim.branch,
    );
    const travelTx = pose.tx * dir;
    const travelTz = pose.tz * dir;

    if (this.gameState === 'title') {
      const angle = Math.sin(elapsedS * 0.25) * 0.18;
      _camGoal.set(
        _carPos.x + 15.0 + Math.sin(angle) * 4.0,
        _carPos.y + 5.2 + Math.cos(elapsedS * 0.3) * 0.35,
        _carPos.z - 27.0,
      );
      _lookTarget.set(_carPos.x - 4.0, _carPos.y + 5.2, _carPos.z + 20.0);
      this.camera.position.lerp(_camGoal, forceSnap ? 1 : 1 - Math.exp(-3 * dt));
      this.currentLookAt.lerp(_lookTarget, forceSnap ? 1 : 1 - Math.exp(-4 * dt));
      this.camera.lookAt(this.currentLookAt);
      this.camera.fov = 54;
      this.camera.updateProjectionMatrix();
      return;
    }

    // Subtle speed-based FOV kick + wheel-slip / switch bounce camera jolt
    const targetFov =
      this.cameraMode === 'cab'
        ? 58 + (this.sim.speedMs / 40) * 6
        : this.cameraMode === 'nose'
          ? 64
          : 56 + (this.sim.speedMs / 40) * 5;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 4, dt);
      this.camera.updateProjectionMatrix();
    }

    const slipJitter =
      (this.sim.wheelSlip ? (Math.random() - 0.5) * 0.045 : 0) + this.sim.switchBounceOffset * 0.65;
    const trackYaw = Math.atan2(travelTx, -travelTz);

    if (this.cameraMode === 'cab') {
      this.train.cabCameraAnchor.getWorldPosition(_camGoal);
      _camGoal.y += slipJitter;
      const ahead = getActiveTrackPose(
        this.sim.distanceM + dir * 55,
        this.sim.trainModel,
        dir,
        this.sim.scenarioId,
        this.sim.branch,
      );
      _vecA.set(ahead.x - _camGoal.x, ahead.y + 2.4 - _camGoal.y, ahead.z - _camGoal.z).normalize();

      const lookYaw = THREE.MathUtils.clamp(this.camYawOffset, -Math.PI, Math.PI);
      const forwardDownBias = Math.max(0, Math.cos(lookYaw)) * -0.075;
      const lookPitch = THREE.MathUtils.clamp(-this.camPitchOffset + forwardDownBias, -0.35, 0.45);
      const cosY = Math.cos(lookYaw);
      const sinY = Math.sin(lookYaw);
      const rotX = _vecA.x * cosY + _vecA.z * sinY;
      const rotZ = -_vecA.x * sinY + _vecA.z * cosY;
      const rotY = THREE.MathUtils.clamp(_vecA.y + Math.sin(lookPitch), -0.65, 0.65);
      _lookTarget.set(_camGoal.x + rotX * 45, _camGoal.y + rotY * 45, _camGoal.z + rotZ * 45);
    } else if (this.cameraMode === 'nose') {
      const nosePivotX = _carPos.x + travelTx * (this.train.carLengthM * 0.46);
      const nosePivotY = _carPos.y + 1.85;
      const nosePivotZ = _carPos.z + travelTz * (this.train.carLengthM * 0.46);
      const orbitDist = 11.8 * this.camZoomFactor;
      const elev = THREE.MathUtils.clamp(0.14 + this.camPitchOffset, -0.05, 0.95);
      const angle = -trackYaw + 0.42 + this.camYawOffset;

      _camGoal.set(
        nosePivotX + Math.sin(angle) * Math.cos(elev) * orbitDist,
        nosePivotY + Math.sin(elev) * orbitDist + slipJitter,
        nosePivotZ + Math.cos(angle) * Math.cos(elev) * orbitDist,
      );
      const forwardLead = Math.max(0, Math.cos(this.camYawOffset)) * 10;
      _lookTarget.set(
        nosePivotX + travelTx * forwardLead,
        nosePivotY + 0.15,
        nosePivotZ + travelTz * forwardLead,
      );
    } else if (this.cameraMode === 'aerial') {
      const consistScale = Math.max(52, 34 + this.train.cars.length * 4.2);
      const orbitDist = consistScale * this.camZoomFactor;
      const elev = THREE.MathUtils.clamp(0.54 + this.camPitchOffset, 0.16, 1.42);
      const angle = -trackYaw + 0.78 + this.camYawOffset;

      const midCarIdx = Math.min(this.train.cars.length - 1, Math.floor(this.train.cars.length * 0.35));
      const midPos = this.train.cars[midCarIdx]?.position ?? _carPos;
      _lookTarget.set(midPos.x + travelTx * 8, midPos.y + 3.2, midPos.z + travelTz * 8);
      _camGoal.set(
        _lookTarget.x + Math.sin(angle) * Math.cos(elev) * orbitDist,
        _lookTarget.y + Math.sin(elev) * orbitDist,
        _lookTarget.z + Math.cos(angle) * Math.cos(elev) * orbitDist,
      );
    } else {
      // Chase camera: free 360-degree orbit around train + zoom
      const orbitDist = 23 * this.camZoomFactor;
      const elev = THREE.MathUtils.clamp(0.16 + this.camPitchOffset, 0.04, 1.18);
      const angle = -trackYaw + 0.28 + this.camYawOffset;

      _camGoal.set(
        _carPos.x + Math.sin(angle) * Math.cos(elev) * orbitDist,
        _carPos.y + 1.6 + Math.sin(elev) * orbitDist + slipJitter * 0.5,
        _carPos.z + Math.cos(angle) * Math.cos(elev) * orbitDist,
      );
      const aheadScale = Math.cos(this.camYawOffset) * 10;
      _lookTarget.set(_carPos.x + travelTx * aheadScale, _carPos.y + 2.2, _carPos.z + travelTz * aheadScale);
    }

    const snap = forceSnap || this.cameraCutPending || this.cameraMode === 'cab';
    this.cameraCutPending = false;
    const posLambda = snap ? 1 : 1 - Math.exp(-10 * dt);
    const lookLambda = snap ? 1 : 1 - Math.exp(-12 * dt);

    this.camera.position.lerp(_camGoal, posLambda);
    this.currentLookAt.lerp(_lookTarget, lookLambda);
    this.camera.lookAt(this.currentLookAt);
  }

  private computeEffectiveSpeedLimitKmh(
    originDistM: number,
    destDistM: number,
    passedSignalAspect: SignalAspect,
  ): number {
    let limit = getSpeedLimitAt(
      this.sim.distanceM,
      this.sim.routeMode,
      this.sim.trainModel,
      originDistM,
      destDistM,
      this.sim.scenarioId,
      this.sim.branch,
    );
    if (passedSignalAspect === 'orange_6') limit = Math.min(limit, 60);
    else if (passedSignalAspect === 'orange' || passedSignalAspect === 'red') limit = Math.min(limit, 40);
    return limit;
  }

  private emitHud() {
    const crossingStates = computeCrossingStates(
      this.sim.distanceM,
      this.sim.speedMs,
      this.sim.routeMode,
      this.sim.crossingHornRewardedIds,
      this.sim.direction,
      this.sim.branch,
    );
    const playerRoleNow = getActiveTrackRole(
      this.sim.trainModel,
      this.sim.direction,
      this.sim.distanceM,
      this.sim.scenarioId,
      this.sim.branch,
    );
    const playerConsistLenM = getTrainLayout(this.sim.trainModel, this.sim.consist).totalLengthM;
    const nonPlayerOccupants = this.aiTraffic.map((a) => ({
      distanceM: a.distanceM,
      direction: a.direction,
      role: getEffectiveAiTrackRole(a),
      branch: a.branch,
      lengthM: a.lengthM,
    }));
    const occupants = [
      {
        distanceM: this.sim.distanceM,
        direction: this.sim.direction,
        role: playerRoleNow,
        branch: this.sim.branch,
        lengthM: playerConsistLenM,
      },
      ...nonPlayerOccupants,
    ];
    const aspectsByBranch: Partial<
      Record<CorridorBranch, Partial<Record<TrackRole, Record<string, SignalAspect>>>>
    > = {
      tiel: {
        spr_right: computeSignalAspects(SIGNALS_FULL, occupants, 1, 'spr_right', 'tiel'),
        ic_right: computeSignalAspects(SIGNALS_FULL, occupants, 1, 'ic_right', 'tiel'),
        spr_left: computeSignalAspects(SIGNALS_FULL, occupants, -1, 'spr_left', 'tiel'),
        ic_left: computeSignalAspects(SIGNALS_FULL, occupants, -1, 'ic_left', 'tiel'),
      },
      den_bosch: {
        spr_right: computeSignalAspects(SIGNALS_FULL, occupants, 1, 'spr_right', 'den_bosch'),
        ic_right: computeSignalAspects(SIGNALS_FULL, occupants, 1, 'ic_right', 'den_bosch'),
        spr_left: computeSignalAspects(SIGNALS_FULL, occupants, -1, 'spr_left', 'den_bosch'),
        ic_left: computeSignalAspects(SIGNALS_FULL, occupants, -1, 'ic_left', 'den_bosch'),
      },
    };
    const sigMap =
      aspectsByBranch[this.sim.branch]?.[playerRoleNow] ??
      computeSignalAspects(SIGNALS_FULL, occupants, this.sim.direction, playerRoleNow, this.sim.branch);
    this.sim.passedSignalAspect = computePassedSignalAspect(
      SIGNALS_FULL,
      nonPlayerOccupants,
      this.sim.distanceM,
      this.sim.direction,
      playerRoleNow,
      this.sim.branch,
    );
    let nextDist: number | undefined;
    let nextAsp: SignalAspect = 'green';
    for (const sig of SIGNALS_FULL) {
      if (sig.branch && sig.branch !== 'common' && sig.branch !== this.sim.branch) continue;
      const d = (sig.distanceM - this.sim.distanceM) * this.sim.direction;
      if (d > 0 && d <= 1200 && (nextDist === undefined || d < nextDist)) {
        nextDist = d;
        nextAsp = sigMap[sig.id] ?? 'green';
      }
    }
    this.callbacks.onHudUpdate(
      this.buildHudSnapshot(crossingStates, sigMap, nextAsp, nextDist, aspectsByBranch),
    );
  }

  private buildHudSnapshot(
    crossingStates: ReturnType<typeof computeCrossingStates>,
    signalAspects: Record<string, SignalAspect> = {},
    nextSignalAspect: SignalAspect = 'green',
    nextSignalDistAheadM?: number,
    aspectsByBranch?: Partial<
      Record<CorridorBranch, Partial<Record<TrackRole, Record<string, SignalAspect>>>>
    >,
  ): HudSnapshot {
    const { stations, direction } = getStationsForSegment(
      this.sim.originStationId,
      this.sim.destinationStationId,
      this.sim.trainModel,
    );
    const originDistM = stations[0]?.distanceM ?? 0;
    const destDistM = stations[stations.length - 1]?.distanceM ?? 9700;
    const nextSt = stations[this.sim.nextStationIndex] ?? stations[stations.length - 1];
    const distToNext = nextSt ? (nextSt.distanceM - this.sim.distanceM) * direction : 0;
    const layout = getTrainLayout(this.sim.trainModel, this.sim.consist);
    const inStopZone =
      Boolean(nextSt) &&
      isInPlatformStopZone(this.sim.distanceM, nextSt, direction, layout.leadCarLengthM) &&
      !this.sim.stationServed[this.sim.nextStationIndex];

    const totalRouteDistanceM = Math.max(100, Math.abs(destDistM - originDistM));
    const traveledM = Math.max(0, (this.sim.distanceM - originDistM) * direction);
    const speedKmh = Math.round(this.sim.speedMs * 3.6);
    const speedLimitKmh = this.computeEffectiveSpeedLimitKmh(
      originDistM,
      destDistM,
      this.sim.passedSignalAspect,
    );

    let nextCrossingName: string | null = null;
    let nextCrossingDistM: number | null = null;
    let nextCrossingClosed = false;
    for (const c of crossingStates) {
      const d = (c.distanceM - this.sim.distanceM) * direction;
      if (d >= -25 && d <= 900) {
        if (nextCrossingDistM === null || d < nextCrossingDistM) {
          nextCrossingDistM = Math.round(d);
          nextCrossingName = c.id.replace('cr_', '').replace(/_/g, ' ');
          nextCrossingClosed = c.isClosed;
        }
      }
    }

    const stopsCompleted = this.sim.stationServed.filter(Boolean).length - 1;
    const playerRole = getActiveTrackRole(
      this.sim.trainModel,
      direction,
      this.sim.distanceM,
      this.sim.scenarioId,
      this.sim.branch,
    );
    const sNow = this.sim.distanceM;
    const onCrossover =
      (sNow >= SWITCH_4_TO_2_START_M && sNow <= SWITCH_4_TO_2_END_M) ||
      (this.sim.scenarioId === 'scenario_1' &&
        ((sNow >= SWITCH_CUL_CROSS_START_M && sNow <= SWITCH_CUL_CROSS_END_M) ||
          (sNow >= SWITCH_CASTELLUM_REJOIN_START_M && sNow <= SWITCH_CASTELLUM_REJOIN_END_M)));
    const activeTrackSideLabel: HudSnapshot['activeTrackSideLabel'] =
      playerRole === 'single'
        ? 'Enkelspoor'
        : onCrossover
          ? 'Wissel'
          : direction === -1 && (playerRole === 'ic_right' || playerRole === 'spr_right')
            ? 'Linkerspoor'
            : 'Rechterspoor';

    const couplingTargetAi = this.aiTraffic.find((a) => a.isScenarioCouplingTarget);
    const targetDistM = couplingTargetAi?.distanceM ?? SCENARIO_1_DELAYED_TRAIN_S;
    const targetConsist = couplingTargetAi?.consist ?? ['slt4'];
    const rawGapM =
      this.sim.scenarioId === 'scenario_1' && !this.sim.scenarioCoupled
        ? computeScenarioCouplerGapM(this.sim.distanceM, this.sim.consist, targetDistM, targetConsist)
        : null;
    const couplerGapM =
      rawGapM !== null && rawGapM >= -2 && rawGapM <= 260
        ? Math.round(rawGapM * 10) / 10
        : null;
    const canCouple = canTriggerScenarioCoupling(this.sim, targetDistM, targetConsist);

    const liveMapTrains: LiveMapTrain[] = [
      {
        id: 'player',
        kind: 'player',
        label: `Jij (${this.sim.trainModel === 'virm' ? 'VIRM-4' : `SLT-${layout.totalCars}`})`,
        distanceM: Math.round(this.sim.distanceM),
        direction,
        role: playerRole,
        branch: this.sim.branch,
        speedKmh,
        holdingReason: this.sim.doorsOpen ? 'station' : 'none',
        lengthM: Math.round(layout.totalLengthM),
      },
      ...this.aiTraffic.map((ai) => ({
        id: ai.id,
        kind: ai.kind,
        label: ai.label,
        distanceM: Math.round(ai.distanceM),
        direction: ai.direction,
        role: getEffectiveAiTrackRole(ai),
        branch: ai.branch,
        speedKmh: Math.round(ai.speedMs * 3.6),
        holdingReason: ai.holdingReason,
        lengthM: ai.lengthM ? Math.round(ai.lengthM) : undefined,
      })),
    ];

    const liveMapSignals: LiveMapSignal[] = SIGNALS_FULL.map((sig) => {
      const sigBranch: CorridorBranch =
        sig.branch === 'den_bosch' ? 'den_bosch' : sig.branch === 'tiel' ? 'tiel' : this.sim.branch;
      const roleKey: TrackRole = this.sim.trainModel === 'virm' ? 'ic_right' : playerRole;
      const asp =
        aspectsByBranch?.[sigBranch]?.[roleKey]?.[sig.id] ??
        aspectsByBranch?.[sigBranch]?.ic_right?.[sig.id] ??
        signalAspects[sig.id] ??
        'green';
      return {
        id: sig.id,
        distanceM: sig.distanceM,
        branch: sig.branch,
        aspect: asp,
      };
    });

    return {
      speedKmh,
      speedLimitKmh,
      throttle: this.sim.throttle,
      distanceM: Math.round(traveledM),
      totalRouteDistanceM,
      routeProgressPct: Math.min(100, Math.max(0, Math.round((traveledM / totalRouteDistanceM) * 100))),
      nextStationName: nextSt.name,
      nextStationLandmark: nextSt.landmark,
      distToNextStopM: Math.round(distToNext),
      inStopZone,
      doorsOpen: this.sim.doorsOpen,
      doorsCanOpen: this.sim.speedMs < 0.35 && inStopZone && !this.sim.doorsOpen,
      doorsCanClose: this.sim.doorsOpen && this.sim.boardingRemainingS <= 0,
      doorSide: this.sim.doorSide,
      stationServed: Boolean(this.sim.stationServed[this.sim.nextStationIndex]),
      boardingProgress: this.sim.boardingProgress,
      boardingRemainingS: this.sim.boardingRemainingS,
      passengersOnBoard: this.sim.passengersOnBoard,
      totalPassengersBoarded: this.sim.totalPassengersBoarded,
      stopsCompleted: Math.max(0, stopsCompleted),
      totalStops: Math.max(1, stations.length - 1),
      creditsEarnedRun: this.sim.creditsEarnedRun,
      score: this.sim.score,
      elapsedTimeS: this.sim.elapsedTimeS,
      wheelSlip: this.sim.wheelSlip,
      overspeedWarning: speedKmh > speedLimitKmh + 5,
      atbBrakeCountdownS:
        speedKmh > speedLimitKmh + 5 && !this.sim.atbIntervening && this.sim.throttle > -0.3
          ? Math.max(0, 2.0 - this.sim.overspeedSeconds)
          : null,
      atbIntervening: this.sim.atbIntervening,
      wipersOn: this.sim.wipersOn,
      lightsOn: this.sim.lightsOn,
      interiorLightsOn: this.sim.interiorLightsOn,
      nextCrossingName,
      nextCrossingDistM,
      nextCrossingClosed,
      nextSignalAspect,
      nextSignalDistM: nextSignalDistAheadM !== undefined ? Math.round(nextSignalDistAheadM) : null,
      passedSignalAspect: this.sim.passedSignalAspect,
      weather: this.sim.weather,
      timeOfDay: this.sim.timeOfDay,
      cameraMode: this.cameraMode,
      lastStopFeedback: this.sim.lastStopFeedback,
      routeFinished: this.sim.routeFinished,
      perfectStopsCount: this.sim.perfectStopsCount,
      originStationId: this.sim.originStationId,
      destinationStationId: this.sim.destinationStationId,
      direction,
      branch: this.sim.branch,
      scenarioId: this.sim.scenarioId,
      scenarioPhase: this.sim.scenarioPhase,
      scenarioCoupled: this.sim.scenarioCoupled,
      canCouple,
      couplerGapM,
      scenarioInstruction:
        this.sim.scenarioId === 'scenario_1'
          ? getScenario1Instruction(this.sim.scenarioPhase, this.sim.scenarioCoupled, this.sim.distanceM)
          : null,
      activeTrackSideLabel,
      consist: this.sim.consist,
      consistTotalCars: layout.totalCars,
      consistLengthM: Math.round(layout.totalLengthM),
      liveMapTrains,
      liveMapSignals,
    };
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);
    this.renderer.domElement.removeEventListener('dblclick', this.handleDblClick);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.resizeObserver.disconnect();
    this.audio.dispose();
    this.train.dispose();
    for (const aiBuilt of this.aiBuiltTrains) {
      aiBuilt.dispose();
    }
    this.world.dispose();
    this.textures.dispose();
    this.rainLines.geometry.dispose();
    this.rainMaterial.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
