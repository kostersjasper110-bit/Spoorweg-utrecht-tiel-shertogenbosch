import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTrackSpatialClearanceIndex,
  DEN_BOSCH_END_M,
  DEN_BOSCH_YARD_TRACKS,
  GELDERMALSEN_YARD_TRACKS,
  getActiveTrackLateralOffset,
  getActiveTrackRole,
  getBranchForRoute,
  getCorridorTrackBoundsAt,
  getCrossingsForRoute,
  getMinTrackClearanceAt,
  getPlatformDoorSide,
  getPlayerTrackRole,
  getRouteEndDistanceM,
  getSignalsForBranch,
  getSpeedLimitAt,
  getStationsForRoute,
  getStationsForSegment,
  getTrackCountAt,
  getTrackElevationAt,
  getTrackLateralOffset,
  getTrackPoseAt,
  getTrackPoseForRole,
  isBuildingZoneAt,
  isInPlatformStopZone,
  SCENARIO_1_DELAYED_TRAIN_S,
  SIGNALS_FULL,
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
  UTRECHT_YARD_TRACKS,
} from './routeData';
import {
  canTriggerScenarioCoupling,
  collectBogieSwitchCrossings,
  computeCrossingStates,
  computeScenarioCouplerGapM,
  computeSharpTrackIntensity,
  createInitialSimulation,
  evaluateStopPrecision,
  getWeatherAdhesion,
  MIN_STATION_DWELL_S,
  stepSimulation,
} from './physics';
import {
  computePassedSignalAspect,
  computeSignalAspects,
  createInitialAiTraffic,
  FREIGHT_TRAIN_LENGTH_M,
  stepAiTraffic,
} from './traffic';
import {
  canAddConsistUnit,
  DEFAULT_UPGRADES,
  getConsistLayout,
  getConsistTotalCars,
  getTrainLayout,
  getTrainSpec,
  getUpgradedTrainStats,
  normalizeConsist,
} from './storage';
import { createRoadCarTrack, stepRoadTrafficTrack } from './roadTraffic';
import { MAX_CONSIST_CARS } from './types';

test('route defines exact inter-station distances across the 42.6 km Utrecht – Tiel corridor', () => {
  const full = getStationsForRoute('full', 'slt');
  assert.equal(full.length, 9);
  assert.deepEqual(
    full.map((s) => s.name),
    [
      'Utrecht Centraal',
      'Utrecht Vaartsche Rijn',
      'Utrecht Lunetten',
      'Houten',
      'Houten Castellum',
      'Culemborg',
      'Geldermalsen',
      'Tiel Passewaaij',
      'Tiel',
    ],
  );

  const expectedDistances = [0, 1300, 3300, 7800, 9700, 20700, 30000, 39900, 42600];
  assert.deepEqual(
    full.map((s) => s.distanceM),
    expectedDistances,
  );
  const gaps = expectedDistances.slice(1).map((d, i) => d - expectedDistances[i]);
  assert.deepEqual(gaps, [1300, 2000, 4500, 1900, 11000, 9300, 9900, 2700]);

  assert.equal(getRouteEndDistanceM('initial'), 9700);
  assert.equal(getRouteEndDistanceM('full'), 42600);
});

test('bidirectional any-origin to any-destination routing works southbound and northbound', () => {
  // Tiel -> Utrecht Centraal (northbound)
  const tielToUtrecht = getStationsForSegment('tiel', 'utrecht_centraal', 'slt');
  assert.equal(tielToUtrecht.direction, -1);
  assert.equal(tielToUtrecht.stations.length, 9);
  assert.equal(tielToUtrecht.stations[0].id, 'tiel');
  assert.equal(tielToUtrecht.stations[8].id, 'utrecht_centraal');

  // Culemborg -> Tiel (partial southbound)
  const culToTiel = getStationsForSegment('culemborg', 'tiel', 'slt');
  assert.equal(culToTiel.direction, 1);
  assert.deepEqual(
    culToTiel.stations.map((s) => s.id),
    ['culemborg', 'geldermalsen', 'tiel_passewaaij', 'tiel'],
  );

  // Physics advances northbound when starting at Culemborg -> Utrecht Centraal
  const simNorth = createInitialSimulation({
    routeMode: 'full',
    originStationId: 'culemborg',
    destinationStationId: 'utrecht_centraal',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  assert.equal(simNorth.distanceM, 20700);
  assert.equal(simNorth.direction, -1);

  for (let i = 0; i < 60; i++) {
    stepSimulation(
      simNorth,
      { dt: 0.05, throttleDelta: 0, setThrottle: 1, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
      DEFAULT_UPGRADES,
    );
  }
  assert.ok(simNorth.distanceM < 20700, 'northbound run decreases distanceM toward Utrecht');
  assert.equal(getPlayerTrackRole('slt', -1), 'spr_left');
  assert.equal(getPlayerTrackRole('virm', -1), 'ic_left');
});

test('Utrecht Centraal has 21 tracks (10 west branch + 5 main feeder + 6 east parallel splitting 3/3) and 21 signals', () => {
  assert.equal(UTRECHT_YARD_TRACKS.length, 21);
  const west = UTRECHT_YARD_TRACKS.filter((t) => t.group === 'west_branch');
  const feeder = UTRECHT_YARD_TRACKS.filter((t) => t.group === 'main_feeder');
  const east = UTRECHT_YARD_TRACKS.filter((t) => t.group === 'east_parallel');
  assert.equal(west.length, 10);
  assert.equal(feeder.length, 5);
  assert.equal(east.length, 6);

  // Every track has a dedicated platform exit signal
  for (const yt of UTRECHT_YARD_TRACKS) {
    assert.ok(yt.signalAtM > 100 && yt.signalAtM < 200);
  }

  // First 10 west tracks merge & curve off the map west (-X)
  assert.ok(west[0].getLateralAt(1500) < -120);

  // Of the 6 east tracks, 3 (19..21) branch off east (+X) after Vaartsche Rijn, while 3 (16..18) converge back onto our 4 tracks
  assert.ok(east[3].getLateralAt(2500) > 120);
  assert.ok(Math.abs(east[0].getLateralAt(2250) - getTrackLateralOffset(2250, 'spr_right')) < 0.25);
  assert.ok(Math.abs(east[1].getLateralAt(2250) - getTrackLateralOffset(2250, 'ic_right')) < 0.25);

  // Wider Utrecht Centraal track spacing & zero signals overlapping any track
  for (const yt of UTRECHT_YARD_TRACKS) {
    const sigLat = yt.getLateralAt(yt.signalAtM) + yt.signalLateralOffset;
    const clearance = getMinTrackClearanceAt(yt.signalAtM, sigLat, yt.trackNumber);
    assert.ok(
      clearance >= 2.2,
      `Utrecht track ${yt.trackNumber} signal at ${sigLat.toFixed(2)}m clears all neighbor tracks (clearance=${clearance.toFixed(2)}m)`,
    );
  }

  for (const sig of SIGNALS_FULL) {
    const bounds = getCorridorTrackBoundsAt(sig.distanceM);
    const sigLat = bounds.maxLat + 2.65;
    const clearance = getMinTrackClearanceAt(sig.distanceM, sigLat);
    assert.ok(
      clearance >= 2.5,
      `Route signal ${sig.id} at s=${sig.distanceM}m stays clear of tracks (clearance=${clearance.toFixed(2)}m)`,
    );
  }
});

test('Houten Castellum 4-to-2 switch is sharp (120m) and enforces 80 km/h for Sprinters while Intercity stays 140 km/h', () => {
  assert.equal(SWITCH_4_TO_2_END_M - SWITCH_4_TO_2_START_M, 120);
  assert.equal(getTrackCountAt(SWITCH_4_TO_2_END_M), 4);
  assert.equal(getTrackCountAt(SWITCH_4_TO_2_END_M + 10), 2);
  assert.equal(getTrackCountAt(SWITCH_2_TO_1_END_M), 1);
  assert.equal(getTrackCountAt(SWITCH_1_TO_2_TIEL_START_M), 2);

  // Sprinter merges from +2.6m into +7.0m all the way across the sharp switch
  assert.ok(Math.abs(getTrackLateralOffset(SWITCH_4_TO_2_START_M, 'spr_right') - 2.6) < 0.05);
  assert.ok(
    Math.abs(
      getTrackLateralOffset(SWITCH_4_TO_2_END_M, 'spr_right') -
        getTrackLateralOffset(SWITCH_4_TO_2_END_M, 'ic_right'),
    ) < 0.01,
  );

  // 80 km/h ATB speed limit on the switch for SLT, 140 km/h for VIRM, and 140 km/h over Spoorbrug Culemborg
  assert.equal(getSpeedLimitAt(10100, 'full', 'slt'), 80);
  assert.equal(getSpeedLimitAt(10100, 'full', 'virm'), 140);
  assert.equal(getSpeedLimitAt(17950, 'full', 'slt'), 140);
});

test('crossing a switch triggers vertical suspension bounce and metallic steel clank strictly at the frog point', () => {
  const swHouten = SWITCH_ZONES.find((z) => z.id === 'sw_htnc_40')!;
  assert.ok(swHouten, 'Houten Castellum frog zone defined');
  assert.equal(SWITCH_2_TO_1_END_M - SWITCH_2_TO_1_START_M, 150, 'Tiel Passewaaij switch tightened to 150m');
  assert.equal(SWITCH_1_TO_2_TIEL_END_M - SWITCH_1_TO_2_TIEL_START_M, 150, 'Tiel yard switch tightened to 150m');

  const sim = createInitialSimulation({
    routeMode: 'full',
    originStationId: 'houten_castellum',
    destinationStationId: 'culemborg',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
    timeOfDay: 'night',
  });
  assert.equal(sim.timeOfDay, 'night');
  assert.equal(sim.interiorLightsOn, true);

  // At switch blade entry (10035 -> ~10055m), lead bogie hasn't reached the frog yet: NO premature clank!
  sim.distanceM = 10035;
  sim.speedMs = 15;
  const prevClank = sim.switchClankSeq;
  for (let i = 0; i < 15; i++) {
    stepSimulation(
      sim,
      { dt: 0.05, throttleDelta: 0, setThrottle: 0.1, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(sim.switchClankSeq, prevClank, 'switch blade mouth does not prematurely trigger frog clank');

  // Position lead bogie just before exact rail-meeting frog point (frogM - 6.1m - 4m)
  const leadBogieOffset = getConsistLayout(sim.consist).cars[0].bogieHalfSpanM;
  sim.distanceM = swHouten.frogM - leadBogieOffset - 4;
  sim.speedMs = 14;
  let maxBounce = 0;
  for (let i = 0; i < 24; i++) {
    stepSimulation(
      sim,
      { dt: 0.05, throttleDelta: 0, setThrottle: 0.1, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
      DEFAULT_UPGRADES,
    );
    maxBounce = Math.max(maxBounce, Math.abs(sim.switchBounceOffset));
  }
  assert.ok(sim.switchClankSeq > prevClank, 'lead bogie crossing exact frog increments steel clank sequence');
  assert.ok(
    maxBounce > 0.015,
    `frog crossing excites damped vertical suspension bounce (maxBounce=${maxBounce})`,
  );
});

test('doors cannot open while moving, station stops dwell for minimum 40 seconds, and wipers/lights toggle cleanly', () => {
  assert.equal(MIN_STATION_DWELL_S, 40);
  const sim = createInitialSimulation({
    routeMode: 'initial',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  sim.distanceM = 1300; // right at Utrecht Vaartsche Rijn stop zone
  sim.speedMs = 4.5; // moving (~16 km/h)

  // Moving -> pressing doors MUST NOT open them
  stepSimulation(
    sim,
    {
      dt: 0.05,
      throttleDelta: 0,
      hornPressed: false,
      doorsTogglePressed: true,
      wipersTogglePressed: true,
      lightsTogglePressed: true,
      interiorLightsTogglePressed: true,
      emergencyBrakePressed: false,
    },
    DEFAULT_UPGRADES,
  );
  assert.equal(sim.doorsOpen, false);
  assert.equal(sim.wipersOn, true);
  assert.equal(sim.lightsOn, false);
  assert.equal(sim.interiorLightsOn, false);

  // Stop completely -> doors open and require 40s dwell before completion
  sim.speedMs = 0;
  stepSimulation(
    sim,
    { dt: 0.05, throttleDelta: 0, hornPressed: false, doorsTogglePressed: true, emergencyBrakePressed: false },
    DEFAULT_UPGRADES,
  );
  assert.equal(sim.doorsOpen, true);
  assert.ok(sim.boardingRemainingS > 39.5 && sim.boardingRemainingS <= 40);

  // Even after 20s with full throttle, train stays held in station with doors open
  for (let i = 0; i < 400; i++) {
    stepSimulation(
      sim,
      { dt: 0.05, throttleDelta: 0, setThrottle: 1, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(sim.doorsOpen, true);
  assert.equal(sim.speedMs, 0);
  assert.ok(sim.boardingRemainingS > 19.0);

  // Finish remaining ~20.1s dwell -> boarding completes, doors STAY open until player manually closes them!
  for (let i = 0; i < 405; i++) {
    stepSimulation(
      sim,
      { dt: 0.05, throttleDelta: 0, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(sim.doorsOpen, true);
  assert.equal(sim.boardingRemainingS, 0);
  assert.equal(sim.stationServed[1], true);

  // Player presses Doors [F] to close doors and advance to next stop
  stepSimulation(
    sim,
    { dt: 0.05, throttleDelta: 0, hornPressed: false, doorsTogglePressed: true, emergencyBrakePressed: false },
    DEFAULT_UPGRADES,
  );
  assert.equal(sim.doorsOpen, false);
  assert.equal(sim.nextStationIndex, 2);
});

test('island stations curve tracks around central inner platforms (lat = +-4.4m)', () => {
  const islandStations = [1300, 3300, 7800, 9700, 42600];
  for (const s of islandStations) {
    const rightOff = getTrackLateralOffset(s, 'spr_right');
    const leftOff = getTrackLateralOffset(s, 'spr_left');
    assert.ok(Math.abs(rightOff - 4.4) < 0.05, `spr_right curves around island platform at ${s}m (got ${rightOff})`);
    assert.ok(Math.abs(leftOff + 4.4) < 0.05, `spr_left curves around island platform at ${s}m (got ${leftOff})`);
  }
  assert.ok(Math.abs(getTrackLateralOffset(30000, 'ic_right') - 4.4) < 0.05);
  assert.ok(Math.abs(getTrackLateralOffset(30000, 'ic_left') + 4.4) < 0.05);
  assert.ok(Math.abs(getTrackLateralOffset(41250, 'single')) < 0.01);
  assert.ok(SWITCH_2_TO_1_START_M < SWITCH_2_TO_1_END_M);
  assert.ok(SWITCH_1_TO_2_TIEL_START_M < SWITCH_1_TO_2_TIEL_END_M);
});

test('city building zones strictly match Utrecht C-Lunetten, Houten-Castellum, early Culemborg, Geldermalsen, and Passewaaij-Tiel', () => {
  assert.equal(isBuildingZoneAt(500), true);
  assert.equal(isBuildingZoneAt(2400), true);
  assert.equal(isBuildingZoneAt(8800), true);
  assert.equal(isBuildingZoneAt(18500), true);
  assert.equal(isBuildingZoneAt(20700), true);
  assert.equal(isBuildingZoneAt(30000), true);
  assert.equal(isBuildingZoneAt(41200), true);

  assert.equal(isBuildingZoneAt(5500), false);
  assert.equal(isBuildingZoneAt(15000), false);
  assert.equal(isBuildingZoneAt(25000), false);
  assert.equal(isBuildingZoneAt(35000), false);
});

test('track spline LUT returns ground-level Utrecht C & Lunetten, elevated Vaartsche/A27, Houten viaduct, Castellum dike, and Culemborg spoordijk', () => {
  const p0 = getTrackPoseAt(0);
  const pOverpass = getTrackPoseAt(2350);
  const pA27 = getTrackPoseAt(2760);
  const pLunetten = getTrackPoseAt(3300);
  const pHouten = getTrackPoseAt(7800);
  const pCastellum = getTrackPoseAt(9700);
  const pBridge = getTrackPoseAt(17950);
  const pCulSt = getTrackPoseAt(20700);
  const pCul300 = getTrackPoseAt(21000);
  const pEnd = getTrackPoseAt(42600);

  const len0 = Math.hypot(p0.tx, p0.ty, p0.tz);
  assert.ok(Math.abs(len0 - 1) < 1e-4);
  assert.ok(Math.abs(p0.y) < 0.05, `Utrecht Centraal rests on ground level (y=${p0.y})`);
  assert.ok(pOverpass.y > 5.0, `Vaartsche Rijn-Lunetten viaduct crosses local road (y=${pOverpass.y})`);
  assert.ok(pA27.y > 4.5, `Viaduct crosses above A27 motorway at 2760m (y=${pA27.y})`);
  assert.ok(Math.abs(pLunetten.y) < 0.05, `Utrecht Lunetten rests on ground level (y=${pLunetten.y})`);
  assert.ok(pHouten.y > 5.0, `Houten station sits on viaduct (y=${pHouten.y})`);
  assert.ok(pCastellum.y > 5.0, `Houten Castellum station sits on spoordijk (y=${pCastellum.y})`);
  assert.ok(pBridge.y > 9.5, `Spoorbrug Culemborg elevated (y=${pBridge.y})`);
  assert.ok(pCulSt.y > 9.5, `Culemborg station sits atop spoordijk (y=${pCulSt.y})`);
  assert.ok(pCul300.y > 9.5, `Spoordijk continues 300m past Culemborg station (y=${pCul300.y})`);
  assert.ok(Math.abs(pEnd.y) < 0.5);
});

test('train physics, storm wheel slip, AHOB crossings, boarding, and upgrades behave accurately', () => {
  assert.ok(getWeatherAdhesion('storm') < getWeatherAdhesion('clear'));
  const sim = createInitialSimulation({
    routeMode: 'initial',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'storm',
  });
  stepSimulation(
    sim,
    { dt: 0.05, throttleDelta: 0, setThrottle: 1, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
    { ...DEFAULT_UPGRADES, tractionLevel: 5 },
  );
  assert.equal(sim.wheelSlip, true);

  const crossings = getCrossingsForRoute('initial');
  assert.ok(crossings.length >= 3);
  const first = crossings[0];
  assert.equal(computeCrossingStates(first.distanceM - 250, 25, 'initial', {}, 1)[0].isClosed, true);
  assert.equal(computeCrossingStates(first.distanceM + 200, 25, 'initial', {}, 1)[0].isClosed, false);

  assert.equal(evaluateStopPrecision(2.1).rating, 'Bullseye');
  const virm = getTrainSpec('virm', 'virm_flow');
  const baseStats = getUpgradedTrainStats(virm, DEFAULT_UPGRADES);
  const maxStats = getUpgradedTrainStats(virm, { ...DEFAULT_UPGRADES, tractionLevel: 5, topSpeedLevel: 5 });
  assert.ok(maxStats.powerW > baseStats.powerW * 1.5);
});

test('role-based curve yaw sign (-yaw) aligns Three.js local -Z forward with spline tangent', () => {
  const sltRole = getPlayerTrackRole('slt', 1);
  const virmRole = getPlayerTrackRole('virm', 1);
  for (const role of [sltRole, virmRole] as const) {
    for (const s of [0, 1300, 3300, 7800, 10160, 17950, 30000, 41250]) {
      const p = getTrackPoseForRole(s, role);
      const ry = -p.yaw;
      const fx = -Math.sin(ry) * Math.cos(p.pitch);
      const fy = Math.sin(p.pitch);
      const fz = -Math.cos(ry) * Math.cos(p.pitch);
      const dot = fx * p.tx + fy * p.ty + fz * p.tz;
      assert.ok(dot > 0.999, `local -Z aligns with tangent for ${role} at s=${s}m (dot=${dot})`);
    }
  }
});

test('Spoorbrug Houten and Spoorbrug Culemborg elevations, gentle Betuwe curve, and elongated platforms', () => {
  const pHoutenBridge = getTrackPoseAt(12100);
  const pCulemborgBridge = getTrackPoseAt(17950);
  assert.ok(pHoutenBridge.y > 7.5, `Spoorbrug Houten deck elevated over canal (y=${pHoutenBridge.y})`);
  assert.ok(pCulemborgBridge.y > 9.5, `Spoorbrug Culemborg deck elevated over Lek (y=${pCulemborgBridge.y})`);

  // Gentle Betuwe sweep after Geldermalsen (~1.12 rad left) + Tiel turn (~0.62 rad left) without harsh curvature
  let maxCurvature = 0;
  for (let s = 0; s <= 42600; s += 50) {
    maxCurvature = Math.max(maxCurvature, Math.abs(getTrackPoseAt(s).curvature));
  }
  assert.ok(maxCurvature < 0.0012, `corridor curves remain wide and gentle (maxCurvature=${maxCurvature})`);

  // All 9 platforms are long enough for full 16-car (~281m) coupled SLT consists (>= 320m)
  for (const st of STATIONS_FULL) {
    assert.ok(st.platformLengthM >= 320, `${st.name} platform >= 320m (got ${st.platformLengthM})`);
  }
  assert.equal(STATIONS_FULL[0].platformLengthM, 420);
});

test('corridor signals sit at every platform end and ~1000m intervals, cascade red -> orange -> orange_6, and protect single track', () => {
  // Dedicated platform exit/entry signals at every station + ~1000m automatic blocks
  assert.ok(SIGNALS_FULL.length >= 45, `expected dense corridor signals (got ${SIGNALS_FULL.length})`);
  for (const st of STATIONS_FULL) {
    if (st.id !== 'tiel' && st.id !== 's_hertogenbosch') {
      assert.ok(
        SIGNALS_FULL.some((s) => s.id === `sig_plat_${st.id}_s`),
        `missing southbound platform exit signal at ${st.name}`,
      );
    }
    if (st.id !== 'utrecht_centraal') {
      assert.ok(
        SIGNALS_FULL.some((s) => s.id === `sig_plat_${st.id}_n`),
        `missing northbound platform exit signal at ${st.name}`,
      );
    }
  }
  for (let i = 1; i < SIGNALS_FULL.length; i++) {
    const gap = SIGNALS_FULL[i].distanceM - SIGNALS_FULL[i - 1].distanceM;
    assert.ok(gap <= 1200, `signal spacing <= 1200m at ${SIGNALS_FULL[i].id} (gap=${gap}m)`);
  }

  // Place a train in the block past sig_blk_1 (between Houten Lunetten and Houten) and verify red -> orange -> orange_6 cascade
  const sorted = [...SIGNALS_FULL].sort((a, b) => a.distanceM - b.distanceM);
  const targetIdx = sorted.findIndex((s) => s.distanceM > 14000);
  const sigRed = sorted[targetIdx];
  const sigOrange = sorted[targetIdx - 1];
  const sigOrange6 = sorted[targetIdx - 2];
  const sigGreen = sorted[targetIdx - 3];

  const aspects = computeSignalAspects(
    SIGNALS_FULL,
    [{ distanceM: sigRed.distanceM + 250, direction: 1, role: 'ic_right' }],
    1,
  );
  assert.equal(aspects[sigRed.id], 'red');
  assert.equal(aspects[sigOrange.id], 'orange');
  assert.equal(aspects[sigOrange6.id], 'orange_6');
  assert.equal(aspects[sigGreen.id], 'green');

  // Northbound train inside Tiel single-track bottleneck turns southbound entry signal at Tiel Passewaaij RED
  const singleAspects = computeSignalAspects(
    SIGNALS_FULL,
    [{ distanceM: 41200, direction: -1, role: 'ic_left' }],
    1,
  );
  assert.equal(singleAspects.sig_plat_tiel_passewaaij_s, 'red');
});

test('AI passenger & freight trains obey signals, hold behind player, and ATB enforces orange_6=60, orange=40, and red stop', () => {
  const aiList = createInitialAiTraffic(0, 'spr_right');
  const leadSouthAi = aiList.find((a) => a.id === 'ai_south_ahead')!;
  const freightSouth = aiList.find((a) => a.id === 'ai_freight_south')!;
  const freightNorth = aiList.find((a) => a.id === 'ai_freight_north')!;
  assert.ok(leadSouthAi);
  assert.equal(freightSouth?.kind, 'freight');
  assert.equal(freightNorth?.kind, 'freight');

  // Freight trains advance along corridor and never open passenger doors
  const initFreightDist = freightSouth.distanceM;
  for (let i = 0; i < 60; i++) {
    const occ = [
      { distanceM: 0, direction: 1 as const, role: 'spr_right' as const },
      ...aiList.map((a) => ({ distanceM: a.distanceM, direction: a.direction, role: a.role })),
    ];
    stepAiTraffic(
      aiList,
      0.05,
      0,
      1,
      'spr_right',
      computeSignalAspects(SIGNALS_FULL, occ, 1),
      computeSignalAspects(SIGNALS_FULL, occ, -1),
    );
  }
  assert.ok(freightSouth.distanceM > initFreightDist + 20, 'southbound freight train advances along corridor');
  assert.equal(freightSouth.doorsOpen, false);

  // Place player stationary at 12000m and AI behind player at 11620m on shared right track
  const playerDistM = 12000;
  leadSouthAi.distanceM = 11620;
  leadSouthAi.speedMs = 30;
  leadSouthAi.servedStopIds = {
    utrecht_vaartsche_rijn: true,
    utrecht_lunetten: true,
    houten: true,
    houten_castellum: true,
  };

  for (let i = 0; i < 600; i++) {
    const occ = [
      { distanceM: playerDistM, direction: 1 as const, role: 'spr_right' as const },
      ...aiList.map((a) => ({ distanceM: a.distanceM, direction: a.direction, role: a.role })),
    ];
    const sigSouth = computeSignalAspects(SIGNALS_FULL, occ, 1);
    const sigNorth = computeSignalAspects(SIGNALS_FULL, occ, -1);
    stepAiTraffic(aiList, 0.05, playerDistM, 1, 'spr_right', sigSouth, sigNorth);
  }

  const finalGap = playerDistM - leadSouthAi.distanceM;
  assert.ok(
    finalGap >= 145,
    `AI train stopped safely behind player without clipping (gap=${finalGap.toFixed(1)}m)`,
  );
  assert.ok(leadSouthAi.speedMs < 0.5, `AI train came to a full stop (speed=${leadSouthAi.speedMs})`);

  // Post-pass ATB rule: approaching orange_6 / orange ahead does NOT lower ATB yet
  const simApproach = createInitialSimulation({
    routeMode: 'full',
    originStationId: 'culemborg',
    destinationStationId: 'tiel',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  simApproach.distanceM = 15000;
  simApproach.speedMs = 110 / 3.6;
  for (let i = 0; i < 42; i++) {
    stepSimulation(
      simApproach,
      {
        dt: 0.05,
        throttleDelta: 0,
        setThrottle: 0,
        hornPressed: false,
        doorsTogglePressed: false,
        emergencyBrakePressed: false,
        nextSignalAspect: 'orange',
        nextSignalDistAheadM: 320,
        passedSignalAspect: 'green',
      },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(simApproach.atbIntervening, false, 'approaching orange signal keeps 140 km/h limit until signal is passed');

  // ATB orange_6 AFTER passing signal -> 60 km/h enforcement (running 72 km/h without braking >= 30% trips ATB)
  const simOrange6 = createInitialSimulation({
    routeMode: 'full',
    originStationId: 'culemborg',
    destinationStationId: 'tiel',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  simOrange6.distanceM = 15000;
  simOrange6.speedMs = 72 / 3.6;
  for (let i = 0; i < 42; i++) {
    stepSimulation(
      simOrange6,
      {
        dt: 0.05,
        throttleDelta: 0,
        setThrottle: 0,
        hornPressed: false,
        doorsTogglePressed: false,
        emergencyBrakePressed: false,
        passedSignalAspect: 'orange_6',
      },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(simOrange6.atbIntervening, true, 'passed orange_6 (>65 km/h) triggers ATB intervention');
  assert.equal(simOrange6.emergencyBrake, true);

  // ATB orange AFTER passing signal -> 40 km/h enforcement (running 50 km/h without braking trips ATB)
  const simOrange = createInitialSimulation({
    routeMode: 'full',
    originStationId: 'culemborg',
    destinationStationId: 'tiel',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  simOrange.distanceM = 15000;
  simOrange.speedMs = 52 / 3.6;
  for (let i = 0; i < 42; i++) {
    stepSimulation(
      simOrange,
      {
        dt: 0.05,
        throttleDelta: 0,
        setThrottle: 0,
        hornPressed: false,
        doorsTogglePressed: false,
        emergencyBrakePressed: false,
        passedSignalAspect: 'orange',
      },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(simOrange.atbIntervening, true, 'passed orange (>45 km/h) triggers ATB intervention');
  assert.equal(simOrange.emergencyBrake, true);

  // Player ATB red-signal stop protection
  const playerSim = createInitialSimulation({
    routeMode: 'full',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  playerSim.speedMs = 20;
  stepSimulation(
    playerSim,
    {
      dt: 0.05,
      throttleDelta: 0,
      setThrottle: 1,
      hornPressed: false,
      doorsTogglePressed: false,
      emergencyBrakePressed: false,
      nextSignalAspect: 'red',
      nextSignalDistAheadM: 32,
    },
    DEFAULT_UPGRADES,
  );
  assert.equal(playerSim.atbIntervening, true);
  assert.equal(playerSim.emergencyBrake, true);
});

test('road cars drive smoothly in opposing lanes, wrap off-horizon, stop behind closed crossings without overlapping, and resume on green', () => {
  // 1. Open road advances opposing lanes & wraps cleanly at halfLengthM
  const openTrack = createRoadCarTrack({
    id: 'par_test',
    halfLengthM: 120,
    laneOffsetM: 2.2,
    crossingId: null,
    carCount: 8,
    seed: 77,
  });
  const initPos = openTrack.cars.map((c) => c.posM);
  for (let i = 0; i < 120; i++) {
    stepRoadTrafficTrack(openTrack, 0.05, 0);
  }
  let wrappedAtLeastOnce = false;
  for (let i = 0; i < openTrack.cars.length; i++) {
    assert.ok(Math.abs(openTrack.cars[i].posM - initPos[i]) > 1.0, 'open road car moved');
    assert.ok(openTrack.cars[i].posM <= 120 && openTrack.cars[i].posM >= -120, 'car stayed within bounds');
    if (openTrack.cars[i].lane === 1 && openTrack.cars[i].posM < initPos[i]) wrappedAtLeastOnce = true;
  }
  assert.ok(wrappedAtLeastOnce, 'car wrapped cleanly back onto the far incoming road end');

  // 2. Closed AHOB crossing stops approaching cars strictly outside stopOffsetM & queues without overlap
  const crTrack = createRoadCarTrack({
    id: 'cr_test',
    halfLengthM: 300,
    laneOffsetM: 2.25,
    crossingId: 'cr_laagraven',
    stopOffsetM: 10.6,
    carCount: 10,
    seed: 1200,
  });
  // Place a 3-car platoon approaching in lane +1 and 2 cars in lane -1
  crTrack.cars = [
    { lane: 1, posM: -28, speedMs: 14, maxSpeedMs: 15, colorIndex: 0, isVan: false },
    { lane: 1, posM: -42, speedMs: 14, maxSpeedMs: 15, colorIndex: 1, isVan: false },
    { lane: 1, posM: -56, speedMs: 14, maxSpeedMs: 16, colorIndex: 2, isVan: true },
    { lane: -1, posM: 32, speedMs: 14, maxSpeedMs: 15, colorIndex: 3, isVan: false },
    { lane: -1, posM: 48, speedMs: 14, maxSpeedMs: 15, colorIndex: 4, isVan: false },
  ];

  for (let i = 0; i < 200; i++) {
    stepRoadTrafficTrack(crTrack, 0.05, 1);
  }

  const stopLineAbs = crTrack.stopOffsetM + 2.4;
  const plusCars = crTrack.cars.filter((c) => c.lane === 1).sort((a, b) => b.posM - a.posM);
  const minusCars = crTrack.cars.filter((c) => c.lane === -1).sort((a, b) => a.posM - b.posM);

  assert.ok(plusCars[0].posM <= -stopLineAbs + 0.05, `lead +1 car stopped outside barrier (${plusCars[0].posM})`);
  assert.ok(minusCars[0].posM >= stopLineAbs - 0.05, `lead -1 car stopped outside barrier (${minusCars[0].posM})`);
  for (const c of crTrack.cars) {
    assert.ok(c.speedMs < 0.05, `queued car came to full stop (speed=${c.speedMs})`);
  }
  assert.ok(plusCars[0].posM - plusCars[1].posM >= 7.0, 'queued lane +1 cars maintain safe center gap');
  assert.ok(plusCars[1].posM - plusCars[2].posM >= 7.0, 'third queued lane +1 car maintains safe center gap');
  assert.ok(minusCars[1].posM - minusCars[0].posM >= 7.0, 'queued lane -1 cars maintain safe center gap');

  // 3. Once crossing reopens, queued cars accelerate and cross past x=0
  for (let i = 0; i < 160; i++) {
    stepRoadTrafficTrack(crTrack, 0.05, 0);
  }
  assert.ok(plusCars[0].posM > 15, `lead +1 car resumed across tracks (${plusCars[0].posM})`);
  assert.ok(minusCars[0].posM < -15, `lead -1 car resumed across tracks (${minusCars[0].posM})`);
});

test('flexible platform stop zone allows stopping anywhere along platform without overshooting and opens platform-side doors', () => {
  const vaartsche = STATIONS_FULL.find((s) => s.id === 'utrecht_vaartsche_rijn')!;
  const culemborg = STATIONS_FULL.find((s) => s.id === 'culemborg')!;
  const utrecht = STATIONS_FULL.find((s) => s.id === 'utrecht_centraal')!;

  // Early, middle, and late positions along Vaartsche Rijn (320m platform) are valid; past end is invalid
  assert.equal(isInPlatformStopZone(1300 - 110, vaartsche, 1), true);
  assert.equal(isInPlatformStopZone(1300, vaartsche, 1), true);
  assert.equal(isInPlatformStopZone(1300 + 110, vaartsche, 1), true);
  assert.equal(isInPlatformStopZone(1300 + 168, vaartsche, 1), false);

  // Door sides match physical platform placement in both travel directions
  assert.equal(getPlatformDoorSide(vaartsche, 'slt', 1), 'left');
  assert.equal(getPlatformDoorSide(vaartsche, 'slt', -1), 'left');
  assert.equal(getPlatformDoorSide(utrecht, 'slt', 1), 'right');
  assert.equal(getPlatformDoorSide(utrecht, 'slt', -1), 'right');
  assert.equal(getPlatformDoorSide(culemborg, 'slt', 1), 'right');
  assert.equal(getPlatformDoorSide(culemborg, 'slt', -1), 'right');
});

test('ATB overspeed > +5 km/h allows 2s to apply >=30% brake to avoid emergency brake, otherwise intervenes', () => {
  // 1. Applying >=30% brake within 2s prevents ATB emergency brake
  const simSaved = createInitialSimulation({
    routeMode: 'full',
    originStationId: 'houten',
    destinationStationId: 'culemborg',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  simSaved.distanceM = 10050; // 80 km/h SLT switch zone
  simSaved.speedMs = 90 / 3.6; // 90 km/h (> 80 + 5)

  // Coast for 1.0s (below 2s threshold)
  for (let i = 0; i < 20; i++) {
    stepSimulation(
      simSaved,
      { dt: 0.05, throttleDelta: 0, setThrottle: 0, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(simSaved.atbIntervening, false);
  assert.equal(simSaved.emergencyBrake, false);

  // Apply 35% brake (-0.35) for 1.5s -> still no emergency brake
  for (let i = 0; i < 30; i++) {
    stepSimulation(
      simSaved,
      { dt: 0.05, throttleDelta: 0, setThrottle: -0.35, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(simSaved.atbIntervening, false);
  assert.equal(simSaved.emergencyBrake, false);

  // 2. Failing to apply >=30% brake for 2.0s triggers ATB emergency brake
  const simTripped = createInitialSimulation({
    routeMode: 'full',
    originStationId: 'houten',
    destinationStationId: 'culemborg',
    trainModel: 'slt',
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  simTripped.distanceM = 10050;
  simTripped.speedMs = 94 / 3.6;

  for (let i = 0; i < 42; i++) {
    stepSimulation(
      simTripped,
      { dt: 0.05, throttleDelta: 0, setThrottle: -0.1, hornPressed: false, doorsTogglePressed: false, emergencyBrakePressed: false },
      DEFAULT_UPGRADES,
    );
  }
  assert.equal(simTripped.atbIntervening, true);
  assert.equal(simTripped.emergencyBrake, true);
  assert.equal(simTripped.throttle, -1);
});

test('Trein Samensteller supports SLT-4 & SLT-6, enforces max 16 bakken, couples units nose-to-nose, and fits all 9 platforms', () => {
  assert.equal(MAX_CONSIST_CARS, 16);

  const layout4 = getConsistLayout(['slt4']);
  const layout6 = getConsistLayout(['slt6']);
  const layout10 = getConsistLayout(['slt6', 'slt4']);
  const layout16 = getConsistLayout(['slt6', 'slt6', 'slt4']);

  assert.equal(layout4.totalCars, 4);
  assert.equal(layout6.totalCars, 6);
  assert.equal(layout10.totalCars, 10);
  assert.equal(layout16.totalCars, 16);

  // Max 16 bakken enforcement
  assert.equal(canAddConsistUnit(['slt6', 'slt6'], 'slt4'), true);
  assert.equal(canAddConsistUnit(['slt6', 'slt6'], 'slt6'), false);
  assert.equal(canAddConsistUnit(['slt6', 'slt6', 'slt4'], 'slt4'), false);
  assert.equal(getConsistTotalCars(normalizeConsist(['slt6', 'slt6', 'slt6'])), 12);

  // Coupled units join nose-to-nose ('coupler') while internal cars share ribbed gangways ('gangway')
  assert.equal(layout10.cars[0].connectionToPrev, 'none');
  assert.equal(layout10.cars[1].connectionToPrev, 'gangway');
  assert.equal(layout10.cars[5].isUnitRearCab, true);
  assert.equal(layout10.cars[6].isUnitFrontCab, true);
  assert.equal(layout10.cars[6].connectionToPrev, 'coupler');
  assert.equal(layout10.cars[1].hasPantograph, true);
  assert.equal(layout10.cars[7].hasPantograph, true);

  // Spec power & capacity scale proportionally with coupled units
  const spec4 = getTrainSpec('slt', 'slt_sprinter', ['slt4']);
  const spec16 = getTrainSpec('slt', 'slt_sprinter', ['slt6', 'slt6', 'slt4']);
  assert.ok(spec16.totalLengthM > 275 && spec16.totalLengthM < 285);
  assert.ok(spec16.basePowerKw > spec4.basePowerKw * 3.5);
  assert.equal(spec16.passengerCapacity, 320 + 320 + 210);

  // Every station platform length exceeds full 16-car consist length with safety margin
  for (const st of STATIONS_FULL) {
    assert.ok(
      st.platformLengthM >= spec16.totalLengthM + 25,
      `${st.name} (${st.platformLengthM}m) fits 16-car consist (${spec16.totalLengthM.toFixed(1)}m)`,
    );
  }

  // Starting a 16-car train at intermediate station keeps entire train inside platform bounds!
  const sim16 = createInitialSimulation({
    routeMode: 'full',
    originStationId: 'houten_castellum',
    destinationStationId: 'tiel',
    trainModel: 'slt',
    consist: ['slt6', 'slt6', 'slt4'],
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  const castellum = STATIONS_FULL.find((s) => s.id === 'houten_castellum')!;
  const halfP = castellum.platformLengthM * 0.5;
  const nosePos = sim16.distanceM + layout16.leadCarLengthM * 0.5;
  const tailPos = sim16.distanceM - (layout16.totalLengthM - layout16.leadCarLengthM * 0.5);
  assert.ok(nosePos <= castellum.distanceM + halfP, `16-car nose stays inside Castellum platform (${nosePos})`);
  assert.ok(tailPos >= castellum.distanceM - halfP, `16-car tail stays inside Castellum platform (${tailPos})`);
});

test('collectBogieSwitchCrossings fires per bogie and computeSharpTrackIntensity spikes at sharp switches & tight curves', () => {
  const layout6 = getConsistLayout(['slt6']);
  const offsets = layout6.cars.map((c) => c.offsetM);
  const halfSpans = layout6.cars.map((c) => c.bogieHalfSpanM);
  const swHouten = SWITCH_ZONES.find((z) => z.id === 'sw_htnc_40')!;

  // Drive a full 6-car train across Houten Castellum's frog point -> should record all 12 bogie hits (2 per car)
  const hitsSeen = new Set<string>();
  for (let d = swHouten.frogM - 20; d < swHouten.frogM + 125; d += 1.2) {
    const hits = collectBogieSwitchCrossings(d, d + 1.2, 1, offsets, halfSpans);
    for (const h of hits) {
      hitsSeen.add(`${h.switchId}:${h.carIndex}:${h.bogieIndex}`);
    }
  }
  assert.equal(hitsSeen.size, 12, 'every bogie of all 6 cars triggers per-wheel switch crossing once');

  // Sharp track intensity peaks (1.0) on Houten Castellum switch and stays 0 on straight open track
  const onHoutenSwitch = computeSharpTrackIntensity(10100, 1, offsets, 'spr_right');
  const onStraightOpen = computeSharpTrackIntensity(6000, 1, offsets, 'spr_right');
  assert.equal(onHoutenSwitch, 1.0);
  assert.equal(onStraightOpen, 0);

  // Every 4-track signal portal gantry leg stays >= 2.5m clear of all running tracks
  for (const sig of SIGNALS_FULL) {
    if (getTrackCountAt(sig.distanceM) !== 4 || sig.distanceM <= 220) continue;
    const bounds = getCorridorTrackBoundsAt(sig.distanceM);
    const leftClearance = getMinTrackClearanceAt(sig.distanceM, bounds.minLat - 2.65);
    const rightClearance = getMinTrackClearanceAt(sig.distanceM, bounds.maxLat + 2.65);
    assert.ok(leftClearance >= 2.5, `4-track portal left leg clears tracks at s=${sig.distanceM}m`);
    assert.ok(rightClearance >= 2.5, `4-track portal right leg clears tracks at s=${sig.distanceM}m`);
  }
});

test('Sprinter on inner track turns ONLY spr_right signals red while ic_right overtaking track stays green between Utrecht and Houten Castellum', () => {
  const sprPassDistM = 3650; // entire 90m Sprinter past sig_plat_utrecht_lunetten_s (3488m)
  const sprOcc = [{ distanceM: sprPassDistM, direction: 1 as const, role: 'spr_right' as const }];

  const sprSignals = computeSignalAspects(SIGNALS_FULL, sprOcc, 1, 'spr_right');
  const icSignals = computeSignalAspects(SIGNALS_FULL, sprOcc, 1, 'ic_right');

  // Sprinter track turns red behind the Sprinter (and cascades orange / orange_6 behind it)
  assert.equal(sprSignals.sig_plat_utrecht_lunetten_s, 'red');
  assert.equal(sprSignals.sig_plat_utrecht_lunetten_n, 'orange');

  // Intercity overtaking track stays GREEN across all 4-track signals so IC/freight trains can overtake!
  assert.equal(icSignals.sig_plat_utrecht_lunetten_s, 'green');
  assert.equal(icSignals.sig_plat_utrecht_lunetten_n, 'green');
  assert.equal(icSignals.sig_plat_utrecht_vaartsche_rijn_s, 'green');

  // Vice-versa: freight/IC at 3550m on ic_right leaves spr_right signals GREEN
  const icOcc = [{ distanceM: sprPassDistM, direction: 1 as const, role: 'ic_right' as const }];
  assert.equal(
    computeSignalAspects(SIGNALS_FULL, icOcc, 1, 'spr_right').sig_plat_utrecht_lunetten_s,
    'green',
  );
  assert.equal(
    computeSignalAspects(SIGNALS_FULL, icOcc, 1, 'ic_right').sig_plat_utrecht_lunetten_s,
    'red',
  );

  // Merge safety: once inside Houten Castellum 4->2 switch block (>9888m), both merging tracks protect the junction
  const mergeOcc = [{ distanceM: 10080, direction: 1 as const, role: 'spr_right' as const }];
  assert.equal(
    computeSignalAspects(SIGNALS_FULL, mergeOcc, 1, 'spr_right').sig_plat_houten_castellum_s,
    'red',
  );
  assert.equal(
    computeSignalAspects(SIGNALS_FULL, mergeOcc, 1, 'ic_right').sig_plat_houten_castellum_s,
    'red',
  );
});

test('Scenario 1 couples at Culemborg, transfers driver to front cab, crosses to left track over bridge & Castellum, and rejoins right track', () => {
  // 1. Initial Scenario 1 state starts at Tiel -> Utrecht C with delayed SLT-4 at Culemborg
  const sim = createInitialSimulation({
    routeMode: 'full',
    scenarioId: 'scenario_1',
    originStationId: 'utrecht_centraal',
    destinationStationId: 'houten_castellum',
    trainModel: 'slt',
    consist: ['slt6', 'slt6', 'slt4'], // 16 cars requested -> capped to 12 so +4 at Culemborg <= 16
    livery: 'slt_sprinter',
    weather: 'clear',
  });
  assert.equal(sim.scenarioId, 'scenario_1');
  assert.equal(sim.originStationId, 'tiel');
  assert.equal(sim.destinationStationId, 'utrecht_centraal');
  assert.equal(sim.direction, -1);
  assert.equal(getConsistTotalCars(sim.consist), 12);
  assert.equal(sim.scenarioCoupled, false);

  const aiList = createInitialAiTraffic(sim.distanceM, 'single', 'scenario_1');
  const targetAi = aiList.find((a) => a.isScenarioCouplingTarget);
  assert.ok(targetAi, 'Scenario 1 spawns stranded SLT-4 at Culemborg');
  assert.equal(targetAi.distanceM, SCENARIO_1_DELAYED_TRAIN_S);

  // 2. Approach rear of delayed SLT-4 (at 20595m, 69.8m long -> rear bumper around 20655.5m) with slt4 (lead car half 9.3m -> nose at s - 9.3)
  sim.consist = ['slt4'];
  sim.distanceM = 20668; // gap ~3.2m
  sim.speedMs = 2.0;
  const gap = computeScenarioCouplerGapM(sim.distanceM, sim.consist, SCENARIO_1_DELAYED_TRAIN_S, ['slt4']);
  assert.ok(gap > 0 && gap < 6, `gap inside coupling envelope (${gap.toFixed(2)}m)`);
  assert.equal(canTriggerScenarioCoupling(sim), true);

  stepSimulation(
    sim,
    {
      dt: 0.05,
      throttleDelta: 0,
      hornPressed: false,
      doorsTogglePressed: false,
      emergencyBrakePressed: false,
      couplingPressed: true,
    },
    DEFAULT_UPGRADES,
  );
  assert.equal(sim.scenarioCoupled, true);
  assert.equal(sim.consist.length, 2);
  assert.equal(getConsistTotalCars(sim.consist), 8);
  // Driver automatically moved to lead cab at SCENARIO_1_DELAYED_TRAIN_S!
  assert.equal(sim.distanceM, SCENARIO_1_DELAYED_TRAIN_S);
  assert.equal(sim.speedMs, 0);

  // 3. Track routing across Culemborg crossover -> Left track (ic_right) -> Bridge -> Castellum (spr_right) -> Rejoin -> spr_left
  assert.equal(getActiveTrackRole('slt', -1, 20450, 'scenario_1'), 'ic_left');
  assert.equal(getActiveTrackRole('slt', -1, 18000, 'scenario_1'), 'ic_right'); // Spoorbrug Culemborg left track!
  assert.equal(getActiveTrackRole('slt', -1, 9700, 'scenario_1'), 'spr_right'); // Houten Castellum left track!
  assert.equal(getActiveTrackRole('slt', -1, 8800, 'scenario_1'), 'spr_left'); // Back on right track!

  const latStart = getActiveTrackLateralOffset(SWITCH_CUL_CROSS_END_M + 10, 'slt', -1, 'scenario_1');
  const latBridge = getActiveTrackLateralOffset(18000, 'slt', -1, 'scenario_1');
  const latRejoined = getActiveTrackLateralOffset(SWITCH_CASTELLUM_REJOIN_START_M - 10, 'slt', -1, 'scenario_1');
  assert.ok(latStart < 0, 'before Culemborg crossover is on ic_left');
  assert.ok(latBridge > 0, 'across Spoorbrug Culemborg is on ic_right (left track northbound)');
  assert.ok(latRejoined < 0, 'after Houten Castellum rejoin is back on spr_left');

  // Speed limit on both crossovers is 80 km/h
  assert.equal(getSpeedLimitAt(20280, 'full', 'slt', 42600, 0, 'scenario_1'), 80);
  assert.equal(getSpeedLimitAt(9300, 'full', 'slt', 42600, 0, 'scenario_1'), 80);

  // At Houten Castellum on spr_right heading north (-1), platform sits to the RIGHT side -> doors open RIGHT!
  const castellum = STATIONS_FULL.find((s) => s.id === 'houten_castellum')!;
  assert.equal(getPlatformDoorSide(castellum, 'slt', -1, 'spr_right'), 'right');
});

test('700m freight train occupies multiple signal blocks cleanly and computePassedSignalAspect updates only post-signal', () => {
  assert.ok(FREIGHT_TRAIN_LENGTH_M >= 690 && FREIGHT_TRAIN_LENGTH_M <= 710);
  const ai = createInitialAiTraffic(42600, 'ic_left');
  const freight = ai.find((a) => a.kind === 'freight');
  assert.ok(freight && (freight.lengthM ?? 0) >= 690);

  // Pick two consecutive southbound signals ~1000m apart between Houten Castellum and Culemborg (13000..16500m)
  const midSignals = SIGNALS_FULL.filter((s) => s.distanceM >= 13000 && s.distanceM <= 16500).sort(
    (a, b) => a.distanceM - b.distanceM,
  );
  assert.ok(midSignals.length >= 2);
  const sPrev = midSignals[0];
  const sCurr = midSignals[1];
  // Place freight nose past sCurr while 696m tail stretches behind sCurr inside sPrev's block
  const freightNose = sCurr.distanceM + 200;
  const freightOcc = [{ distanceM: freightNose, direction: 1 as const, role: 'ic_right' as const, lengthM: 696 }];
  const southMap = computeSignalAspects(SIGNALS_FULL, freightOcc, 1, 'ic_right');
  assert.equal(southMap[sCurr.id], 'red', 'signal near freight nose/body is red');
  assert.equal(southMap[sPrev.id], 'red', 'upstream signal covering 700m freight tail is also red');

  // Approaching an orange_6 signal vs having passed it
  const northOcc = [{ distanceM: 12100, direction: -1 as const, role: 'ic_left' as const, lengthM: 696 }];
  const northSigMap = computeSignalAspects(SIGNALS_FULL, northOcc, -1, 'ic_left');
  const restrictedSig = SIGNALS_FULL.filter(
    (s) => s.distanceM > 12500 && s.distanceM < 17500 && northSigMap[s.id] !== 'green',
  ).sort((a, b) => b.distanceM - a.distanceM)[0];
  assert.ok(restrictedSig, 'freight creates non-green upstream signal');
  const aspBefore = computePassedSignalAspect(SIGNALS_FULL, northOcc, restrictedSig.distanceM + 60, -1, 'ic_left');
  const aspAfter = computePassedSignalAspect(SIGNALS_FULL, northOcc, restrictedSig.distanceM - 25, -1, 'ic_left');
  assert.notEqual(aspAfter, 'green');
  assert.equal(aspAfter, northSigMap[restrictedSig.id]);
  assert.notEqual(aspBefore, 'red');
});

test("Uitbreiding 1: Geldermalsen -> Zaltbommel -> 's-Hertogenbosch (53.2 km) branch, stations, elevations, and crossings", () => {
  assert.equal(DEN_BOSCH_END_M, 53200);
  assert.equal(getBranchForRoute('utrecht_centraal', 's_hertogenbosch', 'slt'), 'den_bosch');
  assert.equal(getBranchForRoute('utrecht_centraal', 'tiel', 'slt'), 'tiel');
  assert.equal(getBranchForRoute('utrecht_centraal', 'tiel', 'virm'), 'den_bosch');

  const sltToDb = getStationsForSegment('utrecht_centraal', 's_hertogenbosch', 'slt');
  assert.equal(sltToDb.direction, 1);
  assert.deepEqual(
    sltToDb.stations.map((s) => s.id),
    [
      'utrecht_centraal',
      'utrecht_vaartsche_rijn',
      'utrecht_lunetten',
      'houten',
      'houten_castellum',
      'culemborg',
      'geldermalsen',
      'zaltbommel',
      's_hertogenbosch',
    ],
  );
  assert.equal(sltToDb.stations[7].distanceM, 39500);
  assert.equal(sltToDb.stations[8].distanceM, 53200);

  // Elevations: Waal Spoorbrug (38000m) ~10.8m, Zaltbommel dike (39500m) ~3.6m, Maas Spoorbrug (47850m) ~9.8m
  const waalY = getTrackElevationAt(38000, 'den_bosch');
  const zbmY = getTrackElevationAt(39500, 'den_bosch');
  const maasY = getTrackElevationAt(47850, 'den_bosch');
  assert.ok(waalY >= 9.5, `Waal Spoorbrug elevation (${waalY.toFixed(2)}m) >= 9.5m`);
  assert.ok(zbmY >= 3.2 && zbmY <= 4.2, `Zaltbommel dike elevation (${zbmY.toFixed(2)}m) ~3.6m`);
  assert.ok(maasY >= 8.8, `Maas Spoorbrug elevation (${maasY.toFixed(2)}m) >= 8.8m`);

  // Crossings and signals isolate Tiel vs Den Bosch south of 30.2 km
  const dbCrossings = getCrossingsForRoute('full', 'den_bosch');
  const tielCrossings = getCrossingsForRoute('full', 'tiel');
  assert.ok(dbCrossings.some((c) => c.id === 'cr_waardenburg_db'));
  assert.ok(!dbCrossings.some((c) => c.id === 'cr_lingedijk'));
  assert.ok(!tielCrossings.some((c) => c.id === 'cr_waardenburg_db'));

  const dbSignals = getSignalsForBranch('den_bosch');
  const tielSignals = getSignalsForBranch('tiel');
  assert.ok(dbSignals.some((s) => s.stationId === 'zaltbommel'));
  assert.ok(dbSignals.some((s) => s.stationId === 's_hertogenbosch'));
  assert.ok(!dbSignals.some((s) => s.stationId === 'tiel'));
  assert.ok(!tielSignals.some((s) => s.stationId === 's_hertogenbosch'));
});

test("Geldermalsen 9-track junction and 's-Hertogenbosch 12-track terminus topologies maintain safe track clearances", () => {
  assert.equal(GELDERMALSEN_YARD_TRACKS.length, 9);
  assert.equal(DEN_BOSCH_YARD_TRACKS.length, 12);

  // Track 1 at Geldermalsen branches off the map westwards while Tracks 2..9 converge onto mainline
  const gdmT1 = GELDERMALSEN_YARD_TRACKS[0];
  assert.equal(gdmT1.kind, 'branch_off');
  assert.ok(gdmT1.getLateralAt(30000) < -24);
  assert.ok(gdmT1.getLateralAt(31100) < -200, 'Geldermalsen Track 1 splits off the map');

  for (const yt of GELDERMALSEN_YARD_TRACKS.slice(1)) {
    const endLat = yt.getLateralAt(yt.endM);
    const feederRole = yt.getLateralAt(30000) < 0 ? 'ic_left' : 'ic_right';
    const expectedEndLat = getTrackLateralOffset(yt.endM, feederRole, 'tiel');
    assert.ok(
      Math.abs(endLat - expectedEndLat) < 0.05,
      `Geldermalsen Track ${yt.trackNumber} converges to mainline (${endLat.toFixed(2)}m vs ${expectedEndLat.toFixed(2)}m)`,
    );
  }

  // Pairwise track clearance at Geldermalsen (30000m) and 's-Hertogenbosch (53200m) >= 3.8m
  for (let i = 0; i < GELDERMALSEN_YARD_TRACKS.length - 1; i++) {
    const gap = Math.abs(
      GELDERMALSEN_YARD_TRACKS[i + 1].getLateralAt(30000) -
        GELDERMALSEN_YARD_TRACKS[i].getLateralAt(30000),
    );
    assert.ok(gap >= 3.8, `Geldermalsen T${i + 1}/T${i + 2} gap ${gap.toFixed(2)}m >= 3.8m`);
  }
  for (let i = 0; i < DEN_BOSCH_YARD_TRACKS.length - 1; i++) {
    const gap = Math.abs(
      DEN_BOSCH_YARD_TRACKS[i + 1].getLateralAt(53200) -
        DEN_BOSCH_YARD_TRACKS[i].getLateralAt(53200),
    );
    assert.ok(gap >= 3.8, `Den Bosch T${i + 1}/T${i + 2} gap ${gap.toFixed(2)}m >= 3.8m`);
  }
});

test("NS VIRM double-decker runs direct Utrecht C <-> 's-Hertogenbosch with 104m 4-car specs and branch-isolated AI/signals", () => {
  const virmLayout = getTrainLayout('virm');
  assert.equal(virmLayout.totalCars, 4);
  assert.ok(virmLayout.totalLengthM >= 103 && virmLayout.totalLengthM <= 106);

  const virmSpec = getTrainSpec('virm', 'virm_flow');
  assert.equal(virmSpec.baseMaxSpeedKmh, 145);
  assert.ok(virmSpec.passengerCapacity >= 380);

  // Direct Utrecht C -> 's-Hertogenbosch has only 2 stations (origin + terminus)
  const virmRoute = getStationsForSegment('utrecht_centraal', 's_hertogenbosch', 'virm');
  assert.equal(virmRoute.direction, 1);
  assert.deepEqual(
    virmRoute.stations.map((s) => s.id),
    ['utrecht_centraal', 's_hertogenbosch'],
  );

  // Reverse 's-Hertogenbosch -> Utrecht C spawns VIRM at 53200m heading north (-1) on ic_left
  const simNorth = createInitialSimulation({
    routeMode: 'full',
    originStationId: 's_hertogenbosch',
    destinationStationId: 'utrecht_centraal',
    trainModel: 'virm',
    livery: 'virm_classic',
    weather: 'clear',
  });
  assert.equal(simNorth.branch, 'den_bosch');
  assert.equal(simNorth.distanceM, 53200);
  assert.equal(simNorth.direction, -1);
  assert.equal(getActiveTrackRole('virm', -1, 38000, 'free_drive', 'den_bosch'), 'ic_left');

  // An occupant on Tiel branch past Geldermalsen MUST NOT turn Den Bosch branch signals red
  const tielOnlyOcc = [{ distanceM: 35000, direction: 1 as const, role: 'ic_right' as const, branch: 'tiel' as const }];
  const dbAspects = computeSignalAspects(SIGNALS_FULL, tielOnlyOcc, 1, 'ic_right', 'den_bosch');
  const dbSouthSignals = SIGNALS_FULL.filter((s) => s.branch === 'den_bosch' && s.distanceM > 30500);
  assert.ok(dbSouthSignals.length >= 10);
  for (const sig of dbSouthSignals) {
    assert.notEqual(dbAspects[sig.id], 'red', `Tiel train must not turn Den Bosch signal ${sig.id} red`);
  }

  // AI traffic includes VIRM & freight on Den Bosch branch without collision at player spawn
  const aiDb = createInitialAiTraffic(0, 'ic_right', 'free_drive', 'den_bosch');
  assert.ok(aiDb.some((a) => a.branch === 'den_bosch' && a.model === 'virm'));
  assert.ok(aiDb.some((a) => a.branch === 'den_bosch' && a.kind === 'freight'));
});

test("Geldermalsen & 's-Hertogenbosch yard ladders never cross tracks and Tiel/Den Bosch split cleanly after yard throat", () => {
  // 1. Check strict monotonic lateral ordering of ALL 9 Geldermalsen tracks at every 5m step
  for (let s = 29480; s <= 31150; s += 5) {
    const activeLats = GELDERMALSEN_YARD_TRACKS.map((yt) => ({
      num: yt.trackNumber,
      lat:
        yt.trackNumber === 5
          ? getTrackLateralOffset(s, 'ic_left', 'tiel')
          : yt.trackNumber === 6
            ? getTrackLateralOffset(s, 'ic_right', 'tiel')
            : s >= yt.startM && s <= yt.endM
              ? yt.getLateralAt(s)
              : null,
    })).filter((item): item is { num: number; lat: number } => item.lat !== null);

    for (let i = 0; i < activeLats.length - 1; i++) {
      const a = activeLats[i];
      const b = activeLats[i + 1];
      assert.ok(
        a.lat <= b.lat + 1e-6,
        `Geldermalsen T${a.num} (${a.lat.toFixed(2)}m) crossed T${b.num} (${b.lat.toFixed(2)}m) at s=${s}`,
      );
    }
  }

  // 2. Check strict monotonic lateral ordering of ALL 12 's-Hertogenbosch tracks
  for (let s = 52520; s <= 53560; s += 5) {
    const activeLats = DEN_BOSCH_YARD_TRACKS.map((yt) => ({
      num: yt.trackNumber,
      lat:
        yt.trackNumber === 6
          ? getTrackLateralOffset(s, 'ic_left', 'den_bosch')
          : yt.trackNumber === 7
            ? getTrackLateralOffset(s, 'ic_right', 'den_bosch')
            : s >= yt.startM && s <= yt.endM
              ? yt.getLateralAt(s)
              : null,
    })).filter((item): item is { num: number; lat: number } => item.lat !== null);

    for (let i = 0; i < activeLats.length - 1; i++) {
      const a = activeLats[i];
      const b = activeLats[i + 1];
      assert.ok(
        a.lat <= b.lat + 1e-6,
        `Den Bosch T${a.num} (${a.lat.toFixed(2)}m) crossed T${b.num} (${b.lat.toFixed(2)}m) at s=${s}`,
      );
    }
  }

  // 3. Through Geldermalsen station & south yard ladder (30000..30350m), Tiel and Den Bosch share exact centerline
  const pTiel320 = getTrackPoseAt(30320, 'tiel');
  const pDb320 = getTrackPoseAt(30320, 'den_bosch');
  assert.ok(
    Math.hypot(pTiel320.x - pDb320.x, pTiel320.z - pDb320.z) < 0.05,
    'Den Bosch and Tiel stay aligned through Geldermalsen south yard ladder',
  );

  // 4. Past 30370m they diverge rapidly so tracks and portals separate cleanly before Linge / countryside
  const pTiel650 = getTrackPoseAt(30650, 'tiel');
  const pDb650 = getTrackPoseAt(30650, 'den_bosch');
  const sep650 = Math.hypot(pTiel650.x - pDb650.x, pTiel650.z - pDb650.z);
  assert.ok(sep650 >= 9.0, `Branches separate >= 9m by s=30650 (got ${sep650.toFixed(2)}m)`);

  // 5. Track spatial clearance index detects tracks on BOTH branches and Geldermalsen T1 branch-off
  const spatial = createTrackSpatialClearanceIndex();
  const dbTestPt = getTrackPoseForRole(31200, 'ic_right', 'den_bosch');
  assert.equal(spatial.isClearOfAllTracksXZ(dbTestPt.x, dbTestPt.z, 10), false);
  const tielTestPt = getTrackPoseForRole(31200, 'ic_left', 'tiel');
  assert.equal(spatial.isClearOfAllTracksXZ(tielTestPt.x, tielTestPt.z, 10), false);
  const farTestPt = {
    x: dbTestPt.x - dbTestPt.tz * 40,
    z: dbTestPt.z + dbTestPt.tx * 40,
  };
  const sep1200 = Math.hypot(dbTestPt.x - tielTestPt.x, dbTestPt.z - tielTestPt.z);
  assert.ok(sep1200 > 50);
  assert.equal(spatial.isClearOfAllTracksXZ(farTestPt.x, farTestPt.z, 12), true);
});





