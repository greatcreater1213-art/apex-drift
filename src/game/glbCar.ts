import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PlayerCarRig } from './models';
import type { ProceduralTextureSet } from './textures';
import type { CarBodyStyle } from './types';

export const CAR_GLB_URLS: Record<CarBodyStyle, string> = {
  apex: './car1.glb', // Mid-Engine Supercar
  vortex: './car2.glb', // Sixties Sports Coupe
  solaris: './car3.glb', // Electric Hypercar
  phantom: './car4.glb', // Ducktail Coupe
};

export const SUPERCAR_GLB_URL = CAR_GLB_URLS.apex;

const EXCLUDED_PAINT_RE =
  /glass|window|windshield|windscreen|tire|tyre|rubber|wheel|rim|brake|disc|rotor|caliper|carbon|roof|seat|interior|cockpit|steering|dash|console|grille|grill|vent|intake|mesh|exhaust|pipe|tailpipe|muffler|light|lamp|head|tail|indicator|blink|chrome|mirror|plate|badge|logo|emblem|chassis|underbody|under|floor|engine|frame|trim|plastic|matte|black|dark|alcantara|leather|carpet|speaker|screen|signal|fog|drl|wiper|antenna|bolt|nut|screw|spoke|hub|axle|suspension|spring/i;

const LIKELY_PAINT_RE =
  /paint|carpaint|car_paint|body|exterior|shell|coat|fender|door|hood|bumper|panel|bonnet|trunk|quarter|spoiler|wing|ducktail|yellow/i;

function isStrongBodyColor(color: THREE.Color): boolean {
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  return hsl.s >= 0.28 && hsl.l >= 0.14 && hsl.l <= 0.88;
}

function makePaintMaterial(src: THREE.Material): THREE.MeshPhysicalMaterial {
  const std = src as THREE.MeshStandardMaterial;
  return new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: std.color ? std.color.clone() : new THREE.Color(0xf5c418),
    map: std.map ?? null,
    normalMap: std.normalMap ?? null,
    roughnessMap: std.roughnessMap ?? null,
    metalnessMap: std.metalnessMap ?? null,
    metalness: 0.7,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    reflectivity: 1.0,
    envMapIntensity: 1.85,
  });
}

function wrapInAxisAlignedPivot(
  target: THREE.Object3D,
  carRoot: THREE.Group,
  addSteerPivot: boolean,
): { spinNode: THREE.Group; steerPivot?: THREE.Group } {
  carRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(target);
  const worldCenter = new THREE.Vector3();
  box.getCenter(worldCenter);

  // Convert target center into carRoot's local space (carRoot is axis-aligned at origin here)
  const localCenter = carRoot.worldToLocal(worldCenter.clone());

  const spinNode = new THREE.Group();
  spinNode.name = `${target.name}_SpinPivot`;

  let steerPivot: THREE.Group | undefined;
  if (addSteerPivot) {
    steerPivot = new THREE.Group();
    steerPivot.name = `${target.name}_SteerPivot`;
    steerPivot.position.copy(localCenter);
    steerPivot.add(spinNode);
    carRoot.add(steerPivot);
  } else {
    spinNode.position.copy(localCenter);
    carRoot.add(spinNode);
  }

  // Safely reparent target keeping exact world transform (works regardless of Blender parent hierarchy)
  spinNode.attach(target);
  return { spinNode, steerPivot };
}

function deduplicateByCenter(nodes: THREE.Object3D[], minSpacing = 0.28): THREE.Object3D[] {
  const picked: THREE.Object3D[] = [];
  const centers: THREE.Vector3[] = [];
  const box = new THREE.Box3();
  const c = new THREE.Vector3();

  for (const node of nodes) {
    box.setFromObject(node);
    if (box.isEmpty()) continue;
    box.getCenter(c);
    const tooClose = centers.some((prev) => prev.distanceTo(c) < minSpacing);
    if (!tooClose) {
      picked.push(node);
      centers.push(c.clone());
    }
    if (picked.length >= 4) break;
  }
  return picked;
}

function collectWheelCandidates(modelRoot: THREE.Object3D): THREE.Object3D[] {
  modelRoot.updateMatrixWorld(true);
  const primary: THREE.Object3D[] = [];
  const isWheelName = (name: string) =>
    /wheel/i.test(name) && !/steering|arch|well|house|housing|fender|cover/i.test(name);

  // Gather highest-level wheel nodes so rims/tires/calipers inside a Wheel group move together
  const walk = (node: THREE.Object3D, insideWheel: boolean) => {
    const matched = !insideWheel && isWheelName(node.name);
    if (matched) {
      primary.push(node);
      return;
    }
    for (const child of node.children) {
      walk(child, insideWheel || matched);
    }
  };
  walk(modelRoot, false);

  const uniquePrimary = deduplicateByCenter(primary);
  if (uniquePrimary.length >= 4) return uniquePrimary;

  // Secondary fallback: match tire/tyre/rim/corner groups if fewer than 4 Wheel objects found
  const fallback: THREE.Object3D[] = [...uniquePrimary];
  modelRoot.traverse((obj) => {
    if (
      /^(fl|fr|rl|rr)|(_fl|_fr|_rl|_rr)|tire|tyre|\brim\b|rim_/i.test(obj.name) &&
      !/steering|arch|well|caliper|trim|primary|frame|body|brake/i.test(obj.name) &&
      !fallback.includes(obj) &&
      !obj.parent?.name.match(/wheel/i)
    ) {
      if ((obj as THREE.Mesh).isMesh || obj.children.length > 0) {
        fallback.push(obj);
      }
    }
  });
  return deduplicateByCenter(fallback);
}

function averageNodeZ(nodes: THREE.Object3D[]): number | null {
  if (nodes.length === 0) return null;
  const box = new THREE.Box3();
  const c = new THREE.Vector3();
  let sum = 0;
  let count = 0;
  for (const n of nodes) {
    box.setFromObject(n);
    if (box.isEmpty()) continue;
    box.getCenter(c);
    sum += c.z;
    count += 1;
  }
  return count > 0 ? sum / count : null;
}

export interface LoadedGlbCarResult {
  rig: PlayerCarRig;
  factoryPaintHex: number;
}

export function loadGlbCar(
  carId: CarBodyStyle,
  url: string,
  textures: ProceduralTextureSet,
  initialPaintHex: number,
  initialGlowHex: number,
  applyInitialPaint: boolean,
  onLoaded: (result: LoadedGlbCarResult) => void,
  onError?: (err: unknown) => void,
): () => void {
  let cancelled = false;
  const loader = new GLTFLoader();
  loader.setCrossOrigin('anonymous');

  loader.load(
    url,
    (gltf) => {
      if (cancelled) return;

      try {
        const raw = gltf.scene;
        raw.updateMatrixWorld(true);

        // 1. Measure raw bounding box & align longest horizontal axis to Z
        const rawBox = new THREE.Box3().setFromObject(raw);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);

        const oriented = new THREE.Group();
        oriented.add(raw);
        if (rawSize.x > rawSize.z) {
          oriented.rotation.y = Math.PI / 2;
        }
        oriented.updateMatrixWorld(true);

        // Locate steering wheel & lights early to ensure nose faces -Z down the highway
        let steeringWheelNode: THREE.Object3D | null = null;
        const headLightNodes: THREE.Object3D[] = [];
        const tailLightNodes: THREE.Object3D[] = [];

        oriented.traverse((obj) => {
          if (!steeringWheelNode && /steering.*wheel|steering_wheel|steeringwheel/i.test(obj.name)) {
            steeringWheelNode = obj;
          }
          if ((obj as THREE.Mesh).isMesh) {
            const mat = (obj as THREE.Mesh).material;
            const matName = Array.isArray(mat) ? mat.map((m) => m.name).join(' ') : mat?.name ?? '';
            const fullName = `${obj.name} ${matName}`;
            if (/head.*light|headlight|drl/i.test(fullName)) headLightNodes.push(obj);
            if (/tail.*light|brake.*light|taillight|brakelight/i.test(fullName)) {
              tailLightNodes.push(obj);
            }
          }
        });

        const orientedBox = new THREE.Box3().setFromObject(oriented);
        const orientedCenter = new THREE.Vector3();
        orientedBox.getCenter(orientedCenter);

        let needsFlip = false;
        if (steeringWheelNode) {
          const swWorld = new THREE.Vector3();
          new THREE.Box3().setFromObject(steeringWheelNode).getCenter(swWorld);
          // In Apex Drift, front nose points along -Z. If steering wheel is in +Z half, flip 180 deg.
          if (swWorld.z > orientedCenter.z) needsFlip = true;
        } else {
          const hlZ = averageNodeZ(headLightNodes);
          const tlZ = averageNodeZ(tailLightNodes);
          if (hlZ !== null && tlZ !== null) {
            if (hlZ > tlZ) needsFlip = true;
          } else if (hlZ !== null) {
            if (hlZ > orientedCenter.z) needsFlip = true;
          } else if (tlZ !== null) {
            if (tlZ < orientedCenter.z) needsFlip = true;
          }
        }

        if (needsFlip) {
          oriented.rotation.y += Math.PI;
          oriented.updateMatrixWorld(true);
        }

        // 2. Uniform auto-scale so car fits lane width (3.6m) & consistent highway length (~4.65m)
        const alignedBox = new THREE.Box3().setFromObject(oriented);
        const alignedSize = new THREE.Vector3();
        alignedBox.getSize(alignedSize);

        const safeLen = Math.max(0.001, alignedSize.z);
        const safeWid = Math.max(0.001, alignedSize.x);
        const scale = Math.min(4.65 / safeLen, 2.08 / safeWid);
        oriented.scale.setScalar(scale);
        oriented.updateMatrixWorld(true);

        // 3. Center X/Z at 0 and ground bottom cleanly at y = 0
        const scaledBox = new THREE.Box3().setFromObject(oriented);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        oriented.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
        oriented.updateMatrixWorld(true);

        const group = new THREE.Group();
        const bodyTilt = new THREE.Group();
        group.add(bodyTilt);

        const carNormalized = new THREE.Group();
        carNormalized.add(oriented);
        bodyTilt.add(carNormalized);
        carNormalized.updateMatrixWorld(true);

        // 4. Two-pass material inspection:
        //    Pass A measures every non-excluded material's surface area and flags paint candidates.
        //    Pass B cleanly clones/upgrades materials so shared paint mats stay unified across meshes.
        const meshList: THREE.Mesh[] = [];
        carNormalized.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            meshList.push(mesh);
          }
        });

        const matArea = new Map<THREE.Material, number>();
        const namedCandidates = new Set<THREE.Material>();
        const colorCandidates = new Set<THREE.Material>();
        const excludedMats = new Set<THREE.Material>();

        const tmpBox = new THREE.Box3();
        const tmpSize = new THREE.Vector3();

        for (const mesh of meshList) {
          tmpBox.setFromObject(mesh);
          tmpBox.getSize(tmpSize);
          const area = tmpSize.x * tmpSize.y + tmpSize.y * tmpSize.z + tmpSize.x * tmpSize.z;

          const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const orig of origMats) {
            if (!orig) continue;
            const mName = `${mesh.name} ${orig.name}`;
            const std = orig as THREE.MeshStandardMaterial;

            if (EXCLUDED_PAINT_RE.test(mName)) {
              excludedMats.add(orig);
              continue;
            }
            matArea.set(orig, (matArea.get(orig) ?? 0) + area);

            if (LIKELY_PAINT_RE.test(mName)) {
              namedCandidates.add(orig);
            }
            if (std.color && isStrongBodyColor(std.color)) {
              colorCandidates.add(orig);
            }
          }
        }

        // Choose which original materials represent the main body paint
        const paintSourceMats = new Set<THREE.Material>();
        if (namedCandidates.size > 0) {
          namedCandidates.forEach((m) => {
            if (!excludedMats.has(m)) paintSourceMats.add(m);
          });
        }
        if (paintSourceMats.size === 0 && colorCandidates.size > 0) {
          // Pick the dominant saturated exterior color material(s)
          let maxColorArea = 0;
          colorCandidates.forEach((m) => {
            if (!excludedMats.has(m)) {
              const a = matArea.get(m) ?? 0;
              if (a > maxColorArea) maxColorArea = a;
            }
          });
          colorCandidates.forEach((m) => {
            if (!excludedMats.has(m) && (matArea.get(m) ?? 0) >= maxColorArea * 0.25) {
              paintSourceMats.add(m);
            }
          });
        }
        if (paintSourceMats.size === 0) {
          // Ultimate fallback: largest non-excluded exterior material by mesh area
          let bestMat: THREE.Material | null = null;
          let bestArea = -1;
          matArea.forEach((area, m) => {
            if (!excludedMats.has(m) && area > bestArea) {
              bestArea = area;
              bestMat = m;
            }
          });
          if (bestMat) paintSourceMats.add(bestMat);
        }

        const clonedMap = new Map<THREE.Material, THREE.Material>();
        const bodyPaintMaterials: THREE.MeshPhysicalMaterial[] = [];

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
        const accentMaterial = new THREE.MeshStandardMaterial({
          color: initialGlowHex,
          emissive: initialGlowHex,
          emissiveIntensity: 1.2,
          metalness: 0.65,
          roughness: 0.25,
        });

        for (const mesh of meshList) {
          const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const nextMats = origMats.map((orig) => {
            if (!orig) return orig;
            const cached = clonedMap.get(orig);
            if (cached) return cached;

            const mName = `${mesh.name} ${orig.name}`;
            const std = orig as THREE.MeshStandardMaterial;

            // Body paint upgrade (recolorable via Garage Paint buttons)
            if (paintSourceMats.has(orig)) {
              const pMat = makePaintMaterial(orig);
              clonedMap.set(orig, pMat);
              bodyPaintMaterials.push(pMat);
              return pMat;
            }

            // Glass: dark glossy reflective
            if (/glass|window|windshield|windscreen/i.test(mName)) {
              const glass = new THREE.MeshPhysicalMaterial({
                name: orig.name,
                color: 0x0b1626,
                metalness: 0.3,
                roughness: 0.04,
                clearcoat: 1.0,
                clearcoatRoughness: 0.04,
                reflectivity: 1.0,
                envMapIntensity: 2.0,
                transparent: std.transparent || (std.opacity !== undefined && std.opacity < 0.98),
                opacity: std.opacity !== undefined && std.opacity < 0.95 ? std.opacity : 0.88,
              });
              clonedMap.set(orig, glass);
              return glass;
            }

            // Carbon roof / carbon trim
            if (/carbon|roof/i.test(mName)) {
              const carbon = std.clone();
              if ((carbon as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial) {
                const cp = carbon as THREE.MeshPhysicalMaterial;
                cp.clearcoat = 0.65;
                cp.clearcoatRoughness = 0.16;
                cp.envMapIntensity = 1.4;
              } else {
                carbon.roughness = 0.34;
                carbon.metalness = 0.45;
              }
              clonedMap.set(orig, carbon);
              return carbon;
            }

            // Tires: dark grippy rubber
            if (/tire|tyre|rubber/i.test(mName)) {
              const tire = std.clone();
              tire.roughness = 0.88;
              tire.metalness = 0.06;
              clonedMap.set(orig, tire);
              return tire;
            }

            // Taillights / brakelights
            if (/tail.*light|brake.*light|taillight|brakelight/i.test(mName)) {
              const tl = std.clone();
              tl.color.setHex(0xff2233);
              tl.emissive.setHex(0xff1122);
              tl.emissiveIntensity = 2.6;
              tl.toneMapped = false;
              clonedMap.set(orig, tl);
              return tl;
            }

            // Headlights / DRL
            if (/head.*light|headlight|drl/i.test(mName)) {
              const hl = std.clone();
              hl.color.setHex(0xffffff);
              hl.emissive.setHex(0xfff4d6);
              hl.emissiveIntensity = 3.0;
              hl.toneMapped = false;
              clonedMap.set(orig, hl);
              return hl;
            }

            const clone = orig.clone();
            clonedMap.set(orig, clone);
            return clone;
          });

          mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
        }

        const primaryPaintMat =
          bodyPaintMaterials[0] ??
          new THREE.MeshPhysicalMaterial({
            color: initialPaintHex,
            metalness: 0.7,
            roughness: 0.22,
            clearcoat: 1.0,
            clearcoatRoughness: 0.1,
          });

        const factoryPaintHex = primaryPaintMat.color.getHex();

        // 5. Detect & wrap 4 Wheel objects so they spin cleanly around X and front pair steers around Y
        const wheelNodes = collectWheelCandidates(carNormalized);
        const wheels: THREE.Object3D[] = [];
        const frontWheelPivots: THREE.Group[] = [];
        let wheelRadiusSum = 0;
        let wheelRadiusCount = 0;

        for (const wn of wheelNodes) {
          const wBox = new THREE.Box3().setFromObject(wn);
          const wCenter = new THREE.Vector3();
          const wSize = new THREE.Vector3();
          wBox.getCenter(wCenter);
          wBox.getSize(wSize);
          const r = THREE.MathUtils.clamp(wSize.y * 0.5, 0.22, 0.5);
          wheelRadiusSum += r;
          wheelRadiusCount += 1;

          const isFront = wCenter.z < 0;
          const { spinNode, steerPivot } = wrapInAxisAlignedPivot(wn, carNormalized, isFront);
          wheels.push(spinNode);
          if (steerPivot) frontWheelPivots.push(steerPivot);
        }
        const wheelRadius = wheelRadiusCount > 0 ? wheelRadiusSum / wheelRadiusCount : 0.34;

        // 6. Wrap Steering_Wheel in a centered pivot and determine its local column axis
        let steeringPivot: THREE.Object3D | null = null;
        let steeringAxis = new THREE.Vector3(0, 0, 1);
        let steeringBaseQuat = new THREE.Quaternion();
        if (steeringWheelNode) {
          const swObj = steeringWheelNode as THREE.Object3D;
          const swBox = new THREE.Box3().setFromObject(swObj);
          const swSize = new THREE.Vector3();
          swBox.getSize(swSize);
          if (swSize.y < swSize.z && swSize.y < swSize.x) {
            steeringAxis = new THREE.Vector3(0, 1, 0);
          } else {
            steeringAxis = new THREE.Vector3(0, 0, 1);
          }
          const { spinNode } = wrapInAxisAlignedPivot(swObj, carNormalized, false);
          steeringPivot = spinNode;
          steeringBaseQuat = spinNode.quaternion.clone();
        }

        // 7. Recompute final bounds for contact shadow, underglow, headlight cones & nitro flames
        carNormalized.updateMatrixWorld(true);
        const finalBox = new THREE.Box3().setFromObject(carNormalized);
        const finalSize = new THREE.Vector3();
        finalBox.getSize(finalSize);

        // Ground contact shadow
        const shadowGeo = new THREE.PlaneGeometry(finalSize.x * 1.42, finalSize.z * 1.24);
        shadowGeo.rotateX(-Math.PI / 2);
        const shadowMesh = new THREE.Mesh(
          shadowGeo,
          new THREE.MeshBasicMaterial({
            map: textures.contactShadow,
            transparent: true,
            opacity: 0.72,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
          }),
        );
        shadowMesh.position.set(0, 0.024, 0);
        group.add(shadowMesh);

        // Neon underglow panel
        const glowGeo = new THREE.PlaneGeometry(finalSize.x * 1.32, finalSize.z * 1.18);
        glowGeo.rotateX(-Math.PI / 2);
        const underGlow = new THREE.Mesh(
          glowGeo,
          new THREE.MeshBasicMaterial({
            color: initialGlowHex,
            map: textures.underglow,
            transparent: true,
            opacity: 0.36,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        );
        underGlow.position.set(0, 0.036, 0);
        group.add(underGlow);

        // Twin LED Headlight ground light cones projected forward along -Z
        const beamGeo = new THREE.PlaneGeometry(2.1, 10.6);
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
          beam.position.set(s * (finalSize.x * 0.34), 0.032, finalBox.min.z - 5.1);
          group.add(beam);
        }

        // Dual-exhaust orange outer / blue inner Nitro flames aligned to rear bumper (+Z)
        const outerFlameGeo = new THREE.ConeGeometry(0.18, 1.95, 10, 1, true);
        outerFlameGeo.rotateX(Math.PI / 2);
        outerFlameGeo.translate(0, 0, 0.96);
        const innerFlameGeo = new THREE.ConeGeometry(0.1, 1.15, 8, 1, true);
        innerFlameGeo.rotateX(Math.PI / 2);
        innerFlameGeo.translate(0, 0, 0.56);

        const outerFlameMat = new THREE.MeshBasicMaterial({
          color: 0xff7014,
          transparent: true,
          opacity: 0.9,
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
        const rearZ = finalBox.max.z - 0.02;
        const exhaustY = Math.max(0.24, finalSize.y * 0.24);
        for (const ex of [-0.32, 0.32]) {
          const fOut = new THREE.Mesh(outerFlameGeo, outerFlameMat);
          fOut.position.set(ex, exhaustY, rearZ);
          fOut.visible = false;
          bodyTilt.add(fOut);
          nitroFlames.push(fOut);

          const fIn = new THREE.Mesh(innerFlameGeo, innerFlameMat);
          fIn.position.set(ex, exhaustY, rearZ - 0.01);
          fIn.visible = false;
          bodyTilt.add(fIn);
          nitroFlames.push(fIn);
        }

        const rig: PlayerCarRig = {
          style: carId,
          group,
          bodyTilt,
          paintMaterial: primaryPaintMat,
          accentMaterial,
          taillightMaterial,
          brakeStripMaterial,
          frontWheelPivots,
          wheels,
          nitroFlames,
          underGlow,
          underGlowBaseColor: initialGlowHex,
          wheelRadius,
          steeringWheel: steeringPivot,
          steeringAxis,
          steeringBaseQuat,
          isGlb: true,
          setPaintColor: (hex: number) => {
            for (const mat of bodyPaintMaterials) {
              mat.color.setHex(hex);
              if (hex === 0x1a1e28) {
                mat.metalness = 0.72;
                mat.roughness = 0.18;
              } else if (hex === 0xedf1f7) {
                mat.metalness = 0.35;
                mat.roughness = 0.18;
              } else {
                mat.metalness = 0.7;
                mat.roughness = 0.22;
              }
              mat.clearcoat = 1.0;
              mat.clearcoatRoughness = 0.1;
              mat.needsUpdate = true;
            }
          },
          setGlowColor: (hex: number) => {
            rig.underGlowBaseColor = hex;
            (underGlow.material as THREE.MeshBasicMaterial).color.setHex(hex);
            accentMaterial.color.setHex(hex);
            accentMaterial.emissive.setHex(hex);
          },
          setRimStyle: () => {
            // Preserve authentic .glb alloy wheels
          },
          setSpoilerStyle: () => {
            // Preserve authentic .glb bodywork & wing
          },
        };

        // Keep each .glb car's authentic factory paint until the user picks a custom color in Garage
        if (applyInitialPaint) {
          rig.setPaintColor(initialPaintHex);
        }
        rig.setGlowColor(initialGlowHex);

        onLoaded({ rig, factoryPaintHex });
      } catch (err) {
        onError?.(err);
      }
    },
    undefined,
    (err) => {
      if (!cancelled) onError?.(err);
    },
  );

  return () => {
    cancelled = true;
  };
}
