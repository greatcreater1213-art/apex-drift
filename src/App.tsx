import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flag,
  Home,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  PlayCircle,
  RotateCcw,
  RotateCw,
  Settings,
  Trophy,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { RacingEngine } from './game/engine';
import {
  CAREER_STAGES,
  GARAGE_CARS,
  GLOW_OPTIONS,
  PAINT_OPTIONS,
  REWARDED_AD_COINS,
  RIM_OPTIONS,
  SPOILER_OPTIONS,
  TRACK_THEMES,
  UPGRADE_COSTS,
  computeEffectiveStats,
  type CarBodyStyle,
  type CarClass,
  type ControlSensitivity,
  type GameSnapshot,
  type GlowId,
  type PaintId,
  type RimStyleId,
  type SpoilerStyleId,
  type TrackThemeId,
  type UpgradeLevels,
} from './game/types';

declare global {
  interface Window {
    triggerRewardedAd?: (onReward?: () => void) => Promise<boolean>;
  }
}

type GarageTab = 'cars' | 'paint' | 'rims' | 'spoiler' | 'upgrades' | 'glow';

const INITIAL_SNAPSHOT: GameSnapshot = {
  phase: 'intro',
  mode: 'endless',
  cameraMode: 'chase',
  trackTheme: 'route66',
  activeStageId: 1,
  completedStageIds: [],
  stageGoalProgress: 0,
  stageGoalTarget: 750,
  stageGoalType: 'distance',
  stageRewardCoins: 200,
  overtakes: 0,
  score: 0,
  bestScore: 0,
  runCoins: 0,
  totalCoins: 0,
  speedKmh: 0,
  level: 1,
  distanceM: 0,
  nitro: 48,
  nitroActive: false,
  nearMisses: 0,
  combo: 0,
  muted: false,
  soundEnabled: true,
  musicEnabled: true,
  soundVolume: 0.85,
  musicVolume: 0.55,
  sensitivity: 'normal',
  toast: null,
  isNewBest: false,
  equippedCarId: 'apex',
  previewCarId: 'apex',
  unlockedCarIds: ['apex'],
  equippedPaintId: 'red',
  previewPaintId: 'red',
  unlockedPaintIds: ['red'],
  equippedGlowId: 'cyan',
  previewGlowId: 'cyan',
  unlockedGlowIds: ['cyan'],
  equippedRimId: 'sport',
  previewRimId: 'sport',
  unlockedRimIds: ['sport'],
  equippedSpoilerId: 'gt',
  previewSpoilerId: 'gt',
  unlockedSpoilerIds: ['lip', 'gt'],
  upgrades: { speed: 0, nitro: 0, handling: 0 },
};

const CLASS_STYLES: Record<CarClass, { bg: string; border: string; text: string }> = {
  D: { bg: '#334155', border: '#64748b', text: '#e2e8f0' },
  C: { bg: '#1e3a5f', border: '#38bdf8', text: '#bae6fd' },
  B: { bg: '#134e4a', border: '#2dd4bf', text: '#99f6e4' },
  A: { bg: '#78350f', border: '#f59e0b', text: '#fde68a' },
  S: { bg: '#581c87', border: '#e879f9', text: '#f5d0fe' },
};

function ClassBadge({ carClass, size = 'lg' }: { carClass: CarClass; size?: 'sm' | 'lg' }) {
  const palette = CLASS_STYLES[carClass];
  return (
    <div
      className={`flex items-center justify-center rounded-lg border-2 font-display font-bold shrink-0 ${
        size === 'lg' ? 'h-12 w-12 text-2xl' : 'h-9 w-9 text-lg'
      }`}
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
        color: palette.text,
      }}
      aria-label={`Class ${carClass}`}
    >
      {carClass}
    </div>
  );
}

function StatBar({
  label,
  value,
  color,
  compact = false,
}: {
  label: string;
  value: number;
  color: string;
  compact?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between text-[10px] font-bold tracking-[0.08em]">
        <span className="text-slate-300 uppercase whitespace-nowrap">{label}</span>
        <span className="text-white tabular-nums">{value}</span>
      </div>
      <div className={`${compact ? 'h-1.5' : 'h-2'} w-full overflow-hidden rounded-full bg-white/12`}>
        <div
          className="h-full rounded-full transition-[width] duration-200"
          style={{ width: `${value}%`, backgroundColor: color }}
        />
      </div>
    </div>
  );
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot>(INITIAL_SNAPSHOT);
  const [garageTab, setGarageTab] = useState<GarageTab>('cars');
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [rotateHintDismissed, setRotateHintDismissed] = useState(false);

  const [leftPressed, setLeftPressed] = useState(false);
  const [rightPressed, setRightPressed] = useState(false);
  const [nitroPressed, setNitroPressed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showStudioSplash, setShowStudioSplash] = useState(true);
  const [studioSplashClosing, setStudioSplashClosing] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const [pauseView, setPauseView] = useState<'main' | 'settings'>('main');
  const [adOpen, setAdOpen] = useState(false);
  const [adCountdown, setAdCountdown] = useState(3);
  const adIntervalRef = useRef<number | null>(null);
  const adCallbackRef = useRef<(() => void) | null>(null);
  const splashRevealTimerRef = useRef<number | null>(null);
  const splashEndTimerRef = useRef<number | null>(null);

  const activePointersRef = useRef<Record<'left' | 'right' | 'nitro', Set<number>>>({
    left: new Set<number>(),
    right: new Set<number>(),
    nitro: new Set<number>(),
  });
  const activeTouchesRef = useRef<Record<'left' | 'right' | 'nitro', Set<number>>>({
    left: new Set<number>(),
    right: new Set<number>(),
    nitro: new Set<number>(),
  });
  const swipeStartRef = useRef<{ x: number; y: number; id: number; fired: boolean } | null>(null);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new RacingEngine(
      mount,
      (nextSnap) => {
        setSnap(nextSnap);
      },
      () => {
        setWebglUnavailable(true);
      },
      () => {
        // Start the 5-second splash screen timer ONLY after the 3D scene & car model load
        if (splashRevealTimerRef.current !== null || splashEndTimerRef.current !== null) return;
        splashRevealTimerRef.current = window.setTimeout(() => {
          engine.skipIntro();
          setStudioSplashClosing(true);
        }, 4400);
        splashEndTimerRef.current = window.setTimeout(() => {
          setShowStudioSplash(false);
        }, 5000);
      },
    );
    engineRef.current = engine;

    const runSimulatedRewardedAd = (onReward?: () => void): Promise<boolean> => {
      return new Promise((resolve) => {
        if (adIntervalRef.current !== null) {
          window.clearInterval(adIntervalRef.current);
          adIntervalRef.current = null;
        }
        adCallbackRef.current = onReward ?? null;
        setAdCountdown(3);
        setAdOpen(true);

        let left = 3;
        adIntervalRef.current = window.setInterval(() => {
          left -= 1;
          if (left <= 0) {
            if (adIntervalRef.current !== null) {
              window.clearInterval(adIntervalRef.current);
              adIntervalRef.current = null;
            }
            setAdOpen(false);
            const cb = adCallbackRef.current;
            adCallbackRef.current = null;
            cb?.();
            resolve(true);
          } else {
            setAdCountdown(left);
          }
        }, 850);
      });
    };

    window.triggerRewardedAd = runSimulatedRewardedAd;

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);

    const onWindowBlur = () => {
      for (const key of ['left', 'right', 'nitro'] as const) {
        activePointersRef.current[key].clear();
        activeTouchesRef.current[key].clear();
        engine.setTouchInput(key, false);
      }
      setLeftPressed(false);
      setRightPressed(false);
      setNitroPressed(false);
    };
    window.addEventListener('blur', onWindowBlur);

    return () => {
      if (splashRevealTimerRef.current !== null) {
        window.clearTimeout(splashRevealTimerRef.current);
        splashRevealTimerRef.current = null;
      }
      if (splashEndTimerRef.current !== null) {
        window.clearTimeout(splashEndTimerRef.current);
        splashEndTimerRef.current = null;
      }
      if (adIntervalRef.current !== null) {
        window.clearInterval(adIntervalRef.current);
        adIntervalRef.current = null;
      }
      if (window.triggerRewardedAd === runSimulatedRewardedAd) {
        delete window.triggerRewardedAd;
      }
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('blur', onWindowBlur);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleDismissStudioSplash = () => {
    if (splashRevealTimerRef.current !== null) {
      window.clearTimeout(splashRevealTimerRef.current);
      splashRevealTimerRef.current = null;
    }
    if (splashEndTimerRef.current !== null) {
      window.clearTimeout(splashEndTimerRef.current);
      splashEndTimerRef.current = null;
    }
    setStudioSplashClosing(true);
    setShowStudioSplash(false);
    engineRef.current?.skipIntro();
  };

  const handleWatchRewardedAd = () => {
    if (adOpen) return;
    const reward = () => {
      engineRef.current?.addRewardCoins(REWARDED_AD_COINS);
    };
    if (window.triggerRewardedAd) {
      void window.triggerRewardedAd(reward);
    } else {
      reward();
    }
  };

  const clearTouchVisuals = () => {
    for (const key of ['left', 'right', 'nitro'] as const) {
      activePointersRef.current[key].clear();
      activeTouchesRef.current[key].clear();
      engineRef.current?.setTouchInput(key, false);
    }
    setLeftPressed(false);
    setRightPressed(false);
    setNitroPressed(false);
  };

  const handleSkipIntro = () => {
    engineRef.current?.skipIntro();
  };

  const handleStartEndless = () => {
    clearTouchVisuals();
    engineRef.current?.startEndless();
  };

  const handleOpenCareer = () => {
    clearTouchVisuals();
    engineRef.current?.openCareer();
  };

  const handleCloseCareer = () => {
    engineRef.current?.closeCareer();
  };

  const handleStartStage = (stageId: number) => {
    clearTouchVisuals();
    engineRef.current?.startCareerStage(stageId);
  };

  const handleNextStage = () => {
    clearTouchVisuals();
    engineRef.current?.startNextCareerStage();
  };

  const handleRetry = () => {
    clearTouchVisuals();
    engineRef.current?.retryCurrent();
  };

  const handleSelectTheme = (theme: TrackThemeId) => {
    engineRef.current?.setTrackTheme(theme);
  };

  const handleOpenGarage = () => {
    clearTouchVisuals();
    setGarageTab('cars');
    engineRef.current?.openGarage();
  };

  const handleCloseGarage = () => {
    engineRef.current?.closeGarage();
  };

  const handlePauseToggle = () => {
    clearTouchVisuals();
    setPauseView('main');
    engineRef.current?.togglePause();
  };

  const handlePauseRestart = () => {
    clearTouchVisuals();
    setPauseView('main');
    engineRef.current?.retryCurrent();
  };

  const handleToggleSoundEnabled = () => {
    engineRef.current?.setSoundEnabled(!snap.soundEnabled);
  };

  const handleToggleMusicEnabled = () => {
    engineRef.current?.setMusicEnabled(!snap.musicEnabled);
  };

  const handleSoundVolume = (vol: number) => {
    engineRef.current?.setSoundVolume(vol);
  };

  const handleMusicVolume = (vol: number) => {
    engineRef.current?.setMusicVolume(vol);
  };

  const handleSensitivity = (sens: ControlSensitivity) => {
    engineRef.current?.setSensitivity(sens);
  };

  const handleToggleCamera = () => {
    engineRef.current?.toggleCameraMode();
  };

  const handleReturnToMenu = () => {
    clearTouchVisuals();
    setPauseView('main');
    engineRef.current?.returnToMenu();
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  const handleToggleFullscreen = () => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const handleSelectCar = (id: CarBodyStyle) => engineRef.current?.previewCar(id);
  const handleSelectPaint = (id: PaintId) => engineRef.current?.previewPaint(id);
  const handleSelectGlow = (id: GlowId) => engineRef.current?.previewGlow(id);
  const handleSelectRim = (id: RimStyleId) => engineRef.current?.previewRim(id);
  const handleSelectSpoiler = (id: SpoilerStyleId) => engineRef.current?.previewSpoiler(id);
  const handleBuyUpgrade = (stat: keyof UpgradeLevels) => engineRef.current?.buyUpgrade(stat);

  const handleGaragePrimaryAction = () => {
    if (garageTab === 'cars') engineRef.current?.unlockOrEquipCar(snap.previewCarId);
    else if (garageTab === 'paint') engineRef.current?.unlockOrEquipPaint(snap.previewPaintId);
    else if (garageTab === 'rims') engineRef.current?.unlockOrEquipRim(snap.previewRimId);
    else if (garageTab === 'spoiler') engineRef.current?.unlockOrEquipSpoiler(snap.previewSpoilerId);
    else if (garageTab === 'glow') engineRef.current?.unlockOrEquipGlow(snap.previewGlowId);
  };

  const bindTouch = (control: 'left' | 'right' | 'nitro') => {
    const syncControl = () => {
      const active =
        activePointersRef.current[control].size > 0 ||
        activeTouchesRef.current[control].size > 0;
      if (control === 'left') setLeftPressed(active);
      else if (control === 'right') setRightPressed(active);
      else setNitroPressed(active);
      engineRef.current?.setTouchInput(control, active);
    };

    return {
      style: {
        touchAction: 'none' as const,
        WebkitTouchCallout: 'none' as const,
        WebkitUserSelect: 'none' as const,
        userSelect: 'none' as const,
      },
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        activePointersRef.current[control].add(e.pointerId);
        try {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        } catch {
          // ignore if capture unavailable on this mobile browser
        }
        syncControl();
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        activePointersRef.current[control].delete(e.pointerId);
        syncControl();
      },
      onPointerLeave: (e: React.PointerEvent<HTMLButtonElement>) => {
        if (e.pointerType === 'touch' && activeTouchesRef.current[control].size > 0) return;
        activePointersRef.current[control].delete(e.pointerId);
        syncControl();
      },
      onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
        activePointersRef.current[control].delete(e.pointerId);
        syncControl();
      },
      onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
        activePointersRef.current[control].delete(e.pointerId);
        syncControl();
      },
      onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          activeTouchesRef.current[control].add(e.changedTouches[i].identifier);
        }
        syncControl();
      },
      onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          activeTouchesRef.current[control].delete(e.changedTouches[i].identifier);
        }
        syncControl();
      },
      onTouchCancel: (e: React.TouchEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          activeTouchesRef.current[control].delete(e.changedTouches[i].identifier);
        }
        syncControl();
      },
      onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
      },
    };
  };

  const handleViewportTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (snap.phase !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    const t = e.changedTouches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY, id: t.identifier, fired: false };
  };

  const handleViewportTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || start.fired || snap.phase !== 'playing') return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier !== start.id) continue;
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        start.fired = true;
        engineRef.current?.laneShift(dx < 0 ? 'left' : 'right');
      }
      break;
    }
  };

  const handleViewportTouchEnd = () => {
    swipeStartRef.current = null;
  };

  const nitroReady = snap.nitro >= 14;
  const equippedCar = GARAGE_CARS.find((c) => c.id === snap.equippedCarId) ?? GARAGE_CARS[0];
  const previewCar = GARAGE_CARS.find((c) => c.id === snap.previewCarId) ?? GARAGE_CARS[0];
  const previewPaint = PAINT_OPTIONS.find((p) => p.id === snap.previewPaintId) ?? PAINT_OPTIONS[0];
  const previewGlow = GLOW_OPTIONS.find((g) => g.id === snap.previewGlowId) ?? GLOW_OPTIONS[0];
  const previewRim = RIM_OPTIONS.find((r) => r.id === snap.previewRimId) ?? RIM_OPTIONS[0];
  const previewSpoiler =
    SPOILER_OPTIONS.find((s) => s.id === snap.previewSpoilerId) ?? SPOILER_OPTIONS[0];

  const menuStats = computeEffectiveStats(equippedCar, snap.upgrades);
  const garageStats = computeEffectiveStats(previewCar, snap.upgrades);
  const activeStage = CAREER_STAGES.find((s) => s.id === snap.activeStageId) ?? CAREER_STAGES[0];
  const stageProgressPct = Math.min(
    100,
    Math.round((snap.stageGoalProgress / Math.max(1, snap.stageGoalTarget)) * 100),
  );

  // Compute primary SELECT / BUY button state for visual Garage tabs
  let actionLabel = 'SELECT';
  let actionPrice = 0;
  let actionIsEquipped = false;
  let actionCanAfford = true;
  let activeTitle = previewCar.name;
  let activeSubtitle = previewCar.tagline;

  if (garageTab === 'cars') {
    const unlocked = snap.unlockedCarIds.includes(previewCar.id);
    actionIsEquipped = snap.equippedCarId === previewCar.id;
    actionPrice = unlocked ? 0 : previewCar.price;
    actionCanAfford = unlocked || snap.totalCoins >= previewCar.price;
    actionLabel = actionIsEquipped ? 'SELECTED' : unlocked ? 'SELECT' : 'BUY';
    activeTitle = previewCar.name;
    activeSubtitle = '';
  } else if (garageTab === 'paint') {
    const unlocked = snap.unlockedPaintIds.includes(previewPaint.id);
    actionIsEquipped = snap.equippedPaintId === previewPaint.id;
    actionPrice = unlocked ? 0 : previewPaint.price;
    actionCanAfford = unlocked || snap.totalCoins >= previewPaint.price;
    actionLabel = actionIsEquipped ? 'SELECTED' : unlocked ? 'SELECT' : 'BUY';
    activeTitle = previewPaint.name;
    activeSubtitle = 'Paint';
  } else if (garageTab === 'rims') {
    const unlocked = snap.unlockedRimIds.includes(previewRim.id);
    actionIsEquipped = snap.equippedRimId === previewRim.id;
    actionPrice = unlocked ? 0 : previewRim.price;
    actionCanAfford = unlocked || snap.totalCoins >= previewRim.price;
    actionLabel = actionIsEquipped ? 'SELECTED' : unlocked ? 'SELECT' : 'BUY';
    activeTitle = previewRim.name;
    activeSubtitle = 'Rims';
  } else if (garageTab === 'spoiler') {
    const unlocked = snap.unlockedSpoilerIds.includes(previewSpoiler.id);
    actionIsEquipped = snap.equippedSpoilerId === previewSpoiler.id;
    actionPrice = unlocked ? 0 : previewSpoiler.price;
    actionCanAfford = unlocked || snap.totalCoins >= previewSpoiler.price;
    actionLabel = actionIsEquipped ? 'SELECTED' : unlocked ? 'SELECT' : 'BUY';
    activeTitle = previewSpoiler.name;
    activeSubtitle = 'Wing';
  } else if (garageTab === 'glow') {
    const unlocked = snap.unlockedGlowIds.includes(previewGlow.id);
    actionIsEquipped = snap.equippedGlowId === previewGlow.id;
    actionPrice = unlocked ? 0 : previewGlow.price;
    actionCanAfford = unlocked || snap.totalCoins >= previewGlow.price;
    actionLabel = actionIsEquipped ? 'SELECTED' : unlocked ? 'SELECT' : 'BUY';
    activeTitle = previewGlow.name;
    activeSubtitle = 'Glow';
  }

  return (
    <div
      className="relative h-dvh w-screen overflow-hidden bg-[#0a0f18] text-white select-none"
      onTouchStart={handleViewportTouchStart}
      onTouchMove={handleViewportTouchMove}
      onTouchEnd={handleViewportTouchEnd}
      onTouchCancel={handleViewportTouchEnd}
      onPointerDown={() => engineRef.current?.unlockAudio()}
    >
      {/* Dedicated isolated WebGL canvas container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="3D Highway Racing Viewport"
      />

      {/* WebGL unavailable fallback */}
      {webglUnavailable && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#0d1424] p-6">
          <div className="max-w-md rounded-xl border border-white/15 bg-slate-950/92 p-8 text-center">
            <h1 className="font-display text-3xl font-bold tracking-wider text-white">
              Apex Drift
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              WebGL is unavailable in this browser context. Please enable hardware acceleration or
              open the game in a modern browser with WebGL support.
            </p>
          </div>
        </div>
      )}

      {/* Top HUD Bar (hidden during cinematic intro & launch) */}
      {!webglUnavailable && snap.phase !== 'intro' && snap.phase !== 'launching' && (
        <header
          className={`pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between px-3 pt-2.5 sm:px-5 sm:pt-3.5 ${
            snap.phase === 'menu' ? 'menu-fade-in' : ''
          }`}
        >
          {/* Top-Left */}
          {snap.phase === 'garage' ? (
            <button
              type="button"
              onClick={handleCloseGarage}
              className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/82 px-3.5 py-2 text-xs sm:text-sm font-bold tracking-wider text-white transition-colors hover:border-amber-300/60 hover:bg-slate-900 active:scale-95 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>BACK</span>
            </button>
          ) : snap.phase === 'career' ? (
            <button
              type="button"
              onClick={handleCloseCareer}
              className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/82 px-3.5 py-2 text-xs sm:text-sm font-bold tracking-wider text-white transition-colors hover:border-amber-300/60 hover:bg-slate-900 active:scale-95 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>BACK</span>
            </button>
          ) : snap.phase === 'menu' ? (
            <div className="pointer-events-none flex items-center gap-2.5">
              <h1
                className="font-display text-2xl sm:text-3xl font-bold tracking-[0.12em] text-transparent bg-clip-text drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
                style={{
                  backgroundImage:
                    'linear-gradient(180deg, #ffffff 0%, #dce6f5 48%, #8f9eb5 76%, #f3f7fc 100%)',
                }}
              >
                APEX DRIFT
              </h1>
              <span className="hidden sm:inline-block rounded-md border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-slate-300 tabular-nums whitespace-nowrap">
                Best {snap.bestScore.toLocaleString()}
              </span>
            </div>
          ) : (
            <div className="pointer-events-auto flex items-start gap-2">
              {(snap.phase === 'playing' || snap.phase === 'paused') && (
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  aria-label={snap.phase === 'paused' ? 'Resume game' : 'Pause game'}
                  className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-white/20 bg-slate-950/78 text-white transition-colors hover:border-amber-300/60 hover:bg-slate-900 active:scale-95 shrink-0"
                >
                  {snap.phase === 'paused' ? (
                    <Play className="h-5 w-5 fill-white" aria-hidden="true" />
                  ) : (
                    <Pause className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              )}

              <div className="pointer-events-none rounded-xl border border-white/12 bg-slate-950/74 px-3 py-1.5 sm:px-3.5 sm:py-2 min-w-[140px]">
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-xl sm:text-2xl font-bold leading-none text-white tabular-nums">
                    {snap.score.toLocaleString()}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-medium text-slate-300 tabular-nums whitespace-nowrap">
                    {snap.distanceM} m
                  </span>
                </div>
                {snap.mode === 'career' ? (
                  <div className="mt-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-amber-300 tabular-nums whitespace-nowrap">
                      <span>Level {snap.activeStageId}</span>
                      <span>
                        {snap.stageGoalType === 'overtake'
                          ? `Pass ${snap.stageGoalProgress}/${snap.stageGoalTarget}`
                          : `${snap.stageGoalProgress}/${snap.stageGoalTarget} m`}
                      </span>
                    </div>
                    <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-[width] duration-150"
                        style={{ width: `${stageProgressPct}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-0.5 text-[10px] text-slate-400 tabular-nums whitespace-nowrap">
                    Best {snap.bestScore.toLocaleString()}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Top-Right: CAM Toggle (during race) + Coins + Mute */}
          <div className="pointer-events-auto flex items-center gap-2 shrink-0">
            {(snap.phase === 'playing' || snap.phase === 'paused') && (
              <button
                type="button"
                onClick={handleToggleCamera}
                aria-label={`Switch camera (${snap.cameraMode === 'chase' ? 'Chase' : 'Cockpit'} view)`}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-white/22 bg-slate-950/78 px-3 text-xs font-bold tracking-wider text-white transition-colors hover:border-cyan-300/70 hover:bg-slate-900 active:scale-95 whitespace-nowrap shrink-0"
              >
                <Camera className="h-4 w-4 text-cyan-300 shrink-0" aria-hidden="true" />
                <span>{snap.cameraMode === 'chase' ? 'CAM' : 'COCKPIT'}</span>
              </button>
            )}

            <div className="pointer-events-none flex items-center gap-1.5 rounded-xl border border-amber-300/32 bg-slate-950/78 px-3 py-2">
              <Coins className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
              <span className="font-display text-base sm:text-lg font-bold leading-none text-amber-300 tabular-nums">
                {snap.phase === 'playing' || snap.phase === 'paused'
                  ? snap.runCoins
                  : snap.totalCoins.toLocaleString()}
              </span>
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-950/78 text-white transition-colors hover:bg-slate-900 active:scale-95 shrink-0"
            >
              {snap.muted ? (
                <VolumeX className="h-5 w-5 text-slate-300" aria-hidden="true" />
              ) : (
                <Volume2 className="h-5 w-5 text-white" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-slate-950/78 text-white transition-colors hover:bg-slate-900 active:scale-95 shrink-0"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4.5 w-4.5 text-white" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>
      )}

      {/* Transient Event Callout */}
      {snap.phase === 'playing' && snap.toast && (
        <div
          key={snap.toast.id}
          className="hud-toast pointer-events-none fixed left-1/2 top-[19%] z-20 whitespace-nowrap rounded-lg border border-white/15 bg-slate-950/84 px-4 py-1 font-display text-sm sm:text-base font-bold tracking-wider"
          style={{
            color:
              snap.toast.tone === 'cyan'
                ? '#67e8f9'
                : snap.toast.tone === 'amber'
                  ? '#fcd34d'
                  : snap.toast.tone === 'gold'
                    ? '#fde047'
                    : '#f8fafc',
          }}
        >
          {snap.toast.text}
        </div>
      )}

      {/* Subtle Mobile Portrait Rotate Prompt (shown only on vertical mobile screens) */}
      {!webglUnavailable &&
        !rotateHintDismissed &&
        snap.phase !== 'intro' &&
        snap.phase !== 'launching' && (
          <div className="fixed left-1/2 top-14 z-40 hidden -translate-x-1/2 portrait:flex md:hidden items-center gap-2 rounded-full border border-amber-300/35 bg-slate-950/88 px-3.5 py-1.5 text-[11px] font-semibold text-amber-200 shadow-lg whitespace-nowrap">
            <RotateCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Rotate Phone for Best View</span>
            <button
              type="button"
              onClick={() => setRotateHintDismissed(true)}
              aria-label="Hide rotate tip"
              className="ml-0.5 rounded-full p-0.5 text-slate-400 hover:text-white"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}

      {/* 5-Second Studio Splash Intro ("ZENVOX STUDIO" PRESENTS — timer starts once 3D scene & car load) */}
      {showStudioSplash && !webglUnavailable && (
        <button
          type="button"
          onClick={handleDismissStudioSplash}
          aria-label="Skip studio intro"
          className={`studio-splash-backdrop fixed inset-0 z-[80] flex flex-col items-center justify-center overflow-hidden bg-[#05080f] px-6 focus:outline-none cursor-pointer ${
            studioSplashClosing ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {/* Ambient metallic studio glow */}
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 46%, rgba(56,189,248,0.16) 0%, rgba(15,23,42,0.28) 38%, rgba(5,8,15,1) 76%)',
            }}
            aria-hidden="true"
          />

          <div className="studio-splash-content pointer-events-none relative flex flex-col items-center">
            {/* Glowing Metallic Emblem */}
            <div className="relative mb-5 flex items-center justify-center">
              <div
                className="absolute h-28 w-28 sm:h-32 sm:w-32 rounded-full blur-2xl"
                style={{
                  background:
                    'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(245,158,11,0.18) 55%, rgba(0,0,0,0) 75%)',
                }}
                aria-hidden="true"
              />
              <svg
                viewBox="0 0 120 120"
                className="relative h-24 w-24 sm:h-28 sm:w-28 drop-shadow-[0_0_24px_rgba(56,189,248,0.5)]"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="zenvoxChrome" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="32%" stopColor="#cbd5e1" />
                    <stop offset="56%" stopColor="#64748b" />
                    <stop offset="82%" stopColor="#e2e8f0" />
                    <stop offset="100%" stopColor="#94a3b8" />
                  </linearGradient>
                  <linearGradient id="zenvoxEdge" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#7dd3fc" />
                    <stop offset="50%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#f59e0b" />
                  </linearGradient>
                  <linearGradient id="zenvoxCore" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#0f172a" />
                    <stop offset="100%" stopColor="#020617" />
                  </linearGradient>
                </defs>
                {/* Outer hexagonal metallic shield */}
                <polygon
                  points="60,8 106,33 106,87 60,112 14,87 14,33"
                  fill="url(#zenvoxCore)"
                  stroke="url(#zenvoxChrome)"
                  strokeWidth="4.5"
                />
                {/* Glowing inner rim */}
                <polygon
                  points="60,18 96,38 96,82 60,102 24,82 24,38"
                  fill="none"
                  stroke="url(#zenvoxEdge)"
                  strokeWidth="1.8"
                  opacity="0.9"
                />
                {/* Sleek sculpted "Z" monogram */}
                <path
                  d="M36 40 H84 V51 L53 69 H84 V80 H36 V69 L67 51 H36 Z"
                  fill="url(#zenvoxChrome)"
                />
                {/* Speed accent slash */}
                <line
                  x1="34"
                  y1="86"
                  x2="86"
                  y2="86"
                  stroke="#38bdf8"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  opacity="0.85"
                />
              </svg>
            </div>

            {/* Brushed Metallic Studio Title with animated sheen */}
            <div className="relative overflow-hidden px-3">
              <h1
                className="font-display text-3xl sm:text-5xl font-bold tracking-[0.26em] text-transparent bg-clip-text whitespace-nowrap drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)]"
                style={{
                  backgroundImage:
                    'linear-gradient(180deg, #ffffff 0%, #e2e8f0 42%, #94a3b8 68%, #f8fafc 100%)',
                }}
              >
                ZENVOX STUDIO
              </h1>
              <div
                className="studio-sheen pointer-events-none absolute inset-y-0 left-0 w-1/3"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.45) 50%, rgba(255,255,255,0) 100%)',
                }}
                aria-hidden="true"
              />
            </div>

            {/* Divider & Subtle PRESENTS Subtitle */}
            <div className="mt-3 flex items-center gap-3">
              <span className="h-px w-10 sm:w-14 bg-gradient-to-r from-transparent to-cyan-300/70" />
              <span className="text-[11px] sm:text-xs font-semibold tracking-[0.44em] text-slate-300/90 uppercase pl-[0.44em]">
                PRESENTS
              </span>
              <span className="h-px w-10 sm:w-14 bg-gradient-to-l from-transparent to-cyan-300/70" />
            </div>
          </div>

          <span className="pointer-events-none absolute bottom-7 sm:bottom-9 rounded-full border border-white/15 bg-slate-950/60 px-4 py-1 text-[10px] sm:text-[11px] font-bold tracking-[0.22em] text-slate-300/80 uppercase">
            TAP TO SKIP
          </span>
        </button>
      )}

      {/* Fallback cinematic intro overlay only if studio splash was dismissed before engine switched */}
      {!showStudioSplash && snap.phase === 'intro' && !webglUnavailable && (
        <button
          type="button"
          onClick={handleSkipIntro}
          aria-label="Skip intro"
          className="absolute inset-0 z-30 flex flex-col items-center justify-between bg-transparent px-6 py-10 sm:py-12 focus:outline-none cursor-pointer"
        >
          <div className="intro-title-reveal pointer-events-none flex flex-col items-center text-center">
            <h1
              className="font-display text-4xl sm:text-6xl font-bold tracking-[0.18em] text-transparent bg-clip-text drop-shadow-[0_6px_22px_rgba(0,0,0,0.85)]"
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #ffffff 0%, #dce6f5 48%, #8f9eb5 76%, #f3f7fc 100%)',
              }}
            >
              APEX DRIFT
            </h1>
          </div>

          <span className="pointer-events-none rounded-full border border-white/18 bg-slate-950/48 px-4 py-1 text-[11px] font-bold tracking-[0.18em] text-slate-200/85 uppercase">
            Tap to skip
          </span>
        </button>
      )}

      {/* 16:9 Dark Garage Studio Main Menu */}
      {snap.phase === 'menu' && !webglUnavailable && (
        <div className="menu-fade-in pointer-events-none absolute inset-0 z-20 flex flex-col justify-end p-3 sm:p-5 lg:p-6 sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* LEFT FLANK: Car Class Badge & 4 Simple Stat Bars */}
          <aside className="pointer-events-auto w-full sm:w-[238px] lg:w-[266px] rounded-2xl border border-white/15 bg-slate-950/80 p-3.5 sm:p-4 shadow-[0_16px_42px_rgba(0,0,0,0.55)]">
            <div className="flex items-center gap-3 pb-3 border-b border-white/10">
              <ClassBadge carClass={menuStats.carClass} size="lg" />
              <div className="font-display text-xl font-bold tracking-wider text-white truncate">
                {equippedCar.name}
              </div>
            </div>

            <div className="mt-3 space-y-2.5">
              <StatBar label="Top Speed" value={menuStats.speed} color="#f59e0b" />
              <StatBar label="Pickup" value={menuStats.accel} color="#38bdf8" />
              <StatBar label="Nitro" value={menuStats.nitro} color="#fb7185" />
              <StatBar label="Control" value={menuStats.handling} color="#34d399" />
            </div>
          </aside>

          {/* RIGHT FLANK: LEVELS, FREE DRIVE, GARAGE + 4-Biome Selector */}
          <aside className="pointer-events-auto mt-12 w-full sm:w-[248px] lg:w-[276px] flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleOpenCareer}
              className="flex w-full items-center justify-between rounded-xl border-2 border-amber-200/80 bg-amber-500 px-5 py-3.5 font-display text-xl sm:text-2xl font-bold tracking-[0.1em] text-slate-950 shadow-[0_0_26px_rgba(245,158,11,0.45),0_10px_26px_rgba(0,0,0,0.5)] transition-all hover:bg-amber-400 active:scale-95 whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5">
                <Trophy className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>LEVELS</span>
              </span>
              <span className="text-xs font-bold tracking-normal text-slate-900 tabular-nums">
                {snap.completedStageIds.length}/9
              </span>
            </button>

            <button
              type="button"
              onClick={handleStartEndless}
              className="flex w-full items-center justify-between rounded-xl border-2 border-cyan-300/75 bg-cyan-500 px-5 py-3.5 font-display text-xl sm:text-2xl font-bold tracking-[0.1em] text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.38),0_10px_24px_rgba(0,0,0,0.45)] transition-all hover:bg-cyan-400 active:scale-95 whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5">
                <Play className="h-5 w-5 fill-slate-950 shrink-0" aria-hidden="true" />
                <span>FREE DRIVE</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleOpenGarage}
              className="flex w-full items-center justify-between rounded-xl border border-white/25 bg-slate-950/84 px-5 py-3 font-display text-lg font-bold tracking-[0.08em] text-white shadow-[0_10px_24px_rgba(0,0,0,0.45)] transition-all hover:border-amber-300/70 hover:bg-slate-900 active:scale-95 whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5">
                <Wrench className="h-5 w-5 text-amber-300 shrink-0" aria-hidden="true" />
                <span>GARAGE</span>
              </span>
              <ChevronRight className="h-5 w-5 text-slate-400 shrink-0" aria-hidden="true" />
            </button>

            {/* Compact 4-Biome Selector */}
            <div className="rounded-xl border border-white/15 bg-slate-950/84 p-2 shadow-[0_10px_24px_rgba(0,0,0,0.45)]">
              <div className="grid grid-cols-2 gap-1.5">
                {TRACK_THEMES.map((t) => {
                  const active = snap.trackTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectTheme(t.id)}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-2 transition-all whitespace-nowrap active:scale-95 ${
                        active
                          ? 'border-cyan-300 bg-slate-800/95 text-white shadow-[0_0_12px_rgba(34,211,238,0.22)]'
                          : 'border-white/10 bg-slate-900/65 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white/30"
                        style={{ backgroundColor: t.swatch }}
                        aria-hidden="true"
                      />
                      <span className="text-[11px] font-bold tracking-wide truncate">{t.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Bottom-Left Small CREDITS Button */}
          <button
            type="button"
            onClick={() => setShowCredits(true)}
            className="pointer-events-auto fixed bottom-3 left-3 z-30 rounded-lg border border-white/18 bg-slate-950/76 px-2.5 py-1 text-[10px] font-bold tracking-[0.1em] text-slate-300 transition-colors hover:border-amber-300/60 hover:text-white active:scale-95 sm:bottom-4 sm:left-5"
          >
            CREDITS
          </button>
        </div>
      )}

      {/* Credits Attribution Popup (CC BY 4.0) */}
      {showCredits && snap.phase === 'menu' && !webglUnavailable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/68 p-4"
          onClick={() => setShowCredits(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl border border-white/18 bg-slate-950/96 p-5 shadow-[0_20px_50px_rgba(0,0,0,0.7)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <h2 className="font-display text-lg font-bold tracking-[0.1em] text-white">
                CREDITS
              </h2>
              <button
                type="button"
                onClick={() => setShowCredits(false)}
                aria-label="Close credits"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 transition-colors hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-200">
              {[
                'Mid-Engine Supercar',
                'Sixties Sports Coupe',
                'Electric Hypercar',
                'Ducktail Coupe',
              ].map((modelName) => (
                <li key={modelName} className="rounded-lg border border-white/8 bg-slate-900/65 px-3 py-2">
                  &ldquo;{modelName}&rdquo; by vinish.dev (
                  <a
                    href="https://vinish.dev/free-3d-models/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-cyan-300 underline hover:text-cyan-200"
                  >
                    https://vinish.dev/free-3d-models/
                  </a>
                  ), CC BY 4.0
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setShowCredits(false)}
              className="mt-4 w-full rounded-xl border border-amber-200/70 bg-amber-500 py-2 font-display text-sm font-bold tracking-[0.1em] text-slate-950 transition-colors hover:bg-amber-400 active:scale-95"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}

      {/* Levels Select (9 Progressive Levels across 3 Roads) */}
      {snap.phase === 'career' && !webglUnavailable && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-950/76 px-4 pt-16 pb-5">
          <div className="w-full max-w-4xl">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[0.1em] text-white">
                LEVELS
              </h2>
              <div className="text-sm font-bold text-amber-300 tabular-nums whitespace-nowrap">
                {snap.completedStageIds.length} / 9 Done
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
              {CAREER_STAGES.map((stage) => {
                const cleared = snap.completedStageIds.includes(stage.id);
                const unlocked =
                  stage.id === 1 || snap.completedStageIds.includes(stage.id - 1);
                const theme = TRACK_THEMES.find((t) => t.id === stage.theme) ?? TRACK_THEMES[0];

                return (
                  <button
                    key={stage.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => handleStartStage(stage.id)}
                    className={`flex flex-col justify-between rounded-xl border p-3 sm:p-3.5 text-left transition-all ${
                      cleared
                        ? 'border-emerald-400/60 bg-slate-900/90 hover:border-emerald-300 active:scale-[0.98]'
                        : unlocked
                          ? 'border-amber-300/60 bg-slate-900/90 hover:border-amber-200 hover:bg-slate-800/90 active:scale-[0.98]'
                          : 'border-white/10 bg-slate-950/75 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="font-display text-lg font-bold text-white tabular-nums">
                        Level {stage.id}
                      </span>
                      {cleared ? (
                        <Check className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
                      ) : !unlocked ? (
                        <Lock className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                      ) : (
                        <Flag className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                      )}
                    </div>

                    <div className="mt-1 font-display text-sm sm:text-base font-bold text-slate-100 truncate">
                      {stage.title}
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex items-center gap-1.5 text-slate-300 whitespace-nowrap">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: theme.swatch }}
                          aria-hidden="true"
                        />
                        {theme.name}
                      </span>
                      <span className="font-semibold text-cyan-300 tabular-nums whitespace-nowrap">
                        {stage.goalType === 'overtake'
                          ? `Pass ${stage.goalValue}`
                          : `${stage.goalValue} m`}
                      </span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-amber-300 tabular-nums">
                      <Coins className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>+{stage.rewardCoins}</span>
                      {cleared && <span className="ml-auto text-[10px] text-emerald-300">Done</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Garage Dock */}
      {snap.phase === 'garage' && !webglUnavailable && (
        <>
          {/* Compact Top-Left Class & Live Stats Card */}
          <div className="pointer-events-none fixed left-3 top-14 z-20 hidden sm:block sm:left-5 sm:top-16 w-[212px] rounded-xl border border-white/15 bg-slate-950/78 p-3">
            <div className="flex items-center gap-2.5 pb-2 border-b border-white/10">
              <ClassBadge carClass={garageStats.carClass} size="sm" />
              <div className="font-display text-base font-bold text-white truncate">
                {previewCar.name}
              </div>
            </div>
            <div className="mt-2 space-y-1.5">
              <StatBar label="Speed" value={garageStats.speed} color="#f59e0b" compact />
              <StatBar label="Pickup" value={garageStats.accel} color="#38bdf8" compact />
              <StatBar label="Nitro" value={garageStats.nitro} color="#fb7185" compact />
              <StatBar label="Control" value={garageStats.handling} color="#34d399" compact />
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center p-2.5 sm:p-3.5">
            <div className="pointer-events-auto w-full max-w-4xl rounded-2xl border border-white/15 bg-slate-950/90 px-3.5 py-2.5 sm:px-5 sm:py-3 shadow-[0_18px_46px_rgba(0,0,0,0.68)]">
              {/* Row 1: 6 Garage Tabs + Active Readout + Buy/Select Button */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
                <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-900/90 p-1">
                  {(
                    [
                      ['cars', 'Cars'],
                      ['paint', 'Paint'],
                      ['rims', 'Rims'],
                      ['spoiler', 'Wing'],
                      ['upgrades', 'Power'],
                      ['glow', 'Glow'],
                    ] as [GarageTab, string][]
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setGarageTab(tab)}
                      className={`rounded-md px-2.5 py-1.5 text-[11px] sm:text-xs font-bold tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                        garageTab === tab
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleWatchRewardedAd}
                  className="flex items-center gap-1.5 rounded-lg border border-amber-300/80 bg-gradient-to-r from-amber-500/25 to-emerald-500/25 px-2.5 py-1.5 text-[11px] font-bold tracking-wider text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.3)] transition-all hover:border-amber-200 hover:from-amber-500/35 hover:to-emerald-500/35 active:scale-95 whitespace-nowrap shrink-0"
                >
                  <PlayCircle className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">+{REWARDED_AD_COINS} FREE</span>
                </button>

                {garageTab !== 'upgrades' && (
                  <div className="flex items-center gap-2.5 ml-auto">
                    <div className="hidden md:flex items-baseline gap-1.5">
                      <span className="font-display text-base font-bold text-white whitespace-nowrap">
                        {activeTitle}
                      </span>
                      {activeSubtitle && (
                        <span className="text-[11px] text-slate-400 whitespace-nowrap">
                          · {activeSubtitle}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleGaragePrimaryAction}
                      disabled={actionIsEquipped || (!actionCanAfford && actionPrice > 0)}
                      className={`flex min-w-[122px] items-center justify-center gap-1.5 rounded-xl px-4 py-1.5 font-display text-sm sm:text-base font-bold tracking-wider transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                        actionIsEquipped
                          ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 cursor-default'
                          : actionPrice === 0
                            ? 'border border-amber-200/70 bg-amber-500 text-slate-950 hover:bg-amber-400'
                            : actionCanAfford
                              ? 'border border-cyan-300/70 bg-cyan-500 text-slate-950 hover:bg-cyan-400'
                              : 'border border-white/10 bg-slate-800/80 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {actionIsEquipped ? (
                        <>
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span>SELECTED</span>
                        </>
                      ) : actionPrice === 0 ? (
                        <span>{actionLabel}</span>
                      ) : (
                        <>
                          {!actionCanAfford && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
                          <span>BUY</span>
                          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="tabular-nums">{actionPrice}</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Row 2: Tab Grid */}
              {garageTab === 'cars' && (
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {GARAGE_CARS.map((car) => {
                    const unlocked = snap.unlockedCarIds.includes(car.id);
                    const equipped = snap.equippedCarId === car.id;
                    const selected = snap.previewCarId === car.id;
                    return (
                      <button
                        key={car.id}
                        type="button"
                        onClick={() => handleSelectCar(car.id)}
                        className={`flex flex-col items-start gap-0.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                          selected
                            ? 'border-amber-400 bg-slate-800/95'
                            : 'border-white/10 bg-slate-900/65 hover:border-white/25'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="font-display text-sm font-bold text-white truncate">
                            {car.name}
                          </span>
                          {equipped ? (
                            <span className="text-[10px] font-semibold text-emerald-300 shrink-0">
                              In Use
                            </span>
                          ) : unlocked ? (
                            <span className="text-[10px] text-slate-300 shrink-0">Owned</span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-300 tabular-nums shrink-0">
                              <Coins className="h-2.5 w-2.5" aria-hidden="true" />
                              {car.price}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {garageTab === 'paint' && (
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {PAINT_OPTIONS.map((p) => {
                    const unlocked = snap.unlockedPaintIds.includes(p.id);
                    const equipped = snap.equippedPaintId === p.id;
                    const selected = snap.previewPaintId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectPaint(p.id)}
                        className={`flex flex-col items-start gap-1.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                          selected
                            ? 'border-amber-400 bg-slate-800/95'
                            : 'border-white/10 bg-slate-900/65 hover:border-white/25'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span
                            className="h-5 w-5 rounded-full border border-white/40 shrink-0"
                            style={{ backgroundColor: p.swatch }}
                            aria-hidden="true"
                          />
                          {equipped ? (
                            <span className="text-[10px] font-semibold text-emerald-300">Active</span>
                          ) : unlocked ? (
                            <span className="text-[10px] text-slate-300">Owned</span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-300 tabular-nums">
                              <Coins className="h-2.5 w-2.5" aria-hidden="true" />
                              {p.price}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-white whitespace-nowrap truncate w-full">
                          {p.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {garageTab === 'rims' && (
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {RIM_OPTIONS.map((r) => {
                    const unlocked = snap.unlockedRimIds.includes(r.id);
                    const equipped = snap.equippedRimId === r.id;
                    const selected = snap.previewRimId === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => handleSelectRim(r.id)}
                        className={`flex flex-col items-start gap-1.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                          selected
                            ? 'border-amber-400 bg-slate-800/95'
                            : 'border-white/10 bg-slate-900/65 hover:border-white/25'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span
                            className="h-5 w-5 rounded-full border-2 border-white/50 shrink-0"
                            style={{ backgroundColor: r.swatch }}
                            aria-hidden="true"
                          />
                          {equipped ? (
                            <span className="text-[10px] font-semibold text-emerald-300">Active</span>
                          ) : unlocked ? (
                            <span className="text-[10px] text-slate-300">Owned</span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-300 tabular-nums">
                              <Coins className="h-2.5 w-2.5" aria-hidden="true" />
                              {r.price}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-white whitespace-nowrap">
                          {r.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {garageTab === 'spoiler' && (
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {SPOILER_OPTIONS.map((s) => {
                    const unlocked = snap.unlockedSpoilerIds.includes(s.id);
                    const equipped = snap.equippedSpoilerId === s.id;
                    const selected = snap.previewSpoilerId === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => handleSelectSpoiler(s.id)}
                        className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          selected
                            ? 'border-amber-400 bg-slate-800/95'
                            : 'border-white/10 bg-slate-900/65 hover:border-white/25'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span className="font-display text-sm font-bold text-white whitespace-nowrap">
                            {s.name}
                          </span>
                          {equipped ? (
                            <span className="text-[10px] font-semibold text-emerald-300">Active</span>
                          ) : unlocked ? (
                            <span className="text-[10px] text-slate-300">Owned</span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-300 tabular-nums">
                              <Coins className="h-2.5 w-2.5" aria-hidden="true" />
                              {s.price}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {garageTab === 'upgrades' && (
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {(
                    [
                      ['speed', 'Top Speed', '#f59e0b'],
                      ['nitro', 'Nitro', '#fb7185'],
                      ['handling', 'Control', '#34d399'],
                    ] as [keyof UpgradeLevels, string, string][]
                  ).map(([stat, label, color]) => {
                    const lv = snap.upgrades[stat];
                    const maxed = lv >= 5;
                    const cost = maxed ? 0 : UPGRADE_COSTS[lv];
                    const canAfford = !maxed && snap.totalCoins >= cost;
                    return (
                      <div
                        key={stat}
                        className="flex flex-col gap-2 rounded-xl border border-white/12 bg-slate-900/80 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-sm font-bold tracking-wider text-white">
                            {label}
                          </span>
                          <span className="text-xs font-bold text-slate-300 tabular-nums">
                            Lv {lv}/5
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {[0, 1, 2, 3, 4].map((pip) => (
                            <div
                              key={pip}
                              className="h-2 flex-1 rounded-sm"
                              style={{
                                backgroundColor:
                                  pip < lv ? color : 'rgba(255,255,255,0.12)',
                              }}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          disabled={maxed || !canAfford}
                          onClick={() => handleBuyUpgrade(stat)}
                          className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 font-display text-xs sm:text-sm font-bold tracking-wider transition-all active:scale-95 whitespace-nowrap ${
                            maxed
                              ? 'border border-emerald-400/40 bg-emerald-500/18 text-emerald-200 cursor-default'
                              : canAfford
                                ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {maxed ? (
                            <span>MAXED</span>
                          ) : (
                            <>
                              <span>UPGRADE</span>
                              <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="tabular-nums">{cost}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {garageTab === 'glow' && (
                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {GLOW_OPTIONS.map((g) => {
                    const unlocked = snap.unlockedGlowIds.includes(g.id);
                    const equipped = snap.equippedGlowId === g.id;
                    const selected = snap.previewGlowId === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => handleSelectGlow(g.id)}
                        className={`flex flex-col items-start gap-1.5 rounded-xl border px-3 py-2 text-left transition-colors ${
                          selected
                            ? 'border-cyan-300 bg-slate-800/95'
                            : 'border-white/10 bg-slate-900/65 hover:border-white/25'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-1">
                          <span
                            className="h-3 w-9 rounded-full border border-white/40 shrink-0"
                            style={{
                              backgroundColor: g.swatch,
                              boxShadow: `0 0 10px ${g.swatch}`,
                            }}
                            aria-hidden="true"
                          />
                          {equipped ? (
                            <span className="text-[10px] font-semibold text-emerald-300">Active</span>
                          ) : unlocked ? (
                            <span className="text-[10px] text-slate-300">Owned</span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[10px] font-semibold text-amber-300 tabular-nums">
                              <Coins className="h-2.5 w-2.5" aria-hidden="true" />
                              {g.price}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-white whitespace-nowrap truncate w-full">
                          {g.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Live Bottom-Center Gauge (Speed + Nitro) */}
      {(snap.phase === 'playing' || snap.phase === 'paused') && (
        <div className="pointer-events-none fixed bottom-2.5 left-1/2 z-20 flex w-[min(220px,38vw)] -translate-x-1/2 flex-col items-center gap-1 sm:bottom-4 sm:w-[256px]">
          <div className="flex w-full items-baseline justify-between px-1">
            <div className="flex items-baseline gap-1">
              <span className="font-display text-2xl sm:text-3xl font-bold leading-none text-white tabular-nums">
                {snap.speedKmh}
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold tracking-wider text-slate-300">
                km/h
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10px] sm:text-[11px] font-semibold tracking-wider tabular-nums">
              <Zap
                className={`h-3.5 w-3.5 ${
                  snap.nitroActive
                    ? 'text-cyan-300'
                    : nitroReady
                      ? 'text-amber-300'
                      : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span
                className={
                  snap.nitroActive
                    ? 'text-cyan-200'
                    : nitroReady
                      ? 'text-amber-200'
                      : 'text-slate-300'
                }
              >
                {snap.nitroActive ? 'ACTIVE' : `${snap.nitro}%`}
              </span>
            </div>
          </div>

          <div className="h-2.5 w-full overflow-hidden rounded-full border border-white/15 bg-slate-950/78">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${snap.nitro}%`,
                backgroundColor: snap.nitroActive
                  ? '#22d3ee'
                  : nitroReady
                    ? '#f59e0b'
                    : '#64748b',
              }}
            />
          </div>
        </div>
      )}

      {/* Responsive Mobile & 16:9 Touch Buttons */}
      {snap.phase === 'playing' && (
        <>
          <div
            className="fixed bottom-3 left-3 z-50 flex items-center gap-3 sm:bottom-5 sm:left-5 sm:gap-3.5"
            style={{ touchAction: 'none' }}
          >
            <button
              type="button"
              aria-label="Steer Left"
              {...bindTouch('left')}
              className={`touch-none flex h-[72px] w-[72px] sm:h-[82px] sm:w-[82px] items-center justify-center rounded-2xl border-2 transition-transform ${
                leftPressed
                  ? 'scale-95 border-amber-300 bg-slate-900/92 text-amber-300 opacity-100 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                  : 'border-white/35 bg-slate-950/55 text-white opacity-90 sm:opacity-70 sm:hover:opacity-95'
              }`}
            >
              <ChevronLeft className="h-11 w-11 sm:h-12 sm:w-12 stroke-[2.6] pointer-events-none" aria-hidden="true" />
            </button>

            <button
              type="button"
              aria-label="Steer Right"
              {...bindTouch('right')}
              className={`touch-none flex h-[72px] w-[72px] sm:h-[82px] sm:w-[82px] items-center justify-center rounded-2xl border-2 transition-transform ${
                rightPressed
                  ? 'scale-95 border-amber-300 bg-slate-900/92 text-amber-300 opacity-100 shadow-[0_0_20px_rgba(251,191,36,0.35)]'
                  : 'border-white/35 bg-slate-950/55 text-white opacity-90 sm:opacity-70 sm:hover:opacity-95'
              }`}
            >
              <ChevronRight className="h-11 w-11 sm:h-12 sm:w-12 stroke-[2.6] pointer-events-none" aria-hidden="true" />
            </button>
          </div>

          <div
            className="fixed bottom-3 right-3 z-50 sm:bottom-5 sm:right-5"
            style={{ touchAction: 'none' }}
          >
            <button
              type="button"
              aria-label="Nitro Boost"
              {...bindTouch('nitro')}
              className={`touch-none flex h-[72px] w-[92px] sm:h-[82px] sm:w-[112px] flex-col items-center justify-center gap-0.5 rounded-2xl border-2 transition-transform ${
                nitroPressed || snap.nitroActive
                  ? 'scale-95 border-cyan-300 bg-cyan-950/92 text-cyan-200 opacity-100 shadow-[0_0_22px_rgba(34,211,238,0.4)]'
                  : nitroReady
                    ? 'border-amber-300/80 bg-slate-950/62 text-amber-200 opacity-92 sm:opacity-80 sm:hover:opacity-100'
                    : 'border-white/25 bg-slate-950/46 text-slate-300 opacity-75 sm:opacity-55'
              }`}
            >
              <Zap className="h-6 w-6 sm:h-7 sm:w-7 pointer-events-none" aria-hidden="true" />
              <span className="font-display text-[11px] sm:text-xs font-bold tracking-wider pointer-events-none">
                NITRO
              </span>
            </button>
          </div>
        </>
      )}

      {/* Clean Pause & Settings Popup (matches reference pages 19 & 20) */}
      {snap.phase === 'paused' && !webglUnavailable && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/58 p-4">
          {pauseView === 'main' ? (
            <div className="flex flex-col items-center gap-5">
              <div className="flex items-center justify-center gap-4 sm:gap-7">
                {/* MENU */}
                <button
                  type="button"
                  onClick={handleReturnToMenu}
                  className="group flex flex-col items-center gap-2 focus:outline-none active:scale-95 transition-transform"
                >
                  <div className="flex h-14 w-16 sm:h-16 sm:w-20 items-center justify-center rounded-xl border border-lime-200/70 bg-gradient-to-b from-lime-400 to-lime-600 text-slate-950 shadow-[0_8px_22px_rgba(132,204,22,0.35)] transition-all group-hover:from-lime-300 group-hover:to-lime-500">
                    <Home className="h-7 w-7 sm:h-8 sm:w-8 stroke-[2.3]" aria-hidden="true" />
                  </div>
                  <span className="font-display text-xs sm:text-sm font-bold tracking-[0.12em] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                    MENU
                  </span>
                </button>

                {/* SETTINGS */}
                <button
                  type="button"
                  onClick={() => setPauseView('settings')}
                  className="group flex flex-col items-center gap-2 focus:outline-none active:scale-95 transition-transform"
                >
                  <div className="flex h-14 w-16 sm:h-16 sm:w-20 items-center justify-center rounded-xl border border-lime-200/70 bg-gradient-to-b from-lime-400 to-lime-600 text-slate-950 shadow-[0_8px_22px_rgba(132,204,22,0.35)] transition-all group-hover:from-lime-300 group-hover:to-lime-500">
                    <Settings className="h-7 w-7 sm:h-8 sm:w-8 stroke-[2.3]" aria-hidden="true" />
                  </div>
                  <span className="font-display text-xs sm:text-sm font-bold tracking-[0.12em] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                    SETTINGS
                  </span>
                </button>

                {/* RESTART */}
                <button
                  type="button"
                  onClick={handlePauseRestart}
                  className="group flex flex-col items-center gap-2 focus:outline-none active:scale-95 transition-transform"
                >
                  <div className="flex h-14 w-16 sm:h-16 sm:w-20 items-center justify-center rounded-xl border border-lime-200/70 bg-gradient-to-b from-lime-400 to-lime-600 text-slate-950 shadow-[0_8px_22px_rgba(132,204,22,0.35)] transition-all group-hover:from-lime-300 group-hover:to-lime-500">
                    <RotateCcw className="h-7 w-7 sm:h-8 sm:w-8 stroke-[2.3]" aria-hidden="true" />
                  </div>
                  <span className="font-display text-xs sm:text-sm font-bold tracking-[0.12em] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                    RESTART
                  </span>
                </button>

                {/* CONTINUE */}
                <button
                  type="button"
                  onClick={handlePauseToggle}
                  className="group flex flex-col items-center gap-2 focus:outline-none active:scale-95 transition-transform"
                >
                  <div className="flex h-14 w-16 sm:h-16 sm:w-20 items-center justify-center rounded-xl border border-lime-200/80 bg-gradient-to-b from-lime-300 to-lime-500 text-slate-950 shadow-[0_8px_26px_rgba(163,230,53,0.5)] transition-all group-hover:from-lime-200 group-hover:to-lime-400">
                    <Play className="h-7 w-7 sm:h-8 sm:w-8 fill-slate-950 stroke-[2]" aria-hidden="true" />
                  </div>
                  <span className="font-display text-xs sm:text-sm font-bold tracking-[0.12em] text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]">
                    CONTINUE
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full max-w-md rounded-2xl border border-amber-300/25 bg-slate-950/88 p-6 shadow-[0_20px_50px_rgba(0,0,0,0.72)]">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <button
                  type="button"
                  onClick={() => setPauseView('main')}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1 text-xs font-bold tracking-wider text-slate-200 hover:border-amber-300/50 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>BACK</span>
                </button>
                <h2 className="font-display text-xl font-bold tracking-[0.14em] text-amber-300">
                  SETTINGS
                </h2>
                <div className="w-[62px]" aria-hidden="true" />
              </div>

              <div className="mt-5 space-y-4">
                {/* SOUND Toggle & Volume Bar */}
                <div className="flex items-center gap-3">
                  <span className="w-24 shrink-0 font-display text-sm font-bold tracking-wider text-amber-300">
                    SOUND
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleSoundEnabled}
                    aria-label={snap.soundEnabled ? 'Disable Sound' : 'Enable Sound'}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border-2 transition-colors ${
                      snap.soundEnabled
                        ? 'border-lime-400 bg-lime-500/25 text-lime-300'
                        : 'border-amber-400/50 bg-slate-900 text-transparent'
                    }`}
                  >
                    <Check className="h-4.5 w-4.5 stroke-[3]" aria-hidden="true" />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={snap.soundEnabled ? snap.soundVolume : 0}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!snap.soundEnabled && v > 0) handleToggleSoundEnabled();
                      handleSoundVolume(v);
                    }}
                    aria-label="Sound volume"
                    className="h-3 flex-1 cursor-pointer appearance-none rounded border border-amber-400/50 bg-slate-900 accent-lime-400"
                  />
                </div>

                {/* MUSIC Toggle & Volume Bar */}
                <div className="flex items-center gap-3">
                  <span className="w-24 shrink-0 font-display text-sm font-bold tracking-wider text-amber-300">
                    MUSIC
                  </span>
                  <button
                    type="button"
                    onClick={handleToggleMusicEnabled}
                    aria-label={snap.musicEnabled ? 'Disable Music' : 'Enable Music'}
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border-2 transition-colors ${
                      snap.musicEnabled
                        ? 'border-lime-400 bg-lime-500/25 text-lime-300'
                        : 'border-amber-400/50 bg-slate-900 text-transparent'
                    }`}
                  >
                    <Check className="h-4.5 w-4.5 stroke-[3]" aria-hidden="true" />
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={snap.musicEnabled ? snap.musicVolume : 0}
                    onChange={(e) => {
                      const v = parseFloat(e.target.value);
                      if (!snap.musicEnabled && v > 0) handleToggleMusicEnabled();
                      handleMusicVolume(v);
                    }}
                    aria-label="Music volume"
                    className="h-3 flex-1 cursor-pointer appearance-none rounded border border-amber-400/50 bg-slate-900 accent-amber-400"
                  />
                </div>

                {/* CONTROL SENSITIVITY Selector */}
                <div className="flex items-center gap-3 pt-1">
                  <span className="w-24 shrink-0 font-display text-sm font-bold tracking-wider text-amber-300 leading-tight">
                    STEERING
                  </span>
                  <div className="grid flex-1 grid-cols-3 gap-1.5">
                    {(['low', 'normal', 'high'] as ControlSensitivity[]).map((level) => {
                      const active = snap.sensitivity === level;
                      return (
                        <button
                          key={level}
                          type="button"
                          onClick={() => handleSensitivity(level)}
                          className={`rounded-lg border py-1.5 font-display text-xs font-bold tracking-wider uppercase transition-colors ${
                            active
                              ? 'border-lime-300 bg-lime-500 text-slate-950'
                              : 'border-white/15 bg-slate-900 text-slate-300 hover:border-amber-300/60 hover:text-white'
                          }`}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePauseToggle}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl border border-lime-200/80 bg-gradient-to-b from-lime-400 to-lime-600 px-5 py-2.5 font-display text-lg font-bold tracking-[0.12em] text-slate-950 shadow-[0_8px_24px_rgba(132,204,22,0.4)] transition-all hover:from-lime-300 hover:to-lime-500 active:scale-95"
              >
                <Play className="h-5 w-5 fill-slate-950" aria-hidden="true" />
                <span>CONTINUE</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Level Done Overlay */}
      {snap.phase === 'stagecomplete' && !webglUnavailable && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-emerald-400/40 bg-slate-950/94 p-5 sm:p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.68)]">
            <Trophy className="mx-auto h-9 w-9 text-amber-300" aria-hidden="true" />
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-[0.08em] text-white">
              LEVEL {activeStage.id} DONE
            </h2>
            <p className="text-xs font-medium text-emerald-300">{activeStage.title}</p>

            <div className="mt-4 grid grid-cols-2 gap-2.5 text-left">
              <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2">
                <div className="text-[11px] text-slate-400">Score</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {snap.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2">
                <div className="text-[11px] text-slate-400">Reward</div>
                <div className="flex items-center gap-1 font-display text-2xl font-bold text-amber-300 tabular-nums">
                  <Coins className="h-4 w-4" aria-hidden="true" />
                  <span>+{snap.stageRewardCoins}</span>
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2">
                <div className="text-[11px] text-slate-400">Passed</div>
                <div className="font-display text-xl font-bold text-cyan-300 tabular-nums">
                  {snap.overtakes}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2">
                <div className="text-[11px] text-slate-400">Coins</div>
                <div className="font-display text-xl font-bold text-amber-200 tabular-nums">
                  {snap.totalCoins.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2">
              {activeStage.id < CAREER_STAGES.length ? (
                <button
                  type="button"
                  onClick={handleNextStage}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-200/70 bg-amber-500 px-4 py-3 font-display text-lg font-bold tracking-[0.08em] text-slate-950 transition-all hover:bg-amber-400 active:scale-95 whitespace-nowrap"
                >
                  <span>NEXT LEVEL</span>
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleOpenCareer}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-200/70 bg-amber-500 px-4 py-3 font-display text-lg font-bold tracking-[0.08em] text-slate-950 transition-all hover:bg-amber-400 active:scale-95 whitespace-nowrap"
                >
                  <span>LEVELS</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleRetry}
                aria-label="Retry Level"
                className="flex h-[50px] w-[52px] items-center justify-center rounded-xl border border-white/20 bg-slate-900 text-white hover:bg-slate-800 active:scale-95"
              >
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleOpenCareer}
                aria-label="Levels Menu"
                className="flex h-[50px] w-[52px] items-center justify-center rounded-xl border border-white/20 bg-slate-900 text-amber-300 hover:bg-slate-800 active:scale-95"
              >
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Instant Retry Screen on Crash */}
      {snap.phase === 'gameover' && !webglUnavailable && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-950/94 p-5 sm:p-6 text-center shadow-[0_20px_50px_rgba(0,0,0,0.65)]">
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-[0.08em] text-white">
              CRASHED
            </h2>

            {snap.isNewBest && (
              <p className="mt-1 text-xs font-semibold tracking-wider text-amber-300">
                New Best Score
              </p>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5 text-left">
              <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2">
                <div className="text-[11px] text-slate-400">Score</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {snap.score.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2">
                <div className="text-[11px] text-slate-400">Best</div>
                <div className="font-display text-2xl font-bold text-amber-300 tabular-nums">
                  {snap.bestScore.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2">
                <div className="text-[11px] text-slate-400">Coins</div>
                <div className="font-display text-xl font-bold text-amber-200 tabular-nums">
                  +{snap.runCoins}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2">
                <div className="text-[11px] text-slate-400">Passed</div>
                <div className="font-display text-xl font-bold text-cyan-300 tabular-nums">
                  {snap.overtakes}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-center gap-2 text-xs text-slate-300 tabular-nums">
              <span>{snap.distanceM} m</span>
              <span aria-hidden="true">·</span>
              <span>Near Miss {snap.nearMisses}</span>
              <span aria-hidden="true">·</span>
              <span>Total {snap.totalCoins.toLocaleString()}</span>
            </div>

            <button
              type="button"
              onClick={handleWatchRewardedAd}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300/75 bg-gradient-to-r from-emerald-500/25 via-amber-500/25 to-emerald-500/25 px-4 py-2.5 text-xs font-bold tracking-[0.08em] text-amber-200 shadow-[0_0_20px_rgba(16,185,129,0.28)] transition-all hover:border-amber-200 hover:from-emerald-500/35 hover:to-amber-500/35 active:scale-95"
            >
              <PlayCircle className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">+{REWARDED_AD_COINS} FREE COINS (WATCH AD)</span>
            </button>

            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={handleRetry}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-amber-200/70 bg-amber-500 px-4 py-3 font-display text-lg font-bold tracking-[0.1em] text-slate-950 transition-all hover:bg-amber-400 active:scale-95"
              >
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
                <span>RETRY</span>
              </button>
              <button
                type="button"
                onClick={handleOpenGarage}
                aria-label="Open Garage"
                className="flex h-[50px] w-[52px] items-center justify-center rounded-xl border border-white/20 bg-slate-900 text-cyan-300 transition-colors hover:bg-slate-800 active:scale-95"
              >
                <Wrench className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleReturnToMenu}
                aria-label="Main Menu"
                className="flex h-[50px] w-[52px] items-center justify-center rounded-xl border border-white/20 bg-slate-900 text-white transition-colors hover:bg-slate-800 active:scale-95"
              >
                <Home className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rewarded Sponsor Break Overlay (Simulated Ad Hook Ready for Poki / CrazyGames) */}
      {adOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/90 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl border border-amber-300/40 bg-slate-900/95 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.8)]">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-amber-300/60 bg-amber-500/20">
              <Coins className="h-7 w-7 text-amber-300" aria-hidden="true" />
            </div>
            <h3 className="mt-3 font-display text-2xl font-bold tracking-wider text-white">
              SPONSOR BREAK
            </h3>
            <p className="mt-1 text-xs text-slate-300">
              Claiming <span className="font-bold text-amber-300">+{REWARDED_AD_COINS}</span> free coins
            </p>
            <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-700"
                style={{ width: `${((4 - adCountdown) / 3) * 100}%` }}
              />
            </div>
            <div className="mt-3 font-display text-3xl font-bold text-emerald-300 tabular-nums">
              {adCountdown}s
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
