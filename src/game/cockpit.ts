import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { TrackThemeId } from './types';

export interface CockpitRig {
  group: THREE.Group;
  steeringPivot: THREE.Group;
  hoodMat: THREE.MeshPhysicalMaterial;
  accentMat: THREE.MeshBasicMaterial;
  updateDisplay: (
    speedKmh: number,
    nitro: number,
    nitroActive: boolean,
    steerAngle: number,
    theme: TrackThemeId,
  ) => void;
  setPaintColor: (hex: number) => void;
  setAccentColor: (hex: number) => void;
  setAspectLayout: (aspect: number) => void;
  dispose: () => void;
}

/**
 * Draws a crisp reflective mirror texture (rear-view / left side-view) matching the active track theme.
 */
function paintMirrorCanvas(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  theme: TrackThemeId,
  scrollOffset: number,
  isSideMirror: boolean,
): void {
  const horizonY = Math.round(h * 0.44);
  // Sky gradient
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  if (theme === 'neon') {
    sky.addColorStop(0, '#070b22');
    sky.addColorStop(0.6, '#231650');
    sky.addColorStop(1, '#123e73');
  } else if (theme === 'alpine') {
    sky.addColorStop(0, '#4a8cd4');
    sky.addColorStop(0.6, '#9bd0f7');
    sky.addColorStop(1, '#eaf6ff');
  } else if (theme === 'valley') {
    sky.addColorStop(0, '#1f7ed4');
    sky.addColorStop(0.62, '#73c6f7');
    sky.addColorStop(1, '#dcf3ff');
  } else {
    sky.addColorStop(0, '#3a588e');
    sky.addColorStop(0.6, '#c46c47');
    sky.addColorStop(1, '#ffcf82');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, horizonY);

  // Subtle distant silhouette hills / skyline on horizon
  ctx.fillStyle =
    theme === 'neon'
      ? '#0b1026'
      : theme === 'alpine'
        ? '#cbdcf0'
        : theme === 'valley'
          ? '#3d7d4b'
          : '#7a3f2d';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(w * 0.16, horizonY - 12);
  ctx.lineTo(w * 0.36, horizonY - 4);
  ctx.lineTo(w * 0.58, horizonY - 16);
  ctx.lineTo(w * 0.8, horizonY - 7);
  ctx.lineTo(w, horizonY - 11);
  ctx.lineTo(w, horizonY);
  ctx.closePath();
  ctx.fill();

  // Asphalt road receding behind the car
  ctx.fillStyle = theme === 'neon' ? '#121826' : '#252a34';
  ctx.fillRect(0, horizonY, w, h - horizonY);

  // Side shoulder grass / sand / snow glimpse
  const shCol =
    theme === 'neon'
      ? '#141a2b'
      : theme === 'alpine'
        ? '#d8e8f5'
        : theme === 'valley'
          ? '#4b8a42'
          : '#9c623d';
  ctx.fillStyle = shCol;
  if (isSideMirror) {
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w * 0.52, horizonY);
    ctx.lineTo(w * 0.14, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.lineTo(w * 0.24, horizonY);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, horizonY);
    ctx.lineTo(w * 0.76, horizonY);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
  }

  // Animated perspective dashed lane lines rushing behind
  ctx.strokeStyle = theme === 'neon' ? '#7ce8ff' : '#f1f5f9';
  ctx.lineWidth = isSideMirror ? 3 : 2.5;
  const phase = scrollOffset % 1;
  for (let i = 0; i < 4; i++) {
    const t0 = Math.max(0, (i + phase) / 4);
    const t1 = Math.min(1, t0 + 0.14);
    if (t1 <= t0) continue;
    const p0 = t0 * t0;
    const p1 = t1 * t1;
    const y0 = horizonY + p0 * (h - horizonY);
    const y1 = horizonY + p1 * (h - horizonY);
    const cx = isSideMirror ? w * 0.62 : w * 0.5;
    const spread = isSideMirror ? 0.34 : 0.28;
    ctx.beginPath();
    ctx.moveTo(cx - p0 * w * spread * 0.22, y0);
    ctx.lineTo(cx - p1 * w * spread * 0.22, y1);
    ctx.stroke();
    if (!isSideMirror) {
      ctx.beginPath();
      ctx.moveTo(cx + p0 * w * spread * 0.22, y0);
      ctx.lineTo(cx + p1 * w * spread * 0.22, y1);
      ctx.stroke();
    }
  }

  // Subtle metallic guardrail edge reflection
  ctx.strokeStyle = theme === 'neon' ? '#38bdf8' : '#d8dee8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(isSideMirror ? w * 0.42 : w * 0.24, horizonY + 1);
  ctx.lineTo(isSideMirror ? w * 0.08 : 0, h);
  ctx.stroke();

  // Subtle blue-glass tint glaze + faint diagonal glare streak
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(200, 228, 255, 0.2)');
  sheen.addColorStop(0.45, 'rgba(200, 228, 255, 0.04)');
  sheen.addColorStop(1, 'rgba(10, 18, 30, 0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Draws the realistic twin analog/digital instrument cluster (Speedometer + RPM dials + center gear/speed LCD)
 * matching the reference Cockpit Dashboard views.
 */
function drawInstrumentCluster(
  ctx: CanvasRenderingContext2D,
  speedKmh: number,
  nitro: number,
  nitroActive: boolean,
): void {
  const W = 512;
  const H = 216;
  ctx.fillStyle = '#07090f';
  ctx.fillRect(0, 0, W, H);

  // Subtle radial glow behind dials
  const bg = ctx.createRadialGradient(W / 2, H * 0.55, 24, W / 2, H * 0.55, 260);
  bg.addColorStop(0, nitroActive ? 'rgba(34,211,238,0.16)' : 'rgba(100,116,139,0.12)');
  bg.addColorStop(1, 'rgba(4,6,12,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const gearSpeed = 48;
  const gear = Math.min(6, Math.max(1, Math.floor(speedKmh / gearSpeed) + 1));
  const rpmFrac = Math.min(
    1,
    Math.max(0.14, ((speedKmh % gearSpeed) / gearSpeed) * 0.78 + (nitroActive ? 0.28 : 0.1)),
  );
  const speedFrac = Math.min(1, Math.max(0, speedKmh / 320));

  const drawDial = (
    cx: number,
    cy: number,
    r: number,
    frac: number,
    labels: string[],
    redlineStart: number,
    title: string,
    accentHex: string,
  ) => {
    // Recessed dark bezel ring
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = '#181e29';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#64748b';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#080b13';
    ctx.fill();

    // Active sweep glow arc
    const startAng = Math.PI * 0.75;
    const totalAng = Math.PI * 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 6, startAng, startAng + totalAng * frac);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 4;
    ctx.stroke();

    // Redline warning arc
    if (redlineStart < 1) {
      ctx.beginPath();
      ctx.arc(cx, cy, r - 6, startAng + totalAng * redlineStart, startAng + totalAng);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    // Crisp tick marks & dial numerals
    const count = labels.length - 1;
    for (let i = 0; i <= count * 2; i++) {
      const f = i / (count * 2);
      const a = startAng + f * totalAng;
      const major = i % 2 === 0;
      const inner = major ? r - 18 : r - 12;
      ctx.strokeStyle = f >= redlineStart ? '#ff4455' : major ? '#f1f5f9' : '#64748b';
      ctx.lineWidth = major ? 2.6 : 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
      ctx.stroke();

      if (major) {
        const idx = i / 2;
        const lr = r - 31;
        ctx.fillStyle = f >= redlineStart ? '#ff6b7a' : '#e2e8f0';
        ctx.font = '700 13px system-ui, -apple-system, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labels[idx], cx + Math.cos(a) * lr, cy + Math.sin(a) * lr);
      }
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, cx, cy + r * 0.44);

    // Glowing needle
    const nAng = startAng + frac * totalAng;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nAng);
    ctx.fillStyle = '#ff2f45';
    ctx.beginPath();
    ctx.moveTo(-10, -2.5);
    ctx.lineTo(r - 12, -1);
    ctx.lineTo(r - 12, 1);
    ctx.lineTo(-10, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Metallic center needle cap
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
  };

  // Left Dial: Analog Speedometer (0–320 km/h)
  drawDial(
    114,
    112,
    82,
    speedFrac,
    ['0', '40', '80', '120', '160', '200', '240', '280', '320'],
    0.85,
    'KM/H',
    nitroActive ? '#22e4ff' : '#38bdf8',
  );

  // Right Dial: Analog Tachometer / RPM (0–8 x1000)
  drawDial(
    398,
    112,
    82,
    rpmFrac,
    ['0', '1', '2', '3', '4', '5', '6', '7', '8'],
    0.78,
    'RPM ×1K',
    nitroActive ? '#22e4ff' : '#f59e0b',
  );

  // Center Digital Multi-Info LCD Strip (Gear + Speed + Nitro bar)
  ctx.fillStyle = '#0d1424';
  ctx.strokeStyle = 'rgba(148,163,184,0.35)';
  ctx.lineWidth = 2;
  ctx.fillRect(208, 44, 96, 130);
  ctx.strokeRect(208, 44, 96, 130);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'italic 900 32px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`G${gear}`, 256, 72);

  ctx.fillStyle = nitroActive ? '#67e8f9' : '#f8fafc';
  ctx.font = '900 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(String(Math.max(0, Math.round(speedKmh))), 256, 114);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 10px system-ui, -apple-system, sans-serif';
  ctx.fillText('KM/H', 256, 136);

  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(220, 152, 72, 10);
  ctx.fillStyle = nitroActive ? '#22e4ff' : nitro >= 14 ? '#fbbf24' : '#64748b';
  ctx.fillRect(220, 152, Math.max(0, Math.min(1, nitro / 100)) * 72, 10);
}

/**
 * Draws the center infotainment display (mini route map, car telemetry badge, track label).
 */
function drawInfotainmentScreen(
  ctx: CanvasRenderingContext2D,
  speedKmh: number,
  nitro: number,
  theme: TrackThemeId,
): void {
  const W = 384;
  const H = 192;
  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, 0, W, H);

  // Subtle status header bar
  ctx.fillStyle = '#121a2d';
  ctx.fillRect(0, 0, W, 30);
  const trackLabel =
    theme === 'neon'
      ? 'NEON NIGHT'
      : theme === 'alpine'
        ? 'ALPINE SNOW'
        : theme === 'valley'
          ? 'GREEN VALLEY'
          : 'ROUTE 66';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(trackLabel, 14, 16);
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(speedKmh)} KM/H`, W - 14, 16);

  // Left half: Stylized mini GPS highway radar map
  ctx.fillStyle = '#0d1829';
  ctx.fillRect(14, 42, 168, 134);
  ctx.strokeStyle = 'rgba(56,189,248,0.22)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(14, 42, 168, 134);
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(14 + i * 42, 42);
    ctx.lineTo(14 + i * 42, 176);
    ctx.stroke();
  }
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(98, 174);
  ctx.quadraticCurveTo(98, 118, 108, 44);
  ctx.stroke();
  // Car arrow icon on mini map
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(98, 128);
  ctx.lineTo(90, 146);
  ctx.lineTo(106, 146);
  ctx.closePath();
  ctx.fill();

  // Right half: Clean sports telemetry readout
  ctx.fillStyle = '#111a2e';
  ctx.fillRect(198, 42, 172, 134);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.strokeRect(198, 42, 172, 134);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('SPORT MODE', 214, 66);

  // Stylized sports car silhouette bar
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(222, 114);
  ctx.lineTo(246, 98);
  ctx.lineTo(286, 94);
  ctx.lineTo(318, 102);
  ctx.lineTo(346, 108);
  ctx.lineTo(346, 118);
  ctx.lineTo(222, 118);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#090e1a';
  ctx.beginPath();
  ctx.arc(252, 118, 10, 0, Math.PI * 2);
  ctx.arc(322, 118, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 11px system-ui, -apple-system, sans-serif';
  ctx.fillText(`NITRO  ${Math.round(nitro)}%`, 214, 148);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(214, 158, 140, 8);
  ctx.fillStyle = nitro >= 14 ? '#fbbf24' : '#64748b';
  ctx.fillRect(214, 158, Math.max(0, Math.min(1, nitro / 100)) * 140, 8);
}

export function createCockpitRig(textures: ProceduralTextureSet): CockpitRig {
  const group = new THREE.Group();
  group.visible = false;

  // Materials
  const hoodMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2c818,
    metalness: 0.72,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.75,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    map: textures.carbonWeave,
    bumpMap: textures.carbonWeave,
    bumpScale: 0.014,
    metalness: 0.42,
    roughness: 0.34,
    envMapIntensity: 1.35,
  });
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0x161920,
    roughness: 0.84,
    metalness: 0.08,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x14171d,
    roughness: 0.62,
    metalness: 0.14,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x0e1015,
    roughness: 0.94,
    metalness: 0.04,
  });
  const trimAlumMat = new THREE.MeshStandardMaterial({
    color: 0x9aa4b4,
    metalness: 0.88,
    roughness: 0.24,
  });
  const darkChromeMat = new THREE.MeshStandardMaterial({
    color: 0x2a303c,
    metalness: 0.85,
    roughness: 0.26,
  });
  const buttonMat = new THREE.MeshStandardMaterial({
    color: 0x252a34,
    roughness: 0.48,
    metalness: 0.22,
  });
  const buttonDotMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe });
  const accentMat = new THREE.MeshBasicMaterial({
    color: 0x22e4ff,
    transparent: true,
    opacity: 0.8,
  });
  const redStripeMat = new THREE.MeshBasicMaterial({ color: 0xe62b3b });
  const hazardMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

  // Dynamic driver wheel offset so dials sit dead-center inside the upper rim on 16:9
  const wheelX = -0.14;
  const dialX = -0.175;

  // 1. VERY LOW painted hood visible ONLY as a slim strip along the very bottom edge (never blocks the road!)
  const hoodCenter = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.045, 0.92), hoodMat);
  hoodCenter.position.set(0.06, -0.585, -1.55);
  hoodCenter.rotation.x = -0.04;
  group.add(hoodCenter);

  const hoodCreaseL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.94), hoodMat);
  hoodCreaseL.position.set(-0.56, -0.57, -1.52);
  hoodCreaseL.rotation.x = -0.04;
  hoodCreaseL.rotation.z = 0.08;
  const hoodCreaseR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.94), hoodMat);
  hoodCreaseR.position.set(0.68, -0.57, -1.52);
  hoodCreaseR.rotation.x = -0.04;
  hoodCreaseR.rotation.z = -0.08;
  group.add(hoodCreaseL, hoodCreaseR);

  // Subtle dark wiper blade edge tucked right along lower windshield cowl
  const wiperBar = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.012, 0.018), pillarMat);
  wiperBar.position.set(0.05, -0.258, -0.96);
  wiperBar.rotation.z = -0.025;
  group.add(wiperBar);

  // 2. Slim Panoramic Windshield Frame (A-Pillars + Headliner + Left Door Sill)
  // Left A-pillar (slim, angled up-inward so windshield feels huge & bright like Page 10 & 15)
  const leftPillar = new THREE.Mesh(new THREE.BoxGeometry(0.072, 1.15, 0.095), pillarMat);
  leftPillar.position.set(-0.79, 0.09, -0.78);
  leftPillar.rotation.z = -0.34;
  group.add(leftPillar);

  // Right A-pillar (slim)
  const rightPillar = new THREE.Mesh(new THREE.BoxGeometry(0.072, 1.15, 0.095), pillarMat);
  rightPillar.position.set(0.84, 0.09, -0.78);
  rightPillar.rotation.z = 0.3;
  group.add(rightPillar);

  // Roof headliner top bar
  const roofBar = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.088, 0.14), pillarMat);
  roofBar.position.set(0.03, 0.505, -0.76);
  group.add(roofBar);

  // Left door upper panel & armrest trim (frames driver door side just like Page 10)
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.85), dashMat);
  doorPanel.position.set(-0.88, -0.34, -0.58);
  doorPanel.rotation.y = 0.22;
  const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.024, 0.72), carbonMat);
  doorTrim.position.set(-0.84, -0.2, -0.6);
  doorTrim.rotation.y = 0.22;
  group.add(doorPanel, doorTrim);

  // 3. Dynamic Reflective Left Side-View Mirror & Top Rearview Mirror
  const sideMirrorCanvas = document.createElement('canvas');
  sideMirrorCanvas.width = 160;
  sideMirrorCanvas.height = 96;
  const smCtx = sideMirrorCanvas.getContext('2d')!;
  paintMirrorCanvas(smCtx, 160, 96, 'route66', 0, true);
  const sideMirrorTex = new THREE.CanvasTexture(sideMirrorCanvas);
  sideMirrorTex.colorSpace = THREE.SRGBColorSpace;

  const rearMirrorCanvas = document.createElement('canvas');
  rearMirrorCanvas.width = 192;
  rearMirrorCanvas.height = 64;
  const rmCtx = rearMirrorCanvas.getContext('2d')!;
  paintMirrorCanvas(rmCtx, 192, 64, 'route66', 0, false);
  const rearMirrorTex = new THREE.CanvasTexture(rearMirrorCanvas);
  rearMirrorTex.colorSpace = THREE.SRGBColorSpace;

  // Left side-view mirror perched cleanly just outside left A-pillar
  const leftMirrorGroup = new THREE.Group();
  leftMirrorGroup.position.set(-0.77, -0.055, -0.84);
  leftMirrorGroup.rotation.y = 0.14;
  const lmShell = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.125, 0.055), hoodMat);
  const lmBezel = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.112, 0.042), pillarMat);
  lmBezel.position.z = 0.012;
  const lmGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.195, 0.094),
    new THREE.MeshBasicMaterial({ map: sideMirrorTex }),
  );
  lmGlass.position.z = 0.035;
  const lmStalk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.045), pillarMat);
  lmStalk.position.set(0.1, -0.045, 0.01);
  lmStalk.rotation.z = 0.35;
  leftMirrorGroup.add(lmShell, lmBezel, lmGlass, lmStalk);
  group.add(leftMirrorGroup);

  // Top rearview mirror hanging cleanly from upper windshield headliner
  const rearMirrorGroup = new THREE.Group();
  rearMirrorGroup.position.set(0.11, 0.365, -0.76);
  rearMirrorGroup.rotation.y = -0.08;
  const rmStalk = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.12, 0.03), pillarMat);
  rmStalk.position.set(0, 0.075, -0.02);
  const rmBody = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.088, 0.034), pillarMat);
  const rmGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.246, 0.068),
    new THREE.MeshBasicMaterial({ map: rearMirrorTex }),
  );
  rmGlass.position.z = 0.019;
  rearMirrorGroup.add(rmStalk, rmBody, rmGlass);
  group.add(rearMirrorGroup);

  // 4. Sculpted Dashboard Cowl, Carbon Trim, Slatted Air Vents & Center Stack
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.24, 0.42), dashMat);
  dashBase.position.set(0.02, -0.34, -0.79);
  group.add(dashBase);

  const dashTopCowl = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.048, 0.36), leatherMat);
  dashTopCowl.position.set(0.02, -0.228, -0.84);
  dashTopCowl.rotation.x = 0.05;
  group.add(dashTopCowl);

  // Brushed carbon-fiber trim fascia running across the dash
  const dashCarbonTrim = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.062, 0.05), carbonMat);
  dashCarbonTrim.position.set(0.02, -0.27, -0.605);
  group.add(dashCarbonTrim);

  // Metallic accent line + subtle ambient LED seam
  const alumStrip = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.011, 0.055), trimAlumMat);
  alumStrip.position.set(0.02, -0.236, -0.602);
  const ambientLed = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.006, 0.01), accentMat);
  ambientLed.position.set(0.02, -0.302, -0.578);
  group.add(alumStrip, ambientLed);

  // Slatted AC vents (left side, center pair under infotainment, far right)
  const addAirVent = (vx: number, vy: number, vz: number, vw: number, vh: number) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(vw, vh, 0.022), darkChromeMat);
    frame.position.set(vx, vy, vz);
    group.add(frame);
    const slats = 3;
    for (let s = 0; s < slats; s++) {
      const sy = vy + ((s - (slats - 1) / 2) / slats) * vh * 0.72;
      const slat = new THREE.Mesh(new THREE.BoxGeometry(vw * 0.88, 0.004, 0.028), trimAlumMat);
      slat.position.set(vx, sy, vz + 0.004);
      group.add(slat);
    }
  };
  addAirVent(-0.56, -0.268, -0.585, 0.125, 0.046);
  addAirVent(0.19, -0.268, -0.582, 0.115, 0.044);
  addAirVent(0.35, -0.268, -0.582, 0.115, 0.044);
  addAirVent(0.66, -0.268, -0.585, 0.125, 0.046);

  // Lower center console stack with climate buttons, hazard triangle & metallic dials
  const consoleStack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.08), leatherMat);
  consoleStack.position.set(0.27, -0.37, -0.57);
  consoleStack.rotation.x = -0.14;
  group.add(consoleStack);

  const hazardBtn = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.012), hazardMat);
  hazardBtn.position.set(0.27, -0.268, -0.564);
  group.add(hazardBtn);

  for (let b = 0; b < 5; b++) {
    const bx = 0.19 + b * 0.04;
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.012), buttonMat);
    btn.position.set(bx, -0.34, -0.526);
    btn.rotation.x = -0.14;
    group.add(btn);
  }
  for (const kx of [0.18, 0.36]) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.019, 0.018, 12), trimAlumMat);
    knob.rotation.x = Math.PI / 2 - 0.14;
    knob.position.set(kx, -0.388, -0.524);
    group.add(knob);
  }

  // 5. Floating Center Infotainment Screen (exact Page 10 style)
  const infoCanvas = document.createElement('canvas');
  infoCanvas.width = 384;
  infoCanvas.height = 192;
  const infoCtx = infoCanvas.getContext('2d')!;
  drawInfotainmentScreen(infoCtx, 0, 48, 'route66');
  const infoTex = new THREE.CanvasTexture(infoCanvas);
  infoTex.colorSpace = THREE.SRGBColorSpace;
  infoTex.anisotropy = 4;

  const infoGroup = new THREE.Group();
  infoGroup.position.set(0.28, -0.145, -0.71);
  infoGroup.rotation.y = -0.15;
  infoGroup.rotation.x = -0.05;
  const infoFrame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.165, 0.018), darkChromeMat);
  const infoScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.296, 0.146),
    new THREE.MeshBasicMaterial({ map: infoTex }),
  );
  infoScreen.position.z = 0.011;
  infoGroup.add(infoFrame, infoScreen);
  group.add(infoGroup);

  // 6. Recessed Twin Analog/Digital Instrument Cluster + Contoured Binnacle Brow
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 216;
  const dctx = dashCanvas.getContext('2d')!;
  drawInstrumentCluster(dctx, 0, 48, false);
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  dashTex.anisotropy = 4;

  const clusterBezel = new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.178, 0.024), carbonMat);
  clusterBezel.position.set(dialX, -0.188, -0.708);
  clusterBezel.rotation.x = -0.08;
  group.add(clusterBezel);

  const clusterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.388, 0.162),
    new THREE.MeshBasicMaterial({ map: dashTex }),
  );
  clusterMesh.position.set(dialX, -0.188, -0.692);
  clusterMesh.rotation.x = -0.08;
  group.add(clusterMesh);

  // Smooth arching leather instrument hood brow above the dials
  const browArch = new THREE.Mesh(
    new THREE.TorusGeometry(0.225, 0.028, 10, 26, Math.PI),
    leatherMat,
  );
  browArch.position.set(dialX, -0.195, -0.705);
  browArch.scale.set(1.0, 0.56, 2.2);
  group.add(browArch);

  // 7. Full Round Multi-Spoke Sports Steering Wheel (smoothly rotates Left/Right!)
  const steeringPivot = new THREE.Group();
  steeringPivot.position.set(wheelX, -0.278, -0.56);
  steeringPivot.rotation.x = -0.22;
  group.add(steeringPivot);

  const rimRadius = 0.168;
  const wheelRim = new THREE.Mesh(
    new THREE.TorusGeometry(rimRadius, 0.017, 12, 42),
    leatherMat,
  );
  steeringPivot.add(wheelRim);

  // Subtle sculpted grip bolsters at 9 & 3 o'clock
  for (const s of [-1, 1]) {
    const grip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.019, 0.068, 10),
      leatherMat,
    );
    grip.position.set(s * rimRadius * 0.985, 0.015, 0.002);
    grip.rotation.z = s * 0.12;
    steeringPivot.add(grip);
  }

  // Red 12-o'clock top racing marker stripe
  const topStripe = new THREE.Mesh(
    new THREE.TorusGeometry(rimRadius, 0.0185, 8, 10, 0.13),
    redStripeMat,
  );
  topStripe.rotation.z = Math.PI / 2 - 0.065;
  steeringPivot.add(topStripe);

  // Left & Right brushed aluminum horizontal spokes with dark multi-function button pods
  for (const s of [-1, 1]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.03, 0.015), trimAlumMat);
    spoke.position.set(s * 0.095, -0.006, 0.002);
    spoke.rotation.z = s * -0.08;
    steeringPivot.add(spoke);

    const pod = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.018), buttonMat);
    pod.position.set(s * 0.104, 0.004, 0.009);
    steeringPivot.add(pod);

    // Subtle crisp illuminated thumb switch pips
    for (const py of [0.014, 0.0]) {
      const pip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.007, 0.004), buttonDotMat);
      pip.position.set(s * 0.104, py, 0.019);
      steeringPivot.add(pip);
    }
  }

  // Twin split vertical sports bottom spoke (exact Page 10 silhouette)
  for (const s of [-1, 1]) {
    const lowSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.125, 0.016), trimAlumMat);
    lowSpoke.position.set(s * 0.024, -0.095, 0.002);
    lowSpoke.rotation.z = s * 0.12;
    steeringPivot.add(lowSpoke);
  }
  const lowBadge = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.03, 0.014), darkChromeMat);
  lowBadge.position.set(0, -0.145, 0.003);
  steeringPivot.add(lowBadge);

  // Round contoured center airbag hub with brushed metallic ring
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.064, 0.034, 24), leatherMat);
  hub.rotation.x = Math.PI / 2;
  hub.position.z = 0.006;
  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.0035, 8, 24), trimAlumMat);
  hubRing.position.z = 0.024;
  const hubCore = new THREE.Mesh(new THREE.CircleGeometry(0.019, 18), darkChromeMat);
  hubCore.position.z = 0.0235;
  steeringPivot.add(hub, hubRing, hubCore);

  // Throttle canvas redraws to keep mobile locked at 60 FPS
  let lastSpeed = -1;
  let lastNitro = -1;
  let lastNitroActive = false;
  let lastTheme: TrackThemeId | '' = '';
  let mirrorScroll = 0;
  let mirrorTimer = 0;

  return {
    group,
    steeringPivot,
    hoodMat,
    accentMat,
    updateDisplay: (speedKmh, nitro, nitroActive, steerAngle, theme) => {
      // Smooth full round steering wheel rotation matched directly to Left/Right steering
      steeringPivot.rotation.z = steerAngle * 5.8;

      const roundedSpeed = Math.round(speedKmh);
      const roundedNitro = Math.round(nitro);
      const themeChanged = theme !== lastTheme;
      if (
        Math.abs(roundedSpeed - lastSpeed) >= 2 ||
        Math.abs(roundedNitro - lastNitro) >= 2 ||
        nitroActive !== lastNitroActive ||
        themeChanged
      ) {
        lastSpeed = roundedSpeed;
        lastNitro = roundedNitro;
        lastNitroActive = nitroActive;
        lastTheme = theme;
        drawInstrumentCluster(dctx, roundedSpeed, roundedNitro, nitroActive);
        dashTex.needsUpdate = true;
        drawInfotainmentScreen(infoCtx, roundedSpeed, roundedNitro, theme);
        infoTex.needsUpdate = true;
      }

      // Gently animate mirror reflections at ~15 fps (ultra low cost, big realism)
      mirrorScroll += Math.max(0.01, speedKmh * 0.00055);
      mirrorTimer += 1;
      if (mirrorTimer >= 4 || themeChanged) {
        mirrorTimer = 0;
        paintMirrorCanvas(smCtx, 160, 96, theme, mirrorScroll, true);
        sideMirrorTex.needsUpdate = true;
        paintMirrorCanvas(rmCtx, 192, 64, theme, mirrorScroll, false);
        rearMirrorTex.needsUpdate = true;
      }
    },
    setPaintColor: (hex) => {
      hoodMat.color.setHex(hex);
    },
    setAccentColor: (hex) => {
      accentMat.color.setHex(hex);
    },
    setAspectLayout: (aspect) => {
      // On narrow portrait phones shift the driver wheel cleanly toward screen center;
      // on 16:9 widescreen show the full panoramic cabin (left mirror -> wheel -> infotainment).
      group.position.x = aspect < 1.0 ? 0.14 : aspect < 1.35 ? 0.06 : 0;
    },
    dispose: () => {
      dashTex.dispose();
      infoTex.dispose();
      sideMirrorTex.dispose();
      rearMirrorTex.dispose();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          const mat = m.material;
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
          else mat?.dispose();
        }
      });
    },
  };
}
