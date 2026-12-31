export type GamePhase = 'intro' | 'menu' | 'career' | 'garage' | 'launching' | 'playing' | 'paused' | 'stagecomplete' | 'gameover';

export type GameMode = 'endless' | 'career';

export type CameraMode = 'chase' | 'hood';

export type TrackThemeId = 'route66' | 'valley' | 'alpine' | 'neon';

export type ControlSensitivity = 'low' | 'normal' | 'high';

export type TrafficKind = 'sedan' | 'suv' | 'sports' | 'van' | 'truck';

export type CarBodyStyle = 'apex' | 'vortex' | 'solaris' | 'phantom';

export type PaintId = 'red' | 'black' | 'blue' | 'yellow' | 'white';

export type GlowId = 'cyan' | 'crimson' | 'gold' | 'emerald' | 'violet';

export type RimStyleId = 'sport' | 'goldmesh' | 'stealth' | 'aero';

export type SpoilerStyleId = 'lip' | 'gt' | 'swan' | 'endurance';

export type CarClass = 'D' | 'C' | 'B' | 'A' | 'S';

export interface UpgradeLevels {
  speed: number; // 0..5
  nitro: number; // 0..5
  handling: number; // 0..5
}

export interface GarageCarSpec {
  id: CarBodyStyle;
  name: string;
  tagline: string;
  price: number;
  defaultSpoiler: SpoilerStyleId;
  paintHex: number;
  accentHex: number;
  swatch: string;
  speedRating: number;
  accelRating: number;
  handlingRating: number;
  nitroRating: number;
  speedMult: number;
  handlingMult: number;
  nitroMult: number;
}

export interface PaintOption {
  id: PaintId;
  name: string;
  hex: number;
  swatch: string;
  price: number;
}

export interface GlowOption {
  id: GlowId;
  name: string;
  hex: number;
  swatch: string;
  price: number;
}

export interface RimOption {
  id: RimStyleId;
  name: string;
  price: number;
  swatch: string;
}

export interface SpoilerOption {
  id: SpoilerStyleId;
  name: string;
  price: number;
}

export interface TrackThemeSpec {
  id: TrackThemeId;
  name: string;
  subtitle: string;
  swatch: string;
}

export interface CareerStage {
  id: number;
  title: string;
  theme: TrackThemeId;
  goalType: 'distance' | 'overtake';
  goalValue: number;
  rewardCoins: number;
  trafficBoost: number; // 0..1 difficulty scale
}

export const REWARDED_AD_COINS = 250;

export const TRACK_THEMES: TrackThemeSpec[] = [
  { id: 'route66', name: 'Route 66', subtitle: 'Desert canyon sunset', swatch: '#d98a3b' },
  { id: 'valley', name: 'Green Valley', subtitle: 'Lush hills & oaks', swatch: '#3ea65b' },
  { id: 'alpine', name: 'Alpine Snow', subtitle: 'Snowy mountain peaks', swatch: '#7dd3fc' },
  { id: 'neon', name: 'Neon Night', subtitle: 'Bridge & night glow', swatch: '#9b4dff' },
];

export const PAINT_OPTIONS: PaintOption[] = [
  { id: 'red', name: 'Red', hex: 0xd92334, swatch: '#d92334', price: 0 },
  { id: 'white', name: 'White', hex: 0xedf1f7, swatch: '#edf1f7', price: 350 },
  { id: 'black', name: 'Midnight Black', hex: 0x1a1e28, swatch: '#1a1e28', price: 450 },
  { id: 'blue', name: 'Electric Blue', hex: 0x1c6df0, swatch: '#1c6df0', price: 550 },
  { id: 'yellow', name: 'Neon Yellow', hex: 0xf2d618, swatch: '#f2d618', price: 750 },
];

export const GLOW_OPTIONS: GlowOption[] = [
  { id: 'cyan', name: 'Cyan', hex: 0x22e4ff, swatch: '#22e4ff', price: 0 },
  { id: 'crimson', name: 'Crimson', hex: 0xff3352, swatch: '#ff3352', price: 300 },
  { id: 'gold', name: 'Gold', hex: 0xffb824, swatch: '#ffb824', price: 400 },
  { id: 'emerald', name: 'Emerald', hex: 0x2cf5a8, swatch: '#2cf5a8', price: 450 },
  { id: 'violet', name: 'Violet', hex: 0xb855ff, swatch: '#b855ff', price: 600 },
];

export const RIM_OPTIONS: RimOption[] = [
  { id: 'sport', name: 'Sport 10', price: 0, swatch: '#cbd5e1' },
  { id: 'goldmesh', name: 'Gold Mesh', price: 500, swatch: '#e6b83e' },
  { id: 'stealth', name: 'Stealth 5', price: 750, swatch: '#2d3544' },
  { id: 'aero', name: 'Track Aero', price: 1100, swatch: '#38bdf8' },
];

export const SPOILER_OPTIONS: SpoilerOption[] = [
  { id: 'lip', name: 'Street Lip', price: 0 },
  { id: 'gt', name: 'GT Wing', price: 450 },
  { id: 'swan', name: 'Swan-Neck', price: 750 },
  { id: 'endurance', name: 'Aero Wing', price: 1200 },
];

export const UPGRADE_COSTS = [250, 500, 900, 1500, 2400];

export const GARAGE_CARS: GarageCarSpec[] = [
  {
    id: 'apex',
    name: 'Apex GT',
    tagline: 'Balanced street coupe',
    price: 0,
    defaultSpoiler: 'gt',
    paintHex: 0xd92334,
    accentHex: 0x22e4ff,
    swatch: '#d92334',
    speedRating: 58,
    accelRating: 60,
    handlingRating: 62,
    nitroRating: 54,
    speedMult: 1.0,
    handlingMult: 1.0,
    nitroMult: 1.0,
  },
  {
    id: 'vortex',
    name: 'Vortex RS',
    tagline: 'Agile widebody tuner',
    price: 1500,
    defaultSpoiler: 'swan',
    paintHex: 0x1c6df0,
    accentHex: 0x22e4ff,
    swatch: '#1c6df0',
    speedRating: 68,
    accelRating: 74,
    handlingRating: 78,
    nitroRating: 66,
    speedMult: 1.05,
    handlingMult: 1.12,
    nitroMult: 1.1,
  },
  {
    id: 'solaris',
    name: 'Solaris X',
    tagline: 'Twin-turbo hyper wedge',
    price: 4000,
    defaultSpoiler: 'swan',
    paintHex: 0xf2d618,
    accentHex: 0xffb824,
    swatch: '#f2d618',
    speedRating: 80,
    accelRating: 82,
    handlingRating: 75,
    nitroRating: 78,
    speedMult: 1.12,
    handlingMult: 1.1,
    nitroMult: 1.18,
  },
  {
    id: 'phantom',
    name: 'Phantom Z',
    tagline: 'Track-spec apex machine',
    price: 8500,
    defaultSpoiler: 'endurance',
    paintHex: 0x1a1e28,
    accentHex: 0x2cf5a8,
    swatch: '#1a1e28',
    speedRating: 88,
    accelRating: 86,
    handlingRating: 86,
    nitroRating: 84,
    speedMult: 1.18,
    handlingMult: 1.2,
    nitroMult: 1.26,
  },
];

export const CAREER_STAGES: CareerStage[] = [
  { id: 1, title: 'Desert Warmup', theme: 'route66', goalType: 'distance', goalValue: 750, rewardCoins: 200, trafficBoost: 0.0 },
  { id: 2, title: 'Canyon Dash', theme: 'route66', goalType: 'overtake', goalValue: 10, rewardCoins: 280, trafficBoost: 0.12 },
  { id: 3, title: 'Valley Cruise', theme: 'valley', goalType: 'distance', goalValue: 1200, rewardCoins: 360, trafficBoost: 0.24 },
  { id: 4, title: 'Oakwood Pass', theme: 'valley', goalType: 'overtake', goalValue: 14, rewardCoins: 450, trafficBoost: 0.34 },
  { id: 5, title: 'Frost Run', theme: 'alpine', goalType: 'distance', goalValue: 1550, rewardCoins: 560, trafficBoost: 0.44 },
  { id: 6, title: 'Glacier Drift', theme: 'alpine', goalType: 'overtake', goalValue: 18, rewardCoins: 680, trafficBoost: 0.56 },
  { id: 7, title: 'Midnight Bridge', theme: 'neon', goalType: 'distance', goalValue: 1900, rewardCoins: 800, trafficBoost: 0.66 },
  { id: 8, title: 'Neon Slalom', theme: 'neon', goalType: 'overtake', goalValue: 24, rewardCoins: 950, trafficBoost: 0.78 },
  { id: 9, title: 'Apex Finale', theme: 'neon', goalType: 'distance', goalValue: 2400, rewardCoins: 1150, trafficBoost: 0.92 },
];

export function computeEffectiveStats(spec: GarageCarSpec, upgrades: UpgradeLevels) {
  const speed = Math.min(100, spec.speedRating + upgrades.speed * 3);
  const accel = Math.min(100, spec.accelRating + upgrades.speed * 2 + upgrades.nitro * 2);
  const nitro = Math.min(100, spec.nitroRating + upgrades.nitro * 4);
  const handling = Math.min(100, spec.handlingRating + upgrades.handling * 4);
  const avg = (speed + accel + nitro + handling) / 4;
  let carClass: CarClass = 'D';
  if (avg >= 90) carClass = 'S';
  else if (avg >= 80) carClass = 'A';
  else if (avg >= 70) carClass = 'B';
  else if (avg >= 62) carClass = 'C';
  return { speed, accel, nitro, handling, carClass };
}

export interface HudToast {
  id: number;
  text: string;
  tone: 'gold' | 'cyan' | 'amber' | 'neutral';
}

export interface GameSnapshot {
  phase: GamePhase;
  mode: GameMode;
  cameraMode: CameraMode;
  trackTheme: TrackThemeId;
  activeStageId: number;
  completedStageIds: number[];
  stageGoalProgress: number;
  stageGoalTarget: number;
  stageGoalType: 'distance' | 'overtake';
  stageRewardCoins: number;
  overtakes: number;
  score: number;
  bestScore: number;
  runCoins: number;
  totalCoins: number;
  speedKmh: number;
  level: number;
  distanceM: number;
  nitro: number;
  nitroActive: boolean;
  nearMisses: number;
  combo: number;
  muted: boolean;
  soundEnabled: boolean;
  musicEnabled: boolean;
  soundVolume: number;
  musicVolume: number;
  sensitivity: ControlSensitivity;
  toast: HudToast | null;
  isNewBest: boolean;
  equippedCarId: CarBodyStyle;
  previewCarId: CarBodyStyle;
  unlockedCarIds: CarBodyStyle[];
  equippedPaintId: PaintId;
  previewPaintId: PaintId;
  unlockedPaintIds: PaintId[];
  equippedGlowId: GlowId;
  previewGlowId: GlowId;
  unlockedGlowIds: GlowId[];
  equippedRimId: RimStyleId;
  previewRimId: RimStyleId;
  unlockedRimIds: RimStyleId[];
  equippedSpoilerId: SpoilerStyleId;
  previewSpoilerId: SpoilerStyleId;
  unlockedSpoilerIds: SpoilerStyleId[];
  upgrades: UpgradeLevels;
}
