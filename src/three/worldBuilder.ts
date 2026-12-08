import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createTrackSpatialClearanceIndex,
  CROSSINGS_FULL,
  DEN_BOSCH_END_M,
  DEN_BOSCH_YARD_TRACKS,
  GELDERMALSEN_YARD_TRACKS,
  getCastellumCrossoverLateralAt,
  getCorridorTrackBoundsAt,
  getCulemborgCrossoverLateralAt,
  getPlatformBoundsS,
  getTrackCountAt,
  getTrackLateralOffset,
  getTrackPoseAt,
  getTrackPoseForRole,
  isBuildingZoneAt,
  SIGNALS_FULL,
  STATIONS_FULL,
  SWITCH_1_TO_2_TIEL_START_M,
  SWITCH_2_TO_1_END_M,
  SWITCH_4_TO_2_END_M,
  SWITCH_4_TO_2_START_M,
  SWITCH_CASTELLUM_REJOIN_END_M,
  SWITCH_CASTELLUM_REJOIN_START_M,
  SWITCH_CUL_CROSS_END_M,
  SWITCH_CUL_CROSS_START_M,
  UTRECHT_YARD_TRACKS,
} from '../game/routeData';
import {
  createRoadCarTrack,
  type RoadTrafficTrack,
  stepRoadTrafficTrack,
} from '../game/roadTraffic';
import type {
  CorridorBranch,
  CrossingState,
  SignalAspect,
  StationDef,
  TimeOfDay,
  TrackRole,
} from '../game/types';
import {
  createBridgeSignTexture,
  createCtaDisplayTexture,
  createCutoutRoofTextTexture,
  createDiagridTowerTexture,
  createSignalNumeralTexture,
  createStationClockTexture,
  createStationFasciaTexture,
  createStationSignTexture,
  createVerticalTowerSignTexture,
  type ProceduralTextures,
} from './textures';

export interface BuiltCrossing {
  id: string;
  distanceM: number;
  branch?: 'common' | CorridorBranch;
  barriers: THREE.Object3D[];
  leftLamps: THREE.MeshStandardMaterial[];
  rightLamps: THREE.MeshStandardMaterial[];
}

export interface BuiltSignal {
  id: string | null;
  distanceM: number;
  speedLimitKmh: number;
  branch?: 'common' | CorridorBranch;
  signalDirection?: 1 | -1;
  trackRole?: TrackRole;
  greenMat: THREE.MeshStandardMaterial;
  orangeMat: THREE.MeshStandardMaterial;
  redMat: THREE.MeshStandardMaterial;
  sixMat: THREE.MeshStandardMaterial;
}

export interface PlatformPassenger {
  mesh: THREE.Group;
  homePos: THREE.Vector3;
  targetPos: THREE.Vector3;
  stationIndex: number;
  boarded: boolean;
}

export interface BuiltWorld {
  group: THREE.Group;
  crossings: BuiltCrossing[];
  signals: BuiltSignal[];
  windTurbineRotors: THREE.Object3D[];
  windmillSails: THREE.Object3D[];
  passengersByStation: PlatformPassenger[][];
  updateWorldAnimations: (
    dt: number,
    elapsedS: number,
    crossingStates: CrossingState[],
    signalAspects: Record<string, SignalAspect>,
    trainDistM: number,
    activeBoardingStationIdx: number | null,
    boardingProgress: number,
    direction?: 1 | -1,
    timeOfDay?: TimeOfDay,
    southSignalAspects?: Record<string, SignalAspect>,
    northSignalAspects?: Record<string, SignalAspect>,
    aspectsByRole?: Partial<Record<TrackRole, Record<string, SignalAspect>>>,
    playerTrackRole?: TrackRole,
    branch?: CorridorBranch,
    aspectsByBranch?: Partial<
      Record<CorridorBranch, Partial<Record<TrackRole, Record<string, SignalAspect>>>>
    >,
  ) => void;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildLateralRibbonGeometry(
  startM: number,
  endM: number,
  stepM: number,
  leftLatFn: (s: number) => number,
  rightLatFn: (s: number) => number,
  yOffset: number,
  uvRepeatWidth = 1,
  branch: CorridorBranch = 'tiel',
): THREE.BufferGeometry {
  const count = Math.max(2, Math.floor((endM - startM) / stepM) + 1);
  const positions = new Float32Array(count * 2 * 3);
  const normals = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const s = Math.min(endM, startM + i * stepM);
    const p = getTrackPoseAt(s, branch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;

    const latL = leftLatFn(s);
    const latR = rightLatFn(s);
    const baseY = p.y + yOffset;

    const vi = i * 2;
    positions[vi * 3] = p.x + rx * latL;
    positions[vi * 3 + 1] = baseY;
    positions[vi * 3 + 2] = p.z + rz * latL;

    positions[(vi + 1) * 3] = p.x + rx * latR;
    positions[(vi + 1) * 3 + 1] = baseY;
    positions[(vi + 1) * 3 + 2] = p.z + rz * latR;

    normals[vi * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 1] = 1;

    uvs[vi * 2] = 0;
    uvs[vi * 2 + 1] = s * 0.18;
    uvs[(vi + 1) * 2] = uvRepeatWidth;
    uvs[(vi + 1) * 2 + 1] = s * 0.18;

    if (i < count - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

// 3D Solid Curved Station Platform Slab following track spline & lateral clearances
function buildCurvedPlatformGeometry(
  startM: number,
  endM: number,
  stepM: number,
  leftLatFn: (s: number) => number,
  rightLatFn: (s: number) => number,
  topY = 0.92,
  bottomY = 0.0,
  branch: CorridorBranch = 'tiel',
): THREE.BufferGeometry {
  const count = Math.max(2, Math.floor((endM - startM) / stepM) + 1);
  const topLeft: Array<[number, number, number]> = [];
  const topRight: Array<[number, number, number]> = [];
  const botLeft: Array<[number, number, number]> = [];
  const botRight: Array<[number, number, number]> = [];
  const sVals: number[] = [];

  for (let i = 0; i < count; i++) {
    const s = i === count - 1 ? endM : Math.min(endM, startM + i * stepM);
    sVals.push(s);
    const p = getTrackPoseAt(s, branch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;

    let latL = leftLatFn(s);
    let latR = rightLatFn(s);
    if (latR - latL < 0.8) {
      const mid = (latL + latR) * 0.5;
      latL = mid - 0.4;
      latR = mid + 0.4;
    }

    topLeft.push([p.x + rx * latL, p.y + topY, p.z + rz * latL]);
    topRight.push([p.x + rx * latR, p.y + topY, p.z + rz * latR]);
    botLeft.push([p.x + rx * latL, p.y + bottomY, p.z + rz * latL]);
    botRight.push([p.x + rx * latR, p.y + bottomY, p.z + rz * latR]);
  }

  const positions: number[] = [];
  const uvs: number[] = [];
  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };
  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    ua: [number, number],
    ub: [number, number],
    uc: [number, number],
    ud: [number, number],
  ) => {
    pushTri(a, b, c, ua, ub, uc);
    pushTri(b, d, c, ub, ud, uc);
  };

  for (let i = 0; i < count - 1; i++) {
    const v0 = (sVals[i] - startM) * 0.16;
    const v1 = (sVals[i + 1] - startM) * 0.16;
    // Top paved surface (normal +Y)
    pushQuad(topLeft[i], topRight[i], topLeft[i + 1], topRight[i + 1], [0, v0], [1, v0], [0, v1], [1, v1]);
    // Left vertical curb wall (normal outward -lat)
    pushQuad(botLeft[i], topLeft[i], botLeft[i + 1], topLeft[i + 1], [0.02, v0], [0.06, v0], [0.02, v1], [0.06, v1]);
    // Right vertical curb wall (normal outward +lat)
    pushQuad(topRight[i], botRight[i], topRight[i + 1], botRight[i + 1], [0.94, v0], [0.98, v0], [0.94, v1], [0.98, v1]);
  }

  // Start & End caps
  pushQuad(botLeft[0], botRight[0], topLeft[0], topRight[0], [0, 0], [1, 0], [0, 0.1], [1, 0.1]);
  const last = count - 1;
  pushQuad(topLeft[last], topRight[last], botLeft[last], botRight[last], [0, 0], [1, 0], [0, 0.1], [1, 0.1]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function buildGroundLateralRibbonGeometry(
  startM: number,
  endM: number,
  stepM: number,
  leftLatFn: (s: number) => number,
  rightLatFn: (s: number) => number,
  yWorld = 0.04,
  uvAlongScale = 0.032,
  branch: CorridorBranch = 'tiel',
): THREE.BufferGeometry {
  const count = Math.max(2, Math.floor((endM - startM) / stepM) + 1);
  const positions = new Float32Array(count * 2 * 3);
  const normals = new Float32Array(count * 2 * 3);
  const uvs = new Float32Array(count * 2 * 2);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const s = Math.min(endM, startM + i * stepM);
    const p = getTrackPoseAt(s, branch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;

    const latL = leftLatFn(s);
    const latR = rightLatFn(s);

    const vi = i * 2;
    positions[vi * 3] = p.x + rx * latL;
    positions[vi * 3 + 1] = yWorld;
    positions[vi * 3 + 2] = p.z + rz * latL;

    positions[(vi + 1) * 3] = p.x + rx * latR;
    positions[(vi + 1) * 3 + 1] = yWorld;
    positions[(vi + 1) * 3 + 2] = p.z + rz * latR;

    normals[vi * 3 + 1] = 1;
    normals[(vi + 1) * 3 + 1] = 1;

    uvs[vi * 2] = s * uvAlongScale;
    uvs[vi * 2 + 1] = 0;
    uvs[(vi + 1) * 2] = s * uvAlongScale;
    uvs[(vi + 1) * 2 + 1] = 1;

    if (i < count - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function buildGableRoofGeometry(): THREE.BufferGeometry {
  // Unit pitched gable roof prism: X in [-0.5, 0.5], Y in [0, 1], Z in [-0.5, 0.5]
  const positions = new Float32Array([
    // Left roof slope (x = -0.5 -> ridge x = 0)
    -0.5, 0, -0.5,
    -0.5, 0, 0.5,
    0, 1, 0.5,
    -0.5, 0, -0.5,
    0, 1, 0.5,
    0, 1, -0.5,
    // Right roof slope (x = 0.5 -> ridge x = 0)
    0.5, 0, 0.5,
    0.5, 0, -0.5,
    0, 1, -0.5,
    0.5, 0, 0.5,
    0, 1, -0.5,
    0, 1, 0.5,
    // Front gable triangle (z = +0.5)
    -0.5, 0, 0.5,
    0.5, 0, 0.5,
    0, 1, 0.5,
    // Back gable triangle (z = -0.5)
    0.5, 0, -0.5,
    -0.5, 0, -0.5,
    0, 1, -0.5,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 0.5, 0.5,
    0, 0, 1, 0, 0.5, 0.5,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function buildRoleRibbonGeometry(
  startM: number,
  endM: number,
  stepM: number,
  role: TrackRole,
  lateralLocalOffset: number,
  halfWidth: number,
  yOffset: number,
  branch: CorridorBranch = 'tiel',
): THREE.BufferGeometry {
  return buildLateralRibbonGeometry(
    startM,
    endM,
    stepM,
    (s) => getTrackLateralOffset(s, role, branch) + lateralLocalOffset - halfWidth,
    (s) => getTrackLateralOffset(s, role, branch) + lateralLocalOffset + halfWidth,
    yOffset,
    1,
    branch,
  );
}

// 3D Trapezoidal Ballast Bed with sloped crushed-granite shoulders
function buildBallastBedGeometry(
  startM: number,
  endM: number,
  stepM: number,
  leftLatFn: (s: number) => number,
  rightLatFn: (s: number) => number,
  crestY = 0.025,
  toeY = -0.15,
  shoulderW = 0.65,
  uvRepeatWidth = 2,
  branch: CorridorBranch = 'tiel',
): THREE.BufferGeometry {
  const count = Math.max(2, Math.floor((endM - startM) / stepM) + 1);
  const cols = 4;
  const positions = new Float32Array(count * cols * 3);
  const uvs = new Float32Array(count * cols * 2);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const s = Math.min(endM, startM + i * stepM);
    const p = getTrackPoseAt(s, branch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;

    const lCrest = leftLatFn(s);
    const rCrest = rightLatFn(s);
    const pts: Array<[number, number, number]> = [
      [lCrest - shoulderW, toeY, 0],
      [lCrest, crestY, 0.14],
      [rCrest, crestY, 0.86],
      [rCrest + shoulderW, toeY, 1],
    ];

    for (let j = 0; j < cols; j++) {
      const [lat, dy, uFrac] = pts[j];
      const vi = i * cols + j;
      positions[vi * 3] = p.x + rx * lat;
      positions[vi * 3 + 1] = p.y + dy;
      positions[vi * 3 + 2] = p.z + rz * lat;
      uvs[vi * 2] = uFrac * uvRepeatWidth;
      uvs[vi * 2 + 1] = s * 0.22;
    }

    if (i < count - 1) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const c = (i + 1) * cols + j;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// 3D Extruded Vignoles Steel Rail Profile (wide weathered foot, narrow web, polished steel railhead)
function build3DRailGeometry(
  startM: number,
  endM: number,
  stepM: number,
  centerLatFn: (s: number) => number,
  branch: CorridorBranch = 'tiel',
): THREE.BufferGeometry {
  const count = Math.max(2, Math.floor((endM - startM) / stepM) + 1);
  // 8-point cross section: [dx, dy, r, g, b]
  const profile: Array<[number, number, number, number, number]> = [
    [-0.068, 0.114, 0.27, 0.22, 0.19], // left foot toe (weathered iron)
    [-0.020, 0.130, 0.30, 0.25, 0.21], // left web bottom
    [-0.020, 0.150, 0.34, 0.28, 0.24], // left web top
    [-0.036, 0.153, 0.56, 0.61, 0.67], // left head underside
    [-0.034, 0.171, 0.88, 0.92, 0.96], // left polished railhead crown
    [0.034, 0.171, 0.88, 0.92, 0.96], // right polished railhead crown
    [0.036, 0.153, 0.56, 0.61, 0.67], // right head underside
    [0.020, 0.150, 0.34, 0.28, 0.24], // right web top
    [0.020, 0.130, 0.30, 0.25, 0.21], // right web bottom
    [0.068, 0.114, 0.27, 0.22, 0.19], // right foot toe
  ];
  const cols = profile.length;
  const positions = new Float32Array(count * cols * 3);
  const colors = new Float32Array(count * cols * 3);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const s = Math.min(endM, startM + i * stepM);
    const p = getTrackPoseAt(s, branch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;
    const baseLat = centerLatFn(s);

    for (let j = 0; j < cols; j++) {
      const [dx, dy, cr, cg, cb] = profile[j];
      const lat = baseLat + dx;
      const vi = i * cols + j;
      positions[vi * 3] = p.x + rx * lat;
      positions[vi * 3 + 1] = p.y + dy;
      positions[vi * 3 + 2] = p.z + rz * lat;
      colors[vi * 3] = cr;
      colors[vi * 3 + 1] = cg;
      colors[vi * 3 + 2] = cb;
    }

    if (i < count - 1) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const c = (i + 1) * cols + j;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Sculpted NS B70/NS90 Prestressed Concrete Sleeper + Rubber Rail Pads + Pandrol Fastclips
function buildSculptedSleeperGeometry(totalWidth = 2.48, withClips = true): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const addColoredPart = (
    w: number,
    h: number,
    d: number,
    tx: number,
    ty: number,
    tz: number,
    hex: number,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(tx, ty, tz);
    const count = g.attributes.position.count;
    const col = new THREE.Color(hex);
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(g);
  };

  // Central narrow lowered waist (authentic NS B70 concrete profile)
  addColoredPart(totalWidth * 0.44, 0.088, 0.21, 0, -0.016, 0, 0x9ca3af);
  // Left & Right flared concrete shoulders
  const sideW = totalWidth * 0.29;
  const sideX = totalWidth * 0.355;
  addColoredPart(sideW, 0.115, 0.27, -sideX, -0.002, 0, 0xb0b7c0);
  addColoredPart(sideW, 0.115, 0.27, sideX, -0.002, 0, 0xb0b7c0);
  // Outer tapered end caps
  addColoredPart(0.14, 0.085, 0.25, -totalWidth * 0.5 + 0.05, -0.017, 0, 0x949ba4);
  addColoredPart(0.14, 0.085, 0.25, totalWidth * 0.5 - 0.05, -0.017, 0, 0x949ba4);

  if (withClips) {
    for (const rx of [-0.72, 0.72]) {
      // Dark neoprene rail pad
      addColoredPart(0.15, 0.018, 0.24, rx, 0.058, 0, 0x1e242c);
      // Inner & outer Pandrol fastclip shoulders & spring clips
      addColoredPart(0.048, 0.034, 0.17, rx - 0.086, 0.064, 0, 0x3b4452);
      addColoredPart(0.048, 0.034, 0.17, rx + 0.086, 0.064, 0, 0x3b4452);
      addColoredPart(0.032, 0.018, 0.12, rx - 0.074, 0.082, 0, 0xd97706);
      addColoredPart(0.032, 0.018, 0.12, rx + 0.074, 0.082, 0, 0xd97706);
    }
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

// Sloped Grassy Spoordijk Embankment Prism
function buildEmbankmentGeometry(
  startM: number,
  endM: number,
  stepM: number,
  crestLeftFn: (s: number) => number,
  crestRightFn: (s: number) => number,
  slopeRatio = 1.65,
  branch: CorridorBranch = 'tiel',
): THREE.BufferGeometry {
  const count = Math.max(2, Math.floor((endM - startM) / stepM) + 1);
  const cols = 4;
  const positions = new Float32Array(count * cols * 3);
  const uvs = new Float32Array(count * cols * 2);
  const indices: number[] = [];

  for (let i = 0; i < count; i++) {
    const s = Math.min(endM, startM + i * stepM);
    const p = getTrackPoseAt(s, branch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;

    const h = Math.max(0.15, p.y);
    const cL = crestLeftFn(s);
    const cR = crestRightFn(s);
    const pts: Array<[number, number, number]> = [
      [cL - h * slopeRatio, -0.25, 0],
      [cL, p.y - 0.08, 0.35],
      [cR, p.y - 0.08, 0.65],
      [cR + h * slopeRatio, -0.25, 1],
    ];

    for (let j = 0; j < cols; j++) {
      const [lat, yPos, uFrac] = pts[j];
      const vi = i * cols + j;
      positions[vi * 3] = p.x + rx * lat;
      positions[vi * 3 + 1] = yPos;
      positions[vi * 3 + 2] = p.z + rz * lat;
      uvs[vi * 2] = uFrac * 3;
      uvs[vi * 2 + 1] = s * 0.06;
    }

    if (i < count - 1) {
      for (let j = 0; j < cols - 1; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const c = (i + 1) * cols + j;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Sculpted ProRail HEB H-Beam Portal Mast + Concrete Plinth + Top Bracket
function buildPortalMastGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const addBox = (w: number, h: number, d: number, tx: number, ty: number, tz: number, hex: number) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    g.translate(tx, ty, tz);
    const col = new THREE.Color(hex);
    const arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(g);
  };
  // Concrete foundation plinth ("betonvoet")
  addBox(0.52, 0.56, 0.52, 0, 0.24, 0, 0x9ca3af);
  // Steel base gusset plate
  addBox(0.42, 0.08, 0.42, 0, 0.54, 0, 0x334155);
  // H-beam flanges (front & back) + central web
  addBox(0.28, 6.45, 0.055, 0, 3.78, 0.11, 0x3f624d);
  addBox(0.28, 6.45, 0.055, 0, 3.78, -0.11, 0x3f624d);
  addBox(0.06, 6.45, 0.18, 0, 3.78, 0, 0x334f3e);
  // Top registration cap & pulley tension arm
  addBox(0.36, 0.12, 0.34, 0, 7.02, 0, 0x475569);

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

// Unit-width ProRail Open Lattice Cross-Truss Beam (scaled horizontally per span)
function buildPortalTrussGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const addBox = (
    w: number,
    h: number,
    d: number,
    tx: number,
    ty: number,
    tz: number,
    rz = 0,
    hex = 0x3f624d,
  ) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
    if (rz !== 0) g.rotateZ(rz);
    g.translate(tx, ty, tz);
    const col = new THREE.Color(hex);
    const arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(g);
  };
  // Upper and lower truss chords
  addBox(1.0, 0.075, 0.24, 0, 0.22, 0, 0, 0x4b745c);
  addBox(1.0, 0.075, 0.24, 0, -0.22, 0, 0, 0x3f624d);
  // End mounting plates & knee gussets
  addBox(0.025, 0.56, 0.28, -0.49, 0, 0, 0, 0x334155);
  addBox(0.025, 0.56, 0.28, 0.49, 0, 0, 0, 0x334155);
  // 8 Warren-truss diagonal struts across normalized unit span [-0.5..+0.5]
  const segs = 8;
  for (let i = 0; i < segs; i++) {
    const cx = -0.5 + (i + 0.5) / segs;
    const ang = i % 2 === 0 ? 0.95 : -0.95;
    addBox(0.02, 0.48, 0.14, cx, 0, 0, ang, 0x527962);
  }
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

// ProRail Ceramic Insulator Dropper + Steady-Arm Bracket directly above each track centerline
function buildInsulatorHangerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const addCyl = (
    rt: number,
    rb: number,
    h: number,
    tx: number,
    ty: number,
    tz: number,
    rz: number,
    hex: number,
  ) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, 8).toNonIndexed();
    if (rz !== 0) g.rotateZ(rz);
    g.translate(tx, ty, tz);
    const col = new THREE.Color(hex);
    const arr = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < g.attributes.position.count; i++) {
      arr[i * 3] = col.r;
      arr[i * 3 + 1] = col.g;
      arr[i * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    parts.push(g);
  };
  // Steel drop post from portal truss down to registration arm
  addCyl(0.032, 0.032, 1.08, 0, -0.54, 0, 0, 0x64748b);
  // Ribbed brown/porcelain ceramic insulator sheds
  for (const iy of [-0.18, -0.28, -0.38]) {
    addCyl(0.085, 0.085, 0.045, 0, iy, 0, 0, 0x7c2d12);
  }
  // Horizontal cantilever & diagonal steady arm holding the contact wire ("uithouder")
  addCyl(0.022, 0.022, 0.72, 0.32, -0.96, 0, Math.PI / 2, 0x94a3b8);
  addCyl(0.018, 0.018, 0.76, 0.28, -0.68, 0, -0.74, 0x94a3b8);

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

// Realistic 1500V DC Catenary Wire Mesh (Sagging Draagkabel + Zigzag Rijdraad + Hangdraden)
function buildCatenaryWiresGeometry(
  startM: number,
  endM: number,
  spanM: number,
  latFn: (s: number, baseIdx: number) => number,
  branch: CorridorBranch = 'tiel',
): THREE.BufferGeometry {
  const verts: number[] = [];
  const pushSeg = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) => {
    verts.push(ax, ay, az, bx, by, bz);
  };
  const ptAt = (s: number, lat: number, yOff: number): [number, number, number] => {
    const p = getTrackPoseAt(s, branch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;
    return [p.x + rx * lat, p.y + yOff, p.z + rz * lat];
  };

  const subSteps = 6;
  let spanIdx = Math.floor(startM / spanM);
  for (let s0 = startM; s0 < endM; s0 += spanM, spanIdx++) {
    const s1 = Math.min(endM, s0 + spanM);
    const len = s1 - s0;
    if (len < 2) continue;

    // Alternating lateral contact wire stagger (+/- 0.16m) like real Dutch 1500V DC catenary
    const stag0 = (spanIdx % 2 === 0 ? 1 : -1) * 0.16;
    const stag1 = -stag0;

    for (let k = 0; k < subSteps; k++) {
      const t0 = k / subSteps;
      const t1 = (k + 1) / subSteps;
      const sa = s0 + len * t0;
      const sb = s0 + len * t1;

      const latA = latFn(sa, spanIdx);
      const latB = latFn(sb, spanIdx);
      const zA = stag0 + (stag1 - stag0) * t0;
      const zB = stag0 + (stag1 - stag0) * t1;

      // Contact wire ("rijdraad") taut at y = +5.28m
      const [cax, cay, caz] = ptAt(sa, latA + zA, 5.28);
      const [cbx, cby, cbz] = ptAt(sb, latB + zB, 5.28);
      pushSeg(cax, cay, caz, cbx, cby, cbz);

      // Messenger wire ("draagkabel") sagging parabolically from +6.28m down to +5.62m at mid-span
      const sagA = 6.28 - 4 * 0.66 * t0 * (1 - t0);
      const sagB = 6.28 - 4 * 0.66 * t1 * (1 - t1);
      const [max, may, maz] = ptAt(sa, latA + zA * 0.5, sagA);
      const [mbx, mby, mbz] = ptAt(sb, latB + zB * 0.5, sagB);
      pushSeg(max, may, maz, mbx, mby, mbz);

      // Vertical dropper wire ("hangdraad") connecting draagkabel to rijdraad
      if (k > 0) {
        pushSeg(cax, cay, caz, max, may, maz);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeBoundingSphere();
  return geo;
}

function createSpeedSignTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(64, 118);
  ctx.lineTo(10, 12);
  ctx.lineTo(118, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 54px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 52);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildDutchWorld(
  textures: ProceduralTextures,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
): BuiltWorld {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const rand = mulberry32(202604);

  // === 1. VAST DUTCH POLDER GROUND TERRAIN (spanning Utrecht -> Tiel & 's-Hertogenbosch 53.2 km) ===
  textures.polderGrassMap.repeat.set(220, 240);
  const groundMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.polderGrassMap,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const groundGeo = track(new THREE.PlaneGeometry(78000, 84000));
  groundGeo.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.set(2500, -0.22, -26000);
  ground.receiveShadow = true;
  group.add(ground);

  // === 2. SHARED WORLD MATERIALS ===
  const ballastMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.ballastMap,
      bumpMap: textures.ballastBump,
      bumpScale: 0.08,
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.02,
    }),
  );
  const railMat = track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.3,
      metalness: 0.84,
    }),
  );
  const sleeperMat = track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0.12,
    }),
  );
  const dikeMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.dikeGrassMap,
      color: 0xffffff,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );
  const concreteMat = track(
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.86, metalness: 0.05 }),
  );
  const darkSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.48, metalness: 0.65 }),
  );
  const galvSteelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.72 }),
  );
  const catenaryGreenMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3f624d, roughness: 0.55, metalness: 0.45 }),
  );
  const brickMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.brickWallMap,
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.02,
    }),
  );
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d4e68,
      roughness: 0.28,
      metalness: 0.24,
    }),
  );
  const whitePostMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }),
  );
  const andreaskruisRedMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 }),
  );
  const nsYellowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffc917, roughness: 0.4 }),
  );

  // === 3. CHUNKED 3D BALLAST, 3D RAILS (21 -> 4 -> 2 -> 1 -> 2), SCULPTED SLEEPERS & SPOORDIJK ===
  const ballastLeftEdge = (s: number) => {
    const tc = getTrackCountAt(s);
    if (tc === 1) return -2.2;
    if (s < 700) return -94.0; // Wide 21-track Utrecht Centraal apron
    if (s < 1400) return getTrackLateralOffset(s, 'ic_left') - 3.2;
    return getTrackLateralOffset(s, 'ic_left') - 2.25;
  };
  const ballastRightEdge = (s: number) => {
    const tc = getTrackCountAt(s);
    if (tc === 1) return 2.2;
    if (s < 580) return 63.0; // Wide 21-track Utrecht Centraal apron
    if (s < 960) {
      const t = (s - 580) / 380;
      return 63.0 + (43.2 - 63.0) * t;
    }
    if (s < 1440) return 43.2; // 6 parallel east tracks past Vaartsche Rijn
    if (s < 1680) {
      // Smoothly taper off the east 3-track branch onto tighter staying tracks 16..18
      const t = (s - 1440) / 240;
      const stayingEdge = UTRECHT_YARD_TRACKS[17].getLateralAt(s) + 2.55;
      return 43.2 + (stayingEdge - 43.2) * t;
    }
    if (s < 1860) {
      return Math.max(getTrackLateralOffset(s, 'ic_right') + 2.25, UTRECHT_YARD_TRACKS[17].getLateralAt(s) + 2.45);
    }
    return getTrackLateralOffset(s, 'ic_right') + 2.25;
  };

  // Split 3D sloped ballast into 4km chunks so frustum culling discards distant geometry
  const chunkSize = 4000;
  for (let cStart = -380; cStart < 42960; cStart += chunkSize) {
    const cEnd = Math.min(42960, cStart + chunkSize);
    const step = cStart < 12600 || cEnd > 39400 ? 6 : 12;
    const bMesh = new THREE.Mesh(
      track(buildBallastBedGeometry(cStart, cEnd, step, ballastLeftEdge, ballastRightEdge, 0.025, -0.14, 0.7, 2)),
      ballastMat,
    );
    bMesh.receiveShadow = true;
    group.add(bMesh);
  }

  // West 10-track branch-off ballast & East 3-track branch-off ballast (curving off the map)
  const westBranchBallast = new THREE.Mesh(
    track(
      buildBallastBedGeometry(
        660,
        1580,
        20,
        (s) => UTRECHT_YARD_TRACKS[0].getLateralAt(s) - 3.8,
        (s) => UTRECHT_YARD_TRACKS[5].getLateralAt(s) + 3.8,
        0.018,
        -0.12,
        0.6,
        2,
      ),
    ),
    ballastMat,
  );
  group.add(westBranchBallast);

  const eastBranchBallast = new THREE.Mesh(
    track(
      buildBallastBedGeometry(
        1440,
        2560,
        20,
        (s) => UTRECHT_YARD_TRACKS[18].getLateralAt(s) - 3.8,
        (s) => UTRECHT_YARD_TRACKS[20].getLateralAt(s) + 3.8,
        0.018,
        -0.12,
        0.6,
        2,
      ),
    ),
    ballastMat,
  );
  group.add(eastBranchBallast);

  // Geldermalsen 9-track junction apron (smoothly tapered to active ladder envelope) + Track 1 west branch-off + Den Bosch ballast
  const gdmYardBallast = new THREE.Mesh(
    track(
      buildBallastBedGeometry(
        29500,
        30370,
        6,
        (s) => {
          let minL = getTrackLateralOffset(s, 'ic_left', 'tiel');
          for (const yt of GELDERMALSEN_YARD_TRACKS) {
            if (yt.kind === 'branch_off' && s > 30180) continue;
            if (s >= yt.startM && s <= yt.endM) minL = Math.min(minL, yt.getLateralAt(s));
          }
          return minL - 2.45;
        },
        (s) => {
          let maxL = getTrackLateralOffset(s, 'ic_right', 'tiel');
          for (const yt of GELDERMALSEN_YARD_TRACKS) {
            if (s >= yt.startM && s <= yt.endM) maxL = Math.max(maxL, yt.getLateralAt(s));
          }
          return maxL + 2.45;
        },
        0.022,
        -0.14,
        0.7,
        3,
      ),
    ),
    ballastMat,
  );
  gdmYardBallast.receiveShadow = true;
  group.add(gdmYardBallast);

  const gdmWestBranchBallast = new THREE.Mesh(
    track(
      buildBallastBedGeometry(
        30180,
        31150,
        16,
        (s) => GELDERMALSEN_YARD_TRACKS[0].getLateralAt(s) - 2.4,
        (s) => GELDERMALSEN_YARD_TRACKS[0].getLateralAt(s) + 2.4,
        0.018,
        -0.12,
        0.6,
        1,
      ),
    ),
    ballastMat,
  );
  group.add(gdmWestBranchBallast);

  const dbBallastLeft = (s: number) =>
    s >= 52540
      ? Math.min(getTrackLateralOffset(s, 'ic_left', 'den_bosch') - 2.25, DEN_BOSCH_YARD_TRACKS[0].getLateralAt(s) - 2.6)
      : getTrackLateralOffset(s, 'ic_left', 'den_bosch') - 2.25;
  const dbBallastRight = (s: number) =>
    s >= 52540
      ? Math.max(getTrackLateralOffset(s, 'ic_right', 'den_bosch') + 2.25, DEN_BOSCH_YARD_TRACKS[11].getLateralAt(s) + 2.6)
      : getTrackLateralOffset(s, 'ic_right', 'den_bosch') + 2.25;
  for (let cStart = 30360; cStart < 53620; cStart += chunkSize) {
    const cEnd = Math.min(53620, cStart + chunkSize);
    const step = cEnd > 52400 || cStart < 31200 || (cStart < 40600 && cEnd > 37200) ? 8 : 14;
    const dbBallast = new THREE.Mesh(
      track(buildBallastBedGeometry(cStart, cEnd, step, dbBallastLeft, dbBallastRight, 0.025, -0.14, 0.7, 2, 'den_bosch')),
      ballastMat,
    );
    dbBallast.receiveShadow = true;
    group.add(dbBallast);
  }

  // Utrecht Vaartsche Rijn -> Lunetten Elevated Viaduct Deck, Branching Viaducts, Houten Viaduct & Hammerhead T-Piers
  const addViaductSection = (
    vStart: number,
    vEnd: number,
    leftFn: (s: number) => number,
    rightFn: (s: number) => number,
    pierStep = 36,
    skipZones: Array<[number, number]> = [],
  ) => {
    const deckMesh = new THREE.Mesh(
      track(buildLateralRibbonGeometry(vStart, vEnd, 10, (s) => leftFn(s) - 0.72, (s) => rightFn(s) + 0.72, -0.25)),
      concreteMat,
    );
    group.add(deckMesh);

    for (const sideEdge of ['left', 'right'] as const) {
      const parapet = new THREE.Mesh(
        track(
          buildLateralRibbonGeometry(
            vStart + 20,
            vEnd - 20,
            14,
            (s) => (sideEdge === 'left' ? leftFn(s) - 0.85 : rightFn(s) + 0.45),
            (s) => (sideEdge === 'left' ? leftFn(s) - 0.45 : rightFn(s) + 0.85),
            0.42,
          ),
        ),
        concreteMat,
      );
      const fascia = new THREE.Mesh(
        track(
          buildLateralRibbonGeometry(
            vStart + 20,
            vEnd - 20,
            14,
            (s) => (sideEdge === 'left' ? leftFn(s) - 0.88 : rightFn(s) + 0.76),
            (s) => (sideEdge === 'left' ? leftFn(s) - 0.76 : rightFn(s) + 0.88),
            -0.95,
          ),
        ),
        concreteMat,
      );
      const railTop = new THREE.Mesh(
        track(
          buildLateralRibbonGeometry(
            vStart + 20,
            vEnd - 20,
            16,
            (s) => (sideEdge === 'left' ? leftFn(s) - 0.72 : rightFn(s) + 0.62),
            (s) => (sideEdge === 'left' ? leftFn(s) - 0.62 : rightFn(s) + 0.72),
            1.22,
          ),
        ),
        galvSteelMat,
      );
      group.add(parapet, fascia, railTop);
    }

    for (let vs = vStart + 30; vs <= vEnd - 30; vs += pierStep) {
      if (skipZones.some(([a, b]) => vs >= a && vs <= b)) continue;
      const vp = getTrackPoseAt(vs);
      if (vp.y < 0.45) continue;
      const rLen = Math.hypot(vp.tz, vp.tx) || 1;
      const rx = -vp.tz / rLen;
      const rz = vp.tx / rLen;
      const lE = leftFn(vs) - 0.4;
      const rE = rightFn(vs) + 0.4;
      const span = Math.max(4.5, rE - lE);
      const mid = (lE + rE) * 0.5;

      const pierGroup = new THREE.Group();
      pierGroup.position.set(vp.x + rx * mid, 0, vp.z + rz * mid);
      pierGroup.rotation.y = -vp.yaw;

      const capBeam = new THREE.Mesh(track(new THREE.BoxGeometry(span + 0.4, 0.95, 2.35)), concreteMat);
      capBeam.position.y = vp.y - 0.72;
      pierGroup.add(capBeam);

      const colCount = span > 28 ? 3 : 2;
      const colH = Math.max(0.5, vp.y - 1.1);
      for (let ci = 0; ci < colCount; ci++) {
        const cx = -span * 0.34 + (ci / (colCount - 1)) * (span * 0.68);
        const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.75, 0.98, colH, 10)), concreteMat);
        col.position.set(cx, colH * 0.5 - 0.15, 0);
        const footing = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.55, 2.8)), concreteMat);
        footing.position.set(cx, 0.05, 0);
        pierGroup.add(col, footing);
      }
      group.add(pierGroup);
    }
  };

  // Main Utrecht Vaartsche Rijn -> A27 Ring Underpass Viaduct (595..3120m)
  addViaductSection(
    595,
    3120,
    ballastLeftEdge,
    ballastRightEdge,
    36,
    [
      [2322, 2378],
      [2720, 2800],
    ],
  );

  // Viaduct Deck & Bridge Piers beneath Utrecht West 10-track & East 3-track converging/branching viaducts!
  addViaductSection(
    760,
    1580,
    (s) => UTRECHT_YARD_TRACKS[0].getLateralAt(s) - 3.8,
    (s) => UTRECHT_YARD_TRACKS[5].getLateralAt(s) + 3.8,
    38,
  );
  addViaductSection(
    1440,
    2560,
    (s) => UTRECHT_YARD_TRACKS[18].getLateralAt(s) - 3.8,
    (s) => UTRECHT_YARD_TRACKS[20].getLateralAt(s) + 3.8,
    38,
  );

  // Houten Elevated Station Viaduct (6950..8500m)
  addViaductSection(6950, 8500, ballastLeftEdge, ballastRightEdge, 36);

  // Continuous Grassy Earth Spoordijk Embankments (Houten Castellum dike, Houten/Culemborg/Linge + Den Bosch Waal/Maas approaches)
  const embankmentSegments: Array<[number, number, CorridorBranch]> = [
    [9040, 9682, 'tiel'],
    [9718, 10980, 'tiel'],
    [11460, 11935, 'tiel'],
    [12265, 12740, 'tiel'],
    [16580, 17605, 'tiel'],
    [18295, 19638, 'tiel'],
    [19662, 21760, 'tiel'],
    [30500, 30700, 'tiel'],
    [30830, 31040, 'tiel'],
    [30560, 30700, 'den_bosch'],
    [30830, 31040, 'den_bosch'],
    [36300, 37605, 'den_bosch'],
    [38415, 40500, 'den_bosch'],
    [46500, 47505, 'den_bosch'],
    [48175, 49100, 'den_bosch'],
  ];
  for (const [eStart, eEnd, eBranch] of embankmentSegments) {
    const embGeo = track(
      buildEmbankmentGeometry(
        eStart,
        eEnd,
        14,
        (s) => getTrackLateralOffset(s, 'ic_left', eBranch) - 3.1,
        (s) => getTrackLateralOffset(s, 'ic_right', eBranch) + 3.1,
        1.65,
        eBranch,
      ),
    );
    const embMesh = new THREE.Mesh(embGeo, dikeMat);
    embMesh.receiveShadow = true;
    group.add(embMesh);
  }

  // 3D Extruded Vignoles Steel Rails + Authentic 1500V DC Double-Wire Catenary per Track Role, chunked every 4500m
  const railChunk = 4500;
  const catenaryWireMat = track(
    new THREE.LineBasicMaterial({ color: 0x26313d, transparent: true, opacity: 0.9 }),
  );
  const contactWireMat = track(
    new THREE.MeshBasicMaterial({ color: 0x3b4856 }),
  );
  const addRoleRailsAndWire = (
    role: TrackRole,
    rStart: number,
    rEnd: number,
    stepM: number,
    branch: CorridorBranch = 'tiel',
  ) => {
    for (let s0 = rStart; s0 < rEnd; s0 += railChunk) {
      const s1 = Math.min(rEnd, s0 + railChunk);
      for (const railSide of [-0.72, 0.72]) {
        const railMesh = new THREE.Mesh(
          track(build3DRailGeometry(s0, s1, stepM, (s) => getTrackLateralOffset(s, role, branch) + railSide, branch)),
          railMat,
        );
        group.add(railMesh);
      }
      // Subtle solid contact wire ribbon + full sagging messenger wire & droppers ("draagkabel + hangdraden")
      const wireMesh = new THREE.Mesh(
        track(buildRoleRibbonGeometry(s0, s1, Math.max(8, stepM * 2), role, 0, 0.016, 5.28, branch)),
        contactWireMat,
      );
      const catLines = new THREE.LineSegments(
        track(buildCatenaryWiresGeometry(s0, s1, 56, (s) => getTrackLateralOffset(s, role, branch), branch)),
        catenaryWireMat,
      );
      group.add(wireMesh, catLines);
    }
  };

  // Outer IC / Main double tracks (-380..40560) and Tiel station island tracks (41970..42940)
  addRoleRailsAndWire('ic_left', -380, SWITCH_2_TO_1_END_M + 10, 6);
  addRoleRailsAndWire('ic_right', -380, SWITCH_2_TO_1_END_M + 10, 6);
  addRoleRailsAndWire('ic_left', SWITCH_1_TO_2_TIEL_START_M - 10, 42940, 5);
  addRoleRailsAndWire('ic_right', SWITCH_1_TO_2_TIEL_START_M - 10, 42940, 5);

  // 's-Hertogenbosch double-track branch diverging cleanly past Geldermalsen south yard throat (30350..53580m)
  addRoleRailsAndWire('ic_left', 30350, 31000, 3, 'den_bosch');
  addRoleRailsAndWire('ic_right', 30350, 31000, 3, 'den_bosch');
  addRoleRailsAndWire('ic_left', 31000, DEN_BOSCH_END_M + 380, 6, 'den_bosch');
  addRoleRailsAndWire('ic_right', 31000, DEN_BOSCH_END_M + 380, 6, 'den_bosch');

  // Inner Sprinter tracks (Utrecht Centraal -> complete 4-to-2 switch past Houten Castellum)
  addRoleRailsAndWire('spr_left', -380, SWITCH_4_TO_2_END_M + 45, 5);
  addRoleRailsAndWire('spr_right', -380, SWITCH_4_TO_2_END_M + 45, 5);

  // High-resolution 3D switch rails + point mechanisms across Houten Castellum 40 km/h crossover
  for (const swRole of ['spr_left', 'spr_right', 'ic_left', 'ic_right'] as const) {
    for (const railSide of [-0.72, 0.72]) {
      const fineRail = new THREE.Mesh(
        track(
          build3DRailGeometry(
            SWITCH_4_TO_2_START_M - 30,
            SWITCH_4_TO_2_END_M + 45,
            2.5,
            (s) => getTrackLateralOffset(s, swRole) + railSide,
          ),
        ),
        railMat,
      );
      group.add(fineRail);
    }
  }
  for (const mechSide of ['spr_left', 'spr_right'] as const) {
    for (const ms of [SWITCH_4_TO_2_START_M + 2, SWITCH_4_TO_2_END_M - 6]) {
      const mp = getTrackPoseForRole(ms, mechSide);
      const rLen = Math.hypot(mp.tz, mp.tx) || 1;
      const rx = -mp.tz / rLen;
      const rz = mp.tx / rLen;
      const sign = mechSide === 'spr_left' ? -1 : 1;
      const box = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.34, 0.8)), nsYellowMat);
      box.position.set(mp.x + rx * sign * 1.35, mp.y + 0.17, mp.z + rz * sign * 1.35);
      box.rotation.y = -mp.yaw;
      group.add(box);
    }
  }

  // Scenario 1 physical crossover rails & NS point mechanisms (Culemborg -> Left Track & Houten Castellum -> Right Track)
  const scenarioCrossovers = [
    {
      startM: SWITCH_CUL_CROSS_START_M,
      endM: SWITCH_CUL_CROSS_END_M,
      latFn: getCulemborgCrossoverLateralAt,
      signLeft: 'ic_right' as TrackRole,
      signRight: 'ic_left' as TrackRole,
    },
    {
      startM: SWITCH_CASTELLUM_REJOIN_START_M,
      endM: SWITCH_CASTELLUM_REJOIN_END_M,
      latFn: getCastellumCrossoverLateralAt,
      signLeft: 'spr_left' as TrackRole,
      signRight: 'spr_right' as TrackRole,
    },
  ];
  for (const cx of scenarioCrossovers) {
    for (const railSide of [-0.72, 0.72]) {
      const cxRail = new THREE.Mesh(
        track(
          build3DRailGeometry(
            cx.startM - 10,
            cx.endM + 10,
            2.5,
            (s) => cx.latFn(s) + railSide,
          ),
        ),
        railMat,
      );
      group.add(cxRail);
    }
    const cxWire = new THREE.Mesh(
      track(
        buildLateralRibbonGeometry(
          cx.startM,
          cx.endM,
          8,
          (s) => cx.latFn(s) - 0.015,
          (s) => cx.latFn(s) + 0.015,
          5.28,
        ),
      ),
      contactWireMat,
    );
    group.add(cxWire);

    for (const [ms, role, sideSign] of [
      [cx.startM + 4, cx.signLeft, -1],
      [cx.endM - 4, cx.signRight, 1],
    ] as const) {
      const mp = getTrackPoseForRole(ms, role);
      const rLen = Math.hypot(mp.tz, mp.tx) || 1;
      const rx = -mp.tz / rLen;
      const rz = mp.tx / rLen;
      const box = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.36, 0.84)), nsYellowMat);
      box.position.set(mp.x + rx * sideSign * 1.45, mp.y + 0.18, mp.z + rz * sideSign * 1.45);
      box.rotation.y = -mp.yaw;
      group.add(box);
    }
  }

  // Single track between Tiel Passewaaij switch and Tiel island split
  addRoleRailsAndWire('single', SWITCH_2_TO_1_END_M - 10, SWITCH_1_TO_2_TIEL_START_M + 10, 6);

  // Extra Utrecht 21-track yard 3D rails & double-wire catenary
  for (const yt of UTRECHT_YARD_TRACKS) {
    if (yt.trackNumber === 11 || yt.trackNumber === 12 || yt.trackNumber === 14 || yt.trackNumber === 15) {
      continue;
    }
    for (const railSide of [-0.72, 0.72]) {
      const railGeo = track(
        build3DRailGeometry(yt.startM, yt.endM, 14, (s) => yt.getLateralAt(s) + railSide),
      );
      group.add(new THREE.Mesh(railGeo, railMat));
    }
    const wireGeo = track(
      buildLateralRibbonGeometry(
        yt.startM,
        yt.endM,
        24,
        (s) => yt.getLateralAt(s) - 0.016,
        (s) => yt.getLateralAt(s) + 0.016,
        5.28,
      ),
    );
    const catLines = new THREE.LineSegments(
      track(buildCatenaryWiresGeometry(yt.startM, yt.endM, 56, (s) => yt.getLateralAt(s))),
      catenaryWireMat,
    );
    group.add(new THREE.Mesh(wireGeo, contactWireMat), catLines);
  }

  // Geldermalsen 9-track yard & 's-Hertogenbosch 12-track terminus 3D rails & double-wire catenary
  for (const [yardList, yardBranch, skipNums] of [
    [GELDERMALSEN_YARD_TRACKS, 'tiel', [5, 6]],
    [DEN_BOSCH_YARD_TRACKS, 'den_bosch', [6, 7]],
  ] as const) {
    for (const yt of yardList) {
      if ((skipNums as readonly number[]).includes(yt.trackNumber)) continue;
      for (const railSide of [-0.72, 0.72]) {
        const railGeo = track(
          build3DRailGeometry(yt.startM, yt.endM, 12, (s) => yt.getLateralAt(s) + railSide, yardBranch),
        );
        group.add(new THREE.Mesh(railGeo, railMat));
      }
      const wireGeo = track(
        buildLateralRibbonGeometry(
          yt.startM,
          yt.endM,
          24,
          (s) => yt.getLateralAt(s) - 0.016,
          (s) => yt.getLateralAt(s) + 0.016,
          5.28,
          1,
          yardBranch,
        ),
      );
      const catLines = new THREE.LineSegments(
        track(buildCatenaryWiresGeometry(yt.startM, yt.endM, 56, (s) => yt.getLateralAt(s), yardBranch)),
        catenaryWireMat,
      );
      group.add(new THREE.Mesh(wireGeo, contactWireMat), catLines);
    }
  }

  // Switch warning signs (Sharp 40 km/h Sprinter switch at Houten Castellum, Single track 90 km/h)
  {
    const addTrackSign = (s: number, role: TrackRole, label: string, latOff = 2.1) => {
      const p = getTrackPoseForRole(s, role);
      const rLen = Math.hypot(p.tz, p.tx) || 1;
      const rx = -p.tz / rLen;
      const rz = p.tx / rLen;
      const post = new THREE.Group();
      post.position.set(p.x + rx * latOff, p.y, p.z + rz * latOff);
      post.rotation.y = -p.yaw;
      const pole = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 2.8, 0.1)), galvSteelMat);
      pole.position.y = 1.4;
      const board = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.85, 0.85, 0.08)),
        track(new THREE.MeshBasicMaterial({ map: track(createSpeedSignTexture(label)) })),
      );
      board.position.y = 2.55;
      post.add(pole, board);
      group.add(post);
    };
    addTrackSign(9920, 'spr_right', '80', -2.05);
    addTrackSign(9920, 'ic_right', '140', 2.25);
    addTrackSign(40080, 'ic_right', '90', 2.25);
  }

  // Chunked Instanced Sculpted Concrete NS Sleepers + Pandrol Clips along active tracks (tight 0.85m Dutch pitch!)
  const sleeperGeo = track(buildSculptedSleeperGeometry(2.48, true));
  const sleeperStep = 0.88;
  const dummy = new THREE.Object3D();
  const sleeperChunkSpan = 3500;

  for (let chStart = -380; chStart < 42940; chStart += sleeperChunkSpan) {
    const chEnd = Math.min(42940, chStart + sleeperChunkSpan);
    const matrices: THREE.Matrix4[] = [];

    for (let s = chStart; s < chEnd; s += sleeperStep) {
      const tc = getTrackCountAt(s);
      const roles: TrackRole[] =
        tc === 4
          ? ['ic_left', 'spr_left', 'spr_right', 'ic_right']
          : tc === 1
            ? ['single']
            : ['ic_left', 'ic_right'];

      for (const role of roles) {
        if ((role === 'spr_left' || role === 'spr_right') && s > SWITCH_4_TO_2_END_M - 4) continue;
        const p = getTrackPoseForRole(s, role);
        dummy.position.set(p.x, p.y + 0.06, p.z);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(p.pitch, -p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }
    }

    if (matrices.length > 0) {
      const inst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, matrices.length);
      for (let i = 0; i < matrices.length; i++) {
        inst.setMatrixAt(i, matrices[i]);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }

  // Sleepers along 's-Hertogenbosch double-track branch past Geldermalsen yard throat (30350..53580m)
  for (let chStart = 30350; chStart < DEN_BOSCH_END_M + 380; chStart += sleeperChunkSpan) {
    const chEnd = Math.min(DEN_BOSCH_END_M + 380, chStart + sleeperChunkSpan);
    const matrices: THREE.Matrix4[] = [];
    for (let s = chStart; s < chEnd; s += sleeperStep) {
      for (const role of ['ic_left', 'ic_right'] as const) {
        const p = getTrackPoseForRole(s, role, 'den_bosch');
        dummy.position.set(p.x, p.y + 0.06, p.z);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(p.pitch, -p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        matrices.push(dummy.matrix.clone());
      }
    }
    if (matrices.length > 0) {
      const inst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, matrices.length);
      for (let i = 0; i < matrices.length; i++) inst.setMatrixAt(i, matrices[i]);
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    }
  }

  // Wide sculpted switch-bearer sleepers spanning converging frog at Houten Castellum (10125..10172m)
  {
    const bearerGeo = track(buildSculptedSleeperGeometry(3.65, false));
    const bearerMats: THREE.Matrix4[] = [];
    for (let s = SWITCH_4_TO_2_END_M - 36; s <= SWITCH_4_TO_2_END_M + 14; s += 1.0) {
      for (const side of ['ic_left', 'ic_right'] as const) {
        const p = getTrackPoseForRole(s, side);
        dummy.position.set(p.x, p.y + 0.062, p.z);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(p.pitch, -p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bearerMats.push(dummy.matrix.clone());
      }
    }
    const bInst = new THREE.InstancedMesh(bearerGeo, sleeperMat, bearerMats.length);
    for (let i = 0; i < bearerMats.length; i++) bInst.setMatrixAt(i, bearerMats[i]);
    bInst.instanceMatrix.needsUpdate = true;
    bInst.computeBoundingSphere();
    group.add(bInst);
  }

  // Extra Instanced Sculpted Sleepers for the 17 additional Utrecht Centraal yard & branching tracks
  {
    const yardMats: THREE.Matrix4[] = [];
    for (const yt of UTRECHT_YARD_TRACKS) {
      if (yt.trackNumber === 11 || yt.trackNumber === 12 || yt.trackNumber === 14 || yt.trackNumber === 15) {
        continue;
      }
      for (let s = yt.startM; s < yt.endM; s += 1.2) {
        const pA = getTrackPoseAt(s);
        const pB = getTrackPoseAt(s + 2.0);
        const rLen = Math.hypot(pA.tz, pA.tx) || 1;
        const rxA = -pA.tz / rLen;
        const rzA = pA.tx / rLen;
        const rxB = -pB.tz / (Math.hypot(pB.tz, pB.tx) || 1);
        const rzB = pB.tx / (Math.hypot(pB.tz, pB.tx) || 1);

        const latA = yt.getLateralAt(s);
        const latB = yt.getLateralAt(s + 2.0);
        const ax = pA.x + rxA * latA;
        const az = pA.z + rzA * latA;
        const bx = pB.x + rxB * latB;
        const bz = pB.z + rzB * latB;
        const segYaw = Math.atan2(bx - ax, -(bz - az));

        dummy.position.set(ax, pA.y + 0.06, az);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(pA.pitch, -segYaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        yardMats.push(dummy.matrix.clone());
      }
    }
    // Sleepers along Scenario 1 Culemborg & Castellum crossover tracks
    for (const cx of scenarioCrossovers) {
      for (let s = cx.startM; s < cx.endM; s += 0.95) {
        const pA = getTrackPoseAt(s);
        const pB = getTrackPoseAt(s + 2.0);
        const rLen = Math.hypot(pA.tz, pA.tx) || 1;
        const rxA = -pA.tz / rLen;
        const rzA = pA.tx / rLen;
        const rxB = -pB.tz / (Math.hypot(pB.tz, pB.tx) || 1);
        const rzB = pB.tx / (Math.hypot(pB.tz, pB.tx) || 1);

        const latA = cx.latFn(s);
        const latB = cx.latFn(s + 2.0);
        const ax = pA.x + rxA * latA;
        const az = pA.z + rzA * latA;
        const bx = pB.x + rxB * latB;
        const bz = pB.z + rzB * latB;
        const segYaw = Math.atan2(bx - ax, -(bz - az));

        dummy.position.set(ax, pA.y + 0.06, az);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(pA.pitch, -segYaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        yardMats.push(dummy.matrix.clone());
      }
    }
    // Sleepers for Geldermalsen 9-track & 's-Hertogenbosch 12-track yards
    for (const [yardList, yardBranch, skipNums] of [
      [GELDERMALSEN_YARD_TRACKS, 'tiel', [5, 6]],
      [DEN_BOSCH_YARD_TRACKS, 'den_bosch', [6, 7]],
    ] as const) {
      for (const yt of yardList) {
        if ((skipNums as readonly number[]).includes(yt.trackNumber)) continue;
        for (let s = yt.startM; s < yt.endM; s += 1.2) {
          const pA = getTrackPoseAt(s, yardBranch);
          const pB = getTrackPoseAt(s + 2.0, yardBranch);
          const rLen = Math.hypot(pA.tz, pA.tx) || 1;
          const rxA = -pA.tz / rLen;
          const rzA = pA.tx / rLen;
          const rxB = -pB.tz / (Math.hypot(pB.tz, pB.tx) || 1);
          const rzB = pB.tx / (Math.hypot(pB.tz, pB.tx) || 1);
          const latA = yt.getLateralAt(s);
          const latB = yt.getLateralAt(s + 2.0);
          const ax = pA.x + rxA * latA;
          const az = pA.z + rzA * latA;
          const bx = pB.x + rxB * latB;
          const bz = pB.z + rzB * latB;
          const segYaw = Math.atan2(bx - ax, -(bz - az));
          dummy.position.set(ax, pA.y + 0.06, az);
          dummy.rotation.order = 'YXZ';
          dummy.rotation.set(pA.pitch, -segYaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          yardMats.push(dummy.matrix.clone());
        }
      }
    }
    if (yardMats.length > 0) {
      const yInst = new THREE.InstancedMesh(sleeperGeo, sleeperMat, yardMats.length);
      for (let i = 0; i < yardMats.length; i++) yInst.setMatrixAt(i, yardMats[i]);
      yInst.instanceMatrix.needsUpdate = true;
      yInst.computeBoundingSphere();
      group.add(yInst);
    }
  }

  // Chunked Realistic Dutch 1500V DC ProRail Portals (HEB Masts + Open Truss Crossbeams + Porcelain Insulator Hangers!)
  const portalStep = 56;
  const mastGeo = track(buildPortalMastGeometry());
  const beamGeo = track(buildPortalTrussGeometry());
  const hangerGeo = track(buildInsulatorHangerGeometry());
  const portalVertexMat = track(
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.55 }),
  );
  const portalChunkSpan = 4500;

  for (let chStart = -340; chStart < 42940; chStart += portalChunkSpan) {
    const chEnd = Math.min(42940, chStart + portalChunkSpan);
    const mastMats: THREE.Matrix4[] = [];
    const beamMats: THREE.Matrix4[] = [];
    const hangerMats: THREE.Matrix4[] = [];

    const pushPortalFrame = (
      p: ReturnType<typeof getTrackPoseAt>,
      rx: number,
      rz: number,
      leftLat: number,
      rightLat: number,
      wireLats: number[],
      withMasts = true,
    ) => {
      if (withMasts) {
        for (const lat of [leftLat, rightLat]) {
          dummy.position.set(p.x + rx * lat, p.y, p.z + rz * lat);
          dummy.rotation.order = 'YXZ';
          dummy.rotation.set(0, -p.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mastMats.push(dummy.matrix.clone());
        }
      }
      const spanW = rightLat - leftLat + 0.5;
      const midLat = (leftLat + rightLat) * 0.5;
      dummy.position.set(p.x + rx * midLat, p.y + 6.46, p.z + rz * midLat);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(0, -p.yaw, 0);
      dummy.scale.set(spanW, 1, 1);
      dummy.updateMatrix();
      beamMats.push(dummy.matrix.clone());

      // Deduplicate hangers within 0.65m at converging frogs
      const placedLats: number[] = [];
      for (const tLat of wireLats) {
        if (placedLats.some((prev) => Math.abs(prev - tLat) < 0.65)) continue;
        placedLats.push(tLat);
        dummy.position.set(p.x + rx * tLat, p.y + 6.26, p.z + rz * tLat);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(0, -p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hangerMats.push(dummy.matrix.clone());
      }
    };

    for (let s = chStart; s < chEnd; s += portalStep) {
      if (s >= -155 && s <= 160) continue; // Utrecht Centraal steel vault & platforms stay clear of masts
      if (s >= 7752 && s <= 7848) continue; // Houten curved green-glass enclosure & cross-tubes carry overhead wires
      if (s >= 11925 && s <= 12275) continue; // Spoorbrug Houten steel truss & arch carry overhead wire
      if (s >= 29450 && s <= 30950) continue; // Geldermalsen 9-track yard & Tiel/Den Bosch split use unified cluster portals below

      const p = getTrackPoseAt(s);
      const rLen = Math.hypot(p.tz, p.tx) || 1;
      const rx = -p.tz / rLen;
      const rz = p.tx / rLen;

      // Spoorbrug Culemborg (17600..18300m): full portals on approaches, crossbeams & insulator hangers inside arch!
      if (s >= 17595 && s <= 18305) {
        const insideCulArch = s >= 17835 && s <= 18065;
        const wireLats = [getTrackLateralOffset(s, 'ic_left'), getTrackLateralOffset(s, 'ic_right')];
        pushPortalFrame(p, rx, rz, -4.9, 4.9, wireLats, !insideCulArch);
        continue;
      }

      const tc = getTrackCountAt(s);
      let leftLat = tc === 1 ? -2.35 : getTrackLateralOffset(s, 'ic_left') - 2.45;
      let rightLat = tc === 1 ? 2.35 : getTrackLateralOffset(s, 'ic_right') + 2.45;

      // Clear side platforms (Culemborg, Tiel Passewaaij)
      for (const st of STATIONS_FULL) {
        if (!st.isIslandStation && s >= st.distanceM - (st.platformLengthM * 0.5 + 32) && s <= st.distanceM + st.platformLengthM * 0.5 + 32) {
          if (st.platformSide === 'right') rightLat = Math.max(rightLat, getTrackLateralOffset(s, 'ic_right') + 7.6);
          else leftLat = Math.min(leftLat, getTrackLateralOffset(s, 'ic_left') - 7.6);
        }
      }

      const activeRoles: TrackRole[] =
        tc === 4
          ? ['ic_left', 'spr_left', 'spr_right', 'ic_right']
          : tc === 1
            ? ['single']
            : ['ic_left', 'ic_right'];
      const mainWireLats: number[] = [];
      for (const role of activeRoles) {
        if ((role === 'spr_left' || role === 'spr_right') && s > SWITCH_4_TO_2_END_M - 4) continue;
        mainWireLats.push(getTrackLateralOffset(s, role));
      }

      // Include Utrecht converging yard tracks (1..21) in portals & hangers!
      if (s >= 160 && s <= 2580) {
        const westLats: number[] = [];
        const eastBranchLats: number[] = [];
        for (const yt of UTRECHT_YARD_TRACKS) {
          if (s < yt.startM || s > yt.endM) continue;
          const yLat = yt.getLateralAt(s);
          if (yt.group === 'west_branch') {
            westLats.push(yLat);
          } else if (yt.trackNumber === 13) {
            mainWireLats.push(yLat);
          } else if (yt.group === 'east_parallel') {
            if (s < 1440 || yt.trackNumber <= 18) {
              mainWireLats.push(yLat);
              rightLat = Math.max(rightLat, yLat + 2.45);
            } else {
              eastBranchLats.push(yLat);
            }
          }
        }

        if (westLats.length > 0) {
          const minW = Math.min(...westLats);
          const maxW = Math.max(...westLats);
          if (leftLat - maxW < 5.0) {
            // Merge west converging ladder into unified wide portal when close to main throat
            leftLat = Math.min(leftLat, minW - 2.45);
            mainWireLats.push(...westLats);
          } else {
            // Dedicated portal frame over branching west tracks
            pushPortalFrame(p, rx, rz, minW - 2.35, maxW + 2.35, westLats, true);
          }
        }

        if (eastBranchLats.length > 0) {
          const minEB = Math.min(...eastBranchLats);
          const maxEB = Math.max(...eastBranchLats);
          if (minEB - rightLat < 5.0) {
            rightLat = Math.max(rightLat, maxEB + 2.45);
            mainWireLats.push(...eastBranchLats);
          } else {
            // Dedicated portal frame over branching east tracks (19..21)
            pushPortalFrame(p, rx, rz, minEB - 2.35, maxEB + 2.35, eastBranchLats, true);
          }
        }
      }

      pushPortalFrame(p, rx, rz, leftLat, rightLat, mainWireLats, true);
    }

    if (mastMats.length > 0) {
      const mInst = new THREE.InstancedMesh(mastGeo, portalVertexMat, mastMats.length);
      const bInst = new THREE.InstancedMesh(beamGeo, portalVertexMat, beamMats.length);
      const hInst = new THREE.InstancedMesh(hangerGeo, portalVertexMat, hangerMats.length);
      for (let i = 0; i < mastMats.length; i++) mInst.setMatrixAt(i, mastMats[i]);
      for (let i = 0; i < beamMats.length; i++) bInst.setMatrixAt(i, beamMats[i]);
      for (let i = 0; i < hangerMats.length; i++) hInst.setMatrixAt(i, hangerMats[i]);
      mInst.instanceMatrix.needsUpdate = true;
      mInst.computeBoundingSphere();
      bInst.instanceMatrix.needsUpdate = true;
      bInst.computeBoundingSphere();
      hInst.instanceMatrix.needsUpdate = true;
      hInst.computeBoundingSphere();
      group.add(mInst, bInst, hInst);
    }
  }

  // Unified Geldermalsen 9-track Station/Yard + Tiel / Den Bosch / T1 Fork Cluster Portals (29450..30950m)
  // Guarantees full 9-track truss portals inside Geldermalsen and ZERO masts between diverging tracks!
  {
    const mastMats: THREE.Matrix4[] = [];
    const beamMats: THREE.Matrix4[] = [];
    const hangerMats: THREE.Matrix4[] = [];

    const emitClusterPortal = (
      p: ReturnType<typeof getTrackPoseAt>,
      rx: number,
      rz: number,
      leftLat: number,
      rightLat: number,
      wireLats: number[],
    ) => {
      for (const lat of [leftLat, rightLat]) {
        dummy.position.set(p.x + rx * lat, p.y, p.z + rz * lat);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(0, -p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mastMats.push(dummy.matrix.clone());
      }
      const spanW = rightLat - leftLat + 0.5;
      const midLat = (leftLat + rightLat) * 0.5;
      dummy.position.set(p.x + rx * midLat, p.y + 6.46, p.z + rz * midLat);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(0, -p.yaw, 0);
      dummy.scale.set(spanW, 1, 1);
      dummy.updateMatrix();
      beamMats.push(dummy.matrix.clone());

      const placedLats: number[] = [];
      for (const tLat of wireLats) {
        if (placedLats.some((prev) => Math.abs(prev - tLat) < 0.65)) continue;
        placedLats.push(tLat);
        dummy.position.set(p.x + rx * tLat, p.y + 6.26, p.z + rz * tLat);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(0, -p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hangerMats.push(dummy.matrix.clone());
      }
    };

    for (let s = 29456; s <= 30945; s += portalStep) {
      if (s >= 29976 && s <= 30018) continue; // Pedestrian footbridge deck over platforms stays completely clear

      const pTiel = getTrackPoseAt(s, 'tiel');
      const rLen = Math.hypot(pTiel.tz, pTiel.tx) || 1;
      const rx = -pTiel.tz / rLen;
      const rz = pTiel.tx / rLen;

      interface WireSample {
        projLat: number;
        localLat: number;
        group: 'tiel' | 't1' | 'den_bosch';
      }
      const wires: WireSample[] = [
        { projLat: getTrackLateralOffset(s, 'ic_left', 'tiel'), localLat: getTrackLateralOffset(s, 'ic_left', 'tiel'), group: 'tiel' },
        { projLat: getTrackLateralOffset(s, 'ic_right', 'tiel'), localLat: getTrackLateralOffset(s, 'ic_right', 'tiel'), group: 'tiel' },
      ];

      for (const yt of GELDERMALSEN_YARD_TRACKS) {
        if (yt.trackNumber === 5 || yt.trackNumber === 6) continue;
        if (s >= yt.startM && s <= yt.endM) {
          const yl = yt.getLateralAt(s);
          wires.push({
            projLat: yl,
            localLat: yl,
            group: yt.trackNumber === 1 ? 't1' : 'tiel',
          });
        }
      }

      const pDb = getTrackPoseAt(s, 'den_bosch');
      const dbRLen = Math.hypot(pDb.tz, pDb.tx) || 1;
      const dbRx = -pDb.tz / dbRLen;
      const dbRz = pDb.tx / dbRLen;
      if (s >= 30370) {
        for (const dbRole of ['ic_left', 'ic_right'] as const) {
          const lDb = getTrackLateralOffset(s, dbRole, 'den_bosch');
          const wx = pDb.x + dbRx * lDb;
          const wz = pDb.z + dbRz * lDb;
          const projLat = (wx - pTiel.x) * rx + (wz - pTiel.z) * rz;
          wires.push({ projLat, localLat: lDb, group: 'den_bosch' });
        }
      }

      wires.sort((a, b) => a.projLat - b.projLat);

      // Inside Geldermalsen station & yard throats (<=30360), span wide platforms cleanly in ONE portal
      // Past 30360, split into independent branch portals once tracks separate >= 7.2m
      const splitGapM = s <= 30360 ? 12.5 : 7.2;
      const clusters: WireSample[][] = [];
      for (const w of wires) {
        const cur = clusters[clusters.length - 1];
        if (!cur || w.projLat - cur[cur.length - 1].projLat >= splitGapM) {
          clusters.push([w]);
        } else {
          cur.push(w);
        }
      }

      for (const cl of clusters) {
        const isPureDb = cl.every((w) => w.group === 'den_bosch');
        if (isPureDb) {
          const minL = Math.min(...cl.map((w) => w.localLat)) - 2.45;
          const maxL = Math.max(...cl.map((w) => w.localLat)) + 2.45;
          emitClusterPortal(
            pDb,
            dbRx,
            dbRz,
            minL,
            maxL,
            cl.map((w) => w.localLat),
          );
        } else {
          const minL = cl[0].projLat - 2.45;
          const maxL = cl[cl.length - 1].projLat + 2.45;
          emitClusterPortal(
            pTiel,
            rx,
            rz,
            minL,
            maxL,
            cl.map((w) => w.projLat),
          );
        }
      }
    }

    if (mastMats.length > 0) {
      const mInst = new THREE.InstancedMesh(mastGeo, portalVertexMat, mastMats.length);
      const bInst = new THREE.InstancedMesh(beamGeo, portalVertexMat, beamMats.length);
      const hInst = new THREE.InstancedMesh(hangerGeo, portalVertexMat, hangerMats.length);
      for (let i = 0; i < mastMats.length; i++) mInst.setMatrixAt(i, mastMats[i]);
      for (let i = 0; i < beamMats.length; i++) bInst.setMatrixAt(i, beamMats[i]);
      for (let i = 0; i < hangerMats.length; i++) hInst.setMatrixAt(i, hangerMats[i]);
      mInst.instanceMatrix.needsUpdate = true;
      mInst.computeBoundingSphere();
      bInst.instanceMatrix.needsUpdate = true;
      bInst.computeBoundingSphere();
      hInst.instanceMatrix.needsUpdate = true;
      hInst.computeBoundingSphere();
      group.add(mInst, bInst, hInst);
    }
  }

  // Portals along 's-Hertogenbosch double-track branch cleanly past the Geldermalsen fork (30960..53580m) + Den Bosch 12-track yard
  for (let chStart = 30960; chStart < DEN_BOSCH_END_M + 360; chStart += portalChunkSpan) {
    const chEnd = Math.min(DEN_BOSCH_END_M + 360, chStart + portalChunkSpan);
    const mastMats: THREE.Matrix4[] = [];
    const beamMats: THREE.Matrix4[] = [];
    const hangerMats: THREE.Matrix4[] = [];

    for (let s = chStart; s < chEnd; s += portalStep) {
      if (s >= 53125 && s <= 53255) continue; // Stationskap 's-Hertogenbosch roof carries overhead support
      const p = getTrackPoseAt(s, 'den_bosch');
      const rLen = Math.hypot(p.tz, p.tx) || 1;
      const rx = -p.tz / rLen;
      const rz = p.tx / rLen;

      const insideBridgeArch = (s >= 37740 && s <= 38280) || (s >= 47640 && s <= 48040);
      const wireLats = [
        getTrackLateralOffset(s, 'ic_left', 'den_bosch'),
        getTrackLateralOffset(s, 'ic_right', 'den_bosch'),
      ];
      let leftLat = wireLats[0] - 2.45;
      let rightLat = wireLats[1] + 2.45;

      if (s >= 52540) {
        for (const yt of DEN_BOSCH_YARD_TRACKS) {
          if (s >= yt.startM && s <= yt.endM) {
            const yl = yt.getLateralAt(s);
            wireLats.push(yl);
            leftLat = Math.min(leftLat, yl - 2.35);
            rightLat = Math.max(rightLat, yl + 2.35);
          }
        }
      }

      if (!insideBridgeArch) {
        for (const lat of [leftLat, rightLat]) {
          dummy.position.set(p.x + rx * lat, p.y, p.z + rz * lat);
          dummy.rotation.order = 'YXZ';
          dummy.rotation.set(0, -p.yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          mastMats.push(dummy.matrix.clone());
        }
      }
      const spanW = rightLat - leftLat + 0.5;
      const midLat = (leftLat + rightLat) * 0.5;
      dummy.position.set(p.x + rx * midLat, p.y + 6.46, p.z + rz * midLat);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(0, -p.yaw, 0);
      dummy.scale.set(spanW, 1, 1);
      dummy.updateMatrix();
      beamMats.push(dummy.matrix.clone());

      const placedLats: number[] = [];
      for (const tLat of wireLats) {
        if (placedLats.some((prev) => Math.abs(prev - tLat) < 0.65)) continue;
        placedLats.push(tLat);
        dummy.position.set(p.x + rx * tLat, p.y + 6.26, p.z + rz * tLat);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(0, -p.yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        hangerMats.push(dummy.matrix.clone());
      }
    }

    if (beamMats.length > 0) {
      const bInst = new THREE.InstancedMesh(beamGeo, portalVertexMat, beamMats.length);
      const hInst = new THREE.InstancedMesh(hangerGeo, portalVertexMat, hangerMats.length);
      for (let i = 0; i < beamMats.length; i++) bInst.setMatrixAt(i, beamMats[i]);
      for (let i = 0; i < hangerMats.length; i++) hInst.setMatrixAt(i, hangerMats[i]);
      bInst.instanceMatrix.needsUpdate = true;
      bInst.computeBoundingSphere();
      hInst.instanceMatrix.needsUpdate = true;
      hInst.computeBoundingSphere();
      group.add(bInst, hInst);
      if (mastMats.length > 0) {
        const mInst = new THREE.InstancedMesh(mastGeo, portalVertexMat, mastMats.length);
        for (let i = 0; i < mastMats.length; i++) mInst.setMatrixAt(i, mastMats[i]);
        mInst.instanceMatrix.needsUpdate = true;
        mInst.computeBoundingSphere();
        group.add(mInst);
      }
    }
  }

  // === 4. MAJOR RIVERS, CANALS, SPOORBRUG HOUTEN, CULEMBORG, WAALBRUG & MAASBRUG ===
  const addSteelBeamSegment = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    w: number,
    h: number,
    mat: THREE.Material,
    extraLen = 0.25,
  ) => {
    const len = p1.distanceTo(p2) + extraLen;
    if (len < 0.05) return;
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, len)), mat);
    beam.position.lerpVectors(p1, p2, 0.5);
    beam.lookAt(p2);
    group.add(beam);
  };

  const trackWorldPt = (
    s: number,
    lat: number,
    dy: number,
    branch: CorridorBranch = 'tiel',
  ): THREE.Vector3 => {
    const p = getTrackPoseAt(s, branch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;
    return new THREE.Vector3(p.x + rx * lat, p.y + dy, p.z + rz * lat);
  };

  // 4a. Vaartsche Rijn Canal beneath station viaduct (s = 1140m)
  {
    const pCanal = getTrackPoseAt(1140);
    const canal = new THREE.Mesh(track(new THREE.PlaneGeometry(520, 52)), waterMat);
    canal.rotation.x = -Math.PI / 2;
    canal.rotation.z = -(pCanal.yaw + 0.15);
    canal.position.set(pCanal.x, 0.05, pCanal.z);
    group.add(canal);

    const barge = new THREE.Group();
    const hull = new THREE.Mesh(track(new THREE.BoxGeometry(24, 1.6, 5.4)), darkSteelMat);
    hull.position.y = 0.8;
    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(4.5, 2.2, 4.2)), whitePostMat);
    cabin.position.set(8, 2.1, 0);
    barge.add(hull, cabin);
    barge.position.set(pCanal.x + 28, 0.05, pCanal.z - 8);
    barge.rotation.y = -(pCanal.yaw + 0.15);
    group.add(barge);
  }

  // 4b. SPOORBRUG HOUTEN (Upper Bridge, 11,930m..12,270m over Amsterdam-Rijnkanaal)
  // Bright white steel tied-arch span with dense vertical hangers, overhead X-bracing,
  // and flanking white steel Warren-truss approach spans matching photo 2!
  {
    const pHoutenBr = getTrackPoseAt(12100);
    const canalWater = new THREE.Mesh(track(new THREE.PlaneGeometry(2600, 145)), waterMat);
    canalWater.rotation.x = -Math.PI / 2;
    canalWater.rotation.z = -(pHoutenBr.yaw + 0.34);
    canalWater.position.set(pHoutenBr.x, 0.12, pHoutenBr.z);
    group.add(canalWater);

    const whiteSteelMat = track(
      new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.42 }),
    );
    const deckGreyMat = track(
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.62, metalness: 0.38 }),
    );

    // Grassy canal embankments / levees on approaches & concrete abutment piers
    for (const pierS of [11930, 12015, 12185, 12270]) {
      const pp = getTrackPoseAt(pierS);
      const pier = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, Math.max(2, pp.y + 0.6), 3.6)), concreteMat);
      pier.position.set(pp.x, (pp.y - 0.8) * 0.5, pp.z);
      pier.rotation.y = -pp.yaw;
      group.add(pier);
    }

    // Solid steel deck box beneath the tracks across full 340m bridge (11930..12270)
    const houtenDeck = new THREE.Mesh(
      track(buildLateralRibbonGeometry(11930, 12270, 10, () => -5.3, () => 5.3, -0.35)),
      deckGreyMat,
    );
    group.add(houtenDeck);
    for (let ds = 11930; ds < 12270; ds += 20) {
      const pA = getTrackPoseAt(ds);
      const pB = getTrackPoseAt(Math.min(12270, ds + 20));
      const dLen = Math.hypot(pB.x - pA.x, pB.z - pA.z) + 0.3;
      const underGirder = new THREE.Mesh(track(new THREE.BoxGeometry(10.6, 1.45, dLen)), deckGreyMat);
      underGirder.position.set((pA.x + pB.x) * 0.5, (pA.y + pB.y) * 0.5 - 1.05, (pA.z + pB.z) * 0.5);
      underGirder.rotation.y = -pA.yaw;
      group.add(underGirder);
    }

    // Side walkway guardrails & lower longitudinal white chords
    const sideLatHouten = 5.1;
    const approachRanges: Array<[number, number, number]> = [
      [11930, 12015, 6],
      [12185, 12270, 6],
    ];
    for (const [aStart, aEnd, bays] of approachRanges) {
      const topH = 6.7;
      for (let i = 0; i < bays; i++) {
        const s0 = aStart + (i / bays) * (aEnd - aStart);
        const s1 = aStart + ((i + 1) / bays) * (aEnd - aStart);
        const sMid = (s0 + s1) * 0.5;
        for (const side of [-sideLatHouten, sideLatHouten]) {
          const b0 = trackWorldPt(s0, side, 0.15);
          const b1 = trackWorldPt(s1, side, 0.15);
          const t0 = trackWorldPt(s0, side, topH);
          const t1 = trackWorldPt(s1, side, topH);
          const tMid = trackWorldPt(sMid, side, topH);
          const bMid = trackWorldPt(sMid, side, 0.15);
          // Bottom & top truss chords
          addSteelBeamSegment(b0, b1, 0.58, 0.62, whiteSteelMat, 0.35);
          addSteelBeamSegment(t0, t1, 0.62, 0.68, whiteSteelMat, 0.35);
          // Heavy inclined Warren truss diagonals
          addSteelBeamSegment(b0, tMid, 0.44, 0.48, whiteSteelMat, 0.25);
          addSteelBeamSegment(tMid, b1, 0.44, 0.48, whiteSteelMat, 0.25);
          addSteelBeamSegment(t0, tMid, 0.42, 0.42, whiteSteelMat, 0.25);
          // Vertical end post & mid hanger
          addSteelBeamSegment(b0, t0, 0.46, 0.46, whiteSteelMat, 0.2);
          addSteelBeamSegment(bMid, tMid, 0.28, 0.28, whiteSteelMat, 0.15);
        }
        // Overhead top lateral strut & X-brace
        const lTop = trackWorldPt(s1, -sideLatHouten, topH);
        const rTop = trackWorldPt(s1, sideLatHouten, topH);
        const lPrev = trackWorldPt(s0, -sideLatHouten, topH);
        const rPrev = trackWorldPt(s0, sideLatHouten, topH);
        addSteelBeamSegment(lTop, rTop, 0.44, 0.44, whiteSteelMat, 0.2);
        addSteelBeamSegment(lPrev, rTop, 0.24, 0.24, whiteSteelMat, 0.15);
        addSteelBeamSegment(rPrev, lTop, 0.24, 0.24, whiteSteelMat, 0.15);
      }
      // Closing end post at end of approach truss
      for (const side of [-sideLatHouten, sideLatHouten]) {
        addSteelBeamSegment(
          trackWorldPt(aEnd, side, 0.15),
          trackWorldPt(aEnd, side, topH),
          0.52,
          0.52,
          whiteSteelMat,
          0.25,
        );
      }
    }

    // Grand Central White Tied-Arch Span (12,015m..12,185m, peak +25.5m above deck)
    const hArchStart = 12015;
    const hArchEnd = 12185;
    const hArchSegs = 16;
    const evalHoutenArchY = (t: number) => 6.7 + Math.sin(t * Math.PI) * 19.2;
    for (let i = 0; i < hArchSegs; i++) {
      const t0 = i / hArchSegs;
      const t1 = (i + 1) / hArchSegs;
      const s0 = hArchStart + t0 * (hArchEnd - hArchStart);
      const s1 = hArchStart + t1 * (hArchEnd - hArchStart);
      const y0 = evalHoutenArchY(t0);
      const y1 = evalHoutenArchY(t1);

      for (const side of [-sideLatHouten, sideLatHouten]) {
        const a0 = trackWorldPt(s0, side, y0);
        const a1 = trackWorldPt(s1, side, y1);
        const d0 = trackWorldPt(s0, side, 0.15);
        const d1 = trackWorldPt(s1, side, 0.15);
        // Heavy curved arch rib + heavy bottom tie chord
        addSteelBeamSegment(a0, a1, 0.78, 0.92, whiteSteelMat, 0.55);
        addSteelBeamSegment(d0, d1, 0.58, 0.72, whiteSteelMat, 0.35);
        // Dense vertical H-beam hangers
        addSteelBeamSegment(d1, a1, 0.38, 0.44, whiteSteelMat, 0.2);
      }

      // Crisp overhead diagonal X-bracing & cross struts between the two white arches
      if (i >= 1 && i < hArchSegs - 1) {
        const l0 = trackWorldPt(s0, -sideLatHouten, y0);
        const r0 = trackWorldPt(s0, sideLatHouten, y0);
        const l1 = trackWorldPt(s1, -sideLatHouten, y1);
        const r1 = trackWorldPt(s1, sideLatHouten, y1);
        addSteelBeamSegment(l1, r1, 0.42, 0.44, whiteSteelMat, 0.2);
        addSteelBeamSegment(l0, r1, 0.28, 0.28, whiteSteelMat, 0.2);
        addSteelBeamSegment(r0, l1, 0.28, 0.28, whiteSteelMat, 0.2);
      }
    }

    // Bridge Nameplates mounted directly onto steel truss portal crossbeams ("Spoorbrug Houten · Amsterdam-Rijnkanaal")
    const houtenSignTex = track(createBridgeSignTexture('Spoorbrug Houten', 'Amsterdam-Rijnkanaal'));
    const houtenSignMat = track(new THREE.MeshBasicMaterial({ map: houtenSignTex }));
    for (const [signS, flip] of [
      [11930, 0],
      [12270, Math.PI],
    ] as const) {
      const sp = getTrackPoseAt(signS);
      const sign = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 1.25, 0.28)), houtenSignMat);
      sign.position.set(sp.x, sp.y + 6.72, sp.z);
      sign.rotation.y = -sp.yaw + flip;
      group.add(sign);
    }

    // Canal container barge passing below Spoorbrug Houten
    const canalShip = new THREE.Group();
    const cHull = new THREE.Mesh(track(new THREE.BoxGeometry(54, 2.4, 9.6)), darkSteelMat);
    cHull.position.y = 1.2;
    const cWheel = new THREE.Mesh(track(new THREE.BoxGeometry(5.8, 3.6, 7.6)), whitePostMat);
    cWheel.position.set(20, 3.6, 0);
    const cCargo = new THREE.Mesh(track(new THREE.BoxGeometry(34, 2.2, 7.8)), andreaskruisRedMat);
    cCargo.position.set(-4, 3.1, 0);
    canalShip.add(cHull, cWheel, cCargo);
    canalShip.position.set(pHoutenBr.x + 85, 0.15, pHoutenBr.z - 16);
    canalShip.rotation.y = -(pHoutenBr.yaw + 0.34);
    group.add(canalShip);
  }

  // 4c. SPOORBRUG CULEMBORG (Lower Bridge, 17,600m..18,300m over Rivier de Lek)
  // Smooth light-grey parabolic arch with slender vertical hangers and multi-span
  // grey approach viaducts resting on stout rounded concrete/masonry piers matching photo 3!
  {
    const pRiver = getTrackPoseAt(17950);
    const lekRiver = new THREE.Mesh(track(new THREE.PlaneGeometry(3200, 340)), waterMat);
    lekRiver.rotation.x = -Math.PI / 2;
    lekRiver.rotation.z = -pRiver.yaw;
    lekRiver.position.set(pRiver.x, 0.15, pRiver.z);
    group.add(lekRiver);

    const culemborgSteelMat = track(
      new THREE.MeshStandardMaterial({ color: 0x909aa6, roughness: 0.42, metalness: 0.52 }),
    );
    const culemborgPierMat = track(
      new THREE.MeshStandardMaterial({ color: 0x8b8680, roughness: 0.88, metalness: 0.06 }),
    );

    // Stout twin-rounded concrete/stone river & floodplain piers (17630..18270m)
    for (const pierS of [17630, 17735, 17840, 18060, 18165, 18270]) {
      const pp = getTrackPoseAt(pierS);
      const rLen = Math.hypot(pp.tz, pp.tx) || 1;
      const rx = -pp.tz / rLen;
      const rz = pp.tx / rLen;
      const pierH = Math.max(3, pp.y + 0.4);

      for (const side of [-3.3, 3.3]) {
        const col = new THREE.Mesh(track(new THREE.CylinderGeometry(2.2, 2.5, pierH, 12)), culemborgPierMat);
        col.position.set(pp.x + rx * side, (pp.y - 1.4) * 0.5, pp.z + rz * side);
        group.add(col);
      }
      const pierWeb = new THREE.Mesh(track(new THREE.BoxGeometry(6.6, pierH, 4.4)), culemborgPierMat);
      pierWeb.position.set(pp.x, (pp.y - 1.4) * 0.5, pp.z);
      pierWeb.rotation.y = -pp.yaw;
      group.add(pierWeb);

      const pierCap = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, 1.35, 5.2)), concreteMat);
      pierCap.position.set(pp.x, pp.y - 1.3, pp.z);
      pierCap.rotation.y = -pp.yaw;
      group.add(pierCap);
    }

    // Continuous light-grey approach viaducts & main bridge plate-girder deck (17600..18300m)
    const culemborgDeck = new THREE.Mesh(
      track(buildLateralRibbonGeometry(17600, 18300, 12, () => -5.2, () => 5.2, -0.3)),
      culemborgSteelMat,
    );
    group.add(culemborgDeck);

    for (let ds = 17600; ds < 18300; ds += 25) {
      const pA = getTrackPoseAt(ds);
      const pB = getTrackPoseAt(Math.min(18300, ds + 25));
      const dLen = Math.hypot(pB.x - pA.x, pB.z - pA.z) + 0.35;
      const girder = new THREE.Mesh(track(new THREE.BoxGeometry(10.0, 2.35, dLen)), culemborgSteelMat);
      girder.position.set((pA.x + pB.x) * 0.5, (pA.y + pB.y) * 0.5 - 1.45, (pA.z + pB.z) * 0.5);
      girder.rotation.y = -pA.yaw;
      group.add(girder);
    }

    // Smooth Light-Grey Parabolic Steel Arch (17840..18060m, peak +26.5m) with slender vertical hangers!
    const cArchStart = 17840;
    const cArchEnd = 18060;
    const cArchSegs = 22;
    const cLat = 4.95;
    const evalCulArchY = (t: number) => 0.4 + Math.sin(t * Math.PI) * 26.2;

    for (let i = 0; i < cArchSegs; i++) {
      const t0 = i / cArchSegs;
      const t1 = (i + 1) / cArchSegs;
      const s0 = cArchStart + t0 * (cArchEnd - cArchStart);
      const s1 = cArchStart + t1 * (cArchEnd - cArchStart);
      const y0 = evalCulArchY(t0);
      const y1 = evalCulArchY(t1);

      for (const side of [-cLat, cLat]) {
        const a0 = trackWorldPt(s0, side, y0);
        const a1 = trackWorldPt(s1, side, y1);
        addSteelBeamSegment(a0, a1, 0.92, 1.38, culemborgSteelMat, 0.55);

        if (i >= 1 && i < cArchSegs) {
          const d0 = trackWorldPt(s0, side, 0.0);
          addSteelBeamSegment(d0, a0, 0.16, 0.16, culemborgSteelMat, 0.15);
        }
      }
      // Subtle overhead cross ties near crown only (matching clean silhouette in photo 3)
      if (y0 > 13.5 && i % 2 === 0) {
        addSteelBeamSegment(
          trackWorldPt(s0, -cLat, y0),
          trackWorldPt(s0, cLat, y0),
          0.32,
          0.32,
          culemborgSteelMat,
          0.15,
        );
      }
    }

    // Bridge Nameplates mounted on trackside steel posts beside bridge arch ("Spoorbrug Culemborg · Rivier de Lek")
    const culSignTex = track(createBridgeSignTexture('Spoorbrug Culemborg', 'Rivier de Lek'));
    const culSignMat = track(new THREE.MeshBasicMaterial({ map: culSignTex }));
    for (const [signS, flip, sideLat] of [
      [17835, 0, 5.4],
      [18065, Math.PI, -5.4],
    ] as const) {
      const sp = getTrackPoseAt(signS);
      const rLen = Math.hypot(sp.tz, sp.tx) || 1;
      const rx = -sp.tz / rLen;
      const rz = sp.tx / rLen;
      const signHolder = new THREE.Group();
      signHolder.position.set(sp.x + rx * sideLat, sp.y, sp.z + rz * sideLat);
      signHolder.rotation.y = -sp.yaw + flip;
      const postL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8)), galvSteelMat);
      postL.position.set(-1.3, 1.6, 0);
      const postR = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 3.2, 8)), galvSteelMat);
      postR.position.set(1.3, 1.6, 0);
      const sign = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 1.05, 0.18)), culSignMat);
      sign.position.set(0, 3.1, 0);
      signHolder.add(postL, postR, sign);
      group.add(signHolder);
    }

    // Passing Lek River Cargo Ship
    const ship = new THREE.Group();
    const shipHull = new THREE.Mesh(track(new THREE.BoxGeometry(48, 2.8, 9.4)), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.7 }));
    shipHull.position.y = 1.4;
    const wheelhouse = new THREE.Mesh(track(new THREE.BoxGeometry(6.5, 4.0, 7.2)), whitePostMat);
    wheelhouse.position.set(17, 4.2, 0);
    const cargo = new THREE.Mesh(track(new THREE.BoxGeometry(28, 2.4, 7.4)), new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.6 }));
    cargo.position.set(-4, 3.2, 0);
    ship.add(shipHull, wheelhouse, cargo);
    ship.position.set(pRiver.x - 65, 0.2, pRiver.z + 18);
    ship.rotation.y = -pRiver.yaw;
    group.add(ship);
  }

  // 4d. WAAL SPOORBRUG ZALTBOMMEL (37600..38420m) & MAAS SPOORBRUG HEDEL (47500..48180m) on Den Bosch branch
  {
    const dbSteelMat = track(
      new THREE.MeshStandardMaterial({ color: 0xdbe2ec, roughness: 0.36, metalness: 0.45 }),
    );
    const buildMajorRiverArchBridge = (
      riverCenterS: number,
      brStart: number,
      brEnd: number,
      archStart: number,
      archEnd: number,
      riverWidthM: number,
      archPeakM: number,
      title: string,
      riverLabel: string,
    ) => {
      const pRiv = getTrackPoseAt(riverCenterS, 'den_bosch');
      const rivWater = new THREE.Mesh(track(new THREE.PlaneGeometry(3400, riverWidthM)), waterMat);
      rivWater.rotation.x = -Math.PI / 2;
      rivWater.rotation.z = -pRiv.yaw;
      rivWater.position.set(pRiv.x, 0.14, pRiv.z);
      group.add(rivWater);

      for (const ps of [brStart, archStart, archEnd, brEnd]) {
        const pp = getTrackPoseAt(ps, 'den_bosch');
        const pier = new THREE.Mesh(track(new THREE.BoxGeometry(11.6, Math.max(3, pp.y + 0.5), 4.2)), concreteMat);
        pier.position.set(pp.x, (pp.y - 1.0) * 0.5, pp.z);
        pier.rotation.y = -pp.yaw;
        group.add(pier);
      }

      const deck = new THREE.Mesh(
        track(buildLateralRibbonGeometry(brStart, brEnd, 14, () => -5.3, () => 5.3, -0.32, 1, 'den_bosch')),
        dbSteelMat,
      );
      group.add(deck);

      for (let ds = brStart; ds < brEnd; ds += 40) {
        const pA = getTrackPoseAt(ds, 'den_bosch');
        const pB = getTrackPoseAt(Math.min(brEnd, ds + 40), 'den_bosch');
        const dLen = Math.hypot(pB.x - pA.x, pB.z - pA.z) + 0.35;
        const under = new THREE.Mesh(track(new THREE.BoxGeometry(10.4, 1.85, dLen)), darkSteelMat);
        under.position.set((pA.x + pB.x) * 0.5, (pA.y + pB.y) * 0.5 - 1.25, (pA.z + pB.z) * 0.5);
        under.rotation.y = -pA.yaw;
        group.add(under);
      }

      const segs = 16;
      const lat = 5.05;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const s0 = archStart + t0 * (archEnd - archStart);
        const s1 = archStart + t1 * (archEnd - archStart);
        const y0 = 0.5 + Math.sin(t0 * Math.PI) * archPeakM;
        const y1 = 0.5 + Math.sin(t1 * Math.PI) * archPeakM;
        for (const side of [-lat, lat]) {
          addSteelBeamSegment(
            trackWorldPt(s0, side, y0, 'den_bosch'),
            trackWorldPt(s1, side, y1, 'den_bosch'),
            0.84,
            1.1,
            dbSteelMat,
            0.5,
          );
          if (i >= 1 && i < segs) {
            addSteelBeamSegment(
              trackWorldPt(s0, side, 0.1, 'den_bosch'),
              trackWorldPt(s0, side, y0, 'den_bosch'),
              0.24,
              0.24,
              dbSteelMat,
              0.15,
            );
          }
        }
        if (y0 > 11 && i % 2 === 0) {
          addSteelBeamSegment(
            trackWorldPt(s0, -lat, y0, 'den_bosch'),
            trackWorldPt(s0, lat, y0, 'den_bosch'),
            0.35,
            0.35,
            dbSteelMat,
            0.2,
          );
        }
      }

      const signTex = track(createBridgeSignTexture(title, riverLabel));
      const signMat = track(new THREE.MeshBasicMaterial({ map: signTex }));
      for (const [signS, flip, sideLat] of [
        [archStart - 6, 0, 5.5],
        [archEnd + 6, Math.PI, -5.5],
      ] as const) {
        const sp = getTrackPoseAt(signS, 'den_bosch');
        const rLen = Math.hypot(sp.tz, sp.tx) || 1;
        const rx = -sp.tz / rLen;
        const rz = sp.tx / rLen;
        const sign = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 1.15, 0.22)), signMat);
        sign.position.set(sp.x + rx * sideLat, sp.y + 3.2, sp.z + rz * sideLat);
        sign.rotation.y = -sp.yaw + flip;
        group.add(sign);
      }

      const barge = new THREE.Group();
      const hull = new THREE.Mesh(track(new THREE.BoxGeometry(52, 2.6, 9.2)), darkSteelMat);
      hull.position.y = 1.3;
      const wheelhouse = new THREE.Mesh(track(new THREE.BoxGeometry(6, 3.8, 7.2)), whitePostMat);
      wheelhouse.position.set(18, 4.0, 0);
      barge.add(hull, wheelhouse);
      barge.position.set(pRiv.x + 70, 0.2, pRiv.z - 22);
      barge.rotation.y = -pRiv.yaw;
      group.add(barge);
    };

    buildMajorRiverArchBridge(38010, 37600, 38420, 37735, 38285, 420, 26.0, 'Waal Spoorbrug', 'Rivier de Waal');
    buildMajorRiverArchBridge(47840, 47500, 48180, 47635, 48045, 290, 22.0, 'Maas Spoorbrug', 'Rivier de Maas');
  }

  // === 5. ANIMATED AHOB RAILROAD CROSSINGS & CONTINUOUS HORIZON ROADS WITH TRAFFIC ===
  const crossings: BuiltCrossing[] = [];
  const roadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.crossingRoadMap,
      color: 0xffffff,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const plazaPavingMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.9,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const canopyGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.44,
      roughness: 0.14,
      metalness: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const longRoadTex = track(textures.crossingRoadMap.clone());
  longRoadTex.repeat.set(42, 1);
  longRoadTex.needsUpdate = true;
  const longRoadMat = track(
    new THREE.MeshStandardMaterial({
      map: longRoadTex,
      color: 0xffffff,
      roughness: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const parallelRoadTex = track(textures.crossingRoadMap.clone());
  parallelRoadTex.repeat.set(1, 1);
  parallelRoadTex.needsUpdate = true;
  const parallelRoadMat = track(
    new THREE.MeshStandardMaterial({
      map: parallelRoadTex,
      color: 0xffffff,
      roughness: 0.86,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const barrierMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.barrierStripeMap,
      color: 0xffffff,
      roughness: 0.45,
    }),
  );

  // Shared 3D Vehicle Geometries & Materials (cars & delivery vans)
  const carColors = [0xdc2626, 0x2563eb, 0xf8fafc, 0x334155, 0xeab308, 0x059669, 0x7c3aed, 0x94a3b8];
  const carMats = carColors.map((hex) =>
    track(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.36, metalness: 0.28 })),
  );
  const carBodyGeo = track(new THREE.BoxGeometry(4.2, 0.82, 1.85));
  const carCabinGeo = track(new THREE.BoxGeometry(2.15, 0.66, 1.58));
  const vanBodyGeo = track(new THREE.BoxGeometry(4.8, 1.38, 1.98));
  const carWheelGeo = track(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10));
  carWheelGeo.rotateX(Math.PI / 2);
  const carWindshieldMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2, metalness: 0.5 }));
  const headlightCarMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfef08a, emissiveIntensity: 1.4 }),
  );
  const taillightCarMat = track(
    new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.1 }),
  );

  const buildVehicleMesh = (colorIndex: number, isVan: boolean): THREE.Group => {
    const v = new THREE.Group();
    const mat = carMats[colorIndex % carMats.length];
    if (isVan) {
      const body = new THREE.Mesh(vanBodyGeo, mat);
      body.position.y = 0.96;
      const cabWin = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.54, 1.65)), carWindshieldMat);
      cabWin.position.set(2.38, 1.3, 0);
      v.add(body, cabWin);
    } else {
      const body = new THREE.Mesh(carBodyGeo, mat);
      body.position.y = 0.62;
      const cabin = new THREE.Mesh(carCabinGeo, mat);
      cabin.position.set(-0.22, 1.32, 0);
      const frontWin = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.5, 1.42)), carWindshieldMat);
      frontWin.position.set(0.86, 1.28, 0);
      v.add(body, cabin, frontWin);
    }
    for (const wx of [-1.3, 1.3]) {
      for (const wz of [-0.9, 0.9]) {
        const w = new THREE.Mesh(carWheelGeo, darkSteelMat);
        w.position.set(wx, 0.32, wz);
        v.add(w);
      }
    }
    const frontX = isVan ? 2.41 : 2.11;
    const rearX = -frontX;
    for (const lz of [-0.62, 0.62]) {
      const hl = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.16, 0.28)), headlightCarMat);
      hl.position.set(frontX, 0.62, lz);
      const tl = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.16, 0.28)), taillightCarMat);
      tl.position.set(rearX, 0.64, lz);
      v.add(hl, tl);
    }
    return v;
  };

  interface LocalMovingRoad {
    track: RoadTrafficTrack;
    meshes: THREE.Group[];
    crossingIndex: number | null;
    crossingId: string | null;
    yBase: number;
  }
  const localMovingRoads: LocalMovingRoad[] = [];

  for (let crIdx = 0; crIdx < CROSSINGS_FULL.length; crIdx++) {
    const cr = CROSSINGS_FULL[crIdx];
    const crBranch: CorridorBranch = cr.branch === 'den_bosch' ? 'den_bosch' : 'tiel';
    const p = getTrackPoseAt(cr.distanceM, crBranch);
    const tc = getTrackCountAt(cr.distanceM, crBranch);
    const postDist = tc === 4 ? 10.6 : tc === 1 ? 3.8 : 6.4;

    const crGroup = new THREE.Group();
    crGroup.position.set(p.x, p.y, p.z);
    crGroup.rotation.y = -p.yaw + cr.roadAngleRad;

    // Continuous 1800m road reaching all the way past the fog horizon
    const roadMesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1800, cr.roadWidthM)),
      longRoadMat,
    );
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.y = 0.14;
    roadMesh.receiveShadow = true;
    crGroup.add(roadMesh);

    const barriers: THREE.Object3D[] = [];
    const leftLamps: THREE.MeshStandardMaterial[] = [];
    const rightLamps: THREE.MeshStandardMaterial[] = [];

    for (const side of [-1, 1]) {
      const postX = side * postDist;
      const postZ = side * (cr.roadWidthM * 0.46);

      // White road stop line ("stopstreep") cleanly outside the AHOB barrier
      const stopLine = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.55, cr.roadWidthM * 0.64)),
        whitePostMat,
      );
      stopLine.rotation.x = -Math.PI / 2;
      stopLine.position.set(side * (postDist + 1.5), 0.16, 0);
      crGroup.add(stopLine);

      const postGroup = new THREE.Group();
      postGroup.position.set(postX, 0.1, postZ);

      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.13, 3.3, 10)), whitePostMat);
      pole.position.y = 1.65;
      postGroup.add(pole);

      const backing = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.72, 1.15)), darkSteelMat);
      backing.position.set(0, 2.75, 0);
      postGroup.add(backing);

      const lMat = track(new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0 }));
      const rMat = track(new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0 }));
      leftLamps.push(lMat);
      rightLamps.push(rMat);

      const lampGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 12));
      lampGeo.rotateZ(Math.PI / 2);
      const lamp1 = new THREE.Mesh(lampGeo, lMat);
      lamp1.position.set(side * 0.06, 2.75, -0.32);
      const lamp2 = new THREE.Mesh(lampGeo, rMat);
      lamp2.position.set(side * 0.06, 2.75, 0.32);
      postGroup.add(lamp1, lamp2);

      for (const ang of [Math.PI / 4, -Math.PI / 4]) {
        const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.95, 0.18)), andreaskruisRedMat);
        blade.position.set(0, 3.55, 0);
        blade.rotation.x = ang;
        postGroup.add(blade);
      }

      const barrierMechanism = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 1.1, 0.45)), galvSteelMat);
      barrierMechanism.position.set(0, 0.55, -side * 0.65);
      postGroup.add(barrierMechanism);

      const barrierPivot = new THREE.Group();
      barrierPivot.position.set(0, 1.0, -side * 0.65);
      const armLen = cr.roadWidthM * 0.68;
      const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.1, 0.14, armLen)), barrierMat);
      arm.position.set(0, 0, -side * armLen * 0.5);
      const cw = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.28, 0.85)), andreaskruisRedMat);
      cw.position.set(0, 0, side * 0.55);
      barrierPivot.add(arm, cw);
      postGroup.add(barrierPivot);
      barriers.push(barrierPivot);

      crGroup.add(postGroup);
    }

    // Live Moving Two-Lane Car Traffic that stops behind the barrier when closed and resumes on green!
    const crTraffic = createRoadCarTrack({
      id: cr.id,
      halfLengthM: 460,
      laneOffsetM: 2.25,
      crossingId: cr.id,
      stopOffsetM: postDist + 1.6,
      carCount: 28,
      seed: 1200 + crIdx * 97,
    });
    const crCarMeshes = crTraffic.cars.map((car) => {
      const m = buildVehicleMesh(car.colorIndex, car.isVan);
      m.position.set(car.posM, 0.14, car.lane * crTraffic.laneOffsetM);
      m.rotation.y = car.lane === 1 ? 0 : Math.PI;
      crGroup.add(m);
      return m;
    });
    localMovingRoads.push({
      track: crTraffic,
      meshes: crCarMeshes,
      crossingIndex: crIdx,
      crossingId: cr.id,
      yBase: 0.14,
    });

    group.add(crGroup);
    crossings.push({
      id: cr.id,
      distanceM: cr.distanceM,
      branch: cr.branch,
      barriers,
      leftLamps,
      rightLamps,
    });
  }

  // === 5b. RAIL-OVER-ROAD UNDERPASSES & CONTINUOUS PARALLEL REGIONAL ROADS WITH MOVING TRAFFIC ===
  const addMovingCrossRoad = (
    id: string,
    s: number,
    widthM: number,
    angleOffset: number,
    carCount: number,
    laneOff: number,
    seed: number,
    branch: CorridorBranch = 'tiel',
  ): THREE.Group => {
    const pR = getTrackPoseAt(s, branch);
    const rGroup = new THREE.Group();
    rGroup.position.set(pR.x, 0, pR.z);
    rGroup.rotation.y = -pR.yaw + angleOffset;

    const rMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(1800, widthM)), longRoadMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.y = 0.04;
    rMesh.receiveShadow = true;
    rGroup.add(rMesh);

    const rTrack = createRoadCarTrack({
      id,
      halfLengthM: 600,
      laneOffsetM: laneOff,
      crossingId: null,
      carCount,
      seed,
    });
    const meshes = rTrack.cars.map((car) => {
      const m = buildVehicleMesh(car.colorIndex, car.isVan);
      m.position.set(car.posM, 0.04, car.lane * rTrack.laneOffsetM);
      m.rotation.y = car.lane === 1 ? 0 : Math.PI;
      rGroup.add(m);
      return m;
    });
    localMovingRoads.push({ track: rTrack, meshes, crossingIndex: null, crossingId: null, yBase: 0.04 });
    group.add(rGroup);
    return rGroup;
  };

  // 1) Utrecht Vaartsche Rijn -> Lunetten Rail Overpasses: Local Boulevard (2350m) + A27/A12 Motorway UNDER the Tracks (2760m)
  for (const [ovId, ovS, ovW, ovAng, ovCars, ovLane, ovSeed, abutOff] of [
    ['overpass_lunetten_local', 2350, 18, 0.14, 14, 4.0, 2350, 11.4],
    ['overpass_lunetten_a27', 2760, 28, 0.2, 24, 6.2, 2760, 16.5],
  ] as const) {
    const ovGroup = addMovingCrossRoad(ovId, ovS, ovW, ovAng, ovCars, ovLane, ovSeed);
    for (const abutZ of [-abutOff, abutOff]) {
      const capBeam = new THREE.Mesh(track(new THREE.BoxGeometry(19.6, 0.9, 2.2)), concreteMat);
      capBeam.position.set(0, 5.05, abutZ);
      ovGroup.add(capBeam);
      for (const px of [-6.8, 0, 6.8]) {
        const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.88, 4.8, 10)), concreteMat);
        col.position.set(px, 2.4, abutZ);
        const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.5, 2.5)), concreteMat);
        plinth.position.set(px, 0.25, abutZ);
        ovGroup.add(col, plinth);
      }
    }
    if (ovId === 'overpass_lunetten_a27') {
      // Median crash barrier & highway lamp standards along A27 passing beneath the railway viaduct
      const medianBarrier = new THREE.Mesh(track(new THREE.BoxGeometry(1600, 0.72, 0.45)), galvSteelMat);
      medianBarrier.position.set(0, 0.38, 0);
      ovGroup.add(medianBarrier);
      for (const lx of [-110, -70, -32, 32, 70, 110]) {
        const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.12, 7.2, 6)), galvSteelMat);
        pole.position.set(lx, 3.6, 0);
        const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.14, 4.4)), galvSteelMat);
        arm.position.set(lx, 7.1, 0);
        ovGroup.add(pole, arm);
      }
    } else {
      for (const lx of [-85, -45, -18, 18, 45, 85]) {
        const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 6)), galvSteelMat);
        pole.position.set(lx, 3.1, 10.6);
        ovGroup.add(pole);
      }
    }
  }

  // 2) Culemborg Spoordijk Road Underpass Tunnel (Rijksstraatweg passing cleanly under the 10.6m dike at s = 19650m)
  {
    const tunGroup = addMovingCrossRoad('underpass_culemborg', 19650, 14, 0, 12, 3.1, 19650);
    const tunRoof = new THREE.Mesh(track(new THREE.BoxGeometry(28, 1.4, 24)), concreteMat);
    tunRoof.position.set(0, 9.75, 0);
    tunGroup.add(tunRoof);
    for (const wallZ of [-9.5, 9.5]) {
      const tWall = new THREE.Mesh(track(new THREE.BoxGeometry(28, 9.8, 2.2)), concreteMat);
      tWall.position.set(0, 4.9, wallZ);
      tunGroup.add(tWall);
    }
  }

  // 3) Horizon-Reaching Cross-Corridor Connector Roads strictly UNDER viaducts/bridges or past buffer ends (NO tracks crossed at grade!)
  for (const [cId, cs, cw, ca, cc, cSeed, cBranch] of [
    ['road_utrecht_vr', 1075, 13, -0.1, 10, 4102, 'tiel'],
    ['road_lunetten_feeder', 1620, 12, 0.12, 10, 4103, 'tiel'],
    ['road_kanaaldijk_n', 11970, 11, 0.34, 10, 4104, 'tiel'], // Beneath Spoorbrug Houten north approach span
    ['road_kanaaldijk_s', 12225, 11, 0.34, 10, 4105, 'tiel'], // Beneath Spoorbrug Houten south approach span
    ['road_lekdijk_n', 17680, 11, 0.15, 10, 4106, 'tiel'],    // Beneath Spoorbrug Culemborg north river piers
    ['road_lekdijk_s', 18215, 12, 0.08, 10, 4107, 'tiel'],    // Beneath Spoorbrug Culemborg south river piers
    ['road_geldermalsen_ring', 30760, 12, -0.06, 10, 4108, 'tiel'], // Beneath Linge bridge span
    ['road_tiel_ring', 42860, 13, 0.05, 10, 4110, 'tiel'],    // Past Tiel terminal buffer stops
    ['road_waaldijk_n', 37670, 12, 0.16, 10, 4111, 'den_bosch'], // Beneath Waal Spoorbrug north approach
    ['road_waaldijk_s', 38350, 12, 0.08, 10, 4112, 'den_bosch'], // Beneath Waal Spoorbrug south approach
    ['road_maasdijk_n', 47560, 11, -0.1, 10, 4113, 'den_bosch'], // Beneath Maas Spoorbrug north approach
    ['road_maasdijk_s', 48120, 11, 0.1, 10, 4114, 'den_bosch'],  // Beneath Maas Spoorbrug south approach
    ['road_den_bosch_ring', 53560, 14, 0.04, 12, 4115, 'den_bosch'], // Past 's-Hertogenbosch terminus buffers
  ] as const) {
    addMovingCrossRoad(cId, cs, cw, ca, cc, 2.6, cSeed, cBranch);
  }

  // 4) Continuous Spline-Following Parallel Regional Roads ("Parallelwegen") strictly OUTSIDE station buildings & yards!
  interface ParallelRoadDef {
    id: string;
    startS: number;
    endS: number;
    latOffset: number;
    carCount: number;
    seed: number;
    branch?: CorridorBranch;
  }
  const PARALLEL_ROADS: ParallelRoadDef[] = [
    { id: 'par_utrecht_east', startS: -220, endS: 1080, latOffset: 96, carCount: 10, seed: 501 },
    { id: 'par_houten_west', startS: 1620, endS: 11860, latOffset: -56, carCount: 22, seed: 502 },
    { id: 'par_schalkwijk_east', startS: 12360, endS: 17540, latOffset: 54, carCount: 14, seed: 503 },
    { id: 'par_culemborg_east', startS: 18380, endS: 30410, latOffset: 58, carCount: 24, seed: 504 },
    { id: 'par_tiel_west', startS: 31065, endS: 42820, latOffset: -52, carCount: 20, seed: 505, branch: 'tiel' },
    { id: 'par_zaltbommel_west', startS: 31300, endS: 37540, latOffset: -54, carCount: 16, seed: 506, branch: 'den_bosch' },
    { id: 'par_hedel_east', startS: 38490, endS: 47420, latOffset: 56, carCount: 18, seed: 507, branch: 'den_bosch' },
    { id: 'par_denbosch_west', startS: 48260, endS: 52520, latOffset: -54, carCount: 14, seed: 508, branch: 'den_bosch' },
  ];

  interface ParallelMovingRoad {
    def: ParallelRoadDef;
    midS: number;
    track: RoadTrafficTrack;
    meshes: THREE.Group[];
  }
  const parallelMovingRoads: ParallelMovingRoad[] = [];

  for (const pr of PARALLEL_ROADS) {
    const prBranch: CorridorBranch = pr.branch ?? 'tiel';
    const ribbonGeo = track(
      buildGroundLateralRibbonGeometry(
        pr.startS,
        pr.endS,
        14,
        () => pr.latOffset - 5.2,
        () => pr.latOffset + 5.2,
        0.04,
        0.032,
        prBranch,
      ),
    );
    const ribbonMesh = new THREE.Mesh(ribbonGeo, parallelRoadMat);
    ribbonMesh.receiveShadow = true;
    group.add(ribbonMesh);

    const halfLen = (pr.endS - pr.startS) * 0.5;
    const midS = (pr.startS + pr.endS) * 0.5;
    const pTrack = createRoadCarTrack({
      id: pr.id,
      halfLengthM: halfLen,
      laneOffsetM: 2.2,
      crossingId: null,
      carCount: pr.carCount,
      seed: pr.seed,
    });
    const meshes = pTrack.cars.map((car) => {
      const m = buildVehicleMesh(car.colorIndex, car.isVan);
      const carS = midS + car.posM;
      const pose = getTrackPoseAt(carS, prBranch);
      const rLen = Math.hypot(pose.tz, pose.tx) || 1;
      const rx = -pose.tz / rLen;
      const rz = pose.tx / rLen;
      m.position.set(
        pose.x + rx * (pr.latOffset + car.lane * pTrack.laneOffsetM),
        0.04,
        pose.z + rz * (pr.latOffset + car.lane * pTrack.laneOffsetM),
      );
      m.rotation.y = -pose.yaw + (car.lane === 1 ? Math.PI / 2 : -Math.PI / 2);
      group.add(m);
      return m;
    });
    parallelMovingRoads.push({ def: pr, midS, track: pTrack, meshes });
  }

  // === 6. NS TRACKSIDE SIGNALS (ALL 21 UTRECHT TRACKS + FULL ROUTE SIGNALS, CLEAR OF TRACKS!) ===
  // Dutch 3-aspect vertical signal head (Green top, Orange mid, Red bottom) + '6' numeral box below
  const signals: BuiltSignal[] = [];
  const sixNumTex = track(createSignalNumeralTexture('6'));
  const bulbGeo = track(new THREE.SphereGeometry(0.125, 10, 10));
  const headBoxGeo = track(new THREE.BoxGeometry(0.58, 1.56, 0.28));
  const sixBoxGeo = track(new THREE.BoxGeometry(0.5, 0.5, 0.26));
  const sixFaceGeo = track(new THREE.PlaneGeometry(0.42, 0.42));

  const createSignalHeadUnit = (
    parent: THREE.Object3D,
    localX: number,
    baseY: number,
    distM: number,
    speedLimitKmh: number,
    id: string | null,
    signalDirection?: 1 | -1,
    trackRole?: TrackRole,
    branch?: 'common' | CorridorBranch,
  ) => {
    const greenMat = track(
      new THREE.MeshStandardMaterial({ color: 0x052e16, emissive: 0x22c55e, emissiveIntensity: 2.3 }),
    );
    const orangeMat = track(
      new THREE.MeshStandardMaterial({ color: 0x431407, emissive: 0xf97316, emissiveIntensity: 0 }),
    );
    const redMat = track(
      new THREE.MeshStandardMaterial({ color: 0x450a0a, emissive: 0xef4444, emissiveIntensity: 0 }),
    );
    const sixMat = track(
      new THREE.MeshStandardMaterial({
        map: sixNumTex,
        color: 0xffffff,
        emissiveMap: sixNumTex,
        emissive: 0xfef08a,
        emissiveIntensity: 0,
      }),
    );

    const head = new THREE.Mesh(headBoxGeo, darkSteelMat);
    head.position.set(localX, baseY + 1.06, 0);

    const gBulb = new THREE.Mesh(bulbGeo, greenMat);
    gBulb.position.set(localX, baseY + 1.54, 0.15);
    const oBulb = new THREE.Mesh(bulbGeo, orangeMat);
    oBulb.position.set(localX, baseY + 1.06, 0.15);
    const rBulb = new THREE.Mesh(bulbGeo, redMat);
    rBulb.position.set(localX, baseY + 0.58, 0.15);

    const gBulbBack = new THREE.Mesh(bulbGeo, greenMat);
    gBulbBack.position.set(localX, baseY + 1.54, -0.15);
    const oBulbBack = new THREE.Mesh(bulbGeo, orangeMat);
    oBulbBack.position.set(localX, baseY + 1.06, -0.15);
    const rBulbBack = new THREE.Mesh(bulbGeo, redMat);
    rBulbBack.position.set(localX, baseY + 0.58, -0.15);

    const sixHousing = new THREE.Mesh(sixBoxGeo, darkSteelMat);
    sixHousing.position.set(localX, baseY, 0);
    const sixFaceFront = new THREE.Mesh(sixFaceGeo, sixMat);
    sixFaceFront.position.set(localX, baseY, 0.135);
    const sixFaceBack = new THREE.Mesh(sixFaceGeo, sixMat);
    sixFaceBack.position.set(localX, baseY, -0.135);
    sixFaceBack.rotation.y = Math.PI;

    parent.add(
      head,
      gBulb,
      oBulb,
      rBulb,
      gBulbBack,
      oBulbBack,
      rBulbBack,
      sixHousing,
      sixFaceFront,
      sixFaceBack,
    );
    signals.push({
      id,
      distanceM: distM,
      speedLimitKmh,
      branch,
      signalDirection,
      trackRole,
      greenMat,
      orangeMat,
      redMat,
      sixMat,
    });
  };

  const addSignalMesh = (
    wx: number,
    wy: number,
    wz: number,
    yaw: number,
    distM: number,
    speedLimitKmh: number,
    id: string | null,
    signalDirection?: 1 | -1,
    trackRole?: TrackRole,
    branch?: 'common' | CorridorBranch,
  ) => {
    const sigGroup = new THREE.Group();
    sigGroup.position.set(wx, wy, wz);
    sigGroup.rotation.y = -yaw;

    const mast = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 4.9, 0.18)), darkSteelMat);
    mast.position.y = 2.45;
    sigGroup.add(mast);

    createSignalHeadUnit(sigGroup, 0, 3.12, distM, speedLimitKmh, id, signalDirection, trackRole, branch);
    group.add(sigGroup);
  };

  const addSignalPortalGantry = (
    s: number,
    speedLimitKmh: number,
    id: string,
  ) => {
    const p = getTrackPoseAt(s);
    const bounds = getCorridorTrackBoundsAt(s);
    const leftLegLat = bounds.minLat - 2.65;
    const rightLegLat = bounds.maxLat + 2.65;
    const spanW = rightLegLat - leftLegLat;
    const midLat = (leftLegLat + rightLegLat) * 0.5;

    const gantry = new THREE.Group();
    gantry.position.set(p.x, p.y, p.z);
    gantry.rotation.y = -p.yaw;

    const legGeo = track(new THREE.BoxGeometry(0.24, 7.65, 0.24));
    const leftLeg = new THREE.Mesh(legGeo, darkSteelMat);
    leftLeg.position.set(leftLegLat, 3.825, 0);
    const rightLeg = new THREE.Mesh(legGeo, darkSteelMat);
    rightLeg.position.set(rightLegLat, 3.825, 0);

    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(spanW + 0.36, 0.34, 0.3)), darkSteelMat);
    beam.position.set(midLat, 7.55, 0);
    gantry.add(leftLeg, rightLeg, beam);

    // Mount dedicated overhead signal heads above BOTH Sprinter tracks AND Intercity tracks!
    const headBaseY = 5.88;
    const trackHeads: Array<{ role: TrackRole; dir: 1 | -1 }> = [
      { role: 'ic_left', dir: -1 },
      { role: 'spr_left', dir: -1 },
      { role: 'spr_right', dir: 1 },
      { role: 'ic_right', dir: 1 },
    ];
    const dropGeo = track(new THREE.BoxGeometry(0.12, 0.45, 0.12));
    const placedLats: number[] = [];
    for (const th of trackHeads) {
      const hLat = getTrackLateralOffset(s, th.role);
      // Skip duplicate merged head at the exact end of Houten Castellum 4->2 switch
      if (placedLats.some((prev) => Math.abs(prev - hLat) < 0.7)) continue;
      placedLats.push(hLat);
      const dropPost = new THREE.Mesh(dropGeo, darkSteelMat);
      dropPost.position.set(hLat, 7.25, 0);
      gantry.add(dropPost);
      createSignalHeadUnit(gantry, hLat, headBaseY, s, speedLimitKmh, id, th.dir, th.role);
    }

    group.add(gantry);
  };

  // Every one of the 21 Utrecht Centraal tracks gets a dedicated platform-exit signal strictly off the rails!
  const yardRolesByTrack: Partial<Record<number, { role: TrackRole; dir: 1 | -1; id: string | null }>> = {
    11: { role: 'ic_left', dir: -1, id: null },
    12: { role: 'spr_left', dir: -1, id: null },
    14: { role: 'spr_right', dir: 1, id: 'sig_plat_utrecht_centraal_s' },
    15: { role: 'ic_right', dir: 1, id: 'sig_plat_utrecht_centraal_s' },
  };
  for (const yt of UTRECHT_YARD_TRACKS) {
    const s = yt.signalAtM;
    const p = getTrackPoseAt(s);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;
    const lat = yt.getLateralAt(s) + yt.signalLateralOffset;
    const meta = yardRolesByTrack[yt.trackNumber];
    addSignalMesh(
      p.x + rx * lat,
      p.y,
      p.z + rz * lat,
      p.yaw,
      s,
      80,
      meta ? meta.id : null,
      meta?.dir,
      meta?.role ?? 'single',
    );
  }

  for (const sig of SIGNALS_FULL) {
    const sigBranch: CorridorBranch = sig.branch === 'den_bosch' ? 'den_bosch' : 'tiel';
    if (getTrackCountAt(sig.distanceM, sigBranch) === 4 && sig.distanceM > 220) {
      // 4-track Utrecht <-> Houten Castellum corridor: overhead gantries give Sprinter & IC tracks independent signals!
      addSignalPortalGantry(sig.distanceM, sig.speedLimitKmh, sig.id);
    } else {
      const p = getTrackPoseAt(sig.distanceM, sigBranch);
      const bounds = getCorridorTrackBoundsAt(sig.distanceM, sigBranch);
      const rLen = Math.hypot(p.tz, p.tx) || 1;
      const rx = -p.tz / rLen;
      const rz = p.tx / rLen;
      // At Geldermalsen 9-track island station, mount main line T5/T6 signals on the central island platform (0 +- 2.15m)
      const isGdm = sig.stationId === 'geldermalsen';
      const rightLat = isGdm
        ? getTrackLateralOffset(sig.distanceM, 'ic_right', sigBranch) - 2.25
        : bounds.maxLat + 2.65;
      addSignalMesh(
        p.x + rx * rightLat,
        p.y,
        p.z + rz * rightLat,
        p.yaw,
        sig.distanceM,
        sig.speedLimitKmh,
        sig.id,
        1,
        'ic_right',
        sig.branch,
      );
      if (getTrackCountAt(sig.distanceM, sigBranch) === 2) {
        const leftLat = isGdm
          ? getTrackLateralOffset(sig.distanceM, 'ic_left', sigBranch) + 2.25
          : bounds.minLat - 2.65;
        addSignalMesh(
          p.x + rx * leftLat,
          p.y,
          p.z + rz * leftLat,
          p.yaw,
          sig.distanceM,
          sig.speedLimitKmh,
          sig.id,
          -1,
          'ic_left',
          sig.branch,
        );
      }
    }
  }

  // Extra yard platform exit signals at Geldermalsen (Tracks 1..4,7..9) & 's-Hertogenbosch (Tracks 1..12)
  for (const gt of GELDERMALSEN_YARD_TRACKS) {
    if (gt.trackNumber === 5 || gt.trackNumber === 6) continue;
    const s = 30188;
    const p = getTrackPoseAt(s, 'tiel');
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;
    const lat = gt.getLateralAt(s) + (gt.trackNumber <= 4 ? -2.2 : 2.2);
    addSignalMesh(p.x + rx * lat, p.y, p.z + rz * lat, p.yaw, s, 80, null, gt.trackNumber <= 4 ? -1 : 1, 'ic_right', 'common');
  }
  for (const dt of DEN_BOSCH_YARD_TRACKS) {
    if (dt.trackNumber === 6 || dt.trackNumber === 7) continue;
    const s = 52982;
    const p = getTrackPoseAt(s, 'den_bosch');
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;
    const lat = dt.getLateralAt(s) + (dt.trackNumber % 2 === 1 ? -2.2 : 2.2);
    addSignalMesh(p.x + rx * lat, p.y, p.z + rz * lat, p.yaw, s, 60, null, -1, 'ic_left', 'den_bosch');
  }

  // === 7. ALL 11 DUTCH STATIONS (ISLAND & SIDE PLATFORMS + GELDERMALSEN 3 PERRONS + DEN BOSCH 5 PERRONS) ===
  const platformMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.platformMap,
      color: 0xffffff,
      roughness: 0.85,
    }),
  );
  const shelterGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.14,
      metalness: 0.18,
      transparent: true,
      opacity: 0.45,
    }),
  );
  const stopBoardMat = track(
    new THREE.MeshStandardMaterial({ color: 0x003082, emissive: 0x003082, emissiveIntensity: 0.35 }),
  );

  const ovMagentaMat = track(
    new THREE.MeshStandardMaterial({ color: 0xec008c, roughness: 0.35 }),
  );
  const benchWoodMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 }),
  );
  const nsBlueTrimMat = track(
    new THREE.MeshStandardMaterial({ color: 0x003082, roughness: 0.35 }),
  );
  const lampGlowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfef3c7, emissiveIntensity: 1.4 }),
  );
  const archGreenGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7bc2b2,
      roughness: 0.16,
      metalness: 0.22,
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const archBlueGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.18,
      metalness: 0.32,
      transparent: true,
      opacity: 0.62,
    }),
  );
  const archWoodSoffitMat = track(
    new THREE.MeshStandardMaterial({ color: 0x9a5b25, roughness: 0.72, metalness: 0.04 }),
  );
  const archSlateMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.64, metalness: 0.34 }),
  );
  const archCreamStoneMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe7dfd2, roughness: 0.78, metalness: 0.04 }),
  );
  const archSilverMetalMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd8dfe8, roughness: 0.36, metalness: 0.56 }),
  );
  const archWarmBrickMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.brickWindowsMap,
      color: 0xd98a73,
      roughness: 0.82,
      metalness: 0.04,
    }),
  );
  const archBuffBrickMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.brickWindowsMap,
      color: 0xe3c39d,
      roughness: 0.8,
      metalness: 0.04,
    }),
  );
  const archDarkBrickMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b2a26, roughness: 0.86, metalness: 0.04 }),
  );
  const cycleLaneRedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa6463b,
      roughness: 0.88,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const stationFoliageMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3f6e2d, roughness: 0.85 }),
  );
  const stationTrunkMat = track(
    new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }),
  );
  const archRedAccentMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 }),
  );

  const passengersByStation: PlatformPassenger[][] = [];
  const coatPalette = [0x1e3a8a, 0xbe123c, 0x0f766e, 0xd97706, 0x475569, 0x7c3aed];

  STATIONS_FULL.forEach((st: StationDef, stIdx: number) => {
    const stBranch: CorridorBranch = st.branch === 'den_bosch' ? 'den_bosch' : 'tiel';
    const p = getTrackPoseAt(st.distanceM, stBranch);
    const stGroup = new THREE.Group();
    stGroup.position.set(p.x, p.y, p.z);
    stGroup.rotation.y = -p.yaw;

    const { minS, maxS } = getPlatformBoundsS(st);

    // Define spline-following platform edges strictly clear of adjacent rails (min 1.62m from track centerline!)
    let leftEdgeFn: (s: number) => number;
    let rightEdgeFn: (s: number) => number;
    let oppLeftEdgeFn: ((s: number) => number) | null = null;
    let oppRightEdgeFn: ((s: number) => number) | null = null;
    let stopMarkerX = 2.35;
    let paxApproachOffset = 2.1;

    if (st.id === 'utrecht_centraal') {
      leftEdgeFn = (s) => getTrackLateralOffset(s, 'spr_right', stBranch) + 1.62;
      rightEdgeFn = (s) => getTrackLateralOffset(s, 'ic_right', stBranch) - 1.62;
      oppLeftEdgeFn = (s) => getTrackLateralOffset(s, 'ic_left', stBranch) + 1.62;
      oppRightEdgeFn = (s) => getTrackLateralOffset(s, 'spr_left', stBranch) - 1.62;
      stopMarkerX = 8.95;
      paxApproachOffset = -2.2;
    } else if (st.isIslandStation) {
      const roleL: TrackRole =
        st.id === 'geldermalsen' || st.id === 'tiel' || st.id === 'zaltbommel' || st.id === 's_hertogenbosch'
          ? 'ic_left'
          : 'spr_left';
      const roleR: TrackRole =
        st.id === 'geldermalsen' || st.id === 'tiel' || st.id === 'zaltbommel' || st.id === 's_hertogenbosch'
          ? 'ic_right'
          : 'spr_right';
      leftEdgeFn = (s) => getTrackLateralOffset(s, roleL, stBranch) + 1.62;
      rightEdgeFn = (s) => getTrackLateralOffset(s, roleR, stBranch) - 1.62;
      stopMarkerX = 2.35;
      paxApproachOffset = 2.2;
    } else {
      leftEdgeFn = (s) => getTrackLateralOffset(s, 'ic_right', stBranch) + 1.62;
      rightEdgeFn = (s) => getTrackLateralOffset(s, 'ic_right', stBranch) + 7.22;
      oppLeftEdgeFn = (s) => getTrackLateralOffset(s, 'ic_left', stBranch) - 7.22;
      oppRightEdgeFn = (s) => getTrackLateralOffset(s, 'ic_left', stBranch) - 1.62;
      stopMarkerX = 4.3;
      paxApproachOffset = -2.1;
    }

    const platCenterAtS = (s: number) => (leftEdgeFn(s) + rightEdgeFn(s)) * 0.5;
    const worldOnPlatform = (s: number, latOff = 0, dy = 0.92) => {
      const ps = getTrackPoseAt(s, stBranch);
      const rLen = Math.hypot(ps.tz, ps.tx) || 1;
      const rx = -ps.tz / rLen;
      const rz = ps.tx / rLen;
      const lat = platCenterAtS(s) + latOff;
      return {
        x: ps.x + rx * lat,
        y: ps.y + dy,
        z: ps.z + rz * lat,
        yaw: ps.yaw,
        rx,
        rz,
        baseY: ps.y,
      };
    };

    // Build curved spline-following 3D platform slab(s) so platforms bend with curved tracks and NEVER clip rails!
    const platMesh = new THREE.Mesh(
      track(buildCurvedPlatformGeometry(minS, maxS, 4, leftEdgeFn, rightEdgeFn, 0.92, 0.0, stBranch)),
      platformMat,
    );
    platMesh.receiveShadow = true;
    group.add(platMesh);

    if (oppLeftEdgeFn && oppRightEdgeFn) {
      const westPlat = new THREE.Mesh(
        track(buildCurvedPlatformGeometry(minS, maxS, 4, oppLeftEdgeFn, oppRightEdgeFn, 0.92, 0.0, stBranch)),
        platformMat,
      );
      westPlat.receiveShadow = true;
      group.add(westPlat);
    }

    // Yellow Stop Marker Boards (`STOP`) near both ends of the platform for driver reference
    for (const [mx, ms, mYaw] of [
      [stopMarkerX, maxS - 18, 0],
      [-stopMarkerX, minS + 18, Math.PI],
    ] as const) {
      const mp = getTrackPoseAt(ms, stBranch);
      const rLen = Math.hypot(mp.tz, mp.tx) || 1;
      const rx = -mp.tz / rLen;
      const rz = mp.tx / rLen;
      const stopPost = new THREE.Group();
      stopPost.position.set(mp.x + rx * mx, mp.y + 0.92, mp.z + rz * mx);
      stopPost.rotation.y = -mp.yaw + mYaw;
      const sPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 8)), galvSteelMat);
      sPole.position.y = 1.15;
      const sPlate = new THREE.Mesh(track(new THREE.BoxGeometry(0.7, 0.9, 0.08)), stopBoardMat);
      sPlate.position.y = 2.15;
      const sDiamond = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.42, 0.1)), nsYellowMat);
      sDiamond.position.y = 2.15;
      sDiamond.rotation.z = Math.PI / 4;
      stopPost.add(sPole, sPlate, sDiamond);
      group.add(stopPost);
    }

    // NS Blue Station Nameboards rotated 90 degrees (parallel to tracks!) placed along the curved platform centerline
    const signTex = track(createStationSignTexture(st.name, st.shortCode, maxAnisotropy));
    const signMat = track(new THREE.MeshBasicMaterial({ map: signTex }));
    for (const frac of [-0.36, -0.12, 0.12, 0.36]) {
      const sz = st.distanceM + st.platformLengthM * frac;
      const wp = worldOnPlatform(sz);
      const signGroup = new THREE.Group();
      signGroup.position.set(wp.x, wp.y, wp.z);
      signGroup.rotation.y = -wp.yaw + Math.PI / 2;

      const signBoard = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.95, 0.14)), signMat);
      signBoard.position.set(0, 2.18, 0);
      const leg1 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.25, 8)), galvSteelMat);
      leg1.position.set(-1.2, 1.12, 0);
      const leg2 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.25, 8)), galvSteelMat);
      leg2.position.set(1.2, 1.12, 0);
      signGroup.add(signBoard, leg1, leg2);
      group.add(signGroup);
    }

    // Culemborg: Concrete dike retaining walls & authentic 1970s concrete pavilion + dark-brick Culemborg clock tower!
    if (st.id === 'culemborg') {
      for (const [lFn, rFn] of [
        [leftEdgeFn, rightEdgeFn],
        [oppLeftEdgeFn!, oppRightEdgeFn!],
      ] as const) {
        const retMesh = new THREE.Mesh(
          track(buildCurvedPlatformGeometry(minS, maxS, 8, lFn, rFn, 0.0, -p.y - 0.3)),
          concreteMat,
        );
        group.add(retMesh);
      }

      const platCenterLat = platCenterAtS(st.distanceM);
      const groundY = -p.y;
      const culPlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(44, 86)), plazaPavingMat);
      culPlaza.rotation.x = -Math.PI / 2;
      culPlaza.position.set(platCenterLat + 30, groundY + 0.06, 6);
      stGroup.add(culPlaza);

      // Tall dark-brown brick Culemborg clock tower on north-left end (rising cleanly above the modernist roof!)
      const bldgX = platCenterLat + 25.5;
      const tower = new THREE.Mesh(track(new THREE.BoxGeometry(6.4, 16.8, 6.4)), archDarkBrickMat);
      tower.position.set(bldgX, groundY + 8.4, -13.2);
      stGroup.add(tower);

      const culTowerSignTex = track(createVerticalTowerSignTexture('Culemborg', '#3b2a26', '#f8fafc'));
      const culTowerSignMat = track(new THREE.MeshBasicMaterial({ map: culTowerSignTex }));
      for (const [txOff, tzOff, tYaw] of [
        [3.24, -1.0, Math.PI / 2],
        [-3.24, -1.0, -Math.PI / 2],
        [0, 3.24, 0],
      ] as const) {
        const towerSign = new THREE.Mesh(track(new THREE.PlaneGeometry(2.1, 7.6)), culTowerSignMat);
        towerSign.position.set(bldgX + txOff, groundY + 9.2, -13.2 + tzOff);
        towerSign.rotation.y = tYaw;
        stGroup.add(towerSign);
      }

      const culClockTex = track(createStationClockTexture(true));
      const culClockMat = track(new THREE.MeshBasicMaterial({ map: culClockTex }));
      for (const [cxOff, czOff, cYaw] of [
        [3.25, -1.4, Math.PI / 2],
        [-3.25, -1.4, -Math.PI / 2],
      ] as const) {
        const towerClock = new THREE.Mesh(track(new THREE.PlaneGeometry(1.9, 1.9)), culClockMat);
        towerClock.position.set(bldgX + cxOff, groundY + 14.2, -13.2 + czOff);
        towerClock.rotation.y = cYaw;
        stGroup.add(towerClock);
      }

      // Horizontal modernist cream/concrete upper box + continuous dark ribbon window with crisp red upper fascia stripe!
      const mainTopBeam = new THREE.Mesh(track(new THREE.BoxGeometry(8.4, 1.8, 34)), archCreamStoneMat);
      mainTopBeam.position.set(bldgX + 0.4, groundY + 10.6, 2.5);
      const mainMidSill = new THREE.Mesh(track(new THREE.BoxGeometry(8.4, 1.6, 34)), archCreamStoneMat);
      mainMidSill.position.set(bldgX + 0.4, groundY + 5.8, 2.5);
      const windowBand = new THREE.Mesh(track(new THREE.BoxGeometry(8.0, 2.6, 33.4)), carWindshieldMat);
      windowBand.position.set(bldgX + 0.4, groundY + 8.1, 2.5);
      const redStripe = new THREE.Mesh(track(new THREE.BoxGeometry(8.56, 0.42, 34.1)), archRedAccentMat);
      redStripe.position.set(bldgX + 0.4, groundY + 9.25, 2.5);
      const lowerLobby = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 5.0, 28)), concreteMat);
      lowerLobby.position.set(bldgX - 0.2, groundY + 2.5, 4.5);
      const lobbyGlass = new THREE.Mesh(track(new THREE.BoxGeometry(7.6, 3.6, 16)), shelterGlassMat);
      lobbyGlass.position.set(bldgX - 0.1, groundY + 2.1, 4.5);
      stGroup.add(mainTopBeam, mainMidSill, windowBand, redStripe, lowerLobby, lobbyGlass);

      // NS Blue logo badge on lower cream fascia right wing (both plaza and track-facing sides)
      const culNsTex = track(createStationFasciaTexture('', 'transparent', '#ffffff', true));
      const culNsMat = track(new THREE.MeshBasicMaterial({ map: culNsTex, transparent: true }));
      for (const [lxOff, lYaw] of [
        [4.65, Math.PI / 2],
        [-3.85, -Math.PI / 2],
      ] as const) {
        const culNsLogo = new THREE.Mesh(track(new THREE.PlaneGeometry(5.6, 1.1)), culNsMat);
        culNsLogo.position.set(bldgX + lxOff, groundY + 5.8, 12.2);
        culNsLogo.rotation.y = lYaw;
        stGroup.add(culNsLogo);
      }

      // Red pedestrian railings & stairs climbing the spoordijk up to platform
      const stairSteps = 16;
      for (let si = 0; si < stairSteps; si++) {
        const t = (si + 0.5) / stairSteps;
        const stepMesh = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.72, 4.0)), concreteMat);
        stepMesh.position.set(platCenterLat + 19.2 - t * 16.4, groundY + t * (p.y + 0.92), 21);
        stGroup.add(stepMesh);
      }
      const culSpanLen = Math.hypot(16.4, p.y + 0.92);
      const culSlopeAng = Math.atan2(p.y + 0.92, 16.4);
      for (const railZ of [18.95, 23.05]) {
        const culRail = new THREE.Mesh(track(new THREE.BoxGeometry(culSpanLen, 0.85, 0.12)), archRedAccentMat);
        culRail.position.set(platCenterLat + 11.0, groundY * 0.5 + 0.9, railZ);
        culRail.rotation.z = -culSlopeAng;
        stGroup.add(culRail);
      }
    }

    // Long Curved Platform Glass Canopy Shelter (skipped at Utrecht Centraal, Houten, Tiel & 's-Hertogenbosch where custom roof/poles apply)
    if (
      st.biome !== 'urban_hub' &&
      st.biome !== 'suburban_arch' &&
      st.id !== 's_hertogenbosch' &&
      st.id !== 'tiel'
    ) {
      const canopyHalf = Math.round(st.platformLengthM * 0.22);
      const cStart = st.distanceM - canopyHalf;
      const cEnd = st.distanceM + canopyHalf;
      const canopyRoof = new THREE.Mesh(
        track(
          buildLateralRibbonGeometry(
            cStart,
            cEnd,
            6,
            (s) => leftEdgeFn(s) + 0.35,
            (s) => rightEdgeFn(s) - 0.35,
            4.42,
            1,
            stBranch,
          ),
        ),
        shelterGlassMat,
      );
      const canopySpine = new THREE.Mesh(
        track(
          buildLateralRibbonGeometry(
            cStart,
            cEnd,
            6,
            (s) => platCenterAtS(s) - 0.2,
            (s) => platCenterAtS(s) + 0.2,
            4.3,
            1,
            stBranch,
          ),
        ),
        nsBlueTrimMat,
      );
      group.add(canopyRoof, canopySpine);

      for (let ps = cStart + 8; ps <= cEnd - 8; ps += 16) {
        const wp = worldOnPlatform(ps, 0, 2.65);
        const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 3.5, 8)), darkSteelMat);
        pillar.position.set(wp.x, wp.y, wp.z);
        group.add(pillar);
      }
    }

    // Overhead Digital NS CTA Departure Displays along curved platform
    const ctaDest =
      st.id === 's_hertogenbosch'
        ? 'Utrecht Centraal (IC)'
        : st.id === 'zaltbommel'
          ? "'s-Hertogenbosch"
          : st.id === 'tiel'
            ? 'Utrecht Centraal'
            : 'Tiel / Den Bosch';
    const ctaTex = track(
      createCtaDisplayTexture(
        st.name,
        st.id === 'culemborg' ||
          st.id === 'geldermalsen' ||
          st.id === 'utrecht_centraal' ||
          st.id === 's_hertogenbosch'
          ? 'Intercity'
          : 'Sprinter',
        ctaDest,
      ),
    );
    const ctaMat = track(new THREE.MeshBasicMaterial({ map: ctaTex }));
    for (const cOff of [-22, 22]) {
      const wp = worldOnPlatform(st.distanceM + cOff, 0, 3.68);
      const ctaGroup = new THREE.Group();
      ctaGroup.position.set(wp.x, wp.y, wp.z);
      ctaGroup.rotation.y = -wp.yaw;
      const ctaHousing = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.78, 0.18)), nsBlueTrimMat);
      const ctaFront = new THREE.Mesh(track(new THREE.PlaneGeometry(1.62, 0.68)), ctaMat);
      ctaFront.position.z = 0.095;
      const ctaBack = new THREE.Mesh(track(new THREE.PlaneGeometry(1.62, 0.68)), ctaMat);
      ctaBack.position.z = -0.095;
      ctaBack.rotation.y = Math.PI;
      ctaGroup.add(ctaHousing, ctaFront, ctaBack);
      group.add(ctaGroup);
    }

    // Platform Details: OV-chipkaart Poles, NS Benches, Glass Waiting Abris & Lampposts along curved centerline
    for (const ovOff of [-st.platformLengthM * 0.4, st.platformLengthM * 0.4]) {
      const wp = worldOnPlatform(st.distanceM + ovOff, 0, 0.92);
      const ovGroup = new THREE.Group();
      ovGroup.position.set(wp.x, wp.y, wp.z);
      ovGroup.rotation.y = -wp.yaw;
      const ovPole = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 1.45, 0.24)), nsYellowMat);
      ovPole.position.y = 0.72;
      const ovReader = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.34, 0.28)), ovMagentaMat);
      ovReader.position.y = 1.23;
      ovGroup.add(ovPole, ovReader);
      group.add(ovGroup);
    }

    for (const bOff of [-44, -14, 16, 46]) {
      const bs = st.distanceM + bOff;
      if (st.biome === 'urban_hub' && bs >= -16 && bs <= 64) continue;
      const wp = worldOnPlatform(bs, 0, 0.92);
      const benchGroup = new THREE.Group();
      benchGroup.position.set(wp.x, wp.y, wp.z);
      benchGroup.rotation.y = -wp.yaw;
      const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 0.08, 2.4)), benchWoodMat);
      seat.position.y = 0.48;
      const back = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.45, 2.4)), nsBlueTrimMat);
      back.position.set(0, 0.75, 0);
      const legA = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.48, 0.12)), darkSteelMat);
      legA.position.set(0, 0.24, -0.95);
      const legB = legA.clone();
      legB.position.z = 0.95;
      benchGroup.add(seat, back, legA, legB);
      group.add(benchGroup);
    }

    for (const aOff of [-st.platformLengthM * 0.28, st.platformLengthM * 0.28]) {
      const wp = worldOnPlatform(st.distanceM + aOff, 0, 0.92);
      const abri = new THREE.Group();
      abri.position.set(wp.x, wp.y, wp.z);
      abri.rotation.y = -wp.yaw;
      const abriGlass = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 2.3, 4.4)), shelterGlassMat);
      abriGlass.position.y = 1.15;
      const abriTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.16, 4.8)), nsBlueTrimMat);
      abriTop.position.y = 2.38;
      abri.add(abriGlass, abriTop);
      group.add(abri);
    }

    for (let ls = minS + 14; ls <= maxS - 14; ls += 28) {
      if (st.biome === 'urban_hub' && ls >= -16 && ls <= 64) continue;
      const wp = worldOnPlatform(ls, 0, 0.92);
      const lamp = new THREE.Group();
      lamp.position.set(wp.x, wp.y, wp.z);
      lamp.rotation.y = -wp.yaw;
      if (st.id === 'tiel') {
        // Signature sleek T-shaped twin-arm platform lamps from Tiel photo
        const lPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.1, 4.6, 8)), archSlateMat);
        lPost.position.y = 2.3;
        const lArm = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 0.12, 0.24)), archSlateMat);
        lArm.position.y = 4.62;
        for (const bx of [-0.95, 0.95]) {
          const lBulb = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.08, 0.18)), lampGlowMat);
          lBulb.position.set(bx, 4.54, 0);
          lamp.add(lBulb);
        }
        lamp.add(lPost, lArm);
      } else {
        const lPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 6)), darkSteelMat);
        lPost.position.y = 2.2;
        const lArm = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.1, 0.26)), darkSteelMat);
        lArm.position.y = 4.36;
        const lBulb = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 0.08, 0.2)), lampGlowMat);
        lBulb.position.y = 4.29;
        lamp.add(lPost, lArm, lBulb);
      }
      group.add(lamp);
    }

    // Station-Specific Dutch Landmarks
    if (st.biome === 'urban_hub') {
      // Utrecht Centraal Ground-Level Platforms spanning Tracks 1..21 (-95.2..+64.2)
      const allUtrechtPlatXs = [-95.2, -79.4, -63.4, -47.4, -31.4, -10.8, 11.2, 32.4, 48.4, 64.2];
      for (const extraPlatX of [-95.2, -79.4, -63.4, -47.4, -31.4, 32.4, 48.4, 64.2]) {
        const xp = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 0.92, 420)), platformMat);
        xp.position.set(extraPlatX, 0.46, 80);
        xp.receiveShadow = true;
        stGroup.add(xp);
      }

      // Extended Sleek Curved Silver-Grey & Glazed Platform Canopies extending north & south from the Stationshal (matching photo!)
      for (const px of allUtrechtPlatXs) {
        for (const [cz, cLen] of [
          [-68, 102],
          [128, 120],
        ] as const) {
          const cap = new THREE.Mesh(track(new THREE.BoxGeometry(5.2, 0.18, cLen)), archSlateMat);
          cap.position.set(px, 4.68, cz);
          const capGlass = new THREE.Mesh(track(new THREE.BoxGeometry(4.0, 0.22, cLen - 2)), archBlueGlassMat);
          capGlass.position.set(px, 4.74, cz);
          stGroup.add(cap, capGlass);
          for (let pz = cz - cLen * 0.4; pz <= cz + cLen * 0.4; pz += 24) {
            const pCol = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.15, 3.85, 8)), galvSteelMat);
            pCol.position.set(px, 2.8, pz);
            stGroup.add(pCol);
          }
        }
      }

      // Partial Platform Roof ("dak") covering central section (z = -16..+68m) across Tracks 1..21
      const roofSpanW = 166;
      const roofSpanZ = 84;
      const roofCenterX = -15.5;
      const roofCenterZ = 26;
      const roofDeck = new THREE.Mesh(
        track(new THREE.BoxGeometry(roofSpanW, 0.42, roofSpanZ)),
        archSlateMat,
      );
      roofDeck.position.set(roofCenterX, 8.25, roofCenterZ);
      stGroup.add(roofDeck);

      for (const skyZ of [-4, 56]) {
        const sky = new THREE.Mesh(
          track(new THREE.BoxGeometry(roofSpanW - 8, 0.5, 8.5)),
          archBlueGlassMat,
        );
        sky.position.set(roofCenterX, 8.28, skyZ);
        stGroup.add(sky);
      }
      for (const trussZ of [-14, 12, 40, 66]) {
        const beam = new THREE.Mesh(track(new THREE.BoxGeometry(roofSpanW, 0.52, 0.62)), galvSteelMat);
        beam.position.set(roofCenterX, 7.86, trussZ);
        stGroup.add(beam);
        for (const px of allUtrechtPlatXs) {
          const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 7.0, 8)), galvSteelMat);
          col.position.set(px, 4.42, trussZ);
          stGroup.add(col);
        }
      }

      // Utrecht Centraal Overhead Stationshal Concourse & Signature Wavy Metallic "Golfdak"
      const hallW = 172;
      const hallD = 34;
      const hallCenterZ = 26;
      const hallBase = new THREE.Mesh(
        track(new THREE.BoxGeometry(hallW, 0.58, hallD)),
        archSlateMat,
      );
      hallBase.position.set(roofCenterX, 8.76, hallCenterZ);
      stGroup.add(hallBase);

      const hallGlowCore = new THREE.Mesh(
        track(new THREE.BoxGeometry(hallW - 6, 5.2, hallD - 4)),
        archBlueGlassMat,
      );
      hallGlowCore.position.set(roofCenterX, 11.7, hallCenterZ);
      const hallGlassShell = new THREE.Mesh(
        track(new THREE.BoxGeometry(hallW, 6.0, hallD)),
        shelterGlassMat,
      );
      hallGlassShell.position.set(roofCenterX, 12.05, hallCenterZ);
      stGroup.add(hallGlowCore, hallGlassShell);

      // Multi-wave metallic silver-slate golfdak arches + dark arch ribs for clear silhouette contrast
      for (let wx = -96; wx <= 64; wx += 22) {
        const wave = new THREE.Mesh(
          track(new THREE.CylinderGeometry(11.4, 11.4, hallD + 2.4, 16, 1, false, 0, Math.PI)),
          archSilverMetalMat,
        );
        wave.rotateX(Math.PI / 2);
        wave.scale.set(1.0, 1.0, 0.18);
        wave.position.set(wx + 9, 15.0, hallCenterZ);
        const waveRib = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.5, hallD + 3.0)), archSlateMat);
        waveRib.position.set(wx - 2, 15.05, hallCenterZ);
        stGroup.add(wave, waveRib);
      }

      for (let mx = -96; mx <= 68; mx += 12) {
        for (const mz of [hallCenterZ - hallD * 0.5, hallCenterZ + hallD * 0.5]) {
          const mullion = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 6.2, 0.38)), darkSteelMat);
          mullion.position.set(mx, 12.15, mz);
          stGroup.add(mullion);
        }
      }
      const hallSignTex = track(createBridgeSignTexture('Utrecht Centraal', 'Stationshal · Spoor 1 – 21'));
      const hallSignMat = track(new THREE.MeshBasicMaterial({ map: hallSignTex }));
      for (const [hz, hYaw] of [
        [hallCenterZ - hallD * 0.5 - 0.55, Math.PI],
        [hallCenterZ + hallD * 0.5 + 0.55, 0],
      ] as const) {
        const hSign = new THREE.Mesh(track(new THREE.BoxGeometry(15, 3.2, 0.28)), hallSignMat);
        hSign.position.set(0, 12.2, hz);
        hSign.rotation.y = hYaw;
        stGroup.add(hSign);
      }

      for (const sideX of [-106, 75]) {
        const wing = new THREE.Mesh(track(new THREE.BoxGeometry(14, 15.0, 40)), archCreamStoneMat);
        wing.position.set(sideX, 7.5, hallCenterZ);
        stGroup.add(wing);
      }

      // Iconic White Diagonal-Braced Stadskantoor / Rabobank Skyscraper strictly clear on East Concourse (x = +84..+112)
      const diagridTex = track(createDiagridTowerTexture());
      diagridTex.repeat.set(2, 4);
      const diagridMat = track(
        new THREE.MeshStandardMaterial({ map: diagridTex, color: 0xffffff, roughness: 0.42, metalness: 0.18 }),
      );
      const stadMain = new THREE.Mesh(track(new THREE.BoxGeometry(26, 68, 28)), diagridMat);
      stadMain.position.set(96, 34, 6);
      const stadStep = new THREE.Mesh(track(new THREE.BoxGeometry(22, 44, 24)), diagridMat);
      stadStep.position.set(106, 22, 32);
      const stadCutoutGlass = new THREE.Mesh(track(new THREE.BoxGeometry(26.4, 14, 12)), archBlueGlassMat);
      stadCutoutGlass.position.set(96, 21, 14);
      stGroup.add(stadMain, stadStep, stadCutoutGlass);

      // West Beige Horizontal-Banded Office Slab (matching left side of Utrecht Centraal photo!)
      const westOfficeMat = track(
        new THREE.MeshStandardMaterial({
          map: textures.modernFacadeMap,
          color: 0xd6cab8,
          roughness: 0.72,
          metalness: 0.08,
        }),
      );
      const westOffice = new THREE.Mesh(track(new THREE.BoxGeometry(24, 24, 58)), westOfficeMat);
      westOffice.position.set(-124, 12, 18);
      stGroup.add(westOffice);

      // East Background Highrise & Orange-Yellow Tower Crane (photo right side)
      const eastTowerMat = track(
        new THREE.MeshStandardMaterial({ map: textures.modernFacadeMap, color: 0xe2d5c4, roughness: 0.7 }),
      );
      const eastTower = new THREE.Mesh(track(new THREE.BoxGeometry(18, 52, 18)), eastTowerMat);
      eastTower.position.set(134, 26, -34);
      const craneMast = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 66, 1.6)), nsYellowMat);
      craneMast.position.set(122, 33, -24);
      const craneJib = new THREE.Mesh(track(new THREE.BoxGeometry(34, 1.4, 1.6)), nsYellowMat);
      craneJib.position.set(112, 65, -24);
      stGroup.add(eastTower, craneMast, craneJib);

      const stairSteps = 14;
      for (const platX of allUtrechtPlatXs) {
        for (const stairDir of [-1, 1] as const) {
          const startZ = stairDir === 1 ? 58.0 : -6.0;
          const endZ = stairDir === 1 ? 43.0 : 9.0;
          for (let si = 0; si < stairSteps; si++) {
            const t = (si + 0.5) / stairSteps;
            const step = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.48, 1.15)), concreteMat);
            step.position.set(platX, 0.92 + t * 7.84, startZ + (endZ - startZ) * t);
            stGroup.add(step);
          }
          const midZ = (startZ + endZ) * 0.5;
          const spanLen = Math.hypot(endZ - startZ, 6.24);
          const slopeAng = Math.atan2(6.24, Math.abs(endZ - startZ));
          const soffit = new THREE.Mesh(
            track(new THREE.BoxGeometry(2.2, 0.34, spanLen)),
            concreteMat,
          );
          soffit.position.set(platX, 3.88, midZ);
          soffit.rotation.x = stairDir === 1 ? slopeAng : -slopeAng;
          stGroup.add(soffit);

          for (const railSide of [-1.14, 1.14]) {
            const handrail = new THREE.Mesh(
              track(new THREE.BoxGeometry(0.08, 0.95, spanLen)),
              galvSteelMat,
            );
            handrail.position.set(platX + railSide, 4.48, midZ);
            handrail.rotation.x = stairDir === 1 ? slopeAng : -slopeAng;
            stGroup.add(handrail);
          }
          const stairPortal = new THREE.Mesh(track(new THREE.BoxGeometry(2.48, 0.28, 0.28)), nsYellowMat);
          stairPortal.position.set(platX, 3.2, startZ + stairDir * 0.5);
          stGroup.add(stairPortal);
        }
      }

      const domGroup = new THREE.Group();
      domGroup.position.set(175, -p.y, -110);
      const domBase = new THREE.Mesh(track(new THREE.BoxGeometry(22, 68, 22)), brickMat);
      domBase.position.y = 34;
      const domLantern = new THREE.Mesh(track(new THREE.CylinderGeometry(6.5, 8.2, 28, 8)), concreteMat);
      domLantern.position.y = 82;
      const domSpire = new THREE.Mesh(track(new THREE.ConeGeometry(6.5, 18, 8)), darkSteelMat);
      domSpire.position.y = 105;
      domGroup.add(domBase, domLantern, domSpire);
      stGroup.add(domGroup);
    } else if (st.id === 'utrecht_vaartsche_rijn') {
      // Utrecht Vaartsche Rijn (y = 4.8m viaduct; East outer tracks sit up to x = +40.5, viaduct edge at +43.9m!)
      // Build iconic white dual overpass portal frame, light-grey viaduct parapet + NS sign, warm brick lobby & red cycle boulevard!
      const groundY = -p.y;
      const edgeX = 44.1;
      const vrFasciaWall = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 2.5, 92)), archCreamStoneMat);
      vrFasciaWall.position.set(edgeX, -0.8, 0);
      stGroup.add(vrFasciaWall);

      const vrSignTex = track(createStationFasciaTexture('UTRECHT VAARTSCHE RIJN', '#cbd5e1', '#0f172a', true));
      const vrSignMat = track(new THREE.MeshBasicMaterial({ map: vrSignTex }));
      for (const [sxOff, sYaw] of [
        [0.3, Math.PI / 2],
        [-0.3, -Math.PI / 2],
      ] as const) {
        const vrSign = new THREE.Mesh(track(new THREE.PlaneGeometry(24, 2.2)), vrSignMat);
        vrSign.position.set(edgeX + sxOff, 1.85, 4);
        vrSign.rotation.y = sYaw;
        stGroup.add(vrSign);
      }

      // Tall clean white dual rectangular portal frames rising visibly above the viaduct & east red cycle boulevard
      for (const pz of [-12, 16]) {
        const legIn = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, p.y + 6.8, 1.4)), whitePostMat);
        legIn.position.set(edgeX + 0.8, groundY + (p.y + 6.8) * 0.5, pz);
        const legOut = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, p.y + 6.8, 1.4)), whitePostMat);
        legOut.position.set(edgeX + 14.5, groundY + (p.y + 6.8) * 0.5, pz);
        const topBeam = new THREE.Mesh(track(new THREE.BoxGeometry(14.8, 1.15, 1.4)), whitePostMat);
        topBeam.position.set(edgeX + 7.65, 6.25, pz);
        stGroup.add(legIn, legOut, topBeam);
      }

      // Track-level glass station concourse pavilion & white portal arch framing the elevated Sprinter/IC island platforms
      for (const pxPlat of [0, -11.5]) {
        const vrGlassBox = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 3.6, 22)), shelterGlassMat);
        vrGlassBox.position.set(pxPlat, 2.7, 2);
        const vrSilverCap = new THREE.Mesh(track(new THREE.BoxGeometry(5.0, 0.35, 24)), archSilverMetalMat);
        vrSilverCap.position.set(pxPlat, 4.65, 2);
        stGroup.add(vrGlassBox, vrSilverCap);
      }

      // Ground-level warm reddish-brown brick station facade tucked beside the viaduct + glass windows + pale green louvered doors + red fietspad
      const vrBrickFacade = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, p.y - 0.4, 28)), brickMat);
      vrBrickFacade.position.set(edgeX + 5.2, groundY + (p.y - 0.4) * 0.5, 30);
      const vrBrickWin = new THREE.Mesh(track(new THREE.BoxGeometry(9.8, 1.8, 18)), carWindshieldMat);
      vrBrickWin.position.set(edgeX + 5.2, groundY + 3.1, 30);
      const vrGreenDoor = new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 3.6, 12)), archGreenGlassMat);
      vrGreenDoor.position.set(edgeX + 10.05, groundY + 1.8, 30);
      const vrCyclePlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 110)), cycleLaneRedMat);
      vrCyclePlaza.rotation.x = -Math.PI / 2;
      vrCyclePlaza.position.set(edgeX + 15, groundY + 0.08, 4);
      const vrRoad = new THREE.Mesh(track(new THREE.PlaneGeometry(14, 110)), plazaPavingMat);
      vrRoad.rotation.x = -Math.PI / 2;
      vrRoad.position.set(edgeX + 31, groundY + 0.06, 4);
      stGroup.add(vrBrickFacade, vrBrickWin, vrGreenDoor, vrCyclePlaza, vrRoad);
    } else if (st.biome === 'motorway_park') {
      // Utrecht Lunetten: Cantilevered silver fascia canopy, cedar wood soffit, glass stair cube & rooftop "UTRECHT LUNETTEN" cutout text!
      const lunPlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(30, 56)), plazaPavingMat);
      lunPlaza.rotation.x = -Math.PI / 2;
      lunPlaza.position.set(23, 0.05, 0);
      stGroup.add(lunPlaza);

      // Clear of ic_right (+9.0) + portal mast (+11.45) -> sits cleanly at x = +14.2..+23.8!
      const roofFascia = new THREE.Mesh(track(new THREE.BoxGeometry(9.4, 1.25, 30)), archSilverMetalMat);
      roofFascia.position.set(19.0, 3.85, -2);
      const woodSoffit = new THREE.Mesh(track(new THREE.BoxGeometry(8.8, 0.18, 28.8)), archWoodSoffitMat);
      woodSoffit.position.set(19.0, 3.16, -2);
      stGroup.add(roofFascia, woodSoffit);

      for (const cz of [-14, -7, 0, 7]) {
        for (const cx of [15.4, 22.0]) {
          const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 3.2, 8)), archSlateMat);
          col.position.set(cx, 1.6, cz);
          stGroup.add(col);
        }
      }
      const glassWindbreak = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 2.2, 16)), shelterGlassMat);
      glassWindbreak.position.set(18.6, 1.1, -6);
      const glassVestibule = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 4.3, 8.2)), shelterGlassMat);
      glassVestibule.position.set(19.5, 2.15, 16.5);
      const vestibuleRoof = new THREE.Mesh(track(new THREE.BoxGeometry(7.8, 0.55, 8.8)), archSilverMetalMat);
      vestibuleRoof.position.set(19.5, 4.4, 16.5);
      stGroup.add(glassWindbreak, glassVestibule, vestibuleRoof);

      const lunCutTex = track(createCutoutRoofTextTexture('UTRECHT LUNETTEN', '#1e293b'));
      const lunCutMat = track(
        new THREE.MeshBasicMaterial({ map: lunCutTex, transparent: true, alphaTest: 0.35, side: THREE.FrontSide }),
      );
      const lunRoofText = new THREE.Mesh(track(new THREE.PlaneGeometry(24, 3.4)), lunCutMat);
      lunRoofText.position.set(14.35, 5.45, -2);
      lunRoofText.rotation.y = -Math.PI / 2;
      const lunRoofTextEast = lunRoofText.clone();
      lunRoofTextEast.position.set(23.65, 5.45, -2);
      lunRoofTextEast.rotation.y = Math.PI / 2;
      stGroup.add(lunRoofText, lunRoofTextEast);
    } else if (st.biome === 'suburban_arch') {
      // Houten: Iconic Curved Green-Tinted Glass Acoustic Walls + White Cross-Tubes + Center Wood & Glass V-Truss Island Canopy!
      const wallHalfLen = 46;
      const wallVertsL: number[] = [];
      const wallVertsR: number[] = [];
      const wallSteps = 8;
      const segZ = 10;
      // Gently curved outer glass acoustic walls (x = +-12.0 at base -> +-10.8 at y = 6.7m, completely clear of tracks at +-9.0!)
      for (let kz = -wallHalfLen; kz < wallHalfLen; kz += segZ) {
        const z0 = kz;
        const z1 = Math.min(wallHalfLen, kz + segZ);
        for (let hi = 0; hi < wallSteps; hi++) {
          const t0 = hi / wallSteps;
          const t1 = (hi + 1) / wallSteps;
          const y0 = t0 * 6.7;
          const y1 = t1 * 6.7;
          const xOff0 = 12.1 - Math.sin(t0 * Math.PI * 0.5) * 1.3;
          const xOff1 = 12.1 - Math.sin(t1 * Math.PI * 0.5) * 1.3;

          wallVertsR.push(xOff0, y0, z0, xOff1, y1, z0, xOff1, y1, z1);
          wallVertsR.push(xOff0, y0, z0, xOff1, y1, z1, xOff0, y0, z1);
          wallVertsL.push(-xOff0, y0, z0, -xOff1, y1, z1, -xOff1, y1, z0);
          wallVertsL.push(-xOff0, y0, z0, -xOff0, y0, z1, -xOff1, y1, z1);
        }
      }
      for (const verts of [wallVertsL, wallVertsR]) {
        const g = track(new THREE.BufferGeometry());
        g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        g.computeVertexNormals();
        stGroup.add(new THREE.Mesh(g, archGreenGlassMat));
      }

      // Curved silver steel ribs + white horizontal overhead cross-tubes tying walls together above catenary!
      for (let rz = -42; rz <= 42; rz += 12) {
        for (const sideSign of [-1, 1] as const) {
          const rib = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 7.0, 0.34)), whitePostMat);
          rib.position.set(sideSign * 11.55, 3.4, rz);
          rib.rotation.z = sideSign * 0.18;
          stGroup.add(rib);
        }
        // Overhead white tubular tie spanning tracks cleanly at y = 6.75m
        const crossTube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.24, 21.8, 8)), whitePostMat);
        crossTube.rotation.z = Math.PI / 2;
        crossTube.position.set(0, 6.75, rz);
        stGroup.add(crossTube);

        for (const wireLat of [-9.0, -4.4, 4.4, 9.0]) {
          const drop = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 1.45, 6)), galvSteelMat);
          drop.position.set(wireLat, 6.02, rz);
          stGroup.add(drop);
        }
      }

      // Center Island Wood-Soffit & Green-Glass Space-Truss Canopy (matching photo right half!)
      const islandWood = new THREE.Mesh(track(new THREE.BoxGeometry(3.1, 0.24, 94)), archWoodSoffitMat);
      islandWood.position.set(0, 4.95, 0);
      const islandGlassL = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.14, 94)), archGreenGlassMat);
      islandGlassL.position.set(-2.3, 4.92, 0);
      islandGlassL.rotation.z = 0.22;
      const islandGlassR = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.14, 94)), archGreenGlassMat);
      islandGlassR.position.set(2.3, 4.92, 0);
      islandGlassR.rotation.z = -0.22;
      stGroup.add(islandWood, islandGlassL, islandGlassR);

      for (let vz = -36; vz <= 36; vz += 18) {
        for (const sgn of [-1, 1]) {
          const strut = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.16, 4.2, 8)), galvSteelMat);
          strut.position.set(sgn * 0.65, 2.95, vz);
          strut.rotation.z = -sgn * 0.22;
          stGroup.add(strut);
        }
      }

      // Ground-level station plaza, glazed brick concourse pavilion & enclosed viaduct stairs
      const htnPlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(32, 68)), plazaPavingMat);
      htnPlaza.rotation.x = -Math.PI / 2;
      htnPlaza.position.set(26, -p.y + 0.06, 0);
      const htnCyclePath = new THREE.Mesh(track(new THREE.PlaneGeometry(4.5, 68)), cycleLaneRedMat);
      htnCyclePath.rotation.x = -Math.PI / 2;
      htnCyclePath.position.set(36, -p.y + 0.08, 0);
      const htnLobby = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 4.6, 20)), brickMat);
      htnLobby.position.set(18.5, -p.y + 2.3, -10);
      const htnLobbyRoof = new THREE.Mesh(track(new THREE.BoxGeometry(11.4, 0.45, 21.0)), archSlateMat);
      htnLobbyRoof.position.set(18.5, -p.y + 4.82, -10);
      const htnLobbyGlass = new THREE.Mesh(track(new THREE.BoxGeometry(10.9, 2.8, 14)), shelterGlassMat);
      htnLobbyGlass.position.set(18.5, -p.y + 1.8, -10);
      stGroup.add(htnPlaza, htnCyclePath, htnLobby, htnLobbyRoof, htnLobbyGlass);

      for (let si = 0; si < 12; si++) {
        const t = (si + 0.5) / 12;
        const step = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.55, 3.6)), concreteMat);
        step.position.set(14.5 - t * 9.5, -p.y + t * (p.y + 0.92), 14);
        stGroup.add(step);
      }
      const htnStairLen = Math.hypot(9.5, p.y + 0.92);
      const htnStairAng = Math.atan2(p.y + 0.92, 9.5);
      for (const railZ of [12.15, 15.85]) {
        const stairWall = new THREE.Mesh(track(new THREE.BoxGeometry(htnStairLen, 1.4, 0.12)), shelterGlassMat);
        stairWall.position.set(9.75, -p.y * 0.5 + 0.85, railZ);
        stairWall.rotation.z = -htnStairAng;
        stGroup.add(stairWall);
      }
    } else if (st.biome === 'castellum_polder') {
      // Houten Castellum: Open concrete pedestrian underpass with central round column + overhead "HOUTEN CASTELLUM" fascia + twin 6-story red-brick residential courtyard blocks!
      const groundY = -p.y;
      const underpassPlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(92, 34)), plazaPavingMat);
      underpassPlaza.rotation.x = -Math.PI / 2;
      underpassPlaza.position.set(0, groundY + 0.08, 0);

      // Concrete rail overpass viaduct beam + central round pier column + embankment abutment walls capping z = +-18!
      const deckBeam = new THREE.Mesh(track(new THREE.BoxGeometry(26, 1.35, 35.6)), concreteMat);
      deckBeam.position.set(0, -0.82, 0);
      const centralPier = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.95, 1.05, Math.max(2.0, p.y - 1.1), 14)),
        concreteMat,
      );
      centralPier.position.set(0, groundY + (p.y - 1.1) * 0.5, 0);
      stGroup.add(underpassPlaza, deckBeam, centralPier);

      for (const zWall of [-18.2, 18.2]) {
        const abut = new THREE.Mesh(track(new THREE.BoxGeometry(27, p.y + 0.4, 1.2)), concreteMat);
        abut.position.set(0, groundY + (p.y + 0.4) * 0.5, zWall);
        stGroup.add(abut);
      }

      // Overpass station fascia & glass elevator shaft + bold "HOUTEN CASTELLUM" rooftop cutout text!
      const fasciaBeam = new THREE.Mesh(track(new THREE.BoxGeometry(25.2, 0.85, 2.2)), archSilverMetalMat);
      fasciaBeam.position.set(0, 4.45, 0);
      const elevShaft = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, p.y + 5.2, 3.8)), shelterGlassMat);
      elevShaft.position.set(13.8, groundY + (p.y + 5.2) * 0.5, 4.5);
      const elevFrame = new THREE.Mesh(track(new THREE.BoxGeometry(4.1, p.y + 5.4, 4.1)), archSlateMat);
      elevFrame.scale.set(0.15, 1, 1);
      elevFrame.position.set(11.95, groundY + (p.y + 5.2) * 0.5, 4.5);
      stGroup.add(fasciaBeam, elevShaft, elevFrame);

      const hcCutTex = track(createCutoutRoofTextTexture('HOUTEN CASTELLUM', '#1e293b'));
      const hcCutMat = track(
        new THREE.MeshBasicMaterial({ map: hcCutTex, transparent: true, alphaTest: 0.35, side: THREE.FrontSide }),
      );
      for (const zSign of [-1.14, 1.14]) {
        const hcSign = new THREE.Mesh(track(new THREE.PlaneGeometry(18, 2.4)), hcCutMat);
        hcSign.position.set(0, 5.85, zSign);
        if (zSign < 0) hcSign.rotation.y = Math.PI;
        stGroup.add(hcSign);
      }
      for (const parapetZ of [-17.4, 17.4]) {
        const safetyRail = new THREE.Mesh(track(new THREE.BoxGeometry(25.6, 0.9, 0.14)), archSlateMat);
        safetyRail.position.set(0, 0.55, parapetZ);
        stGroup.add(safetyRail);
      }

      // Flanking 6-story deep red-brick Castellum apartment blocks on BOTH sides (x = -30 and x = +30)!
      for (const sideSign of [-1, 1] as const) {
        const block = new THREE.Mesh(track(new THREE.BoxGeometry(16, 21.5, 32)), archWarmBrickMat);
        block.position.set(sideSign * 31, groundY + 10.75, 0);
        const cornice = new THREE.Mesh(track(new THREE.BoxGeometry(16.6, 0.75, 32.6)), concreteMat);
        cornice.position.set(sideSign * 31, groundY + 21.7, 0);
        const wingGlass = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 15.5, 6.4)), shelterGlassMat);
        wingGlass.position.set(sideSign * 22.8, groundY + 7.8, 0);
        stGroup.add(block, cornice, wingGlass);
      }

      for (let si = 0; si < 12; si++) {
        const t = (si + 0.5) / 12;
        const step = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.55, 3.4)), concreteMat);
        step.position.set(16.0 - t * 11.2, groundY + t * (p.y + 0.92), -10);
        stGroup.add(step);
      }
    } else if (st.id === 'geldermalsen') {
      // Knooppunt Geldermalsen: 9 tracks & 3 island platforms (-17.6, 0, +13.2) + footbridge + Monumental Historic Stepped-Gable Dutch Station!
      for (const extraPlatX of [-17.6, 13.2]) {
        const xp = new THREE.Mesh(track(new THREE.BoxGeometry(5.5, 0.92, 340)), platformMat);
        xp.position.set(extraPlatX, 0.46, 0);
        xp.receiveShadow = true;
        stGroup.add(xp);

        const exCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(4.8, 0.14, 140)), shelterGlassMat);
        exCanopy.position.set(extraPlatX, 4.38, 0);
        const exSpine = new THREE.Mesh(track(new THREE.BoxGeometry(0.4, 0.24, 140)), nsBlueTrimMat);
        exSpine.position.set(extraPlatX, 4.24, 0);
        stGroup.add(exCanopy, exSpine);

        for (let pz = -56; pz <= 56; pz += 18) {
          const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.13, 0.13, 3.5, 8)), darkSteelMat);
          col.position.set(extraPlatX, 2.65, pz);
          stGroup.add(col);
        }
      }

      // Pedestrian overpass footbridge connecting all 3 platforms & station hall cleanly outside T9 & east masts
      const bridgeDeck = new THREE.Mesh(track(new THREE.BoxGeometry(50, 0.45, 3.6)), concreteMat);
      bridgeDeck.position.set(3.5, 6.1, -6);
      const bridgeRoof = new THREE.Mesh(track(new THREE.BoxGeometry(50, 0.25, 4.0)), shelterGlassMat);
      bridgeRoof.position.set(3.5, 8.5, -6);
      stGroup.add(bridgeDeck, bridgeRoof);
      for (const bx of [-17.6, 0, 13.2, 26.8]) {
        const col = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 5.2, 0.55)), darkSteelMat);
        col.position.set(bx, 3.5, -6);
        stGroup.add(col);
      }

      // Historic Geldermalsen Buff-Brick Stepped-Gable Station (x = +30..+42, strictly clear of +24.45m portal masts!)
      const stX = 35.5;
      const centralPav = new THREE.Mesh(track(new THREE.BoxGeometry(11.5, 11.2, 13.5)), archBuffBrickMat);
      centralPav.position.set(stX, 5.6, 14);
      const centralWinLower = new THREE.Mesh(track(new THREE.BoxGeometry(11.75, 2.2, 9.5)), carWindshieldMat);
      centralWinLower.position.set(stX, 3.0, 14);
      const centralWinUpper = new THREE.Mesh(track(new THREE.BoxGeometry(11.75, 2.0, 9.5)), carWindshieldMat);
      centralWinUpper.position.set(stX, 7.6, 14);
      const centralRoof = new THREE.Mesh(track(new THREE.ConeGeometry(8.8, 5.2, 4)), archSlateMat);
      centralRoof.position.set(stX, 13.6, 14);
      centralRoof.rotation.y = Math.PI / 4;
      stGroup.add(centralPav, centralWinLower, centralWinUpper, centralRoof);

      // Symmetrical flanking 1.5-story wings + smaller gable end pavilions
      for (const wz of [0.5, 27.5]) {
        const wing = new THREE.Mesh(track(new THREE.BoxGeometry(9.6, 7.6, 14)), archBuffBrickMat);
        wing.position.set(stX + 0.4, 3.8, wz);
        const wingWin = new THREE.Mesh(track(new THREE.BoxGeometry(9.85, 2.1, 11)), carWindshieldMat);
        wingWin.position.set(stX + 0.4, 3.6, wz);
        const wingRoof = new THREE.Mesh(track(new THREE.BoxGeometry(10.0, 3.6, 14.4)), archSlateMat);
        wingRoof.position.set(stX + 0.4, 9.4, wz);
        wingRoof.scale.set(0.75, 1, 1);
        stGroup.add(wing, wingWin, wingRoof);
      }
      for (const ez of [-9.5, 37.5]) {
        const endPav = new THREE.Mesh(track(new THREE.BoxGeometry(10.8, 9.2, 7.2)), archBuffBrickMat);
        endPav.position.set(stX, 4.6, ez);
        const endWin = new THREE.Mesh(track(new THREE.BoxGeometry(11.05, 2.0, 4.6)), carWindshieldMat);
        endWin.position.set(stX, 5.2, ez);
        const endRoof = new THREE.Mesh(track(new THREE.ConeGeometry(6.8, 4.2, 4)), archSlateMat);
        endRoof.position.set(stX, 11.2, ez);
        endRoof.rotation.y = Math.PI / 4;
        stGroup.add(endPav, endWin, endRoof);
      }

      // Stepped Dutch Gables ("trapgevels") + ornate spires + brick chimneys facing tracks (-X)
      for (const [gz, gH, gW] of [
        [14, 15.6, 7.8],
        [-9.5, 12.6, 5.4],
        [37.5, 12.6, 5.4],
      ] as const) {
        const gable = new THREE.Mesh(track(new THREE.BoxGeometry(0.9, 3.8, gW)), archBuffBrickMat);
        gable.position.set(stX - 5.4, gH - 2.4, gz);
        const stepTop = new THREE.Mesh(track(new THREE.BoxGeometry(1.0, 1.8, gW * 0.52)), archCreamStoneMat);
        stepTop.position.set(stX - 5.4, gH, gz);
        const spire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.08, 2.8, 6)), archSlateMat);
        spire.position.set(stX - 5.4, gH + 2.1, gz);
        stGroup.add(gable, stepTop, spire);
      }
      for (const chZ of [9.5, 18.5]) {
        const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 4.5, 1.1)), archBuffBrickMat);
        chimney.position.set(stX + 1.8, 14.4, chZ);
        stGroup.add(chimney);
      }

      // Low historic iron-and-glass veranda canopy ("perronoverkapping") strictly outside +24.45m portal masts!
      const verandaRoof = new THREE.Mesh(track(new THREE.BoxGeometry(4.6, 0.22, 54)), archSlateMat);
      verandaRoof.position.set(27.8, 4.25, 14);
      verandaRoof.rotation.z = 0.08;
      const verandaGlass = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.26, 52)), shelterGlassMat);
      verandaGlass.position.set(27.8, 4.3, 14);
      verandaGlass.rotation.z = 0.08;
      stGroup.add(verandaRoof, verandaGlass);
      for (let vz = -10; vz <= 38; vz += 8) {
        const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.14, 4.1, 8)), archSlateMat);
        col.position.set(26.1, 2.05, vz);
        stGroup.add(col);
      }
    } else if (st.id === 'tiel_passewaaij') {
      // Tiel Passewaaij: Stepped two-tier modern glass & dark-slate entrance pavilion with rooftop "TIEL PASSEWAAIJ" cutout lettering!
      // Clear of right side platform (max +9.62m) and catenary masts (+10.0m) -> sits at x = +12.5..+21.5!
      const pvPlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(24, 62)), plazaPavingMat);
      pvPlaza.rotation.x = -Math.PI / 2;
      pvPlaza.position.set(20, 0.05, 0);
      stGroup.add(pvPlaza);

      // Stone plinth + lower north glass gallery + taller south glass entrance atrium
      const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(7.8, 1.05, 42)), concreteMat);
      plinth.position.set(16.6, 0.52, -2);
      const lowGlass = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 3.1, 18)), shelterGlassMat);
      lowGlass.position.set(16.6, 2.55, -13);
      const lowRoof = new THREE.Mesh(track(new THREE.BoxGeometry(8.4, 0.55, 19)), archSlateMat);
      lowRoof.position.set(16.6, 4.25, -13);

      const highGlass = new THREE.Mesh(track(new THREE.BoxGeometry(7.4, 4.2, 23)), shelterGlassMat);
      highGlass.position.set(16.6, 3.1, 7.5);
      const highRoof = new THREE.Mesh(track(new THREE.BoxGeometry(8.6, 0.62, 24.5)), archSlateMat);
      highRoof.position.set(16.6, 5.45, 7.5);
      stGroup.add(plinth, lowGlass, lowRoof, highGlass, highRoof);

      for (let mz = -21; mz <= 19; mz += 2.8) {
        const mh = mz < -4 ? 3.2 : 4.3;
        const my = mz < -4 ? 2.6 : 3.2;
        const mul = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, mh, 0.14)), archSlateMat);
        mul.position.set(20.3, my, mz);
        stGroup.add(mul);
      }

      const tpCutTex = track(createCutoutRoofTextTexture('TIEL PASSEWAAIJ', '#0f172a'));
      const tpCutMat = track(
        new THREE.MeshBasicMaterial({ map: tpCutTex, transparent: true, alphaTest: 0.35, side: THREE.FrontSide }),
      );
      const tpRoofSign = new THREE.Mesh(track(new THREE.PlaneGeometry(21, 3.0)), tpCutMat);
      tpRoofSign.position.set(20.6, 6.75, 7.5);
      tpRoofSign.rotation.y = Math.PI / 2;
      const tpRoofSignBack = tpRoofSign.clone();
      tpRoofSignBack.position.set(12.6, 6.75, 7.5);
      tpRoofSignBack.rotation.y = -Math.PI / 2;
      stGroup.add(tpRoofSign, tpRoofSignBack);
    } else if (st.id === 'zaltbommel') {
      // Zaltbommel: Elevated cantilevered glass cube (bearing NS badge) on dike + enclosed glazed stair down to ground dark-steel hall + embankment tree!
      const groundY = -p.y;
      const zbPlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(36, 64)), plazaPavingMat);
      zbPlaza.rotation.x = -Math.PI / 2;
      zbPlaza.position.set(24, groundY + 0.08, 0);
      stGroup.add(zbPlaza);

      // Upper cantilevered glass cube box cleanly outside ic_right (+4.4) + portal masts (+6.85) -> x = +7.5..+14.5
      const upperCubeGlass = new THREE.Mesh(track(new THREE.BoxGeometry(6.8, 3.4, 9.6)), shelterGlassMat);
      upperCubeGlass.position.set(10.9, 2.3, -4);
      const upperCubeFascia = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 1.35, 10.2)), archCreamStoneMat);
      upperCubeFascia.position.set(10.9, 4.65, -4);
      const zbWalkway = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 3.2, 22)), shelterGlassMat);
      zbWalkway.position.set(9.1, 2.2, -19.5);
      const zbWalkwayRoof = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.4, 22.4)), archSlateMat);
      zbWalkwayRoof.position.set(9.1, 3.95, -19.5);
      stGroup.add(upperCubeGlass, upperCubeFascia, zbWalkway, zbWalkwayRoof);

      // NS Blue Emblem Sign on top fascia of elevated cube (both plaza-facing and track-facing sides)
      const zbNsTex = track(createStationFasciaTexture('', '#e7dfd2', '#0f172a', true));
      const zbNsMat = track(new THREE.MeshBasicMaterial({ map: zbNsTex }));
      for (const [zxOff, zYaw] of [
        [14.54, Math.PI / 2],
        [7.26, -Math.PI / 2],
      ] as const) {
        const zbNsLogo = new THREE.Mesh(track(new THREE.PlaneGeometry(6.4, 1.15)), zbNsMat);
        zbNsLogo.position.set(zxOff, 4.65, -4);
        zbNsLogo.rotation.y = zYaw;
        stGroup.add(zbNsLogo);
      }

      // Ground-level dark-steel & glass entrance hall nestled at base of dike (x = +14.5..+22.5)
      const zbGroundHall = new THREE.Mesh(track(new THREE.BoxGeometry(8.4, 3.6, 20)), archSlateMat);
      zbGroundHall.position.set(18.5, groundY + 1.8, -6);
      const zbGroundCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(10.2, 0.45, 22)), archSlateMat);
      zbGroundCanopy.position.set(19.2, groundY + 3.7, -6);
      const zbGroundGlass = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 3.0, 14)), shelterGlassMat);
      zbGroundGlass.position.set(22.75, groundY + 1.6, -6);
      stGroup.add(zbGroundHall, zbGroundCanopy, zbGroundGlass);

      // Diagonal glass-walled staircase ascending spoordijk slope + lush leafy embankment tree
      for (let si = 0; si < 10; si++) {
        const t = (si + 0.5) / 10;
        const step = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 0.5, 3.4)), concreteMat);
        step.position.set(16.2 - t * 9.5, groundY + t * (p.y + 0.92), 5.5);
        stGroup.add(step);
      }
      const zbTreeTrunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.46, 5.2, 8)), stationTrunkMat);
      zbTreeTrunk.position.set(13.2, groundY + 4.2, 12.5);
      const zbTreeCrown = new THREE.Mesh(track(new THREE.DodecahedronGeometry(4.4, 1)), stationFoliageMat);
      zbTreeCrown.position.set(13.2, groundY + 8.6, 12.5);
      stGroup.add(zbTreeTrunk, zbTreeCrown);
    } else if (st.id === 's_hertogenbosch') {
      // 's-Hertogenbosch: 12 Tracks & 5 Island Platforms (-26.4..+26.4) + Grand Stationskap + Iconic Cylindrical Clock Tower & Flanking Brick Wings!
      const allDbPlatXs = [-26.4, -13.2, 0, 13.2, 26.4];
      for (const extraPlatX of [-26.4, -13.2, 13.2, 26.4]) {
        const xp = new THREE.Mesh(track(new THREE.BoxGeometry(5.5, 0.92, 400)), platformMat);
        xp.position.set(extraPlatX, 0.46, 0);
        xp.receiveShadow = true;
        stGroup.add(xp);
      }

      // Grand 5-platform translucent glass & steel concourse roof ("Stationskap 's-Hertogenbosch")
      const capW = 76;
      const capD = 96;
      const capGlassDeck = new THREE.Mesh(track(new THREE.BoxGeometry(capW, 0.24, capD)), canopyGlassMat);
      capGlassDeck.position.set(0, 8.6, -8);
      stGroup.add(capGlassDeck);
      for (const edgeX of [-capW * 0.5, capW * 0.5]) {
        const edgeBeam = new THREE.Mesh(track(new THREE.BoxGeometry(0.55, 0.52, capD)), archSlateMat);
        edgeBeam.position.set(edgeX, 8.52, -8);
        stGroup.add(edgeBeam);
      }

      for (const trussZ of [-54, -30, -6, 18, 38]) {
        const beam = new THREE.Mesh(track(new THREE.BoxGeometry(capW, 0.48, 0.55)), galvSteelMat);
        beam.position.set(0, 8.22, trussZ);
        stGroup.add(beam);
        for (const px of allDbPlatXs) {
          const col = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.2, 7.4, 8)), darkSteelMat);
          col.position.set(px, 4.6, trussZ);
          stGroup.add(col);
        }
      }

      const dbHallSignTex = track(createBridgeSignTexture("'s-Hertogenbosch", 'Stationshal · Spoor 1 – 12'));
      const dbHallSignMat = track(new THREE.MeshBasicMaterial({ map: dbHallSignTex }));
      const dbSign = new THREE.Mesh(track(new THREE.BoxGeometry(15, 3.0, 0.28)), dbHallSignMat);
      dbSign.position.set(0, 10.2, 40.4);
      stGroup.add(dbSign);

      // Iconic Cylindrical Limestone & Ribbed-Glass Clock Tower (x = +48, z = -4) strictly clear of T12 (+35.2)!
      const towerX = 48;
      const towerZ = -4;
      const towerLowerAtrium = new THREE.Mesh(track(new THREE.CylinderGeometry(4.8, 4.8, 5.2, 18)), archBlueGlassMat);
      towerLowerAtrium.position.set(towerX, 2.6, towerZ);
      const towerRibDrum = new THREE.Mesh(track(new THREE.CylinderGeometry(5.6, 5.6, 5.8, 18)), shelterGlassMat);
      towerRibDrum.position.set(towerX, 8.1, towerZ);
      const towerUpperShaft = new THREE.Mesh(track(new THREE.CylinderGeometry(4.2, 4.2, 13.0, 18)), archCreamStoneMat);
      towerUpperShaft.position.set(towerX, 17.5, towerZ);
      const towerCap = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.6, 1.8, 14)), archSlateMat);
      towerCap.position.set(towerX, 24.9, towerZ);
      const towerSpire = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.16, 7.5, 8)), galvSteelMat);
      towerSpire.position.set(towerX, 29.5, towerZ);
      stGroup.add(towerLowerAtrium, towerRibDrum, towerUpperShaft, towerCap, towerSpire);

      for (const ringY of [5.4, 7.0, 8.6, 10.2]) {
        const ring = new THREE.Mesh(track(new THREE.CylinderGeometry(5.85, 5.85, 0.22, 18)), archSilverMetalMat);
        ring.position.set(towerX, ringY, towerZ);
        stGroup.add(ring);
      }

      const dbClockTex = track(createStationClockTexture(false));
      const dbClockMat = track(new THREE.MeshBasicMaterial({ map: dbClockTex }));
      for (const [cxOff, cYaw] of [
        [4.26, Math.PI / 2],
        [-4.26, -Math.PI / 2],
      ] as const) {
        const clock = new THREE.Mesh(track(new THREE.PlaneGeometry(3.1, 3.1)), dbClockMat);
        clock.position.set(towerX + cxOff, 20.8, towerZ);
        clock.rotation.y = cYaw;
        stGroup.add(clock);
      }

      // Sweeping Silver Entrance Canopy + "NS 's-Hertogenbosch" fascia sign + Royal-Blue Glass Bay + Y-columns!
      const dbCanopy = new THREE.Mesh(track(new THREE.BoxGeometry(13.5, 0.72, 74)), archSilverMetalMat);
      dbCanopy.position.set(47.5, 8.4, -4);
      const dbBlueAtrium = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 7.8, 28)), archBlueGlassMat);
      dbBlueAtrium.position.set(43.2, 3.9, -22);
      stGroup.add(dbCanopy, dbBlueAtrium);

      const dbFasciaTex = track(createStationFasciaTexture("'s-Hertogenbosch", '#334155', '#ffffff', true));
      const dbFasciaMat = track(new THREE.MeshBasicMaterial({ map: dbFasciaTex }));
      const dbFasciaSign = new THREE.Mesh(track(new THREE.PlaneGeometry(28, 2.6)), dbFasciaMat);
      dbFasciaSign.position.set(54.32, 9.75, -20);
      dbFasciaSign.rotation.y = Math.PI / 2;
      stGroup.add(dbFasciaSign);

      for (const yz of [-34, -22, -12, 8, 20]) {
        const yCol = new THREE.Mesh(track(new THREE.CylinderGeometry(0.2, 0.24, 8.0, 8)), whitePostMat);
        yCol.position.set(52.4, 4.0, yz);
        stGroup.add(yCol);
      }

      // Flanking Multi-Story Terracotta-Red Brick Office Wings with Ribbon Windows & Forecourt Plaza
      for (const [wz, wD] of [
        [-28, 34],
        [32, 38],
      ] as const) {
        const brickWing = new THREE.Mesh(track(new THREE.BoxGeometry(10.5, 14.8, wD)), archWarmBrickMat);
        brickWing.position.set(42.5, 7.4, wz);
        stGroup.add(brickWing);
        for (const wy of [4.2, 8.2, 12.0]) {
          const wBand = new THREE.Mesh(track(new THREE.BoxGeometry(10.8, 1.8, wD - 3)), carWindshieldMat);
          wBand.position.set(42.5, wy, wz);
          stGroup.add(wBand);
        }
      }
      const sideReturnWing = new THREE.Mesh(track(new THREE.BoxGeometry(24, 14.8, 12)), archWarmBrickMat);
      sideReturnWing.position.set(59.5, 7.4, 45);
      for (const wy of [4.2, 8.2, 12.0]) {
        const rwBand = new THREE.Mesh(track(new THREE.BoxGeometry(20, 1.8, 12.3)), carWindshieldMat);
        rwBand.position.set(59.5, wy, 45);
        stGroup.add(rwBand);
      }
      const dbPlaza = new THREE.Mesh(track(new THREE.PlaneGeometry(44, 110)), plazaPavingMat);
      dbPlaza.rotation.x = -Math.PI / 2;
      dbPlaza.position.set(64, 0.06, -4);
      stGroup.add(sideReturnWing, dbPlaza);

      // Buffer stops on all 12 terminal tracks at s ~ 53405m
      for (const bx of [-35.2, -30.8, -22.0, -17.6, -8.8, -4.4, 4.4, 8.8, 17.6, 22.0, 30.8, 35.2]) {
        const buffer = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 1.25, 1.6)), andreaskruisRedMat);
        buffer.position.set(bx, 0.72, -205);
        stGroup.add(buffer);
      }
    } else if (st.biome === 'terminus') {
      // Tiel Terminus: Historic 3-story Red-Brick Manor Station with Steep Terracotta Mansard Roof, Stone Cornice, Windows + Left Embankment Mature Trees + 2 Buffer Stops!
      const manorBody = new THREE.Mesh(track(new THREE.BoxGeometry(13, 10.6, 24)), archWarmBrickMat);
      manorBody.position.set(22, 5.3, 18);
      const manorCornice = new THREE.Mesh(track(new THREE.BoxGeometry(13.6, 0.55, 24.6)), archCreamStoneMat);
      manorCornice.position.set(22, 10.7, 18);
      for (const my of [2.6, 6.2, 9.0]) {
        const mWin = new THREE.Mesh(track(new THREE.BoxGeometry(13.3, 1.8, 18)), carWindshieldMat);
        mWin.position.set(22, my, 18);
        stGroup.add(mWin);
      }
      const manorRoofMat = track(new THREE.MeshStandardMaterial({ color: 0x9a3b2a, roughness: 0.78 }));
      const manorRoof = new THREE.Mesh(track(new THREE.ConeGeometry(13.5, 5.4, 4)), manorRoofMat);
      manorRoof.position.set(22, 13.5, 18);
      manorRoof.rotation.y = Math.PI / 4;
      const sideWing = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, 5.2, 42)), archWarmBrickMat);
      sideWing.position.set(21.5, 2.6, 18);
      const sideWin = new THREE.Mesh(track(new THREE.BoxGeometry(9.8, 1.8, 36)), carWindshieldMat);
      sideWin.position.set(21.5, 2.8, 18);
      const lowFence = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 1.1, 86)), archSlateMat);
      lowFence.position.set(9.4, 0.55, 12);
      stGroup.add(manorBody, manorCornice, manorRoof, sideWing, sideWin, lowFence);

      for (const tz of [-36, -18, 0, 18, 36, 54]) {
        const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.45, 5.4, 8)), stationTrunkMat);
        trunk.position.set(-14.5, 2.7, tz);
        const crown = new THREE.Mesh(track(new THREE.DodecahedronGeometry(4.2, 1)), stationFoliageMat);
        crown.position.set(-14.5, 7.6, tz);
        stGroup.add(trunk, crown);
      }

      for (const bx of [-4.4, 4.4]) {
        const buffer = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 1.25, 1.6)), andreaskruisRedMat);
        buffer.position.set(bx, 0.72, -195);
        stGroup.add(buffer);
      }
    }

    // Animated Platform Passengers placed cleanly along the curved platform
    const stPassengers: PlatformPassenger[] = [];
    if (stIdx > 0 && st.waitingPassengers > 0) {
      const pCount = 6;
      for (let pi = 0; pi < pCount; pi++) {
        const coatMat = track(
          new THREE.MeshStandardMaterial({
            color: coatPalette[(stIdx + pi) % coatPalette.length],
            roughness: 0.75,
          }),
        );
        const skinMat = track(new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 }));
        const person = new THREE.Group();
        const torso = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.26, 0.95, 8)), coatMat);
        torso.position.y = 0.85;
        const legs = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.16, 0.6, 8)), darkSteelMat);
        legs.position.y = 0.3;
        const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 8, 8)), skinMat);
        head.position.y = 1.5;
        person.add(legs, torso, head);

        const paxS = st.distanceM - 25 + pi * 10;
        const wpHome = worldOnPlatform(paxS, 0, 0.92);
        const wpTarget = worldOnPlatform(paxS, paxApproachOffset, 0.92);
        person.position.set(wpHome.x, wpHome.y, wpHome.z);
        person.rotation.y = -wpHome.yaw;
        group.add(person);

        stPassengers.push({
          mesh: person,
          homePos: new THREE.Vector3(wpHome.x, wpHome.y, wpHome.z),
          targetPos: new THREE.Vector3(wpTarget.x, wpTarget.y, wpTarget.z),
          stationIndex: stIdx,
          boarded: false,
        });
      }
    }
    passengersByStation.push(stPassengers);
    group.add(stGroup);
  });

  const nightWindowMats: THREE.MeshStandardMaterial[] = [];

  // === 8. DUTCH CITY WINDOWED BUILDINGS & PITCHED-ROOF HOUSES + RURAL FARMS & FIELDS ===
  {
    const bldgGeo = track(new THREE.BoxGeometry(1, 1, 1));
    bldgGeo.translate(0, 0.5, 0);
    const roofGeo = track(buildGableRoofGeometry());

    const modernWindowMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.modernFacadeMap,
        emissiveMap: textures.modernGlowMap,
        emissive: 0xffdf85,
        emissiveIntensity: 0,
        color: 0xffffff,
        roughness: 0.65,
        metalness: 0.14,
      }),
    );
    const brickWindowMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.brickWindowsMap,
        emissiveMap: textures.brickGlowMap,
        emissive: 0xffd573,
        emissiveIntensity: 0,
        color: 0xffffff,
        roughness: 0.82,
        metalness: 0.04,
      }),
    );
    const houseWallMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.houseBrickMap,
        emissiveMap: textures.houseGlowMap,
        emissive: 0xffd166,
        emissiveIntensity: 0,
        color: 0xffffff,
        roughness: 0.84,
        metalness: 0.02,
      }),
    );
    nightWindowMats.push(modernWindowMat, brickWindowMat, houseWallMat);
    const roofTileMat = track(
      new THREE.MeshStandardMaterial({
        map: textures.roofTileMap,
        color: 0xffffff,
        roughness: 0.8,
        metalness: 0.04,
      }),
    );

    const concreteMatrices: THREE.Matrix4[] = [];
    const concreteColors: THREE.Color[] = [];
    const brickMatrices: THREE.Matrix4[] = [];
    const houseWallMatrices: THREE.Matrix4[] = [];
    const houseWallColors: THREE.Color[] = [];
    const houseRoofMatrices: THREE.Matrix4[] = [];
    const houseRoofColors: THREE.Color[] = [];
    const bColor = new THREE.Color();

    const trackSpatial = createTrackSpatialClearanceIndex();
    const placedBuildings: Array<{ x: number; z: number; r: number }> = [];
    const reserveBuildingSpot = (wx: number, wz: number, radius: number): boolean => {
      if (!trackSpatial.isClearOfAllTracksXZ(wx, wz, radius + 7.5)) return false;
      for (let i = placedBuildings.length - 1; i >= Math.max(0, placedBuildings.length - 60); i--) {
        const prev = placedBuildings[i];
        const minGap = prev.r + radius;
        const dx = wx - prev.x;
        const dz = wz - prev.z;
        if (dx * dx + dz * dz < minGap * minGap) return false;
      }
      placedBuildings.push({ x: wx, z: wz, r: radius });
      return true;
    };

    const clearParallelRoadLat = (
      s: number,
      lat: number,
      halfSpan: number,
      branch: CorridorBranch = 'tiel',
    ): number => {
      for (const pr of PARALLEL_ROADS) {
        const prBr: CorridorBranch = pr.branch ?? 'tiel';
        if (prBr !== branch && s > 30400) continue;
        if (s >= pr.startS - 30 && s <= pr.endS + 30 && Math.abs(lat - pr.latOffset) < 11 + halfSpan) {
          return lat >= pr.latOffset ? pr.latOffset + 13 + halfSpan : pr.latOffset - 13 - halfSpan;
        }
      }
      return lat;
    };

    const populateCityRange = (startS: number, endS: number, branch: CorridorBranch) => {
      for (let s = startS; s <= endS; s += 26) {
        if (!isBuildingZoneAt(s, branch)) continue;
        // Skip river spans inside zones
        if (s >= 1070 && s <= 1210) continue;

        const p = getTrackPoseAt(s, branch);
        const rLen = Math.hypot(p.tz, p.tx) || 1;
        const rx = -p.tz / rLen;
        const rz = p.tx / rLen;

        const bPrev = getCorridorTrackBoundsAt(s - 20, branch);
        const bMid = getCorridorTrackBoundsAt(s, branch);
        const bNext = getCorridorTrackBoundsAt(s + 20, branch);
        const minTrackLat = Math.min(bPrev.minLat, bMid.minLat, bNext.minLat);
        const maxTrackLat = Math.max(bPrev.maxLat, bMid.maxLat, bNext.maxLat);

        const dikeToeClearance = p.y > 0.6 ? p.y * 1.68 + 8 : 0;
        const stationYardExtra =
          branch === 'den_bosch' && s >= 52650 ? 34 : s >= 29700 && s <= 30300 ? 22 : 0;
        const perSlice = s < 3550 ? 5 : 4;
        for (let k = 0; k < perSlice; k++) {
          const side = k % 2 === 0 ? 1 : -1;
          const isUtrechtOrDenBosch = s < 2600 || (branch === 'den_bosch' && s >= 52200);
          const spawnHouse = !isUtrechtOrDenBosch ? rand() > 0.36 : rand() > 0.54;

          if (spawnHouse) {
            // Dutch Rijtjeshuis / Vrijstaand Huis (pitched tiled roof + brick windowed wall)
            const hw = 6.2 + rand() * 3.4;
            const hd = 8.2 + rand() * 3.5;
            const hh = 5.4 + rand() * 1.8;
            const roofH = 2.8 + rand() * 1.1;
            const margin = 20 + dikeToeClearance + stationYardExtra + hw * 0.6 + rand() * 94;
            const rawLat = side > 0 ? maxTrackLat + margin : minTrackLat - margin;
            const lat = clearParallelRoadLat(s, rawLat, hw * 0.6, branch);
            const wx = p.x + rx * lat;
            const wz = p.z + rz * lat;
            if (!reserveBuildingSpot(wx, wz, Math.hypot(hw, hd) * 0.58 + 2.5)) continue;
            const yaw = -p.yaw + (rand() > 0.5 ? 0 : Math.PI * 0.5) + (rand() - 0.5) * 0.12;

            dummy.position.set(wx, -0.2, wz);
            dummy.rotation.order = 'YXZ';
            dummy.rotation.set(0, yaw, 0);
            dummy.scale.set(hw, hh, hd);
            dummy.updateMatrix();
            houseWallMatrices.push(dummy.matrix.clone());
            const brickTints = [0xffffff, 0xf2d9c9, 0xd9c2b2, 0xe8d5b7];
            bColor.setHex(brickTints[Math.floor(rand() * brickTints.length)]);
            houseWallColors.push(bColor.clone());

            dummy.position.set(wx, -0.2 + hh, wz);
            dummy.scale.set(hw, roofH, hd);
            dummy.updateMatrix();
            houseRoofMatrices.push(dummy.matrix.clone());
            const roofTints = [0xffffff, 0xc2410c, 0x475569, 0x7c2d12];
            bColor.setHex(roofTints[Math.floor(rand() * roofTints.length)]);
            houseRoofColors.push(bColor.clone());
          } else {
            // Multi-story Windowed Apartment / Commercial Building
            const bw = 11 + rand() * 13;
            const bd = 11 + rand() * 15;
            const bh = isUtrechtOrDenBosch ? 13 + rand() * 25 : 9 + rand() * 11;
            const margin = 24 + dikeToeClearance + stationYardExtra + bw * 0.65 + rand() * 92;
            const rawLat = side > 0 ? maxTrackLat + margin : minTrackLat - margin;
            const lat = clearParallelRoadLat(s, rawLat, bw * 0.6, branch);
            const wx = p.x + rx * lat;
            const wz = p.z + rz * lat;
            if (!reserveBuildingSpot(wx, wz, Math.hypot(bw, bd) * 0.58 + 3.5)) continue;

            dummy.position.set(wx, -0.2, wz);
            dummy.rotation.order = 'YXZ';
            dummy.rotation.set(0, -p.yaw + (rand() - 0.5) * 0.18, 0);
            dummy.scale.set(bw, bh, bd);
            dummy.updateMatrix();

            if (rand() > 0.45) {
              brickMatrices.push(dummy.matrix.clone());
            } else {
              concreteMatrices.push(dummy.matrix.clone());
              const palette = [0xffffff, 0xe2e8f0, 0xf1e8dc, 0xcbd5e1];
              bColor.setHex(palette[Math.floor(rand() * palette.length)]);
              concreteColors.push(bColor.clone());
            }
          }
        }
      }
    };

    // City zones along Utrecht-Tiel AND Zaltbommel / 's-Hertogenbosch
    populateCityRange(-100, 42780, 'tiel');
    populateCityRange(38750, 53650, 'den_bosch');

    // 8b. Open Rural Stretches: Dutch Farms ("Boerderijen") + Cultivated Agricultural Fields ("Velden")
    const plowedFieldMat = track(
      new THREE.MeshStandardMaterial({ map: textures.plowedFieldMap, color: 0xffffff, roughness: 0.94 }),
    );
    const wheatFieldMat = track(
      new THREE.MeshStandardMaterial({ map: textures.wheatFieldMap, color: 0xffffff, roughness: 0.9 }),
    );
    const pastureFieldMat = track(
      new THREE.MeshStandardMaterial({ map: textures.dikeGrassMap, color: 0x86efac, roughness: 0.92 }),
    );
    const fieldGeo = track(new THREE.PlaneGeometry(1, 1));
    fieldGeo.rotateX(-Math.PI / 2);
    const plowedMats: THREE.Matrix4[] = [];
    const wheatMats: THREE.Matrix4[] = [];
    const pastureMats: THREE.Matrix4[] = [];
    const siloGeo = track(new THREE.CylinderGeometry(1.5, 1.5, 8.5, 10));
    siloGeo.translate(0, 4.25, 0);
    const siloMats: THREE.Matrix4[] = [];

    const populateRuralRange = (startS: number, endS: number, stepS: number, branch: CorridorBranch) => {
      for (let s = startS; s <= endS; s += stepS) {
        if (isBuildingZoneAt(s, branch)) continue;
        if (
          (s >= 11700 && s <= 12550) ||
          (s >= 17300 && s <= 18500) ||
          (s >= 30400 && s <= 31150) ||
          (branch === 'den_bosch' && ((s >= 37100 && s <= 38800) || (s >= 47000 && s <= 48600)))
        ) {
          continue;
        }

        const p = getTrackPoseAt(s, branch);
        const rLen = Math.hypot(p.tz, p.tx) || 1;
        const rx = -p.tz / rLen;
        const rz = p.tx / rLen;
        const bounds = getCorridorTrackBoundsAt(s, branch);
        const dikeClear = p.y > 0.6 ? p.y * 1.68 + 8 : 0;

        for (const side of [-1, 1] as const) {
          const fw = 58 + rand() * 48;
          const fd = 95 + rand() * 55;
          const rawFieldLat =
            side > 0
              ? bounds.maxLat + dikeClear + 46 + fw * 0.5 + rand() * 45
              : bounds.minLat - dikeClear - 46 - fw * 0.5 - rand() * 45;
          const fieldLat = clearParallelRoadLat(s, rawFieldLat, fw * 0.55, branch);

          dummy.position.set(p.x + rx * fieldLat, -0.15, p.z + rz * fieldLat);
          dummy.rotation.order = 'YXZ';
          dummy.rotation.set(0, -p.yaw, 0);
          dummy.scale.set(fw, 1, fd);
          dummy.updateMatrix();
          const cropRoll = rand();
          if (cropRoll < 0.36) plowedMats.push(dummy.matrix.clone());
          else if (cropRoll < 0.72) wheatMats.push(dummy.matrix.clone());
          else pastureMats.push(dummy.matrix.clone());

          // Add a traditional Dutch Boerderij (Farmhouse + Barn + Feed Silo) beside ~40% of rural plots
          if (rand() > 0.58) {
            const farmRawLat =
              side > 0
                ? bounds.maxLat + dikeClear + 26 + rand() * 14
                : bounds.minLat - dikeClear - 26 - rand() * 14;
            const farmLat = clearParallelRoadLat(s, farmRawLat, 10, branch);
            const fx = p.x + rx * farmLat;
            const fz = p.z + rz * farmLat;
            const barnLat = farmLat + side * 14;
            const barnS = s + 18;
            const pb = getTrackPoseAt(barnS, branch);
            const brLen = Math.hypot(pb.tz, pb.tx) || 1;
            const brx = -pb.tz / brLen;
            const brz = pb.tx / brLen;
            const bx = pb.x + brx * barnLat;
            const bz = pb.z + brz * barnLat;
            if (
              !trackSpatial.isClearOfAllTracksXZ(fx, fz, 17) ||
              !trackSpatial.isClearOfAllTracksXZ(bx, bz, 17)
            ) {
              continue;
            }
            const farmYaw = -p.yaw + (rand() - 0.5) * 0.15;

            dummy.position.set(fx, -0.2, fz);
            dummy.rotation.set(0, farmYaw, 0);
            dummy.scale.set(8.5, 4.4, 15.5);
            dummy.updateMatrix();
            houseWallMatrices.push(dummy.matrix.clone());
            bColor.setHex(0xeedbcb);
            houseWallColors.push(bColor.clone());

            dummy.position.set(fx, 4.2, fz);
            dummy.scale.set(9.1, 3.8, 16.0);
            dummy.updateMatrix();
            houseRoofMatrices.push(dummy.matrix.clone());
            bColor.setHex(0x9a3412);
            houseRoofColors.push(bColor.clone());

            dummy.position.set(bx, -0.2, bz);
            dummy.rotation.set(0, farmYaw, 0);
            dummy.scale.set(8.0, 4.2, 13.0);
            dummy.updateMatrix();
            brickMatrices.push(dummy.matrix.clone());

            dummy.position.set(bx, 4.0, bz);
            dummy.scale.set(8.6, 3.2, 13.4);
            dummy.updateMatrix();
            houseRoofMatrices.push(dummy.matrix.clone());
            bColor.setHex(0x334155);
            houseRoofColors.push(bColor.clone());

            const sx = pb.x + brx * (barnLat + side * 6.5);
            const sz = pb.z + brz * (barnLat + side * 6.5);
            if (trackSpatial.isClearOfAllTracksXZ(sx, sz, 14)) {
              dummy.position.set(sx, -0.2, sz);
              dummy.scale.set(1, 1, 1);
              dummy.updateMatrix();
              siloMats.push(dummy.matrix.clone());
            }
          }
        }
      }
    };
    populateRuralRange(3700, 39400, 190, 'tiel');
    populateRuralRange(31300, 51500, 220, 'den_bosch');

    const addInst = (geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], cols?: THREE.Color[]) => {
      if (mats.length === 0) return;
      const inst = new THREE.InstancedMesh(geo, mat, mats.length);
      for (let i = 0; i < mats.length; i++) {
        inst.setMatrixAt(i, mats[i]);
        if (cols) inst.setColorAt(i, cols[i]);
      }
      inst.instanceMatrix.needsUpdate = true;
      if (cols && inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      group.add(inst);
    };

    addInst(bldgGeo, brickWindowMat, brickMatrices);
    addInst(bldgGeo, modernWindowMat, concreteMatrices, concreteColors);
    addInst(bldgGeo, houseWallMat, houseWallMatrices, houseWallColors);
    addInst(roofGeo, roofTileMat, houseRoofMatrices, houseRoofColors);
    addInst(fieldGeo, plowedFieldMat, plowedMats);
    addInst(fieldGeo, wheatFieldMat, wheatMats);
    addInst(fieldGeo, pastureFieldMat, pastureMats);
    addInst(siloGeo, galvSteelMat, siloMats);
  }

  // === 9. OPEN POLDER TREES, FRIESIAN COWS, WIND TURBINES & DUTCH WINDMILLS ===
  const trunkGeo = track(new THREE.CylinderGeometry(0.22, 0.35, 3.2, 6));
  trunkGeo.translate(0, 1.6, 0);
  const foliageGeo = track(new THREE.ConeGeometry(2.1, 6.2, 7));
  foliageGeo.translate(0, 5.4, 0);
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 }));
  const foliageMat = track(new THREE.MeshStandardMaterial({ color: 0x3b6e2c, roughness: 0.85 }));

  const treeSpatial = createTrackSpatialClearanceIndex();
  const treeTotal = isSoftwareGl ? 1400 : 2400;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeTotal);
  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, treeTotal);
  const treeColor = new THREE.Color();
  let placedTreeCount = 0;

  for (let i = 0; i < treeTotal; i++) {
    const useDenBosch = i >= Math.floor(treeTotal * 0.72);
    const treeBranch: CorridorBranch = useDenBosch ? 'den_bosch' : 'tiel';
    let wx = 0;
    let wz = 0;
    let validSpot = false;

    for (let attempt = 0; attempt < 10; attempt++) {
      let s = useDenBosch ? 30350 + rand() * 22650 : 280 + rand() * 42200;
      // Never spawn trees inside canals or rivers
      if (
        (s >= 1090 && s <= 1190) ||
        (s >= 11940 && s <= 12260) ||
        (s >= 17650 && s <= 18250) ||
        (useDenBosch && ((s >= 37500 && s <= 38500) || (s >= 47400 && s <= 48280)))
      ) {
        s += 950;
      }
      const p = getTrackPoseAt(s, treeBranch);
      const rLen = Math.hypot(p.tz, p.tx) || 1;
      const rx = -p.tz / rLen;
      const rz = p.tx / rLen;
      const side = rand() > 0.5 ? 1 : -1;
      const bounds = getCorridorTrackBoundsAt(s, treeBranch);
      const dikeClear = p.y > 0.6 ? p.y * 1.68 + 8 : 0;
      const offset = 15 + dikeClear + rand() * 120;
      let lat = side > 0 ? bounds.maxLat + offset : bounds.minLat - offset;

      // Clear parallel regional roads too
      for (const pr of PARALLEL_ROADS) {
        const prBr: CorridorBranch = pr.branch ?? 'tiel';
        if (prBr !== treeBranch && s > 30400) continue;
        if (s >= pr.startS - 20 && s <= pr.endS + 20 && Math.abs(lat - pr.latOffset) < 9.5) {
          lat += (lat >= pr.latOffset ? 1 : -1) * 12;
        }
      }

      wx = p.x + rx * lat;
      wz = p.z + rz * lat;
      if (treeSpatial.isClearOfAllTracksXZ(wx, wz, 13.5)) {
        validSpot = true;
        break;
      }
    }
    if (!validSpot) continue;

    const sc = 0.85 + rand() * 0.65;
    dummy.position.set(wx, -0.2, wz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.9 + rand() * 0.35), sc);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(placedTreeCount, dummy.matrix);
    foliageInst.setMatrixAt(placedTreeCount, dummy.matrix);

    treeColor.setHSL(0.26 + (rand() - 0.5) * 0.05, 0.44 + rand() * 0.14, 0.24 + rand() * 0.12);
    foliageInst.setColorAt(placedTreeCount, treeColor);
    placedTreeCount++;
  }
  trunkInst.count = placedTreeCount;
  foliageInst.count = placedTreeCount;
  trunkInst.instanceMatrix.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  foliageInst.instanceMatrix.needsUpdate = true;
  if (foliageInst.instanceColor) foliageInst.instanceColor.needsUpdate = true;
  foliageInst.computeBoundingSphere();
  group.add(trunkInst, foliageInst);

  // Grazing Friesian Cows (black-and-white) strictly in pastures outside city zones, tracks & roads
  const cowCount = 240;
  const cowBodyGeo = track(new THREE.BoxGeometry(1.65, 0.85, 0.78));
  cowBodyGeo.translate(0, 0.75, 0);
  const cowPatchGeo = track(new THREE.BoxGeometry(0.82, 0.88, 0.82));
  cowPatchGeo.translate(0.15, 0.76, 0);
  const cowMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82 }));
  const cowPatchMat = track(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 }));
  const cowInst = new THREE.InstancedMesh(cowBodyGeo, cowMat, cowCount);
  const cowPatchInst = new THREE.InstancedMesh(cowPatchGeo, cowPatchMat, cowCount);
  let cowIdx = 0;
  for (let attempt = 0; attempt < 960 && cowIdx < cowCount; attempt++) {
    const useDb = attempt % 4 === 0;
    const cBranch: CorridorBranch = useDb ? 'den_bosch' : 'tiel';
    const s = useDb ? 31300 + rand() * 20200 : 3700 + rand() * 35600;
    if (isBuildingZoneAt(s, cBranch)) continue;
    if (useDb && ((s >= 37400 && s <= 38600) || (s >= 47300 && s <= 48350))) continue;
    const p = getTrackPoseAt(s, cBranch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;
    const side = rand() > 0.5 ? 1 : -1;
    let lat = side * (26 + rand() * 72);
    for (const pr of PARALLEL_ROADS) {
      if (s >= pr.startS - 20 && s <= pr.endS + 20 && Math.abs(lat - pr.latOffset) < 10) {
        lat += side * 14;
      }
    }
    const cx = p.x + rx * lat;
    const cz = p.z + rz * lat;
    if (!treeSpatial.isClearOfAllTracksXZ(cx, cz, 11.5)) continue;
    dummy.position.set(cx, -0.2, cz);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cowInst.setMatrixAt(cowIdx, dummy.matrix);
    cowPatchInst.setMatrixAt(cowIdx, dummy.matrix);
    cowIdx++;
  }
  cowInst.count = cowIdx;
  cowInst.instanceMatrix.needsUpdate = true;
  cowInst.computeBoundingSphere();
  cowPatchInst.count = cowIdx;
  cowPatchInst.instanceMatrix.needsUpdate = true;
  cowPatchInst.computeBoundingSphere();
  group.add(cowInst, cowPatchInst);

  // Wind Turbines & Traditional Dutch Windmills in Open Countryside (both branches)
  const windTurbineRotors: THREE.Object3D[] = [];
  const windmillSails: THREE.Object3D[] = [];

  for (const [wtDist, wtBranch] of [
    [5200, 'tiel'],
    [12800, 'tiel'],
    [15800, 'tiel'],
    [23500, 'tiel'],
    [27500, 'tiel'],
    [33800, 'tiel'],
    [37200, 'tiel'],
    [34600, 'den_bosch'],
    [44800, 'den_bosch'],
  ] as const) {
    const p = getTrackPoseAt(wtDist, wtBranch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;
    const side = wtDist % 400 === 0 ? -1 : 1;

    const turbine = new THREE.Group();
    turbine.position.set(p.x + rx * side * 95, -0.2, p.z + rz * side * 95);
    turbine.rotation.y = -p.yaw + (side > 0 ? -0.6 : 0.6);

    const tower = new THREE.Mesh(track(new THREE.CylinderGeometry(1.1, 2.2, 48, 10)), whitePostMat);
    tower.position.y = 24;
    const nacelle = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 2.6, 5.5)), whitePostMat);
    nacelle.position.y = 48.5;

    const rotor = new THREE.Group();
    rotor.position.set(0, 48.5, 3.0);
    for (let b = 0; b < 3; b++) {
      const bladePivot = new THREE.Group();
      bladePivot.rotation.z = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 19, 0.25)), whitePostMat);
      blade.position.y = 9.5;
      bladePivot.add(blade);
      rotor.add(bladePivot);
    }
    turbine.add(tower, nacelle, rotor);
    group.add(turbine);
    windTurbineRotors.push(rotor);
  }

  for (const [wmDist, wmBranch] of [
    [6400, 'tiel'],
    [16900, 'tiel'],
    [25800, 'tiel'],
    [49600, 'den_bosch'],
  ] as const) {
    const p = getTrackPoseAt(wmDist, wmBranch);
    const rLen = Math.hypot(p.tz, p.tx) || 1;
    const rx = -p.tz / rLen;
    const rz = p.tx / rLen;

    const mill = new THREE.Group();
    mill.position.set(p.x + rx * -58, -0.2, p.z + rz * -58);
    mill.rotation.y = -p.yaw + 0.4;

    const millBody = new THREE.Mesh(track(new THREE.CylinderGeometry(2.4, 4.4, 13, 8)), brickMat);
    millBody.position.y = 6.5;
    const millCap = new THREE.Mesh(track(new THREE.ConeGeometry(2.8, 3.2, 8)), darkSteelMat);
    millCap.position.y = 14.5;

    const sails = new THREE.Group();
    sails.position.set(0, 12.6, 2.6);
    for (let s = 0; s < 4; s++) {
      const arm = new THREE.Group();
      arm.rotation.z = (s * Math.PI) / 2;
      const spar = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 8.2, 0.22)), whitePostMat);
      spar.position.y = 4.1;
      const canvas = new THREE.Mesh(track(new THREE.BoxGeometry(1.1, 6.2, 0.06)), nsYellowMat);
      canvas.position.set(0.55, 4.8, 0.04);
      arm.add(spar, canvas);
      sails.add(arm);
    }
    mill.add(millBody, millCap, sails);
    group.add(mill);
    windmillSails.push(sails);
  }

  // === 10. WORLD ANIMATIONS & DYNAMIC SIGNAL ASPECTS ===
  const crossingStateById = new Map<string, CrossingState>();

  function updateWorldAnimations(
    dt: number,
    elapsedS: number,
    crossingStates: CrossingState[],
    signalAspects: Record<string, SignalAspect>,
    trainDistM: number,
    activeBoardingStationIdx: number | null,
    boardingProgress: number,
    direction: 1 | -1 = 1,
    timeOfDay: TimeOfDay = 'day',
    southSignalAspects?: Record<string, SignalAspect>,
    northSignalAspects?: Record<string, SignalAspect>,
    aspectsByRole?: Partial<Record<TrackRole, Record<string, SignalAspect>>>,
    playerTrackRole?: TrackRole,
    branch: CorridorBranch = 'tiel',
    aspectsByBranch?: Partial<
      Record<CorridorBranch, Partial<Record<TrackRole, Record<string, SignalAspect>>>>
    >,
  ) {
    const windowTarget =
      timeOfDay === 'night' ? 0.92 : timeOfDay === 'evening' ? 0.48 : timeOfDay === 'morning' ? 0.2 : 0;
    const lampTarget =
      timeOfDay === 'night' ? 2.85 : timeOfDay === 'evening' ? 2.15 : timeOfDay === 'morning' ? 1.55 : 0.85;
    lampGlowMat.emissiveIntensity = THREE.MathUtils.damp(lampGlowMat.emissiveIntensity, lampTarget, 4.5, dt);
    for (const wm of nightWindowMats) {
      wm.emissiveIntensity = THREE.MathUtils.damp(wm.emissiveIntensity, windowTarget, 4.5, dt);
    }

    crossingStateById.clear();
    for (let i = 0; i < crossingStates.length; i++) {
      crossingStateById.set(crossingStates[i].id, crossingStates[i]);
    }

    const flashOn = Math.sin(elapsedS * 10.5) > 0;
    for (let i = 0; i < crossings.length; i++) {
      const built = crossings[i];
      const state = crossingStateById.get(built.id);
      const closed = state ? state.isClosed : false;

      const targetAngle = closed ? 0 : Math.PI * 0.47;
      for (const b of built.barriers) {
        b.rotation.x = THREE.MathUtils.damp(b.rotation.x, targetAngle, 5.5, dt);
      }

      const lIntensity = closed && flashOn ? 3.2 : 0;
      const rIntensity = closed && !flashOn ? 3.2 : 0;
      for (const lm of built.leftLamps) lm.emissiveIntensity = lIntensity;
      for (const rm of built.rightLamps) rm.emissiveIntensity = rIntensity;
    }

    for (const sig of signals) {
      let aspect: SignalAspect;
      const sigBranchKey: CorridorBranch =
        sig.branch === 'den_bosch' ? 'den_bosch' : sig.branch === 'tiel' ? 'tiel' : branch;
      const branchAspects = aspectsByBranch?.[sigBranchKey] ?? aspectsByRole;
      const roleMap = sig.trackRole && branchAspects ? branchAspects[sig.trackRole] : undefined;
      const dirMap = roleMap
        ? roleMap
        : sig.signalDirection === 1 && southSignalAspects
          ? southSignalAspects
          : sig.signalDirection === -1 && northSignalAspects
            ? northSignalAspects
            : signalAspects;
      if (sig.id && dirMap[sig.id]) {
        aspect = dirMap[sig.id];
      } else {
        const sameBranch = !sig.branch || sig.branch === 'common' || sig.branch === branch;
        const sameTrack = sameBranch && (!sig.trackRole || !playerTrackRole || sig.trackRole === playerTrackRole);
        const ahead = (sig.distanceM - trainDistM) * direction;
        if (sameTrack && ahead < 0 && ahead > -350) aspect = 'red';
        else if (sig.speedLimitKmh <= 45 && sameTrack && ahead >= 0 && ahead < 450) aspect = 'orange';
        else if (sig.speedLimitKmh <= 65 && sameTrack) aspect = 'orange_6';
        else aspect = 'green';
      }

      sig.redMat.emissiveIntensity = aspect === 'red' ? 2.8 : 0;
      sig.orangeMat.emissiveIntensity =
        aspect === 'orange' || aspect === 'orange_6' ? 2.6 : 0;
      sig.greenMat.emissiveIntensity = aspect === 'green' ? 2.4 : 0;
      sig.sixMat.emissiveIntensity = aspect === 'orange_6' ? 2.4 : 0;
    }

    const safeDt = Math.min(0.1, Math.max(0, dt));
    for (const road of localMovingRoads) {
      let closedRatio = 0;
      if (road.crossingIndex !== null) {
        const builtCr = crossings[road.crossingIndex];
        const crState = road.crossingId ? crossingStateById.get(road.crossingId) : undefined;
        const curAngle = builtCr?.barriers[0]?.rotation.x ?? Math.PI * 0.47;
        const isClosingOrClosed = (crState?.isClosed ?? false) || curAngle < 1.32;
        closedRatio = isClosingOrClosed ? 1 : 0;
      }
      stepRoadTrafficTrack(road.track, safeDt, closedRatio);
      for (let i = 0; i < road.track.cars.length; i++) {
        road.meshes[i].position.x = road.track.cars[i].posM;
      }
    }

    for (const pr of parallelMovingRoads) {
      stepRoadTrafficTrack(pr.track, safeDt, 0);
      const prBranch: CorridorBranch = pr.def.branch ?? 'tiel';
      for (let i = 0; i < pr.track.cars.length; i++) {
        const car = pr.track.cars[i];
        const pose = getTrackPoseAt(pr.midS + car.posM, prBranch);
        const rLen = Math.hypot(pose.tz, pose.tx) || 1;
        const rx = -pose.tz / rLen;
        const rz = pose.tx / rLen;
        const lat = pr.def.latOffset + car.lane * pr.track.laneOffsetM;
        pr.meshes[i].position.set(pose.x + rx * lat, 0.04, pose.z + rz * lat);
        pr.meshes[i].rotation.y = -pose.yaw + (car.lane === 1 ? Math.PI / 2 : -Math.PI / 2);
      }
    }

    for (const r of windTurbineRotors) {
      r.rotation.z -= dt * 0.85;
    }
    for (const s of windmillSails) {
      s.rotation.z -= dt * 0.52;
    }

    if (activeBoardingStationIdx !== null) {
      const plist = passengersByStation[activeBoardingStationIdx];
      if (plist) {
        for (let i = 0; i < plist.length; i++) {
          const pax = plist[i];
          const localProgress = Math.max(0, Math.min(1, boardingProgress * 1.35 - i * 0.08));
          pax.mesh.position.lerpVectors(pax.homePos, pax.targetPos, localProgress);
          pax.mesh.visible = localProgress < 0.96;
        }
      }
    }
  }

  return {
    group,
    crossings,
    signals,
    windTurbineRotors,
    windmillSails,
    passengersByStation,
    updateWorldAnimations,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
