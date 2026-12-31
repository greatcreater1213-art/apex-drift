const MUTE_KEY = 'apex-drift-muted';
const SOUND_ENABLED_KEY = 'apex-drift-sound-enabled';
const MUSIC_ENABLED_KEY = 'apex-drift-music-enabled';
const SOUND_VOL_KEY = 'apex-drift-sound-vol';
const MUSIC_VOL_KEY = 'apex-drift-music-vol';

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private nitroNoiseGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private soundEnabled: boolean;
  private musicEnabled: boolean;
  private soundVolume: number;
  private musicVolume: number;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicMode: 'off' | 'menu' | 'race' = 'menu';
  private coinStreak = 0;
  private lastCoinTime = 0;
  private started = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
      this.soundEnabled = localStorage.getItem(SOUND_ENABLED_KEY) !== '0';
      this.musicEnabled = localStorage.getItem(MUSIC_ENABLED_KEY) !== '0';
      const sv = parseFloat(localStorage.getItem(SOUND_VOL_KEY) || '0.85');
      const mv = parseFloat(localStorage.getItem(MUSIC_VOL_KEY) || '0.55');
      this.soundVolume = Number.isFinite(sv) ? Math.max(0, Math.min(1, sv)) : 0.85;
      this.musicVolume = Number.isFinite(mv) ? Math.max(0, Math.min(1, mv)) : 0.55;
    } catch {
      this.muted = false;
      this.soundEnabled = true;
      this.musicEnabled = true;
      this.soundVolume = 0.85;
      this.musicVolume = 0.55;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  public isMusicEnabled(): boolean {
    return this.musicEnabled;
  }

  public getSoundVolume(): number {
    return this.soundVolume;
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  private applyBusGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.masterGain?.gain.setTargetAtTime(this.muted ? 0 : 0.35, now, 0.03);
    this.sfxGain?.gain.setTargetAtTime(this.soundEnabled ? this.soundVolume : 0, now, 0.03);
    const modeMult =
      this.musicMode === 'race' ? 0.36 : this.musicMode === 'menu' ? 0.2 : 0;
    this.musicGain?.gain.setTargetAtTime(
      this.musicEnabled ? this.musicVolume * modeMult : 0,
      now,
      0.12,
    );
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    this.applyBusGains();
  }

  public setSoundEnabled(enabled: boolean): void {
    this.soundEnabled = enabled;
    try {
      localStorage.setItem(SOUND_ENABLED_KEY, enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    this.applyBusGains();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    try {
      localStorage.setItem(MUSIC_ENABLED_KEY, enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    this.applyBusGains();
  }

  public setSoundVolume(vol: number): void {
    this.soundVolume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem(SOUND_VOL_KEY, String(this.soundVolume));
    } catch {
      // ignore storage errors
    }
    this.applyBusGains();
  }

  public setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
    try {
      localStorage.setItem(MUSIC_VOL_KEY, String(this.musicVolume));
    } catch {
      // ignore storage errors
    }
    this.applyBusGains();
  }

  public setMusicMode(mode: 'off' | 'menu' | 'race'): void {
    this.musicMode = mode;
    this.applyBusGains();
    if (mode !== 'off' && this.ctx && this.musicTimer === null) {
      this.startMusicLoop();
    } else if (mode === 'off' && this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public setMusicPlaying(active: boolean): void {
    this.setMusicMode(active ? 'race' : 'off');
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    // Smooth 116 BPM melodic synthwave progression: Am -> F -> C -> G (4 bars x 8 eighth-steps = 32 steps)
    const chords = [
      [110.0, 130.81, 164.81, 220.0], // Am
      [87.31, 130.81, 174.61, 220.0], // F
      [130.81, 164.81, 196.0, 261.63], // C
      [98.0, 146.83, 196.0, 246.94], // G
    ];
    const bassRoots = [55.0, 43.65, 65.41, 49.0];
    const bassPattern = [1, 1, 2, 1, 1, 1.5, 1, 2]; // octave/fifth rolling feel
    const melody: Array<number> = [
      // Bar 1 (Am)
      329.63, 0, 293.66, 0, 261.63, 0, 293.66, 329.63,
      // Bar 2 (F)
      349.23, 0, 329.63, 0, 261.63, 0, 220.0, 0,
      // Bar 3 (C)
      392.0, 0, 329.63, 0, 293.66, 0, 329.63, 392.0,
      // Bar 4 (G)
      440.0, 0, 392.0, 0, 329.63, 0, 293.66, 0,
    ];

    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.musicMode === 'off' || !this.musicEnabled || this.muted) return;
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const step = this.musicStep % 32;
      const bar = Math.floor(step / 8);
      const sub = step % 8;
      const isMenu = this.musicMode === 'menu';
      this.musicStep++;

      // 1. Lush warm ambient synth pad chord swell on each bar
      if (sub === 0) {
        const chord = chords[bar];
        for (let ci = 0; ci < chord.length; ci++) {
          const pOsc = this.ctx.createOscillator();
          const pOsc2 = this.ctx.createOscillator();
          const pFilter = this.ctx.createBiquadFilter();
          const pGain = this.ctx.createGain();
          pOsc.type = 'sawtooth';
          pOsc2.type = 'triangle';
          pOsc.frequency.setValueAtTime(chord[ci], now);
          pOsc2.frequency.setValueAtTime(chord[ci] * 1.004, now); // subtle chorus detune
          pFilter.type = 'lowpass';
          pFilter.frequency.setValueAtTime(isMenu ? 540 : 880, now);
          pFilter.frequency.exponentialRampToValueAtTime(isMenu ? 340 : 520, now + 1.9);
          pFilter.Q.value = 1.0;

          const peak = isMenu ? 0.036 : 0.038;
          pGain.gain.setValueAtTime(0.0001, now);
          pGain.gain.linearRampToValueAtTime(peak, now + 0.36);
          pGain.gain.setValueAtTime(peak * 0.85, now + 1.45);
          pGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.15);

          pOsc.connect(pFilter);
          pOsc2.connect(pFilter);
          pFilter.connect(pGain);
          pGain.connect(this.musicGain);
          pOsc.start(now);
          pOsc2.start(now);
          pOsc.stop(now + 2.2);
          pOsc2.stop(now + 2.2);
        }
      }

      // 2. Smooth rolling synthwave bassline
      const bf = bassRoots[bar] * bassPattern[sub];
      const bOsc = this.ctx.createOscillator();
      const bFilter = this.ctx.createBiquadFilter();
      const bGain = this.ctx.createGain();
      bOsc.type = isMenu ? 'triangle' : 'sawtooth';
      bOsc.frequency.setValueAtTime(bf, now);
      bFilter.type = 'lowpass';
      bFilter.Q.value = 2.0;
      const bPeakCut = isMenu ? 310 : sub % 2 === 0 ? 640 : 420;
      bFilter.frequency.setValueAtTime(bPeakCut, now);
      bFilter.frequency.exponentialRampToValueAtTime(isMenu ? 120 : 170, now + 0.22);
      bGain.gain.setValueAtTime(0.0001, now);
      bGain.gain.exponentialRampToValueAtTime(isMenu ? 0.11 : 0.16, now + 0.02);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.245);
      bOsc.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(this.musicGain);
      bOsc.start(now);
      bOsc.stop(now + 0.255);

      // 3. Soft driving kick & subtle clap/snare during races (gentle heartbeat in menu)
      if (isMenu ? sub === 0 : sub % 2 === 0) {
        const kOsc = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kOsc.type = 'sine';
        kOsc.frequency.setValueAtTime(isMenu ? 96 : 122, now);
        kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
        kGain.gain.setValueAtTime(isMenu ? 0.09 : 0.22, now);
        kGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
        kOsc.connect(kGain);
        kGain.connect(this.musicGain);
        kOsc.start(now);
        kOsc.stop(now + 0.15);
      }

      if (!isMenu && (sub === 2 || sub === 6) && this.noiseBuffer) {
        const sSrc = this.ctx.createBufferSource();
        sSrc.buffer = this.noiseBuffer;
        const sFilt = this.ctx.createBiquadFilter();
        sFilt.type = 'bandpass';
        sFilt.frequency.value = 1850;
        sFilt.Q.value = 0.85;
        const sGain = this.ctx.createGain();
        sGain.gain.setValueAtTime(0.055, now);
        sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        sSrc.connect(sFilt);
        sFilt.connect(sGain);
        sGain.connect(this.musicGain);
        sSrc.start(now);
        sSrc.stop(now + 0.12);
      }

      // 4. Expressive melodic lead synth with soft echo repeat
      const lf = melody[step];
      if (lf > 0) {
        const playLead = (delay: number, vol: number, freq: number) => {
          if (!this.ctx || !this.musicGain) return;
          const t0 = now + delay;
          const lOsc = this.ctx.createOscillator();
          const lFilt = this.ctx.createBiquadFilter();
          const lGain = this.ctx.createGain();
          lOsc.type = isMenu ? 'sine' : 'triangle';
          lOsc.frequency.setValueAtTime(freq, t0);
          lFilt.type = 'lowpass';
          lFilt.frequency.setValueAtTime(isMenu ? 1400 : 2400, t0);
          lGain.gain.setValueAtTime(0.0001, t0);
          lGain.gain.exponentialRampToValueAtTime(vol, t0 + 0.025);
          lGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
          lOsc.connect(lFilt);
          lFilt.connect(lGain);
          lGain.connect(this.musicGain);
          lOsc.start(t0);
          lOsc.stop(t0 + 0.45);
        };
        const baseFreq = isMenu ? lf : lf * 1.5;
        const leadVol = isMenu ? 0.068 : 0.075;
        playLead(0, leadVol, baseFreq);
        playLead(0.19, leadVol * 0.42, baseFreq); // soft stereo-like echo trail
      }
    }, 258);
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.buildGraph();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (this.musicMode !== 'off' && this.musicTimer === null) {
      this.startMusicLoop();
    }
    this.applyBusGains();
  }

  private buildGraph(): void {
    const ctx = this.ctx;
    if (!ctx || this.started) return;
    this.started = true;

    // Master limiter pipeline: all SFX & music -> DynamicsCompressor -> Master Gain (0.35) -> destination
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-16, ctx.currentTime);
    compressor.knee.setValueAtTime(18, ctx.currentTime);
    compressor.ratio.setValueAtTime(10, ctx.currentTime);
    compressor.attack.setValueAtTime(0.005, ctx.currentTime);
    compressor.release.setValueAtTime(0.14, ctx.currentTime);
    this.compressor = compressor;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.35;
    compressor.connect(master);
    master.connect(ctx.destination);
    this.masterGain = master;

    const sfxBus = ctx.createGain();
    sfxBus.gain.value = this.soundEnabled ? this.soundVolume : 0;
    sfxBus.connect(compressor);
    this.sfxGain = sfxBus;

    const musicBus = ctx.createGain();
    const modeMult =
      this.musicMode === 'race' ? 0.36 : this.musicMode === 'menu' ? 0.2 : 0;
    musicBus.gain.value = this.musicEnabled ? this.musicVolume * modeMult : 0;
    musicBus.connect(compressor);
    this.musicGain = musicBus;

    // Reusable white noise buffer (2 seconds)
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;

    // Warm, smooth engine hum (dual low-buzz oscillators through 400Hz lowpass filter)
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 400;
    engineFilter.Q.value = 0.85;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.value = 58;

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 116;

    const osc2Gain = ctx.createGain();
    osc2Gain.gain.value = 0.42;

    osc1.connect(engineFilter);
    osc2.connect(osc2Gain);
    osc2Gain.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(sfxBus);

    osc1.start();
    osc2.start();

    this.engineFilter = engineFilter;
    this.engineGain = engineGain;
    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;

    // Subtle turbo whine oscillator
    const turboOsc = ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 320;
    const turboGain = ctx.createGain();
    turboGain.gain.value = 0;
    turboOsc.connect(turboGain);
    turboGain.connect(sfxBus);
    turboOsc.start();
    this.turboOsc = turboOsc;
    this.turboGain = turboGain;

    // Continuous filtered noise for nitro exhaust roar
    const nitroSource = ctx.createBufferSource();
    nitroSource.buffer = buffer;
    nitroSource.loop = true;
    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 600;
    nitroFilter.Q.value = 0.7;
    const nitroGain = ctx.createGain();
    nitroGain.gain.value = 0;

    nitroSource.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(sfxBus);
    nitroSource.start();

    this.nitroFilter = nitroFilter;
    this.nitroNoiseGain = nitroGain;
  }

  public updateEngine(speedRatio: number, active: boolean, nitroActive: boolean): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc1 || !this.engineOsc2 || !this.engineFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.8, speedRatio));

    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.14);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      this.nitroNoiseGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // Simulate subtle automatic gear cycle across speed bands
    const gearBand = (clamped * 2.4) % 1;
    const baseFreq = 52 + clamped * 68 + gearBand * 26 + (nitroActive ? 28 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.995, now, 0.06);

    // Smooth lowpass engine curve capped at 400Hz & clean low gain (max 0.08)
    const filterFreq = Math.min(400, 220 + clamped * 110 + (nitroActive ? 45 : 0));
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.09);

    const targetGain = Math.min(0.08, 0.042 + clamped * 0.02 + (nitroActive ? 0.014 : 0));
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.09);

    if (this.turboOsc && this.turboGain) {
      const whineFreq = 380 + clamped * 320 + (nitroActive ? 220 : 0);
      this.turboOsc.frequency.setTargetAtTime(whineFreq, now, 0.08);
      this.turboGain.gain.setTargetAtTime(nitroActive ? 0.018 : 0.004 * Math.max(0, clamped - 0.4), now, 0.09);
    }

    if (this.nitroNoiseGain && this.nitroFilter) {
      this.nitroFilter.frequency.setTargetAtTime(nitroActive ? 680 : 380, now, 0.09);
      this.nitroNoiseGain.gain.setTargetAtTime(nitroActive ? 0.055 : 0, now, 0.07);
    }
  }

  public playCoin(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCoinTime < 1.1) {
      this.coinStreak = Math.min(8, this.coinStreak + 1);
    } else {
      this.coinStreak = 0;
    }
    this.lastCoinTime = now;

    const pitchScale = Math.pow(1.055, this.coinStreak);
    const f1 = 880 * pitchScale;
    const f2 = 1318.5 * pitchScale;

    const playTone = (freq: number, delay: number, duration: number, vol: number) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + delay);
      gain.gain.setValueAtTime(0.0001, now + delay);
      gain.gain.exponentialRampToValueAtTime(vol, now + delay + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + delay);
      osc.stop(now + delay + duration + 0.02);
    };

    playTone(f1, 0, 0.14, 0.16);
    playTone(f2, 0.055, 0.22, 0.18);
  }

  public playNearMiss(combo: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Fast bandpass whoosh
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.6;
    filter.frequency.setValueAtTime(1600, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 0.24);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.28);

    // Subtle harmonic ping indicating nitro charge gain
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    const base = 520 * Math.pow(1.06, Math.min(6, combo));
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now + 0.02);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.18);
    oscGain.gain.setValueAtTime(0.001, now + 0.02);
    oscGain.gain.exponentialRampToValueAtTime(0.11, now + 0.04);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now + 0.02);
    osc.stop(now + 0.22);
  }

  public playNitroStart(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.26);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(480, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playLaneShift(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    filter.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.12);
  }

  public playLevelUp(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playIntroRev(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const rev = (startOffset: number, peakFreq: number, dur: number, vol: number) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      filter.type = 'lowpass';
      filter.Q.value = 3.2;

      const t0 = now + startOffset;
      osc1.frequency.setValueAtTime(64, t0);
      osc1.frequency.exponentialRampToValueAtTime(peakFreq, t0 + dur * 0.48);
      osc1.frequency.exponentialRampToValueAtTime(76, t0 + dur);
      osc2.frequency.setValueAtTime(128, t0);
      osc2.frequency.exponentialRampToValueAtTime(peakFreq * 2.0, t0 + dur * 0.48);
      osc2.frequency.exponentialRampToValueAtTime(152, t0 + dur);

      filter.frequency.setValueAtTime(240, t0);
      filter.frequency.exponentialRampToValueAtTime(1450, t0 + dur * 0.46);
      filter.frequency.exponentialRampToValueAtTime(280, t0 + dur);

      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.08);
      gain.gain.exponentialRampToValueAtTime(vol * 0.65, t0 + dur * 0.55);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc1.start(t0);
      osc2.start(t0);
      osc1.stop(t0 + dur + 0.04);
      osc2.stop(t0 + dur + 0.04);
    };
    rev(0.05, 168, 0.85, 0.14);
    rev(1.05, 224, 1.05, 0.17);
  }

  public playLaunchRev(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    filter.type = 'lowpass';
    filter.Q.value = 3.0;
    osc.frequency.setValueAtTime(84, now);
    osc.frequency.exponentialRampToValueAtTime(275, now + 0.68);
    osc.frequency.exponentialRampToValueAtTime(124, now + 1.05);
    osc2.frequency.setValueAtTime(168, now);
    osc2.frequency.exponentialRampToValueAtTime(550, now + 0.68);
    osc2.frequency.exponentialRampToValueAtTime(248, now + 1.05);
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1950, now + 0.62);
    filter.frequency.exponentialRampToValueAtTime(520, now + 1.05);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.2, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.08);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 1.12);
    osc2.stop(now + 1.12);
  }

  public playCrash(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Low impact punch
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    subGain.gain.setValueAtTime(0.24, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.58);

    // Metallic crunch burst
    const crunch = this.ctx.createBufferSource();
    crunch.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.6);
    const crunchGain = this.ctx.createGain();
    crunchGain.gain.setValueAtTime(0.22, now);
    crunchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    crunch.connect(filter);
    filter.connect(crunchGain);
    crunchGain.connect(this.sfxGain);
    crunch.start(now);
    crunch.stop(now + 0.68);
  }

  public dispose(): void {
    this.musicMode = 'off';
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.compressor = null;
    this.started = false;
  }
}
