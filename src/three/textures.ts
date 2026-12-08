import * as THREE from 'three';

export interface ProceduralTextures {
  ballastMap: THREE.CanvasTexture;
  ballastBump: THREE.CanvasTexture;
  polderGrassMap: THREE.CanvasTexture;
  dikeGrassMap: THREE.CanvasTexture;
  crossingRoadMap: THREE.CanvasTexture;
  barrierStripeMap: THREE.CanvasTexture;
  platformMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  brickWallMap: THREE.CanvasTexture;
  brickWindowsMap: THREE.CanvasTexture;
  brickGlowMap: THREE.CanvasTexture;
  modernFacadeMap: THREE.CanvasTexture;
  modernGlowMap: THREE.CanvasTexture;
  houseBrickMap: THREE.CanvasTexture;
  houseGlowMap: THREE.CanvasTexture;
  roofTileMap: THREE.CanvasTexture;
  plowedFieldMap: THREE.CanvasTexture;
  wheatFieldMap: THREE.CanvasTexture;
  virmFlowSideMap: THREE.CanvasTexture;
  nsNoseLogoMap: THREE.CanvasTexture;
  nsFlankLogoMap: THREE.CanvasTexture;
  class1BadgeMap: THREE.CanvasTexture;
  class2BadgeMap: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const created: THREE.Texture[] = [];

  const regColor = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = aniso;
    created.push(tex);
    return tex;
  };

  const regData = (canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = aniso;
    created.push(tex);
    return tex;
  };

  // 1. Sharp Crushed Granite Ballast Texture + High-Contrast Bump
  const [balCanvas, balCtx] = makeCanvas(256, 256);
  balCtx.fillStyle = '#4e4b46';
  balCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 46 + Math.floor(Math.random() * 98);
    const sz = Math.random() > 0.72 ? 4 : 2.5;
    balCtx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
    balCtx.fillRect(x, y, sz, sz);
  }
  const balGrad = balCtx.createLinearGradient(0, 0, 256, 0);
  balGrad.addColorStop(0, 'rgba(20,18,16,0.34)');
  balGrad.addColorStop(0.18, 'rgba(0,0,0,0)');
  balGrad.addColorStop(0.82, 'rgba(0,0,0,0)');
  balGrad.addColorStop(1, 'rgba(20,18,16,0.34)');
  balCtx.fillStyle = balGrad;
  balCtx.fillRect(0, 0, 256, 256);
  const ballastMap = regColor(balCanvas, 1, 1);

  const [balBumpCanvas, balBumpCtx] = makeCanvas(256, 256);
  balBumpCtx.fillStyle = '#707070';
  balBumpCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 55 + Math.floor(Math.random() * 185);
    balBumpCtx.fillStyle = `rgb(${v},${v},${v})`;
    balBumpCtx.fillRect(x, y, 3, 3);
  }
  const ballastBump = regData(balBumpCanvas, 1, 1);

  // 2. Dutch Polder Grass (lush mowed strips + wild grass variation)
  const [grassCanvas, grassCtx] = makeCanvas(512, 512);
  grassCtx.fillStyle = '#4c7a34';
  grassCtx.fillRect(0, 0, 512, 512);
  for (let stripe = 0; stripe < 8; stripe++) {
    grassCtx.fillStyle = stripe % 2 === 0 ? 'rgba(104, 152, 58, 0.25)' : 'rgba(54, 98, 36, 0.22)';
    grassCtx.fillRect(stripe * 64, 0, 64, 512);
  }
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const g = 92 + Math.floor(Math.random() * 56);
    grassCtx.fillStyle = `rgba(${Math.floor(g * 0.62)}, ${g}, ${Math.floor(g * 0.36)}, 0.45)`;
    grassCtx.fillRect(x, y, 2, 5);
  }
  const polderGrassMap = regColor(grassCanvas, 60, 60);
  const dikeGrassMap = regColor(grassCanvas, 2, 1);

  // 3. Crossing Road with Dutch Red Cycle Paths (Fietspaden)
  const [roadCanvas, roadCtx] = makeCanvas(512, 256);
  roadCtx.fillStyle = '#2c3036';
  roadCtx.fillRect(0, 0, 512, 256);
  // Red Dutch fietspad strips on both edges
  roadCtx.fillStyle = '#9b3c35';
  roadCtx.fillRect(0, 12, 512, 34);
  roadCtx.fillRect(0, 210, 512, 34);
  // White bike lane divider lines
  roadCtx.fillStyle = '#e2e8f0';
  roadCtx.fillRect(0, 48, 512, 4);
  roadCtx.fillRect(0, 204, 512, 4);
  // Dashed center line
  for (let x = 10; x < 512; x += 48) {
    roadCtx.fillRect(x, 125, 26, 5);
  }
  // Subtle asphalt grain
  for (let i = 0; i < 1800; i++) {
    const v = 35 + Math.floor(Math.random() * 26);
    roadCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    roadCtx.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  }
  const crossingRoadMap = regColor(roadCanvas, 3, 1);

  // 4. AHOB Red/White Diagonal Barrier Texture
  const [barCanvas, barCtx] = makeCanvas(256, 32);
  barCtx.fillStyle = '#f8fafc';
  barCtx.fillRect(0, 0, 256, 32);
  barCtx.fillStyle = '#dc2626';
  for (let x = -32; x < 288; x += 32) {
    barCtx.beginPath();
    barCtx.moveTo(x, 0);
    barCtx.lineTo(x + 16, 0);
    barCtx.lineTo(x + 28, 32);
    barCtx.lineTo(x + 12, 32);
    barCtx.closePath();
    barCtx.fill();
  }
  const barrierStripeMap = regColor(barCanvas, 2, 1);

  // 5. Station Platform Paving + Yellow Tactile Edge
  const [platCanvas, platCtx] = makeCanvas(256, 256);
  platCtx.fillStyle = '#8b8f94';
  platCtx.fillRect(0, 0, 256, 256);
  platCtx.strokeStyle = 'rgba(60,64,70,0.35)';
  platCtx.lineWidth = 1;
  for (let x = 0; x <= 256; x += 32) {
    platCtx.beginPath();
    platCtx.moveTo(x, 0);
    platCtx.lineTo(x, 256);
    platCtx.stroke();
  }
  for (let y = 0; y <= 256; y += 32) {
    platCtx.beginPath();
    platCtx.moveTo(0, y);
    platCtx.lineTo(256, y);
    platCtx.stroke();
  }
  // Yellow safety line near edge
  platCtx.fillStyle = '#facc15';
  platCtx.fillRect(0, 14, 256, 12);
  platCtx.fillRect(0, 230, 256, 12);
  const platformMap = regColor(platCanvas, 1, 1);

  // 6. Soft Radial Contact Shadow
  const [shCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 12, 64, 64, 62);
  shGrad.addColorStop(0, 'rgba(8, 12, 20, 0.65)');
  shGrad.addColorStop(0.6, 'rgba(8, 12, 20, 0.25)');
  shGrad.addColorStop(1, 'rgba(8, 12, 20, 0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(shCanvas);
  created.push(contactShadowMap);

  // 7. Dutch Brick Wall Texture (warm red-brown Baksteen)
  const [brickCanvas, brickCtx] = makeCanvas(256, 256);
  brickCtx.fillStyle = '#8a4b38';
  brickCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    const offset = (row % 2) * 16;
    brickCtx.fillStyle = '#b6aa9c';
    brickCtx.fillRect(0, y, 256, 2);
    for (let col = -1; col < 9; col++) {
      const x = col * 32 + offset;
      const shade = Math.floor(Math.random() * 24) - 12;
      brickCtx.fillStyle = `rgb(${138 + shade}, ${72 + Math.floor(shade * 0.6)}, ${54 + Math.floor(shade * 0.4)})`;
      brickCtx.fillRect(x + 2, y + 2, 29, 13);
    }
  }
  const brickWallMap = regColor(brickCanvas, 2, 2);

  // 7b. Windowed Brick Apartment / Commercial Facade (4x4 framed windows per tile)
  const [bwCanvas, bwCtx] = makeCanvas(256, 256);
  bwCtx.drawImage(brickCanvas, 0, 0);
  for (let fy = 0; fy < 4; fy++) {
    const wy = 14 + fy * 64;
    for (let fx = 0; fx < 4; fx++) {
      const wx = 14 + fx * 64;
      // White wooden frame & concrete sill
      bwCtx.fillStyle = '#e5e7eb';
      bwCtx.fillRect(wx - 3, wy - 3, 40, 44);
      bwCtx.fillStyle = '#9ca3af';
      bwCtx.fillRect(wx - 4, wy + 40, 42, 4);
      // Window glass (sky-blue reflective or cozy warm lit)
      const lit = (fy * 5 + fx * 3) % 7 === 0;
      bwCtx.fillStyle = lit ? '#fde68a' : '#1e3a5f';
      bwCtx.fillRect(wx, wy, 34, 38);
      // Glazing cross-mullion
      bwCtx.fillStyle = '#e5e7eb';
      bwCtx.fillRect(wx + 16, wy, 2, 38);
      bwCtx.fillRect(wx, wy + 18, 34, 2);
    }
  }
  const brickWindowsMap = regColor(bwCanvas, 2, 3);

  const [bwGlowC, bwGlowCtx] = makeCanvas(256, 256);
  bwGlowCtx.fillStyle = '#000000';
  bwGlowCtx.fillRect(0, 0, 256, 256);
  for (let fy = 0; fy < 4; fy++) {
    const wy = 14 + fy * 64;
    for (let fx = 0; fx < 4; fx++) {
      const wx = 14 + fx * 64;
      const warm = (fy * 5 + fx * 3) % 7 === 0 || (fy * 2 + fx * 5) % 5 === 0;
      bwGlowCtx.fillStyle = warm ? '#ffe39f' : '#263850';
      bwGlowCtx.fillRect(wx + 1, wy + 1, 32, 36);
    }
  }
  const brickGlowMap = regColor(bwGlowC, 2, 3);

  // 7c. Modern Concrete & Glass Curtain-Wall Building Facade
  const [mfCanvas, mfCtx] = makeCanvas(256, 256);
  mfCtx.fillStyle = '#cbd5e1';
  mfCtx.fillRect(0, 0, 256, 256);
  for (let fy = 0; fy < 4; fy++) {
    const rowY = fy * 64;
    // Architectural spandrel slab
    mfCtx.fillStyle = '#94a3b8';
    mfCtx.fillRect(0, rowY, 256, 14);
    for (let fx = 0; fx < 4; fx++) {
      const wx = 8 + fx * 64;
      const lit = (fy * 3 + fx * 7) % 9 === 0;
      mfCtx.fillStyle = lit ? '#fef08a' : '#234266';
      mfCtx.fillRect(wx, rowY + 18, 48, 38);
      // Reflective glass diagonal glint
      mfCtx.fillStyle = 'rgba(186, 230, 253, 0.25)';
      mfCtx.fillRect(wx + 4, rowY + 21, 14, 32);
      // Vertical mullion
      mfCtx.fillStyle = '#475569';
      mfCtx.fillRect(wx + 23, rowY + 18, 2, 38);
    }
  }
  const modernFacadeMap = regColor(mfCanvas, 2, 3);

  const [mfGlowC, mfGlowCtx] = makeCanvas(256, 256);
  mfGlowCtx.fillStyle = '#000000';
  mfGlowCtx.fillRect(0, 0, 256, 256);
  for (let fy = 0; fy < 4; fy++) {
    const rowY = fy * 64;
    for (let fx = 0; fx < 4; fx++) {
      const wx = 8 + fx * 64;
      const lit = (fy * 3 + fx * 7) % 9 === 0 || (fy + fx * 2) % 4 === 0;
      mfGlowCtx.fillStyle = lit ? '#fef08a' : '#1e3552';
      mfGlowCtx.fillRect(wx + 1, rowY + 19, 46, 36);
    }
  }
  const modernGlowMap = regColor(mfGlowC, 2, 3);

  // 7d. Dutch Residential House Facade (2 floors of windows + front door)
  const [hbCanvas, hbCtx] = makeCanvas(256, 256);
  hbCtx.drawImage(brickCanvas, 0, 0);
  // Ground floor front door + two windows, upper floor 3 windows
  for (const [wx, wy, ww, wh, isDoor] of [
    [22, 152, 40, 88, true],
    [94, 152, 56, 58, false],
    [176, 152, 56, 58, false],
    [22, 32, 56, 62, false],
    [100, 32, 56, 62, false],
    [178, 32, 56, 62, false],
  ] as const) {
    hbCtx.fillStyle = '#f8fafc';
    hbCtx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
    if (isDoor) {
      hbCtx.fillStyle = '#1e3a8a';
      hbCtx.fillRect(wx, wy, ww, wh);
      hbCtx.fillStyle = '#93c5fd';
      hbCtx.fillRect(wx + 8, wy + 10, ww - 16, 26);
    } else {
      hbCtx.fillStyle = (wx + wy) % 11 === 0 ? '#fde68a' : '#1e3a5f';
      hbCtx.fillRect(wx, wy, ww, wh);
      hbCtx.fillStyle = '#f8fafc';
      hbCtx.fillRect(wx + ww * 0.48, wy, 3, wh);
      hbCtx.fillStyle = '#cbd5e1';
      hbCtx.fillRect(wx - 5, wy + wh + 2, ww + 10, 5);
    }
  }
  const houseBrickMap = regColor(hbCanvas, 1, 1);

  const [hbGlowC, hbGlowCtx] = makeCanvas(256, 256);
  hbGlowCtx.fillStyle = '#000000';
  hbGlowCtx.fillRect(0, 0, 256, 256);
  for (const [wx, wy, ww, wh, isDoor] of [
    [22, 152, 40, 88, true],
    [94, 152, 56, 58, false],
    [176, 152, 56, 58, false],
    [22, 32, 56, 62, false],
    [100, 32, 56, 62, false],
    [178, 32, 56, 62, false],
  ] as const) {
    if (isDoor) {
      hbGlowCtx.fillStyle = '#fde68a';
      hbGlowCtx.fillRect(wx + 8, wy + 10, ww - 16, 26);
    } else {
      hbGlowCtx.fillStyle = (wx + wy) % 2 === 0 ? '#fde68a' : '#f59e0b';
      hbGlowCtx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
    }
  }
  const houseGlowMap = regColor(hbGlowC, 1, 1);

  // 7e. Dutch Pitched Roof Tiles (Dakpannen)
  const [rtCanvas, rtCtx] = makeCanvas(128, 128);
  rtCtx.fillStyle = '#7c2d12';
  rtCtx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 16; row++) {
    rtCtx.fillStyle = row % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,200,150,0.08)';
    rtCtx.fillRect(0, row * 8, 128, 3);
    for (let col = 0; col < 16; col++) {
      rtCtx.fillStyle = 'rgba(0,0,0,0.16)';
      rtCtx.fillRect(col * 8 + (row % 2) * 4, row * 8, 2, 8);
    }
  }
  const roofTileMap = regColor(rtCanvas, 4, 3);

  // 7f. Agricultural Field Textures (Plowed Soil Rows & Golden Grain Crop Rows)
  const [pfCanvas, pfCtx] = makeCanvas(256, 256);
  pfCtx.fillStyle = '#5c4028';
  pfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    pfCtx.fillStyle = y % 16 === 0 ? '#462f1c' : '#6e4e32';
    pfCtx.fillRect(0, y, 256, 4);
  }
  const plowedFieldMap = regColor(pfCanvas, 6, 6);

  const [wfCanvas, wfCtx] = makeCanvas(256, 256);
  wfCtx.fillStyle = '#ca9e38';
  wfCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 8) {
    wfCtx.fillStyle = y % 16 === 0 ? '#b28426' : '#ddb44a';
    wfCtx.fillRect(0, y, 256, 4);
  }
  const wheatFieldMap = regColor(wfCanvas, 6, 6);

  // 8. NS VIRM Flow Side Livery Texture (matching Photo 2 bottom!)
  const [flowCanvas, flowCtx] = makeCanvas(512, 256);
  // Lower NS yellow, upper royal blue swoop
  flowCtx.fillStyle = '#ffc917';
  flowCtx.fillRect(0, 0, 512, 256);
  flowCtx.fillStyle = '#003082';
  flowCtx.beginPath();
  flowCtx.moveTo(0, 0);
  flowCtx.lineTo(512, 0);
  flowCtx.lineTo(512, 86);
  flowCtx.lineTo(185, 86);
  flowCtx.lineTo(115, 215);
  flowCtx.lineTo(0, 215);
  flowCtx.closePath();
  flowCtx.fill();

  // Giant white Flow NS emblem graphic on flank
  flowCtx.save();
  flowCtx.translate(155, 130);
  flowCtx.strokeStyle = 'rgba(255,255,255,0.92)';
  flowCtx.lineWidth = 14;
  flowCtx.lineJoin = 'round';
  flowCtx.beginPath();
  flowCtx.moveTo(-75, -24);
  flowCtx.lineTo(10, -24);
  flowCtx.lineTo(40, 24);
  flowCtx.lineTo(95, 24);
  flowCtx.moveTo(45, -24);
  flowCtx.lineTo(80, 0);
  flowCtx.lineTo(45, 24);
  flowCtx.moveTo(-40, -24);
  flowCtx.lineTo(-75, 0);
  flowCtx.lineTo(-40, 24);
  flowCtx.stroke();
  flowCtx.restore();

  const virmFlowSideMap = regColor(flowCanvas, 1, 1);

  // 9. Crisp NS Double-Arrow Logo Textures (Nose crest + Side flank mark) + Class 1/2 Numerals
  const drawNsArrow = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    strokeStyle: string,
    lineWidth: number,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-42, -16);
    ctx.lineTo(-4, -16);
    ctx.lineTo(14, 16);
    ctx.lineTo(44, 16);
    ctx.moveTo(-18, -16);
    ctx.lineTo(-44, 0);
    ctx.lineTo(-18, 16);
    ctx.moveTo(18, -16);
    ctx.lineTo(44, 0);
    ctx.lineTo(18, 16);
    ctx.stroke();
    ctx.restore();
  };

  const [noseLogoC, noseLogoCtx] = makeCanvas(128, 64);
  drawNsArrow(noseLogoCtx, 64, 32, 0.92, '#7b8798', 8.5);
  const nsNoseLogoMap = new THREE.CanvasTexture(noseLogoC);
  nsNoseLogoMap.colorSpace = THREE.SRGBColorSpace;
  nsNoseLogoMap.anisotropy = aniso;
  created.push(nsNoseLogoMap);

  const [flankLogoC, flankLogoCtx] = makeCanvas(128, 64);
  drawNsArrow(flankLogoCtx, 64, 32, 0.92, '#003082', 9.0);
  const nsFlankLogoMap = new THREE.CanvasTexture(flankLogoC);
  nsFlankLogoMap.colorSpace = THREE.SRGBColorSpace;
  nsFlankLogoMap.anisotropy = aniso;
  created.push(nsFlankLogoMap);

  const makeClassBadge = (digit: string) => {
    const [c, ctx] = makeCanvas(64, 64);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 48px "Plus Jakarta Sans", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(digit, 32, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = aniso;
    created.push(tex);
    return tex;
  };
  const class1BadgeMap = makeClassBadge('1');
  const class2BadgeMap = makeClassBadge('2');

  return {
    ballastMap,
    ballastBump,
    polderGrassMap,
    dikeGrassMap,
    crossingRoadMap,
    barrierStripeMap,
    platformMap,
    contactShadowMap,
    brickWallMap,
    brickWindowsMap,
    brickGlowMap,
    modernFacadeMap,
    modernGlowMap,
    houseBrickMap,
    houseGlowMap,
    roofTileMap,
    plowedFieldMap,
    wheatFieldMap,
    virmFlowSideMap,
    nsNoseLogoMap,
    nsFlankLogoMap,
    class1BadgeMap,
    class2BadgeMap,
    dispose: () => {
      created.forEach((t) => t.dispose());
    },
  };
}

export function createStationSignTexture(stationName: string, shortCode: string, maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 144);
  // Authentic NS Royal Blue sign with white border
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 512, 144);
  ctx.fillStyle = '#003082';
  ctx.fillRect(8, 8, 496, 128);

  // Small NS-style double-arrow mark on left
  ctx.strokeStyle = '#ffc917';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(28, 72);
  ctx.lineTo(44, 56);
  ctx.moveTo(28, 72);
  ctx.lineTo(44, 88);
  ctx.moveTo(42, 72);
  ctx.lineTo(74, 72);
  ctx.lineTo(58, 56);
  ctx.moveTo(74, 72);
  ctx.lineTo(58, 88);
  ctx.stroke();

  // Station Name
  ctx.fillStyle = '#ffffff';
  const fontSize = stationName.length > 18 ? 30 : 36;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(stationName, 94, 62);

  // Subtle short code underneath
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(`NS · ${shortCode.toUpperCase()}`, 94, 102);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  return tex;
}

export function createDestinationBoardTexture(text: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCabDisplayTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 128);
  ctx.fillStyle = '#071326';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#1e3a8a';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 120);

  // Left ATB circular speedometer dial
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 68, 42, Math.PI * 0.75, Math.PI * 2.25);
  ctx.stroke();

  ctx.fillStyle = '#facc15';
  ctx.font = '800 18px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ATB', 64, 62);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.fillText('140', 64, 82);

  // Right timetable & traction bars
  ctx.fillStyle = '#0f2547';
  ctx.fillRect(124, 16, 114, 96);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(134, 30, 88, 12);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(134, 52, 68, 10);
  ctx.fillStyle = '#facc15';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('UT - TL', 134, 90);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSignalNumeralTexture(digit = '6'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 116, 116);
  ctx.fillStyle = '#fef08a';
  ctx.font = '800 84px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(digit, 64, 68);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCtaDisplayTexture(
  stationName: string,
  trainKind: string,
  destination: string,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 224);
  ctx.fillStyle = '#0a162e';
  ctx.fillRect(0, 0, 512, 224);
  ctx.fillStyle = '#003082';
  ctx.fillRect(0, 0, 512, 54);
  ctx.fillStyle = '#ffc917';
  ctx.fillRect(0, 54, 512, 6);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${trainKind}  ·  ${stationName}`, 18, 28);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 38px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText(destination, 20, 108);

  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('Perron 1 / 2   ·   Vertrekt op tijd', 20, 166);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBridgeSignTexture(bridgeName: string, riverName: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 144);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, 512, 144);
  ctx.fillStyle = '#003082';
  ctx.fillRect(8, 8, 496, 128);
  ctx.fillStyle = '#ffc917';
  ctx.fillRect(8, 120, 496, 16);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 36px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(bridgeName, 256, 54);

  ctx.fillStyle = '#bae6fd';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.fillText(riverName, 256, 98);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStationFasciaTexture(
  text: string,
  bgHex = '#0f172a',
  fgHex = '#f8fafc',
  withNsLogo = true,
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 160);
  if (bgHex !== 'transparent') {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 1024, 160);
  }
  ctx.textBaseline = 'middle';
  let textStartX = 48;
  if (withNsLogo) {
    // Classic NS blue badge & clean vector-style chevron mark
    ctx.fillStyle = '#003082';
    ctx.fillRect(36, 36, 128, 88);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(52, 80);
    ctx.lineTo(82, 80);
    ctx.lineTo(106, 56);
    ctx.lineTo(136, 56);
    ctx.moveTo(64, 104);
    ctx.lineTo(94, 104);
    ctx.lineTo(118, 80);
    ctx.lineTo(148, 80);
    ctx.stroke();
    textStartX = 192;
  }

  ctx.fillStyle = fgHex;
  const maxWidth = 1024 - textStartX - 36;
  let fontSize = 68;
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
  while (ctx.measureText(text).width > maxWidth && fontSize > 32) {
    fontSize -= 4;
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
  }
  if (!withNsLogo) {
    ctx.textAlign = 'center';
    ctx.fillText(text, 512, 84);
  } else {
    ctx.textAlign = 'left';
    ctx.fillText(text, textStartX, 84);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCutoutRoofTextTexture(
  text: string,
  colorHex = '#1e293b',
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 160);
  ctx.clearRect(0, 0, 1024, 160);
  ctx.fillStyle = colorHex;
  let fontSize = 86;
  ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
  while (ctx.measureText(text).width > 960 && fontSize > 38) {
    fontSize -= 4;
    ctx.font = `800 ${fontSize}px "Plus Jakarta Sans", Arial, sans-serif`;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 82);
  // Thin base rail bar anchoring rooftop letters cleanly onto fascia roof
  ctx.fillRect(42, 134, 940, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createVerticalTowerSignTexture(
  text: string,
  bgHex = '#382a27',
  fgHex = '#f1f5f9',
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(192, 640);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 192, 640);
  ctx.save();
  ctx.translate(96, 320);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = fgHex;
  ctx.font = '700 72px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStationClockTexture(darkDial = false): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = darkDial ? '#1e293b' : '#f8fafc';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = darkDial ? '#94a3b8' : '#334155';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const r0 = i % 3 === 0 ? 84 : 94;
    const r1 = 106;
    ctx.strokeStyle = darkDial ? '#fde68a' : '#0f172a';
    ctx.lineWidth = i % 3 === 0 ? 7 : 4;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
    ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
    ctx.stroke();
  }

  // Classic railway clock hands (10:10) + red NS second-hand paddle
  ctx.strokeStyle = darkDial ? '#f8fafc' : '#0f172a';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(84, 92);
  ctx.stroke();

  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(128, 128);
  ctx.lineTo(186, 82);
  ctx.stroke();

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 146);
  ctx.lineTo(128, 42);
  ctx.stroke();
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.arc(128, 62, 8, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDiagridTowerTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  // Dark recessed glazed background
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle floor reflections
  for (let y = 0; y < 512; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? '#2c3d52' : '#182433';
    ctx.fillRect(0, y + 6, 512, 22);
    // Crisp white horizontal spandrel floor bands
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(0, y, 512, 9);
  }
  // White vertical mullions
  ctx.fillStyle = '#e2e8f0';
  for (let x = 0; x < 512; x += 32) {
    ctx.fillRect(x, 0, 8, 512);
  }
  // Signature Utrecht Stadskantoor bold white diagonal structural X-bracing
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(512, 512);
  ctx.moveTo(512, 0);
  ctx.lineTo(0, 512);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

