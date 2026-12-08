/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PauseAndEndModal } from './components/PauseAndEndModal';
import { TitleOverlay } from './components/TitleOverlay';
import {
  getActiveTrackRole,
  getBranchForRoute,
  getDefaultDestinationForOrigin,
  getPlatformDoorSide,
  getStationsForSegment,
  STATIONS_FULL,
} from './game/routeData';
import {
  DEFAULT_SLT_CONSIST,
  getTrainLayout,
  getUnitCarCount,
  loadUpgrades,
  normalizeConsist,
  saveUpgrades,
} from './game/storage';
import type {
  CameraMode,
  EngineUpgrades,
  GameState,
  HudSnapshot,
  RouteMode,
  ScenarioId,
  SltUnitVariant,
  TimeOfDay,
  TrainLiveryId,
  TrainModelId,
  WeatherType,
} from './game/types';
import { TrainSceneController } from './three/TrainSceneController';

const TIME_ORDER: TimeOfDay[] = ['morning', 'day', 'evening', 'night'];
const CAMERA_ORDER: CameraMode[] = ['cab', 'chase', 'nose', 'aerial'];

function capConsistForMaxCars(consist: SltUnitVariant[], maxCars: number): SltUnitVariant[] {
  const norm = normalizeConsist(consist);
  const res: SltUnitVariant[] = [];
  let sum = 0;
  for (const u of norm) {
    const c = getUnitCarCount(u);
    if (sum + c <= maxCars) {
      res.push(u);
      sum += c;
    }
  }
  return res.length > 0 ? res : ['slt4'];
}

function makeInitialHud(
  originId: string,
  destinationId: string,
  trainModel: TrainModelId,
  consist: SltUnitVariant[],
  weather: WeatherType,
  timeOfDay: TimeOfDay,
  cameraMode: CameraMode,
  scenarioId: ScenarioId,
): HudSnapshot {
  const { stations, direction } = getStationsForSegment(originId, destinationId, trainModel);
  const branch = getBranchForRoute(originId, destinationId, trainModel);
  const start = stations[0];
  const next = stations[1] ?? start;
  const end = stations[stations.length - 1] ?? start;
  const totalDist = Math.max(100, Math.abs(end.distanceM - start.distanceM));
  const layout = getTrainLayout(trainModel, consist);
  const startRole = start
    ? getActiveTrackRole(trainModel, direction, start.distanceM, scenarioId, branch)
    : undefined;
  return {
    speedKmh: 0,
    speedLimitKmh: 80,
    throttle: 0,
    distanceM: 0,
    totalRouteDistanceM: totalDist,
    routeProgressPct: 0,
    nextStationName: next.name,
    nextStationLandmark: next.landmark,
    distToNextStopM: Math.round(Math.abs(next.distanceM - start.distanceM)),
    inStopZone: false,
    doorsOpen: false,
    doorsCanOpen: false,
    doorsCanClose: false,
    doorSide: start ? getPlatformDoorSide(start, trainModel, direction, startRole, branch) : 'right',
    stationServed: false,
    boardingProgress: 0,
    boardingRemainingS: 0,
    passengersOnBoard: start.waitingPassengers,
    totalPassengersBoarded: start.waitingPassengers,
    stopsCompleted: 0,
    totalStops: Math.max(1, stations.length - 1),
    creditsEarnedRun: 0,
    score: 0,
    elapsedTimeS: 0,
    wheelSlip: false,
    overspeedWarning: false,
    atbBrakeCountdownS: null,
    atbIntervening: false,
    wipersOn: false,
    lightsOn: true,
    interiorLightsOn: true,
    nextCrossingName: null,
    nextCrossingDistM: null,
    nextCrossingClosed: false,
    nextSignalAspect: 'green',
    nextSignalDistM: null,
    passedSignalAspect: 'green',
    weather,
    timeOfDay,
    cameraMode,
    lastStopFeedback: null,
    routeFinished: false,
    perfectStopsCount: 0,
    originStationId: start.id,
    destinationStationId: end.id,
    direction,
    branch,
    scenarioId,
    scenarioPhase: 'tiel_to_culemborg',
    scenarioCoupled: false,
    canCouple: false,
    couplerGapM: null,
    scenarioInstruction:
      scenarioId === 'scenario_1'
        ? 'Scenario 1: Rijd vanaf Tiel naar Culemborg; een vertraagde SLT-4 staat daar vast.'
        : null,
    activeTrackSideLabel: startRole === 'single' ? 'Enkelspoor' : 'Rechterspoor',
    consist: layout.consist,
    consistTotalCars: layout.totalCars,
    consistLengthM: Math.round(layout.totalLengthM),
    liveMapTrains: [],
    liveMapSignals: [],
  };
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<TrainSceneController | null>(null);

  const urlParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const isAutostart = urlParams?.get('autostart') === '1';
  const distParamRaw = urlParams?.get('dist');
  const initialDistParam = distParamRaw !== null ? Number(distParamRaw) : null;
  const initialCamParam = urlParams?.get('cam') as CameraMode | null;

  const scenarioParam = urlParams?.get('scenario');
  const initialScenarioParam: ScenarioId =
    scenarioParam === '1' || scenarioParam === 'scenario_1' ? 'scenario_1' : 'free_drive';
  const trainParamRaw = urlParams?.get('train');
  const initialTrainParam: TrainModelId =
    initialScenarioParam !== 'scenario_1' && trainParamRaw === 'virm' ? 'virm' : 'slt';
  const liveryParamRaw = urlParams?.get('livery');
  const initialLiveryParam: TrainLiveryId =
    initialTrainParam === 'virm'
      ? liveryParamRaw === 'virm_classic'
        ? 'virm_classic'
        : 'virm_flow'
      : 'slt_sprinter';

  const fromParam = urlParams?.get('from');
  const toParam = urlParams?.get('to');
  const validStationIds = new Set(STATIONS_FULL.map((s) => s.id));
  const initialRouteParam: RouteMode =
    initialScenarioParam === 'scenario_1' ||
    initialTrainParam === 'virm' ||
    urlParams?.get('route') === 'full' ||
    toParam === 's_hertogenbosch' ||
    fromParam === 's_hertogenbosch' ||
    toParam === 'zaltbommel' ||
    fromParam === 'zaltbommel'
      ? 'full'
      : 'initial';

  const initialOriginId =
    initialScenarioParam === 'scenario_1'
      ? 'tiel'
      : initialTrainParam === 'virm'
        ? fromParam === 's_hertogenbosch'
          ? 's_hertogenbosch'
          : 'utrecht_centraal'
        : fromParam && validStationIds.has(fromParam)
          ? fromParam
          : 'utrecht_centraal';
  const initialDestId =
    initialScenarioParam === 'scenario_1'
      ? 'utrecht_centraal'
      : initialTrainParam === 'virm'
        ? getDefaultDestinationForOrigin(initialOriginId, 'full', 'virm')
        : toParam && validStationIds.has(toParam) && toParam !== initialOriginId
          ? toParam
          : getDefaultDestinationForOrigin(initialOriginId, initialRouteParam, initialTrainParam);

  const consistRaw = urlParams?.get('consist');
  const parsedConsist: SltUnitVariant[] = consistRaw
    ? normalizeConsist(
        consistRaw
          .split(',')
          .map((s) => (s.trim() === 'slt4' ? 'slt4' : 'slt6')),
      )
    : [...DEFAULT_SLT_CONSIST];
  const initialConsistParam: SltUnitVariant[] =
    initialScenarioParam === 'scenario_1' ? capConsistForMaxCars(parsedConsist, 12) : parsedConsist;

  const timeParamRaw = urlParams?.get('time') as TimeOfDay | null;
  const initialTimeParam: TimeOfDay =
    timeParamRaw && TIME_ORDER.includes(timeParamRaw) ? timeParamRaw : 'day';

  const [gameState, setGameState] = useState<GameState>(isAutostart ? 'playing' : 'title');
  const [scenarioId, setScenarioId] = useState<ScenarioId>(initialScenarioParam);
  const [routeMode, setRouteMode] = useState<RouteMode>(initialRouteParam);
  const [originStationId, setOriginStationId] = useState<string>(initialOriginId);
  const [destinationStationId, setDestinationStationId] = useState<string>(initialDestId);
  const [trainModel, setTrainModel] = useState<TrainModelId>(initialTrainParam);
  const [consist, setConsist] = useState<SltUnitVariant[]>(initialConsistParam);
  const [livery, setLivery] = useState<TrainLiveryId>(initialLiveryParam);
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>(initialTimeParam);
  const [cameraMode, setCameraMode] = useState<CameraMode>(
    initialCamParam && CAMERA_ORDER.includes(initialCamParam) ? initialCamParam : 'chase',
  );
  const [upgrades, setUpgrades] = useState<EngineUpgrades>(() => loadUpgrades());
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() =>
    makeInitialHud(
      initialOriginId,
      initialDestId,
      initialTrainParam,
      initialConsistParam,
      'clear',
      initialTimeParam,
      initialCamParam && CAMERA_ORDER.includes(initialCamParam) ? initialCamParam : 'chase',
      initialScenarioParam,
    ),
  );

  // Refs so Three.js controller callbacks stay current without re-creating renderer
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  const timeOfDayRef = useRef(timeOfDay);
  timeOfDayRef.current = timeOfDay;
  const cameraRef = useRef(cameraMode);
  cameraRef.current = cameraMode;
  const scenarioIdRef = useRef(scenarioId);
  scenarioIdRef.current = scenarioId;
  const routeModeRef = useRef(routeMode);
  routeModeRef.current = routeMode;
  const originRef = useRef(originStationId);
  originRef.current = originStationId;
  const destRef = useRef(destinationStationId);
  destRef.current = destinationStationId;
  const trainModelRef = useRef(trainModel);
  trainModelRef.current = trainModel;
  const liveryRef = useRef(livery);
  liveryRef.current = livery;
  const consistRef = useRef(consist);
  consistRef.current = consist;
  const upgradesRef = useRef(upgrades);
  upgradesRef.current = upgrades;

  useEffect(() => {
    document.body.dataset.state = gameState;
    controllerRef.current?.setGameState(gameState);
  }, [gameState]);

  const handleCycleCamera = useCallback(() => {
    const idx = CAMERA_ORDER.indexOf(cameraRef.current);
    const next = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    setCameraMode(next);
    controllerRef.current?.setCameraMode(next);
  }, []);

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleToggleMute = useCallback(() => {
    if (controllerRef.current) {
      const m = controllerRef.current.toggleMute();
      setMuted(m);
    }
  }, []);

  const handleRouteFinished = useCallback((finalHud: HudSnapshot) => {
    setUpgrades((prev) => {
      const next: EngineUpgrades = {
        ...prev,
        credits: prev.credits + finalHud.creditsEarnedRun,
        bestScore: Math.max(prev.bestScore, finalHud.score),
        completedInitial: prev.completedInitial || routeModeRef.current === 'initial',
        completedFull:
          prev.completedFull ||
          (originRef.current === 'utrecht_centraal' &&
            (destRef.current === 'tiel' || destRef.current === 's_hertogenbosch')),
      };
      saveUpgrades(next);
      controllerRef.current?.setUpgrades(next);
      return next;
    });
    setGameState('gameover');
  }, []);

  // Mount Three.js scene once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const controller = new TrainSceneController(
      el,
      {
        routeMode: routeModeRef.current,
        scenarioId: scenarioIdRef.current,
        originStationId: originRef.current,
        destinationStationId: destRef.current,
        trainModel: trainModelRef.current,
        consist: consistRef.current,
        livery: liveryRef.current,
        weather: weatherRef.current,
        timeOfDay: timeOfDayRef.current,
        upgrades: upgradesRef.current,
        cameraMode: cameraRef.current,
        gameState: gameStateRef.current,
        initialDistanceM:
          initialDistParam !== null && Number.isFinite(initialDistParam)
            ? initialDistParam
            : undefined,
      },
      {
        onHudUpdate: (snap) => setHud(snap),
        onRouteFinished: handleRouteFinished,
        onTogglePause: handleTogglePause,
        onCycleCamera: handleCycleCamera,
        onToggleMute: handleToggleMute,
      },
    );
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, [
    handleCycleCamera,
    handleRouteFinished,
    handleToggleMute,
    handleTogglePause,
  ]);

  // Title Screen Enter/Space handshake
  const handleStart = useCallback(() => {
    document.body.dataset.state = 'playing';
    setGameState('playing');
    controllerRef.current?.setGameState('playing');
  }, []);

  useEffect(() => {
    const onTitleKey = (e: KeyboardEvent) => {
      if (gameStateRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        handleStart();
      }
    };
    window.addEventListener('keydown', onTitleKey);
    return () => window.removeEventListener('keydown', onTitleKey);
  }, [handleStart]);

  const applyConfiguration = useCallback(
    (
      nextRoute: RouteMode,
      nextOrigin: string,
      nextDest: string,
      nextModel: TrainModelId,
      nextConsist: SltUnitVariant[],
      nextLivery: TrainLiveryId,
      nextWeather: WeatherType,
      nextTimeOfDay: TimeOfDay = timeOfDayRef.current,
      nextScenarioId: ScenarioId = scenarioIdRef.current,
    ) => {
      const resolvedScenario: ScenarioId = nextModel === 'virm' ? 'free_drive' : nextScenarioId;
      const resolvedOrigin =
        resolvedScenario === 'scenario_1'
          ? 'tiel'
          : nextModel === 'virm'
            ? nextOrigin === 's_hertogenbosch'
              ? 's_hertogenbosch'
              : 'utrecht_centraal'
            : nextOrigin;
      const resolvedDest =
        resolvedScenario === 'scenario_1'
          ? 'utrecht_centraal'
          : nextModel === 'virm'
            ? getDefaultDestinationForOrigin(resolvedOrigin, 'full', 'virm')
            : nextDest === resolvedOrigin
              ? getDefaultDestinationForOrigin(resolvedOrigin, nextRoute, nextModel)
              : nextDest;
      const resolvedRoute: RouteMode =
        resolvedScenario === 'scenario_1' || nextModel === 'virm' ? 'full' : nextRoute;
      const resolvedLivery: TrainLiveryId =
        nextModel === 'virm'
          ? nextLivery === 'virm_classic'
            ? 'virm_classic'
            : 'virm_flow'
          : 'slt_sprinter';
      const normConsist =
        resolvedScenario === 'scenario_1'
          ? capConsistForMaxCars(nextConsist, 12)
          : normalizeConsist(nextConsist);
      setScenarioId(resolvedScenario);
      setRouteMode(resolvedRoute);
      setOriginStationId(resolvedOrigin);
      setDestinationStationId(resolvedDest);
      setTrainModel(nextModel);
      setConsist(normConsist);
      setLivery(resolvedLivery);
      setWeather(nextWeather);
      setTimeOfDay(nextTimeOfDay);
      controllerRef.current?.resetRun({
        routeMode: resolvedRoute,
        scenarioId: resolvedScenario,
        originStationId: resolvedOrigin,
        destinationStationId: resolvedDest,
        trainModel: nextModel,
        consist: normConsist,
        livery: resolvedLivery,
        weather: nextWeather,
        timeOfDay: nextTimeOfDay,
        upgrades: upgradesRef.current,
      });
    },
    [],
  );

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-200">
      <div ref={mountRef} data-testid="three-canvas-mount" className="absolute inset-0 w-full h-full" />

      {gameState === 'title' && (
        <TitleOverlay
          scenarioId={scenarioId}
          routeMode={routeMode}
          originStationId={originStationId}
          destinationStationId={destinationStationId}
          trainModel={trainModel}
          consist={consist}
          livery={livery}
          weather={weather}
          timeOfDay={timeOfDay}
          onSelectScenario={(nextScenario) => {
            if (nextScenario === 'scenario_1') {
              applyConfiguration(
                'full',
                'tiel',
                'utrecht_centraal',
                'slt',
                consist,
                'slt_sprinter',
                weather,
                timeOfDay,
                'scenario_1',
              );
            } else {
              applyConfiguration(
                routeMode,
                originStationId,
                destinationStationId,
                trainModel,
                consist,
                livery,
                weather,
                timeOfDay,
                'free_drive',
              );
            }
          }}
          onSelectStations={(orig, dest) => {
            if (scenarioId === 'scenario_1') return;
            const derivedMode: RouteMode =
              trainModel === 'slt' && orig === 'utrecht_centraal' && dest === 'houten_castellum'
                ? 'initial'
                : 'full';
            applyConfiguration(derivedMode, orig, dest, trainModel, consist, livery, weather);
          }}
          onSelectTrain={(nextModel, nextLivery) => {
            if (nextModel === 'virm') {
              const virmOrig =
                originStationId === 's_hertogenbosch' ? 's_hertogenbosch' : 'utrecht_centraal';
              const virmDest =
                virmOrig === 's_hertogenbosch' ? 'utrecht_centraal' : 's_hertogenbosch';
              applyConfiguration(
                'full',
                virmOrig,
                virmDest,
                'virm',
                consist,
                nextLivery,
                weather,
                timeOfDay,
                'free_drive',
              );
            } else {
              applyConfiguration(
                routeMode,
                originStationId,
                destinationStationId,
                'slt',
                consist,
                'slt_sprinter',
                weather,
                timeOfDay,
                scenarioId,
              );
            }
          }}
          onChangeConsist={(nextConsist) =>
            applyConfiguration(
              routeMode,
              originStationId,
              destinationStationId,
              'slt',
              nextConsist,
              'slt_sprinter',
              weather,
            )
          }
          onSelectWeather={(w) => {
            setWeather(w);
            controllerRef.current?.setWeather(w);
          }}
          onSelectTimeOfDay={(t) => {
            setTimeOfDay(t);
            controllerRef.current?.setTimeOfDay(t);
          }}
          onStart={handleStart}
        />
      )}

      {gameState === 'playing' && (
        <GameHud
          hud={hud}
          muted={muted}
          onSelectCamera={(mode) => {
            setCameraMode(mode);
            controllerRef.current?.setCameraMode(mode);
          }}
          onToggleMute={handleToggleMute}
          onPause={handleTogglePause}
          onSetThrottle={(val) => controllerRef.current?.setThrottleTarget(val)}
          onHorn={(tone) => controllerRef.current?.triggerHorn(tone)}
          onDoors={() => controllerRef.current?.triggerDoors()}
          onCouple={() => controllerRef.current?.triggerCouple()}
          onToggleWipers={() => controllerRef.current?.toggleWipers()}
          onToggleLights={() => controllerRef.current?.toggleLights()}
          onToggleInteriorLights={() => controllerRef.current?.toggleInteriorLights()}
          onEmergencyBrake={() => controllerRef.current?.triggerEmergencyBrake()}
        />
      )}

      <PauseAndEndModal
        gameState={gameState}
        routeMode={routeMode}
        hud={hud}
        onResume={() => setGameState('playing')}
        onRestart={() => {
          applyConfiguration(
            routeMode,
            originStationId,
            destinationStationId,
            trainModel,
            consist,
            livery,
            weather,
            timeOfDay,
            scenarioId,
          );
          setGameState('playing');
        }}
        onNextFullLine={() => {
          const nextDest =
            trainModel === 'virm' || hud.branch === 'den_bosch' ? 's_hertogenbosch' : 'tiel';
          applyConfiguration(
            'full',
            'utrecht_centraal',
            nextDest,
            trainModel,
            consist,
            livery,
            weather,
            timeOfDay,
            'free_drive',
          );
          setGameState('playing');
        }}
        onBackToTitle={() => {
          applyConfiguration(
            routeMode,
            originStationId,
            destinationStationId,
            trainModel,
            consist,
            livery,
            weather,
            timeOfDay,
            scenarioId,
          );
          setGameState('title');
        }}
      />
    </div>
  );
}
