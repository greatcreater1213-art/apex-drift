import * as THREE from 'three';

export interface ProceduralTextureSet {
  roadColor: THREE.CanvasTexture;
  roadBump: THREE.CanvasTexture;
  roadRoughness: THREE.CanvasTexture;
  terrainColor: THREE.CanvasTexture;
  guardrailColor: THREE.CanvasTexture;
  buildingFacadeA: THREE.CanvasTexture;
  buildingFacadeB: THREE.CanvasTexture;
  buildingEmissiveA: THREE.CanvasTexture;
  buildingEmissiveB: THREE.CanvasTexture;
  concreteBarrier: THREE.CanvasTexture;
  horizonHaze: THREE.CanvasTexture;
  skidMark: THREE.CanvasTexture;
  studioFloor: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  underglow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  skyRoute66: THREE.CanvasTexture;
  skyValley: THREE.CanvasTexture;
  skyAlpine: THREE.CanvasTexture;
  skyNeon: THREE.CanvasTexture;
  snowGround: THREE.CanvasTexture;
  studioDome: THREE.CanvasTexture;
  skyCoastal: THREE.CanvasTexture;
  headlightCone: THREE.CanvasTexture;
  wheelRim: THREE.CanvasTexture;
  rimGoldMesh: THREE.CanvasTexture;
  rimStealth: THREE.CanvasTexture;
  rimAero: THREE.CanvasTexture;
  carbonWeave: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  glassReflect: THREE.CanvasTexture;
  paintFlake: THREE.CanvasTexture;
  coinFace: THREE.CanvasTexture;
  highwaySign: THREE.CanvasTexture;
  lampGlowPool: THREE.CanvasTexture;
  frontGrille: THREE.CanvasTexture;
  concreteSidewalk: THREE.CanvasTexture;
  grassVerge: THREE.CanvasTexture;
  canyonRock: THREE.CanvasTexture;
  beachSand: THREE.CanvasTexture;
  cityPlaza: THREE.CanvasTexture;
  treeBark: THREE.CanvasTexture;
  storefrontGlow: THREE.CanvasTexture;
  curbStone: THREE.CanvasTexture;
  palmFrond: THREE.CanvasTexture;
  neonBillboard: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1,
  wrap = true,
): THREE.CanvasTexture {
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // 1. Rich Dark Asphalt Highway Albedo (3 lanes + shoulders + crisp markings)
  const roadW = 1024;
  const roadH = 1024;
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = roadW;
  roadCanvas.height = roadH;
  const rctx = roadCanvas.getContext('2d')!;

  rctx.fillStyle = '#14171f';
  rctx.fillRect(0, 0, roadW, roadH);

  // Subtle darker apron shoulders
  rctx.fillStyle = '#0e1017';
  rctx.fillRect(0, 0, 128, roadH);
  rctx.fillRect(roadW - 128, 0, 128, roadH);

  // Subtle asphalt patch variation so tarmac never looks flat
  for (let i = 0; i < 42; i++) {
    const px = 128 + rand() * (roadW - 256);
    const py = rand() * roadH;
    const pw = 50 + rand() * 140;
    const ph = 70 + rand() * 210;
    const shade = 16 + Math.floor(rand() * 14);
    rctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 7},0.22)`;
    rctx.fillRect(px, py, pw, ph);
  }

  // Subtle lane center tarmac sheen + dark wet worn tire tracks
  const laneCentersU = [0.25, 0.5, 0.75];
  for (const cu of laneCentersU) {
    const cx = cu * roadW;
    const laneGlow = rctx.createLinearGradient(cx - 120, 0, cx + 120, 0);
    laneGlow.addColorStop(0, 'rgba(34, 40, 52, 0)');
    laneGlow.addColorStop(0.5, 'rgba(46, 52, 68, 0.42)');
    laneGlow.addColorStop(1, 'rgba(34, 40, 52, 0)');
    rctx.fillStyle = laneGlow;
    rctx.fillRect(cx - 120, 0, 240, roadH);

    for (const offset of [-58, 58]) {
      const grad = rctx.createLinearGradient(cx + offset - 38, 0, cx + offset + 38, 0);
      grad.addColorStop(0, 'rgba(5, 7, 12, 0)');
      grad.addColorStop(0.5, 'rgba(5, 6, 10, 0.78)');
      grad.addColorStop(1, 'rgba(5, 7, 12, 0)');
      rctx.fillStyle = grad;
      rctx.fillRect(cx + offset - 38, 0, 76, roadH);
    }
  }

  // Dense multi-scale stone aggregate grain for gritty PBR realism
  for (let i = 0; i < 64000; i++) {
    const x = rand() * roadW;
    const y = rand() * roadH;
    const v = 22 + Math.floor(rand() * 48);
    const a = 0.14 + rand() * 0.28;
    rctx.fillStyle = `rgba(${v},${v + 2},${v + 9},${a})`;
    const sz = rand() < 0.78 ? 2 : rand() < 0.94 ? 3 : 4;
    rctx.fillRect(x, y, sz, sz);
  }

  // Subtle dark wet micro-puddles in the worn wheel tracks
  for (let i = 0; i < 28; i++) {
    const cu = laneCentersU[Math.floor(rand() * laneCentersU.length)];
    const off = rand() < 0.5 ? -56 : 56;
    const px = cu * roadW + off + (rand() - 0.5) * 26;
    const py = rand() * roadH;
    const pg = rctx.createRadialGradient(px, py, 4, px, py, 34 + rand() * 46);
    pg.addColorStop(0, 'rgba(6, 8, 14, 0.45)');
    pg.addColorStop(1, 'rgba(6, 8, 14, 0)');
    rctx.fillStyle = pg;
    rctx.beginPath();
    rctx.ellipse(px, py, 24 + rand() * 20, 62 + rand() * 68, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  // Subtle weathered transverse expansion seams
  rctx.fillStyle = 'rgba(7, 9, 14, 0.48)';
  rctx.fillRect(128, 256, roadW - 256, 3);
  rctx.fillRect(128, 768, roadW - 256, 3);

  // Subtle tar-sealed hairline cracks
  rctx.strokeStyle = 'rgba(6, 8, 12, 0.42)';
  rctx.lineWidth = 2;
  for (const [sx, sy] of [
    [290, 120],
    [680, 610],
    [470, 820],
  ]) {
    rctx.beginPath();
    rctx.moveTo(sx, sy);
    rctx.lineTo(sx + 8, sy + 52);
    rctx.lineTo(sx - 6, sy + 114);
    rctx.lineTo(sx + 4, sy + 168);
    rctx.stroke();
  }

  // Alternating painted shoulder rumble strips
  for (let y = 0; y < roadH; y += 64) {
    rctx.fillStyle = 'rgba(220, 226, 236, 0.36)';
    rctx.fillRect(82, y, 22, 30);
    rctx.fillRect(roadW - 104, y, 22, 30);
  }

  // Double amber-yellow left edge line + crisp solid white right edge line
  rctx.fillStyle = '#f5be35';
  rctx.fillRect(114, 0, 12, roadH);
  rctx.fillStyle = '#f5be35';
  rctx.fillRect(132, 0, 10, roadH);

  rctx.fillStyle = '#f1f5fb';
  rctx.fillRect(roadW - 134, 0, 14, roadH);
  rctx.fillStyle = 'rgba(241, 245, 251, 0.32)';
  rctx.fillRect(roadW - 144, 0, 4, roadH);

  // Crisp high-contrast dashed yellow/white lane dividers + cat's-eye reflector studs
  const dividers = [
    { x: roadW * 0.375, color: '#f5be35' },
    { x: roadW * 0.625, color: '#f4f7fc' },
  ];
  for (const div of dividers) {
    rctx.fillStyle = div.color;
    rctx.fillRect(div.x - 8, 52, 16, 286);
    rctx.fillRect(div.x - 8, 564, 16, 286);

    // Subtle reflective road studs between dashes
    rctx.fillStyle = '#fff5d0';
    rctx.fillRect(div.x - 5, 448, 10, 18);
    rctx.fillRect(div.x - 5, 960, 10, 18);
  }

  // Light scuff wear across painted lines for realism
  rctx.fillStyle = 'rgba(18, 22, 30, 0.14)';
  for (let i = 0; i < 600; i++) {
    rctx.fillRect(rand() * roadW, rand() * roadH, 4, 2);
  }

  const roadColor = configureTexture(new THREE.CanvasTexture(roadCanvas), 1, true, 1, 10, true);

  // 2. High-Detail Grainy Asphalt Bump Map
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 48000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const val = 62 + Math.floor(rand() * 134);
    bctx.fillStyle = `rgb(${val},${val},${val})`;
    bctx.fillRect(x, y, rand() < 0.8 ? 1.5 : 2.5, rand() < 0.8 ? 1.5 : 2.5);
  }
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 128, 512, 2);
  bctx.fillRect(0, 384, 512, 2);
  const roadBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), 1, false, 2, 20, true);

  // 3. High-Contrast Wet Tire-Track Roughness Map (dark = glossy specular wet ruts, bright = rough dry stone)
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = 512;
  roughCanvas.height = 512;
  const rgctx = roughCanvas.getContext('2d')!;
  rgctx.fillStyle = '#d4d4d4';
  rgctx.fillRect(0, 0, 512, 512);
  // Subtle dry asphalt speckle
  for (let i = 0; i < 12000; i++) {
    const v = 178 + Math.floor(rand() * 64);
    rgctx.fillStyle = `rgb(${v},${v},${v})`;
    rgctx.fillRect(rand() * 512, rand() * 512, 2, 2);
  }
  // Glossy dark wet tire tracks + mirror-like specular rain puddles for dramatic reflections
  for (const cu of laneCentersU) {
    const cx = cu * 512;
    for (const off of [-29, 29]) {
      const grad = rgctx.createLinearGradient(cx + off - 22, 0, cx + off + 22, 0);
      grad.addColorStop(0, 'rgba(34, 34, 34, 0)');
      grad.addColorStop(0.5, 'rgba(14, 14, 14, 0.96)');
      grad.addColorStop(1, 'rgba(34, 34, 34, 0)');
      rgctx.fillStyle = grad;
      rgctx.fillRect(cx + off - 22, 0, 44, 512);
    }
  }
  for (let i = 0; i < 20; i++) {
    const px = 72 + rand() * 368;
    const py = rand() * 512;
    const pg = rgctx.createRadialGradient(px, py, 2, px, py, 22 + rand() * 32);
    pg.addColorStop(0, 'rgba(8, 8, 8, 0.95)');
    pg.addColorStop(0.65, 'rgba(26, 26, 26, 0.6)');
    pg.addColorStop(1, 'rgba(180, 180, 180, 0)');
    rgctx.fillStyle = pg;
    rgctx.beginPath();
    rgctx.ellipse(px, py, 16 + rand() * 14, 38 + rand() * 44, 0, 0, Math.PI * 2);
    rgctx.fill();
  }
  // Glossy painted highway edge & dashed lines
  rgctx.fillStyle = '#484848';
  rgctx.fillRect(57, 0, 14, 512);
  rgctx.fillRect(512 - 67, 0, 7, 512);
  const roadRoughness = configureTexture(new THREE.CanvasTexture(roughCanvas), 1, false, 1, 10, true);

  // 4. Natural Terrain Texture (warm golden-hour coastal sage & dark earth)
  const terrCanvas = document.createElement('canvas');
  terrCanvas.width = 512;
  terrCanvas.height = 512;
  const tctx = terrCanvas.getContext('2d')!;
  tctx.fillStyle = '#313a31';
  tctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const warm = rand();
    const r = Math.floor(42 + warm * 34);
    const g = Math.floor(52 + warm * 28);
    const b = Math.floor(38 + warm * 16);
    tctx.fillStyle = `rgba(${r},${g},${b},0.35)`;
    const s = 2 + rand() * 9;
    tctx.fillRect(x, y, s, s);
  }
  const terrainColor = configureTexture(new THREE.CanvasTexture(terrCanvas), aniso, true, 16, 22, true);

  // 5. Reflective Corrugated Highway Barrier Texture
  const grCanvas = document.createElement('canvas');
  grCanvas.width = 512;
  grCanvas.height = 128;
  const gctx = grCanvas.getContext('2d')!;
  const grGrad = gctx.createLinearGradient(0, 0, 0, 128);
  grGrad.addColorStop(0, '#cfd6df');
  grGrad.addColorStop(0.22, '#737d8c');
  grGrad.addColorStop(0.46, '#e2e8f0');
  grGrad.addColorStop(0.68, '#5a6370');
  grGrad.addColorStop(0.88, '#c6ced9');
  grGrad.addColorStop(1, '#48505c');
  gctx.fillStyle = grGrad;
  gctx.fillRect(0, 0, 512, 128);
  // Crisp reflective safety strips along barrier seam
  for (let x = 0; x < 512; x += 128) {
    gctx.fillStyle = '#ffaa28';
    gctx.fillRect(x + 20, 50, 26, 28);
    gctx.fillStyle = '#f8fafc';
    gctx.fillRect(x + 48, 50, 14, 28);
    gctx.fillStyle = '#333944';
    gctx.fillRect(x + 96, 26, 6, 6);
    gctx.fillRect(x + 96, 94, 6, 6);
  }
  const guardrailColor = configureTexture(new THREE.CanvasTexture(grCanvas), aniso, true, 24, 1, true);

  // 6. Realistic Architectural Glass Curtain-Wall Building Facades + Emissive Window Masks
  const makeBuildingTexPair = (warmBias: number, baseHex: string) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 1024;
    const ctx = c.getContext('2d')!;
    const em = document.createElement('canvas');
    em.width = 512;
    em.height = 1024;
    const ectx = em.getContext('2d')!;

    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 512, 1024);
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, 512, 1024);

    // Subtle vertical architectural steel piers & floor slabs
    const cols = 8;
    const rows = 24;
    const padX = 16;
    const padY = 18;
    const cw = (512 - padX * 2) / cols;
    const ch = (1024 - padY * 2) / rows;
    for (let r = 0; r < rows; r++) {
      const floorY = padY + r * ch;
      ctx.fillStyle = 'rgba(8, 12, 20, 0.55)';
      ctx.fillRect(0, floorY - 3, 512, 6);
      const isMechanical = r === 0 || r === 12;
      const isLobby = r >= rows - 2;
      for (let col = 0; col < cols; col++) {
        const wx = padX + col * cw + 4;
        const wy = floorY + 5;
        const ww = cw - 8;
        const wh = ch - 10;

        if (isMechanical) {
          ctx.fillStyle = '#181e29';
          ctx.fillRect(wx, wy, ww, wh);
          continue;
        }

        const roll = rand();
        if (roll < (isLobby ? 0.8 : 0.36)) {
          const isWarm = rand() < warmBias;
          const wg = ctx.createLinearGradient(wx, wy, wx, wy + wh);
          if (isWarm) {
            wg.addColorStop(0, '#fff2c9');
            wg.addColorStop(0.45, '#ffd485');
            wg.addColorStop(1, '#c4833d');
          } else {
            wg.addColorStop(0, '#e8f7ff');
            wg.addColorStop(0.45, '#9edcff');
            wg.addColorStop(1, '#4c88b8');
          }
          ctx.fillStyle = wg;
          ctx.fillRect(wx, wy, ww, wh);

          ectx.fillStyle = wg;
          ectx.fillRect(wx, wy, ww, wh);

          // Interior blinds or ceiling light strip silhouette
          ctx.fillStyle = 'rgba(22, 26, 36, 0.25)';
          if (rand() < 0.45) ctx.fillRect(wx, wy, ww, wh * (0.28 + rand() * 0.25));
          ctx.fillStyle = 'rgba(12, 16, 26, 0.35)';
          ctx.fillRect(wx + ww * 0.48, wy, 2, wh);
        } else {
          // Dark reflective sky-tinted glass pane
          const dg = ctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
          dg.addColorStop(0, '#2a3d59');
          dg.addColorStop(0.5, '#19263b');
          dg.addColorStop(1, '#0e1624');
          ctx.fillStyle = dg;
          ctx.fillRect(wx, wy, ww, wh);
        }
      }
    }

    // Broad diagonal glass sky reflection band across entire tower
    const sheen = ctx.createLinearGradient(0, 0, 512, 1024);
    sheen.addColorStop(0, 'rgba(190, 224, 255, 0)');
    sheen.addColorStop(0.32, 'rgba(190, 224, 255, 0.08)');
    sheen.addColorStop(0.42, 'rgba(225, 242, 255, 0.14)');
    sheen.addColorStop(0.52, 'rgba(190, 224, 255, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, 512, 1024);

    return {
      color: configureTexture(new THREE.CanvasTexture(c), aniso, true, 1, 1, false),
      emissive: configureTexture(new THREE.CanvasTexture(em), aniso, true, 1, 1, false),
    };
  };
  const facadeA = makeBuildingTexPair(0.36, '#1a2230');
  const facadeB = makeBuildingTexPair(0.76, '#232530');
  const buildingFacadeA = facadeA.color;
  const buildingEmissiveA = facadeA.emissive;
  const buildingFacadeB = facadeB.color;
  const buildingEmissiveB = facadeB.emissive;

  // 7. Soft Radial Contact Shadow Texture
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const sctx = shCanvas.getContext('2d')!;
  const shGrad = sctx.createRadialGradient(128, 128, 10, 128, 128, 122);
  shGrad.addColorStop(0, 'rgba(4, 6, 12, 0.92)');
  shGrad.addColorStop(0.55, 'rgba(4, 6, 12, 0.62)');
  shGrad.addColorStop(0.82, 'rgba(4, 6, 12, 0.2)');
  shGrad.addColorStop(1, 'rgba(4, 6, 12, 0)');
  sctx.fillStyle = shGrad;
  sctx.fillRect(0, 0, 256, 256);
  const contactShadow = configureTexture(new THREE.CanvasTexture(shCanvas), 4, true, 1, 1, false);

  // 8. Smooth Elongated Underglow Texture
  const ugCanvas = document.createElement('canvas');
  ugCanvas.width = 256;
  ugCanvas.height = 256;
  const uctx = ugCanvas.getContext('2d')!;
  const ugGrad = uctx.createRadialGradient(128, 128, 22, 128, 128, 122);
  ugGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  ugGrad.addColorStop(0.48, 'rgba(255, 255, 255, 0.55)');
  ugGrad.addColorStop(0.78, 'rgba(255, 255, 255, 0.16)');
  ugGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  uctx.fillStyle = ugGrad;
  uctx.fillRect(0, 0, 256, 256);
  const underglow = configureTexture(new THREE.CanvasTexture(ugCanvas), 4, true, 1, 1, false);

  // 9. Soft Wispy Drift Tire Smoke Puff
  const smCanvas = document.createElement('canvas');
  smCanvas.width = 128;
  smCanvas.height = 128;
  const smctx = smCanvas.getContext('2d')!;
  const smGrad = smctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  smGrad.addColorStop(0, 'rgba(235, 240, 248, 0.85)');
  smGrad.addColorStop(0.5, 'rgba(210, 218, 228, 0.4)');
  smGrad.addColorStop(1, 'rgba(190, 200, 214, 0)');
  smctx.fillStyle = smGrad;
  smctx.fillRect(0, 0, 128, 128);
  const smokePuff = configureTexture(new THREE.CanvasTexture(smCanvas), 4, true, 1, 1, false);

  // 10. High-Res Panoramic Gradient Sky Domes (with baked atmospheric sun/moon glow, stars & clouds)
  const makeSky = (
    stops: Array<[number, string]>,
    cloudColor: string,
    cloudAlpha: number,
    options?: {
      stars?: boolean;
      celestialX?: number;
      celestialY?: number;
      celestialColor?: string;
      haloColor?: string;
      crescent?: boolean;
      citySkyline?: boolean;
      puffyClouds?: boolean;
      flareStrength?: number;
    },
  ) => {
    const sc = document.createElement('canvas');
    sc.width = 1024;
    sc.height = 512;
    const ctx = sc.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    for (const [pos, col] of stops) g.addColorStop(pos, col);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 512);

    // Twinkling stars in upper dome for night sky
    if (options?.stars) {
      for (let i = 0; i < 620; i++) {
        const sx = rand() * 1024;
        const sy = rand() * 230;
        const sz = rand() < 0.8 ? 1.2 : rand() < 0.96 ? 2.1 : 3.0;
        const a = 0.3 + rand() * 0.7;
        ctx.fillStyle = rand() < 0.25 ? `rgba(175,220,255,${a})` : `rgba(255,250,235,${a})`;
        ctx.fillRect(sx, sy, sz, sz);
      }
      // Subtle atmospheric aurora/city-light glow arc above horizon
      const ag = ctx.createLinearGradient(0, 160, 0, 275);
      ag.addColorStop(0, 'rgba(130, 80, 255, 0)');
      ag.addColorStop(0.55, 'rgba(168, 85, 247, 0.22)');
      ag.addColorStop(1, 'rgba(34, 211, 238, 0.24)');
      ctx.fillStyle = ag;
      ctx.fillRect(0, 160, 1024, 115);
    }

    // Soft organic sun/moon atmospheric glow + subtle horizontal lens flare
    if (options?.celestialX !== undefined && options.celestialY !== undefined) {
      const cx = options.celestialX;
      const cy = options.celestialY;
      const flare = options.flareStrength ?? 1.0;
      const outer = ctx.createRadialGradient(cx, cy, 4, cx, cy, 165);
      outer.addColorStop(0, options.haloColor ?? 'rgba(255, 230, 175, 0.95)');
      outer.addColorStop(0.16, options.stars ? 'rgba(155, 200, 255, 0.32)' : 'rgba(255, 224, 170, 0.56)');
      outer.addColorStop(0.45, options.stars ? 'rgba(120, 150, 255, 0.08)' : 'rgba(255, 195, 130, 0.2)');
      outer.addColorStop(1, 'rgba(255, 165, 110, 0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.arc(cx, cy, 165, 0, Math.PI * 2);
      ctx.fill();

      if (!options.crescent && flare > 0) {
        const fg = ctx.createLinearGradient(cx - 210, cy, cx + 210, cy);
        fg.addColorStop(0, 'rgba(255,245,220,0)');
        fg.addColorStop(0.5, `rgba(255,248,228,${0.32 * flare})`);
        fg.addColorStop(1, 'rgba(255,245,220,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(cx - 210, cy - 8, 420, 16);
      }

      ctx.fillStyle = options.celestialColor ?? '#fff8e6';
      ctx.beginPath();
      ctx.arc(cx, cy, options.crescent ? 18 : 24, 0, Math.PI * 2);
      ctx.fill();
      if (options.crescent) {
        ctx.fillStyle = '#070d26';
        ctx.beginPath();
        ctx.arc(cx + 8, cy - 4, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Layered volumetric-style clouds (crisp sunlit puffs for Coastal, wispy golden bands for Route 66)
    ctx.globalAlpha = cloudAlpha;
    if (options?.puffyClouds) {
      for (let i = 0; i < 32; i++) {
        const cx = rand() * 1024;
        const cy = 110 + rand() * 125;
        const baseW = 48 + rand() * 88;
        const puffs = 3 + Math.floor(rand() * 3);
        for (let p = 0; p < puffs; p++) {
          const px = cx + (p - puffs * 0.5) * (baseW * 0.36);
          const py = cy + Math.abs(p - puffs * 0.5) * 4 - rand() * 6;
          const r = 18 + rand() * 26;
          const cg = ctx.createRadialGradient(px, py - 4, 2, px, py, r);
          cg.addColorStop(0, '#ffffff');
          cg.addColorStop(0.65, cloudColor);
          cg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(px, py, r * 1.45, r * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      for (let i = 0; i < 52; i++) {
        const cx = rand() * 1024;
        const cy = 88 + rand() * 165;
        const rx = 62 + rand() * 165;
        const ry = 4 + rand() * 14;
        const cg = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx);
        cg.addColorStop(0, cloudColor);
        cg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // Distant starry city skyline band painted on Neon Night horizon
    if (options?.citySkyline) {
      let sx = 0;
      while (sx < 1024) {
        const bw = 10 + Math.floor(rand() * 22);
        const bh = 18 + Math.floor(rand() * 58);
        const by = 266 - bh;
        ctx.fillStyle = '#070a1c';
        ctx.fillRect(sx, by, bw - 2, bh + 40);
        // Tiny glowing window specks
        for (let wy = by + 4; wy < 262; wy += 5) {
          for (let wx = sx + 2; wx < sx + bw - 5; wx += 4) {
            if (rand() < 0.34) {
              ctx.fillStyle = rand() < 0.5 ? '#22e4ff' : rand() < 0.78 ? '#ffd670' : '#f472b6';
              ctx.fillRect(wx, wy, 2, 2);
            }
          }
        }
        sx += bw;
      }
    }

    return configureTexture(new THREE.CanvasTexture(sc), 4, true, 1, 1, false);
  };

  // Warm golden-hour sunset sky for Route 66
  const skyRoute66 = makeSky(
    [
      [0.0, '#183673'],
      [0.2, '#405d96'],
      [0.36, '#b85442'],
      [0.46, '#ef8d43'],
      [0.52, '#ffd07d'],
      [0.58, '#c86e3b'],
      [1.0, '#69341d'],
    ],
    '#ffcf87',
    0.42,
    {
      celestialX: 300,
      celestialY: 230,
      celestialColor: '#fff6d1',
      haloColor: 'rgba(255, 212, 118, 0.96)',
      flareStrength: 1.15,
    },
  );

  // Bright blue coastal daytime sky with radiant sun glare & cumulus clouds
  const skyCoastal = makeSky(
    [
      [0.0, '#095ec4'],
      [0.22, '#218ee8'],
      [0.38, '#66bef5'],
      [0.5, '#bce9ff'],
      [0.56, '#dff5ff'],
      [0.64, '#5fb2d6'],
      [1.0, '#166891'],
    ],
    '#e8f7ff',
    0.68,
    {
      celestialX: 280,
      celestialY: 186,
      celestialColor: '#ffffff',
      haloColor: 'rgba(255, 248, 214, 0.95)',
      puffyClouds: true,
      flareStrength: 1.2,
    },
  );

  // Bright sunlit Green Valley daylight sky with cumulus clouds
  const skyValley = makeSky(
    [
      [0.0, '#1462bd'],
      [0.22, '#3493eb'],
      [0.4, '#7ac6f8'],
      [0.52, '#d1f0ff'],
      [0.58, '#e8f7e4'],
      [0.68, '#72ab68'],
      [1.0, '#366133'],
    ],
    '#f4fbff',
    0.72,
    {
      celestialX: 280,
      celestialY: 168,
      celestialColor: '#fffdf2',
      haloColor: 'rgba(255, 248, 212, 0.94)',
      puffyClouds: true,
      flareStrength: 1.0,
    },
  );

  // Crisp Alpine Snow winter sky with pale bright sun glare & high wispy clouds
  const skyAlpine = makeSky(
    [
      [0.0, '#2e5d9e'],
      [0.24, '#5a94d4'],
      [0.42, '#9bc9f2'],
      [0.53, '#e6f3ff'],
      [0.6, '#d9e8f5'],
      [0.72, '#9ab5d1'],
      [1.0, '#5a7899'],
    ],
    '#f2f8ff',
    0.62,
    {
      celestialX: 310,
      celestialY: 184,
      celestialColor: '#f7fbff',
      haloColor: 'rgba(225, 242, 255, 0.95)',
      flareStrength: 0.9,
    },
  );

  // Deep starry night sky with distant illuminated city skyline for Neon Night
  const skyNeon = makeSky(
    [
      [0.0, '#02040d'],
      [0.24, '#070d26'],
      [0.4, '#1a1447'],
      [0.49, '#4c1d73'],
      [0.55, '#12396b'],
      [0.63, '#081022'],
      [1.0, '#03050c'],
    ],
    '#c084fc',
    0.18,
    {
      stars: true,
      citySkyline: true,
      celestialX: 295,
      celestialY: 192,
      celestialColor: '#eef5ff',
      haloColor: 'rgba(148, 198, 255, 0.78)',
      crescent: true,
    },
  );

  // Sparkling Wind-Rippled Alpine Snow Ground Texture
  const snCanvas = document.createElement('canvas');
  snCanvas.width = 512;
  snCanvas.height = 512;
  const snCtx = snCanvas.getContext('2d')!;
  snCtx.fillStyle = '#ddebf7';
  snCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const sg = snCtx.createLinearGradient(0, y, 0, y + 32);
    sg.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
    sg.addColorStop(0.5, 'rgba(165, 196, 224, 0.34)');
    sg.addColorStop(1, 'rgba(245, 251, 255, 0.45)');
    snCtx.fillStyle = sg;
    snCtx.fillRect(0, y, 512, 32);
  }
  for (let i = 0; i < 11000; i++) {
    const bright = rand() > 0.35;
    snCtx.fillStyle = bright
      ? `rgba(255, 255, 255, ${0.4 + rand() * 0.5})`
      : `rgba(145, 178, 212, ${0.18 + rand() * 0.22})`;
    const sz = rand() < 0.85 ? 2 : 3;
    snCtx.fillRect(rand() * 512, rand() * 512, sz, sz);
  }
  const snowGround = configureTexture(new THREE.CanvasTexture(snCanvas), aniso, true, 12, 18, true);

  // Enclosed Luxury Showroom Dome Backdrop Texture (eliminates any grey gap at top of Start Screen)
  const sdCanvas = document.createElement('canvas');
  sdCanvas.width = 1024;
  sdCanvas.height = 512;
  const sdCtx = sdCanvas.getContext('2d')!;
  const sdGrad = sdCtx.createLinearGradient(0, 0, 0, 512);
  sdGrad.addColorStop(0.0, '#070b14');
  sdGrad.addColorStop(0.28, '#0f192d');
  sdGrad.addColorStop(0.47, '#1b2c48');
  sdGrad.addColorStop(0.53, '#273a58');
  sdGrad.addColorStop(0.6, '#0d1524');
  sdGrad.addColorStop(1.0, '#05080f');
  sdCtx.fillStyle = sdGrad;
  sdCtx.fillRect(0, 0, 1024, 512);
  // Subtle cinematic overhead studio rim-light arcs & warm/cool horizon glow
  const hGlowL = sdCtx.createRadialGradient(260, 268, 8, 260, 268, 220);
  hGlowL.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
  hGlowL.addColorStop(0.5, 'rgba(56, 189, 248, 0.08)');
  hGlowL.addColorStop(1, 'rgba(56, 189, 248, 0)');
  sdCtx.fillStyle = hGlowL;
  sdCtx.fillRect(0, 100, 620, 300);
  const hGlowR = sdCtx.createRadialGradient(780, 268, 8, 780, 268, 230);
  hGlowR.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
  hGlowR.addColorStop(0.5, 'rgba(245, 158, 11, 0.07)');
  hGlowR.addColorStop(1, 'rgba(245, 158, 11, 0)');
  sdCtx.fillStyle = hGlowR;
  sdCtx.fillRect(480, 100, 544, 300);
  // Soft vertical architectural light rib lines
  sdCtx.fillStyle = 'rgba(180, 215, 255, 0.06)';
  for (let x = 32; x < 1024; x += 64) {
    sdCtx.fillRect(x, 0, 3, 275);
  }
  const studioDome = configureTexture(new THREE.CanvasTexture(sdCanvas), 4, true, 1, 1, false);

  // Dark Garage Studio Polished Floor Texture
  const stCanvas = document.createElement('canvas');
  stCanvas.width = 512;
  stCanvas.height = 512;
  const stx = stCanvas.getContext('2d')!;
  const stGrad = stx.createRadialGradient(256, 256, 18, 256, 256, 250);
  stGrad.addColorStop(0, '#2a3140');
  stGrad.addColorStop(0.32, '#1a1f2b');
  stGrad.addColorStop(0.68, '#0f131c');
  stGrad.addColorStop(1, '#090b12');
  stx.fillStyle = stGrad;
  stx.fillRect(0, 0, 512, 512);
  // Crisp concentric turntable rings
  stx.strokeStyle = 'rgba(130, 175, 225, 0.28)';
  stx.lineWidth = 3;
  stx.beginPath();
  stx.arc(256, 256, 118, 0, Math.PI * 2);
  stx.stroke();
  stx.strokeStyle = 'rgba(255, 190, 90, 0.24)';
  stx.lineWidth = 2;
  stx.beginPath();
  stx.arc(256, 256, 134, 0, Math.PI * 2);
  stx.stroke();
  const studioFloor = configureTexture(new THREE.CanvasTexture(stCanvas), aniso, true, 1, 1, false);

  // 11. Headlight Beam Projection Fan
  const hlCanvas = document.createElement('canvas');
  hlCanvas.width = 256;
  hlCanvas.height = 256;
  const hctx = hlCanvas.getContext('2d')!;
  const hlGrad = hctx.createLinearGradient(128, 256, 128, 0);
  hlGrad.addColorStop(0, 'rgba(255, 250, 232, 0.56)');
  hlGrad.addColorStop(0.42, 'rgba(255, 245, 212, 0.2)');
  hlGrad.addColorStop(1, 'rgba(255, 245, 212, 0)');
  hctx.fillStyle = hlGrad;
  hctx.beginPath();
  hctx.moveTo(96, 256);
  hctx.lineTo(160, 256);
  hctx.lineTo(246, 0);
  hctx.lineTo(10, 0);
  hctx.closePath();
  hctx.fill();
  const headlightCone = configureTexture(new THREE.CanvasTexture(hlCanvas), 4, true, 1, 1, false);

  // 12. Four Distinct Alloy Rim Textures
  const makeRim = (
    spokeCount: number,
    spokeWidth: number,
    spokeLight: string,
    spokeDark: string,
    lipColor: string,
    caliperColor: string,
    twin: boolean,
  ) => {
    const wrCanvas = document.createElement('canvas');
    wrCanvas.width = 256;
    wrCanvas.height = 256;
    const wctx = wrCanvas.getContext('2d')!;
    wctx.fillStyle = '#14171d';
    wctx.fillRect(0, 0, 256, 256);
    wctx.translate(128, 128);
    const discGrad = wctx.createRadialGradient(0, 0, 18, 0, 0, 84);
    discGrad.addColorStop(0, '#323845');
    discGrad.addColorStop(0.7, '#707a8a');
    discGrad.addColorStop(1, '#20242c');
    wctx.fillStyle = discGrad;
    wctx.beginPath();
    wctx.arc(0, 0, 84, 0, Math.PI * 2);
    wctx.fill();

    wctx.fillStyle = caliperColor;
    wctx.beginPath();
    wctx.arc(0, 0, 74, -0.55, 0.55);
    wctx.arc(0, 0, 48, 0.55, -0.55, true);
    wctx.closePath();
    wctx.fill();

    const drawSpoke = (angle: number) => {
      wctx.save();
      wctx.rotate(angle);
      const spGrad = wctx.createLinearGradient(-spokeWidth, 0, spokeWidth, 0);
      spGrad.addColorStop(0, spokeDark);
      spGrad.addColorStop(0.5, spokeLight);
      spGrad.addColorStop(1, spokeDark);
      wctx.fillStyle = spGrad;
      wctx.beginPath();
      wctx.moveTo(-spokeWidth, 18);
      wctx.lineTo(spokeWidth, 18);
      wctx.lineTo(spokeWidth * 0.72, 98);
      wctx.lineTo(-spokeWidth * 0.72, 98);
      wctx.closePath();
      wctx.fill();
      wctx.restore();
    };

    for (let i = 0; i < spokeCount; i++) {
      const base = (i * Math.PI * 2) / spokeCount;
      if (twin) {
        drawSpoke(base - 0.14);
        drawSpoke(base + 0.14);
      } else {
        drawSpoke(base);
      }
    }

    wctx.strokeStyle = lipColor;
    wctx.lineWidth = 14;
    wctx.beginPath();
    wctx.arc(0, 0, 96, 0, Math.PI * 2);
    wctx.stroke();

    wctx.fillStyle = '#181b22';
    wctx.beginPath();
    wctx.arc(0, 0, 22, 0, Math.PI * 2);
    wctx.fill();
    wctx.strokeStyle = lipColor;
    wctx.lineWidth = 3;
    wctx.stroke();
    return configureTexture(new THREE.CanvasTexture(wrCanvas), aniso, true, 1, 1, false);
  };

  const wheelRim = makeRim(5, 6, '#f4f8fc', '#687180', '#dde4ee', '#e62e3d', true);
  const rimGoldMesh = makeRim(8, 5, '#ffe58a', '#9c6e18', '#e8b93c', '#ff3b30', true);
  const rimStealth = makeRim(5, 11, '#4b5568', '#1a202c', '#64748b', '#22d3ee', false);
  const rimAero = makeRim(10, 8, '#38bdf8', '#1e3a5f', '#7dd3fc', '#f59e0b', false);

  // 13. Embossed Gold Coin Face
  const cCanvas = document.createElement('canvas');
  cCanvas.width = 256;
  cCanvas.height = 256;
  const cctx = cCanvas.getContext('2d')!;
  const cg = cctx.createRadialGradient(110, 96, 14, 128, 128, 124);
  cg.addColorStop(0, '#fff4ad');
  cg.addColorStop(0.45, '#f8c32a');
  cg.addColorStop(0.85, '#d48d0e');
  cg.addColorStop(1, '#9c5f06');
  cctx.fillStyle = cg;
  cctx.beginPath();
  cctx.arc(128, 128, 126, 0, Math.PI * 2);
  cctx.fill();
  cctx.strokeStyle = '#ffeb99';
  cctx.lineWidth = 14;
  cctx.beginPath();
  cctx.arc(128, 128, 102, 0, Math.PI * 2);
  cctx.stroke();
  cctx.fillStyle = '#fff6c2';
  cctx.strokeStyle = '#a96707';
  cctx.lineWidth = 4;
  cctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 58 : 24;
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const px = 128 + Math.cos(ang) * r;
    const py = 128 + Math.sin(ang) * r;
    if (i === 0) cctx.moveTo(px, py);
    else cctx.lineTo(px, py);
  }
  cctx.closePath();
  cctx.fill();
  cctx.stroke();
  const coinFace = configureTexture(new THREE.CanvasTexture(cCanvas), aniso, true, 1, 1, false);

  // 14. 2x2 Twill Carbon-Fiber Weave Texture (wings, splitter, hood vent, skirts, diffuser)
  const cfCanvas = document.createElement('canvas');
  cfCanvas.width = 128;
  cfCanvas.height = 128;
  const cfCtx = cfCanvas.getContext('2d')!;
  cfCtx.fillStyle = '#11141b';
  cfCtx.fillRect(0, 0, 128, 128);
  const cell = 8;
  for (let y = 0; y < 128; y += cell) {
    for (let x = 0; x < 128; x += cell) {
      const diag = ((x / cell) + (y / cell)) % 2 === 0;
      const g = cfCtx.createLinearGradient(x, y, x + cell, y + cell);
      if (diag) {
        g.addColorStop(0, '#1e2330');
        g.addColorStop(0.5, '#3a4254');
        g.addColorStop(1, '#12151e');
      } else {
        g.addColorStop(0, '#0d1016');
        g.addColorStop(0.5, '#262d3c');
        g.addColorStop(1, '#090b10');
      }
      cfCtx.fillStyle = g;
      cfCtx.fillRect(x, y, cell, cell);
    }
  }
  const carbonWeave = configureTexture(new THREE.CanvasTexture(cfCanvas), aniso, true, 4, 4, true);

  // 15. Detailed Tire Tread Texture (radial rubber grooves + angled traction sipes)
  const trCanvas = document.createElement('canvas');
  trCanvas.width = 256;
  trCanvas.height = 256;
  const trCtx = trCanvas.getContext('2d')!;
  trCtx.fillStyle = '#191c22';
  trCtx.fillRect(0, 0, 256, 256);
  // Subtle rubber micro grain
  for (let i = 0; i < 6500; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = 18 + Math.floor(rand() * 24);
    trCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    trCtx.fillRect(x, y, 2, 2);
  }
  // Circumferential deep rain channels
  trCtx.fillStyle = '#090a0d';
  for (const gx of [46, 98, 152, 204]) {
    trCtx.fillRect(gx, 0, 12, 256);
  }
  // Angled shoulder tread sipes
  trCtx.strokeStyle = '#08090c';
  trCtx.lineWidth = 6;
  for (let y = -16; y < 280; y += 28) {
    trCtx.beginPath();
    trCtx.moveTo(0, y);
    trCtx.lineTo(46, y + 14);
    trCtx.moveTo(58, y + 14);
    trCtx.lineTo(98, y + 4);
    trCtx.moveTo(110, y + 4);
    trCtx.lineTo(152, y + 14);
    trCtx.moveTo(164, y + 14);
    trCtx.lineTo(204, y + 4);
    trCtx.moveTo(216, y + 4);
    trCtx.lineTo(256, y + 14);
    trCtx.stroke();
  }
  const tireTread = configureTexture(new THREE.CanvasTexture(trCanvas), aniso, true, 1, 3, true);

  // 16. Tinted Automotive Window Glass Reflection Texture
  const glCanvas = document.createElement('canvas');
  glCanvas.width = 256;
  glCanvas.height = 256;
  const glCtx = glCanvas.getContext('2d')!;
  const glBase = glCtx.createLinearGradient(0, 0, 0, 256);
  glBase.addColorStop(0, '#1e3556');
  glBase.addColorStop(0.42, '#0c182b');
  glBase.addColorStop(1, '#050a14');
  glCtx.fillStyle = glBase;
  glCtx.fillRect(0, 0, 256, 256);
  // Diagonal glossy showroom light streak across glass
  glCtx.save();
  glCtx.translate(128, 128);
  glCtx.rotate(-0.55);
  const streak = glCtx.createLinearGradient(-180, -40, -180, 60);
  streak.addColorStop(0, 'rgba(180, 220, 255, 0)');
  streak.addColorStop(0.45, 'rgba(215, 238, 255, 0.38)');
  streak.addColorStop(0.55, 'rgba(240, 248, 255, 0.48)');
  streak.addColorStop(1, 'rgba(180, 220, 255, 0)');
  glCtx.fillStyle = streak;
  glCtx.fillRect(-200, -40, 400, 100);
  glCtx.restore();
  const glassReflect = configureTexture(new THREE.CanvasTexture(glCanvas), aniso, true, 1, 1, false);

  // 17. Fine Metallic Clearcoat Paint Flake Roughness Map
  const pfCanvas = document.createElement('canvas');
  pfCanvas.width = 256;
  pfCanvas.height = 256;
  const pfCtx = pfCanvas.getContext('2d')!;
  pfCtx.fillStyle = '#363636';
  pfCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16000; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const v = 32 + Math.floor(rand() * 54);
    pfCtx.fillStyle = `rgb(${v},${v},${v})`;
    pfCtx.fillRect(x, y, 1.5, 1.5);
  }
  const paintFlake = configureTexture(new THREE.CanvasTexture(pfCanvas), aniso, false, 3, 3, true);

  // 18. Overhead Expressway Gantry Sign (crisp interstate green with lane arrows)
  const hsCanvas = document.createElement('canvas');
  hsCanvas.width = 1024;
  hsCanvas.height = 192;
  const hsCtx = hsCanvas.getContext('2d')!;
  const hsGrad = hsCtx.createLinearGradient(0, 0, 0, 192);
  hsGrad.addColorStop(0, '#0f5c47');
  hsGrad.addColorStop(0.55, '#0b4738');
  hsGrad.addColorStop(1, '#08362a');
  hsCtx.fillStyle = hsGrad;
  hsCtx.fillRect(0, 0, 1024, 192);
  // Subtle brushed aluminum sheen stripe
  const hsSheen = hsCtx.createLinearGradient(0, 0, 1024, 192);
  hsSheen.addColorStop(0, 'rgba(255,255,255,0.08)');
  hsSheen.addColorStop(0.5, 'rgba(255,255,255,0.0)');
  hsSheen.addColorStop(1, 'rgba(255,255,255,0.06)');
  hsCtx.fillStyle = hsSheen;
  hsCtx.fillRect(0, 0, 1024, 192);
  // Reflective white rounded border
  hsCtx.strokeStyle = '#f2f7fb';
  hsCtx.lineWidth = 8;
  hsCtx.strokeRect(14, 14, 996, 164);
  // Left highway shield badge
  hsCtx.fillStyle = '#0c4a8a';
  hsCtx.fillRect(46, 36, 98, 76);
  hsCtx.fillStyle = '#d4332a';
  hsCtx.fillRect(46, 36, 98, 22);
  hsCtx.strokeStyle = '#ffffff';
  hsCtx.lineWidth = 4;
  hsCtx.strokeRect(46, 36, 98, 76);
  hsCtx.fillStyle = '#ffffff';
  hsCtx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  hsCtx.textAlign = 'center';
  hsCtx.textBaseline = 'middle';
  hsCtx.fillText('66', 95, 84);
  // Route headline
  hsCtx.fillStyle = '#ffffff';
  hsCtx.font = '800 50px system-ui, -apple-system, sans-serif';
  hsCtx.textAlign = 'center';
  hsCtx.textBaseline = 'middle';
  hsCtx.fillText('APEX EXPRESS', 530, 62);
  // Sub-label on right
  hsCtx.fillStyle = '#ffd15c';
  hsCtx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  hsCtx.textAlign = 'right';
  hsCtx.fillText('FAST LANE', 978, 56);
  hsCtx.fillStyle = '#d8ece6';
  hsCtx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  hsCtx.fillText('NEXT 2 KM', 978, 90);
  // Crisp lane drop arrows centered over the 3 highway lanes
  hsCtx.fillStyle = '#ffffff';
  for (const ax of [240, 512, 784]) {
    hsCtx.fillRect(ax - 7, 114, 14, 28);
    hsCtx.beginPath();
    hsCtx.moveTo(ax - 24, 138);
    hsCtx.lineTo(ax + 24, 138);
    hsCtx.lineTo(ax, 166);
    hsCtx.closePath();
    hsCtx.fill();
  }
  const highwaySign = configureTexture(new THREE.CanvasTexture(hsCanvas), aniso, true, 1, 1, false);

  // 19. Soft Elongated Streetlamp Road Reflection Pool
  const lpCanvas = document.createElement('canvas');
  lpCanvas.width = 256;
  lpCanvas.height = 256;
  const lpCtx = lpCanvas.getContext('2d')!;
  lpCtx.clearRect(0, 0, 256, 256);
  const lpGrad = lpCtx.createRadialGradient(128, 128, 8, 128, 128, 124);
  lpGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
  lpGrad.addColorStop(0.28, 'rgba(255,255,255,0.42)');
  lpGrad.addColorStop(0.65, 'rgba(255,255,255,0.12)');
  lpGrad.addColorStop(1, 'rgba(255,255,255,0)');
  lpCtx.fillStyle = lpGrad;
  lpCtx.fillRect(0, 0, 256, 256);
  const lampGlowPool = configureTexture(new THREE.CanvasTexture(lpCanvas), 1, true, 1, 1, false);

  // 20. Hexagonal Metallic Front Bumper Grille Mesh
  const fgCanvas = document.createElement('canvas');
  fgCanvas.width = 256;
  fgCanvas.height = 128;
  const fgCtx = fgCanvas.getContext('2d')!;
  fgCtx.fillStyle = '#07090d';
  fgCtx.fillRect(0, 0, 256, 128);
  fgCtx.strokeStyle = '#3d4554';
  fgCtx.lineWidth = 2.6;
  const hexR = 9;
  const hexH = Math.sqrt(3) * hexR;
  for (let row = -1; row < 10; row++) {
    for (let col = -1; col < 20; col++) {
      const cx = col * hexR * 1.5;
      const cy = row * hexH + (col % 2 === 0 ? 0 : hexH * 0.5);
      fgCtx.beginPath();
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k;
        const px = cx + Math.cos(ang) * hexR;
        const py = cy + Math.sin(ang) * hexR;
        if (k === 0) fgCtx.moveTo(px, py);
        else fgCtx.lineTo(px, py);
      }
      fgCtx.closePath();
      fgCtx.stroke();
    }
  }
  // Horizontal upper chrome/dark aero slats
  fgCtx.fillStyle = 'rgba(130, 145, 168, 0.22)';
  fgCtx.fillRect(0, 42, 256, 3);
  fgCtx.fillRect(0, 82, 256, 3);
  const frontGrille = configureTexture(new THREE.CanvasTexture(fgCanvas), aniso, true, 1, 1, true);

  // 21. Weathered Concrete Jersey Barrier Texture (with subtle hazard chevrons)
  const cbCanvas = document.createElement('canvas');
  cbCanvas.width = 512;
  cbCanvas.height = 128;
  const cbCtx = cbCanvas.getContext('2d')!;
  const cbGrad = cbCtx.createLinearGradient(0, 0, 0, 128);
  cbGrad.addColorStop(0, '#969ca6');
  cbGrad.addColorStop(0.35, '#7c828c');
  cbGrad.addColorStop(0.75, '#626872');
  cbGrad.addColorStop(1, '#444952');
  cbCtx.fillStyle = cbGrad;
  cbCtx.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 12000; i++) {
    const v = 78 + Math.floor(rand() * 72);
    cbCtx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.28)`;
    cbCtx.fillRect(rand() * 512, rand() * 128, 2, 2);
  }
  // Vertical expansion joint seams
  cbCtx.fillStyle = 'rgba(24, 28, 34, 0.58)';
  cbCtx.fillRect(254, 0, 4, 128);
  cbCtx.fillRect(0, 0, 2, 128);
  // Subtle amber/white reflective top safety marker dots
  for (let x = 32; x < 512; x += 128) {
    cbCtx.fillStyle = '#f59e0b';
    cbCtx.fillRect(x, 12, 24, 12);
    cbCtx.fillStyle = '#f8fafc';
    cbCtx.fillRect(x + 26, 12, 12, 12);
  }
  const concreteBarrier = configureTexture(new THREE.CanvasTexture(cbCanvas), aniso, true, 32, 1, true);

  // 22. Soft Volumetric Atmospheric Horizon Haze Mist
  const hhCanvas = document.createElement('canvas');
  hhCanvas.width = 512;
  hhCanvas.height = 128;
  const hhCtx = hhCanvas.getContext('2d')!;
  const hhGrad = hhCtx.createLinearGradient(0, 0, 0, 128);
  hhGrad.addColorStop(0, 'rgba(255,255,255,0)');
  hhGrad.addColorStop(0.55, 'rgba(255,255,255,0.45)');
  hhGrad.addColorStop(1, 'rgba(255,255,255,0)');
  hhCtx.fillStyle = hhGrad;
  hhCtx.fillRect(0, 0, 512, 128);
  const horizonHaze = configureTexture(new THREE.CanvasTexture(hhCanvas), 1, true, 1, 1, false);

  // 23. Tire Skid Mark Rubber Ribbon Texture
  const skCanvas = document.createElement('canvas');
  skCanvas.width = 64;
  skCanvas.height = 128;
  const skCtx = skCanvas.getContext('2d')!;
  skCtx.clearRect(0, 0, 64, 128);
  const skGrad = skCtx.createLinearGradient(0, 0, 64, 0);
  skGrad.addColorStop(0, 'rgba(6,7,10,0)');
  skGrad.addColorStop(0.22, 'rgba(6,7,10,0.88)');
  skGrad.addColorStop(0.45, 'rgba(6,7,10,0.55)');
  skGrad.addColorStop(0.55, 'rgba(6,7,10,0.55)');
  skGrad.addColorStop(0.78, 'rgba(6,7,10,0.88)');
  skGrad.addColorStop(1, 'rgba(6,7,10,0)');
  skCtx.fillStyle = skGrad;
  skCtx.fillRect(0, 0, 64, 128);
  const skidMark = configureTexture(new THREE.CanvasTexture(skCanvas), 2, true, 1, 1, false);

  // 24. Concrete Sidewalk Slab Paving Texture
  const swCanvas = document.createElement('canvas');
  swCanvas.width = 256;
  swCanvas.height = 512;
  const swCtx = swCanvas.getContext('2d')!;
  swCtx.fillStyle = '#9aa1aa';
  swCtx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 8500; i++) {
    const v = 132 + Math.floor(rand() * 44);
    swCtx.fillStyle = `rgba(${v},${v + 2},${v + 5},0.28)`;
    swCtx.fillRect(rand() * 256, rand() * 512, 2, 2);
  }
  swCtx.strokeStyle = 'rgba(58, 63, 72, 0.52)';
  swCtx.lineWidth = 4;
  for (let y = 0; y < 512; y += 64) {
    swCtx.beginPath();
    swCtx.moveTo(0, y);
    swCtx.lineTo(256, y);
    swCtx.stroke();
  }
  swCtx.beginPath();
  swCtx.moveTo(128, 0);
  swCtx.lineTo(128, 512);
  swCtx.stroke();
  swCtx.fillStyle = 'rgba(220, 226, 235, 0.35)';
  swCtx.fillRect(0, 0, 12, 512);
  swCtx.fillRect(244, 0, 12, 512);
  const concreteSidewalk = configureTexture(new THREE.CanvasTexture(swCanvas), aniso, true, 1, 34, true);

  // 25. Lush Sunlit Grass Verge Texture
  const gvCanvas = document.createElement('canvas');
  gvCanvas.width = 256;
  gvCanvas.height = 256;
  const gvCtx = gvCanvas.getContext('2d')!;
  gvCtx.fillStyle = '#3f6e34';
  gvCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 12000; i++) {
    const gShade = 84 + Math.floor(rand() * 56);
    const rShade = Math.floor(gShade * (0.48 + rand() * 0.2));
    const bShade = Math.floor(gShade * 0.36);
    gvCtx.fillStyle = `rgba(${rShade},${gShade},${bShade},0.42)`;
    gvCtx.fillRect(rand() * 256, rand() * 256, 2 + rand() * 2, 4 + rand() * 4);
  }
  const grassVerge = configureTexture(new THREE.CanvasTexture(gvCanvas), aniso, true, 2, 42, true);

  // 26. Striated Red-Sandstone Canyon Rock Cliff Texture
  const crCanvas = document.createElement('canvas');
  crCanvas.width = 256;
  crCanvas.height = 256;
  const crCtx = crCanvas.getContext('2d')!;
  crCtx.fillStyle = '#a05536';
  crCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 6) {
    const tone = rand();
    const r = Math.floor(132 + tone * 68);
    const g = Math.floor(66 + tone * 46);
    const b = Math.floor(42 + tone * 28);
    crCtx.fillStyle = `rgb(${r},${g},${b})`;
    crCtx.fillRect(0, y, 256, 6 + rand() * 8);
  }
  for (let i = 0; i < 5500; i++) {
    const v = 50 + Math.floor(rand() * 90);
    crCtx.fillStyle = `rgba(${v + 40},${v},${Math.floor(v * 0.6)},0.25)`;
    crCtx.fillRect(rand() * 256, rand() * 256, 3 + rand() * 8, 2);
  }
  // Vertical fissure shadows
  crCtx.fillStyle = 'rgba(42, 18, 10, 0.32)';
  for (let i = 0; i < 18; i++) {
    crCtx.fillRect(rand() * 256, rand() * 200, 2, 24 + rand() * 68);
  }
  const canyonRock = configureTexture(new THREE.CanvasTexture(crCanvas), aniso, true, 2, 1, true);

  // 27. Warm Rippled Coastal Beach Sand Texture
  const bsCanvas = document.createElement('canvas');
  bsCanvas.width = 256;
  bsCanvas.height = 256;
  const bsCtx = bsCanvas.getContext('2d')!;
  bsCtx.fillStyle = '#e2c28d';
  bsCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const rg = bsCtx.createLinearGradient(0, y, 0, y + 16);
    rg.addColorStop(0, 'rgba(255, 240, 200, 0.24)');
    rg.addColorStop(0.5, 'rgba(186, 148, 92, 0.22)');
    rg.addColorStop(1, 'rgba(255, 240, 200, 0.16)');
    bsCtx.fillStyle = rg;
    bsCtx.fillRect(0, y, 256, 16);
  }
  for (let i = 0; i < 8000; i++) {
    const bright = rand() > 0.5;
    bsCtx.fillStyle = bright ? 'rgba(255,248,225,0.28)' : 'rgba(165,126,74,0.22)';
    bsCtx.fillRect(rand() * 256, rand() * 256, 2, 2);
  }
  const beachSand = configureTexture(new THREE.CanvasTexture(bsCanvas), aniso, true, 3, 44, true);

  // 28. Dark Granite City Plaza Paving Texture
  const cpCanvas = document.createElement('canvas');
  cpCanvas.width = 256;
  cpCanvas.height = 256;
  const cpCtx = cpCanvas.getContext('2d')!;
  cpCtx.fillStyle = '#181e2c';
  cpCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const shade = 22 + Math.floor(rand() * 14);
      cpCtx.fillStyle = `rgb(${shade},${shade + 5},${shade + 14})`;
      cpCtx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  cpCtx.strokeStyle = 'rgba(85, 118, 168, 0.18)';
  cpCtx.lineWidth = 2;
  for (let k = 0; k <= 256; k += 64) {
    cpCtx.beginPath();
    cpCtx.moveTo(k, 0);
    cpCtx.lineTo(k, 256);
    cpCtx.moveTo(0, k);
    cpCtx.lineTo(256, k);
    cpCtx.stroke();
  }
  const cityPlaza = configureTexture(new THREE.CanvasTexture(cpCanvas), aniso, true, 5, 42, true);

  // 29. Ridged Organic Tree Bark Texture
  const bkCanvas = document.createElement('canvas');
  bkCanvas.width = 128;
  bkCanvas.height = 256;
  const bkCtx = bkCanvas.getContext('2d')!;
  bkCtx.fillStyle = '#4a3525';
  bkCtx.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 420; i++) {
    const x = rand() * 128;
    const y = rand() * 256;
    const dark = rand() > 0.45;
    bkCtx.fillStyle = dark ? 'rgba(32, 20, 12, 0.46)' : 'rgba(116, 86, 62, 0.35)';
    bkCtx.fillRect(x, y, 2 + rand() * 4, 18 + rand() * 42);
  }
  const treeBark = configureTexture(new THREE.CanvasTexture(bkCanvas), aniso, true, 1, 2, true);

  // 30. Warm Illuminated Street-Level Storefront Arcade Texture
  const sfCanvas = document.createElement('canvas');
  sfCanvas.width = 512;
  sfCanvas.height = 128;
  const sfCtx = sfCanvas.getContext('2d')!;
  sfCtx.fillStyle = '#141923';
  sfCtx.fillRect(0, 0, 512, 128);
  // Dark signage fascia strip across top
  sfCtx.fillStyle = '#0c1018';
  sfCtx.fillRect(0, 0, 512, 28);
  for (let x = 20; x < 512; x += 124) {
    // Subtle colorful neon shop sign bar
    const signColors = ['#ffbf5e', '#38bdf8', '#fb7185', '#a7f3d0'];
    sfCtx.fillStyle = signColors[Math.floor(x / 124) % signColors.length];
    sfCtx.fillRect(x + 8, 9, 64, 10);
    // Glowing warm glass shop window
    const sg = sfCtx.createLinearGradient(x, 32, x, 122);
    sg.addColorStop(0, '#fff2c4');
    sg.addColorStop(0.35, '#ffcf7d');
    sg.addColorStop(0.75, '#d48d44');
    sg.addColorStop(1, '#5e3c1f');
    sfCtx.fillStyle = sg;
    sfCtx.fillRect(x, 32, 104, 92);
    // Dark window mullions & doorway silhouette
    sfCtx.fillStyle = 'rgba(18, 22, 30, 0.72)';
    sfCtx.fillRect(x + 34, 32, 4, 92);
    sfCtx.fillRect(x + 70, 32, 4, 92);
    sfCtx.fillStyle = 'rgba(20, 16, 18, 0.36)';
    sfCtx.fillRect(x + 8, 76, 18, 48);
    sfCtx.fillRect(x + 48, 84, 14, 40);
  }
  const storefrontGlow = configureTexture(new THREE.CanvasTexture(sfCanvas), aniso, true, 1, 1, true);

  // 31. Realistic Alternating Stone Curb Texture
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 512;
  const csCtx = csCanvas.getContext('2d')!;
  csCtx.fillStyle = '#6c7380';
  csCtx.fillRect(0, 0, 128, 512);
  const blockH = 64;
  for (let y = 0; y < 512; y += blockH) {
    const alt = (y / blockH) % 2 === 0;
    csCtx.fillStyle = alt ? '#bfc5cf' : '#2f3540';
    csCtx.fillRect(0, y + 3, 128, blockH - 6);
    csCtx.fillStyle = alt ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)';
    csCtx.fillRect(0, y + 3, 128, 8);
    // Subtle weathering grit
    for (let k = 0; k < 110; k++) {
      const v = alt ? 130 + Math.floor(rand() * 55) : 32 + Math.floor(rand() * 32);
      csCtx.fillStyle = `rgba(${v},${v},${v + 4},0.28)`;
      csCtx.fillRect(rand() * 128, y + rand() * blockH, 3, 3);
    }
  }
  const curbStone = configureTexture(new THREE.CanvasTexture(csCanvas), aniso, true, 1, 28, true);

  // 32. Alpha-Cutout Feathery Tropical Palm Frond Texture
  const pfLeafCanvas = document.createElement('canvas');
  pfLeafCanvas.width = 256;
  pfLeafCanvas.height = 512;
  const plCtx = pfLeafCanvas.getContext('2d')!;
  plCtx.clearRect(0, 0, 256, 512);
  // Central woody midrib stem
  plCtx.strokeStyle = '#536e2c';
  plCtx.lineWidth = 8;
  plCtx.beginPath();
  plCtx.moveTo(128, 512);
  plCtx.lineTo(128, 22);
  plCtx.stroke();
  // Tapered organic leaflet blades fanning out both sides
  for (let y = 486; y > 26; y -= 18) {
    const t = 1 - y / 512;
    const spread = Math.sin(Math.min(1, t * 1.12) * Math.PI) * 116 + 14;
    for (const side of [-1, 1]) {
      const lg = plCtx.createLinearGradient(128, y, 128 + side * spread, y - 34);
      lg.addColorStop(0, '#2e5e25');
      lg.addColorStop(0.55, '#468232');
      lg.addColorStop(1, '#5fa341');
      plCtx.fillStyle = lg;
      plCtx.beginPath();
      plCtx.moveTo(128, y);
      plCtx.quadraticCurveTo(128 + side * spread * 0.52, y - 28, 128 + side * spread, y - 16 - rand() * 12);
      plCtx.quadraticCurveTo(128 + side * spread * 0.5, y - 4, 128, y + 7);
      plCtx.closePath();
      plCtx.fill();
    }
  }
  const palmFrond = configureTexture(new THREE.CanvasTexture(pfLeafCanvas), aniso, true, 1, 1, false);

  // 33. Sleek Glowing Neon City Billboard Texture
  const nbCanvas = document.createElement('canvas');
  nbCanvas.width = 512;
  nbCanvas.height = 256;
  const nbCtx = nbCanvas.getContext('2d')!;
  const nbGrad = nbCtx.createLinearGradient(0, 0, 512, 256);
  nbGrad.addColorStop(0, '#09122e');
  nbGrad.addColorStop(0.5, '#1d1042');
  nbGrad.addColorStop(1, '#08203a');
  nbCtx.fillStyle = nbGrad;
  nbCtx.fillRect(0, 0, 512, 256);
  // Crisp neon framing strips
  nbCtx.strokeStyle = '#22e4ff';
  nbCtx.lineWidth = 10;
  nbCtx.strokeRect(10, 10, 492, 236);
  // Diagonal synth speed bars
  nbCtx.fillStyle = 'rgba(232, 77, 255, 0.28)';
  nbCtx.beginPath();
  nbCtx.moveTo(280, 10);
  nbCtx.lineTo(420, 10);
  nbCtx.lineTo(310, 246);
  nbCtx.lineTo(170, 246);
  nbCtx.closePath();
  nbCtx.fill();
  // Bold crisp graphic emblem & typography
  nbCtx.fillStyle = '#38bdf8';
  nbCtx.font = 'italic 900 72px system-ui, -apple-system, sans-serif';
  nbCtx.textAlign = 'center';
  nbCtx.textBaseline = 'middle';
  nbCtx.fillText('APEX GT', 256, 108);
  nbCtx.fillStyle = '#f472b6';
  nbCtx.font = '800 32px system-ui, -apple-system, sans-serif';
  nbCtx.fillText('MIDNIGHT SERIES', 256, 178);
  const neonBillboard = configureTexture(new THREE.CanvasTexture(nbCanvas), aniso, true, 1, 1, false);

  return {
    roadColor,
    roadBump,
    roadRoughness,
    terrainColor,
    guardrailColor,
    buildingFacadeA,
    buildingFacadeB,
    buildingEmissiveA,
    buildingEmissiveB,
    concreteBarrier,
    horizonHaze,
    skidMark,
    studioFloor,
    contactShadow,
    underglow,
    smokePuff,
    skyRoute66,
    skyValley,
    skyAlpine,
    skyCoastal,
    skyNeon,
    snowGround,
    studioDome,
    headlightCone,
    wheelRim,
    rimGoldMesh,
    rimStealth,
    rimAero,
    carbonWeave,
    tireTread,
    glassReflect,
    paintFlake,
    coinFace,
    highwaySign,
    lampGlowPool,
    frontGrille,
    concreteSidewalk,
    grassVerge,
    canyonRock,
    beachSand,
    cityPlaza,
    treeBark,
    storefrontGlow,
    curbStone,
    palmFrond,
    neonBillboard,
    dispose: () => {
      roadColor.dispose();
      roadBump.dispose();
      roadRoughness.dispose();
      terrainColor.dispose();
      guardrailColor.dispose();
      buildingFacadeA.dispose();
      buildingFacadeB.dispose();
      buildingEmissiveA.dispose();
      buildingEmissiveB.dispose();
      concreteBarrier.dispose();
      horizonHaze.dispose();
      skidMark.dispose();
      studioFloor.dispose();
      contactShadow.dispose();
      underglow.dispose();
      smokePuff.dispose();
      skyRoute66.dispose();
      skyValley.dispose();
      skyAlpine.dispose();
      skyCoastal.dispose();
      skyNeon.dispose();
      snowGround.dispose();
      studioDome.dispose();
      headlightCone.dispose();
      wheelRim.dispose();
      rimGoldMesh.dispose();
      rimStealth.dispose();
      rimAero.dispose();
      carbonWeave.dispose();
      tireTread.dispose();
      glassReflect.dispose();
      paintFlake.dispose();
      coinFace.dispose();
      highwaySign.dispose();
      lampGlowPool.dispose();
      frontGrille.dispose();
      concreteSidewalk.dispose();
      grassVerge.dispose();
      canyonRock.dispose();
      beachSand.dispose();
      cityPlaza.dispose();
      treeBark.dispose();
      storefrontGlow.dispose();
      curbStone.dispose();
      palmFrond.dispose();
      neonBillboard.dispose();
    },
  };
}
