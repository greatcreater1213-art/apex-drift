import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AudioEngine } from './audio';
import { createCockpitRig, type CockpitRig } from './cockpit';
import { CAR_GLB_URLS, loadGlbCar } from './glbCar';
import {
  createCoinMesh,
  createPlayerCar,
  createTrafficCar,
  disposeSharedCarAssets,
  type PlayerCarRig,
  type TrafficCarRig,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  CAREER_STAGES,
  GARAGE_CARS,
  GLOW_OPTIONS,
  PAINT_OPTIONS,
  RIM_OPTIONS,
  SPOILER_OPTIONS,
  TRACK_THEMES,
  UPGRADE_COSTS,
  type CameraMode,
  type CarBodyStyle,
  type CareerStage,
  type ControlSensitivity,
  type GameMode,
  type GamePhase,
  type GameSnapshot,
  type GarageCarSpec,
  type GlowId,
  type HudToast,
  type PaintId,
  type RimStyleId,
  type SpoilerStyleId,
  type TrackThemeId,
  type TrafficKind,
  type UpgradeLevels,
} from './types';

const BEST_SCORE_KEY = 'apex-drift-best-score';
const COINS_KEY = 'apex-drift-total-coins';
const UNLOCKED_KEY = 'apex-drift-unlocked-cars';
const EQUIPPED_KEY = 'apex-drift-equipped-car';
const UNLOCKED_PAINTS_KEY = 'apex-drift-unlocked-paints';
const EQUIPPED_PAINT_KEY = 'apex-drift-equipped-paint';
const UNLOCKED_GLOWS_KEY = 'apex-drift-unlocked-glows';
const EQUIPPED_GLOW_KEY = 'apex-drift-equipped-glow';
const UNLOCKED_RIMS_KEY = 'apex-drift-unlocked-rims';
const EQUIPPED_RIM_KEY = 'apex-drift-equipped-rim';
const UNLOCKED_SPOILERS_KEY = 'apex-drift-unlocked-spoilers';
const EQUIPPED_SPOILER_KEY = 'apex-drift-equipped-spoiler';
const UPGRADES_KEY = 'apex-drift-upgrades';
const COMPLETED_STAGES_KEY = 'apex-drift-completed-stages';
const CUSTOM_PAINT_KEY = 'apex-drift-custom-paint';
const TRACK_THEME_KEY = 'apex-drift-track-theme';
const SENSITIVITY_KEY = 'apex-drift-sensitivity';

const LANE_WIDTH = 3.6;
const LANE_CENTERS = [-LANE_WIDTH, 0, LANE_WIDTH];
const ROAD_WIDTH = 14.4;
const ROAD_LENGTH = 340;
const ROAD_MAX_X = 5.42;
const PLAYER_Z = 0;

const SPAWN_Z = -195;
const DESPAWN_Z = 28;
const LAMP_SPACING = 28;
const LAMP_COUNT = 11;
const POST_SPACING = 7;
const POST_COUNT = 38;
const TREE_COUNT = 24;
const GANTRY_COUNT = 2;
const GANTRY_SPACING = 175;
const SPEED_LINE_COUNT = 42;
const COIN_POOL_SIZE = 28;
const SPARK_POOL_SIZE = 72;
const SMOKE_POOL_SIZE = 44;
const SKID_POOL_SIZE = 76;
const AUTO_BIOME_INTERVAL_M = 900;
const BIOME_ORDER: TrackThemeId[] = ['route66', 'valley', 'alpine', 'neon'];

interface PooledTraffic {
  active: boolean;
  kind: TrafficKind;
  rig: TrafficCarRig;
  lane: number;
  x: number;
  z: number;
  speedRatio: number;
  nearMissed: boolean;
  overtaken: boolean;
}

interface PooledCoin {
  active: boolean;
  mesh: THREE.Group;
  x: number;
  z: number;
  phase: number;
}

interface PooledSpark {
  active: boolean;
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
  spin: number;
}

interface PooledSmoke {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale0: number;
}

interface PooledSkid {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  z: number;
  life: number;
  maxLife: number;
}

interface RoadsideProp {
  group: THREE.Group;
  z: number;
}

interface TreeSlot extends RoadsideProp {
  cactus: THREE.Group;
  valleyTree: THREE.Group;
  alpinePine: THREE.Group;
  neonProp: THREE.Group;
}

interface SpeedLine {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  speedMult: number;
}

const _tmpColor = new THREE.Color();

export class RacingEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private onWebGLUnavailable?: () => void;
  private onInitialReady?: () => void;
  private initialReadyFired = false;
  private initialReadyTimer = 0;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private textures!: ProceduralTextureSet;
  private audio = new AudioEngine();
  private isSoftwareGl = false;

  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;
  private studioGroup!: THREE.Group;
  private highwayGroup!: THREE.Group;
  private skyMesh!: THREE.Mesh;
  private skyMat!: THREE.MeshBasicMaterial;
  private sunDisc!: THREE.Mesh;
  private sunGlow!: THREE.Mesh;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private canyonGroup!: THREE.Group;
  private valleyGroup!: THREE.Group;
  private alpineGroup!: THREE.Group;
  private neonPlazaGroup!: THREE.Group;
  private skylineGroup!: THREE.Group;
  private bridgeGroup!: THREE.Group;
  private bridgePylons: RoadsideProp[] = [];
  private bridgeSteelMat!: THREE.MeshStandardMaterial;
  private bridgeCableMat!: THREE.MeshBasicMaterial;
  private bridgeGlowStripMat!: THREE.MeshBasicMaterial;
  private roadMat!: THREE.MeshStandardMaterial;
  private terrainMat!: THREE.MeshStandardMaterial;
  private vergeMat!: THREE.MeshStandardMaterial;
  private sidewalkMat!: THREE.MeshStandardMaterial;
  private curbMat!: THREE.MeshStandardMaterial;
  private cockpit!: CockpitRig;
  private hillMat!: THREE.MeshBasicMaterial;
  private hillFarMat!: THREE.MeshBasicMaterial;
  private hazeMat!: THREE.MeshBasicMaterial;
  private skylineMat!: THREE.MeshBasicMaterial;
  private beaconMat!: THREE.MeshBasicMaterial;
  private gantryNeonMat!: THREE.MeshBasicMaterial;
  private lampLedMat!: THREE.MeshStandardMaterial;
  private lampPoolMat!: THREE.MeshBasicMaterial;
  private signPanelMat!: THREE.MeshStandardMaterial;
  private playerCars: Map<CarBodyStyle, PlayerCarRig> = new Map();
  private activeCarRig!: PlayerCarRig;
  private glbCarRigs: Map<CarBodyStyle, PlayerCarRig> = new Map();
  private glbFactoryPaintHex: Map<CarBodyStyle, number> = new Map();
  private cancelGlbLoads: Array<() => void> = [];
  private hasUserSelectedPaint = false;
  private tmpSteerQuat = new THREE.Quaternion();

  // Pre-allocated object pools (zero allocations during gameplay)
  private trafficPool: PooledTraffic[] = [];
  private coinPool: PooledCoin[] = [];
  private sparkPool: PooledSpark[] = [];
  private smokePool: PooledSmoke[] = [];
  private skidPool: PooledSkid[] = [];
  private sparkCursor = 0;
  private smokeCursor = 0;
  private skidCursor = 0;
  private skidSpawnTimer = 0;

  private lamps: RoadsideProp[] = [];
  private posts: RoadsideProp[] = [];
  private trees: TreeSlot[] = [];
  private canyonCliffs: RoadsideProp[] = [];
  private valleyHills: RoadsideProp[] = [];
  private alpinePeaks: RoadsideProp[] = [];
  private gantries: RoadsideProp[] = [];
  private speedLines: SpeedLine[] = [];
  private sunOffsetX = 24;
  private sunOffsetY = 22;
  private sunOffsetZ = -26;

  private sparkMatGold!: THREE.MeshBasicMaterial;
  private sparkMatSpark!: THREE.MeshBasicMaterial;
  private sparkMatCyan!: THREE.MeshBasicMaterial;
  private sparkMatDebris!: THREE.MeshStandardMaterial;

  // Game progression, Career & Refit Garage state
  private phase: GamePhase = 'intro';
  private introTimer = 0;
  private introRevPlayed = false;
  private launchTimer = 0;
  private readonly INTRO_DURATION = 2.5;
  private readonly LAUNCH_DURATION = 1.05;
  private mode: GameMode = 'endless';
  private cameraMode: CameraMode = 'chase';
  private cameraBlend = 0; // 0 = chase, 1 = cockpit
  private sensitivity: ControlSensitivity = 'normal';
  private trackTheme: TrackThemeId = 'route66';
  private raceBiome: TrackThemeId = 'route66';
  private lastAutoBiomeIdx = 0;
  private activeStageId = 1;
  private completedStageIds: number[] = [];
  private overtakes = 0;
  private score = 0;
  private bestScore = 0;
  private isNewBest = false;
  private runCoins = 0;
  private totalCoins = 0;
  private unlockedCarIds: CarBodyStyle[] = ['apex'];
  private equippedCarId: CarBodyStyle = 'apex';
  private previewCarId: CarBodyStyle = 'apex';
  private unlockedPaintIds: PaintId[] = ['red'];
  private equippedPaintId: PaintId = 'red';
  private previewPaintId: PaintId = 'red';
  private unlockedGlowIds: GlowId[] = ['cyan'];
  private equippedGlowId: GlowId = 'cyan';
  private previewGlowId: GlowId = 'cyan';
  private unlockedRimIds: RimStyleId[] = ['sport'];
  private equippedRimId: RimStyleId = 'sport';
  private previewRimId: RimStyleId = 'sport';
  private unlockedSpoilerIds: SpoilerStyleId[] = ['lip', 'gt'];
  private equippedSpoilerId: SpoilerStyleId = 'gt';
  private previewSpoilerId: SpoilerStyleId = 'gt';
  private upgrades: UpgradeLevels = { speed: 0, nitro: 0, handling: 0 };
  private distanceM = 0;
  private level = 1;
  private nearMisses = 0;
  private combo = 0;
  private comboTimer = 0;

  private playerX = 0;
  private playerVX = 0;
  private targetLane = 1;
  private laneSnapActive = false;
  private steerAngle = 0;
  private bodyRoll = 0;
  private bodyPitch = 0;
  private carYaw = 0;
  private crashSpin = 0;
  private hitstopTimer = 0;
  private smokeSpawnTimer = 0;
  private nitroSparkTimer = 0;

  private speed = 30;
  private baseSpeed = 30;
  private nitro = 46;
  private nitroActive = false;
  private nitroRequested = false;

  private spawnTimer = 0.6;
  private coinTimer = 1.0;

  private camX = 0;
  private camY = 4.5;
  private camZ = 9.2;
  private camFov = 58;
  private camRoll = 0;
  private camShake = 0;
  private elapsed = 0;

  // Input state
  private leftHeld = false;
  private rightHeld = false;
  private holdLeftTime = 0;
  private holdRightTime = 0;
  private touchLeftHeld = false;
  private touchRightHeld = false;
  private touchNitroHeld = false;
  private keyNitroHeld = false;

  private toast: HudToast | null = null;
  private toastIdCounter = 1;
  private toastTimeout = 0;

  private frameId = 0;
  private lastTime = 0;
  private lastUiEmit = 0;
  private disposed = false;
  private contextLost = false;

  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundContextLost: (e: Event) => void;
  private boundContextRestored: (e: Event) => void;
  private boundVisibility: () => void;

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: GameSnapshot) => void,
    onWebGLUnavailable?: () => void,
    onInitialReady?: () => void,
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onWebGLUnavailable = onWebGLUnavailable;
    this.onInitialReady = onInitialReady;

    this.loadPersistence();

    this.boundResize = this.handleResize.bind(this);
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundContextLost = (e: Event) => {
      e.preventDefault();
      this.contextLost = true;
    };
    this.boundContextRestored = () => {
      this.contextLost = false;
    };
    this.boundVisibility = () => {
      if (document.hidden) {
        this.audio.updateEngine(0, false, false);
      }
      this.lastTime = performance.now();
    };

    if (!this.initThree()) {
      this.onWebGLUnavailable?.();
      return;
    }

    this.attachEvents();
    this.deactivatePools();
    this.applyCarAppearance(
      this.equippedCarId,
      this.equippedPaintId,
      this.equippedGlowId,
      this.equippedRimId,
      this.equippedSpoilerId,
    );
    this.setSceneEnvironmentMode('studio');
    this.emitSnapshot(true);

    this.lastTime = performance.now();
    this.tick();
  }

  private loadPersistence(): void {
    try {
      const savedBest = parseInt(localStorage.getItem(BEST_SCORE_KEY) || '0', 10);
      this.bestScore = Number.isFinite(savedBest) && savedBest > 0 ? savedBest : 0;

      const savedCoins = parseInt(localStorage.getItem(COINS_KEY) || '0', 10);
      this.totalCoins = Number.isFinite(savedCoins) && savedCoins > 0 ? savedCoins : 0;

      const rawUnlocked = localStorage.getItem(UNLOCKED_KEY);
      if (rawUnlocked) {
        const parsed = JSON.parse(rawUnlocked) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is CarBodyStyle =>
            GARAGE_CARS.some((c) => c.id === id),
          );
          if (valid.length > 0) {
            this.unlockedCarIds = valid.includes('apex') ? valid : ['apex', ...valid];
          }
        }
      }

      const savedEq = localStorage.getItem(EQUIPPED_KEY) as CarBodyStyle | null;
      if (savedEq && this.unlockedCarIds.includes(savedEq)) {
        this.equippedCarId = savedEq;
        this.previewCarId = savedEq;
      }

      const rawPaints = localStorage.getItem(UNLOCKED_PAINTS_KEY);
      if (rawPaints) {
        const parsed = JSON.parse(rawPaints) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is PaintId =>
            PAINT_OPTIONS.some((p) => p.id === id),
          );
          if (valid.length > 0) {
            this.unlockedPaintIds = valid.includes('red') ? valid : ['red', ...valid];
          }
        }
      }
      const savedPaint = localStorage.getItem(EQUIPPED_PAINT_KEY) as PaintId | null;
      const savedCustomPaint = localStorage.getItem(CUSTOM_PAINT_KEY);
      if (savedPaint && this.unlockedPaintIds.includes(savedPaint)) {
        this.equippedPaintId = savedPaint;
        this.previewPaintId = savedPaint;
        this.hasUserSelectedPaint =
          savedCustomPaint === '1' ? true : savedCustomPaint === '0' ? false : savedPaint !== 'red';
      }

      const rawGlows = localStorage.getItem(UNLOCKED_GLOWS_KEY);
      if (rawGlows) {
        const parsed = JSON.parse(rawGlows) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is GlowId =>
            GLOW_OPTIONS.some((g) => g.id === id),
          );
          if (valid.length > 0) {
            this.unlockedGlowIds = valid.includes('cyan') ? valid : ['cyan', ...valid];
          }
        }
      }
      const savedGlow = localStorage.getItem(EQUIPPED_GLOW_KEY) as GlowId | null;
      if (savedGlow && this.unlockedGlowIds.includes(savedGlow)) {
        this.equippedGlowId = savedGlow;
        this.previewGlowId = savedGlow;
      }

      const rawRims = localStorage.getItem(UNLOCKED_RIMS_KEY);
      if (rawRims) {
        const parsed = JSON.parse(rawRims) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is RimStyleId =>
            RIM_OPTIONS.some((r) => r.id === id),
          );
          if (valid.length > 0) {
            this.unlockedRimIds = valid.includes('sport') ? valid : ['sport', ...valid];
          }
        }
      }
      const savedRim = localStorage.getItem(EQUIPPED_RIM_KEY) as RimStyleId | null;
      if (savedRim && this.unlockedRimIds.includes(savedRim)) {
        this.equippedRimId = savedRim;
        this.previewRimId = savedRim;
      }

      const rawSpoilers = localStorage.getItem(UNLOCKED_SPOILERS_KEY);
      if (rawSpoilers) {
        const parsed = JSON.parse(rawSpoilers) as unknown;
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((id): id is SpoilerStyleId =>
            SPOILER_OPTIONS.some((s) => s.id === id),
          );
          if (valid.length > 0) {
            this.unlockedSpoilerIds = valid.includes('lip') ? valid : ['lip', ...valid];
          }
        }
      }
      const savedSpoiler = localStorage.getItem(EQUIPPED_SPOILER_KEY) as SpoilerStyleId | null;
      if (savedSpoiler && this.unlockedSpoilerIds.includes(savedSpoiler)) {
        this.equippedSpoilerId = savedSpoiler;
        this.previewSpoilerId = savedSpoiler;
      }

      const rawUpgrades = localStorage.getItem(UPGRADES_KEY);
      if (rawUpgrades) {
        const parsed = JSON.parse(rawUpgrades) as Partial<UpgradeLevels>;
        const clampLv = (v: unknown) =>
          typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(5, Math.floor(v))) : 0;
        this.upgrades = {
          speed: clampLv(parsed?.speed),
          nitro: clampLv(parsed?.nitro),
          handling: clampLv(parsed?.handling),
        };
      }

      const rawStages = localStorage.getItem(COMPLETED_STAGES_KEY);
      if (rawStages) {
        const parsed = JSON.parse(rawStages) as unknown;
        if (Array.isArray(parsed)) {
          this.completedStageIds = parsed.filter(
            (n): n is number => typeof n === 'number' && CAREER_STAGES.some((s) => s.id === n),
          );
        }
      }

      const savedTheme = localStorage.getItem(TRACK_THEME_KEY) as string | null;
      if (savedTheme === 'coastal') {
        this.trackTheme = 'valley';
      } else if (savedTheme && TRACK_THEMES.some((t) => t.id === savedTheme)) {
        this.trackTheme = savedTheme as TrackThemeId;
      }
      this.raceBiome = this.trackTheme;

      const savedSens = localStorage.getItem(SENSITIVITY_KEY) as ControlSensitivity | null;
      if (savedSens === 'low' || savedSens === 'normal' || savedSens === 'high') {
        this.sensitivity = savedSens;
      }
    } catch {
      // ignore storage errors
    }
  }

  private saveGarageState(): void {
    try {
      localStorage.setItem(COINS_KEY, String(this.totalCoins));
      localStorage.setItem(UNLOCKED_KEY, JSON.stringify(this.unlockedCarIds));
      localStorage.setItem(EQUIPPED_KEY, this.equippedCarId);
      localStorage.setItem(UNLOCKED_PAINTS_KEY, JSON.stringify(this.unlockedPaintIds));
      localStorage.setItem(EQUIPPED_PAINT_KEY, this.equippedPaintId);
      localStorage.setItem(CUSTOM_PAINT_KEY, this.hasUserSelectedPaint ? '1' : '0');
      localStorage.setItem(UNLOCKED_GLOWS_KEY, JSON.stringify(this.unlockedGlowIds));
      localStorage.setItem(EQUIPPED_GLOW_KEY, this.equippedGlowId);
      localStorage.setItem(UNLOCKED_RIMS_KEY, JSON.stringify(this.unlockedRimIds));
      localStorage.setItem(EQUIPPED_RIM_KEY, this.equippedRimId);
      localStorage.setItem(UNLOCKED_SPOILERS_KEY, JSON.stringify(this.unlockedSpoilerIds));
      localStorage.setItem(EQUIPPED_SPOILER_KEY, this.equippedSpoilerId);
      localStorage.setItem(UPGRADES_KEY, JSON.stringify(this.upgrades));
      localStorage.setItem(COMPLETED_STAGES_KEY, JSON.stringify(this.completedStageIds));
      localStorage.setItem(TRACK_THEME_KEY, this.trackTheme);
    } catch {
      // ignore storage errors
    }
  }

  private getCarSpec(id: CarBodyStyle): GarageCarSpec {
    return GARAGE_CARS.find((c) => c.id === id) ?? GARAGE_CARS[0];
  }

  private getActiveStage(): CareerStage {
    return CAREER_STAGES.find((s) => s.id === this.activeStageId) ?? CAREER_STAGES[0];
  }

  private getPaintHex(id: PaintId): number {
    return PAINT_OPTIONS.find((p) => p.id === id)?.hex ?? PAINT_OPTIONS[0].hex;
  }

  private getGlowHex(id: GlowId): number {
    return GLOW_OPTIONS.find((g) => g.id === id)?.hex ?? GLOW_OPTIONS[0].hex;
  }

  private detectSoftwareGl(): boolean {
    try {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initThree(): boolean {
    const testCanvas = document.createElement('canvas');
    const canWebGL = !!(testCanvas.getContext('webgl2') || testCanvas.getContext('webgl'));
    if (!canWebGL) return false;

    this.isSoftwareGl = this.detectSoftwareGl();

    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return false;
    }

    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.enabled = false;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.addEventListener('webglcontextlost', this.boundContextLost, false);
    canvas.addEventListener('webglcontextrestored', this.boundContextRestored, false);
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcfa07b);
    this.scene.fog = new THREE.FogExp2(0xcfa07b, 0.0035);

    // Studio PMREM reflections for crisp metallic clearcoat & alloy rims
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRenderTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(this.camFov, w / h, 0.12, 420);
    this.camera.position.set(0, 4.5, 9.2);
    this.scene.add(this.camera);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.cockpit = createCockpitRig(this.textures);
    this.cockpit.setAspectLayout(w / h);
    this.camera.add(this.cockpit.group);

    this.highwayGroup = new THREE.Group();
    this.studioGroup = new THREE.Group();
    this.scene.add(this.highwayGroup);
    this.scene.add(this.studioGroup);

    this.buildSkyAndHorizon();
    this.buildLighting();
    this.buildRoadAndEnvironment();
    this.buildGarageStudio();

        // Pre-build all 4 distinct Garage sports cars (kept hidden until needed as fallback)
    for (const spec of GARAGE_CARS) {
      const rig = createPlayerCar(this.textures, spec);
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.playerCars.set(spec.id, rig);
    }
    this.activeCarRig = this.playerCars.get(this.equippedCarId)!;

    // Load all 4 real 3D .glb garage cars before revealing the scene
    for (const spec of GARAGE_CARS) {
      const url = CAR_GLB_URLS[spec.id];
      const cancel = loadGlbCar(
        spec.id,
        url,
        this.textures,
        this.getPaintHex(this.equippedPaintId),
        this.getGlowHex(this.equippedGlowId),
        this.hasUserSelectedPaint,
        ({ rig: glbRig, factoryPaintHex }) => {
          if (this.disposed) return;
          this.glbCarRigs.set(spec.id, glbRig);
          this.glbFactoryPaintHex.set(spec.id, factoryPaintHex);
          glbRig.group.visible = false;
          this.scene.add(glbRig.group);

          const shownCarId = this.phase === 'garage' ? this.previewCarId : this.equippedCarId;
          if (spec.id === shownCarId) {
            const prev = this.activeCarRig;
            glbRig.group.position.copy(prev.group.position);
            glbRig.group.rotation.copy(prev.group.rotation);
            glbRig.bodyTilt.rotation.copy(prev.bodyTilt.rotation);
            if (this.phase === 'garage') {
              this.applyCurrentPreview();
            } else {
              this.applyCarAppearance(
                this.equippedCarId,
                this.equippedPaintId,
                this.equippedGlowId,
                this.equippedRimId,
                this.equippedSpoilerId,
              );
            }
          }
          if (spec.id === this.equippedCarId) {
            this.notifyInitialReady();
          }
        },
        () => {
          // Reveal procedural fallback car only if .glb network load fails
          if (spec.id === this.equippedCarId) {
            const fallback = this.playerCars.get(spec.id);
            if (fallback) fallback.group.visible = true;
            this.notifyInitialReady();
          }
        },
      );
      this.cancelGlbLoads.push(cancel);
    }

    // Build pre-allocated object pools
    this.buildTrafficPool();
    this.buildCoinPool();
    this.buildParticlePools();
    this.buildSpeedLines();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Safety fallback so a slow/offline external .glb host never stalls the splash screen
    this.initialReadyTimer = window.setTimeout(() => {
      this.notifyInitialReady();
    }, 8000);

    return true;
  }

  private buildSkyAndHorizon(): void {
    const skyGeo = new THREE.SphereGeometry(280, 22, 16);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.textures.skyRoute66,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.highwayGroup.add(this.skyMesh);

    // Soft atmospheric horizon glow (actual sun/moon lives seamlessly inside the sky dome gradient)
    this.sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.sunDisc.visible = false;
    this.highwayGroup.add(this.sunDisc);

    this.sunGlow = new THREE.Mesh(
      new THREE.CircleGeometry(82, 28),
      new THREE.MeshBasicMaterial({
        map: this.textures.lampGlowPool,
        color: 0xffb45c,
        fog: false,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.sunGlow.position.set(42, 28, -250);
    this.highwayGroup.add(this.sunGlow);

    // Two layered jagged multi-peak mountain ridges spanning the horizon (no simple cones)
    this.hillFarMat = new THREE.MeshBasicMaterial({ color: 0x6f4f47, fog: true });
    this.hillMat = new THREE.MeshBasicMaterial({ color: 0x8a5b42, fog: true });

    const makeRidge = (points: Array<[number, number]>, z: number, mat: THREE.Material) => {
      const shape = new THREE.Shape();
      shape.moveTo(points[0][0], -12);
      for (const [x, y] of points) shape.lineTo(x, y);
      shape.lineTo(points[points.length - 1][0], -12);
      shape.closePath();
      const geo = new THREE.ShapeGeometry(shape);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = z;
      this.highwayGroup.add(mesh);
    };

    makeRidge(
      [
        [-280, 12], [-235, 38], [-192, 22], [-152, 54], [-110, 32], [-68, 62],
        [-28, 28], [16, 48], [58, 30], [102, 58], [148, 36], [198, 66], [248, 26], [285, 16],
      ],
      -242,
      this.hillFarMat,
    );

    makeRidge(
      [
        [-260, 6], [-214, 28], [-174, 16], [-136, 40], [-96, 18], [-58, 34],
        [-20, 12], [24, 26], [66, 14], [110, 38], [154, 22], [194, 42], [238, 18], [268, 8],
      ],
      -224,
      this.hillMat,
    );

    // Volumetric-style atmospheric mist band hugging the distant valley floor
    this.hazeMat = new THREE.MeshBasicMaterial({
      map: this.textures.horizonHaze,
      color: 0xffd7a8,
      transparent: true,
      opacity: 0.34,
      fog: false,
      depthWrite: false,
    });
    const hazePlane = new THREE.Mesh(new THREE.PlaneGeometry(520, 38), this.hazeMat);
    hazePlane.position.set(0, 11, -214);
    this.highwayGroup.add(hazePlane);

    // Distant city skyline silhouettes ONLY shown on Neon Night horizon
    this.skylineGroup = new THREE.Group();
    this.skylineMat = new THREE.MeshBasicMaterial({
      color: 0x14193d,
      fog: true,
    });
    const skylineSpec = [
      { x: -120, w: 12, h: 24 },
      { x: -102, w: 9, h: 34 },
      { x: -86, w: 14, h: 19 },
      { x: -68, w: 10, h: 38 },
      { x: -50, w: 13, h: 26 },
      { x: -34, w: 8, h: 31 },
      { x: -18, w: 11, h: 22 },
      { x: 22, w: 10, h: 20 },
      { x: 38, w: 12, h: 35 },
      { x: 56, w: 9, h: 27 },
      { x: 74, w: 14, h: 42 },
      { x: 94, w: 11, h: 24 },
      { x: 114, w: 13, h: 33 },
    ];
    for (const tw of skylineSpec) {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(tw.w, tw.h, 8), this.skylineMat);
      tower.position.set(tw.x, tw.h * 0.5 - 1, -206);
      this.skylineGroup.add(tower);
    }
    this.skylineGroup.visible = false;
    this.highwayGroup.add(this.skylineGroup);
  }

  private buildLighting(): void {
    this.hemiLight = new THREE.HemisphereLight(0x8bb6ed, 0x6f5544, 0.96);
    this.hemiLight.position.set(0, 60, 0);
    this.scene.add(this.hemiLight);

    // Optimized 1024x1024 directional shadow map for butter-smooth mobile 60 FPS
    const sun = new THREE.DirectionalLight(0xffe0ad, 2.6);
    sun.position.set(22, 32, -20);
    sun.castShadow = false;
    sun.shadow.mapSize.width = 1024;
    sun.shadow.mapSize.height = 1024;
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 96;
    const d = 24;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    // Crisp cool rim backlight
    this.rimLight = new THREE.DirectionalLight(0x82b8ff, 0.85);
    this.rimLight.position.set(-20, 14, 24);
    this.scene.add(this.rimLight);
  }

  private buildGarageStudio(): void {
    // Dark polished epoxy showroom floor with concentric turntable rings
    const floorGeo = new THREE.CircleGeometry(36, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.studioFloor,
      metalness: 0.42,
      roughness: 0.24,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.006;
    floor.receiveShadow = true;
    this.studioGroup.add(floor);

    // Elevated brushed-metal turntable rim ring
    const ringGeo = new THREE.RingGeometry(3.45, 3.68, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.012;
    this.studioGroup.add(ring);

    // Seamless fully enclosed showroom dome (eliminates any grey gap above the car!)
    const domeGeo = new THREE.SphereGeometry(48, 36, 20);
    const domeMat = new THREE.MeshBasicMaterial({
      map: this.textures.studioDome,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(domeGeo, domeMat);
    dome.position.y = 2;
    this.studioGroup.add(dome);

    // Overhead softbox LED panel arches for crisp AAA showroom reflections
    const stripGeo = new THREE.PlaneGeometry(1.75, 14.0);
    stripGeo.rotateX(Math.PI / 2);
    const stripMat = new THREE.MeshBasicMaterial({
      color: 0xe6f2ff,
      transparent: true,
      opacity: 0.88,
    });
    for (const sx of [-4.6, 0, 4.6]) {
      const strip = new THREE.Mesh(stripGeo, stripMat);
      strip.position.set(sx, 7.2, -0.5);
      strip.scale.set(sx === 0 ? 1.25 : 0.85, 1, sx === 0 ? 1.15 : 0.92);
      this.studioGroup.add(strip);
    }

    // Architectural glowing rim arches framing the supercar silhouette
    const archMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const az of [-6.5, -13.0]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.06, 8, 48, Math.PI), archMat);
      arch.position.set(0, -0.2, az);
      this.studioGroup.add(arch);
    }

    const backStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(22, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.6 }),
    );
    backStrip.position.set(0, 2.0, -17.5);
    this.studioGroup.add(backStrip);

    // Subtle glowing floor horizon ring
    const horizonStrip = new THREE.Mesh(
      new THREE.TorusGeometry(19.5, 0.075, 6, 64),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.42 }),
    );
    horizonStrip.rotation.x = Math.PI / 2;
    horizonStrip.position.y = 0.08;
    this.studioGroup.add(horizonStrip);
  }

  private setSceneEnvironmentMode(mode: 'studio' | 'highway'): void {
    const isStudio = mode === 'studio';
    this.studioGroup.visible = isStudio;
    this.highwayGroup.visible = !isStudio;

    if (isStudio) {
      this.scene.background = new THREE.Color(0x0b101a);
      this.scene.fog = new THREE.FogExp2(0x0b101a, 0.022);
      this.hemiLight.color.setHex(0xcbe0ff);
      this.hemiLight.groundColor.setHex(0x1a2233);
      this.hemiLight.intensity = 1.05;
      this.sunLight.color.setHex(0xf4f8ff);
      this.sunLight.intensity = 2.4;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 1.35;
      this.renderer.toneMappingExposure = 1.18;
    } else {
      this.applyTrackTheme(this.trackTheme);
    }
  }

  private applyTrackTheme(theme: TrackThemeId): void {
    const isNeon = theme === 'neon';
    const isValley = theme === 'valley';
    const isAlpine = theme === 'alpine';
    const isRoute66 = !isNeon && !isValley && !isAlpine;

    // Toggle theme-specific outdoor landscapes & natural props (zero roadside apartment blocks!)
    this.canyonGroup.visible = isRoute66;
    this.valleyGroup.visible = isValley;
    this.alpineGroup.visible = isAlpine;
    this.neonPlazaGroup.visible = isNeon;
    this.skylineGroup.visible = isNeon;
    // Steel suspension bridges span periodically across ALL 4 tracks!
    this.bridgeGroup.visible = true;
    this.bridgeGlowStripMat.visible = isNeon;

    for (const slot of this.trees) {
      slot.cactus.visible = isRoute66;
      slot.valleyTree.visible = isValley;
      slot.alpinePine.visible = isAlpine;
      slot.neonProp.visible = isNeon;
    }

    if (isNeon) {
      this.skyMat.map = this.textures.skyNeon;
      this.scene.background = new THREE.Color(0x070b1f);
      this.scene.fog = new THREE.FogExp2(0x070b1f, 0.0052);
      this.hemiLight.color.setHex(0x6c8cff);
      this.hemiLight.groundColor.setHex(0x1b1130);
      this.hemiLight.intensity = 0.88;
      this.sunLight.color.setHex(0xc4d4ff);
      this.sunLight.intensity = 1.65;
      this.sunOffsetX = -22;
      this.sunOffsetY = 34;
      this.sunOffsetZ = -26;
      this.sunLight.position.set(this.sunOffsetX, this.sunOffsetY, this.sunOffsetZ);
      this.rimLight.color.setHex(0xe84dff);
      this.rimLight.intensity = 1.25;
      (this.sunGlow.material as THREE.MeshBasicMaterial).color.setHex(0x7aa2ff);
      (this.sunGlow.material as THREE.MeshBasicMaterial).opacity = 0.16;
      this.sunGlow.position.set(-36, 48, -246);
      this.hillMat.color.setHex(0x121633);
      this.hillFarMat.color.setHex(0x1e1947);
      this.hazeMat.color.setHex(0x6e46d9);
      this.hazeMat.opacity = 0.28;
      this.skylineMat.color.setHex(0x14193d);
      this.terrainMat.map = this.textures.cityPlaza;
      this.terrainMat.color.setHex(0x9fb2d8);
      this.terrainMat.roughness = 0.56;
      this.terrainMat.metalness = 0.26;
      this.vergeMat.map = this.textures.cityPlaza;
      this.vergeMat.color.setHex(0x889ec9);
      this.sidewalkMat.color.setHex(0x7c8aa3);
      this.curbMat.color.setHex(0x8d9cb8);
      this.roadMat.roughness = 0.42;
      this.roadMat.metalness = 0.38;
      this.roadMat.envMapIntensity = 2.1;
      this.bridgeSteelMat.color.setHex(0x3a465e);
      this.bridgeSteelMat.metalness = 0.85;
      this.bridgeSteelMat.roughness = 0.32;
      this.bridgeCableMat.color.setHex(0x70a5ff);
      this.bridgeCableMat.opacity = 0.72;
      this.beaconMat.color.setHex(0x22e4ff);
      this.gantryNeonMat.color.setHex(0x22e4ff);
      this.lampLedMat.emissive.setHex(0x5ae2ff);
      this.lampLedMat.emissiveIntensity = 3.8;
      this.lampPoolMat.color.setHex(0x3ad8ff);
      this.lampPoolMat.opacity = 0.56;
      this.signPanelMat.emissiveIntensity = 0.85;
      this.renderer.toneMappingExposure = 1.22;
    } else if (isValley) {
      // Lush Green Valley daylight expressway
      this.skyMat.map = this.textures.skyValley;
      this.scene.background = new THREE.Color(0x93ccf2);
      this.scene.fog = new THREE.FogExp2(0x9dd1f2, 0.0034);
      this.hemiLight.color.setHex(0xd4f0ff);
      this.hemiLight.groundColor.setHex(0x4c7838);
      this.hemiLight.intensity = 1.32;
      this.sunLight.color.setHex(0xfff9e6);
      this.sunLight.intensity = 3.0;
      this.sunOffsetX = 28;
      this.sunOffsetY = 44;
      this.sunOffsetZ = -22;
      this.sunLight.position.set(this.sunOffsetX, this.sunOffsetY, this.sunOffsetZ);
      this.rimLight.color.setHex(0xa8e0ff);
      this.rimLight.intensity = 0.88;
      (this.sunGlow.material as THREE.MeshBasicMaterial).color.setHex(0xfff6cf);
      (this.sunGlow.material as THREE.MeshBasicMaterial).opacity = 0.42;
      this.sunGlow.position.set(48, 54, -242);
      this.hillMat.color.setHex(0x3f7a3e);
      this.hillFarMat.color.setHex(0x5c967a);
      this.hazeMat.color.setHex(0xdff4ff);
      this.hazeMat.opacity = 0.24;
      this.terrainMat.map = this.textures.grassVerge;
      this.terrainMat.color.setHex(0xbfe0a2);
      this.terrainMat.roughness = 0.94;
      this.terrainMat.metalness = 0.02;
      this.vergeMat.map = this.textures.grassVerge;
      this.vergeMat.color.setHex(0xd6eba8);
      this.sidewalkMat.color.setHex(0xd8d8cf);
      this.curbMat.color.setHex(0xdfdfd6);
      this.roadMat.roughness = 0.66;
      this.roadMat.metalness = 0.2;
      this.roadMat.envMapIntensity = 1.48;
      this.bridgeSteelMat.color.setHex(0x6e7885);
      this.bridgeSteelMat.metalness = 0.72;
      this.bridgeSteelMat.roughness = 0.38;
      this.bridgeCableMat.color.setHex(0xd5dee8);
      this.bridgeCableMat.opacity = 0.62;
      this.beaconMat.color.setHex(0xffb834);
      this.gantryNeonMat.color.setHex(0xfff0aa);
      this.lampLedMat.emissive.setHex(0xfff6dc);
      this.lampLedMat.emissiveIntensity = 1.1;
      this.lampPoolMat.color.setHex(0xfff0c2);
      this.lampPoolMat.opacity = 0.08;
      this.signPanelMat.emissiveIntensity = 0.16;
      this.renderer.toneMappingExposure = 1.08;
    } else if (isAlpine) {
      // Crisp Alpine Snow mountain pass
      this.skyMat.map = this.textures.skyAlpine;
      this.scene.background = new THREE.Color(0xcfe4f5);
      this.scene.fog = new THREE.FogExp2(0xd8e8f5, 0.004);
      this.hemiLight.color.setHex(0xe8f4ff);
      this.hemiLight.groundColor.setHex(0x889cb0);
      this.hemiLight.intensity = 1.38;
      this.sunLight.color.setHex(0xf7fbff);
      this.sunLight.intensity = 2.85;
      this.sunOffsetX = -24;
      this.sunOffsetY = 38;
      this.sunOffsetZ = -24;
      this.sunLight.position.set(this.sunOffsetX, this.sunOffsetY, this.sunOffsetZ);
      this.rimLight.color.setHex(0xbde3ff);
      this.rimLight.intensity = 1.05;
      (this.sunGlow.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
      (this.sunGlow.material as THREE.MeshBasicMaterial).opacity = 0.35;
      this.sunGlow.position.set(-40, 48, -244);
      this.hillMat.color.setHex(0x8ea4ba);
      this.hillFarMat.color.setHex(0xbdcfe0);
      this.hazeMat.color.setHex(0xeaf4ff);
      this.hazeMat.opacity = 0.34;
      this.terrainMat.map = this.textures.snowGround;
      this.terrainMat.color.setHex(0xf4f9ff);
      this.terrainMat.roughness = 0.86;
      this.terrainMat.metalness = 0.04;
      this.vergeMat.map = this.textures.snowGround;
      this.vergeMat.color.setHex(0xf7fbff);
      this.sidewalkMat.color.setHex(0xe6eef5);
      this.curbMat.color.setHex(0xeef5fc);
      this.roadMat.roughness = 0.48;
      this.roadMat.metalness = 0.28;
      this.roadMat.envMapIntensity = 1.75;
      this.bridgeSteelMat.color.setHex(0x4b5868);
      this.bridgeSteelMat.metalness = 0.78;
      this.bridgeSteelMat.roughness = 0.34;
      this.bridgeCableMat.color.setHex(0xc8dcf0);
      this.bridgeCableMat.opacity = 0.68;
      this.beaconMat.color.setHex(0xff9f2e);
      this.gantryNeonMat.color.setHex(0x9ee0ff);
      this.lampLedMat.emissive.setHex(0xfff0cc);
      this.lampLedMat.emissiveIntensity = 1.9;
      this.lampPoolMat.color.setHex(0xe2f0ff);
      this.lampPoolMat.opacity = 0.18;
      this.signPanelMat.emissiveIntensity = 0.26;
      this.renderer.toneMappingExposure = 1.06;
    } else {
      // Golden-hour sunset Route 66 canyon expressway
      this.skyMat.map = this.textures.skyRoute66;
      this.scene.background = new THREE.Color(0xe69f68);
      this.scene.fog = new THREE.FogExp2(0xe69f68, 0.0042);
      this.hemiLight.color.setHex(0x9cb8f0);
      this.hemiLight.groundColor.setHex(0x9c5530);
      this.hemiLight.intensity = 1.05;
      this.sunLight.color.setHex(0xffcf87);
      this.sunLight.intensity = 3.05;
      this.sunOffsetX = 24;
      this.sunOffsetY = 22;
      this.sunOffsetZ = -26;
      this.sunLight.position.set(this.sunOffsetX, this.sunOffsetY, this.sunOffsetZ);
      this.rimLight.color.setHex(0xffb47d);
      this.rimLight.intensity = 0.92;
      (this.sunGlow.material as THREE.MeshBasicMaterial).color.setHex(0xffb85c);
      (this.sunGlow.material as THREE.MeshBasicMaterial).opacity = 0.48;
      this.sunGlow.position.set(34, 26, -246);
      this.hillMat.color.setHex(0x9a4b32);
      this.hillFarMat.color.setHex(0xc46d4c);
      this.hazeMat.color.setHex(0xffcb8c);
      this.hazeMat.opacity = 0.38;
      this.terrainMat.map = this.textures.terrainColor;
      this.terrainMat.color.setHex(0xde8f5c);
      this.terrainMat.roughness = 0.96;
      this.terrainMat.metalness = 0.02;
      this.vergeMat.map = this.textures.beachSand;
      this.vergeMat.color.setHex(0xc98a5b);
      this.sidewalkMat.color.setHex(0xcab6a1);
      this.curbMat.color.setHex(0xd4b699);
      this.roadMat.roughness = 0.62;
      this.roadMat.metalness = 0.24;
      this.roadMat.envMapIntensity = 1.5;
      this.bridgeSteelMat.color.setHex(0x5f4a3f);
      this.bridgeSteelMat.metalness = 0.72;
      this.bridgeSteelMat.roughness = 0.4;
      this.bridgeCableMat.color.setHex(0xe8c39b);
      this.bridgeCableMat.opacity = 0.58;
      this.beaconMat.color.setHex(0xffb834);
      this.gantryNeonMat.color.setHex(0xffcf66);
      this.lampLedMat.emissive.setHex(0xffe0a3);
      this.lampLedMat.emissiveIntensity = 2.4;
      this.lampPoolMat.color.setHex(0xffc970);
      this.lampPoolMat.opacity = 0.28;
      this.signPanelMat.emissiveIntensity = 0.32;
      this.renderer.toneMappingExposure = 1.12;
    }
    this.terrainMat.needsUpdate = true;
    this.vergeMat.needsUpdate = true;
    this.skyMat.needsUpdate = true;
  }

  private buildRoadAndEnvironment(): void {
    // 1. Detailed Dark Asphalt 3-Lane Highway with Realistic Sheen/Reflections
    const roadGeo = new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_LENGTH);
    roadGeo.rotateX(-Math.PI / 2);
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.textures.roadColor,
      bumpMap: this.textures.roadBump,
      bumpScale: 0.068,
      roughnessMap: this.textures.roadRoughness,
      roughness: 0.74,
      metalness: 0.2,
      envMapIntensity: 1.38,
    });
    const road = new THREE.Mesh(roadGeo, this.roadMat);
    road.position.set(0, 0, -ROAD_LENGTH * 0.5 + 32);
    road.receiveShadow = true;
    this.highwayGroup.add(road);

    // 2. Seamless Outer Ground Plane (swaps texture per track: scrub / lush grass / granite city plaza)
    this.terrainMat = new THREE.MeshStandardMaterial({
      map: this.textures.terrainColor,
      roughness: 0.94,
      metalness: 0.04,
    });
    const terrGeo = new THREE.PlaneGeometry(240, ROAD_LENGTH + 120);
    terrGeo.rotateX(-Math.PI / 2);
    for (const side of [-1, 1]) {
      const terr = new THREE.Mesh(terrGeo, this.terrainMat);
      terr.position.set(side * (ROAD_WIDTH * 0.5 + 120), -0.06, -ROAD_LENGTH * 0.5 + 10);
      terr.receiveShadow = true;
      this.highwayGroup.add(terr);
    }

    // Raised concrete sidewalks & alternating realistic curb stones bordering both highway shoulders
    this.sidewalkMat = new THREE.MeshStandardMaterial({
      map: this.textures.concreteSidewalk,
      roughness: 0.86,
      metalness: 0.06,
    });
    this.curbMat = new THREE.MeshStandardMaterial({
      map: this.textures.curbStone,
      roughness: 0.78,
      metalness: 0.08,
    });
    const sidewalkGeo = new THREE.BoxGeometry(2.6, 0.16, ROAD_LENGTH);
    const curbGeo = new THREE.BoxGeometry(0.32, 0.2, ROAD_LENGTH);
    for (const side of [-1, 1]) {
      const sidewalk = new THREE.Mesh(sidewalkGeo, this.sidewalkMat);
      sidewalk.position.set(side * (ROAD_WIDTH * 0.5 + 1.8), 0.04, -ROAD_LENGTH * 0.5 + 32);
      sidewalk.receiveShadow = true;
      const curb = new THREE.Mesh(curbGeo, this.curbMat);
      curb.position.set(side * (ROAD_WIDTH * 0.5 + 0.14), 0.09, -ROAD_LENGTH * 0.5 + 32);
      curb.receiveShadow = true;
      this.highwayGroup.add(sidewalk, curb);
    }

    // 3. Textured Verge Strips (grass on Coastal, sand on Route 66, granite on Neon Night)
    this.vergeMat = new THREE.MeshStandardMaterial({
      map: this.textures.beachSand,
      roughness: 0.92,
      metalness: 0.04,
    });
    const vergeGeo = new THREE.PlaneGeometry(11.5, ROAD_LENGTH);
    vergeGeo.rotateX(-Math.PI / 2);
    for (const side of [-1, 1]) {
      const verge = new THREE.Mesh(vergeGeo, this.vergeMat);
      verge.position.set(side * (ROAD_WIDTH * 0.5 + 8.85), -0.02, -ROAD_LENGTH * 0.5 + 32);
      verge.receiveShadow = true;
      this.highwayGroup.add(verge);
    }

    // Theme Group A: Route 66 Striated Rocky Canyon Cliffs
    this.canyonGroup = new THREE.Group();
    const rockMat = new THREE.MeshStandardMaterial({
      map: this.textures.canyonRock,
      roughness: 0.94,
      metalness: 0.04,
    });
    const mesaGeoA = new THREE.BoxGeometry(28, 16, 46);
    const mesaGeoB = new THREE.BoxGeometry(22, 10, 38);
    const rockOutcropGeo = new THREE.DodecahedronGeometry(3.6, 0);
    for (let i = 0; i < 8; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const cz = DESPAWN_Z - (i / 8) * (ROAD_LENGTH - 10);
      const cg = new THREE.Group();
      const cliff = new THREE.Mesh(mesaGeoA, rockMat);
      cliff.scale.set(1, 0.8 + (i % 3) * 0.45, 0.85 + (i % 2) * 0.35);
      cliff.position.set(side * (46 + (i % 3) * 6), 6.2 + (i % 3) * 2.2, 0);
      const ledge = new THREE.Mesh(mesaGeoB, rockMat);
      ledge.position.set(side * (35 + (i % 2) * 4), 3.6, 12);
      const outcrop = new THREE.Mesh(rockOutcropGeo, rockMat);
      outcrop.scale.set(1.25, 0.72, 1.15);
      outcrop.position.set(side * (18 + (i % 3) * 3.5), 1.4, -8);
      cg.add(cliff, ledge, outcrop);
      cg.position.z = cz;
      this.canyonGroup.add(cg);
      this.canyonCliffs.push({ group: cg, z: cz });
    }
    this.highwayGroup.add(this.canyonGroup);

    // Theme Group B: Green Valley Rolling Lush Hills & Natural Outcrops
    this.valleyGroup = new THREE.Group();
    const hillSlopeMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassVerge,
      color: 0x5c8f43,
      roughness: 0.96,
      metalness: 0.01,
    });
    const hillTopMat = new THREE.MeshStandardMaterial({
      map: this.textures.grassVerge,
      color: 0x4d7d38,
      roughness: 0.95,
      metalness: 0.01,
    });
    const valleyHillGeo = new THREE.SphereGeometry(24, 14, 10);
    const valleyRidgeGeo = new THREE.SphereGeometry(32, 14, 10);
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const vz = DESPAWN_Z - (i / 10) * (ROAD_LENGTH - 10);
      const vg = new THREE.Group();
      const nearHill = new THREE.Mesh(valleyHillGeo, hillSlopeMat);
      nearHill.scale.set(1.15, 0.32 + (i % 3) * 0.14, 1.45);
      nearHill.position.set(side * (42 + (i % 2) * 8), -1.8, 0);
      const farHill = new THREE.Mesh(valleyRidgeGeo, hillTopMat);
      farHill.scale.set(1.35, 0.48 + (i % 3) * 0.16, 1.7);
      farHill.position.set(side * (78 + (i % 3) * 10), -2.0, -10);
      vg.add(nearHill, farHill);
      vg.position.z = vz;
      this.valleyGroup.add(vg);
      this.valleyHills.push({ group: vg, z: vz });
    }
    this.valleyGroup.visible = false;
    this.highwayGroup.add(this.valleyGroup);

    // Theme Group C: Alpine Snow Jagged Mountains & Frosted Snow Drifts
    this.alpineGroup = new THREE.Group();
    const snowDriftMat = new THREE.MeshStandardMaterial({
      map: this.textures.snowGround,
      color: 0xf4f9ff,
      roughness: 0.85,
      metalness: 0.03,
    });
    const alpineRockMat = new THREE.MeshStandardMaterial({
      color: 0x56677a,
      roughness: 0.92,
      metalness: 0.06,
    });
    const alpinePeakGeo = new THREE.ConeGeometry(28, 42, 7);
    const alpineCapGeo = new THREE.ConeGeometry(16, 22, 7);
    const snowDriftGeo = new THREE.SphereGeometry(14, 10, 7);
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const az = DESPAWN_Z - (i / 10) * (ROAD_LENGTH - 10);
      const ag = new THREE.Group();
      const heightScale = 0.78 + (i % 4) * 0.24;
      const peak = new THREE.Mesh(alpinePeakGeo, alpineRockMat);
      peak.scale.set(1.15, heightScale, 1.05 + (i % 2) * 0.3);
      peak.position.set(side * (58 + (i % 3) * 10), 17 * heightScale - 4, 0);
      peak.rotation.y = i * 0.7;
      const cap = new THREE.Mesh(alpineCapGeo, snowDriftMat);
      cap.scale.set(1.12, heightScale * 0.92, 1.04);
      cap.position.set(side * (58 + (i % 3) * 10), 27.5 * heightScale - 4, 0);
      cap.rotation.y = i * 0.7;
      const drift = new THREE.Mesh(snowDriftGeo, snowDriftMat);
      drift.scale.set(1.4, 0.24, 2.0);
      drift.position.set(side * (24 + (i % 2) * 6), -0.6, 8);
      ag.add(peak, cap, drift);
      ag.position.z = az;
      this.alpineGroup.add(ag);
      this.alpinePeaks.push({ group: ag, z: az });
    }
    this.alpineGroup.visible = false;
    this.highwayGroup.add(this.alpineGroup);

    // Theme Group D: Neon Night Highway Glowing Curbs (horizon skyline only, zero roadside houses)
    this.neonPlazaGroup = new THREE.Group();
    const curbCyanMat = new THREE.MeshBasicMaterial({ color: 0x22e4ff });
    const curbMagMat = new THREE.MeshBasicMaterial({ color: 0xe84dff });
    const curbStripGeo = new THREE.BoxGeometry(0.14, 0.08, ROAD_LENGTH);
    for (const side of [-1, 1]) {
      const strip = new THREE.Mesh(curbStripGeo, side === -1 ? curbCyanMat : curbMagMat);
      strip.position.set(side * (ROAD_WIDTH * 0.5 + 3.12), 0.14, -ROAD_LENGTH * 0.5 + 32);
      this.neonPlazaGroup.add(strip);
    }
    this.highwayGroup.add(this.neonPlazaGroup);

    // Large Steel Suspension Bridges spanning across ALL 4 tracks periodically
    this.bridgeGroup = new THREE.Group();
    this.bridgeSteelMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      metalness: 0.78,
      roughness: 0.34,
    });
    const pylonBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff3b30 });
    this.bridgeCableMat = new THREE.MeshBasicMaterial({
      color: 0xa8bcd6,
      transparent: true,
      opacity: 0.65,
    });
    this.bridgeGlowStripMat = new THREE.MeshBasicMaterial({ color: 0x22e4ff });
    const towerLegGeo = new THREE.BoxGeometry(1.3, 30, 1.5);
    const crossBeamGeo = new THREE.BoxGeometry(20.0, 1.25, 1.25);
    const trussDiagGeo = new THREE.BoxGeometry(20.6, 0.32, 0.32);
    const pylonLightGeo = new THREE.SphereGeometry(0.36, 8, 8);
    const cableGeo = new THREE.BoxGeometry(0.11, 0.11, 48);
    const hangerGeo = new THREE.BoxGeometry(0.06, 1.0, 0.06);
    const towerGlowGeo = new THREE.BoxGeometry(0.16, 26, 0.18);
    for (let i = 0; i < 2; i++) {
      const bz = -72 - i * 168;
      const bg = new THREE.Group();
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(towerLegGeo, this.bridgeSteelMat);
        leg.position.set(side * 9.6, 15, 0);
        const topLight = new THREE.Mesh(pylonLightGeo, pylonBeaconMat);
        topLight.position.set(side * 9.6, 30.4, 0);
        const nightStrip = new THREE.Mesh(towerGlowGeo, this.bridgeGlowStripMat);
        nightStrip.position.set(side * 8.92, 13.5, 0.72);
        bg.add(leg, topLight, nightStrip);

        // Main sweeping suspension cables & vertical hanger rods
        for (const dir of [-1, 1]) {
          const stay = new THREE.Mesh(cableGeo, this.bridgeCableMat);
          stay.position.set(side * 8.6, 16.5, dir * 18.5);
          stay.rotation.x = dir * -0.52;
          bg.add(stay);

          for (const hStep of [1, 2, 3]) {
            const hz = dir * (hStep * 8.5);
            const hHeight = Math.max(4, 24.5 - hStep * 5.2);
            const hanger = new THREE.Mesh(hangerGeo, this.bridgeCableMat);
            hanger.scale.set(1, hHeight, 1);
            hanger.position.set(side * 8.6, hHeight * 0.5 + 0.8, hz);
            bg.add(hanger);
          }
        }
      }
      const upperCross = new THREE.Mesh(crossBeamGeo, this.bridgeSteelMat);
      upperCross.position.set(0, 25.5, 0);
      const midCross = new THREE.Mesh(crossBeamGeo, this.bridgeSteelMat);
      midCross.position.set(0, 15.2, 0);
      const trussA = new THREE.Mesh(trussDiagGeo, this.bridgeSteelMat);
      trussA.position.set(0, 20.3, 0);
      trussA.rotation.z = 0.44;
      const trussB = new THREE.Mesh(trussDiagGeo, this.bridgeSteelMat);
      trussB.position.set(0, 20.3, 0);
      trussB.rotation.z = -0.44;
      bg.add(upperCross, midCross, trussA, trussB);
      bg.position.z = bz;
      this.bridgeGroup.add(bg);
      this.bridgePylons.push({ group: bg, z: bz });
    }
    this.bridgeGroup.visible = true;
    this.highwayGroup.add(this.bridgeGroup);

    // 4. Realistic Metallic Corrugated W-Beam Highway Guardrails + Low Curb Apron (matching Pages 2, 7, 9)
    const railMat = new THREE.MeshStandardMaterial({
      map: this.textures.guardrailColor,
      metalness: 0.88,
      roughness: 0.24,
      envMapIntensity: 1.75,
    });
    const railDarkMat = new THREE.MeshStandardMaterial({
      color: 0x2f3642,
      metalness: 0.8,
      roughness: 0.42,
    });
    const wBeamTopGeo = new THREE.BoxGeometry(0.14, 0.16, ROAD_LENGTH);
    const wBeamMidGeo = new THREE.BoxGeometry(0.08, 0.14, ROAD_LENGTH);
    const wBeamBotGeo = new THREE.BoxGeometry(0.14, 0.16, ROAD_LENGTH);
    for (const side of [-1, 1]) {
      const rx = side * 7.36;
      const topRib = new THREE.Mesh(wBeamTopGeo, railMat);
      topRib.position.set(rx, 0.84, -ROAD_LENGTH * 0.5 + 32);
      topRib.castShadow = true;
      topRib.receiveShadow = true;

      const midRecess = new THREE.Mesh(wBeamMidGeo, railDarkMat);
      midRecess.position.set(rx + side * 0.04, 0.69, -ROAD_LENGTH * 0.5 + 32);
      midRecess.receiveShadow = true;

      const botRib = new THREE.Mesh(wBeamBotGeo, railMat);
      botRib.position.set(rx, 0.54, -ROAD_LENGTH * 0.5 + 32);
      botRib.receiveShadow = true;

      this.highwayGroup.add(topRib, midRecess, botRib);
    }

    // 5. Pooled Galvanized Steel I-Posts & Reflective Safety Tabs
    const postGeo = new THREE.BoxGeometry(0.15, 0.94, 0.18);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x454d59,
      metalness: 0.72,
      roughness: 0.46,
    });
    const refGeo = new THREE.BoxGeometry(0.06, 0.16, 0.22);
    const refMatL = new THREE.MeshBasicMaterial({ color: 0xffb32c });
    const refMatR = new THREE.MeshBasicMaterial({ color: 0xff3b30 });

    for (let i = 0; i < POST_COUNT; i++) {
      const z = DESPAWN_Z - i * POST_SPACING;
      const g = new THREE.Group();
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(side * 7.52, 0.44, 0);
        g.add(post);

        const ref = new THREE.Mesh(refGeo, side === -1 ? refMatL : refMatR);
        ref.position.set(side * 7.22, 0.68, 0);
        g.add(ref);
      }
      g.position.z = z;
      this.highwayGroup.add(g);
      this.posts.push({ group: g, z });
    }

    // 6. Sleek Modern Streetlamp Fixtures
    const poleMat = new THREE.MeshStandardMaterial({
      color: 0x353c49,
      metalness: 0.82,
      roughness: 0.34,
    });
    this.lampLedMat = new THREE.MeshStandardMaterial({
      color: 0xfff8e8,
      emissive: 0xffe4b5,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      map: this.textures.lampGlowPool,
      color: 0xffe1a6,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const baseGeo = new THREE.CylinderGeometry(0.2, 0.26, 0.38, 8);
    const poleGeo = new THREE.CylinderGeometry(0.075, 0.13, 7.6, 8);
    const armGeo = new THREE.BoxGeometry(2.5, 0.1, 0.14);
    const headGeo = new THREE.BoxGeometry(0.92, 0.11, 0.34);
    const ledBarGeo = new THREE.BoxGeometry(0.76, 0.035, 0.2);
    const lampPoolGeo = new THREE.PlaneGeometry(5.8, 12.5);
    lampPoolGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < LAMP_COUNT; i++) {
      const z = DESPAWN_Z - i * LAMP_SPACING;
      const g = new THREE.Group();
      for (const side of [-1, 1]) {
        const base = new THREE.Mesh(baseGeo, postMat);
        base.position.set(side * 8.45, 0.19, 0);
        g.add(base);

        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.set(side * 8.45, 3.9, 0);
        g.add(pole);

        const arm = new THREE.Mesh(armGeo, poleMat);
        arm.position.set(side * 7.28, 7.68, 0);
        arm.rotation.z = side * 0.06;
        g.add(arm);

        const housing = new THREE.Mesh(headGeo, poleMat);
        housing.position.set(side * 6.08, 7.6, 0);
        g.add(housing);

        const led = new THREE.Mesh(ledBarGeo, this.lampLedMat);
        led.position.set(side * 6.08, 7.535, 0);
        g.add(led);

        // Soft glowing road reflection pool under each streetlamp
        const pool = new THREE.Mesh(lampPoolGeo, this.lampPoolMat);
        pool.position.set(side * 4.4, 0.02, 0);
        g.add(pool);
      }
      g.position.z = z;
      this.highwayGroup.add(g);
      this.lamps.push({ group: g, z });
    }

    // 7. Overhead Highway Gantries with Detailed Backlit Signage
    const gantryGeoV = new THREE.BoxGeometry(0.6, 8.6, 0.6);
    const gantryGeoH = new THREE.BoxGeometry(18.6, 0.82, 0.6);
    const signBorderGeo = new THREE.BoxGeometry(10.8, 2.02, 0.14);
    const signPanelGeo = new THREE.BoxGeometry(10.5, 1.88, 0.2);
    this.signPanelMat = new THREE.MeshStandardMaterial({
      map: this.textures.highwaySign,
      emissive: 0xffffff,
      emissiveMap: this.textures.highwaySign,
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.18,
    });
    const signPanelMat = this.signPanelMat;
    const signBorderMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      roughness: 0.4,
      metalness: 0.1,
    });
    const beaconGeo = new THREE.BoxGeometry(0.56, 0.09, 0.14);
    this.beaconMat = new THREE.MeshBasicMaterial({ color: 0xffb834 });
    this.gantryNeonMat = new THREE.MeshBasicMaterial({ color: 0xffd266 });
    const trussNeonGeo = new THREE.BoxGeometry(18.6, 0.08, 0.12);
    const legNeonGeo = new THREE.BoxGeometry(0.08, 7.6, 0.12);

    for (let i = 0; i < GANTRY_COUNT; i++) {
      const z = -98 - i * GANTRY_SPACING;
      const g = new THREE.Group();
      for (const side of [-1, 1]) {
        const leg = new THREE.Mesh(gantryGeoV, poleMat);
        leg.position.set(side * 9.0, 4.3, 0);
        g.add(leg);

        const legStrip = new THREE.Mesh(legNeonGeo, this.gantryNeonMat);
        legStrip.position.set(side * 8.66, 4.1, 0.32);
        g.add(legStrip);
      }
      const beam = new THREE.Mesh(gantryGeoH, poleMat);
      beam.position.set(0, 8.3, 0);
      g.add(beam);

      const topNeon = new THREE.Mesh(trussNeonGeo, this.gantryNeonMat);
      topNeon.position.set(0, 8.76, 0.34);
      const botNeon = new THREE.Mesh(trussNeonGeo, this.gantryNeonMat);
      botNeon.position.set(0, 7.86, 0.34);
      g.add(topNeon, botNeon);

      const border = new THREE.Mesh(signBorderGeo, signBorderMat);
      border.position.set(0, 8.45, 0.34);
      g.add(border);
      const panel = new THREE.Mesh(signPanelGeo, signPanelMat);
      panel.position.set(0, 8.45, 0.42);
      g.add(panel);

      for (const lx of LANE_CENTERS) {
        const beacon = new THREE.Mesh(beaconGeo, this.beaconMat);
        beacon.position.set(lx, 7.62, 0.44);
        g.add(beacon);
      }

      g.position.z = z;
      this.highwayGroup.add(g);
      this.gantries.push({ group: g, z });
    }

    // 8. Pooled Theme-Swappable Realistic Outdoor Roadside Props (ZERO city apartment blocks!)
    //    - Route 66: Multi-tiered desert rock formations & Saguaro cacti
    //    - Green Valley: Multi-layered oak & pine trees with textured bark trunks & mossy boulders
    //    - Alpine Snow: Frosted snow-dusted layered evergreen pines & snowy rocks
    //    - Neon Night: Sleek glowing highway billboards/totems + lit planter bollards
    const barkMat = new THREE.MeshStandardMaterial({
      map: this.textures.treeBark,
      roughness: 0.94,
    });
    const metalPostMat = new THREE.MeshStandardMaterial({
      color: 0x262f3e,
      metalness: 0.84,
      roughness: 0.28,
    });
    const billboardMat = new THREE.MeshStandardMaterial({
      map: this.textures.neonBillboard,
      emissive: 0xffffff,
      emissiveMap: this.textures.neonBillboard,
      emissiveIntensity: 1.05,
      roughness: 0.22,
      metalness: 0.2,
    });
    const totemEdgeCyan = new THREE.MeshBasicMaterial({ color: 0x22e4ff });
    const totemEdgeMag = new THREE.MeshBasicMaterial({ color: 0xe84dff });
    const postGeoThin = new THREE.CylinderGeometry(0.11, 0.15, 5.2, 8);
    const boardGeo = new THREE.BoxGeometry(0.22, 2.2, 4.4);
    const totemGeo = new THREE.BoxGeometry(0.42, 4.8, 1.35);
    const planterGeo = new THREE.BoxGeometry(1.15, 0.48, 2.2);
    const bollardGlowGeo = new THREE.BoxGeometry(0.12, 0.14, 2.24);

    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3f6e3f, roughness: 0.9 });
    const cactusTrunkGeo = new THREE.CylinderGeometry(0.26, 0.32, 3.9, 9);
    const cactusArmGeo = new THREE.CylinderGeometry(0.17, 0.21, 1.6, 8);
    const cactusTipGeo = new THREE.SphereGeometry(0.26, 7, 6);
    const cactusArmTipGeo = new THREE.SphereGeometry(0.17, 7, 6);
    const boulderMat = new THREE.MeshStandardMaterial({
      map: this.textures.canyonRock,
      roughness: 0.95,
    });
    const valleyRockMat = new THREE.MeshStandardMaterial({
      color: 0x6f756b,
      roughness: 0.92,
    });
    const alpineBoulderMat = new THREE.MeshStandardMaterial({
      color: 0x8ea0b2,
      roughness: 0.88,
    });
    const foliageDarkMat = new THREE.MeshStandardMaterial({ color: 0x2e5e2e, roughness: 0.86 });
    const foliageMidMat = new THREE.MeshStandardMaterial({ color: 0x3f7a37, roughness: 0.84 });
    const foliageLitMat = new THREE.MeshStandardMaterial({ color: 0x569644, roughness: 0.82 });
    const pineGreenMat = new THREE.MeshStandardMaterial({ color: 0x244d38, roughness: 0.88 });
    const frostMat = new THREE.MeshStandardMaterial({ color: 0xf0f7ff, roughness: 0.78 });

    const boulderGeo = new THREE.DodecahedronGeometry(0.95, 0);
    const slabGeo = new THREE.BoxGeometry(2.2, 0.72, 1.6);
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 3.6, 8);
    const pineTrunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 3.2, 7);
    const pineTierLow = new THREE.ConeGeometry(2.05, 2.7, 7);
    const pineTierMid = new THREE.ConeGeometry(1.55, 2.4, 7);
    const pineTierTop = new THREE.ConeGeometry(1.02, 2.1, 7);
    const frostCapLow = new THREE.ConeGeometry(1.72, 0.95, 7);
    const frostCapMid = new THREE.ConeGeometry(1.28, 0.82, 7);
    const frostCapTop = new THREE.ConeGeometry(0.82, 0.78, 7);
    const canopyGeo = new THREE.DodecahedronGeometry(1.45, 0);
    const topGlowGeo = new THREE.BoxGeometry(0.26, 0.08, 4.46);
    const totemStripGeo = new THREE.BoxGeometry(0.46, 3.8, 0.14);

    for (let i = 0; i < TREE_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const dist = 12.6 + ((i * 13.3) % 14.5);
      const z = DESPAWN_Z - (i / TREE_COUNT) * (ROAD_LENGTH - 15);
      const g = new THREE.Group();
      const scale = 0.86 + ((i * 7) % 8) * 0.08;

      // (a) Neon Night: Sleek glowing urban billboard / digital totem + lit planter bollard
      const neonProp = new THREE.Group();
      const isBillboard = i % 2 === 0;
      if (isBillboard) {
        const legA = new THREE.Mesh(postGeoThin, metalPostMat);
        legA.position.set(0, 2.6, -1.2);
        const legB = new THREE.Mesh(postGeoThin, metalPostMat);
        legB.position.set(0, 2.6, 1.2);
        const board = new THREE.Mesh(boardGeo, [
          billboardMat,
          billboardMat,
          metalPostMat,
          metalPostMat,
          metalPostMat,
          metalPostMat,
        ]);
        board.position.set(0, 5.2, 0);
        const topGlow = new THREE.Mesh(
          topGlowGeo,
          i % 4 === 0 ? totemEdgeCyan : totemEdgeMag,
        );
        topGlow.position.set(0, 6.32, 0);
        neonProp.add(legA, legB, board, topGlow);
      } else {
        const totem = new THREE.Mesh(totemGeo, metalPostMat);
        totem.position.set(0, 2.4, 0);
        const strip = new THREE.Mesh(
          totemStripGeo,
          i % 3 === 0 ? totemEdgeCyan : totemEdgeMag,
        );
        strip.position.set(0, 2.5, 0.72);
        const base = new THREE.Mesh(planterGeo, metalPostMat);
        base.position.set(0, 0.24, 0);
        const baseGlow = new THREE.Mesh(bollardGlowGeo, i % 3 === 0 ? totemEdgeMag : totemEdgeCyan);
        baseGlow.position.set(0, 0.44, 0);
        neonProp.add(totem, strip, base, baseGlow);
      }

      // (b) Route 66: Desert Saguaro cactus + layered sandstone rock formation
      const cactus = new THREE.Group();
      const slab = new THREE.Mesh(slabGeo, boulderMat);
      slab.position.set(0.6, 0.34, 0.15);
      slab.rotation.y = (i % 5) * 0.42;
      const rockA = new THREE.Mesh(boulderGeo, boulderMat);
      rockA.scale.set(1.25, 0.9, 1.0);
      rockA.position.set(0.85, 0.65, -0.35);
      const rockB = new THREE.Mesh(boulderGeo, boulderMat);
      rockB.scale.set(0.82, 0.62, 0.9);
      rockB.position.set(-0.55, 0.36, 0.65);
      cactus.add(slab, rockA, rockB);

      if (i % 3 !== 0) {
        const cTrunk = new THREE.Mesh(cactusTrunkGeo, cactusMat);
        cTrunk.position.y = 1.95;
        const cCap = new THREE.Mesh(cactusTipGeo, cactusMat);
        cCap.position.y = 3.9;
        const armL = new THREE.Mesh(cactusArmGeo, cactusMat);
        armL.position.set(-0.6, 2.35, 0);
        const armLJoint = new THREE.Mesh(cactusArmGeo, cactusMat);
        armLJoint.scale.set(1, 0.46, 1);
        armLJoint.rotation.z = Math.PI / 2;
        armLJoint.position.set(-0.32, 1.72, 0);
        const armLCap = new THREE.Mesh(cactusArmTipGeo, cactusMat);
        armLCap.position.set(-0.6, 3.14, 0);
        const armR = new THREE.Mesh(cactusArmGeo, cactusMat);
        armR.scale.set(1, 0.8, 1);
        armR.position.set(0.6, 2.7, 0);
        const armRJoint = new THREE.Mesh(cactusArmGeo, cactusMat);
        armRJoint.scale.set(1, 0.46, 1);
        armRJoint.rotation.z = Math.PI / 2;
        armRJoint.position.set(0.32, 2.18, 0);
        const armRCap = new THREE.Mesh(cactusArmTipGeo, cactusMat);
        armRCap.position.set(0.6, 3.34, 0);
        cactus.add(cTrunk, cCap, armL, armLJoint, armLCap, armR, armRJoint, armRCap);
      }

      // (c) Green Valley: Multi-layered realistic oak or pine trees + mossy boulders
      const valleyTree = new THREE.Group();
      if (i % 2 === 0) {
        const vTrunk = new THREE.Mesh(trunkGeo, barkMat);
        vTrunk.position.y = 1.8;
        const c1 = new THREE.Mesh(canopyGeo, foliageDarkMat);
        c1.scale.set(1.35, 0.92, 1.25);
        c1.position.set(-0.55, 3.85, 0.25);
        const c2 = new THREE.Mesh(canopyGeo, foliageMidMat);
        c2.scale.set(1.25, 0.98, 1.15);
        c2.position.set(0.75, 4.15, -0.3);
        const c3 = new THREE.Mesh(canopyGeo, foliageLitMat);
        c3.scale.set(1.05, 0.85, 1.0);
        c3.position.set(0.05, 5.1, 0.1);
        valleyTree.add(vTrunk, c1, c2, c3);
      } else {
        const pTrunk = new THREE.Mesh(pineTrunkGeo, barkMat);
        pTrunk.position.y = 1.6;
        const t1 = new THREE.Mesh(pineTierLow, pineGreenMat);
        t1.position.y = 3.1;
        const t2 = new THREE.Mesh(pineTierMid, foliageDarkMat);
        t2.position.y = 4.65;
        const t3 = new THREE.Mesh(pineTierTop, foliageMidMat);
        t3.position.y = 6.0;
        valleyTree.add(pTrunk, t1, t2, t3);
      }
      if (i % 3 === 0) {
        const vr = new THREE.Mesh(boulderGeo, valleyRockMat);
        vr.scale.set(1.1, 0.65, 0.95);
        vr.position.set(side * -1.4, 0.42, 0.7);
        valleyTree.add(vr);
      }

      // (d) Alpine Snow: Frosted snow-dusted evergreen pines + snowy boulders
      const alpinePine = new THREE.Group();
      const aTrunk = new THREE.Mesh(pineTrunkGeo, barkMat);
      aTrunk.position.y = 1.5;
      const aT1 = new THREE.Mesh(pineTierLow, pineGreenMat);
      aT1.position.y = 2.95;
      const aS1 = new THREE.Mesh(frostCapLow, frostMat);
      aS1.position.y = 3.85;
      const aT2 = new THREE.Mesh(pineTierMid, pineGreenMat);
      aT2.position.y = 4.55;
      const aS2 = new THREE.Mesh(frostCapMid, frostMat);
      aS2.position.y = 5.38;
      const aT3 = new THREE.Mesh(pineTierTop, pineGreenMat);
      aT3.position.y = 5.95;
      const aS3 = new THREE.Mesh(frostCapTop, frostMat);
      aS3.position.y = 6.72;
      alpinePine.add(aTrunk, aT1, aS1, aT2, aS2, aT3, aS3);
      if (i % 2 === 1) {
        const ar = new THREE.Mesh(boulderGeo, alpineBoulderMat);
        ar.scale.set(1.18, 0.7, 1.0);
        ar.position.set(side * -1.35, 0.45, -0.5);
        const cap = new THREE.Mesh(boulderGeo, frostMat);
        cap.scale.set(0.92, 0.25, 0.78);
        cap.position.set(side * -1.35, 0.92, -0.5);
        alpinePine.add(ar, cap);
      }

      g.add(cactus, valleyTree, alpinePine, neonProp);
      g.scale.setScalar(scale);
      g.position.set(side * dist, -0.04, z);
      this.highwayGroup.add(g);
      this.trees.push({ group: g, z, cactus, valleyTree, alpinePine, neonProp });
    }
  }

  private buildTrafficPool(): void {
    // Balanced sleek roster of 22 pre-allocated metallic cars (zero boxy white vans!)
    const roster: TrafficKind[] = [
      'sedan', 'sedan', 'sedan', 'sedan', 'sedan', 'sedan', 'sedan', 'sedan',
      'sports', 'sports', 'sports', 'sports', 'sports', 'sports',
      'suv', 'suv', 'suv', 'suv', 'suv',
      'truck', 'truck', 'truck',
    ];
    roster.forEach((kind, idx) => {
      const rig = createTrafficCar(kind, this.textures, idx);
      rig.group.visible = false;
      this.scene.add(rig.group);
      this.trafficPool.push({
        active: false,
        kind,
        rig,
        lane: 0,
        x: 0,
        z: 999,
        speedRatio: 0.45,
        nearMissed: false,
        overtaken: false,
      });
    });
  }

  private buildCoinPool(): void {
    for (let i = 0; i < COIN_POOL_SIZE; i++) {
      const mesh = createCoinMesh(this.textures);
      mesh.visible = false;
      this.scene.add(mesh);
      this.coinPool.push({
        active: false,
        mesh,
        x: 0,
        z: 999,
        phase: i * 0.5,
      });
    }
  }

  private buildParticlePools(): void {
    const sparkGeo = new THREE.BoxGeometry(0.13, 0.13, 0.42);
    this.sparkMatGold = new THREE.MeshBasicMaterial({ color: 0xffe066 });
    this.sparkMatSpark = new THREE.MeshBasicMaterial({ color: 0xffa838 });
    this.sparkMatCyan = new THREE.MeshBasicMaterial({ color: 0x33e6ff });
    this.sparkMatDebris = new THREE.MeshStandardMaterial({
      color: 0x262a33,
      roughness: 0.45,
      metalness: 0.5,
    });

    for (let i = 0; i < SPARK_POOL_SIZE; i++) {
      const mesh = new THREE.Mesh(sparkGeo, this.sparkMatSpark);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparkPool.push({
        active: false,
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        gravity: 11,
        scale0: 1,
        spin: 8,
      });
    }

    // Drift tire smoke pool (soft radial puffs rising off rear tires)
    const smokeGeo = new THREE.PlaneGeometry(0.95, 0.95);
    for (let i = 0; i < SMOKE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.smokePuff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokePool.push({
        active: false,
        mesh,
        mat,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale0: 0.6,
      });
    }

    // Dynamic tire skid marks painted on asphalt during hard drifts/steering
    const skidGeo = new THREE.PlaneGeometry(0.32, 1.65);
    skidGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < SKID_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.textures.skidMark,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const mesh = new THREE.Mesh(skidGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.skidPool.push({
        active: false,
        mesh,
        mat,
        z: 999,
        life: 0,
        maxLife: 1.4,
      });
    }
  }

  private buildSpeedLines(): void {
    const geo = new THREE.BoxGeometry(0.045, 0.045, 6.6);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xc2f4ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (let i = 0; i < SPEED_LINE_COUNT; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      const x = (Math.random() - 0.5) * 18;
      const y = 0.8 + Math.random() * 5.8;
      const z = -Math.random() * 80;
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.speedLines.push({ mesh, x, y, z, speedMult: 0.8 + Math.random() * 0.7 });
    }
  }

  private attachEvents(): void {
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown, { passive: false });
    window.addEventListener('keyup', this.boundKeyUp);
    document.addEventListener('visibilitychange', this.boundVisibility);
  }

  private handleResize(): void {
    if (this.disposed || !this.renderer || !this.camera) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.cockpit?.setAspectLayout(w / h);
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(
      window.innerWidth < 1024 ? 1 : Math.min(window.devicePixelRatio || 1, 1.25),
    );
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown'
    ) {
      e.preventDefault();
    }

    this.audio.unlock();

    if (this.phase === 'menu' && (code === 'Space' || code === 'Enter')) {
      this.startEndless();
      return;
    }

    if (this.phase === 'gameover' && (code === 'Space' || code === 'Enter' || code === 'KeyR')) {
      this.retryCurrent();
      return;
    }

    if (this.phase === 'stagecomplete' && (code === 'Space' || code === 'Enter')) {
      this.startNextCareerStage();
      return;
    }

    if (this.phase === 'garage' && code === 'Escape') {
      this.closeGarage();
      return;
    }

    if (this.phase === 'career' && code === 'Escape') {
      this.closeCareer();
      return;
    }

    if ((this.phase === 'playing' || this.phase === 'paused') && (code === 'Escape' || code === 'KeyP')) {
      this.togglePause();
      return;
    }

    if (e.repeat) return;

    if (code === 'ArrowLeft' || code === 'KeyA') {
      this.setDirectionInput('left', true);
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      this.setDirectionInput('right', true);
    } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.keyNitroHeld = true;
      this.nitroRequested = true;
    } else if (code === 'KeyC' && this.phase === 'playing') {
      this.toggleCameraMode();
    } else if (code === 'KeyM') {
      this.toggleMute();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') {
      this.setDirectionInput('left', false);
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      this.setDirectionInput('right', false);
    } else if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') {
      this.keyNitroHeld = false;
      this.nitroRequested = this.touchNitroHeld;
    }
  }

  public setTouchInput(control: 'left' | 'right' | 'nitro', active: boolean): void {
    this.audio.unlock();
    if (control === 'left') {
      if (this.touchLeftHeld !== active) {
        this.touchLeftHeld = active;
        this.setDirectionInput('left', active);
      }
    } else if (control === 'right') {
      if (this.touchRightHeld !== active) {
        this.touchRightHeld = active;
        this.setDirectionInput('right', active);
      }
    } else if (control === 'nitro') {
      this.touchNitroHeld = active;
      this.nitroRequested = active || this.keyNitroHeld;
    }
  }

  public laneShift(dir: 'left' | 'right'): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    const nearest = this.getNearestLane(this.playerX);
    this.targetLane = dir === 'left' ? Math.max(0, nearest - 1) : Math.min(2, nearest + 1);
    this.laneSnapActive = true;
    this.audio.playLaneShift();
  }

  private setDirectionInput(dir: 'left' | 'right', down: boolean): void {
    if (dir === 'left') {
      if (down && !this.leftHeld && this.phase === 'playing') {
        this.holdLeftTime = 0;
        const nearest = this.getNearestLane(this.playerX);
        this.targetLane = Math.max(0, nearest - 1);
        this.laneSnapActive = true;
        this.audio.playLaneShift();
      }
      this.leftHeld = down;
      if (!down) this.holdLeftTime = 0;
    } else {
      if (down && !this.rightHeld && this.phase === 'playing') {
        this.holdRightTime = 0;
        const nearest = this.getNearestLane(this.playerX);
        this.targetLane = Math.min(2, nearest + 1);
        this.laneSnapActive = true;
        this.audio.playLaneShift();
      }
      this.rightHeld = down;
      if (!down) this.holdRightTime = 0;
    }
  }

  private getNearestLane(x: number): number {
    let best = 1;
    let bestDist = Infinity;
    for (let i = 0; i < LANE_CENTERS.length; i++) {
      const d = Math.abs(x - LANE_CENTERS[i]);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  private applyCarAppearance(
    carId: CarBodyStyle,
    paintId: PaintId,
    glowId: GlowId,
    rimId: RimStyleId,
    spoilerId: SpoilerStyleId,
  ): void {
    const paintHex = this.getPaintHex(paintId);
    const glowHex = this.getGlowHex(glowId);

    const glbRig = this.glbCarRigs.get(carId);
    if (glbRig) {
      const prev = this.activeCarRig;
      if (prev && prev !== glbRig) {
        glbRig.group.position.copy(prev.group.position);
        glbRig.group.rotation.copy(prev.group.rotation);
        glbRig.bodyTilt.rotation.copy(prev.bodyTilt.rotation);
      }
      this.playerCars.forEach((rig) => {
        rig.group.visible = false;
      });
      this.glbCarRigs.forEach((rig, key) => {
        rig.group.visible = key === carId;
      });
      const activePaintHex = this.hasUserSelectedPaint
        ? paintHex
        : (this.glbFactoryPaintHex.get(carId) ?? paintHex);
      if (this.hasUserSelectedPaint) {
        glbRig.setPaintColor(paintHex);
      } else if (this.glbFactoryPaintHex.has(carId)) {
        glbRig.setPaintColor(activePaintHex);
      }
      glbRig.setGlowColor(glowHex);
      glbRig.setRimStyle(rimId);
      glbRig.setSpoilerStyle(spoilerId);
      this.activeCarRig = glbRig;
      this.cockpit?.setPaintColor(activePaintHex);
      this.cockpit?.setAccentColor(glowHex);
      return;
    }

    const prev = this.activeCarRig;
    const fallbackRig = this.playerCars.get(carId);
    if (prev && fallbackRig && prev !== fallbackRig) {
      fallbackRig.group.position.copy(prev.group.position);
      fallbackRig.group.rotation.copy(prev.group.rotation);
      fallbackRig.bodyTilt.rotation.copy(prev.bodyTilt.rotation);
    }
    this.glbCarRigs.forEach((rig) => {
      rig.group.visible = false;
    });
    this.playerCars.forEach((rig, key) => {
      rig.group.visible = key === carId;
      if (key === carId) {
        rig.setPaintColor(paintHex);
        rig.setGlowColor(glowHex);
        rig.setRimStyle(rimId);
        rig.setSpoilerStyle(spoilerId);
        this.activeCarRig = rig;
      }
    });
    this.cockpit?.setPaintColor(paintHex);
    this.cockpit?.setAccentColor(glowHex);
  }

  private applyCurrentPreview(): void {
    this.applyCarAppearance(
      this.previewCarId,
      this.previewPaintId,
      this.previewGlowId,
      this.previewRimId,
      this.previewSpoilerId,
    );
  }

  public setTrackTheme(theme: TrackThemeId): void {
    this.trackTheme = theme;
    this.raceBiome = theme;
    this.saveGarageState();
    if (this.phase === 'playing' || this.phase === 'paused') {
      this.applyTrackTheme(theme);
    }
    this.audio.playLaneShift();
    this.emitSnapshot(true);
  }

  public addRewardCoins(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.audio.unlock();
    this.totalCoins += Math.floor(amount);
    this.saveGarageState();
    this.audio.playLevelUp();
    if (this.phase === 'garage' || this.phase === 'menu') {
      this.spawnBurst(0, 1.0, PLAYER_Z, 18, 'gold');
    }
    this.emitSnapshot(true);
  }

  public unlockAudio(): void {
    this.audio.unlock();
  }

  private notifyInitialReady(): void {
    if (this.disposed || this.initialReadyFired) return;
    this.initialReadyFired = true;
    window.clearTimeout(this.initialReadyTimer);
    this.onInitialReady?.();
  }

  public skipIntro(): void {
    if (this.phase !== 'intro') return;
    this.audio.unlock();
    this.audio.setMusicMode('menu');
    this.phase = 'menu';
    this.emitSnapshot(true);
  }

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'hood' : 'chase';
    this.audio.playLaneShift();
    const isHood = this.cameraMode === 'hood';
    this.showToast(isHood ? 'Cockpit View' : 'Chase View', 'neutral');
    this.emitSnapshot(true);
  }

  public setSoundEnabled(enabled: boolean): void {
    this.audio.unlock();
    this.audio.setSoundEnabled(enabled);
    this.emitSnapshot(true);
  }

  public setMusicEnabled(enabled: boolean): void {
    this.audio.unlock();
    this.audio.setMusicEnabled(enabled);
    this.emitSnapshot(true);
  }

  public setSoundVolume(vol: number): void {
    this.audio.unlock();
    this.audio.setSoundVolume(vol);
    this.emitSnapshot(true);
  }

  public setMusicVolume(vol: number): void {
    this.audio.unlock();
    this.audio.setMusicVolume(vol);
    this.emitSnapshot(true);
  }

  public setSensitivity(sens: ControlSensitivity): void {
    this.sensitivity = sens;
    try {
      localStorage.setItem(SENSITIVITY_KEY, sens);
    } catch {
      // ignore storage errors
    }
    this.emitSnapshot(true);
  }

  public openCareer(): void {
    this.audio.unlock();
    this.audio.setMusicMode('menu');
    this.deactivatePools();
    this.phase = 'career';
    this.setSceneEnvironmentMode('studio');
    this.emitSnapshot(true);
  }

  public closeCareer(): void {
    this.audio.setMusicMode('menu');
    this.phase = 'menu';
    this.setSceneEnvironmentMode('studio');
    this.emitSnapshot(true);
  }

  public startCareerStage(stageId: number): void {
    const stage = CAREER_STAGES.find((s) => s.id === stageId);
    if (!stage) return;
    if (stageId > 1 && !this.completedStageIds.includes(stageId - 1)) return;
    this.activeStageId = stageId;
    this.trackTheme = stage.theme;
    this.startGame('career', stageId);
  }

  public startNextCareerStage(): void {
    const nextId = Math.min(CAREER_STAGES.length, this.activeStageId + 1);
    if (this.activeStageId < CAREER_STAGES.length) {
      this.startCareerStage(nextId);
    } else {
      this.openCareer();
    }
  }

  public startEndless(): void {
    this.startGame('endless');
  }

  public retryCurrent(): void {
    if (this.mode === 'career') {
      this.startCareerStage(this.activeStageId);
    } else {
      this.startEndless();
    }
  }

  public openGarage(): void {
    this.audio.unlock();
    this.audio.setMusicMode('menu');
    this.deactivatePools();
    this.phase = 'garage';
    this.setSceneEnvironmentMode('studio');
    this.previewCarId = this.equippedCarId;
    this.previewPaintId = this.equippedPaintId;
    this.previewGlowId = this.equippedGlowId;
    this.previewRimId = this.equippedRimId;
    this.previewSpoilerId = this.equippedSpoilerId;
    this.playerX = 0;
    this.applyCurrentPreview();
    this.activeCarRig.group.position.set(0, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.set(0, Math.PI - 0.56, 0);
    this.activeCarRig.bodyTilt.rotation.set(0, 0, 0);
    this.emitSnapshot(true);
  }

  public closeGarage(): void {
    this.audio.setMusicMode('menu');
    this.phase = 'menu';
    this.deactivatePools();
    this.setSceneEnvironmentMode('studio');
    this.previewCarId = this.equippedCarId;
    this.previewPaintId = this.equippedPaintId;
    this.previewGlowId = this.equippedGlowId;
    this.previewRimId = this.equippedRimId;
    this.previewSpoilerId = this.equippedSpoilerId;
    this.playerX = 0;
    this.applyCurrentPreview();
    this.activeCarRig.group.position.set(0, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.set(0, Math.PI - 0.56, 0);
    this.activeCarRig.bodyTilt.rotation.set(0, 0, 0);
    this.emitSnapshot(true);
  }

  public previewCar(id: CarBodyStyle): void {
    this.audio.unlock();
    this.previewCarId = id;
    this.applyCurrentPreview();
    this.audio.playLaneShift();
    this.emitSnapshot(true);
  }

  public previewPaint(id: PaintId): void {
    this.audio.unlock();
    this.hasUserSelectedPaint = true;
    this.previewPaintId = id;
    this.applyCurrentPreview();
    this.audio.playLaneShift();
    this.emitSnapshot(true);
  }

  public previewGlow(id: GlowId): void {
    this.audio.unlock();
    this.previewGlowId = id;
    this.applyCurrentPreview();
    this.audio.playLaneShift();
    this.emitSnapshot(true);
  }

  public previewRim(id: RimStyleId): void {
    this.audio.unlock();
    this.previewRimId = id;
    this.applyCurrentPreview();
    this.audio.playLaneShift();
    this.emitSnapshot(true);
  }

  public previewSpoiler(id: SpoilerStyleId): void {
    this.audio.unlock();
    this.previewSpoilerId = id;
    this.applyCurrentPreview();
    this.audio.playLaneShift();
    this.emitSnapshot(true);
  }

  public unlockOrEquipCar(id: CarBodyStyle): boolean {
    this.audio.unlock();
    const spec = this.getCarSpec(id);
    this.previewCarId = id;
    this.applyCurrentPreview();

    if (this.unlockedCarIds.includes(id)) {
      this.equippedCarId = id;
      this.saveGarageState();
      this.audio.playCoin();
      this.emitSnapshot(true);
      return true;
    }

    if (this.totalCoins >= spec.price) {
      this.totalCoins -= spec.price;
      this.unlockedCarIds = [...this.unlockedCarIds, id];
      this.equippedCarId = id;
      this.saveGarageState();
      this.audio.playLevelUp();
      this.spawnBurst(0, 0.9, PLAYER_Z, 16, 'gold');
      this.emitSnapshot(true);
      return true;
    }

    return false;
  }

  public unlockOrEquipPaint(id: PaintId): boolean {
    this.audio.unlock();
    this.hasUserSelectedPaint = true;
    const opt = PAINT_OPTIONS.find((p) => p.id === id) ?? PAINT_OPTIONS[0];
    this.previewPaintId = id;
    this.applyCurrentPreview();

    if (this.unlockedPaintIds.includes(id)) {
      this.equippedPaintId = id;
      this.saveGarageState();
      this.audio.playCoin();
      this.emitSnapshot(true);
      return true;
    }

    if (this.totalCoins >= opt.price) {
      this.totalCoins -= opt.price;
      this.unlockedPaintIds = [...this.unlockedPaintIds, id];
      this.equippedPaintId = id;
      this.saveGarageState();
      this.audio.playLevelUp();
      this.spawnBurst(0, 0.9, PLAYER_Z, 12, 'gold');
      this.emitSnapshot(true);
      return true;
    }

    return false;
  }

  public unlockOrEquipGlow(id: GlowId): boolean {
    this.audio.unlock();
    const opt = GLOW_OPTIONS.find((g) => g.id === id) ?? GLOW_OPTIONS[0];
    this.previewGlowId = id;
    this.applyCurrentPreview();

    if (this.unlockedGlowIds.includes(id)) {
      this.equippedGlowId = id;
      this.saveGarageState();
      this.audio.playCoin();
      this.emitSnapshot(true);
      return true;
    }

    if (this.totalCoins >= opt.price) {
      this.totalCoins -= opt.price;
      this.unlockedGlowIds = [...this.unlockedGlowIds, id];
      this.equippedGlowId = id;
      this.saveGarageState();
      this.audio.playLevelUp();
      this.spawnBurst(0, 0.5, PLAYER_Z, 12, 'cyan');
      this.emitSnapshot(true);
      return true;
    }

    return false;
  }

  public unlockOrEquipRim(id: RimStyleId): boolean {
    this.audio.unlock();
    const opt = RIM_OPTIONS.find((r) => r.id === id) ?? RIM_OPTIONS[0];
    this.previewRimId = id;
    this.applyCurrentPreview();

    if (this.unlockedRimIds.includes(id)) {
      this.equippedRimId = id;
      this.saveGarageState();
      this.audio.playCoin();
      this.emitSnapshot(true);
      return true;
    }

    if (this.totalCoins >= opt.price) {
      this.totalCoins -= opt.price;
      this.unlockedRimIds = [...this.unlockedRimIds, id];
      this.equippedRimId = id;
      this.saveGarageState();
      this.audio.playLevelUp();
      this.spawnBurst(0, 0.5, PLAYER_Z, 12, 'gold');
      this.emitSnapshot(true);
      return true;
    }

    return false;
  }

  public unlockOrEquipSpoiler(id: SpoilerStyleId): boolean {
    this.audio.unlock();
    const opt = SPOILER_OPTIONS.find((s) => s.id === id) ?? SPOILER_OPTIONS[0];
    this.previewSpoilerId = id;
    this.applyCurrentPreview();

    if (this.unlockedSpoilerIds.includes(id)) {
      this.equippedSpoilerId = id;
      this.saveGarageState();
      this.audio.playCoin();
      this.emitSnapshot(true);
      return true;
    }

    if (this.totalCoins >= opt.price) {
      this.totalCoins -= opt.price;
      this.unlockedSpoilerIds = [...this.unlockedSpoilerIds, id];
      this.equippedSpoilerId = id;
      this.saveGarageState();
      this.audio.playLevelUp();
      this.spawnBurst(0, 1.3, 1.8, 12, 'gold');
      this.emitSnapshot(true);
      return true;
    }

    return false;
  }

  public buyUpgrade(stat: keyof UpgradeLevels): boolean {
    this.audio.unlock();
    const current = this.upgrades[stat];
    if (current >= 5) return false;
    const cost = UPGRADE_COSTS[current];
    if (this.totalCoins < cost) return false;

    this.totalCoins -= cost;
    this.upgrades = { ...this.upgrades, [stat]: current + 1 };
    this.saveGarageState();
    this.audio.playLevelUp();
    this.spawnBurst(0, 0.85, PLAYER_Z, 14, 'cyan');
    this.emitSnapshot(true);
    return true;
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.leftHeld = false;
    this.rightHeld = false;
    this.touchLeftHeld = false;
    this.touchRightHeld = false;
    this.touchNitroHeld = false;
    this.keyNitroHeld = false;
    this.nitroRequested = false;
    this.audio.updateEngine(0, false, false);
    this.audio.setMusicMode('off');
    this.emitSnapshot(true);
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.phase = 'playing';
    this.lastTime = performance.now();
    this.audio.setMusicMode('race');
    this.emitSnapshot(true);
  }

  public togglePause(): void {
    if (this.phase === 'playing') this.pauseGame();
    else if (this.phase === 'paused') this.resumeGame();
  }

  public returnToMenu(): void {
    this.saveGarageState();
    this.deactivatePools();
    this.phase = 'menu';
    this.cockpit.group.visible = false;
    this.activeCarRig.group.visible = true;
    this.setSceneEnvironmentMode('studio');
    this.leftHeld = false;
    this.rightHeld = false;
    this.touchLeftHeld = false;
    this.touchRightHeld = false;
    this.touchNitroHeld = false;
    this.keyNitroHeld = false;
    this.nitroRequested = false;
    this.nitroActive = false;
    this.playerX = 0;
    this.playerVX = 0;
    this.toast = null;
    this.applyCarAppearance(
      this.equippedCarId,
      this.equippedPaintId,
      this.equippedGlowId,
      this.equippedRimId,
      this.equippedSpoilerId,
    );
    this.activeCarRig.group.position.set(0, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.set(0, Math.PI - 0.56, 0);
    this.activeCarRig.bodyTilt.rotation.set(0, 0, 0);
    this.audio.updateEngine(0, false, false);
    this.audio.setMusicMode('menu');
    this.emitSnapshot(true);
  }

  public toggleMute(): boolean {
    const muted = this.audio.toggleMute();
    if (!muted) {
      this.audio.unlock();
    }
    this.emitSnapshot(true);
    return muted;
  }

  public startGame(mode: GameMode = 'endless', stageId?: number): void {
    this.audio.unlock();
    this.deactivatePools();
    this.mode = mode;
    this.lastAutoBiomeIdx = 0;
    if (mode === 'career' && stageId !== undefined) {
      this.activeStageId = stageId;
      const stage = this.getActiveStage();
      this.raceBiome = stage.theme;
    } else {
      this.raceBiome = this.trackTheme;
    }

    this.studioGroup.visible = false;
    this.highwayGroup.visible = true;
    this.applyTrackTheme(this.raceBiome);
    this.applyCarAppearance(
      this.equippedCarId,
      this.equippedPaintId,
      this.equippedGlowId,
      this.equippedRimId,
      this.equippedSpoilerId,
    );

    const spec = this.getCarSpec(this.equippedCarId);
    const speedBonus = 1 + this.upgrades.speed * 0.035;
    this.phase = 'launching';
    this.launchTimer = 0;
    // Always start each race in Chase View as default; CAM button toggles to Cockpit View
    this.cameraMode = 'chase';
    this.cameraBlend = 0;
    this.cockpit.group.visible = false;
    this.activeCarRig.group.visible = true;
    this.audio.playLaunchRev();
    this.audio.setMusicMode('race');
    this.score = 0;
    this.isNewBest = false;
    this.runCoins = 0;
    this.distanceM = 0;
    this.overtakes = 0;
    this.level = 1;
    this.nearMisses = 0;
    this.combo = 0;
    this.comboTimer = 0;

    this.playerX = 0;
    this.playerVX = 0;
    this.targetLane = 1;
    this.laneSnapActive = false;
    this.steerAngle = 0;
    this.bodyRoll = 0;
    this.bodyPitch = 0;
    this.carYaw = 0;
    this.crashSpin = 0;
    this.hitstopTimer = 0;
    this.smokeSpawnTimer = 0;

    this.baseSpeed = 30 * spec.speedMult * speedBonus;
    this.speed = this.baseSpeed;
    this.nitro = 48;
    this.nitroActive = false;
    this.nitroRequested = this.keyNitroHeld || this.touchNitroHeld;

    this.spawnTimer = 0.55;
    this.coinTimer = 0.85;
    this.camShake = 0;
    this.camRoll = 0;
    this.toast = null;

    this.activeCarRig.group.position.set(0, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.set(0, 0, 0);
    this.activeCarRig.bodyTilt.rotation.set(0, 0, 0);

    // Seed inviting opening traffic & coins from pool
    this.spawnCoinLine(0, -34, 4);
    this.activateTraffic('sedan', 0, -78);
    this.activateTraffic('suv', 2, -120);

    if (mode === 'career') {
      const stage = this.getActiveStage();
      this.showToast(`Level ${stage.id}: ${stage.title}`, 'amber');
    } else {
      this.showToast('Go!', 'cyan');
    }
    this.emitSnapshot(true);
  }

  private deactivatePools(): void {
    for (const t of this.trafficPool) {
      t.active = false;
      t.rig.group.visible = false;
    }
    for (const c of this.coinPool) {
      c.active = false;
      c.mesh.visible = false;
    }
    for (const s of this.sparkPool) {
      s.active = false;
      s.mesh.visible = false;
    }
    for (const m of this.smokePool) {
      m.active = false;
      m.mesh.visible = false;
    }
    for (const sk of this.skidPool) {
      sk.active = false;
      sk.mesh.visible = false;
    }
  }

  private showToast(text: string, tone: HudToast['tone']): void {
    this.toast = { id: this.toastIdCounter++, text, tone };
    window.clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => {
      this.toast = null;
      this.emitSnapshot(true);
    }, 1150);
  }

  private pickTrafficKind(): TrafficKind {
    const r = Math.random();
    if (this.level >= 2 && r < 0.14) return 'truck';
    if (r < 0.28) return 'van';
    if (r < 0.48) return 'suv';
    if (r < 0.65) return 'sports';
    return 'sedan';
  }

  private getLaneSpeedRatio(kind: TrafficKind): number {
    switch (kind) {
      case 'sports':
        return 0.56 + Math.random() * 0.1;
      case 'sedan':
        return 0.44 + Math.random() * 0.1;
      case 'suv':
        return 0.39 + Math.random() * 0.08;
      case 'van':
        return 0.33 + Math.random() * 0.07;
      case 'truck':
        return 0.26 + Math.random() * 0.06;
    }
  }

  private isLaneClearNear(lane: number, z: number, minGap: number): boolean {
    for (const t of this.trafficPool) {
      if (t.active && t.lane === lane && Math.abs(t.z - z) < minGap) {
        return false;
      }
    }
    return true;
  }

  private activateTraffic(kind: TrafficKind, lane: number, z: number): boolean {
    // Grab matching inactive car from pool (or any inactive car if desired kind is all in use)
    let slot = this.trafficPool.find((t) => !t.active && t.kind === kind);
    if (!slot) slot = this.trafficPool.find((t) => !t.active);
    if (!slot) return false;

    slot.active = true;
    slot.lane = lane;
    slot.x = LANE_CENTERS[lane];
    slot.z = z;
    slot.speedRatio = this.getLaneSpeedRatio(slot.kind);
    slot.nearMissed = false;
    slot.overtaken = false;
    slot.rig.group.position.set(slot.x, 0, slot.z);
    slot.rig.group.visible = true;
    return true;
  }

  private spawnTrafficWave(): void {
    const candidateLanes = [0, 1, 2];
    const blockedCount = candidateLanes.filter((l) => !this.isLaneClearNear(l, SPAWN_Z, 38)).length;
    if (blockedCount >= 2) return;

    const freeLanes = candidateLanes.filter((l) => this.isLaneClearNear(l, SPAWN_Z, 28));
    if (freeLanes.length === 0) return;

    for (let i = freeLanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = freeLanes[i];
      freeLanes[i] = freeLanes[j];
      freeLanes[j] = tmp;
    }

    const maxInWave =
      this.level >= 2 && Math.random() < 0.42 + Math.min(0.28, this.level * 0.04) ? 2 : 1;
    const finalCount = Math.max(1, Math.min(maxInWave, 2 - blockedCount, freeLanes.length));

    for (let i = 0; i < finalCount; i++) {
      const lane = freeLanes[i];
      const kind = this.pickTrafficKind();
      this.activateTraffic(kind, lane, SPAWN_Z - i * (4 + Math.random() * 14));
    }
  }

  private spawnCoinLine(lane: number, startZ: number, count: number): void {
    const x = LANE_CENTERS[lane];
    for (let i = 0; i < count; i++) {
      const z = startZ - i * 4.4;
      const blocked = this.trafficPool.some(
        (t) =>
          t.active &&
          Math.abs(t.x - x) < t.rig.halfW + 0.9 &&
          Math.abs(t.z - z) < t.rig.halfL + 1.4,
      );
      if (blocked) continue;

      const slot = this.coinPool.find((c) => !c.active);
      if (!slot) return;
      slot.active = true;
      slot.x = x;
      slot.z = z;
      slot.phase = i * 0.5;
      slot.mesh.position.set(x, 0.95, z);
      slot.mesh.visible = true;
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    tone: 'gold' | 'spark' | 'cyan' | 'debris',
  ): void {
    const mat =
      tone === 'gold'
        ? this.sparkMatGold
        : tone === 'cyan'
          ? this.sparkMatCyan
          : tone === 'debris'
            ? this.sparkMatDebris
            : this.sparkMatSpark;

    for (let i = 0; i < count; i++) {
      const slot = this.sparkPool[this.sparkCursor];
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkPool.length;

      slot.active = true;
      slot.mesh.material = mat;
      slot.scale0 = tone === 'debris' ? 0.9 + Math.random() * 1.4 : 0.65 + Math.random() * 0.75;
      slot.mesh.position.set(x, y, z);
      slot.mesh.scale.setScalar(slot.scale0);
      slot.mesh.visible = true;

      const angle = Math.random() * Math.PI * 2;
      const mag = (tone === 'debris' ? 5 : 3.8) + Math.random() * 9.5;
      slot.vx = Math.cos(angle) * mag;
      slot.vy = 2.6 + Math.random() * (tone === 'debris' ? 8 : 5.5);
      slot.vz = Math.sin(angle) * mag + (tone === 'spark' ? 7 : 2);
      slot.life = 0;
      slot.maxLife = (tone === 'debris' ? 0.85 : 0.42) + Math.random() * 0.22;
      slot.gravity = tone === 'debris' ? 18 : 11;
      slot.spin = (Math.random() - 0.5) * 14;
    }
  }

  private spawnTireSmoke(x: number, z: number, sideDir: number): void {
    const slot = this.smokePool[this.smokeCursor];
    this.smokeCursor = (this.smokeCursor + 1) % this.smokePool.length;

    slot.active = true;
    slot.life = 0;
    slot.maxLife = 0.45 + Math.random() * 0.2;
    slot.scale0 = 0.55 + Math.random() * 0.35;
    slot.vx = sideDir * (0.8 + Math.random() * 1.2);
    slot.vy = 0.9 + Math.random() * 0.8;
    slot.vz = this.speed * 0.24;
    slot.mesh.position.set(x, 0.26, z);
    slot.mesh.scale.setScalar(slot.scale0);
    slot.mesh.rotation.z = Math.random() * Math.PI;
    slot.mat.opacity = 0.5;
    slot.mesh.visible = true;
  }

  private spawnSkidMark(x: number, z: number, yawAngle: number): void {
    const slot = this.skidPool[this.skidCursor];
    this.skidCursor = (this.skidCursor + 1) % this.skidPool.length;
    slot.active = true;
    slot.life = 0;
    slot.maxLife = 1.35;
    slot.z = z;
    slot.mesh.position.set(x, 0.018, z);
    slot.mesh.rotation.y = yawAngle;
    slot.mat.opacity = 0.62;
    slot.mesh.visible = true;
  }

  private triggerCrash(impactX: number, impactZ: number): void {
    if (this.phase !== 'playing') return;
    this.phase = 'gameover';
    this.nitroActive = false;
    this.nitroRequested = false;
    this.touchLeftHeld = false;
    this.touchRightHeld = false;
    this.touchNitroHeld = false;
    this.hitstopTimer = 0.08;
    this.crashSpin = (impactX > this.playerX ? -1 : 1) * 4.4;
    this.camShake = 0.95;

    this.spawnBurst(impactX, 0.85, impactZ, 26, 'spark');
    this.spawnBurst(impactX, 1.0, impactZ, 12, 'debris');
    this.audio.playCrash();
    this.audio.updateEngine(0, false, false);
    this.audio.setMusicMode('off');

    const roundedScore = Math.floor(this.score);
    if (roundedScore > this.bestScore) {
      this.bestScore = roundedScore;
      this.isNewBest = true;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // ignore storage errors
      }
    }

    this.saveGarageState();
    this.toast = null;
    this.emitSnapshot(true);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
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

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    if (!this.contextLost) {
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
    }

    if (now - this.lastUiEmit > 60) {
      this.emitSnapshot(false);
      this.lastUiEmit = now;
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private update(dt: number): void {
    this.elapsed += dt;

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      dt *= 0.22;
    }

    if (this.phase === 'paused') {
      this.audio.updateEngine(0, false, false);
      return;
    }

    if (this.phase === 'intro') {
      this.updateIntro(dt);
    } else if (this.phase === 'menu' || this.phase === 'career') {
      this.updateMenu(dt);
    } else if (this.phase === 'garage') {
      this.updateGarage(dt);
    } else if (this.phase === 'launching') {
      this.updateLaunching(dt);
    } else if (this.phase === 'playing') {
      this.updatePlaying(dt);
    } else if (this.phase === 'stagecomplete') {
      this.updateStageComplete(dt);
    } else {
      this.updateGameOver(dt);
    }

    if (this.highwayGroup.visible) {
      this.updateRoadside(dt);
    }
    this.updatePools(dt);
    this.updateSpeedLines(dt);
  }

  private updateIntro(dt: number): void {
    // 2.5s smooth cinematic camera sweep around the supercar before Main Menu fades in
    this.speed = 0;
    this.introTimer += dt;
    this.cockpit.group.visible = false;
    this.activeCarRig.group.visible = true;
    this.activeCarRig.group.position.set(0, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.set(0, Math.PI - 0.56, 0);
    this.activeCarRig.bodyTilt.rotation.set(0, 0, 0);

    if (!this.introRevPlayed && this.introTimer >= 0.08) {
      this.introRevPlayed = true;
      this.audio.playIntroRev();
    }

    const t = Math.min(1, this.introTimer / this.INTRO_DURATION);
    const ease = 1 - Math.pow(1 - t, 3);

    // Sweeping low side-front arc rising smoothly into the hero front-3/4 angle
    const aspect = Math.max(0.5, this.camera.aspect || 16 / 9);
    const endRadius = aspect < 1.0 ? 10.6 : aspect < 1.35 ? 9.1 : 8.2;
    const radius = THREE.MathUtils.lerp(5.4, endRadius, ease);
    const angle = THREE.MathUtils.lerp(-1.25, 0.14, ease);
    const camY = THREE.MathUtils.lerp(0.95, 2.02, ease);
    this.camera.fov = THREE.MathUtils.lerp(54, 44, ease);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(Math.sin(angle) * radius, camY, Math.cos(angle) * radius);
    this.camera.lookAt(0, THREE.MathUtils.lerp(0.45, 0.68, ease), 0);

    // Headlight & underglow flare pulse during intro rev
    const ugMat = this.activeCarRig.underGlow.material as THREE.MeshBasicMaterial;
    ugMat.color.setHex(this.activeCarRig.underGlowBaseColor);
    ugMat.opacity = 0.65 + Math.sin(this.introTimer * 8) * 0.2;
    this.activeCarRig.taillightMaterial.emissiveIntensity = 3.5;
    this.activeCarRig.brakeStripMaterial.emissiveIntensity = 2.0;

    this.sunLight.position.set(6, 14, 12);
    this.sunLight.target.position.set(0, 0, 0);

    if (this.introTimer >= this.INTRO_DURATION) {
      this.camX = this.camera.position.x;
      this.camY = this.camera.position.y;
      this.camZ = this.camera.position.z;
      this.camFov = this.camera.fov;
      this.phase = 'menu';
      this.emitSnapshot(true);
    }
  }

  private updateLaunching(dt: number): void {
    // Smooth 1.05s front-3/4 -> behind-the-car camera sweep as the supercar launches onto the highway
    this.launchTimer += dt;
    const t = Math.min(1, this.launchTimer / this.LAUNCH_DURATION);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const launchSpeed = THREE.MathUtils.lerp(12, this.baseSpeed, ease);
    this.speed = launchSpeed;
    const distStep = this.speed * dt;
    this.scrollRoad(distStep);

    this.activeCarRig.group.visible = true;
    this.cockpit.group.visible = false;
    this.activeCarRig.group.position.set(0, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.set(0, 0, 0);
    this.activeCarRig.bodyTilt.rotation.x = THREE.MathUtils.lerp(0.055, 0.008, ease);

    const wheelSpinDelta = distStep / (this.activeCarRig.wheelRadius ?? 0.36);
    for (const w of this.activeCarRig.wheels) w.rotation.x -= wheelSpinDelta;
    for (const f of this.activeCarRig.nitroFlames) {
      f.visible = t < 0.85;
      if (f.visible) {
        f.scale.set(0.9 + Math.random() * 0.25, 0.9 + Math.random() * 0.25, 0.85 + Math.random() * 0.6);
      }
    }

    // Sweep smoothly around right side from front-3/4 (-0.75 * PI) behind the rear wing (0)
    const angle = THREE.MathUtils.lerp(2.05, 0, ease);
    const radius = THREE.MathUtils.lerp(7.6, 9.2, ease);
    const camX = Math.sin(angle) * radius;
    const camZ = Math.cos(angle) * radius;
    const camY = THREE.MathUtils.lerp(1.9, this.cameraMode === 'hood' ? 1.4 : 4.5, ease);
    this.camera.fov = THREE.MathUtils.lerp(48, this.cameraMode === 'hood' ? 66 : 58, ease);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(0, 0.9, THREE.MathUtils.lerp(0, -14, ease));

    this.sunLight.position.set(this.sunOffsetX, this.sunOffsetY, this.sunOffsetZ);
    this.sunLight.target.position.set(0, 0, -10);
    this.audio.updateEngine(this.speed / 40, true, false);

    if (this.launchTimer >= this.LAUNCH_DURATION) {
      this.camX = this.camera.position.x;
      this.camY = this.camera.position.y;
      this.camZ = this.camera.position.z;
      this.camFov = this.camera.fov;
      this.phase = 'playing';
      const isHood = this.cameraMode === 'hood';
      this.cockpit.group.visible = isHood;
      this.activeCarRig.group.visible = !isHood;
      this.emitSnapshot(true);
    }
  }

  private updateMenu(dt: number): void {
    // Dark Garage Studio showroom with front-3/4 view showcasing glowing LED headlights & metallic paint
    this.speed = 0;
    this.cockpit.group.visible = false;
    this.activeCarRig.group.visible = true;
    this.playerX = THREE.MathUtils.damp(this.playerX, 0, 5, dt);
    this.activeCarRig.group.position.set(this.playerX, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.set(0, Math.PI - 0.56, 0);
    this.activeCarRig.bodyTilt.rotation.set(0, 0, 0);

    for (const f of this.activeCarRig.nitroFlames) f.visible = false;
    const ugMat = this.activeCarRig.underGlow.material as THREE.MeshBasicMaterial;
    ugMat.color.setHex(this.activeCarRig.underGlowBaseColor);
    ugMat.opacity = 0.72 + Math.sin(this.elapsed * 2.4) * 0.1;
    this.activeCarRig.taillightMaterial.emissiveIntensity = 3.2;
    this.activeCarRig.brakeStripMaterial.emissiveIntensity = 1.6;

    // Low-angle hero front-arc sway framed tightly inside the enclosed studio dome
    const aspect = Math.max(0.5, this.camera.aspect || 16 / 9);
    const radius = aspect < 1.0 ? 10.2 : aspect < 1.35 ? 8.6 : 7.6;
    const angle = Math.sin(this.elapsed * 0.24) * 0.34 + 0.16;
    const targetCamX = Math.sin(angle) * radius;
    const targetCamZ = Math.cos(angle) * radius;
    const targetCamY = 1.68 + Math.sin(this.elapsed * 0.38) * 0.12;

    this.camX = THREE.MathUtils.damp(this.camX, targetCamX, 3.2, dt);
    this.camY = THREE.MathUtils.damp(this.camY, targetCamY, 3.2, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, targetCamZ, 3.2, dt);
    this.camFov = THREE.MathUtils.damp(this.camFov, 42, 3.2, dt);
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(this.camX, this.camY, this.camZ);
    this.camera.lookAt(0, 0.72, 0);

    this.sunLight.position.set(6, 14, 12);
    this.sunLight.target.position.set(0, 0, 0);

    this.audio.updateEngine(0, false, false);
  }

  private updateGarage(dt: number): void {
    // Full-car unclipped showcase camera angled & pulled back cleanly for 16:9 & mobile
    this.speed = 0;
    this.playerX = THREE.MathUtils.damp(this.playerX, 0, 6, dt);
    this.activeCarRig.group.position.set(0, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.y += dt * 0.34;
    this.activeCarRig.bodyTilt.rotation.set(0, 0, 0);

    for (const f of this.activeCarRig.nitroFlames) f.visible = false;
    const ugMat = this.activeCarRig.underGlow.material as THREE.MeshBasicMaterial;
    ugMat.color.setHex(this.activeCarRig.underGlowBaseColor);
    ugMat.opacity = 0.68 + Math.sin(this.elapsed * 2.8) * 0.1;
    this.activeCarRig.taillightMaterial.emissiveIntensity = 3.2;

    const aspect = Math.max(0.5, this.camera.aspect || 16 / 9);
    // Guarantee entire car (front splitter to rear wing) fits comfortably above bottom dock
    const dist = aspect < 0.85 ? 12.2 : aspect < 1.25 ? 10.2 : 8.8;
    const targetCamX = dist * 0.38;
    const targetCamZ = dist * 0.92;
    const targetCamY = aspect < 1.0 ? 3.25 : 2.7;

    this.camX = THREE.MathUtils.damp(this.camX, targetCamX, 4.5, dt);
    this.camY = THREE.MathUtils.damp(this.camY, targetCamY, 4.5, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, targetCamZ, 4.5, dt);
    this.camFov = THREE.MathUtils.damp(this.camFov, aspect < 1.0 ? 50 : 46, 4.5, dt);
    this.camera.fov = this.camFov;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(this.camX, this.camY, this.camZ);
    // Aiming slightly below chassis center elevates the entire car above the bottom Garage tray!
    this.camera.lookAt(0, aspect < 1.0 ? -0.35 : -0.22, 0);

    this.sunLight.position.set(8, 16, 10);
    this.sunLight.target.position.set(0, 0, 0);

    this.audio.updateEngine(0, false, false);
  }

  private updateStageComplete(dt: number): void {
    this.speed = THREE.MathUtils.damp(this.speed, 16, 2.2, dt);
    this.scrollRoad(this.speed * dt);
    for (const f of this.activeCarRig.nitroFlames) f.visible = false;
    this.activeCarRig.bodyTilt.rotation.z = THREE.MathUtils.damp(
      this.activeCarRig.bodyTilt.rotation.z,
      0,
      5,
      dt,
    );
    const orbitX = Math.sin(this.elapsed * 0.55) * 7.8;
    const orbitZ = Math.cos(this.elapsed * 0.55) * 7.8;
    this.camera.position.set(this.playerX + orbitX, 3.1, orbitZ);
    this.camera.lookAt(this.playerX, 0.9, 0);
    this.audio.updateEngine(0, false, false);
  }

  private triggerStageComplete(): void {
    const stage = this.getActiveStage();
    this.phase = 'stagecomplete';
    this.nitroActive = false;
    this.nitroRequested = false;
    this.touchLeftHeld = false;
    this.touchRightHeld = false;
    this.touchNitroHeld = false;

    const firstClear = !this.completedStageIds.includes(stage.id);
    if (firstClear) {
      this.completedStageIds = [...this.completedStageIds, stage.id];
      this.totalCoins += stage.rewardCoins;
    } else {
      this.totalCoins += Math.round(stage.rewardCoins * 0.4);
    }

    const roundedScore = Math.floor(this.score);
    if (roundedScore > this.bestScore) {
      this.bestScore = roundedScore;
      this.isNewBest = true;
      try {
        localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
      } catch {
        // ignore storage errors
      }
    }

    this.saveGarageState();
    this.spawnBurst(this.playerX, 1.3, PLAYER_Z, 24, 'gold');
    this.spawnBurst(this.playerX, 1.1, PLAYER_Z, 16, 'cyan');
    this.audio.playLevelUp();
    this.audio.updateEngine(0, false, false);
    this.audio.setMusicMode('menu');
    this.toast = null;
    this.emitSnapshot(true);
  }

  private updatePlaying(dt: number): void {
    const spec = this.getCarSpec(this.equippedCarId);
    const speedBonus = 1 + this.upgrades.speed * 0.035;
    const nitroBonus = 1 + this.upgrades.nitro * 0.08;
    const handlingBonus = 1 + this.upgrades.handling * 0.05;
    const activeStage = this.mode === 'career' ? this.getActiveStage() : null;

    // 1. Progressive speed levels scaled by equipped car & upgrades
    const targetLevel = 1 + Math.floor(this.distanceM / 380);
    if (targetLevel > this.level) {
      this.level = targetLevel;
      this.audio.playLevelUp();
      this.showToast(`Level ${this.level}`, 'amber');
    }

    this.baseSpeed =
      Math.min(62, 30 + (this.level - 1) * 4.2 + this.distanceM * 0.0045) *
      spec.speedMult *
      speedBonus;

    // 2. Nitro boost state machine scaled by equipped car & upgrades
    if (this.nitroRequested && this.nitro > 0 && (this.nitroActive || this.nitro >= 14)) {
      if (!this.nitroActive) {
        this.nitroActive = true;
        this.audio.playNitroStart();
        this.camShake = Math.max(this.camShake, 0.18);
      }
      const drainRate = 27 / (spec.nitroMult * nitroBonus);
      this.nitro = Math.max(0, this.nitro - drainRate * dt);
      if (this.nitro <= 0.1) {
        this.nitro = 0;
        this.nitroActive = false;
      }
    } else {
      this.nitroActive = false;
    }

    const desiredSpeed = this.nitroActive ? this.baseSpeed * 1.42 : this.baseSpeed;
    this.speed = THREE.MathUtils.damp(this.speed, desiredSpeed, this.nitroActive ? 5.2 : 3.2, dt);

    const distStep = this.speed * dt;
    this.distanceM += distStep * 0.9;
    const mult = (this.nitroActive ? 2 : 1) * (1 + Math.min(4, this.combo) * 0.15);
    this.score += distStep * 1.35 * mult;

    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }

    // Automatic outdoor biome transitions during Free Drive so every run stays fresh
    if (this.mode === 'endless') {
      const biomeStep = Math.floor(this.distanceM / AUTO_BIOME_INTERVAL_M);
      if (biomeStep > this.lastAutoBiomeIdx) {
        this.lastAutoBiomeIdx = biomeStep;
        const startIdx = Math.max(0, BIOME_ORDER.indexOf(this.trackTheme));
        const nextBiome = BIOME_ORDER[(startIdx + biomeStep) % BIOME_ORDER.length];
        this.raceBiome = nextBiome;
        this.applyTrackTheme(nextBiome);
        const label = TRACK_THEMES.find((t) => t.id === nextBiome)?.name ?? nextBiome;
        this.showToast(label, 'cyan');
        this.emitSnapshot(true);
      }
    }

    // Check distance-based Career stage completion
    if (activeStage && activeStage.goalType === 'distance' && this.distanceM >= activeStage.goalValue) {
      this.triggerStageComplete();
      return;
    }

    // 3. Responsive Continuous Steering + Quick-Tap Lane Switching
    if (this.leftHeld) this.holdLeftTime += dt;
    if (this.rightHeld) this.holdRightTime += dt;

    const sensMult = this.sensitivity === 'low' ? 0.78 : this.sensitivity === 'high' ? 1.32 : 1.0;
    const freeSteerThreshold = 0.025;
    const steerSpeed = (this.nitroActive ? 14.8 : 12.6) * spec.handlingMult * handlingBonus * sensMult;

    if (this.leftHeld && !this.rightHeld && this.holdLeftTime > freeSteerThreshold) {
      this.laneSnapActive = false;
      this.playerVX = THREE.MathUtils.damp(this.playerVX, -steerSpeed, 13, dt);
      this.playerX += this.playerVX * dt;
    } else if (this.rightHeld && !this.leftHeld && this.holdRightTime > freeSteerThreshold) {
      this.laneSnapActive = false;
      this.playerVX = THREE.MathUtils.damp(this.playerVX, steerSpeed, 13, dt);
      this.playerX += this.playerVX * dt;
    } else if (this.laneSnapActive) {
      const targetX = LANE_CENTERS[this.targetLane];
      const diff = targetX - this.playerX;
      this.playerVX = THREE.MathUtils.damp(
        this.playerVX,
        THREE.MathUtils.clamp(diff * 9.2 * spec.handlingMult * handlingBonus * sensMult, -15 * sensMult, 15 * sensMult),
        14,
        dt,
      );
      this.playerX += this.playerVX * dt;
      if (Math.abs(diff) < 0.05 && Math.abs(this.playerVX) < 0.6) {
        this.playerX = targetX;
        this.playerVX = 0;
        this.laneSnapActive = false;
      }
    } else {
      this.playerVX = THREE.MathUtils.damp(this.playerVX, 0, 12, dt);
      this.playerX += this.playerVX * dt;
    }

    // Guardrail bounce with metallic spark burst
    let grazingBarrier = false;
    if (this.playerX < -ROAD_MAX_X) {
      this.playerX = -ROAD_MAX_X;
      grazingBarrier = true;
      if (this.playerVX < -1.8) {
        this.spawnBurst(-ROAD_MAX_X - 1.0, 0.55, PLAYER_Z, 5, 'spark');
        this.camShake = Math.max(this.camShake, 0.14);
      }
      this.playerVX = Math.max(0, -this.playerVX * 0.25);
    } else if (this.playerX > ROAD_MAX_X) {
      this.playerX = ROAD_MAX_X;
      grazingBarrier = true;
      if (this.playerVX > 1.8) {
        this.spawnBurst(ROAD_MAX_X + 1.0, 0.55, PLAYER_Z, 5, 'spark');
        this.camShake = Math.max(this.camShake, 0.14);
      }
      this.playerVX = Math.min(0, -this.playerVX * 0.25);
    }

    // Drifting tire smoke puffs & dark asphalt skid marks when weaving/steering sharply at speed
    this.smokeSpawnTimer -= dt;
    this.skidSpawnTimer -= dt;
    const isDriftingHard = Math.abs(this.playerVX) > 4.2;
    if (isDriftingHard && this.smokeSpawnTimer <= 0) {
      this.smokeSpawnTimer = 0.045;
      const sideSign = this.playerVX > 0 ? -1 : 1;
      this.spawnTireSmoke(this.playerX - 0.96, PLAYER_Z + 1.48, sideSign);
      this.spawnTireSmoke(this.playerX + 0.96, PLAYER_Z + 1.48, sideSign);
    }
    if (isDriftingHard && this.skidSpawnTimer <= 0) {
      this.skidSpawnTimer = 0.022;
      const skidAngle = Math.atan2(this.playerVX, Math.max(12, this.speed));
      this.spawnSkidMark(this.playerX - 0.98, PLAYER_Z + 1.38, -skidAngle);
      this.spawnSkidMark(this.playerX + 0.98, PLAYER_Z + 1.38, -skidAngle);
    }

    // Car kinematics (body roll, pitch squat, yaw, turning wheels)
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, -this.playerVX * 0.038, 14, dt);
    this.bodyRoll = THREE.MathUtils.damp(this.bodyRoll, this.playerVX * 0.012, 10, dt);
    this.carYaw = THREE.MathUtils.damp(this.carYaw, -this.playerVX * 0.016, 12, dt);
    this.bodyPitch = THREE.MathUtils.damp(this.bodyPitch, this.nitroActive ? 0.036 : 0.008, 7, dt);

    this.activeCarRig.group.position.set(this.playerX, 0, PLAYER_Z);
    this.activeCarRig.group.rotation.y = this.carYaw;
    this.activeCarRig.bodyTilt.rotation.z = this.bodyRoll;
    this.activeCarRig.bodyTilt.rotation.x = this.bodyPitch;

    for (const p of this.activeCarRig.frontWheelPivots) p.rotation.y = this.steerAngle;
    const wheelSpinDelta = distStep / (this.activeCarRig.wheelRadius ?? 0.36);
    for (const w of this.activeCarRig.wheels) w.rotation.x -= wheelSpinDelta;
    if (
      this.activeCarRig.steeringWheel &&
      this.activeCarRig.steeringAxis &&
      this.activeCarRig.steeringBaseQuat
    ) {
      this.tmpSteerQuat.setFromAxisAngle(this.activeCarRig.steeringAxis, this.steerAngle * 4.5);
      this.activeCarRig.steeringWheel.quaternion
        .copy(this.activeCarRig.steeringBaseQuat)
        .multiply(this.tmpSteerQuat);
    }

    // Dual-exhaust blue core / orange outer Nitro flames + bright sparks + underglow intensity
    for (const flame of this.activeCarRig.nitroFlames) {
      flame.visible = this.nitroActive;
      if (this.nitroActive) {
        flame.scale.set(
          0.92 + Math.random() * 0.24,
          0.92 + Math.random() * 0.24,
          0.88 + Math.random() * 0.58,
        );
      }
    }
    this.nitroSparkTimer -= dt;
    if (this.nitroActive && this.nitroSparkTimer <= 0) {
      this.nitroSparkTimer = 0.04;
      const exhaustSide = Math.random() < 0.5 ? -0.42 : 0.42;
      this.spawnBurst(
        this.playerX + exhaustSide,
        0.32,
        PLAYER_Z + 2.55,
        1,
        Math.random() < 0.45 ? 'cyan' : 'spark',
      );
    }
    const ugMat = this.activeCarRig.underGlow.material as THREE.MeshBasicMaterial;
    if (this.nitroActive) {
      ugMat.color.setHex(0x28d8ff);
      ugMat.opacity = THREE.MathUtils.damp(ugMat.opacity, 0.78, 10, dt);
    } else {
      ugMat.color.setHex(this.activeCarRig.underGlowBaseColor);
      ugMat.opacity = THREE.MathUtils.damp(ugMat.opacity, 0.36, 6, dt);
    }

    // Realistic brake light flaring during hard steering / grazing barrier
    const hardManuever = isDriftingHard || grazingBarrier;
    this.activeCarRig.taillightMaterial.emissiveIntensity = this.nitroActive
      ? 3.8
      : hardManuever
        ? 4.6
        : 2.3;
    this.activeCarRig.brakeStripMaterial.emissiveIntensity = hardManuever ? 5.2 : 1.0;

    // 4. Scroll highway asphalt
    this.scrollRoad(distStep);

    // 5. Spawn pooled traffic & coin ribbons (tightened gently for Career stage boost)
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTrafficWave();
      const stageBoost = activeStage ? activeStage.trafficBoost * 0.34 : 0;
      const baseInterval = Math.max(0.52, 1.36 - (this.level - 1) * 0.1 - stageBoost);
      this.spawnTimer = baseInterval / (this.nitroActive ? 1.25 : 1) + Math.random() * 0.26;
    }

    this.coinTimer -= dt;
    if (this.coinTimer <= 0) {
      const lane = Math.floor(Math.random() * 3);
      this.spawnCoinLine(lane, SPAWN_Z + 12, 3 + Math.floor(Math.random() * 4));
      this.coinTimer = 2.4 + Math.random() * 2.0;
    }

    // 6. Update pooled traffic + collision, near-miss sparks & overtakes
    const pHalfW = 0.84;
    const pHalfL = 2.02;

    for (const t of this.trafficPool) {
      if (!t.active) continue;
      const trafficWorldSpeed = this.baseSpeed * t.speedRatio;
      const relSpeed = this.speed - trafficWorldSpeed;
      t.z += relSpeed * dt;
      t.rig.group.position.z = t.z;

      const spinDelta = (trafficWorldSpeed * dt) / 0.36;
      for (const w of t.rig.wheels) w.rotation.x -= spinDelta;

      const dx = Math.abs(this.playerX - t.x);
      const dz = Math.abs(PLAYER_Z - t.z);
      const hitW = pHalfW + t.rig.halfW - 0.12;
      const hitL = pHalfL + t.rig.halfL - 0.26;

      if (dx < hitW && dz < hitL) {
        this.triggerCrash((this.playerX + t.x) * 0.5, (PLAYER_Z + t.z) * 0.5);
        return;
      }

      if (!t.nearMissed && dz < hitL + 0.85 && dx >= hitW && dx < hitW + 1.52) {
        t.nearMissed = true;
        this.nearMisses += 1;
        this.combo += 1;
        this.comboTimer = 4.6;
        const bonus = 150 * Math.min(5, this.combo);
        this.score += bonus;
        const nitroGain = (22 + Math.min(12, this.combo * 2)) * spec.nitroMult * nitroBonus;
        this.nitro = Math.min(100, this.nitro + nitroGain);

        this.spawnBurst((this.playerX + t.x) * 0.5, 0.72, PLAYER_Z, 10, 'cyan');
        this.spawnBurst((this.playerX + t.x) * 0.5, 0.65, PLAYER_Z, 6, 'spark');
        this.audio.playNearMiss(this.combo);
        this.camShake = Math.max(this.camShake, 0.16);

        this.showToast(
          this.combo > 1 ? `Near Miss ×${this.combo} +${bonus}` : `Near Miss +${bonus}`,
          'cyan',
        );
      }

      if (!t.overtaken && t.z > PLAYER_Z + t.rig.halfL + 1.8) {
        t.overtaken = true;
        this.overtakes += 1;
        if (
          activeStage &&
          activeStage.goalType === 'overtake' &&
          this.overtakes >= activeStage.goalValue
        ) {
          this.triggerStageComplete();
          return;
        }
      }

      if (t.z > DESPAWN_Z) {
        t.active = false;
        t.rig.group.visible = false;
      }
    }

    // 7. Update pooled spinning coins with pickup magnetism
    for (const c of this.coinPool) {
      if (!c.active) continue;
      c.z += distStep;
      c.phase += dt * 4.2;

      const dx = this.playerX - c.x;
      const dz = PLAYER_Z - c.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < 9.8) {
        c.x += dx * Math.min(1, dt * 11.5);
        c.z += dz * Math.min(1, dt * 8.5);
      }

      c.mesh.position.set(c.x, 0.94 + Math.sin(c.phase) * 0.16, c.z);
      c.mesh.rotation.y += dt * 3.4;

      if (distSq < 2.7) {
        this.runCoins += 1;
        this.totalCoins += 1;
        this.score += this.nitroActive ? 100 : 50;
        this.nitro = Math.min(100, this.nitro + 4 * spec.nitroMult * nitroBonus);
        this.spawnBurst(c.x, 0.95, c.z, 7, 'gold');
        this.audio.playCoin();
        c.active = false;
        c.mesh.visible = false;
        continue;
      }

      if (c.z > DESPAWN_Z) {
        c.active = false;
        c.mesh.visible = false;
      }
    }

    // 8. Dynamic Camera: Third-Person Chase View vs First-Person Hood/Cockpit View
    const activeShake = this.camShake + (this.nitroActive ? 0.045 : 0);
    let shakeX = 0;
    let shakeY = 0;
    if (activeShake > 0.005) {
      shakeX = (Math.random() - 0.5) * activeShake;
      shakeY = (Math.random() - 0.5) * activeShake * 0.7;
    }
    this.camShake = THREE.MathUtils.damp(this.camShake, 0, 7.5, dt);

    // Smooth blend between Chase View (0) and Driver Cockpit View (1)
    const targetBlend = this.cameraMode === 'hood' ? 1 : 0;
    this.cameraBlend = THREE.MathUtils.damp(this.cameraBlend, targetBlend, 7.2, dt);

    const chaseFov = this.nitroActive ? 74 : 58 + Math.min(7, ((this.speed - 30) / 36) * 7);
    const cockpitFov = this.nitroActive ? 74 : 66 + Math.min(4, ((this.speed - 30) / 36) * 4);
    const desiredFov = THREE.MathUtils.lerp(chaseFov, cockpitFov, this.cameraBlend);
    this.camFov = THREE.MathUtils.damp(this.camFov, desiredFov, 7.5, dt);
    if (Math.abs(this.camera.fov - this.camFov) > 0.02) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }

    const chaseX = this.playerX * 0.68;
    const chaseY = this.nitroActive ? 4.05 : 4.5;
    const chaseZ = this.nitroActive ? 8.0 : 9.2;
    // Raised eye-level Cockpit camera so the yellow hood sits only at the very bottom edge (never blocking the road)
    const cockX = this.playerX;
    const cockY = 1.48;
    const cockZ = -0.35;

    const blendX = THREE.MathUtils.lerp(chaseX, cockX, this.cameraBlend);
    const blendY = THREE.MathUtils.lerp(chaseY, cockY, this.cameraBlend);
    const blendZ = THREE.MathUtils.lerp(chaseZ, cockZ, this.cameraBlend);

    this.camX = THREE.MathUtils.damp(this.camX, blendX, 9.5, dt);
    this.camY = THREE.MathUtils.damp(this.camY, blendY, 9.0, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, blendZ, 9.0, dt);

    const showCockpit = this.cameraBlend > 0.66;
    this.cockpit.group.visible = showCockpit;
    this.activeCarRig.group.visible = !showCockpit;

    const rollScale = showCockpit ? 0.0022 : 0.0042;
    this.camRoll = THREE.MathUtils.damp(this.camRoll, -this.playerVX * rollScale, 8.5, dt);
    const shakeScale = showCockpit ? 0.32 : 1.0;

    this.camera.position.set(
      this.camX + shakeX * shakeScale,
      this.camY + shakeY * shakeScale,
      this.camZ,
    );
    const lookX = THREE.MathUtils.lerp(this.playerX * 0.52, this.playerX + this.playerVX * 0.08, this.cameraBlend);
    const lookY = THREE.MathUtils.lerp(0.95, 1.32, this.cameraBlend);
    const lookZ = THREE.MathUtils.lerp(-14, -56, this.cameraBlend);
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.rotation.z += this.camRoll;

    if (showCockpit) {
      this.cockpit.updateDisplay(
        Math.max(0, Math.round(this.speed * 3.85)),
        this.nitro,
        this.nitroActive,
        this.steerAngle,
        this.raceBiome,
      );
    }

    this.sunLight.position.set(this.playerX + this.sunOffsetX, this.sunOffsetY, this.sunOffsetZ);
    this.sunLight.target.position.set(this.playerX, 0, -10);

    this.audio.updateEngine(this.speed / 40, true, this.nitroActive);
  }

  private updateGameOver(dt: number): void {
    this.cockpit.group.visible = false;
    this.activeCarRig.group.visible = true;
    this.speed = THREE.MathUtils.damp(this.speed, 0, 3.2, dt);
    this.scrollRoad(this.speed * dt);

    this.activeCarRig.group.rotation.y += this.crashSpin * dt;
    this.crashSpin = THREE.MathUtils.damp(this.crashSpin, 0, 3.6, dt);
    this.activeCarRig.bodyTilt.rotation.z = THREE.MathUtils.damp(
      this.activeCarRig.bodyTilt.rotation.z,
      0.16,
      5,
      dt,
    );

    for (const f of this.activeCarRig.nitroFlames) f.visible = false;
    (this.activeCarRig.underGlow.material as THREE.MeshBasicMaterial).opacity = 0.22;

    let shakeX = 0;
    let shakeY = 0;
    if (this.camShake > 0.01) {
      shakeX = (Math.random() - 0.5) * this.camShake;
      shakeY = (Math.random() - 0.5) * this.camShake * 0.7;
      this.camShake = THREE.MathUtils.damp(this.camShake, 0, 4.5, dt);
    }

    this.camZ = THREE.MathUtils.damp(this.camZ, 11.4, 2.2, dt);
    this.camY = THREE.MathUtils.damp(this.camY, 5.4, 2.2, dt);
    this.camera.position.set(this.camX + shakeX, this.camY + shakeY, this.camZ);
    this.camera.lookAt(this.playerX * 0.7, 0.9, -2);
  }

  private scrollRoad(deltaDist: number): void {
    const uvShift = deltaDist / (ROAD_LENGTH / 10);
    this.textures.roadColor.offset.y += uvShift;
    this.textures.roadBump.offset.y += uvShift * 2;
    this.textures.roadRoughness.offset.y += uvShift;
    this.textures.guardrailColor.offset.x += deltaDist / (ROAD_LENGTH / 24);
    this.textures.terrainColor.offset.y += deltaDist / ((ROAD_LENGTH + 120) / 22);
    this.textures.concreteSidewalk.offset.y += deltaDist / (ROAD_LENGTH / 34);
    this.textures.curbStone.offset.y += deltaDist / (ROAD_LENGTH / 28);
    this.textures.grassVerge.offset.y += deltaDist / (ROAD_LENGTH / 42);
    this.textures.snowGround.offset.y += deltaDist / (ROAD_LENGTH / 42);
    this.textures.beachSand.offset.y += deltaDist / ((ROAD_LENGTH + 120) / 44);
    this.textures.cityPlaza.offset.y += deltaDist / (ROAD_LENGTH / 42);
  }

  private updateRoadside(dt: number): void {
    const dist = this.speed * dt;
    const lampSpan = LAMP_COUNT * LAMP_SPACING;
    for (const l of this.lamps) {
      l.z += dist;
      if (l.z > DESPAWN_Z) l.z -= lampSpan;
      l.group.position.z = l.z;
    }

    const postSpan = POST_COUNT * POST_SPACING;
    for (const p of this.posts) {
      p.z += dist;
      if (p.z > DESPAWN_Z) p.z -= postSpan;
      p.group.position.z = p.z;
    }

    const treeSpan = ROAD_LENGTH - 15;
    for (const t of this.trees) {
      t.z += dist;
      if (t.z > DESPAWN_Z) t.z -= treeSpan;
      t.group.position.z = t.z;
    }

    const gantrySpan = GANTRY_COUNT * GANTRY_SPACING;
    for (const g of this.gantries) {
      g.z += dist;
      if (g.z > DESPAWN_Z) g.z -= gantrySpan;
      g.group.position.z = g.z;
    }

    const landmarkSpan = ROAD_LENGTH - 10;
    if (this.canyonGroup.visible) {
      for (const c of this.canyonCliffs) {
        c.z += dist;
        if (c.z > DESPAWN_Z) c.z -= landmarkSpan;
        c.group.position.z = c.z;
      }
    }
    if (this.valleyGroup.visible) {
      for (const v of this.valleyHills) {
        v.z += dist;
        if (v.z > DESPAWN_Z) v.z -= landmarkSpan;
        v.group.position.z = v.z;
      }
    }
    if (this.alpineGroup.visible) {
      for (const a of this.alpinePeaks) {
        a.z += dist;
        if (a.z > DESPAWN_Z) a.z -= landmarkSpan;
        a.group.position.z = a.z;
      }
    }

    // Scroll steel suspension bridges on ALL 4 tracks
    const bridgeSpan = 336;
    for (const bp of this.bridgePylons) {
      bp.z += dist;
      if (bp.z > DESPAWN_Z) bp.z -= bridgeSpan;
      bp.group.position.z = bp.z;
    }
  }

  private updatePools(dt: number): void {
    // Sparks & crash debris
    for (const p of this.sparkPool) {
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.08, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += p.spin * dt;
      p.mesh.rotation.y += p.spin * dt;
      const ratio = 1 - p.life / p.maxLife;
      p.mesh.scale.setScalar(p.scale0 * ratio);
    }

    // Drift tire smoke puffs
    for (const s of this.smokePool) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      s.mesh.position.z += s.vz * dt;
      s.mesh.lookAt(this.camera.position);
      const t = s.life / s.maxLife;
      s.mesh.scale.setScalar(s.scale0 * (1 + t * 2.1));
      s.mat.opacity = 0.44 * (1 - t);
    }

    // Scroll & fade dynamic asphalt skid marks
    const skidScroll = this.phase === 'playing' ? this.speed * dt : 0;
    for (const sk of this.skidPool) {
      if (!sk.active) continue;
      sk.life += dt;
      sk.z += skidScroll;
      sk.mesh.position.z = sk.z;
      if (sk.life >= sk.maxLife || sk.z > DESPAWN_Z) {
        sk.active = false;
        sk.mesh.visible = false;
        continue;
      }
      sk.mat.opacity = 0.62 * (1 - sk.life / sk.maxLife);
    }
  }

  private updateSpeedLines(dt: number): void {
    if (this.speedLines.length === 0) return;
    const mat = this.speedLines[0].mesh.material as THREE.MeshBasicMaterial;
    const targetOp = this.phase === 'playing' && this.nitroActive ? 0.52 : 0;
    mat.opacity = THREE.MathUtils.damp(mat.opacity, targetOp, 8, dt);

    if (mat.opacity < 0.01) return;

    for (const sl of this.speedLines) {
      sl.z += this.speed * 2.3 * sl.speedMult * dt;
      if (sl.z > 14) {
        sl.z = -75 - Math.random() * 25;
        sl.x = this.playerX + (Math.random() - 0.5) * 18;
        if (Math.abs(sl.x - this.playerX) < 2.2) {
          sl.x += sl.x >= this.playerX ? 3.0 : -3.0;
        }
        sl.y = 0.7 + Math.random() * 5.2;
      }
      sl.mesh.position.set(sl.x, sl.y, sl.z);
    }
  }

  private emitSnapshot(force: boolean): void {
    if (this.disposed && !force) return;
    const displaySpeedKmh =
      this.phase === 'menu' || this.phase === 'garage' || this.phase === 'career'
        ? 0
        : Math.max(0, Math.round(this.speed * 3.85));

    const stage = this.getActiveStage();
    const stageGoalProgress =
      stage.goalType === 'overtake' ? this.overtakes : Math.floor(this.distanceM);

    const isRaceView =
      this.phase === 'launching' ||
      this.phase === 'playing' ||
      this.phase === 'paused' ||
      this.phase === 'stagecomplete' ||
      this.phase === 'gameover';

    this.onSnapshot({
      phase: this.phase,
      mode: this.mode,
      cameraMode: this.cameraMode,
      trackTheme: isRaceView ? this.raceBiome : this.trackTheme,
      activeStageId: this.activeStageId,
      completedStageIds: this.completedStageIds,
      stageGoalProgress: Math.min(stage.goalValue, stageGoalProgress),
      stageGoalTarget: stage.goalValue,
      stageGoalType: stage.goalType,
      stageRewardCoins: stage.rewardCoins,
      overtakes: this.overtakes,
      score: Math.floor(this.score),
      bestScore: Math.max(this.bestScore, Math.floor(this.score)),
      runCoins: this.runCoins,
      totalCoins: this.totalCoins,
      speedKmh: displaySpeedKmh,
      level: this.level,
      distanceM: Math.floor(this.distanceM),
      nitro: Math.round(this.nitro),
      nitroActive: this.nitroActive,
      nearMisses: this.nearMisses,
      combo: this.combo,
      muted: this.audio.isMuted(),
      soundEnabled: this.audio.isSoundEnabled(),
      musicEnabled: this.audio.isMusicEnabled(),
      soundVolume: this.audio.getSoundVolume(),
      musicVolume: this.audio.getMusicVolume(),
      sensitivity: this.sensitivity,
      toast: this.toast,
      isNewBest: this.isNewBest,
      equippedCarId: this.equippedCarId,
      previewCarId: this.previewCarId,
      unlockedCarIds: this.unlockedCarIds,
      equippedPaintId: this.equippedPaintId,
      previewPaintId: this.previewPaintId,
      unlockedPaintIds: this.unlockedPaintIds,
      equippedGlowId: this.equippedGlowId,
      previewGlowId: this.previewGlowId,
      unlockedGlowIds: this.unlockedGlowIds,
      equippedRimId: this.equippedRimId,
      previewRimId: this.previewRimId,
      unlockedRimIds: this.unlockedRimIds,
      equippedSpoilerId: this.equippedSpoilerId,
      previewSpoilerId: this.previewSpoilerId,
      unlockedSpoilerIds: this.unlockedSpoilerIds,
      upgrades: this.upgrades,
    });
  }

  public dispose(): void {
    this.disposed = true;
    for (const cancel of this.cancelGlbLoads) {
      cancel();
    }
    this.cancelGlbLoads = [];
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.clearTimeout(this.toastTimeout);
    window.clearTimeout(this.initialReadyTimer);

    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    document.removeEventListener('visibilitychange', this.boundVisibility);

    this.audio.dispose();

    if (this.renderer) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('webglcontextlost', this.boundContextLost);
      canvas.removeEventListener('webglcontextrestored', this.boundContextRestored);
      if (canvas.parentElement === this.container) {
        this.container.removeChild(canvas);
      }
    }

    if (this.scene) {
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      this.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
            disposedGeos.add(mesh.geometry);
            mesh.geometry.dispose();
          }
          const m = mesh.material;
          if (Array.isArray(m)) {
            for (const mat of m) {
              if (mat && !disposedMats.has(mat)) {
                disposedMats.add(mat);
                mat.dispose();
              }
            }
          } else if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            m.dispose();
          }
        }
      });
    }

    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    disposeSharedCarAssets();
    this.cockpit?.dispose();
    this.textures?.dispose();
    this.renderer?.dispose();
  }
}
