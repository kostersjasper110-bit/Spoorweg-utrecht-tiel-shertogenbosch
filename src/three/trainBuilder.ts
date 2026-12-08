import * as THREE from 'three';
import { getConsistLayout, getTrainSpec } from '../game/storage';
import type { ConsistCarDescriptor, SltUnitVariant, TrainLiveryId, TrainModelId } from '../game/types';
import {
  createCabDisplayTexture,
  createDestinationBoardTexture,
  type ProceduralTextures,
} from './textures';

export interface BuiltTrain {
  cars: THREE.Group[];
  carOffsetsM: number[];
  carLengthsM: number[];
  carBogieHalfSpansM: number[];
  carLengthM: number;
  bogieHalfSpanM: number;
  rearCouplerAnchors: THREE.Object3D[];
  frontCouplerAnchors: THREE.Object3D[];
  gangways: Array<THREE.Group | null>;
  couplerBars: Array<THREE.Group | null>;
  wheels: THREE.Mesh[];
  leftDoors: THREE.Object3D[];
  rightDoors: THREE.Object3D[];
  wipers: THREE.Object3D[];
  throttleLever: THREE.Object3D;
  headlightLight: THREE.SpotLight;
  headlightMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  interiorLightMat: THREE.MeshStandardMaterial;
  interiorLitMaterials: THREE.MeshStandardMaterial[];
  cabAtbLampMat: THREE.MeshStandardMaterial;
  cabInteriorLight: THREE.PointLight | null;
  saloonLights: THREE.PointLight[];
  cabCameraAnchor: THREE.Object3D;
  noseCameraAnchor: THREE.Object3D;
  dispose: () => void;
}

function makeProfileBandGeometry(
  points: Array<[number, number]>,
  lengthZ: number,
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = track(
    new THREE.ExtrudeGeometry(shape, {
      depth: lengthZ,
      bevelEnabled: false,
      curveSegments: 8,
    }),
  );
  geo.translate(0, 0, -lengthZ * 0.5);
  return geo;
}

// Parametric curved grid builder for sculpted wrap-around cab nose, A-pillars, bezel, and glass
function buildParametricSurface(
  uSegs: number,
  vSegs: number,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  evalFn: (u: number, v: number) => [number, number, number],
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.BufferGeometry {
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices: number[] = [];

  for (let iv = 0; iv < rows; iv++) {
    const tv = iv / vSegs;
    const v = vMin + (vMax - vMin) * tv;
    for (let iu = 0; iu < cols; iu++) {
      const tu = iu / uSegs;
      const u = uMin + (uMax - uMin) * tu;
      const [x, y, z] = evalFn(u, v);
      const idx = iv * cols + iu;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
      uvs[idx * 2] = tu;
      uvs[idx * 2 + 1] = tv;
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Build solid closed wedge-strip loft between outer and inner shells along Z
function buildThickCurvedShell(
  uSegs: number,
  vSegs: number,
  uMin: number,
  uMax: number,
  vMin: number,
  vMax: number,
  evalOuter: (u: number, v: number) => [number, number, number],
  evalInner: (u: number, v: number) => [number, number, number],
  track: <T extends { dispose: () => void }>(item: T) => T,
): THREE.BufferGeometry {
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const layerVerts = cols * rows;
  const positions = new Float32Array(layerVerts * 2 * 3);
  const indices: number[] = [];

  for (let iv = 0; iv < rows; iv++) {
    const v = vMin + ((vMax - vMin) * iv) / vSegs;
    for (let iu = 0; iu < cols; iu++) {
      const u = uMin + ((uMax - uMin) * iu) / uSegs;
      const [ox, oy, oz] = evalOuter(u, v);
      const [ix, iy, iz] = evalInner(u, v);
      const idxO = iv * cols + iu;
      const idxI = layerVerts + idxO;
      positions[idxO * 3] = ox;
      positions[idxO * 3 + 1] = oy;
      positions[idxO * 3 + 2] = oz;
      positions[idxI * 3] = ix;
      positions[idxI * 3 + 1] = iy;
      positions[idxI * 3 + 2] = iz;
    }
  }

  for (let iv = 0; iv < vSegs; iv++) {
    for (let iu = 0; iu < uSegs; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
      const ia = layerVerts + a;
      const ib = layerVerts + b;
      const ic = layerVerts + c;
      const id = layerVerts + d;
      indices.push(ia, ic, ib, ib, ic, id);
    }
  }
  for (let iu = 0; iu < uSegs; iu++) {
    const b0 = iu;
    const b1 = iu + 1;
    indices.push(b0, layerVerts + b0, b1, b1, layerVerts + b0, layerVerts + b1);
    const t0 = vSegs * cols + iu;
    const t1 = t0 + 1;
    indices.push(t0, t1, layerVerts + t0, t1, layerVerts + t1, layerVerts + t0);
  }
  for (let iv = 0; iv < vSegs; iv++) {
    const l0 = iv * cols;
    const l1 = (iv + 1) * cols;
    indices.push(l0, l1, layerVerts + l0, l1, layerVerts + l1, layerVerts + l0);
    const r0 = iv * cols + uSegs;
    const r1 = (iv + 1) * cols + uSegs;
    indices.push(r0, layerVerts + r0, r1, r1, layerVerts + r0, layerVerts + r1);
  }

  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildDutchTrain(params: {
  model: TrainModelId;
  livery: TrainLiveryId;
  consist?: SltUnitVariant[];
  textures: ProceduralTextures;
  destinationText: string;
  isSoftwareGl: boolean;
  isAi?: boolean;
}): BuiltTrain {
  const isAi = Boolean(params.isAi);
  const spec = getTrainSpec(params.model, params.livery, params.consist);
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Calibrated Dutch NS PBR materials
  const nsYellowMat = track(
    new THREE.MeshStandardMaterial({ color: 0xffc917, roughness: 0.28, metalness: 0.14 }),
  );
  const nsBlueMat = track(
    new THREE.MeshStandardMaterial({ color: 0x003082, roughness: 0.28, metalness: 0.18 }),
  );
  const sltWhiteMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.3, metalness: 0.08 }),
  );
  const roofGreyMat = track(
    new THREE.MeshStandardMaterial({ color: 0x3b424d, roughness: 0.5, metalness: 0.28 }),
  );
  const darkNoseMat = track(
    new THREE.MeshStandardMaterial({ color: 0x2d333d, roughness: 0.44, metalness: 0.28 }),
  );
  const underframeMat = track(
    new THREE.MeshStandardMaterial({ color: 0x191e26, roughness: 0.74, metalness: 0.48 }),
  );
  const steelWheelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x8592a3, roughness: 0.24, metalness: 0.88 }),
  );
  const silverRimMat = track(
    new THREE.MeshStandardMaterial({ color: 0xdbe2ec, roughness: 0.26, metalness: 0.65 }),
  );
  const mullionMat = track(
    new THREE.MeshStandardMaterial({ color: 0x161c24, roughness: 0.36, metalness: 0.42 }),
  );
  const interiorWallMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.78, metalness: 0.02 }),
  );
  const interiorCeilingMat = track(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85, metalness: 0.04 }),
  );
  const cabWallMat = track(
    new THREE.MeshStandardMaterial({ color: 0x202733, roughness: 0.65, metalness: 0.14 }),
  );
  const interiorFloorMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.96, metalness: 0.0 }),
  );
  const seatBlueMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.68, metalness: 0.04 }),
  );
  const seatHeadMat = track(
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.62, metalness: 0.04 }),
  );
  const interiorLitMaterials = [
    interiorFloorMat,
    interiorWallMat,
    interiorCeilingMat,
    cabWallMat,
    seatBlueMat,
    seatHeadMat,
  ];
  const interiorLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef3c7,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    }),
  );
  const cabAtbLampMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );
  const sideGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f253c,
      roughness: 0.08,
      metalness: 0.22,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const frontGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x132c47,
      roughness: 0.06,
      metalness: 0.22,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xffeba8,
      emissiveIntensity: 2.8,
      roughness: 0.12,
    }),
  );
  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.6,
      roughness: 0.22,
    }),
  );
  const dimLampMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.22, metalness: 0.3 }),
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({ color: 0x181c23, roughness: 0.88, metalness: 0.08 }),
  );
  const destTex = track(createDestinationBoardTexture(params.destinationText));
  const destMat = track(new THREE.MeshBasicMaterial({ map: destTex }));
  const cabDisplayTex = track(createCabDisplayTexture());
  const cabDisplayMat = track(new THREE.MeshBasicMaterial({ map: cabDisplayTex }));
  const contactShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: params.textures.contactShadowMap,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );
  const flowSideMat = track(
    new THREE.MeshStandardMaterial({
      map: params.textures.virmFlowSideMap,
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.14,
    }),
  );
  const noseLogoMat = track(
    new THREE.MeshBasicMaterial({ map: params.textures.nsNoseLogoMap, transparent: true }),
  );
  const flankLogoMat = track(
    new THREE.MeshBasicMaterial({ map: params.textures.nsFlankLogoMap, transparent: true }),
  );
  const class1Mat = track(
    new THREE.MeshBasicMaterial({ map: params.textures.class1BadgeMap, transparent: true }),
  );
  const class2Mat = track(
    new THREE.MeshBasicMaterial({ map: params.textures.class2BadgeMap, transparent: true }),
  );

  const isVirm = spec.doubleDeck;
  const isFlow = spec.livery === 'virm_flow';

  // Build car descriptors: VIRM keeps uniform 4-car 25.5m deck layout; SLT uses exact SLT-4 / SLT-6 consist layout!
  const carDescriptors: ConsistCarDescriptor[] = isVirm
    ? Array.from({ length: spec.carCount }, (_, i) => ({
        globalIndex: i,
        unitIndex: 0,
        carInUnitIndex: i,
        unitSize: 4 as const,
        lengthM: spec.carLengthM,
        bogieHalfSpanM: spec.carLengthM * 0.33,
        offsetM: i * (spec.carLengthM + 0.68),
        isUnitFrontCab: i === 0,
        isUnitRearCab: i === spec.carCount - 1,
        isTrainLead: i === 0,
        isTrainTail: i === spec.carCount - 1,
        connectionToPrev: i === 0 ? ('none' as const) : ('gangway' as const),
        hasPantograph: i === 1,
        classNumber: i === 0 ? (1 as const) : (2 as const),
      }))
    : getConsistLayout(spec.consist).cars;

  const cars: THREE.Group[] = [];
  const carOffsetsM: number[] = [];
  const carLengthsM: number[] = [];
  const carBogieHalfSpansM: number[] = [];
  const rearCouplerAnchors: THREE.Object3D[] = [];
  const frontCouplerAnchors: THREE.Object3D[] = [];
  const gangways: Array<THREE.Group | null> = [];
  const couplerBars: Array<THREE.Group | null> = [];
  const wheels: THREE.Mesh[] = [];
  const leftDoors: THREE.Object3D[] = [];
  const rightDoors: THREE.Object3D[] = [];
  const wipers: THREE.Object3D[] = [];

  const width = 2.88;
  const halfW = width * 0.5;

  // Reusable bogie & wheel geometries (rail top = 0.16, wheel radius = 0.44 => axle center at y = 0.60)
  const wheelRadius = 0.44;
  const wheelGeo = track(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.15, 20));
  wheelGeo.rotateZ(Math.PI / 2);
  const flangeGeo = track(new THREE.CylinderGeometry(wheelRadius + 0.035, wheelRadius + 0.035, 0.03, 20));
  flangeGeo.rotateZ(Math.PI / 2);
  const brakeDiscGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.17, 14));
  brakeDiscGeo.rotateZ(Math.PI / 2);
  const axleGeo = track(new THREE.CylinderGeometry(0.085, 0.085, 1.72, 10));
  axleGeo.rotateZ(Math.PI / 2);
  const sideBeamGeo = track(new THREE.BoxGeometry(0.22, 0.3, 2.75));
  const bolsterGeo = track(new THREE.BoxGeometry(2.02, 0.28, 0.68));
  const springGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.26, 10));

  const seatCushionGeo = track(new THREE.BoxGeometry(0.46, 0.14, 0.44));
  const seatBackGeo = track(new THREE.BoxGeometry(0.46, 0.62, 0.11));
  const seatHeadGeo = track(new THREE.BoxGeometry(0.36, 0.14, 0.12));

  let throttleLever: THREE.Object3D = new THREE.Group();
  let headlightLight: THREE.SpotLight = new THREE.SpotLight(0xfff4d6, 0);
  let cabInteriorLight: THREE.PointLight | null = null;
  const saloonLights: THREE.PointLight[] = [];
  let cabCameraAnchor: THREE.Object3D = new THREE.Object3D();
  let noseCameraAnchor: THREE.Object3D = new THREE.Object3D();

  const seatPedestalGeo = track(new THREE.BoxGeometry(0.16, 0.36, 0.22));
  const populateDeckInterior = (
    carGroup: THREE.Group,
    deckY: number,
    zStart: number,
    zEnd: number,
    ceilingY: number,
    doorZones: number[],
  ) => {
    const spanLen = Math.max(2, zEnd - zStart);
    const centerZ = (zStart + zEnd) * 0.5;
    const innerHalfW = halfW - 0.14;

    const floor = new THREE.Mesh(
      track(new THREE.BoxGeometry(innerHalfW * 2, 0.08, spanLen)),
      interiorFloorMat,
    );
    floor.position.set(0, deckY, centerZ);
    carGroup.add(floor);

    // Ceiling liner + TWO straight parallel ceiling light strips running front-to-back (x = +-0.56m)
    const ceilingPanel = new THREE.Mesh(
      track(new THREE.BoxGeometry(innerHalfW * 1.72, 0.04, spanLen)),
      interiorCeilingMat,
    );
    ceilingPanel.position.set(0, ceilingY + 0.045, centerZ);
    carGroup.add(ceilingPanel);

    const lightHousingGeo = track(new THREE.BoxGeometry(0.16, 0.03, spanLen - 0.24));
    const lightStripGeo = track(new THREE.BoxGeometry(0.12, 0.045, spanLen - 0.26));
    for (const side of [-1, 1]) {
      const lx = side * 0.56;
      const housing = new THREE.Mesh(lightHousingGeo, silverRimMat);
      housing.position.set(lx, ceilingY + 0.015, centerZ);
      const lightStrip = new THREE.Mesh(lightStripGeo, interiorLightMat);
      lightStrip.position.set(lx, ceilingY - 0.005, centerZ);
      carGroup.add(housing, lightStrip);
    }

    // Subtle overhead luggage racks flanking the dual ceiling light strips
    const rackGeo = track(new THREE.BoxGeometry(0.4, 0.035, spanLen - 1.0));
    for (const side of [-1, 1]) {
      const rack = new THREE.Mesh(rackGeo, silverRimMat);
      rack.position.set(side * (innerHalfW - 0.22), ceilingY - 0.44, centerZ);
      carGroup.add(rack);
    }

    const pedMatrices: THREE.Matrix4[] = [];
    const seatMatrices: THREE.Matrix4[] = [];
    const backMatrices: THREE.Matrix4[] = [];
    const headMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (let sz = zStart + 0.95; sz <= zEnd - 0.95; sz += 1.45) {
      if (doorZones.some((dz) => Math.abs(sz - dz) < 1.25)) continue;
      for (const side of [-1, 1]) {
        for (const lane of [0.56, 1.04]) {
          const sx = side * lane;
          dummy.position.set(sx, deckY + 0.22, sz);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          pedMatrices.push(dummy.matrix.clone());

          dummy.position.set(sx, deckY + 0.44, sz);
          dummy.updateMatrix();
          seatMatrices.push(dummy.matrix.clone());

          dummy.position.set(sx, deckY + 0.72, sz + 0.18);
          dummy.updateMatrix();
          backMatrices.push(dummy.matrix.clone());

          dummy.position.set(sx, deckY + 1.04, sz + 0.17);
          dummy.updateMatrix();
          headMatrices.push(dummy.matrix.clone());
        }
      }
    }

    if (seatMatrices.length > 0) {
      const peds = new THREE.InstancedMesh(seatPedestalGeo, underframeMat, pedMatrices.length);
      const cushions = new THREE.InstancedMesh(seatCushionGeo, seatBlueMat, seatMatrices.length);
      const backs = new THREE.InstancedMesh(seatBackGeo, seatBlueMat, backMatrices.length);
      const heads = new THREE.InstancedMesh(seatHeadGeo, seatHeadMat, headMatrices.length);
      for (let i = 0; i < seatMatrices.length; i++) {
        peds.setMatrixAt(i, pedMatrices[i]);
        cushions.setMatrixAt(i, seatMatrices[i]);
        backs.setMatrixAt(i, backMatrices[i]);
        heads.setMatrixAt(i, headMatrices[i]);
      }
      peds.instanceMatrix.needsUpdate = true;
      cushions.instanceMatrix.needsUpdate = true;
      backs.instanceMatrix.needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      peds.computeBoundingSphere();
      cushions.computeBoundingSphere();
      backs.computeBoundingSphere();
      heads.computeBoundingSphere();
      carGroup.add(peds, cushions, backs, heads);
    }
  };

  for (let c = 0; c < carDescriptors.length; c++) {
    const desc = carDescriptors[c];
    const carGroup = new THREE.Group();
    const carLen = desc.lengthM;
    const bogieHalfSpanM = desc.bogieHalfSpanM;
    const isFrontCab = desc.isUnitFrontCab;
    const isRearCab = desc.isUnitRearCab;
    const isTrainLead = desc.isTrainLead;
    const isTrainTail = desc.isTrainTail;

    carOffsetsM.push(desc.offsetM);
    carLengthsM.push(carLen);
    carBogieHalfSpansM.push(bogieHalfSpanM);

    const noseLen = isVirm ? 2.24 : 2.12;
    const bodyStartZ = isFrontCab ? -carLen * 0.5 + noseLen : -carLen * 0.5 + 0.12;
    const bodyEndZ = isRearCab ? carLen * 0.5 - noseLen : carLen * 0.5 - 0.12;
    const bodyLen = bodyEndZ - bodyStartZ;
    const bodyCenterZ = (bodyStartZ + bodyEndZ) * 0.5;

    // Contact shadow plane just above ballast
    const shadowPlane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(width * 1.42, carLen * 1.02)),
      contactShadowMat,
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.05;
    carGroup.add(shadowPlane);

    // Underframe chassis + equipment pods between bogies
    const chassis = new THREE.Mesh(
      track(new THREE.BoxGeometry(width - 0.24, 0.34, bodyLen - 0.1)),
      underframeMat,
    );
    chassis.position.set(0, 0.94, bodyCenterZ);
    chassis.castShadow = true;
    carGroup.add(chassis);

    const equipSpan = bogieHalfSpanM * 1.15;
    const trBox = new THREE.Mesh(
      track(new THREE.BoxGeometry(width - 0.58, 0.42, equipSpan * 0.62)),
      roofGreyMat,
    );
    trBox.position.set(0, 0.68, bodyCenterZ);
    carGroup.add(trBox);

    const airTankGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 1.55, 10));
    airTankGeo.rotateX(Math.PI / 2);
    for (const side of [-0.95, 0.95]) {
      const tank = new THREE.Mesh(airTankGeo, underframeMat);
      tank.position.set(side, 0.66, bodyCenterZ + 2.4);
      carGroup.add(tank);
    }

    // Detailed Sculpted Bogies
    for (const bz of [-bogieHalfSpanM, bogieHalfSpanM]) {
      const bogie = new THREE.Group();
      bogie.position.set(0, 0.6, bz);

      const bolster = new THREE.Mesh(bolsterGeo, underframeMat);
      bolster.position.y = 0.14;
      bogie.add(bolster);

      for (const sx of [-0.96, 0.96]) {
        const sideBeam = new THREE.Mesh(sideBeamGeo, underframeMat);
        sideBeam.position.set(sx, 0.08, 0);
        bogie.add(sideBeam);

        const coil = new THREE.Mesh(springGeo, roofGreyMat);
        coil.position.set(sx * 0.92, 0.22, 0);
        bogie.add(coil);
      }

      for (const wz of [-0.95, 0.95]) {
        const axle = new THREE.Mesh(axleGeo, underframeMat);
        axle.position.set(0, 0, wz);
        bogie.add(axle);

        for (const wx of [-0.74, 0.74]) {
          const w = new THREE.Mesh(wheelGeo, steelWheelMat);
          w.position.set(wx, 0, wz);
          const flange = new THREE.Mesh(flangeGeo, steelWheelMat);
          flange.position.set(wx > 0 ? -0.07 : 0.07, 0, 0);
          const disc = new THREE.Mesh(brakeDiscGeo, roofGreyMat);
          w.add(flange, disc);
          bogie.add(w);
          wheels.push(w);
        }
      }
      carGroup.add(bogie);
    }

    // Open corridor portals on articulated non-cab ends (kept high so dual ceiling light strips run clearly through)
    const addPortalWall = (zPos: number) => {
      const topH = isVirm ? 1.15 : 0.34;
      const wallH = isVirm ? 3.2 : 2.35;
      const jambW = (width - 1.56) * 0.5;
      const topY = isVirm ? 4.35 - topH * 0.5 : 3.56 - topH * 0.5;
      const jambGeo = track(new THREE.BoxGeometry(jambW, wallH, 0.14));
      for (const side of [-1, 1]) {
        const jamb = new THREE.Mesh(jambGeo, roofGreyMat);
        jamb.position.set(side * (width * 0.5 - 0.08 - jambW * 0.5), 1.2 + wallH * 0.5, zPos);
        carGroup.add(jamb);
      }
      const header = new THREE.Mesh(
        track(new THREE.BoxGeometry(width - 0.16, topH, 0.14)),
        roofGreyMat,
      );
      header.position.set(0, topY, zPos);
      carGroup.add(header);
    };
    if (!isFrontCab) {
      addPortalWall(bodyStartZ + 0.07);
    }
    if (!isRearCab) {
      addPortalWall(bodyEndZ - 0.07);
    }

    const buildPlugDoorLeaves = (
      doorZones: number[],
      doorMat: THREE.Material,
      doorBottomY: number,
      doorHeight: number,
    ) => {
      const doorCenterY = doorBottomY + doorHeight * 0.5;
      const jambGeo = track(new THREE.BoxGeometry(0.11, doorHeight, 0.055));
      const lintelGeo = track(new THREE.BoxGeometry(0.12, 0.1, 1.44));
      const sillStepGeo = track(new THREE.BoxGeometry(0.24, 0.06, 1.38));
      const stanchionGeo = track(new THREE.CylinderGeometry(0.028, 0.028, doorHeight - 0.12, 8));
      const partScreenGeo = track(new THREE.BoxGeometry(0.86, doorHeight - 0.24, 0.04));
      const vestLightGeo = track(new THREE.BoxGeometry(0.95, 0.05, 0.75));

      const leafW = 0.66;
      const lowPanelH = doorHeight * 0.49;
      const winH = doorHeight * 0.43;
      const topBarH = doorHeight * 0.08;
      const lowPanelGeo = track(new THREE.BoxGeometry(0.065, lowPanelH, leafW));
      const stileGeo = track(new THREE.BoxGeometry(0.065, winH, 0.11));
      const topBarGeo = track(new THREE.BoxGeometry(0.065, topBarH, leafW));
      const leafGlassGeo = track(new THREE.BoxGeometry(0.03, winH, leafW - 0.22));
      const edgeSealGeo = track(new THREE.BoxGeometry(0.072, doorHeight - 0.02, 0.032));

      for (const dz of doorZones) {
        if (!isAi) {
          const vestLight = new THREE.Mesh(vestLightGeo, interiorLightMat);
          vestLight.position.set(0, doorBottomY + doorHeight + 0.04, dz);
          carGroup.add(vestLight);
        }

        for (const side of [-1, 1]) {
          const jFront = new THREE.Mesh(jambGeo, mullionMat);
          jFront.position.set(side * (halfW - 0.03), doorCenterY, dz - 0.69);
          const jRear = new THREE.Mesh(jambGeo, mullionMat);
          jRear.position.set(side * (halfW - 0.03), doorCenterY, dz + 0.69);
          const lintel = new THREE.Mesh(lintelGeo, mullionMat);
          lintel.position.set(side * (halfW - 0.03), doorBottomY + doorHeight + 0.03, dz);
          const stepPlate = new THREE.Mesh(sillStepGeo, steelWheelMat);
          stepPlate.position.set(side * (halfW - 0.06), doorBottomY + 0.02, dz);
          carGroup.add(jFront, jRear, lintel, stepPlate);

          if (!isAi) {
            for (const poleZ of [dz - 0.56, dz + 0.56]) {
              const pole = new THREE.Mesh(stanchionGeo, nsYellowMat);
              pole.position.set(side * (halfW - 0.34), doorCenterY, poleZ);
              carGroup.add(pole);
            }
            for (const partZ of [dz - 0.88, dz + 0.88]) {
              const part = new THREE.Mesh(partScreenGeo, sideGlassMat);
              part.position.set(side * (halfW - 0.56), doorCenterY, partZ);
              part.renderOrder = 3;
              carGroup.add(part);
            }
          }

          for (const leafDir of [-1, 1] as const) {
            const leafGroup = new THREE.Group();
            const baseX = side * (halfW + 0.008);
            const baseZ = dz + leafDir * (leafW * 0.5 + 0.005);
            leafGroup.position.set(baseX, doorCenterY, baseZ);
            leafGroup.userData = { side, baseX, baseZ, slideDir: leafDir };

            const lowPanel = new THREE.Mesh(lowPanelGeo, doorMat);
            lowPanel.position.y = -doorHeight * 0.5 + lowPanelH * 0.5;

            const stileOuter = new THREE.Mesh(stileGeo, doorMat);
            stileOuter.position.set(
              0,
              -doorHeight * 0.5 + lowPanelH + winH * 0.5,
              leafDir * (leafW * 0.5 - 0.055),
            );
            const stileInner = new THREE.Mesh(stileGeo, doorMat);
            stileInner.position.set(
              0,
              -doorHeight * 0.5 + lowPanelH + winH * 0.5,
              -leafDir * (leafW * 0.5 - 0.055),
            );

            const topBar = new THREE.Mesh(topBarGeo, doorMat);
            topBar.position.y = doorHeight * 0.5 - topBarH * 0.5;

            const leafGlass = new THREE.Mesh(leafGlassGeo, sideGlassMat);
            leafGlass.position.y = -doorHeight * 0.5 + lowPanelH + winH * 0.5;
            leafGlass.renderOrder = 4;

            const rubberEdge = new THREE.Mesh(edgeSealGeo, rubberMat);
            rubberEdge.position.z = -leafDir * (leafW * 0.5 - 0.01);

            leafGroup.add(lowPanel, stileOuter, stileInner, topBar, leafGlass, rubberEdge);
            carGroup.add(leafGroup);
            if (side < 0) leftDoors.push(leafGroup);
            else rightDoors.push(leafGroup);
          }
        }
      }
    };

    if (!isVirm) {
      // === NS SLT SPRINTER CAR BODY (hollow interior walls + dual ceiling light channels!) ===
      const doorOffsets = [bodyCenterZ - bodyLen * 0.25, bodyCenterZ + bodyLen * 0.25];
      const doorHalfW = 0.68;
      const wallSpans: Array<[number, number]> = [
        [bodyStartZ, doorOffsets[0] - doorHalfW],
        [doorOffsets[0] + doorHalfW, doorOffsets[1] - doorHalfW],
        [doorOffsets[1] + doorHalfW, bodyEndZ],
      ];

      // Hollow left/right blue cantrail bars above doors (y = 3.12..3.22m, NEVER blocking ceiling!)
      const cantrailBarGeo = track(new THREE.BoxGeometry(0.11, 0.1, bodyLen));
      for (const side of [-1, 1]) {
        const cantrailBar = new THREE.Mesh(cantrailBarGeo, nsBlueMat);
        cantrailBar.position.set(side * (halfW - 0.065), 3.17, bodyCenterZ);
        carGroup.add(cantrailBar);
      }

      for (const [z0, z1] of wallSpans) {
        const spanLen = z1 - z0;
        if (spanLen <= 0.12) continue;
        const spanCenterZ = (z0 + z1) * 0.5;

        // Hollow LEFT & RIGHT lower white body side shells (no solid block cutting through the seats!)
        for (const side of [-1, 1]) {
          const wallPts: Array<[number, number]> =
            side > 0
              ? [
                  [halfW - 0.16, 1.02],
                  [halfW - 0.04, 1.02],
                  [halfW, 1.38],
                  [halfW, 2.06],
                  [halfW - 0.11, 2.06],
                  [halfW - 0.11, 1.38],
                ]
              : [
                  [-halfW + 0.04, 1.02],
                  [-halfW + 0.16, 1.02],
                  [-halfW + 0.11, 1.38],
                  [-halfW + 0.11, 2.06],
                  [-halfW, 2.06],
                  [-halfW, 1.38],
                ];
          const sideLowerProfile = makeProfileBandGeometry(wallPts, spanLen, track);
          const lowerSideWall = new THREE.Mesh(sideLowerProfile, sltWhiteMat);
          lowerSideWall.position.z = spanCenterZ;
          lowerSideWall.castShadow = true;
          lowerSideWall.receiveShadow = true;
          carGroup.add(lowerSideWall);

          // Interior lower side wainscoting panel inside coach
          const innerTrim = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.03, 0.72, spanLen)),
            interiorWallMat,
          );
          innerTrim.position.set(side * (halfW - 0.125), 1.68, spanCenterZ);
          carGroup.add(innerTrim);

          // Signature thin NS yellow sill stripe along outer bottom skirt
          const sillStripe = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.055, 0.12, spanLen)),
            nsYellowMat,
          );
          sillStripe.position.set(side * (halfW - 0.015), 1.16, spanCenterZ);
          carGroup.add(sillStripe);

          // Hollow left/right blue upper window-header strips (leave ceiling wide open!)
          const headerSide = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.11, 0.22, spanLen)),
            nsBlueMat,
          );
          headerSide.position.set(side * (halfW - 0.065), 3.04, spanCenterZ);
          carGroup.add(headerSide);

          const glass = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.04, 0.88, spanLen - 0.04)),
            sideGlassMat,
          );
          glass.position.set(side * (halfW - 0.05), 2.5, spanCenterZ);
          glass.renderOrder = 3;
          carGroup.add(glass);
        }
      }

      // Window pillars between windows (dark mullions inside the royal-blue window band)
      const pillarGeo = track(new THREE.BoxGeometry(0.12, 0.9, 0.34));
      for (let z = bodyStartZ + 0.5; z <= bodyEndZ - 0.5; z += 2.15) {
        if (doorOffsets.some((dz) => Math.abs(z - dz) < doorHalfW + 0.24)) continue;
        for (const side of [-1, 1]) {
          const p = new THREE.Mesh(pillarGeo, nsBlueMat);
          p.position.set(side * (halfW - 0.06), 2.5, z);
          carGroup.add(p);
        }
      }

      // Hollow curved white cantrail shoulders + high hollow roof arch (keeps interior ceiling clear at y = 3.44!)
      for (const side of [-1, 1]) {
        const shoulderPts: Array<[number, number]> =
          side > 0
            ? [
                [halfW - 0.16, 3.21],
                [halfW - 0.05, 3.21],
                [halfW - 0.22, 3.48],
                [halfW - 0.42, 3.58],
                [halfW - 0.48, 3.51],
                [halfW - 0.3, 3.42],
              ]
            : [
                [-halfW + 0.05, 3.21],
                [-halfW + 0.16, 3.21],
                [-halfW + 0.3, 3.42],
                [-halfW + 0.48, 3.51],
                [-halfW + 0.42, 3.58],
                [-halfW + 0.22, 3.48],
              ];
        const shoulderMesh = new THREE.Mesh(
          makeProfileBandGeometry(shoulderPts, bodyLen, track),
          sltWhiteMat,
        );
        shoulderMesh.position.z = bodyCenterZ;
        carGroup.add(shoulderMesh);
      }

      const roofProfile = makeProfileBandGeometry(
        [
          [-halfW + 0.42, 3.58],
          [halfW - 0.42, 3.58],
          [halfW - 0.65, 3.75],
          [0, 3.84],
          [-halfW + 0.65, 3.75],
        ],
        bodyLen - 0.14,
        track,
      );
      const roof = new THREE.Mesh(roofProfile, roofGreyMat);
      roof.position.z = bodyCenterZ;
      carGroup.add(roof);

      for (const hz of [-bodyLen * 0.26, bodyLen * 0.26]) {
        const hvac = new THREE.Mesh(track(new THREE.BoxGeometry(1.42, 0.2, 2.5)), sltWhiteMat);
        hvac.position.set(0, 3.87, bodyCenterZ + hz);
        carGroup.add(hvac);
      }

      // Flank NS double-arrow logo & 1/2 class numbers matching reference photo
      const logoZ = bodyCenterZ;
      const classZ = isFrontCab ? bodyStartZ + 1.3 : bodyCenterZ - 1.1;
      const flankLogoGeo = track(new THREE.PlaneGeometry(0.95, 0.46));
      const classGeo = track(new THREE.PlaneGeometry(0.32, 0.32));
      const classMat = desc.classNumber === 1 ? class1Mat : class2Mat;

      for (const side of [-1, 1]) {
        const logo = new THREE.Mesh(flankLogoGeo, flankLogoMat);
        logo.position.set(side * (halfW + 0.012), 1.62, logoZ);
        logo.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;

        const cls = new THREE.Mesh(classGeo, classMat);
        cls.position.set(side * (halfW + 0.012), 2.86, classZ);
        cls.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;

        carGroup.add(logo, cls);
      }

      // Rooftop air intake louvers right behind cab shoulder on cab cars (matching photo!)
      if (isFrontCab || isRearCab) {
        const louverZ = isFrontCab ? bodyStartZ + 0.95 : bodyEndZ - 0.95;
        const louverGeo = track(new THREE.BoxGeometry(0.06, 0.14, 0.18));
        for (const side of [-1, 1]) {
          for (let li = 0; li < 4; li++) {
            const louv = new THREE.Mesh(louverGeo, darkNoseMat);
            louv.position.set(side * (halfW - 0.24), 3.44, louverZ + (li - 1.5) * 0.3);
            louv.rotation.z = side * 0.62;
            carGroup.add(louv);
          }
        }
      }

      if (!isAi) {
        populateDeckInterior(carGroup, 1.24, bodyStartZ + 0.35, bodyEndZ - 0.35, 3.42, doorOffsets);
        if (c === 0) {
          for (const lOff of [-bodyLen * 0.26, bodyLen * 0.26]) {
            const saloonPt = new THREE.PointLight(0xfff1cc, 1.5, 4.2, 2.0);
            saloonPt.position.set(0, 3.2, bodyCenterZ + lOff);
            carGroup.add(saloonPt);
            saloonLights.push(saloonPt);
          }
        } else if (c === 1) {
          const saloonPt = new THREE.PointLight(0xfff1cc, 1.4, 4.2, 2.0);
          saloonPt.position.set(0, 3.2, bodyCenterZ);
          carGroup.add(saloonPt);
          saloonLights.push(saloonPt);
        }
      }
      buildPlugDoorLeaves(doorOffsets, nsYellowMat, 1.14, 2.02);
    } else {
      // === NS VIRM DOUBLE-DECKER ===
      const doorOffsets = [bodyCenterZ - bodyLen * 0.31, bodyCenterZ + bodyLen * 0.31];
      const doorHalfW = 0.68;
      const wallSpans: Array<[number, number]> = [
        [bodyStartZ, doorOffsets[0] - doorHalfW],
        [doorOffsets[0] + doorHalfW, doorOffsets[1] - doorHalfW],
        [doorOffsets[1] + doorHalfW, bodyEndZ],
      ];

      for (const [z0, z1] of wallSpans) {
        const spanLen = z1 - z0;
        if (spanLen <= 0.12) continue;
        const spanCenterZ = (z0 + z1) * 0.5;

        const lowerWall = makeProfileBandGeometry(
          [
            [-halfW + 0.14, 1.04],
            [halfW - 0.14, 1.04],
            [halfW, 1.42],
            [halfW, 1.56],
            [-halfW, 1.56],
            [-halfW, 1.42],
          ],
          spanLen,
          track,
        );
        const lowerDeckWall = new THREE.Mesh(lowerWall, nsYellowMat);
        lowerDeckWall.position.z = spanCenterZ;
        lowerDeckWall.castShadow = true;
        carGroup.add(lowerDeckWall);

        const midBelt = new THREE.Mesh(
          track(new THREE.BoxGeometry(width - 0.04, 0.8, spanLen)),
          isFlow ? nsYellowMat : nsBlueMat,
        );
        midBelt.position.set(0, 2.66, spanCenterZ);
        carGroup.add(midBelt);

        const lowGlassGeo = track(new THREE.BoxGeometry(0.04, 0.7, spanLen - 0.04));
        const upGlassGeo = track(new THREE.BoxGeometry(0.04, 0.72, spanLen - 0.04));
        for (const side of [-1, 1]) {
          const lg = new THREE.Mesh(lowGlassGeo, sideGlassMat);
          lg.position.set(side * (halfW - 0.05), 1.91, spanCenterZ);
          lg.renderOrder = 3;
          const ug = new THREE.Mesh(upGlassGeo, sideGlassMat);
          ug.position.set(side * (halfW - 0.11), 3.42, spanCenterZ);
          ug.renderOrder = 3;
          carGroup.add(lg, ug);
        }
      }

      const upperHeaderProfile = makeProfileBandGeometry(
        [
          [-halfW + 0.14, 3.78],
          [halfW - 0.14, 3.78],
          [halfW - 0.34, 4.18],
          [halfW - 0.54, 4.38],
          [-halfW + 0.54, 4.38],
          [-halfW + 0.34, 4.18],
        ],
        bodyLen,
        track,
      );
      const upperHeader = new THREE.Mesh(upperHeaderProfile, isFlow ? nsBlueMat : nsYellowMat);
      upperHeader.position.z = bodyCenterZ;
      carGroup.add(upperHeader);

      const roofProfile = makeProfileBandGeometry(
        [
          [-halfW + 0.54, 4.38],
          [halfW - 0.54, 4.38],
          [halfW - 0.78, 4.52],
          [0, 4.58],
          [-halfW + 0.78, 4.52],
        ],
        bodyLen - 0.16,
        track,
      );
      const roof = new THREE.Mesh(roofProfile, roofGreyMat);
      roof.position.z = bodyCenterZ;
      carGroup.add(roof);

      for (const hz of [-bodyLen * 0.28, bodyLen * 0.28]) {
        const hvac = new THREE.Mesh(
          track(new THREE.BoxGeometry(1.35, 0.2, 2.8)),
          isFlow ? nsBlueMat : nsYellowMat,
        );
        hvac.position.set(0, 4.6, bodyCenterZ + hz);
        carGroup.add(hvac);
      }

      const lowPillarGeo = track(new THREE.BoxGeometry(0.12, 0.72, 0.34));
      const upPillarGeo = track(new THREE.BoxGeometry(0.12, 0.74, 0.34));
      for (let z = bodyStartZ + 0.45; z <= bodyEndZ - 0.45; z += 1.85) {
        if (doorOffsets.some((dz) => Math.abs(z - dz) < doorHalfW + 0.24)) continue;
        for (const side of [-1, 1]) {
          const lp = new THREE.Mesh(lowPillarGeo, isFlow ? nsYellowMat : nsBlueMat);
          lp.position.set(side * (halfW - 0.06), 1.91, z);
          const up = new THREE.Mesh(upPillarGeo, isFlow ? nsYellowMat : nsBlueMat);
          up.position.set(side * (halfW - 0.12), 3.42, z);
          carGroup.add(lp, up);
        }
      }

      if (isFlow) {
        const flowPanelGeo = track(new THREE.PlaneGeometry(bodyLen * 0.36, 0.92));
        for (const side of [-1, 1]) {
          const panel = new THREE.Mesh(flowPanelGeo, flowSideMat);
          panel.position.set(side * (halfW + 0.008), 2.66, bodyCenterZ);
          panel.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
          carGroup.add(panel);
        }
      }

      if (!isAi) {
        populateDeckInterior(carGroup, 1.18, bodyStartZ + 0.35, bodyEndZ - 0.35, 2.38, doorOffsets);
        populateDeckInterior(carGroup, 2.74, bodyStartZ + 0.35, bodyEndZ - 0.35, 4.18, doorOffsets);
        if (c === 0) {
          for (const deckLy of [2.15, 3.96]) {
            const saloonPt = new THREE.PointLight(0xfff1cc, 1.35, 3.8, 2.0);
            saloonPt.position.set(0, deckLy, bodyCenterZ);
            carGroup.add(saloonPt);
            saloonLights.push(saloonPt);
          }
        }
      }
      buildPlugDoorLeaves(doorOffsets, isFlow ? nsYellowMat : nsBlueMat, 1.16, 2.04);
    }

    // Dynamic Coupler / Gangway Anchors between Car c-1 and Car c
    const bulkheadMidY = isVirm ? 2.75 : 2.38;
    const endFaceZ = carLen * 0.5 - 0.12;
    if (c > 0) {
      const fAnchor = new THREE.Object3D();
      if (desc.connectionToPrev === 'coupler') {
        fAnchor.position.set(0, 1.06, -carLen * 0.5 + 0.1);
      } else {
        fAnchor.position.set(0, bulkheadMidY, -endFaceZ);
      }
      carGroup.add(fAnchor);
      frontCouplerAnchors.push(fAnchor);
    }
    if (c < carDescriptors.length - 1) {
      const nextDesc = carDescriptors[c + 1];
      const rAnchor = new THREE.Object3D();
      if (nextDesc.connectionToPrev === 'coupler') {
        rAnchor.position.set(0, 1.06, carLen * 0.5 - 0.1);
      } else {
        rAnchor.position.set(0, bulkheadMidY, endFaceZ);
      }
      carGroup.add(rAnchor);
      rearCouplerAnchors.push(rAnchor);
    }

    // Single-Arm Dutch 1500V DC Pantograph on each unit's Car 1
    if (desc.hasPantograph) {
      const pantoGroup = new THREE.Group();
      const baseY = isVirm ? 4.62 : 3.84;
      pantoGroup.position.set(0, baseY, 0);
      const baseFrame = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.1, 1.45)), underframeMat);
      pantoGroup.add(baseFrame);
      for (const ix of [-0.45, 0.45]) {
        for (const iz of [-0.55, 0.55]) {
          const ins = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.08, 0.18, 8)), sltWhiteMat);
          ins.position.set(ix, 0.08, iz);
          pantoGroup.add(ins);
        }
      }
      const lowerArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.08, 1.38)), steelWheelMat);
      lowerArm.position.set(0, 0.4, 0.25);
      lowerArm.rotation.x = 0.52;
      const upperArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.07, 1.38)), steelWheelMat);
      upperArm.position.set(0, 0.9, 0.25);
      upperArm.rotation.x = -0.5;
      const bow = new THREE.Mesh(track(new THREE.BoxGeometry(1.68, 0.05, 0.14)), steelWheelMat);
      bow.position.set(0, 5.42 - baseY, 0.7);
      pantoGroup.add(lowerArm, upperArm, bow);
      carGroup.add(pantoGroup);
    }

    // === SCULPTED FLAT-FACED NS SLT (OR VIRM) CAB NOSE & INTERIOR ===
    if (isFrontCab || isRearCab) {
      const cabGroup = new THREE.Group();
      cabGroup.position.set(0, 0, isFrontCab ? bodyStartZ : bodyEndZ);
      if (isRearCab) cabGroup.rotation.y = Math.PI;

      const noseSkirtY = isVirm ? 0.88 : 0.56;
      const topY = isVirm ? 4.56 : 3.84;
      const vApron = isVirm ? 0.14 : 0.21;
      const vSill = isVirm ? 0.44 : 0.44;
      const vBrow = isVirm ? 0.78 : 0.84;
      const winU = isVirm ? 0.66 : 0.68;
      const sillY = noseSkirtY + (topY - noseSkirtY) * vSill;
      const browY = noseSkirtY + (topY - noseSkirtY) * vBrow;

      const evalCabPoint = (
        u: number,
        vHeight: number,
        inset = 0,
      ): [number, number, number] => {
        const absU = Math.abs(u);
        const y = noseSkirtY + (topY - noseSkirtY) * vHeight;

        if (isVirm) {
          // Authentic broad, blunt, aerodynamic Dutch NS VIRM double-decker nose (flat face, ovoid mask, rounded forehead dome!)
          const roofTaper = vHeight > 0.78 ? Math.pow((vHeight - 0.78) / 0.22, 1.1) * 0.62 : 0;
          let centerZ: number;
          if (vHeight <= 0.14) {
            const t = vHeight / 0.14;
            centerZ = -noseLen * (0.88 + 0.12 * Math.sin(t * Math.PI * 0.5));
          } else if (vHeight <= 0.44) {
            const t = (vHeight - 0.14) / 0.3;
            centerZ = -noseLen * (1.0 - 0.11 * t * t);
          } else if (vHeight <= 0.78) {
            const t = (vHeight - 0.44) / 0.34;
            const sillZ = -noseLen * 0.89;
            const browZ = -noseLen * 0.56;
            centerZ = sillZ + (browZ - sillZ) * t;
          } else {
            const t = (vHeight - 0.78) / 0.22;
            centerZ = -noseLen * 0.56 * (1 - Math.pow(t, 1.65));
          }
          const forwardFrac = Math.max(0, Math.min(1, -centerZ / noseLen));
          const halfWidthHere = (halfW - roofTaper) * (1 - 0.045 * forwardFrac) - inset;
          const crown = 0.09 * u * u;
          const shoulder =
            Math.pow(Math.max(0, (absU - 0.64) / 0.36), 2.0) * (0.48 * forwardFrac + 0.16);
          const cornerCurveZ = crown + shoulder;
          return [u * halfWidthHere, y, centerZ + cornerCurveZ + inset * 0.75];
        }

        // Authentic broad, upright, gently-crowned Dutch NS SLT nose!
        const roofTaper = vHeight > 0.76 ? Math.pow((vHeight - 0.76) / 0.24, 1.35) * 0.34 : 0;
        let centerZ: number;
        if (vHeight <= 0.21) {
          // Low aerodynamic dark apron bowing smoothly around coupler bay
          const t = vHeight / 0.21;
          centerZ = -noseLen * (0.9 + 0.1 * Math.sin(t * Math.PI * 0.5));
        } else if (vHeight <= 0.44) {
          // Broad upright white nose fascia (almost flat!)
          const t = (vHeight - 0.21) / 0.23;
          centerZ = -noseLen * (1.0 - 0.1 * t * t);
        } else if (vHeight <= 0.84) {
          // Large raked flush windshield plane
          const t = (vHeight - 0.44) / 0.4;
          const sillZ = -noseLen * 0.9;
          const browZ = -noseLen * 0.56;
          centerZ = sillZ + (browZ - sillZ) * t;
        } else {
          // Smooth dark anthracite roof brow arching back to car roof
          const t = (vHeight - 0.84) / 0.16;
          const browZ = -noseLen * 0.56;
          centerZ = browZ * (1 - t * t);
        }

        const forwardFrac = Math.max(0, Math.min(1, -centerZ / noseLen));
        const halfWidthHere = (halfW - roofTaper) * (1 - 0.045 * forwardFrac) - inset;
        const crown = 0.12 * u * u;
        const shoulder =
          Math.pow(Math.max(0, (absU - 0.68) / 0.32), 2.0) * (0.48 * forwardFrac + 0.14);
        const cornerCurveZ = crown + shoulder;
        return [u * halfWidthHere, y, centerZ + cornerCurveZ + inset * 0.75];
      };

      // 1. Lower dark charcoal aerodynamic bumper skirt (v = 0 .. vApron; thinner dark chin on VIRM so yellow bumper wraps low)
      const skirtGeo = buildThickCurvedShell(
        18,
        4,
        -1,
        1,
        0,
        isVirm ? 0.065 : vApron,
        (u, v) => evalCabPoint(u, v, 0),
        (u, v) => evalCabPoint(u, v, 0.16),
        track,
      );
      cabGroup.add(new THREE.Mesh(skirtGeo, darkNoseMat));

      // Center curved dark coupler arch fascia
      if (!isVirm) {
        const archMaskGeo = buildParametricSurface(
          14,
          5,
          -0.52,
          0.52,
          vApron - 0.02,
          vApron + 0.115,
          (u, v) => {
            const vTop = vApron + 0.11 * (1 - (u / 0.52) * (u / 0.52));
            const clampedV = Math.min(v, vTop);
            return evalCabPoint(u, clampedV, -0.006);
          },
          track,
        );
        cabGroup.add(new THREE.Mesh(archMaskGeo, darkNoseMat));
      } else {
        // Rectangular-arched black coupler bay opening at bottom center of VIRM yellow nose (matching reference photo!)
        const couplerMouthGeo = buildParametricSurface(
          10,
          4,
          -0.36,
          0.36,
          0.055,
          0.26,
          (u, v) => evalCabPoint(u, v, -0.006),
          track,
        );
        cabGroup.add(new THREE.Mesh(couplerMouthGeo, underframeMat));
      }

      // 2. Main white (or VIRM yellow) lower nose cheek fascia
      const lowerNoseStartV = isVirm ? 0.065 : vApron;
      const lowerNoseGeo = buildThickCurvedShell(
        20,
        7,
        -1,
        1,
        lowerNoseStartV,
        vSill,
        (u, v) => evalCabPoint(u, v, 0),
        (u, v) => evalCabPoint(u, v, 0.16),
        track,
      );
      const lowerNoseMat = isVirm ? nsYellowMat : sltWhiteMat;
      const lowerNoseMesh = new THREE.Mesh(lowerNoseGeo, lowerNoseMat);
      lowerNoseMesh.castShadow = true;
      cabGroup.add(lowerNoseMesh);

      if (isVirm) {
        // Iconic NS VIRM ovoid dark-anthracite front mask wrapping around windshield, A-light chin, and upper brow!
        const ovoidMaskChinGeo = buildParametricSurface(
          16,
          5,
          -0.76,
          0.76,
          0.32,
          vSill + 0.015,
          (u, v) => {
            const uNorm = u / 0.76;
            const vBottom = 0.32 + 0.095 * Math.pow(uNorm, 4);
            return evalCabPoint(u, Math.max(v, vBottom), -0.018);
          },
          track,
        );
        const ovoidMaskTopGeo = buildParametricSurface(
          16,
          6,
          -0.76,
          0.76,
          vBrow - 0.01,
          0.955,
          (u, v) => {
            const uNorm = u / 0.76;
            const vTopCap = 0.955 - 0.105 * Math.pow(uNorm, 4);
            return evalCabPoint(u, Math.min(v, vTopCap), -0.018);
          },
          track,
        );
        const ovoidMaskLeftGeo = buildParametricSurface(
          3,
          8,
          -0.78,
          -winU + 0.01,
          vSill,
          vBrow,
          (u, v) => evalCabPoint(u, v, -0.018),
          track,
        );
        const ovoidMaskRightGeo = buildParametricSurface(
          3,
          8,
          winU - 0.01,
          0.78,
          vSill,
          vBrow,
          (u, v) => evalCabPoint(u, v, -0.018),
          track,
        );
        cabGroup.add(
          new THREE.Mesh(ovoidMaskChinGeo, darkNoseMat),
          new THREE.Mesh(ovoidMaskTopGeo, darkNoseMat),
          new THREE.Mesh(ovoidMaskLeftGeo, darkNoseMat),
          new THREE.Mesh(ovoidMaskRightGeo, darkNoseMat),
        );
      } else {
        // Signature NS Blue Horseshoe / U-Mask beneath windshield connecting both A-pillars!
        const underWinBlueGeo = buildThickCurvedShell(
          20,
          4,
          -1,
          1,
          0,
          1,
          (u, t) => {
            const vMin = vSill - 0.032 - 0.028 * (1 - u * u);
            const vMax = vSill + 0.02;
            return evalCabPoint(u, vMin + (vMax - vMin) * t, -0.004);
          },
          (u, t) => {
            const vMin = vSill - 0.032 - 0.028 * (1 - u * u);
            const vMax = vSill + 0.02;
            return evalCabPoint(u, vMin + (vMax - vMin) * t, 0.08);
          },
          track,
        );
        cabGroup.add(new THREE.Mesh(underWinBlueGeo, nsBlueMat));

        // Thin NS Blue brow stripe right above windshield
        const browBlueGeo = buildThickCurvedShell(
          16,
          2,
          -1,
          1,
          vBrow - 0.01,
          vBrow + 0.045,
          (u, v) => evalCabPoint(u, v, -0.004),
          (u, v) => evalCabPoint(u, v, 0.08),
          track,
        );
        cabGroup.add(new THREE.Mesh(browBlueGeo, nsBlueMat));
      }

      // 3. Left & Right Wrap-Around Cab Side Cheeks, A-Pillars & Side Mirrors
      const sideCheekMat = isVirm ? nsYellowMat : nsBlueMat;
      for (const side of [-1, 1]) {
        const uInner = side > 0 ? winU : -1.0;
        const uOuter = side > 0 ? 1.0 : -winU;

        const pillarGeo = buildThickCurvedShell(
          6,
          8,
          uInner,
          uOuter,
          vSill,
          vBrow,
          (u, v) => evalCabPoint(u, v, 0),
          (u, v) => evalCabPoint(u, v, 0.16),
          track,
        );
        const pillarMesh = new THREE.Mesh(pillarGeo, sideCheekMat);
        pillarMesh.castShadow = true;
        cabGroup.add(pillarMesh);

        // Lower cab side wall connecting A-pillar back to bodyStartZ (z = 0)
        const cheekBelowGeo = buildParametricSurface(
          4,
          5,
          0,
          1,
          isVirm ? 0.065 : 0.16,
          isVirm ? vBrow : vSill,
          (tZ, v) => {
            const [px, py, pz] = evalCabPoint(side, v, 0);
            return [side * halfW + (px - side * halfW) * tZ, py, pz * tZ];
          },
          track,
        );
        const cheekBelowMat = lowerNoseMat.clone();
        cheekBelowMat.side = THREE.DoubleSide;
        track(cheekBelowMat);
        cabGroup.add(new THREE.Mesh(cheekBelowGeo, cheekBelowMat));

        // VIRM cheek flows smoothly up to browY without protruding box blocks

        if (!isVirm) {
          // Dark lower skirt fairing curving down ahead of front bogie + yellow bottom sill stripe
          const cheekSkirtGeo = buildParametricSurface(
            4,
            3,
            0,
            1,
            0.0,
            vApron,
            (tZ, v) => {
              const [px, py, pz] = evalCabPoint(side, v, 0);
              const bodyY = 0.94 + (1.25 - 0.94) * (v / vApron);
              return [side * halfW + (px - side * halfW) * tZ, bodyY + (py - bodyY) * tZ, pz * tZ];
            },
            track,
          );
          const cheekSkirtMat = darkNoseMat.clone();
          cheekSkirtMat.side = THREE.DoubleSide;
          track(cheekSkirtMat);
          cabGroup.add(new THREE.Mesh(cheekSkirtGeo, cheekSkirtMat));

          const cabYellowStripe = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.06, 0.12, noseLen * 0.56)),
            nsYellowMat,
          );
          cabYellowStripe.position.set(side * (halfW - 0.01), 1.16, -noseLen * 0.28);
          cabGroup.add(cabYellowStripe);

          // Royal blue cab flank band flush with main coach window belt (y = 2.06..3.22)
          const cabBlueSide = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.08, 1.16, noseLen * 0.56)),
            nsBlueMat,
          );
          cabBlueSide.position.set(side * (halfW - 0.05), 2.64, -noseLen * 0.28);
          cabGroup.add(cabBlueSide);

          // Curved white cantrail shoulder bridging passenger roof shoulder cleanly onto cab flank
          const cabCantrailGeo = buildParametricSurface(
            5,
            4,
            0,
            1,
            0.808,
            vBrow + 0.035,
            (tZ, v) => {
              const [px, py, pz] = evalCabPoint(side, v, 0);
              const tFrac = (v - 0.808) / (vBrow + 0.035 - 0.808);
              const bodyX = side * (halfW - 0.05 - 0.14 * tFrac);
              return [bodyX + (px - bodyX) * tZ, py, pz * tZ];
            },
            track,
          );
          const cabCantrailMat = sltWhiteMat.clone();
          cabCantrailMat.side = THREE.DoubleSide;
          track(cabCantrailMat);
          cabGroup.add(new THREE.Mesh(cabCantrailGeo, cabCantrailMat));

          // Black aerodynamic cab side mirror next to A-pillar
          const mirrorArm = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.16, 0.04, 0.04)),
            mullionMat,
          );
          mirrorArm.position.set(side * (halfW + 0.06), sillY + 0.52, -noseLen * 0.46);
          const mirrorPod = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.09, 0.34, 0.12)),
            mullionMat,
          );
          mirrorPod.position.set(side * (halfW + 0.12), sillY + 0.38, -noseLen * 0.48);
          cabGroup.add(mirrorArm, mirrorPod);
        }

        // Open panoramic cab side windows with slim top/bottom/corner frames (no opaque backing slab!)
        const sideWinH = isVirm ? (browY - sillY) * 0.68 : 0.88;
        const sideWinL = noseLen * 0.44;
        const sideWinY = isVirm ? (sillY + browY) * 0.5 : 2.54;
        const sideWinZ = -noseLen * 0.27;
        const winFrameTB = track(new THREE.BoxGeometry(0.05, 0.04, sideWinL + 0.06));
        const winFrameLR = track(new THREE.BoxGeometry(0.05, sideWinH + 0.04, 0.045));
        for (const dy of [-sideWinH * 0.5, sideWinH * 0.5]) {
          const bar = new THREE.Mesh(winFrameTB, mullionMat);
          bar.position.set(side * (halfW - 0.012), sideWinY + dy, sideWinZ);
          cabGroup.add(bar);
        }
        for (const dz of [-sideWinL * 0.5, sideWinL * 0.5]) {
          const bar = new THREE.Mesh(winFrameLR, mullionMat);
          bar.position.set(side * (halfW - 0.012), sideWinY, sideWinZ + dz);
          cabGroup.add(bar);
        }
        const cabSideWin = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.028, sideWinH, sideWinL)),
          sideGlassMat,
        );
        cabSideWin.position.set(side * (halfW - 0.008), sideWinY, sideWinZ);
        cabSideWin.renderOrder = 3;
        cabGroup.add(cabSideWin);
      }

      // 4. Sculpted Upper Roof Helmet / Brow (authentic VIRM charcoal-grey rounded forehead dome matching photo!)
      const browMat = isVirm ? darkNoseMat : roofGreyMat;
      const roofHelmetGeo = buildThickCurvedShell(
        20,
        7,
        -1,
        1,
        isVirm ? vBrow : vBrow + 0.035,
        1.0,
        (u, v) => evalCabPoint(u, v, 0),
        (u, v) => evalCabPoint(u, v, 0.15),
        track,
      );
      const roofHelmet = new THREE.Mesh(roofHelmetGeo, browMat);
      roofHelmet.castShadow = true;
      cabGroup.add(roofHelmet);

      for (const side of [-1, 1]) {
        const roofSideFillGeo = buildParametricSurface(
          6,
          6,
          0,
          1,
          isVirm ? vBrow : vBrow + 0.035,
          1.0,
          (tZ, v) => {
            const [px, py, pz] = evalCabPoint(side, v, 0);
            const roofTaper = isVirm
              ? v > 0.78
                ? Math.pow((v - 0.78) / 0.22, 1.1) * 0.62
                : 0
              : v > 0.76
                ? Math.pow((v - 0.76) / 0.24, 1.35) * 0.34
                : 0;
            const bodyX = side * (halfW - roofTaper);
            return [bodyX + (px - bodyX) * tZ, py, pz * tZ];
          },
          track,
        );
        const roofSideMat = (isVirm ? (isFlow ? nsBlueMat : nsYellowMat) : browMat).clone();
        roofSideMat.side = THREE.DoubleSide;
        track(roofSideMat);
        cabGroup.add(new THREE.Mesh(roofSideFillGeo, roofSideMat));
      }

      // 5. Flush Black Rubber Windshield Gasket Surround
      const bezelTopGeo = buildThickCurvedShell(
        14,
        2,
        -winU,
        winU,
        vBrow - 0.028,
        vBrow + 0.018,
        (u, v) => evalCabPoint(u, v, -0.006),
        (u, v) => evalCabPoint(u, v, 0.03),
        track,
      );
      const bezelBotGeo = buildThickCurvedShell(
        14,
        2,
        -winU,
        winU,
        vSill - 0.008,
        vSill + 0.026,
        (u, v) => evalCabPoint(u, v, -0.006),
        (u, v) => evalCabPoint(u, v, 0.03),
        track,
      );
      const bezelLeftGeo = buildThickCurvedShell(
        2,
        8,
        -winU - 0.02,
        -winU + 0.035,
        vSill,
        vBrow,
        (u, v) => evalCabPoint(u, v, -0.006),
        (u, v) => evalCabPoint(u, v, 0.03),
        track,
      );
      const bezelRightGeo = buildThickCurvedShell(
        2,
        8,
        winU - 0.035,
        winU + 0.02,
        vSill,
        vBrow,
        (u, v) => evalCabPoint(u, v, -0.006),
        (u, v) => evalCabPoint(u, v, 0.03),
        track,
      );
      cabGroup.add(
        new THREE.Mesh(bezelTopGeo, rubberMat),
        new THREE.Mesh(bezelBotGeo, rubberMat),
        new THREE.Mesh(bezelLeftGeo, rubberMat),
        new THREE.Mesh(bezelRightGeo, rubberMat),
      );

      // 6. Crystal-Clear Panoramic Windshield Glass
      const curvedWindshieldGeo = buildParametricSurface(
        16,
        10,
        -winU,
        winU,
        vSill + 0.015,
        vBrow - 0.015,
        (u, v) => evalCabPoint(u, v, 0.018),
        track,
      );
      const windshieldMesh = new THREE.Mesh(curvedWindshieldGeo, frontGlassMat);
      windshieldMesh.renderOrder = 5;
      cabGroup.add(windshieldMesh);

      // 7. Amber LED Destination Display integrated behind top of windshield
      const [, destY, destZ] = evalCabPoint(0, vBrow - 0.045, 0.07);
      const destBoard = new THREE.Mesh(track(new THREE.PlaneGeometry(1.32, 0.21)), destMat);
      destBoard.position.set(0, destY, destZ);
      destBoard.rotation.order = 'YXZ';
      destBoard.rotation.set(-0.36, Math.PI, 0);
      cabGroup.add(destBoard);

      // 8. Recessed Dark Coupler Cavity & Scharfenberg Automatic Coupler
      const isOuterEnd = isFrontCab ? isTrainLead : isTrainTail;
      const pocket = new THREE.Mesh(track(new THREE.BoxGeometry(0.76, 0.44, 0.34)), underframeMat);
      pocket.position.set(0, 1.04, -noseLen + 0.14);
      const couplerHead = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.38, 0.24, isOuterEnd ? 0.44 : 0.28)),
        underframeMat,
      );
      couplerHead.position.set(0, 1.04, isOuterEnd ? -noseLen - 0.14 : -noseLen - 0.02);
      const couplerCone = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.06, 0.09, 0.14, 10)),
        steelWheelMat,
      );
      couplerCone.rotation.x = Math.PI / 2;
      couplerCone.position.set(0.08, 1.04, isOuterEnd ? -noseLen - 0.36 : -noseLen - 0.16);
      cabGroup.add(pocket, couplerHead, couplerCone);

      // 9. Centered NS Nose Crest + Twin Flush Headlights / Tail Lights + Center A-Signal
      if (isVirm) {
        const [, logoY, logoZ] = evalCabPoint(0, 0.31, -0.012);
        const noseLogo = new THREE.Mesh(track(new THREE.PlaneGeometry(0.42, 0.2)), noseLogoMat);
        noseLogo.position.set(0, logoY, logoZ);
        noseLogo.rotation.set(0.12, Math.PI, 0);
        cabGroup.add(noseLogo);
      } else {
        const [, logoY, logoZ] = evalCabPoint(0, 0.34, -0.012);
        const noseLogo = new THREE.Mesh(track(new THREE.PlaneGeometry(0.46, 0.22)), noseLogoMat);
        noseLogo.position.set(0, logoY, logoZ);
        noseLogo.rotation.set(0.14, Math.PI, 0);
        cabGroup.add(noseLogo);
      }

      const bezelGeo = track(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 14));
      bezelGeo.rotateX(Math.PI / 2);
      const lampGeo = track(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14));
      lampGeo.rotateX(Math.PI / 2);
      const activeLampMat =
        isFrontCab && isTrainLead
          ? headlightMat
          : isRearCab && isTrainTail
            ? taillightMat
            : dimLampMat;

      if (isVirm) {
        // Horizontal dark rectangular corner headlamp pods in yellow apron + center chin A-signal (matching VIRM photo!)
        const podHousingGeo = track(new THREE.BoxGeometry(0.38, 0.19, 0.14));
        for (const side of [-1, 1]) {
          const [lx, ly, lz] = evalCabPoint(side * 0.56, 0.27, -0.025);
          const pod = new THREE.Mesh(podHousingGeo, underframeMat);
          pod.position.set(lx, ly, lz);
          pod.rotation.y = side * -0.14;
          cabGroup.add(pod);
          for (const innerOff of [-0.08, 0.08]) {
            const lamp = new THREE.Mesh(lampGeo, activeLampMat);
            lamp.scale.set(0.68, 0.68, 1);
            lamp.position.set(lx + innerOff, ly, lz - 0.032);
            cabGroup.add(lamp);
          }
        }
        if (isFrontCab && isTrainLead) {
          const [, ty, tz] = evalCabPoint(0, 0.39, -0.032);
          const topLampBezel = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 14)).rotateX(Math.PI / 2),
            silverRimMat,
          );
          topLampBezel.position.set(0, ty, tz);
          const topLamp = new THREE.Mesh(lampGeo, headlightMat);
          topLamp.scale.setScalar(0.82);
          topLamp.position.set(0, ty, tz - 0.024);
          cabGroup.add(topLampBezel, topLamp);
        }
      } else {
        for (const side of [-1, 1]) {
          const [lx, ly, lz] = evalCabPoint(side * 0.52, 0.32, -0.015);
          const bezel = new THREE.Mesh(bezelGeo, silverRimMat);
          bezel.position.set(lx, ly, lz);
          const lamp = new THREE.Mesh(lampGeo, activeLampMat);
          lamp.position.set(lx, ly, lz - 0.025);
          cabGroup.add(bezel, lamp);
        }
        if (isFrontCab && isTrainLead) {
          const [, ty, tz] = evalCabPoint(0, vBrow + 0.07, -0.02);
          const topLampBezel = new THREE.Mesh(
            track(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 14)).rotateX(Math.PI / 2),
            silverRimMat,
          );
          topLampBezel.position.set(0, ty, tz);
          const topLamp = new THREE.Mesh(lampGeo, headlightMat);
          topLamp.scale.setScalar(0.85);
          topLamp.position.set(0, ty, tz - 0.02);
          cabGroup.add(topLampBezel, topLamp);
        }
      }

      // === 10. REWORKED 3D DRIVER CAB INTERIOR (SKIPPED FOR AI TRAINS TO BOOST FPS!) ===
      if (!isAi) {
        const cabFloorY = isVirm ? 1.82 : 1.24;
        const cabFloor = new THREE.Mesh(
          track(new THREE.BoxGeometry(width - 0.72, 0.08, noseLen * 0.64)),
          interiorFloorMat,
        );
        cabFloor.position.set(0, cabFloorY, -noseLen * 0.34);
        cabGroup.add(cabFloor);

        // Dark anthracite cab headliner + overhead sun visor bar
        const cabCeiling = new THREE.Mesh(
          track(new THREE.BoxGeometry(width - 1.48, 0.08, noseLen * 0.44)),
          cabWallMat,
        );
        cabCeiling.position.set(0, topY - 0.26, -noseLen * 0.22);
        const sunVisor = new THREE.Mesh(
          track(new THREE.BoxGeometry(width * 0.68, 0.14, 0.06)),
          rubberMat,
        );
        sunVisor.position.set(0, browY - 0.1, -noseLen * 0.58);
        sunVisor.rotation.x = 0.24;
        cabGroup.add(cabCeiling, sunVisor);

        // Dark left/right cab rear door framing + wide transparent framed sliding glass door into saloon
        const partJambW = 0.68;
        const partDoorW = width - 0.28 - partJambW * 2;
        const partJambH = topY - cabFloorY - 0.24;
        const partJambGeo = track(new THREE.BoxGeometry(partJambW, partJambH, 0.1));
        for (const side of [-1, 1]) {
          const jamb = new THREE.Mesh(partJambGeo, cabWallMat);
          jamb.position.set(
            side * (partDoorW * 0.5 + partJambW * 0.5),
            cabFloorY + 0.02 + partJambH * 0.5,
            -0.05,
          );
          const switchStrip = new THREE.Mesh(
            track(new THREE.BoxGeometry(partJambW * 0.58, 0.48, 0.04)),
            underframeMat,
          );
          switchStrip.position.set(side * (partDoorW * 0.5 + partJambW * 0.5), cabFloorY + 0.91, -0.11);
          cabGroup.add(jamb, switchStrip);
        }
        const partLintel = new THREE.Mesh(
          track(new THREE.BoxGeometry(partDoorW + 0.1, 0.42, 0.1)),
          cabWallMat,
        );
        partLintel.position.set(0, topY - 0.52, -0.05);
        const doorKick = new THREE.Mesh(
          track(new THREE.BoxGeometry(partDoorW, 0.24, 0.08)),
          cabWallMat,
        );
        doorKick.position.set(0, cabFloorY + 0.16, -0.05);
        const doorGlassH = Math.max(1.2, topY - cabFloorY - 1.0);
        const doorGlass = new THREE.Mesh(
          track(new THREE.BoxGeometry(partDoorW - 0.1, doorGlassH, 0.03)),
          sideGlassMat,
        );
        doorGlass.position.set(0, cabFloorY + 0.3 + doorGlassH * 0.5, -0.05);
        doorGlass.renderOrder = 3;
        const doorHandle = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.04, 0.22, 0.05)),
          silverRimMat,
        );
        doorHandle.position.set(partDoorW * 0.34, cabFloorY + 0.88, -0.1);
        cabGroup.add(partLintel, doorKick, doorGlass, doorHandle);

        // Dual parallel cab ceiling light strips matching the two straight saloon light lines
        for (const side of [-1, 1]) {
          const cabCeilingLight = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.12, 0.04, noseLen * 0.56)),
            interiorLightMat,
          );
          cabCeilingLight.position.set(side * 0.56, topY - 0.28, -noseLen * 0.3);
          cabGroup.add(cabCeilingLight);
        }

        // Ergonomic NS driver seat scaled to cabFloorY so rear glance clears backrest into saloon
        const seatZ = -noseLen * 0.34;
        const seatBase = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.14, 0.2, 0.48, 10)),
          underframeMat,
        );
        seatBase.position.set(0, cabFloorY + 0.26, seatZ);
        const seatPan = new THREE.Mesh(track(new THREE.BoxGeometry(0.5, 0.11, 0.46)), seatBlueMat);
        seatPan.position.set(0, cabFloorY + 0.52, seatZ);
        const seatBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.44, 0.1)), seatBlueMat);
        seatBack.position.set(0, cabFloorY + 0.78, seatZ + 0.19);
        seatBack.rotation.x = 0.06;
        const seatHead = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.12, 0.1)), seatHeadMat);
        seatHead.position.set(0, cabFloorY + 1.06, seatZ + 0.2);
        const armrestGeo = track(new THREE.BoxGeometry(0.07, 0.055, 0.32));
        for (const side of [-1, 1]) {
          const arm = new THREE.Mesh(armrestGeo, cabWallMat);
          arm.position.set(side * 0.27, cabFloorY + 0.7, seatZ + 0.04);
          cabGroup.add(arm);
        }
        cabGroup.add(seatBase, seatPan, seatBack, seatHead);

      // Contoured dark graphite cab console + angled side consoles + recessed MMI/ATB pod visible from eye height
      const deskZ = -noseLen * 0.62;
      const deskPedestal = new THREE.Mesh(
        track(new THREE.BoxGeometry(width - 1.32, 0.62, 0.44)),
        underframeMat,
      );
      deskPedestal.position.set(0, sillY - 0.34, deskZ + 0.02);
      const deskTop = new THREE.Mesh(
        track(new THREE.BoxGeometry(width - 1.12, 0.16, 0.5)),
        cabWallMat,
      );
      deskTop.position.set(0, sillY - 0.02, deskZ);
      const deskGlareHood = new THREE.Mesh(
        track(new THREE.BoxGeometry(1.06, 0.13, 0.28)),
        rubberMat,
      );
      deskGlareHood.position.set(0, sillY + 0.12, deskZ - 0.12);
      cabGroup.add(deskPedestal, deskTop, deskGlareHood);

      for (const side of [-1, 1]) {
        const wingConsole = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.28, 0.42, 0.56)),
          cabWallMat,
        );
        wingConsole.position.set(side * 0.68, sillY - 0.2, deskZ + 0.24);
        wingConsole.rotation.y = side * -0.18;
        const switchBezel = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.18, 0.04, 0.28)),
          mullionMat,
        );
        switchBezel.position.set(side * 0.68, sillY + 0.02, deskZ + 0.24);
        switchBezel.rotation.y = side * -0.18;
        cabGroup.add(wingConsole, switchBezel);
      }

      const mmiBezel = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.74, 0.34, 0.06)),
        mullionMat,
      );
      mmiBezel.position.set(0, sillY + 0.13, deskZ - 0.05);
      mmiBezel.rotation.x = -0.68;
      const mmiDisplay = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.66, 0.28)),
        cabDisplayMat,
      );
      mmiDisplay.position.set(0, sillY + 0.152, deskZ - 0.032);
      mmiDisplay.rotation.x = -0.68;
      cabGroup.add(mmiBezel, mmiDisplay);

      const atbLampHousing = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12)),
        mullionMat,
      );
      atbLampHousing.position.set(0.42, sillY + 0.11, deskZ - 0.01);
      atbLampHousing.rotation.x = -0.68;
      const atbLampDisc = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.04, 0.04, 0.048, 12)),
        cabAtbLampMat,
      );
      atbLampDisc.position.set(0.42, sillY + 0.114, deskZ - 0.008);
      atbLampDisc.rotation.x = -0.68;
      cabGroup.add(atbLampHousing, atbLampDisc);

      const eStopCap = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.04, 0.04, 0.045, 10)),
        taillightMat,
      );
      eStopCap.position.set(0.54, sillY + 0.08, deskZ + 0.12);
      cabGroup.add(eStopCap);

      // Lead-only interactive wipers, vertical throttle/brake quadrant, camera anchors & lighting
      if (isFrontCab && isTrainLead) {
        const [wx0, wy0, wz0] = evalCabPoint(0.24, vSill + 0.04, -0.02);
        const [, topWinY, topWinZ] = evalCabPoint(0, vBrow - 0.05, -0.02);
        const glassSlopeAngle = Math.atan2(topWinZ - wz0, topWinY - wy0);
        const wiperLen = Math.hypot(topWinY - wy0, topWinZ - wz0) * 0.72;

        // Authentic SLT single heavy diagonal wiper sweeping across front windshield
        const wiperOrigins = isVirm ? [-0.34, 0.34] : [0.24];
        for (const uW of wiperOrigins) {
          const [wx, wy, wz] = uW === 0.24 ? [wx0, wy0, wz0] : evalCabPoint(uW, vSill + 0.04, -0.02);
          const wiperPivot = new THREE.Group();
          wiperPivot.position.set(wx, wy, wz);
          wiperPivot.rotation.x = glassSlopeAngle;
          wiperPivot.rotation.z = -1.12;
          const arm = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.028, wiperLen, 0.024)),
            underframeMat,
          );
          arm.position.y = wiperLen * 0.5;
          const blade = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.02, wiperLen * 0.65, 0.024)),
            rubberMat,
          );
          blade.position.set(0, wiperLen * 0.68, -0.012);
          wiperPivot.add(arm, blade);
          cabGroup.add(wiperPivot);
          wipers.push(wiperPivot);
        }

        // Throttle / brake quadrant housing + vertical lever arm
        const quadrantBox = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.18, 0.07, 0.26)),
          mullionMat,
        );
        quadrantBox.position.set(-0.48, sillY + 0.08, deskZ + 0.08);
        cabGroup.add(quadrantBox);

        const leverPivot = new THREE.Group();
        leverPivot.position.set(-0.48, sillY + 0.11, deskZ + 0.08);
        const leverStem = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 8)),
          steelWheelMat,
        );
        leverStem.position.y = 0.12;
        const leverKnob = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.14, 0.055, 0.075)),
          nsYellowMat,
        );
        leverKnob.position.y = 0.24;
        leverPivot.add(leverStem, leverKnob);
        cabGroup.add(leverPivot);
        throttleLever = leverPivot;

        cabCameraAnchor.position.set(0, sillY + 0.62, -noseLen * 0.24);
        cabGroup.add(cabCameraAnchor);

        noseCameraAnchor.position.set(1.75, 1.48, -noseLen - 0.5);
        cabGroup.add(noseCameraAnchor);

        cabInteriorLight = new THREE.PointLight(0xfff1cc, 2.6, 8.5, 1.35);
        cabInteriorLight.position.set(0, topY - 0.42, -noseLen * 0.34);
        cabGroup.add(cabInteriorLight);

        if (!params.isSoftwareGl) {
          headlightLight = new THREE.SpotLight(0xfff1c9, 32, 160, Math.PI / 7, 0.45, 1.4);
          headlightLight.position.set(0, isVirm ? 2.0 : 1.75, -noseLen - 0.1);
          const targetObj = new THREE.Object3D();
          targetObj.position.set(0, 0.2, -45);
          cabGroup.add(targetObj);
          headlightLight.target = targetObj;
          cabGroup.add(headlightLight);
        }
      }
      } // end !isAi cab interior

      carGroup.add(cabGroup);
    }

    cars.push(carGroup);
  }

  // Build N-1 Inter-Car Connections: Hollow Open-Corridor Ribbed Gangways + Coupler Bars
  const gangwayH = isVirm ? 3.1 : 2.35;
  const gangwayW = width * 0.72;
  const gwWallThick = 0.14;
  const gwFloorGeo = track(new THREE.BoxGeometry(gangwayW, 0.08, 1.0));
  const gwRoofGeo = track(new THREE.BoxGeometry(gangwayW, 0.14, 1.0));
  const gwSideGeo = track(new THREE.BoxGeometry(gwWallThick, gangwayH, 1.0));
  const ribSideGeo = track(new THREE.BoxGeometry(0.18, gangwayH + 0.04, 0.14));
  const ribTopGeo = track(new THREE.BoxGeometry(gangwayW + 0.08, 0.16, 0.14));
  const couplerShaftGeo = track(new THREE.BoxGeometry(0.24, 0.18, 1.0));
  const couplerJointGeo = track(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 10));

  for (let g = 0; g < carDescriptors.length - 1; g++) {
    const nextCar = carDescriptors[g + 1];
    if (nextCar.connectionToPrev === 'coupler') {
      const barGroup = new THREE.Group();
      const shaft = new THREE.Mesh(couplerShaftGeo, underframeMat);
      const collar = new THREE.Mesh(couplerJointGeo, steelWheelMat);
      barGroup.add(shaft, collar);
      gangways.push(null);
      couplerBars.push(barGroup);
    } else {
      const gwGroup = new THREE.Group();
      const gwFloor = new THREE.Mesh(gwFloorGeo, interiorFloorMat);
      gwFloor.position.y = -gangwayH * 0.5 + 0.04;
      const gwRoof = new THREE.Mesh(gwRoofGeo, rubberMat);
      gwRoof.position.y = gangwayH * 0.5 - 0.07;
      gwGroup.add(gwFloor, gwRoof);
      for (const side of [-1, 1]) {
        const sWall = new THREE.Mesh(gwSideGeo, rubberMat);
        sWall.position.x = side * (gangwayW * 0.5 - gwWallThick * 0.5);
        gwGroup.add(sWall);
      }
      for (const rz of [-0.34, -0.17, 0, 0.17, 0.34]) {
        const ribT = new THREE.Mesh(ribTopGeo, underframeMat);
        ribT.position.set(0, gangwayH * 0.5 - 0.05, rz);
        gwGroup.add(ribT);
        for (const side of [-1, 1]) {
          const ribS = new THREE.Mesh(ribSideGeo, underframeMat);
          ribS.position.set(side * (gangwayW * 0.5 - 0.04), 0, rz);
          gwGroup.add(ribS);
        }
      }
      gangways.push(gwGroup);
      couplerBars.push(null);
    }
  }

  return {
    cars,
    carOffsetsM,
    carLengthsM,
    carBogieHalfSpansM,
    carLengthM: carLengthsM[0] ?? spec.carLengthM,
    bogieHalfSpanM: carBogieHalfSpansM[0] ?? spec.carLengthM * 0.33,
    rearCouplerAnchors,
    frontCouplerAnchors,
    gangways,
    couplerBars,
    wheels,
    leftDoors,
    rightDoors,
    wipers,
    throttleLever,
    headlightLight,
    headlightMat,
    taillightMat,
    interiorLightMat,
    interiorLitMaterials,
    cabAtbLampMat,
    cabInteriorLight,
    saloonLights,
    cabCameraAnchor,
    noseCameraAnchor,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Builds an authentic Dutch/European freight consist:
 * Railion/DB Cargo red-slate electric freight locomotive + 6 mixed ISO container flatcars & tank wagons.
 */
export function buildFreightTrain(params: {
  textures: ProceduralTextures;
}): BuiltTrain {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const locoRedMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.38, metalness: 0.18 }),
  );
  const slateMat = track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.32 }),
  );
  const yellowSafetyMat = track(
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.12 }),
  );
  const whiteStripeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.4, metalness: 0.1 }),
  );
  const chassisMat = track(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.45 }),
  );
  const steelMat = track(
    new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 }),
  );
  const cabGlassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f253c,
      roughness: 0.1,
      metalness: 0.24,
      transparent: true,
      opacity: 0.65,
    }),
  );
  const headlightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xffeba8,
      emissiveIntensity: 2.8,
    }),
  );
  const taillightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.8,
    }),
  );
  const interiorLightMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.5,
    }),
  );
  const cabAtbLampMat = track(
    new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.0 }),
  );
  const contactShadowMat = track(
    new THREE.MeshBasicMaterial({
      map: params.textures.contactShadowMap,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );

  const containerColors = [0x0369a1, 0xb45309, 0x0f766e, 0x991b1b, 0x1d4ed8, 0x475569];
  const containerMats = containerColors.map((col) =>
    track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.62, metalness: 0.18 })),
  );
  const tankMats = [
    track(new THREE.MeshStandardMaterial({ color: 0xdbe2ec, roughness: 0.34, metalness: 0.55 })),
    track(new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.52, metalness: 0.35 })),
  ];

  const wagonSpecs: Array<{ len: number; kind: 'loco' | 'container' | 'tank' }> = [
    { len: 18.6, kind: 'loco' },
  ];
  for (let w = 0; w < 45; w++) {
    wagonSpecs.push({
      len: w % 2 === 0 ? 14.4 : 13.8,
      kind: w % 2 === 0 ? 'container' : 'tank',
    });
  }

  const cars: THREE.Group[] = [];
  const carOffsetsM: number[] = [];
  const carLengthsM: number[] = [];
  const carBogieHalfSpansM: number[] = [];
  const rearCouplerAnchors: THREE.Object3D[] = [];
  const frontCouplerAnchors: THREE.Object3D[] = [];
  const gangways: Array<THREE.Group | null> = [];
  const couplerBars: Array<THREE.Group | null> = [];
  const wheels: THREE.Mesh[] = [];

  const wheelGeo = track(new THREE.CylinderGeometry(0.45, 0.45, 0.15, 16));
  wheelGeo.rotateZ(Math.PI / 2);
  const axleGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 1.72, 8));
  axleGeo.rotateZ(Math.PI / 2);
  const sideBeamGeo = track(new THREE.BoxGeometry(0.2, 0.28, 2.5));

  // Shared geometries hoisted once for 700m (46-car) freight consists
  const shadowGeoByKind = {
    loco: track(new THREE.PlaneGeometry(3.8, 18.6 * 1.02)),
    container: track(new THREE.PlaneGeometry(3.8, 14.4 * 1.02)),
    tank: track(new THREE.PlaneGeometry(3.8, 13.8 * 1.02)),
  };
  const containerDeckGeo = track(new THREE.BoxGeometry(2.74, 0.28, 14.4 - 0.35));
  const containerSillGeo = track(new THREE.BoxGeometry(0.14, 0.34, 14.4 - 0.4));
  const containerIsoGeo = track(new THREE.BoxGeometry(2.46, 2.52, 6.08));
  const tankFrameGeo = track(new THREE.BoxGeometry(2.64, 0.26, 13.8 - 0.35));
  const tankCylinderGeo = track(new THREE.CylinderGeometry(1.24, 1.24, 13.8 - 1.6, 16)).rotateX(Math.PI / 2);
  const tankSaddleGeo = track(new THREE.BoxGeometry(1.9, 0.65, 0.36));
  const tankCatwalkGeo = track(new THREE.BoxGeometry(0.75, 0.08, 13.8 - 2.6));
  const tailLampGeo = track(new THREE.BoxGeometry(0.18, 0.22, 0.08));
  const couplerShaftGeo = track(new THREE.BoxGeometry(0.22, 0.16, 1.05));

  let runningOffset = 0;
  for (let i = 0; i < wagonSpecs.length; i++) {
    const spec = wagonSpecs[i];
    const carLen = spec.len;
    const bogieHalfSpan = carLen * 0.33;
    if (i > 0) {
      runningOffset += wagonSpecs[i - 1].len * 0.5 + 0.95 + carLen * 0.5;
    }
    carOffsetsM.push(runningOffset);
    carLengthsM.push(carLen);
    carBogieHalfSpansM.push(bogieHalfSpan);

    const carGroup = new THREE.Group();
    const shadow = new THREE.Mesh(shadowGeoByKind[spec.kind], contactShadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.05;
    carGroup.add(shadow);

    // Freight bogies
    for (const bz of [-bogieHalfSpan, bogieHalfSpan]) {
      const bogie = new THREE.Group();
      bogie.position.set(0, 0.61, bz);
      for (const sx of [-0.94, 0.94]) {
        const sb = new THREE.Mesh(sideBeamGeo, chassisMat);
        sb.position.set(sx, 0.08, 0);
        bogie.add(sb);
      }
      for (const wz of [-0.9, 0.9]) {
        const axle = new THREE.Mesh(axleGeo, chassisMat);
        axle.position.z = wz;
        bogie.add(axle);
        for (const wx of [-0.74, 0.74]) {
          const w = new THREE.Mesh(wheelGeo, steelMat);
          w.position.set(wx, 0, wz);
          bogie.add(w);
          wheels.push(w);
        }
      }
      carGroup.add(bogie);
    }

    if (spec.kind === 'loco') {
      // Heavy twin-cab red/slate electric freight locomotive (Class 189 style)
      const frame = new THREE.Mesh(
        track(new THREE.BoxGeometry(2.86, 0.44, carLen - 0.3)),
        chassisMat,
      );
      frame.position.set(0, 1.06, 0);
      const body = new THREE.Mesh(
        track(new THREE.BoxGeometry(2.82, 2.38, carLen - 1.2)),
        locoRedMat,
      );
      body.position.set(0, 2.46, 0);
      body.castShadow = true;

      // White front safety bib & charcoal lower skirt
      const bibGeo = track(new THREE.BoxGeometry(2.64, 0.54, 0.14));
      const browGeo = track(new THREE.BoxGeometry(2.74, 0.85, 0.35));
      const windshieldGeo = track(new THREE.BoxGeometry(2.26, 0.68, 0.08));
      const bufGeo = track(new THREE.CylinderGeometry(0.12, 0.1, 0.46, 8)).rotateX(Math.PI / 2);
      const lampGeo = track(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 10)).rotateX(Math.PI / 2);
      for (const zDir of [-1, 1]) {
        const bib = new THREE.Mesh(bibGeo, whiteStripeMat);
        bib.position.set(0, 1.84, zDir * (carLen * 0.5 - 0.62));
        const brow = new THREE.Mesh(browGeo, slateMat);
        brow.position.set(0, 3.05, zDir * (carLen * 0.5 - 0.72));
        brow.rotation.x = zDir * 0.24;
        const windshield = new THREE.Mesh(windshieldGeo, cabGlassMat);
        windshield.position.set(0, 3.04, zDir * (carLen * 0.5 - 0.58));
        windshield.rotation.x = zDir * 0.24;
        carGroup.add(bib, brow, windshield);

        // Twin buffers
        for (const bx of [-0.88, 0.88]) {
          const buf = new THREE.Mesh(bufGeo, chassisMat);
          buf.position.set(bx, 1.06, zDir * (carLen * 0.5 + 0.08));
          carGroup.add(buf);
        }

        // Front headlights / rear taillights
        const lampMat = zDir < 0 ? headlightMat : taillightMat;
        for (const lx of [-0.92, 0.92]) {
          const lamp = new THREE.Mesh(lampGeo, lampMat);
          lamp.position.set(lx, 1.88, zDir * (carLen * 0.5 - 0.54));
          carGroup.add(lamp);
        }
      }

      // Roof HVAC & dual pantographs
      const roofPlate = new THREE.Mesh(
        track(new THREE.BoxGeometry(2.4, 0.2, carLen - 2.6)),
        slateMat,
      );
      roofPlate.position.set(0, 3.74, 0);
      const pantoGeo = track(new THREE.BoxGeometry(1.5, 0.55, 1.3));
      for (const pz of [-5.2, 5.2]) {
        const panto = new THREE.Mesh(pantoGeo, steelMat);
        panto.position.set(0, 4.08, pz);
        carGroup.add(panto);
      }

      // Yellow side handrails
      const railGeo = track(new THREE.BoxGeometry(0.06, 0.06, carLen - 2.4));
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, yellowSafetyMat);
        rail.position.set(side * 1.44, 1.35, 0);
        carGroup.add(rail);
      }

      carGroup.add(frame, body, roofPlate);
    } else if (spec.kind === 'container') {
      // Spine flatcar + two 20ft corrugated ISO shipping containers
      const deck = new THREE.Mesh(containerDeckGeo, chassisMat);
      deck.position.set(0, 1.04, 0);
      for (const side of [-1, 1]) {
        const sill = new THREE.Mesh(containerSillGeo, locoRedMat);
        sill.position.set(side * 1.32, 1.06, 0);
        carGroup.add(sill);
      }
      const c1Mat = containerMats[i % containerMats.length];
      const c2Mat = containerMats[(i + 2) % containerMats.length];
      for (const [cz, mat] of [
        [-3.25, c1Mat],
        [3.25, c2Mat],
      ] as const) {
        const box = new THREE.Mesh(containerIsoGeo, mat);
        box.position.set(0, 2.44, cz);
        carGroup.add(box);
      }
      carGroup.add(deck);
    } else {
      // Heavy steel tank wagon with dome & end catwalk
      const frame = new THREE.Mesh(tankFrameGeo, chassisMat);
      frame.position.set(0, 1.02, 0);
      const tank = new THREE.Mesh(tankCylinderGeo, tankMats[i % tankMats.length]);
      tank.position.set(0, 2.38, 0);
      for (const sz of [-4.2, 4.2]) {
        const saddle = new THREE.Mesh(tankSaddleGeo, chassisMat);
        saddle.position.set(0, 1.36, sz);
        carGroup.add(saddle);
      }
      const catwalk = new THREE.Mesh(tankCatwalkGeo, steelMat);
      catwalk.position.set(0, 3.64, 0);
      if (i === wagonSpecs.length - 1) {
        for (const lx of [-0.9, 0.9]) {
          const tl = new THREE.Mesh(tailLampGeo, taillightMat);
          tl.position.set(lx, 1.18, carLen * 0.5 - 0.18);
          carGroup.add(tl);
        }
      }
      carGroup.add(frame, tank, catwalk);
    }

    if (i > 0) {
      const fA = new THREE.Object3D();
      fA.position.set(0, 1.02, -carLen * 0.5 + 0.1);
      carGroup.add(fA);
      frontCouplerAnchors.push(fA);
    }
    if (i < wagonSpecs.length - 1) {
      const rA = new THREE.Object3D();
      rA.position.set(0, 1.02, carLen * 0.5 - 0.1);
      carGroup.add(rA);
      rearCouplerAnchors.push(rA);

      const barGroup = new THREE.Group();
      const shaft = new THREE.Mesh(couplerShaftGeo, chassisMat);
      barGroup.add(shaft);
      gangways.push(null);
      couplerBars.push(barGroup);
    }

    cars.push(carGroup);
  }

  return {
    cars,
    carOffsetsM,
    carLengthsM,
    carBogieHalfSpansM,
    carLengthM: carLengthsM[0],
    bogieHalfSpanM: carBogieHalfSpansM[0],
    rearCouplerAnchors,
    frontCouplerAnchors,
    gangways,
    couplerBars,
    wheels,
    leftDoors: [],
    rightDoors: [],
    wipers: [],
    throttleLever: new THREE.Group(),
    headlightLight: new THREE.SpotLight(0xfff4d6, 0),
    headlightMat,
    taillightMat,
    interiorLightMat,
    interiorLitMaterials: [],
    cabAtbLampMat,
    cabInteriorLight: null,
    saloonLights: [],
    cabCameraAnchor: new THREE.Object3D(),
    noseCameraAnchor: new THREE.Object3D(),
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
