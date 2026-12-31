import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type {
  CarBodyStyle,
  GarageCarSpec,
  RimStyleId,
  SpoilerStyleId,
  TrafficKind,
} from './types';

export interface PlayerCarRig {
  style: CarBodyStyle;
  group: THREE.Group;
  bodyTilt: THREE.Group;
  paintMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  taillightMaterial: THREE.MeshStandardMaterial;
  brakeStripMaterial: THREE.MeshStandardMaterial;
  frontWheelPivots: THREE.Group[];
  wheels: THREE.Object3D[];
  nitroFlames: THREE.Mesh[];
  underGlow: THREE.Mesh;
  underGlowBaseColor: number;
  wheelRadius?: number;
  steeringWheel?: THREE.Object3D | null;
  steeringAxis?: THREE.Vector3;
  steeringBaseQuat?: THREE.Quaternion;
  isGlb?: boolean;
  setPaintColor: (hex: number) => void;
  setGlowColor: (hex: number) => void;
  setRimStyle: (id: RimStyleId) => void;
  setSpoilerStyle: (id: SpoilerStyleId) => void;
}

export interface TrafficCarRig {
  kind: TrafficKind;
  group: THREE.Group;
  wheels: THREE.Mesh[];
  halfW: number;
  halfL: number;
  height: number;
}

// Lightweight shared material & geometry cache for 60 FPS mobile efficiency
interface SharedCarAssets {
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  carbonMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  drlMat: THREE.MeshStandardMaterial;
  tailMat: THREE.MeshStandardMaterial;
  grilleMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  rotorMat: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  wheelGeoSmall: THREE.CylinderGeometry;
  wheelGeoMid: THREE.CylinderGeometry;
  wheelGeoLarge: THREE.CylinderGeometry;
  wheelGeoTruck: THREE.CylinderGeometry;
}

let cachedAssets: SharedCarAssets | null = null;
let cachedForTex: ProceduralTextureSet | null = null;

function getSharedAssets(textures: ProceduralTextureSet): SharedCarAssets {
  if (cachedAssets && cachedForTex === textures) return cachedAssets;
  if (cachedAssets) disposeSharedCarAssets();
  const makeWheelGeo = (r: number, w: number) => {
    const g = new THREE.CylinderGeometry(r, r, w, 16);
    g.rotateZ(Math.PI / 2);
    return g;
  };
  cachedForTex = textures;
  cachedAssets = {
    tireMat: new THREE.MeshStandardMaterial({
      map: textures.tireTread,
      bumpMap: textures.tireTread,
      bumpScale: 0.035,
      color: 0xffffff,
      metalness: 0.08,
      roughness: 0.88,
    }),
    rimMat: new THREE.MeshStandardMaterial({
      map: textures.wheelRim,
      metalness: 0.9,
      roughness: 0.18,
      envMapIntensity: 1.35,
    }),
    glassMat: new THREE.MeshPhysicalMaterial({
      map: textures.glassReflect,
      color: 0x0b1626,
      metalness: 0.3,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 1.0,
      envMapIntensity: 2.0,
    }),
    carbonMat: new THREE.MeshStandardMaterial({
      map: textures.carbonWeave,
      bumpMap: textures.carbonWeave,
      bumpScale: 0.015,
      metalness: 0.48,
      roughness: 0.34,
      envMapIntensity: 1.25,
    }),
    chromeMat: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.96,
      roughness: 0.12,
    }),
    trimMat: new THREE.MeshStandardMaterial({
      color: 0x1d222b,
      metalness: 0.28,
      roughness: 0.68,
    }),
    headMat: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff5dc,
      emissiveIntensity: 3.1,
      roughness: 0.06,
      toneMapped: false,
    }),
    drlMat: new THREE.MeshStandardMaterial({
      color: 0xe6f8ff,
      emissive: 0xbcefff,
      emissiveIntensity: 2.8,
      roughness: 0.08,
      toneMapped: false,
    }),
    tailMat: new THREE.MeshStandardMaterial({
      color: 0xff2230,
      emissive: 0xff1624,
      emissiveIntensity: 2.4,
      roughness: 0.15,
      toneMapped: false,
    }),
    grilleMat: new THREE.MeshStandardMaterial({
      map: textures.frontGrille,
      metalness: 0.72,
      roughness: 0.42,
    }),
    caliperMat: new THREE.MeshStandardMaterial({
      color: 0xe11d2e,
      metalness: 0.45,
      roughness: 0.28,
      emissive: 0x45050a,
      emissiveIntensity: 0.35,
    }),
    rotorMat: new THREE.MeshStandardMaterial({
      color: 0x8f98a6,
      metalness: 0.9,
      roughness: 0.32,
    }),
    shadowMat: new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    wheelGeoSmall: makeWheelGeo(0.34, 0.26),
    wheelGeoMid: makeWheelGeo(0.36, 0.28),
    wheelGeoLarge: makeWheelGeo(0.41, 0.28),
    wheelGeoTruck: makeWheelGeo(0.47, 0.34),
  };
  return cachedAssets;
}

export function disposeSharedCarAssets(): void {
  if (!cachedAssets) return;
  cachedAssets.tireMat.dispose();
  cachedAssets.rimMat.dispose();
  cachedAssets.glassMat.dispose();
  cachedAssets.carbonMat.dispose();
  cachedAssets.chromeMat.dispose();
  cachedAssets.trimMat.dispose();
  cachedAssets.headMat.dispose();
  cachedAssets.drlMat.dispose();
  cachedAssets.tailMat.dispose();
  cachedAssets.grilleMat.dispose();
  cachedAssets.caliperMat.dispose();
  cachedAssets.rotorMat.dispose();
  cachedAssets.shadowMat.dispose();
  cachedAssets.wheelGeoSmall.dispose();
  cachedAssets.wheelGeoMid.dispose();
  cachedAssets.wheelGeoLarge.dispose();
  cachedAssets.wheelGeoTruck.dispose();
  cachedAssets = null;
  cachedForTex = null;
}

function makeArchFenderGeo(outerR: number, innerR: number, width: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, -0.06, Math.PI + 0.06, false);
  shape.absarc(0, 0, innerR, Math.PI + 0.06, -0.06, true);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.03,
    curveSegments: 14,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  return geo;
}

function makeContactShadow(width: number, length: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.025;
  return mesh;
}

function makeWheel(geo: THREE.CylinderGeometry, assets: SharedCarAssets, castShadow: boolean): THREE.Mesh {
  const wheel = new THREE.Mesh(geo, [assets.tireMat, assets.rimMat, assets.rimMat]);
  wheel.castShadow = castShadow;
  return wheel;
}

export function createPlayerCar(
  textures: ProceduralTextureSet,
  spec: GarageCarSpec,
): PlayerCarRig {
  const assets = getSharedAssets(textures);
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  // Fast soft contact shadow grounded cleanly on y=0.025
  group.add(makeContactShadow(2.9, 5.55, assets.shadowMat));

  // Neon underglow panel customized per car
  const glowGeo = new THREE.PlaneGeometry(2.75, 5.45);
  glowGeo.rotateX(-Math.PI / 2);
  const underGlowMat = new THREE.MeshBasicMaterial({
    color: spec.accentHex,
    map: textures.underglow,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const underGlow = new THREE.Mesh(glowGeo, underGlowMat);
  underGlow.position.y = 0.036;
  group.add(underGlow);

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.paintHex,
    roughnessMap: textures.paintFlake,
    metalness: 0.7,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    reflectivity: 1.0,
    envMapIntensity: 1.85,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: spec.accentHex,
    emissive: spec.accentHex,
    emissiveIntensity: 1.2,
    metalness: 0.65,
    roughness: 0.25,
  });

  const taillightMaterial = new THREE.MeshStandardMaterial({
    color: 0xff2233,
    emissive: 0xff1122,
    emissiveIntensity: 2.6,
    roughness: 0.14,
    toneMapped: false,
  });

  const brakeStripMaterial = new THREE.MeshStandardMaterial({
    color: 0xff1e2d,
    emissive: 0xff0018,
    emissiveIntensity: 1.4,
    roughness: 0.16,
    toneMapped: false,
  });

  // 1. Sleek curved aerodynamic lower body via beveled ExtrudeGeometry
  const isHyper = spec.id === 'solaris' || spec.id === 'phantom';
  const sideShape = new THREE.Shape();
  sideShape.moveTo(-2.24, 0.26);
  sideShape.quadraticCurveTo(-2.36, 0.62, -2.18, 0.84);
  sideShape.lineTo(-1.72, 0.9);
  sideShape.quadraticCurveTo(-1.12, 1.24, -0.58, isHyper ? 1.15 : 1.21);
  sideShape.lineTo(0.16, isHyper ? 1.14 : 1.19);
  sideShape.quadraticCurveTo(0.68, 0.92, 1.14, 0.78);
  sideShape.quadraticCurveTo(1.88, 0.7, 2.26, 0.5);
  sideShape.quadraticCurveTo(2.38, 0.34, 2.26, 0.22);
  sideShape.lineTo(-2.24, 0.26);

  const bodyGeo = new THREE.ExtrudeGeometry(sideShape, {
    depth: 1.78,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.08,
    bevelThickness: 0.12,
  });
  bodyGeo.center();
  bodyGeo.rotateY(Math.PI / 2);
  const mainBody = new THREE.Mesh(bodyGeo, paintMat);
  mainBody.position.set(0, 0.7, 0);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  bodyTilt.add(mainBody);

  // 2. Smooth curved widebody wheel-arch fenders & sculpted side aero
  const rearArchGeo = makeArchFenderGeo(0.54, 0.39, spec.id === 'vortex' ? 0.31 : 0.27);
  const frontArchGeo = makeArchFenderGeo(0.5, 0.37, 0.24);
  const wellGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 12);
  wellGeo.rotateZ(Math.PI / 2);
  for (const s of [-1, 1]) {
    const rearArch = new THREE.Mesh(rearArchGeo, paintMat);
    rearArch.position.set(s * (spec.id === 'vortex' ? 0.98 : 0.95), 0.42, 1.32);
    rearArch.castShadow = true;
    bodyTilt.add(rearArch);

    const frontArch = new THREE.Mesh(frontArchGeo, paintMat);
    frontArch.position.set(s * 0.93, 0.4, -1.36);
    frontArch.castShadow = true;
    bodyTilt.add(frontArch);

    // Dark recessed inner wheel-well liners
    const rearWell = new THREE.Mesh(wellGeo, assets.trimMat);
    rearWell.position.set(s * 0.86, 0.39, 1.32);
    const frontWell = new THREE.Mesh(wellGeo, assets.trimMat);
    frontWell.position.set(s * 0.84, 0.38, -1.36);
    bodyTilt.add(rearWell, frontWell);

    // Smooth curved lower door crease & side air intake scoop
    const haunch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 1.56), paintMat);
    haunch.position.set(s * 0.94, 0.62, 0.22);
    bodyTilt.add(haunch);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.72), assets.grilleMat);
    intake.position.set(s * 1.0, 0.56, 0.44);
    bodyTilt.add(intake);

    const intakeLip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.08), assets.carbonMat);
    intakeLip.position.set(s * 1.03, 0.56, 0.06);
    bodyTilt.add(intakeLip);

    // Subtle glowing side skirt accent strip
    const skirtStrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, 2.2), accentMat);
    skirtStrip.position.set(s * 1.03, 0.23, -0.02);
    bodyTilt.add(skirtStrip);
  }

  // 3. Sculpted Front Bumper Grille, Carbon Splitter, Side Skirts & 5-Fin Rear Diffuser
  const frontGrilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.3, 0.14), assets.carbonMat);
  frontGrilleFrame.position.set(0, 0.36, -2.32);
  const frontGrilleMesh = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.24, 0.16), assets.grilleMat);
  frontGrilleMesh.position.set(0, 0.36, -2.33);
  const frontChromeBar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.03, 0.18), assets.chromeMat);
  frontChromeBar.position.set(0, 0.4, -2.35);
  bodyTilt.add(frontGrilleFrame, frontGrilleMesh, frontChromeBar);

  // Twin side bumper cooling ducts
  for (const s of [-1, 1]) {
    const ductFrame = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.16), assets.carbonMat);
    ductFrame.position.set(s * 0.78, 0.35, -2.26);
    ductFrame.rotation.y = s * -0.18;
    const ductMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.18), assets.grilleMat);
    ductMesh.position.set(s * 0.78, 0.35, -2.27);
    ductMesh.rotation.y = s * -0.18;
    bodyTilt.add(ductFrame, ductMesh);
  }

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.075, 0.54), assets.carbonMat);
  splitter.position.set(0, 0.21, -2.28);
  bodyTilt.add(splitter);

  const skirtGeo = new THREE.BoxGeometry(0.14, 0.1, 2.55);
  for (const s of [-1, 1]) {
    const sk = new THREE.Mesh(skirtGeo, assets.carbonMat);
    sk.position.set(s * 1.0, 0.24, 0);
    bodyTilt.add(sk);
  }

  // Deep sculpted rear diffuser frame + 5 sharp aero strakes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.28, 0.38), assets.carbonMat);
  diffuser.position.set(0, 0.27, 2.24);
  const diffuserTrim = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.035, 0.08), assets.chromeMat);
  diffuserTrim.position.set(0, 0.41, 2.38);
  bodyTilt.add(diffuser, diffuserTrim);

  const finGeo = new THREE.BoxGeometry(0.038, 0.25, 0.36);
  for (const fx of [-0.66, -0.34, 0, 0.34, 0.66]) {
    const fin = new THREE.Mesh(finGeo, assets.carbonMat);
    fin.position.set(fx, 0.25, 2.33);
    bodyTilt.add(fin);
  }

  // 4. Tinted sloped windshield & fastback glass canopy
  const canopyShape = new THREE.Shape();
  canopyShape.moveTo(-1.58, 0.87);
  canopyShape.quadraticCurveTo(-0.98, 1.24, -0.5, isHyper ? 1.17 : 1.23);
  canopyShape.lineTo(0.16, isHyper ? 1.16 : 1.21);
  canopyShape.quadraticCurveTo(0.58, 0.94, 0.92, 0.78);
  canopyShape.closePath();

  const canopyGeo = new THREE.ExtrudeGeometry(canopyShape, {
    depth: 1.5,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04,
  });
  canopyGeo.center();
  canopyGeo.rotateY(Math.PI / 2);
  const canopy = new THREE.Mesh(canopyGeo, assets.glassMat);
  canopy.position.set(0, 1.0, 0.04);
  bodyTilt.add(canopy);

  // Sleek painted roof arch stripe
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.06, 0.94), paintMat);
  roofCap.position.set(0, isHyper ? 1.16 : 1.22, 0.28);
  bodyTilt.add(roofCap);

  // Hood vents & aero details per car model
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.035, 0.44), assets.carbonMat);
  hoodVent.position.set(0, 0.8, -1.32);
  hoodVent.rotation.x = 0.14;
  bodyTilt.add(hoodVent);

  if (spec.id === 'solaris' || spec.id === 'phantom') {
    // Center roof snorkel / fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 1.05), assets.carbonMat);
    fin.position.set(0, 1.24, 0.86);
    bodyTilt.add(fin);

    // Front aero dive canards
    for (const s of [-1, 1]) {
      const canard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.34), accentMat);
      canard.position.set(s * 1.05, 0.36, -2.02);
      canard.rotation.z = s * 0.28;
      bodyTilt.add(canard);
    }
  }

  if (spec.id === 'vortex') {
    // Twin hood power ridges + roof accent stripe
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 4.15), accentMat);
    stripe.position.set(0, 0.84, -0.05);
    bodyTilt.add(stripe);
  }

  // 5. Aerodynamic side mirrors on slim stalks
  for (const s of [-1, 1]) {
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.038, 0.06), assets.carbonMat);
    stem.position.set(s * 0.94, 0.84, -0.58);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.18), paintMat);
    cap.position.set(s * 1.08, 0.88, -0.55);
    bodyTilt.add(stem, cap);
  }

  // 6. All 4 Swappable Rear Spoiler Styles (lip, gt, swan, endurance)
  const spoilers: Record<SpoilerStyleId, THREE.Group> = {
    lip: new THREE.Group(),
    gt: new THREE.Group(),
    swan: new THREE.Group(),
    endurance: new THREE.Group(),
  };

  // Street Lip spoiler (low subtle ducktail)
  const lipWing = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.08, 0.24), paintMat);
  lipWing.position.set(0, 0.94, 2.12);
  lipWing.rotation.x = 0.28;
  lipWing.castShadow = true;
  const lipTrim = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.035, 0.08), assets.carbonMat);
  lipTrim.position.set(0, 0.99, 2.2);
  spoilers.lip.add(lipWing, lipTrim);

  // Classic GT Wing
  const gtWing = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.065, 0.4), assets.carbonMat);
  gtWing.position.set(0, 1.26, 1.98);
  gtWing.rotation.x = 0.14;
  gtWing.castShadow = true;
  spoilers.gt.add(gtWing);
  for (const s of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.48), paintMat);
    end.position.set(s * 1.07, 1.25, 1.98);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.4, 0.2), assets.chromeMat);
    strut.position.set(s * 0.56, 1.06, 1.94);
    spoilers.gt.add(end, strut);
  }

  // Dual Swan-Neck hypercar wing
  const swanWing = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.065, 0.46), assets.carbonMat);
  swanWing.position.set(0, 1.3, 2.06);
  swanWing.rotation.x = 0.18;
  swanWing.castShadow = true;
  spoilers.swan.add(swanWing);
  for (const s of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.28, 0.52), paintMat);
    end.position.set(s * 1.12, 1.28, 2.06);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.46, 0.2), assets.carbonMat);
    strut.position.set(s * 0.46, 1.12, 1.95);
    strut.rotation.x = -0.18;
    spoilers.swan.add(end, strut);
  }

  // Massive Endurance Aero Wing
  const endWing = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.08, 0.54), assets.carbonMat);
  endWing.position.set(0, 1.4, 2.02);
  endWing.rotation.x = 0.16;
  endWing.castShadow = true;
  const endUpper = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.045, 0.26), assets.carbonMat);
  endUpper.position.set(0, 1.5, 2.16);
  endUpper.rotation.x = 0.24;
  spoilers.endurance.add(endWing, endUpper);
  for (const s of [-1, 1]) {
    const end = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.38, 0.6), accentMat);
    end.position.set(s * 1.19, 1.38, 2.04);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.54, 0.26), assets.chromeMat);
    strut.position.set(s * 0.62, 1.15, 1.96);
    spoilers.endurance.add(end, strut);
  }

  for (const key of Object.keys(spoilers) as SpoilerStyleId[]) {
    spoilers[key].visible = key === spec.defaultSpoiler;
    bodyTilt.add(spoilers[key]);
  }

  // 7. Twin Glowing LED Headlight Housings (DRL blade + twin projector lenses) & light beams
  const lensGeo = new THREE.SphereGeometry(0.055, 8, 8);
  for (const s of [-1, 1]) {
    const hlGroup = new THREE.Group();
    hlGroup.position.set(s * 0.68, 0.56, -2.26);
    hlGroup.rotation.y = s * -0.2;

    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.125, 0.14), assets.trimMat);
    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.028, 0.16), assets.drlMat);
    drl.position.set(0, 0.044, -0.01);

    const lensOuter = new THREE.Mesh(lensGeo, assets.headMat);
    lensOuter.position.set(s * 0.11, -0.01, -0.06);
    lensOuter.scale.set(1.25, 0.85, 0.55);

    const lensInner = new THREE.Mesh(lensGeo, assets.headMat);
    lensInner.position.set(s * -0.09, -0.01, -0.06);
    lensInner.scale.set(1.1, 0.85, 0.55);

    hlGroup.add(bezel, drl, lensOuter, lensInner);
    bodyTilt.add(hlGroup);
  }

  const beamGeo = new THREE.PlaneGeometry(2.15, 10.6);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    map: textures.headlightCone,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (const s of [-1, 1]) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(s * 0.72, 0.032, -7.35);
    group.add(beam);
  }

  // 8. Realistic Full-Width LED Taillight + Central Brake Light Strip
  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 0.1), taillightMaterial);
  tailBar.position.set(0, 0.74, 2.29);
  bodyTilt.add(tailBar);

  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.12), taillightMaterial);
    cheek.position.set(s * 0.78, 0.72, 2.28);
    bodyTilt.add(cheek);
  }

  // High-mount third brake strip + low center F1 fog brake light
  const thirdBrake = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.045, 0.08), brakeStripMaterial);
  thirdBrake.position.set(0, 0.94, 1.88);
  const f1Brake = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.08), brakeStripMaterial);
  f1Brake.position.set(0, 0.34, 2.34);
  bodyTilt.add(thirdBrake, f1Brake);

  // Rear license plate
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.18, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xe6eaf0, roughness: 0.45, metalness: 0.2 }),
  );
  plate.position.set(0, 0.54, 2.3);
  bodyTilt.add(plate);

  // 9. Twin Chrome Exhausts + Dual-Exhaust Blue Core / Orange Outer Nitro Flames
  const pipeGeo = new THREE.CylinderGeometry(0.088, 0.098, 0.28, 12);
  pipeGeo.rotateX(Math.PI / 2);
  const outerFlameGeo = new THREE.ConeGeometry(0.18, 1.95, 10, 1, true);
  outerFlameGeo.rotateX(Math.PI / 2);
  outerFlameGeo.translate(0, 0, 0.96);
  const innerFlameGeo = new THREE.ConeGeometry(0.1, 1.15, 8, 1, true);
  innerFlameGeo.rotateX(Math.PI / 2);
  innerFlameGeo.translate(0, 0, 0.56);

  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: 0xff7014,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: 0x30dcff,
    transparent: true,
    opacity: 0.98,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const nitroFlames: THREE.Mesh[] = [];
  for (const ex of [-0.42, 0.42]) {
    const pipe = new THREE.Mesh(pipeGeo, assets.chromeMat);
    pipe.position.set(ex, 0.3, 2.3);
    bodyTilt.add(pipe);

    const fOut = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    fOut.position.set(ex, 0.3, 2.41);
    fOut.visible = false;
    bodyTilt.add(fOut);
    nitroFlames.push(fOut);

    const fIn = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    fIn.position.set(ex, 0.3, 2.4);
    fIn.visible = false;
    bodyTilt.add(fIn);
    nitroFlames.push(fIn);
  }

  // 10. Four Alloy Wheels with Steerable Front Pivots, 3D Brake Rotors & Red Calipers
  const playerRimMat = assets.rimMat.clone();
  const wheels: THREE.Mesh[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const rotorGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 14);
  rotorGeo.rotateZ(Math.PI / 2);
  const caliperGeo = new THREE.BoxGeometry(0.11, 0.18, 0.13);
  const wheelPositions = [
    { x: -1.0, z: -1.36, front: true },
    { x: 1.0, z: -1.36, front: true },
    { x: -1.04, z: 1.32, front: false },
    { x: 1.04, z: 1.32, front: false },
  ];

  for (const wp of wheelPositions) {
    const sideSign = wp.x < 0 ? -1 : 1;
    const w = new THREE.Mesh(assets.wheelGeoMid, [assets.tireMat, playerRimMat, playerRimMat]);
    w.castShadow = true;

    const rotor = new THREE.Mesh(rotorGeo, assets.rotorMat);
    const caliper = new THREE.Mesh(caliperGeo, assets.caliperMat);
    caliper.position.set(sideSign * 0.105, 0.06, wp.front ? 0.12 : -0.12);

    if (wp.front) {
      const pivot = new THREE.Group();
      pivot.position.set(wp.x, 0.36, wp.z);
      pivot.add(w, rotor, caliper);
      bodyTilt.add(pivot);
      frontWheelPivots.push(pivot);
    } else {
      w.position.set(wp.x, 0.36, wp.z);
      rotor.position.set(wp.x, 0.36, wp.z);
      caliper.position.set(wp.x + sideSign * 0.105, 0.42, wp.z - 0.12);
      bodyTilt.add(w, rotor, caliper);
    }
    wheels.push(w);
  }

  const rig: PlayerCarRig = {
    style: spec.id,
    group,
    bodyTilt,
    paintMaterial: paintMat,
    accentMaterial: accentMat,
    taillightMaterial,
    brakeStripMaterial,
    frontWheelPivots,
    wheels,
    nitroFlames,
    underGlow,
    underGlowBaseColor: spec.accentHex,
    setPaintColor: (hex: number) => {
      paintMat.color.setHex(hex);
      // Adjust roughness/clearcoat slightly so Midnight Black looks glossy obsidian and White gleams cleanly
      if (hex === 0x1a1e28) {
        paintMat.metalness = 0.78;
        paintMat.roughness = 0.18;
      } else if (hex === 0xedf1f7) {
        paintMat.metalness = 0.35;
        paintMat.roughness = 0.18;
      } else {
        paintMat.metalness = 0.86;
        paintMat.roughness = 0.2;
      }
    },
    setGlowColor: (hex: number) => {
      rig.underGlowBaseColor = hex;
      (underGlow.material as THREE.MeshBasicMaterial).color.setHex(hex);
      accentMat.color.setHex(hex);
      accentMat.emissive.setHex(hex);
    },
    setRimStyle: (id: RimStyleId) => {
      if (id === 'goldmesh') {
        playerRimMat.map = textures.rimGoldMesh;
        playerRimMat.metalness = 0.92;
        playerRimMat.roughness = 0.22;
      } else if (id === 'stealth') {
        playerRimMat.map = textures.rimStealth;
        playerRimMat.metalness = 0.65;
        playerRimMat.roughness = 0.36;
      } else if (id === 'aero') {
        playerRimMat.map = textures.rimAero;
        playerRimMat.metalness = 0.88;
        playerRimMat.roughness = 0.18;
      } else {
        playerRimMat.map = textures.wheelRim;
        playerRimMat.metalness = 0.88;
        playerRimMat.roughness = 0.2;
      }
      playerRimMat.needsUpdate = true;
    },
    setSpoilerStyle: (id: SpoilerStyleId) => {
      for (const key of Object.keys(spoilers) as SpoilerStyleId[]) {
        spoilers[key].visible = key === id;
      }
    },
  };
  return rig;
}

const TRAFFIC_PALETTES: Record<TrafficKind, number[]> = {
  sedan: [0x1c2838, 0x3b4f69, 0x7e1d29, 0x164c6b, 0x2a5443, 0x525d6b],
  suv: [0x1e242e, 0x364454, 0x28473c, 0x543e31, 0x1e3859],
  sports: [0xe06b14, 0xe8b51a, 0x146fd1, 0x20a178, 0xc81e3b],
  van: [0x1f2a3d, 0x384b66, 0x243b4d, 0x4b3f52],
  truck: [0x263242, 0x1e3a52, 0x3d2e28, 0x3a424d],
};

// Helper to extrude sleek sloped glass greenhouses & curved cabs along the X axis
function makeSlopedExtrude(
  points: Array<[number, number]>,
  depth: number,
  bevelSize = 0.04,
  bevelThickness = 0.05,
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.center();
  geo.rotateY(Math.PI / 2);
  return geo;
}

const sharedDiscGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.05, 12);
sharedDiscGeo.rotateZ(Math.PI / 2);
const sharedCaliperGeo = new THREE.BoxGeometry(0.08, 0.14, 0.11);

export function createTrafficCar(
  kind: TrafficKind,
  textures: ProceduralTextureSet,
  colorIndex: number,
): TrafficCarRig {
  const assets = getSharedAssets(textures);
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const palette = TRAFFIC_PALETTES[kind];
  const colorHex = palette[colorIndex % palette.length];
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    metalness: kind === 'van' || kind === 'truck' ? 0.38 : 0.72,
    roughness: kind === 'van' || kind === 'truck' ? 0.4 : 0.2,
    clearcoat: kind === 'van' || kind === 'truck' ? 0.35 : 1.0,
    clearcoatRoughness: kind === 'van' || kind === 'truck' ? 0.16 : 0.09,
    reflectivity: kind === 'van' || kind === 'truck' ? 0.58 : 1.0,
    envMapIntensity: kind === 'sports' ? 1.9 : 1.55,
  });

  let halfW = 0.96;
  let halfL = 2.22;
  let height = 1.44;

  if (kind === 'sedan') {
    halfW = 0.95;
    halfL = 2.2;
    height = 1.42;

    const shape = new THREE.Shape();
    shape.moveTo(-2.14, 0.26);
    shape.quadraticCurveTo(-2.26, 0.58, -2.08, 0.82);
    shape.lineTo(-1.42, 0.92);
    shape.quadraticCurveTo(-0.88, 1.38, -0.32, 1.42);
    shape.lineTo(0.46, 1.4);
    shape.quadraticCurveTo(0.98, 1.0, 1.36, 0.88);
    shape.quadraticCurveTo(2.04, 0.82, 2.2, 0.54);
    shape.lineTo(2.14, 0.26);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.72,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.06,
      bevelThickness: 0.09,
    });
    geo.center();
    geo.rotateY(Math.PI / 2);
    const body = new THREE.Mesh(geo, bodyMat);
    body.position.set(0, 0.84, 0);
    body.castShadow = true;
    group.add(body);

    // Sleek sloped beveled glass greenhouse (no boxy window block)
    const glassGeo = makeSlopedExtrude(
      [
        [-1.18, 0.92],
        [-0.58, 1.36],
        [0.42, 1.36],
        [1.12, 0.92],
      ],
      1.6,
      0.03,
      0.04,
    );
    const glass = new THREE.Mesh(glassGeo, assets.glassMat);
    glass.position.set(0, 1.15, 0.02);

    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.24, 0.1), assets.grilleMat);
    frontGrille.position.set(0, 0.46, -2.18);
    const frontLip = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.055, 0.16), assets.carbonMat);
    frontLip.position.set(0, 0.28, -2.18);
    const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.035, 0.06), assets.chromeMat);
    chromeBar.position.set(0, 0.59, -2.19);
    const rearDiff = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.14, 0.12), assets.trimMat);
    rearDiff.position.set(0, 0.3, 2.16);
    const rearStrip = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.055, 0.08), assets.tailMat);
    rearStrip.position.set(0, 0.78, 2.18);
    group.add(glass, frontGrille, frontLip, chromeBar, rearDiff, rearStrip);

    for (const s of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.085, 0.14), bodyMat);
      mirror.position.set(s * 0.98, 0.94, -0.58);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.09), assets.tailMat);
      tl.position.set(s * 0.62, 0.78, 2.18);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.09, 0.08), assets.headMat);
      hl.position.set(s * 0.64, 0.66, -2.18);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.032, 0.07), assets.drlMat);
      drl.position.set(s * 0.64, 0.72, -2.19);
      const wF = makeWheel(assets.wheelGeoSmall, assets, false);
      wF.position.set(s * 0.92, 0.34, -1.32);
      const wR = makeWheel(assets.wheelGeoSmall, assets, false);
      wR.position.set(s * 0.92, 0.34, 1.32);
      const dF = new THREE.Mesh(sharedDiscGeo, assets.rotorMat);
      dF.position.set(s * 0.92, 0.34, -1.32);
      const dR = new THREE.Mesh(sharedDiscGeo, assets.rotorMat);
      dR.position.set(s * 0.92, 0.34, 1.32);
      const cF = new THREE.Mesh(sharedCaliperGeo, assets.caliperMat);
      cF.position.set(s * 0.98, 0.39, -1.22);
      const cR = new THREE.Mesh(sharedCaliperGeo, assets.caliperMat);
      cR.position.set(s * 0.98, 0.39, 1.22);
      group.add(mirror, tl, hl, drl, wF, wR, dF, dR, cF, cR);
      wheels.push(wF, wR);
    }
  } else if (kind === 'sports') {
    halfW = 0.98;
    halfL = 2.14;
    height = 1.24;

    const shape = new THREE.Shape();
    shape.moveTo(-2.14, 0.22);
    shape.quadraticCurveTo(-2.26, 0.52, -2.04, 0.76);
    shape.lineTo(-1.38, 0.84);
    shape.quadraticCurveTo(-0.82, 1.18, -0.32, 1.2);
    shape.lineTo(0.28, 1.16);
    shape.quadraticCurveTo(0.86, 0.84, 1.38, 0.72);
    shape.quadraticCurveTo(2.04, 0.64, 2.2, 0.4);
    shape.lineTo(2.12, 0.2);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.78,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.07,
      bevelThickness: 0.09,
    });
    geo.center();
    geo.rotateY(Math.PI / 2);
    const body = new THREE.Mesh(geo, bodyMat);
    body.position.set(0, 0.72, 0);
    body.castShadow = true;
    group.add(body);

    // Swept teardrop fastback glass canopy
    const glassGeo = makeSlopedExtrude(
      [
        [-1.08, 0.82],
        [-0.48, 1.18],
        [0.34, 1.16],
        [1.16, 0.8],
      ],
      1.58,
      0.03,
      0.04,
    );
    const glass = new THREE.Mesh(glassGeo, assets.glassMat);
    glass.position.set(0, 0.98, 0.08);
    group.add(glass);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.055, 0.28), assets.carbonMat);
    wing.position.set(0, 1.0, 1.92);
    const wingPostL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.2), assets.carbonMat);
    wingPostL.position.set(-0.56, 0.86, 1.92);
    const wingPostR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.24, 0.2), assets.carbonMat);
    wingPostR.position.set(0.56, 0.86, 1.92);
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.075, 0.09), assets.tailMat);
    tailBar.position.set(0, 0.68, 2.16);
    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 0.1), assets.grilleMat);
    frontGrille.position.set(0, 0.36, -2.18);
    const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.055, 0.22), assets.carbonMat);
    frontSplitter.position.set(0, 0.22, -2.2);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.2, 0.18), assets.carbonMat);
    diffuser.position.set(0, 0.28, 2.14);
    group.add(wing, wingPostL, wingPostR, tailBar, frontGrille, frontSplitter, diffuser);

    for (const s of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.075, 0.14), bodyMat);
      mirror.position.set(s * 1.0, 0.84, -0.52);
      const sideVent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.22, 0.56), assets.carbonMat);
      sideVent.position.set(s * 0.99, 0.54, 0.28);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.08), assets.headMat);
      hl.position.set(s * 0.66, 0.55, -2.16);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.028, 0.07), assets.drlMat);
      drl.position.set(s * 0.66, 0.61, -2.17);
      const wF = makeWheel(assets.wheelGeoSmall, assets, false);
      wF.position.set(s * 0.96, 0.34, -1.28);
      const wR = makeWheel(assets.wheelGeoSmall, assets, false);
      wR.position.set(s * 0.96, 0.34, 1.28);
      const dF = new THREE.Mesh(sharedDiscGeo, assets.rotorMat);
      dF.position.set(s * 0.96, 0.34, -1.28);
      const dR = new THREE.Mesh(sharedDiscGeo, assets.rotorMat);
      dR.position.set(s * 0.96, 0.34, 1.28);
      const cF = new THREE.Mesh(sharedCaliperGeo, assets.caliperMat);
      cF.position.set(s * 1.01, 0.39, -1.18);
      const cR = new THREE.Mesh(sharedCaliperGeo, assets.caliperMat);
      cR.position.set(s * 1.01, 0.39, 1.18);
      group.add(mirror, sideVent, hl, drl, wF, wR, dF, dR, cF, cR);
      wheels.push(wF, wR);
    }
  } else if (kind === 'suv') {
    halfW = 1.04;
    halfL = 2.38;
    height = 1.86;

    const shape = new THREE.Shape();
    shape.moveTo(-2.34, 0.36);
    shape.lineTo(-2.36, 1.12);
    shape.quadraticCurveTo(-2.22, 1.78, -1.82, 1.84);
    shape.lineTo(0.46, 1.82);
    shape.quadraticCurveTo(0.95, 1.48, 1.3, 1.14);
    shape.quadraticCurveTo(2.14, 1.08, 2.34, 0.82);
    shape.lineTo(2.34, 0.36);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.88,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.07,
      bevelThickness: 0.09,
    });
    geo.center();
    geo.rotateY(Math.PI / 2);
    const body = new THREE.Mesh(geo, bodyMat);
    body.position.set(0, 1.1, 0);
    body.castShadow = true;
    group.add(body);

    // Sloped wraparound SUV glass greenhouse
    const glassGeo = makeSlopedExtrude(
      [
        [-1.32, 1.16],
        [-0.78, 1.76],
        [1.48, 1.76],
        [1.76, 1.16],
      ],
      1.78,
      0.03,
      0.04,
    );
    const glass = new THREE.Mesh(glassGeo, assets.glassMat);
    glass.position.set(0, 1.44, 0.28);

    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.38, 0.1), assets.grilleMat);
    frontGrille.position.set(0, 0.72, -2.38);
    const chromeTrim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.045, 0.07), assets.chromeMat);
    chromeTrim.position.set(0, 0.9, -2.39);
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.07, 0.08), assets.tailMat);
    tailBar.position.set(0, 1.02, 2.39);
    const rearSkid = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 0.12), assets.trimMat);
    rearSkid.position.set(0, 0.42, 2.36);
    group.add(glass, frontGrille, chromeTrim, tailBar, rearSkid);

    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 2.25), assets.chromeMat);
      rail.position.set(s * 0.78, 1.9, 0.38);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.16), bodyMat);
      mirror.position.set(s * 1.08, 1.18, -0.78);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.16, 0.09), assets.tailMat);
      tl.position.set(s * 0.74, 1.0, 2.39);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.08), assets.headMat);
      hl.position.set(s * 0.72, 0.86, -2.38);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.07), assets.drlMat);
      drl.position.set(s * 0.72, 0.94, -2.39);
      const wF = makeWheel(assets.wheelGeoLarge, assets, false);
      wF.position.set(s * 0.98, 0.41, -1.42);
      const wR = makeWheel(assets.wheelGeoLarge, assets, false);
      wR.position.set(s * 0.98, 0.41, 1.42);
      const dF = new THREE.Mesh(sharedDiscGeo, assets.rotorMat);
      dF.position.set(s * 0.98, 0.41, -1.42);
      const dR = new THREE.Mesh(sharedDiscGeo, assets.rotorMat);
      dR.position.set(s * 0.98, 0.41, 1.42);
      group.add(rail, mirror, tl, hl, drl, wF, wR, dF, dR);
      wheels.push(wF, wR);
    }
  } else if (kind === 'van') {
    halfW = 1.06;
    halfL = 2.6;
    height = 2.24;

    const shape = new THREE.Shape();
    shape.moveTo(-2.54, 0.36);
    shape.lineTo(-2.54, 2.04);
    shape.quadraticCurveTo(-2.45, 2.24, -2.14, 2.24);
    shape.lineTo(1.12, 2.24);
    shape.quadraticCurveTo(1.66, 2.18, 2.08, 1.48);
    shape.quadraticCurveTo(2.48, 1.24, 2.56, 0.84);
    shape.lineTo(2.54, 0.36);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 1.94,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.06,
      bevelThickness: 0.08,
    });
    geo.center();
    geo.rotateY(Math.PI / 2);
    const body = new THREE.Mesh(geo, bodyMat);
    body.position.set(0, 1.3, 0);
    body.castShadow = true;
    group.add(body);

    // Sleek sloped windshield + side cab glass band
    const glassGeo = makeSlopedExtrude(
      [
        [-1.98, 1.32],
        [-1.56, 2.02],
        [-0.7, 2.02],
        [-0.7, 1.32],
      ],
      1.86,
      0.02,
      0.03,
    );
    const windshield = new THREE.Mesh(glassGeo, assets.glassMat);
    windshield.position.set(0, 1.66, -1.56);
    group.add(windshield);

    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.54, 0.06), assets.trimMat);
    seam.position.set(0, 1.26, 2.56);
    const frontGrille = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.32, 0.1), assets.grilleMat);
    frontGrille.position.set(0, 0.64, -2.58);
    const chromeBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.04, 0.07), assets.chromeMat);
    chromeBar.position.set(0, 0.8, -2.59);
    const tailStrip = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 0.07), assets.tailMat);
    tailStrip.position.set(0, 2.1, 2.56);
    group.add(seam, frontGrille, chromeBar, tailStrip);

    for (const s of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.12), assets.trimMat);
      mirror.position.set(s * 1.1, 1.42, -1.65);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.08), assets.tailMat);
      tl.position.set(s * 0.92, 1.06, 2.58);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.08), assets.headMat);
      hl.position.set(s * 0.74, 0.78, -2.58);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.07), assets.drlMat);
      drl.position.set(s * 0.74, 0.88, -2.59);
      const wF = makeWheel(assets.wheelGeoLarge, assets, false);
      wF.position.set(s * 0.98, 0.41, -1.58);
      const wR = makeWheel(assets.wheelGeoLarge, assets, false);
      wR.position.set(s * 0.98, 0.41, 1.58);
      group.add(mirror, tl, drl, hl, wF, wR);
      wheels.push(wF, wR);
    }
  } else {
    halfW = 1.24;
    halfL = 3.68;
    height = 3.05;

    const cargoMat = new THREE.MeshStandardMaterial({
      color: 0x3b4656,
      metalness: 0.62,
      roughness: 0.34,
      envMapIntensity: 1.35,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.42, 2.28, 5.42), cargoMat);
    box.position.set(0, 1.92, 0.9);
    box.castShadow = true;
    group.add(box);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.24, 5.36), assets.chromeMat);
    stripe.position.set(0, 1.98, 0.9);
    const lowerStripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.14, 5.36), bodyMat);
    lowerStripe.position.set(0, 1.72, 0.9);
    const chromeFrame = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.08, 5.44), assets.chromeMat);
    chromeFrame.position.set(0, 0.82, 0.9);
    group.add(stripe, lowerStripe, chromeFrame);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.36, 7.0), assets.trimMat);
    chassis.position.set(0, 0.62, 0);
    group.add(chassis);

    // Sculpted aerodynamic beveled truck cab (replaces blocky box cab)
    const cabGeo = makeSlopedExtrude(
      [
        [-3.62, 0.56],
        [-3.68, 1.26],
        [-3.42, 2.38],
        [-2.74, 2.86],
        [-1.92, 2.86],
        [-1.92, 0.56],
      ],
      2.12,
      0.06,
      0.08,
    );
    const cab = new THREE.Mesh(cabGeo, bodyMat);
    cab.position.set(0, 1.72, -2.72);
    cab.castShadow = true;
    group.add(cab);

    // Sleek wraparound sloped windshield + side cab windows
    const glassGeo = makeSlopedExtrude(
      [
        [-3.52, 1.54],
        [-3.34, 2.2],
        [-2.2, 2.2],
        [-2.2, 1.54],
      ],
      2.14,
      0.02,
      0.04,
    );
    const windshield = new THREE.Mesh(glassGeo, assets.glassMat);
    windshield.position.set(0, 1.92, -2.86);
    group.add(windshield);

    // Chrome front grille & sculpted front bumper
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.58, 0.1), assets.grilleMat);
    grille.position.set(0, 1.04, -3.66);
    const grilleBar1 = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.055, 0.09), assets.chromeMat);
    grilleBar1.position.set(0, 1.18, -3.68);
    const grilleBar2 = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.055, 0.09), assets.chromeMat);
    grilleBar2.position.set(0, 0.96, -3.68);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.34, 0.24), assets.trimMat);
    bumper.position.set(0, 0.62, -3.62);
    const rearBar = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.12, 0.12), assets.trimMat);
    rearBar.position.set(0, 0.66, 3.62);
    group.add(grille, grilleBar1, grilleBar2, bumper, rearBar);

    for (const s of [-1, 1]) {
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.14), assets.trimMat);
      mirror.position.set(s * 1.24, 1.84, -3.15);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.16, 0.09), assets.tailMat);
      tl.position.set(s * 0.84, 0.72, 3.66);
      const topMarker = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.08), assets.tailMat);
      topMarker.position.set(s * 1.0, 2.94, 3.64);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.18, 0.09), assets.headMat);
      hl.position.set(s * 0.84, 0.88, -3.65);
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.035, 0.07), assets.drlMat);
      drl.position.set(s * 0.84, 1.0, -3.66);

      const wF = makeWheel(assets.wheelGeoTruck, assets, false);
      wF.position.set(s * 1.06, 0.47, -2.56);
      const wM = makeWheel(assets.wheelGeoTruck, assets, false);
      wM.position.set(s * 1.06, 0.47, 1.5);
      const wR = makeWheel(assets.wheelGeoTruck, assets, false);
      wR.position.set(s * 1.06, 0.47, 2.66);
      group.add(mirror, tl, topMarker, hl, drl, wF, wM, wR);
      wheels.push(wF, wM, wR);
    }
  }

  group.add(makeContactShadow(halfW * 2.55, halfL * 2.38, assets.shadowMat));

  return { kind, group, wheels, halfW, halfL, height };
}

export function createCoinMesh(textures: ProceduralTextureSet): THREE.Group {
  const coinGroup = new THREE.Group();

  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xf6be24,
    emissive: 0x6b3e00,
    emissiveIntensity: 0.45,
    metalness: 0.94,
    roughness: 0.16,
  });
  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.coinFace,
    emissive: 0x805104,
    emissiveIntensity: 0.38,
    metalness: 0.9,
    roughness: 0.18,
  });

  const discGeo = new THREE.CylinderGeometry(0.56, 0.56, 0.14, 20);
  discGeo.rotateX(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, [edgeMat, faceMat, faceMat]);
  coinGroup.add(disc);

  const haloGeo = new THREE.RingGeometry(0.58, 0.67, 20);
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffe47a,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  coinGroup.add(new THREE.Mesh(haloGeo, haloMat));

  return coinGroup;
}
