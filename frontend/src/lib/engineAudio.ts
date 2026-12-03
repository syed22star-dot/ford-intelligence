"use client";

import { getVehicleAudioProfile, type VehicleAudioProfile } from "./vehicleAudioProfiles";

export interface LiveAudioTelemetry {
  speedMs?: number;
  rpmRatio?: number; // 0 = off, 0.18 = idle, 1.0 = redline
  drifting?: boolean;
  braking?: boolean;
  reversing?: boolean;
  xOffsetM?: number;
  interiorPerspective?: boolean;
}

/**
 * Multi-family physically grounded Web Audio synthesizer with per-vehicle firing waveforms,
 * RPM-scaled cylinder harmonics, WaveShaper exhaust saturation, diesel injector knock pulse bus,
 * commercial cooling-fan rush, variable turbo whistle, overrun crackle gating, and interior/exterior acoustics.
 */
export interface EngineAudioController {
  unlockAndStart: (slugOrModel?: string) => boolean;
  setProfile: (slugOrModel: string) => void;
  getProfile: () => VehicleAudioProfile;
  triggerIgnition: () => void;
  triggerShutdown: () => void;
  triggerRevBurst: (intensity?: number) => void;
  triggerBrakeScrub: () => void;
  setTelemetry: (tel: LiveAudioTelemetry) => void;
  /** Legacy compatibility helper used by older callers */
  setThrottle: (rpmRatio: number, speedRatio?: number) => void;
  setMuted: (muted: boolean) => void;
  isMuted: () => boolean;
  setVolume: (vol: number) => void;
  getVolume: () => number;
  isUnlocked: () => boolean;
  stopAll: () => void;
}

let activeAudioCleanup: (() => void) | null = null;
let sharedMasterVolume = 0.78;
let sharedMuted = false;

const audioStopListeners = new Set<() => void>();

export function subscribeGlobalAudioStop(cb: () => void): () => void {
  audioStopListeners.add(cb);
  return () => {
    audioStopListeners.delete(cb);
  };
}

export function getGlobalAudioPrefs(): { volume: number; muted: boolean } {
  return { volume: sharedMasterVolume, muted: sharedMuted };
}

export function setGlobalAudioVolume(v: number): void {
  sharedMasterVolume = Math.max(0, Math.min(1, v));
}

export function setGlobalAudioMuted(m: boolean): void {
  sharedMuted = m;
}

export function stopAllActiveVehicleAudio(): void {
  if (activeAudioCleanup) {
    const fn = activeAudioCleanup;
    activeAudioCleanup = null;
    fn();
  }
  audioStopListeners.forEach((cb) => cb());
}

let globalAudioGuardsAttached = false;
function attachGlobalAudioLifecycleGuards(): void {
  if (globalAudioGuardsAttached || typeof window === "undefined" || typeof document === "undefined") return;
  globalAudioGuardsAttached = true;
  const haltOnLeave = () => stopAllActiveVehicleAudio();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      haltOnLeave();
    }
  });
  window.addEventListener("pagehide", haltOnLeave);
  window.addEventListener("beforeunload", haltOnLeave);
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext ||
    null
  );
}

function createCombustionShaperCurve(amount = 2.6): Float32Array<ArrayBuffer> {
  const n = 512;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const norm = Math.tanh(amount);
  for (let i = 0; i < n; i += 1) {
    const x = (i * 2) / (n - 1) - 1;
    // Asymmetric tanh saturation: higher amount yields throaty even+odd exhaust harmonics; ~1.15 stays clean NA
    const raw = Math.tanh((x + (amount > 2.0 ? 0.08 : 0.02) * x * x) * amount);
    curve[i] = norm > 1e-4 ? raw / norm : x;
  }
  return curve;
}

function createPinkishNoiseBuffer(ctx: AudioContext, seconds = 2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    lastOut = (lastOut + 0.09 * white) / 1.09;
    data[i] = white * 0.42 + lastOut * 1.45;
  }
  return buffer;
}

function createImpulseClickBuffer(ctx: AudioContext, rateHz = 18, seconds = 2): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const period = Math.max(120, Math.floor(ctx.sampleRate / Math.max(6, rateHz)));
  for (let i = 0; i < length; i += 1) {
    const phase = i % period;
    // Authentic common-rail diesel compression-ignition knock transient (~5ms punch @ 1.6-2.4kHz)
    if (phase < 240) {
      const env = Math.exp(-phase / 64);
      const ping =
        Math.sin(phase * 0.24) * 0.65 +
        Math.sin(phase * 0.41) * 0.45 +
        (Math.random() * 2 - 1) * 0.72;
      data[i] = Math.max(-1, Math.min(1, env * ping));
    } else {
      data[i] = (Math.random() * 2 - 1) * 0.04;
    }
  }
  return buffer;
}

/**
 * Play a concise 2.6-second catalog card audio preview (crank -> bark -> idle settle) with single-instance lock.
 */
export function playVehicleCatalogPreview(slugOrModel: string, durationMs = 2600): () => void {
  const ctrl = createEngineAudioController(slugOrModel);
  const ok = ctrl.unlockAndStart(slugOrModel);
  if (!ok) return () => ctrl.stopAll();
  ctrl.triggerIgnition();
  const revTimer = window.setTimeout(() => {
    ctrl.triggerRevBurst(0.88);
  }, 540);
  const stopTimer = window.setTimeout(() => {
    ctrl.stopAll();
  }, durationMs);
  return () => {
    window.clearTimeout(revTimer);
    window.clearTimeout(stopTimer);
    ctrl.stopAll();
  };
}

export function createEngineAudioController(initialModel = "ford-mustang"): EngineAudioController {
  let profile: VehicleAudioProfile = getVehicleAudioProfile(initialModel);
  let ctx: AudioContext | null = null;
  let running = false;
  let muted = sharedMuted;
  let volume = sharedMasterVolume;
  let unlocked = false;

  // Master & stereo chain
  let comp: DynamicsCompressorNode | null = null;
  let master: GainNode | null = null;
  let panner: StereoPannerNode | null = null;
  let exhaustFormant: BiquadFilterNode | null = null;
  let cabinFilter: BiquadFilterNode | null = null;
  let engineGain: GainNode | null = null;
  let shaper: WaveShaperNode | null = null;

  // Firing-order oscillators & per-layer gain trims
  let oscFund: OscillatorNode | null = null;
  let oscHarm: OscillatorNode | null = null;
  let harmGain: GainNode | null = null;
  let oscIntake: OscillatorNode | null = null;
  let intakeGain: GainNode | null = null;
  let oscSub: OscillatorNode | null = null;
  let subGain: GainNode | null = null;
  let oscTurbo: OscillatorNode | null = null;
  let oscTurboGain: GainNode | null = null;
  let camLopeLfo: OscillatorNode | null = null;
  let camLopeGain: GainNode | null = null;

  // Diesel injector knock pulse bus & commercial cooling-fan rush bus
  let knockSrc: AudioBufferSourceNode | null = null;
  let knockFilter: BiquadFilterNode | null = null;
  let knockGain: GainNode | null = null;

  let fanNoiseSrc: AudioBufferSourceNode | null = null;
  let fanFilter: BiquadFilterNode | null = null;
  let fanGain: GainNode | null = null;

  // Tire, squeal, and exhaust crackle noise buses
  let roadNoiseSrc: AudioBufferSourceNode | null = null;
  let roadFilter: BiquadFilterNode | null = null;
  let roadGain: GainNode | null = null;

  let squealNoiseSrc: AudioBufferSourceNode | null = null;
  let squealFilter: BiquadFilterNode | null = null;
  let squealFilter2: BiquadFilterNode | null = null;
  let squealGain: GainNode | null = null;

  let crackleNoiseSrc: AudioBufferSourceNode | null = null;
  let crackleFilter: BiquadFilterNode | null = null;
  let crackleGain: GainNode | null = null;

  let revBoostEndTime = 0;
  let prevRpm = 0.2;
  let crackleCooldownUntil = 0;
  let shutdownPending = false;
  const popTimers = new Set<number>();

  attachGlobalAudioLifecycleGuards();

  const myCleanup = () => {
    running = false;
    unlocked = false;
    popTimers.forEach((id) => window.clearTimeout(id));
    popTimers.clear();
    [oscFund, oscHarm, oscIntake, oscSub, oscTurbo, camLopeLfo].forEach((node) => {
      try {
        node?.stop();
        node?.disconnect();
      } catch {
        // ignore
      }
    });
    [knockSrc, fanNoiseSrc, roadNoiseSrc, squealNoiseSrc, crackleNoiseSrc].forEach((node) => {
      try {
        node?.stop();
        node?.disconnect();
      } catch {
        // ignore
      }
    });
    [
      master,
      comp,
      panner,
      cabinFilter,
      exhaustFormant,
      shaper,
      harmGain,
      intakeGain,
      subGain,
      knockFilter,
      knockGain,
      fanFilter,
      fanGain,
    ].forEach((node) => {
      try {
        node?.disconnect();
      } catch {
        // ignore
      }
    });
    if (ctx) {
      const c = ctx;
      ctx = null;
      c.close().catch(() => {});
    }
    oscFund = null;
    oscHarm = null;
    harmGain = null;
    oscIntake = null;
    intakeGain = null;
    oscSub = null;
    subGain = null;
    oscTurbo = null;
    camLopeLfo = null;
    knockSrc = null;
    knockFilter = null;
    knockGain = null;
    fanNoiseSrc = null;
    fanFilter = null;
    fanGain = null;
    roadNoiseSrc = null;
    squealNoiseSrc = null;
    crackleNoiseSrc = null;
    master = null;
    comp = null;
    panner = null;
    cabinFilter = null;
    exhaustFormant = null;
    shaper = null;
    engineGain = null;
    oscTurboGain = null;
    camLopeGain = null;
    roadFilter = null;
    roadGain = null;
    squealFilter = null;
    squealFilter2 = null;
    squealGain = null;
    crackleFilter = null;
    crackleGain = null;
  };

  const applyMasterLevel = (scale = 1.0) => {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const targetGain = muted || !running ? 0.0001 : Math.max(0.0001, volume * 0.64 * scale);
    master.gain.setTargetAtTime(targetGain, now, 0.04);
  };

  const syncProfileParameters = () => {
    if (!ctx) return;
    const sp = profile.synthParams;
    const now = ctx.currentTime;
    if (oscFund) oscFund.type = sp.fundamentalWave;
    if (oscHarm) oscHarm.type = sp.harmonicWave;
    if (harmGain) harmGain.gain.setTargetAtTime(sp.harmonicGain, now, 0.04);
    if (intakeGain) intakeGain.gain.setTargetAtTime(sp.intakeGain, now, 0.04);
    if (subGain) subGain.gain.setTargetAtTime(sp.subGain, now, 0.04);
    if (shaper) {
      shaper.curve = createCombustionShaperCurve(sp.waveshaperDrive);
    }
    if (exhaustFormant) {
      exhaustFormant.frequency.setTargetAtTime(sp.exhaustFormantHz, now, 0.05);
      exhaustFormant.gain.setTargetAtTime(sp.exhaustFormantGainDb, now, 0.05);
    }
    if (camLopeLfo && camLopeGain) {
      camLopeLfo.frequency.setTargetAtTime(sp.camLopeRateHz, now, 0.05);
      camLopeGain.gain.setTargetAtTime(sp.camLopeDepth, now, 0.05);
    }
    if (knockGain) {
      knockGain.gain.setTargetAtTime(sp.dieselKnockGain > 0 ? sp.dieselKnockGain * 1.15 : 0.0001, now, 0.05);
    }
    if (fanGain) {
      fanGain.gain.setTargetAtTime(sp.vanCoolingFanGain > 0 ? sp.vanCoolingFanGain * 0.25 : 0.0001, now, 0.05);
    }
  };

  const triggerOverrunPop = (strength = 0.65, interiorPerspective = false) => {
    const sp = profile.synthParams;
    if (!sp.overrunPops || !ctx || !crackleGain || !crackleFilter || muted) return;
    const now = ctx.currentTime;
    if (now < crackleCooldownUntil) return;
    crackleCooldownUntil = now + 0.16;
    const atten = interiorPerspective ? 0.35 : 1.0;
    const freq = (sp.doublePopSnap ? 420 : 580) + Math.random() * 440;
    crackleFilter.frequency.setValueAtTime(freq, now);
    crackleGain.gain.cancelScheduledValues(now);
    crackleGain.gain.setValueAtTime(0.001, now);
    crackleGain.gain.linearRampToValueAtTime(Math.min(0.42, (0.20 + strength * 0.22) * atten), now + 0.014);
    crackleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    if (sp.doublePopSnap) {
      const t2 = now + 0.075;
      crackleGain.gain.setValueAtTime(0.28 * strength * atten, t2);
      crackleGain.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.085);
    }
  };

  const ensureNodesStarted = (): boolean => {
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return false;
    if (ctx && running) return true;

    if (activeAudioCleanup && activeAudioCleanup !== myCleanup) {
      activeAudioCleanup();
    }
    activeAudioCleanup = myCleanup;

    try {
      ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }
      unlocked = ctx.state === "running";
      const sp = profile.synthParams;

      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 3.6;
      comp.attack.value = 0.004;
      comp.release.value = 0.12;

      master = ctx.createGain();
      master.gain.value = 0.0001;

      panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;

      shaper = ctx.createWaveShaper();
      shaper.curve = createCombustionShaperCurve(sp.waveshaperDrive);
      shaper.oversample = "2x";

      exhaustFormant = ctx.createBiquadFilter();
      exhaustFormant.type = "peaking";
      exhaustFormant.frequency.value = sp.exhaustFormantHz;
      exhaustFormant.Q.value = 1.9;
      exhaustFormant.gain.value = sp.exhaustFormantGainDb;

      cabinFilter = ctx.createBiquadFilter();
      cabinFilter.type = "lowpass";
      cabinFilter.frequency.value = sp.lowpassBaseHz;
      cabinFilter.Q.value = 0.85;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0.72;

      // Primary firing order stack
      oscFund = ctx.createOscillator();
      oscFund.type = sp.fundamentalWave;
      oscFund.frequency.value = profile.baseIdleHz;

      oscHarm = ctx.createOscillator();
      oscHarm.type = sp.harmonicWave;
      oscHarm.frequency.value = profile.baseIdleHz * sp.harmonicRatio;
      harmGain = ctx.createGain();
      harmGain.gain.value = sp.harmonicGain;

      oscIntake = ctx.createOscillator();
      oscIntake.type = "square";
      oscIntake.frequency.value = profile.baseIdleHz * 3.0;
      intakeGain = ctx.createGain();
      intakeGain.gain.value = sp.intakeGain;

      oscSub = ctx.createOscillator();
      oscSub.type = "sine";
      oscSub.frequency.value = profile.baseIdleHz * 0.5;
      subGain = ctx.createGain();
      subGain.gain.value = sp.subGain;

      oscTurbo = ctx.createOscillator();
      oscTurbo.type = "sine";
      oscTurbo.frequency.value = sp.turboWhistleMinHz || 1100;
      oscTurboGain = ctx.createGain();
      oscTurboGain.gain.value = 0.0001;

      camLopeLfo = ctx.createOscillator();
      camLopeLfo.type = "sine";
      camLopeLfo.frequency.value = sp.camLopeRateHz;
      camLopeGain = ctx.createGain();
      camLopeGain.gain.value = sp.camLopeDepth;

      const noiseBuf = createPinkishNoiseBuffer(ctx, 2);
      const clickBuf = createImpulseClickBuffer(ctx, sp.dieselKnockRateHz, 2);

      // Dedicated diesel compression-ignition knock bus
      knockSrc = ctx.createBufferSource();
      knockSrc.buffer = clickBuf;
      knockSrc.loop = true;
      knockSrc.playbackRate.value = 1.0;
      knockFilter = ctx.createBiquadFilter();
      knockFilter.type = "bandpass";
      knockFilter.frequency.value = 1820;
      knockFilter.Q.value = 1.15;
      knockGain = ctx.createGain();
      knockGain.gain.value = sp.dieselKnockGain > 0 ? sp.dieselKnockGain * 1.15 : 0.0001;

      // Dedicated commercial van cooling-fan air rush bus
      fanNoiseSrc = ctx.createBufferSource();
      fanNoiseSrc.buffer = noiseBuf;
      fanNoiseSrc.loop = true;
      fanFilter = ctx.createBiquadFilter();
      fanFilter.type = "bandpass";
      fanFilter.frequency.value = 560;
      fanFilter.Q.value = 1.1;
      fanGain = ctx.createGain();
      fanGain.gain.value = sp.vanCoolingFanGain > 0 ? sp.vanCoolingFanGain * 0.25 : 0.0001;

      roadNoiseSrc = ctx.createBufferSource();
      roadNoiseSrc.buffer = noiseBuf;
      roadNoiseSrc.loop = true;
      roadFilter = ctx.createBiquadFilter();
      roadFilter.type = "bandpass";
      roadFilter.frequency.value = 140;
      roadFilter.Q.value = 0.85;
      roadGain = ctx.createGain();
      roadGain.gain.value = 0.025;

      squealNoiseSrc = ctx.createBufferSource();
      squealNoiseSrc.buffer = noiseBuf;
      squealNoiseSrc.loop = true;
      squealFilter = ctx.createBiquadFilter();
      squealFilter.type = "bandpass";
      squealFilter.frequency.value = 1180;
      squealFilter.Q.value = 5.5;
      squealFilter2 = ctx.createBiquadFilter();
      squealFilter2.type = "peaking";
      squealFilter2.frequency.value = 2240;
      squealFilter2.Q.value = 4.0;
      squealFilter2.gain.value = 5.5;
      squealGain = ctx.createGain();
      squealGain.gain.value = 0.0001;

      crackleNoiseSrc = ctx.createBufferSource();
      crackleNoiseSrc.buffer = noiseBuf;
      crackleNoiseSrc.loop = true;
      crackleFilter = ctx.createBiquadFilter();
      crackleFilter.type = "bandpass";
      crackleFilter.frequency.value = 680;
      crackleFilter.Q.value = 1.4;
      crackleGain = ctx.createGain();
      crackleGain.gain.value = 0.0001;

      oscFund.connect(shaper);
      oscHarm.connect(harmGain);
      harmGain.connect(shaper);
      oscIntake.connect(intakeGain);
      intakeGain.connect(shaper);
      oscSub.connect(subGain);
      subGain.connect(shaper);

      shaper.connect(exhaustFormant);
      exhaustFormant.connect(cabinFilter);

      oscTurbo.connect(oscTurboGain);
      oscTurboGain.connect(cabinFilter);

      knockSrc.connect(knockFilter);
      knockFilter.connect(knockGain);
      knockGain.connect(engineGain);

      fanNoiseSrc.connect(fanFilter);
      fanFilter.connect(fanGain);
      fanGain.connect(engineGain);

      camLopeLfo.connect(camLopeGain);
      camLopeGain.connect(oscFund.frequency);

      cabinFilter.connect(engineGain);
      engineGain.connect(panner || comp);

      roadNoiseSrc.connect(roadFilter);
      roadFilter.connect(roadGain);
      roadGain.connect(panner || comp);

      squealNoiseSrc.connect(squealFilter);
      squealFilter.connect(squealFilter2);
      squealFilter2.connect(squealGain);
      squealGain.connect(panner || comp);

      crackleNoiseSrc.connect(crackleFilter);
      crackleFilter.connect(crackleGain);
      crackleGain.connect(panner || comp);

      if (panner) {
        panner.connect(comp);
      }
      comp.connect(master);
      master.connect(ctx.destination);

      oscFund.start();
      oscHarm.start();
      oscIntake.start();
      oscSub.start();
      oscTurbo.start();
      camLopeLfo.start();
      knockSrc.start();
      fanNoiseSrc.start();
      roadNoiseSrc.start();
      squealNoiseSrc.start();
      crackleNoiseSrc.start();

      running = true;
      unlocked = true;
      shutdownPending = false;
      applyMasterLevel(1.0);
      return true;
    } catch {
      myCleanup();
      return false;
    }
  };

  const applyTelemetry = (tel: LiveAudioTelemetry) => {
    if (!ctx || !running || !oscFund || !oscHarm || !oscIntake || !oscSub || !cabinFilter) return;
    if (shutdownPending) return;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const rawRpm = Math.max(0, Math.min(1, tel.rpmRatio ?? 0.2));
    const rpm = now < revBoostEndTime ? Math.max(rawRpm, 0.84) : rawRpm;
    const speed = Math.abs(tel.speedMs ?? 0);
    const isOff = rpm <= 0.01 && speed <= 0.02;

    if (isOff) {
      master?.gain.setTargetAtTime(0.0001, now, 0.08);
      prevRpm = 0;
      return;
    }

    const sp = profile.synthParams;
    // Cabin acoustic perspective attenuates volume & rolls off high exterior exhaust harmonics
    applyMasterLevel(tel.interiorPerspective ? 0.56 : 1.0);

    if (prevRpm - rpm > 0.14 && prevRpm > 0.55 && sp.overrunPops) {
      triggerOverrunPop(0.75, Boolean(tel.interiorPerspective));
    }
    prevRpm = rpm;

    const baseHz = profile.baseIdleHz;
    const topHz = profile.redlineHz;
    const targetHz = baseHz + (topHz - baseHz) * Math.pow(rpm, 1.05);

    oscFund.frequency.setTargetAtTime(targetHz, now, 0.045);
    oscHarm.frequency.setTargetAtTime(targetHz * sp.harmonicRatio, now, 0.045);
    oscIntake.frequency.setTargetAtTime(targetHz * 3.0, now, 0.05);
    oscSub.frequency.setTargetAtTime(targetHz * 0.5, now, 0.055);

    if (exhaustFormant) {
      exhaustFormant.frequency.setTargetAtTime(Math.max(76, sp.exhaustFormantHz + rpm * targetHz * 0.55), now, 0.06);
    }
    if (camLopeGain) {
      const chopAmt = rpm < 0.32 ? sp.camLopeDepth : sp.camLopeDepth * 0.18;
      camLopeGain.gain.setTargetAtTime(chopAmt, now, 0.08);
    }

    if (knockSrc && knockGain) {
      const knockRateRatio = 0.8 + rpm * 1.45;
      knockSrc.playbackRate.setTargetAtTime(knockRateRatio, now, 0.06);
      const knockLv =
        sp.dieselKnockGain > 0
          ? sp.dieselKnockGain * 1.15 * (0.62 + (1 - rpm * 0.35) * 0.38) * (tel.interiorPerspective ? 0.60 : 1.0)
          : 0.0001;
      knockGain.gain.setTargetAtTime(knockLv, now, 0.05);
    }

    if (fanFilter && fanGain) {
      fanFilter.frequency.setTargetAtTime(480 + rpm * 520, now, 0.08);
      const fanLv = sp.vanCoolingFanGain > 0 ? sp.vanCoolingFanGain * (0.22 + rpm * 0.78) : 0.0001;
      fanGain.gain.setTargetAtTime(fanLv, now, 0.06);
    }

    if (oscTurbo && oscTurboGain) {
      const turboLevel =
        sp.turboGain > 0 && profile.hasTurboSpool
          ? Math.max(0.0001, (rpm - 0.26) * sp.turboGain * (tel.interiorPerspective ? 0.62 : 1.0))
          : 0.0001;
      const tSpan = Math.max(100, sp.turboWhistleMaxHz - sp.turboWhistleMinHz);
      oscTurbo.frequency.setTargetAtTime(sp.turboWhistleMinHz + rpm * tSpan, now, 0.07);
      oscTurboGain.gain.setTargetAtTime(turboLevel, now, 0.08);
    }

    const exteriorCutoff = sp.lowpassBaseHz + rpm * sp.lowpassSpanHz + (tel.reversing ? 180 : 0);
    const interiorCutoff = Math.min(exteriorCutoff, 360 + rpm * 480);
    cabinFilter.frequency.setTargetAtTime(tel.interiorPerspective ? interiorCutoff : exteriorCutoff, now, 0.07);

    if (panner && typeof tel.xOffsetM === "number") {
      panner.pan.setTargetAtTime(
        tel.interiorPerspective ? 0 : Math.max(-0.75, Math.min(0.75, tel.xOffsetM * 0.16)),
        now,
        0.08
      );
    }

    if (roadFilter && roadGain) {
      const tireLevel = tel.braking ? 0.28 : Math.min(0.32, 0.025 + speed * 0.052);
      roadFilter.frequency.setTargetAtTime(tel.braking ? 360 : 120 + speed * 38, now, 0.06);
      roadGain.gain.setTargetAtTime(
        muted ? 0.0001 : tireLevel * (tel.interiorPerspective ? 0.44 : 1.0),
        now,
        0.045
      );
    }

    if (squealFilter && squealGain) {
      const squealOn = Boolean(tel.drifting) && !muted;
      squealFilter.frequency.setTargetAtTime(1160 + rpm * 420, now, 0.045);
      squealGain.gain.setTargetAtTime(
        squealOn ? (tel.interiorPerspective ? 0.12 : 0.34) : 0.0001,
        now,
        0.04
      );
    }
  };

  const controller: EngineAudioController = {
    unlockAndStart: (slugOrModel?: string) => {
      if (slugOrModel) profile = getVehicleAudioProfile(slugOrModel);
      if (typeof window !== "undefined") {
        (window as unknown as { __fiActiveAudioCtrl?: EngineAudioController }).__fiActiveAudioCtrl = controller;
      }
      return ensureNodesStarted();
    },
    setProfile: (slugOrModel: string) => {
      profile = getVehicleAudioProfile(slugOrModel);
      if (ctx && running) {
        syncProfileParameters();
        applyTelemetry({ rpmRatio: 0.22, speedMs: 0 });
      }
    },
    getProfile: () => profile,
    triggerIgnition: () => {
      if (!ensureNodesStarted() || !ctx || !oscFund || !cabinFilter || !master) return;
      shutdownPending = false;
      const now = ctx.currentTime;
      const sp = profile.synthParams;
      applyMasterLevel(1.0);
      // Heavy compression diesels crank deeper and settle quickly; V8/petrol flares enthusiastically
      const crankFlare = profile.engineFamily === "coyote_v8" ? 2.6 : sp.dieselKnockGain > 0.3 ? 1.85 : 2.15;
      oscFund.frequency.cancelScheduledValues(now);
      oscFund.frequency.setValueAtTime(profile.baseIdleHz * 0.56, now);
      oscFund.frequency.linearRampToValueAtTime(profile.baseIdleHz * 0.74, now + 0.15);
      oscFund.frequency.linearRampToValueAtTime(profile.baseIdleHz * 0.62, now + 0.28);
      oscFund.frequency.exponentialRampToValueAtTime(profile.baseIdleHz * crankFlare, now + 0.52);
      oscFund.frequency.exponentialRampToValueAtTime(profile.baseIdleHz * 1.04, now + 1.18);
      cabinFilter.frequency.setValueAtTime(sp.lowpassBaseHz * 1.5, now + 0.44);
      cabinFilter.frequency.exponentialRampToValueAtTime(sp.lowpassBaseHz, now + 1.18);
      if (sp.overrunPops && sp.doublePopSnap) {
        const tid = window.setTimeout(() => {
          popTimers.delete(tid);
          triggerOverrunPop(0.55, false);
        }, 720);
        popTimers.add(tid);
      }
    },
    triggerShutdown: () => {
      if (!ctx || !running || !oscFund || !master) return;
      shutdownPending = true;
      popTimers.forEach((id) => window.clearTimeout(id));
      popTimers.clear();
      const now = ctx.currentTime;
      oscFund.frequency.cancelScheduledValues(now);
      oscFund.frequency.setValueAtTime(Math.max(24, oscFund.frequency.value), now);
      oscFund.frequency.exponentialRampToValueAtTime(Math.max(14, profile.baseIdleHz * 0.34), now + 0.42);
      master.gain.setTargetAtTime(0.0001, now + 0.16, 0.10);
    },
    triggerRevBurst: (intensity = 0.90) => {
      if (!ensureNodesStarted() || !ctx || !oscFund || !cabinFilter) return;
      shutdownPending = false;
      const now = ctx.currentTime;
      const sp = profile.synthParams;
      const peakHz = profile.baseIdleHz + (profile.redlineHz - profile.baseIdleHz) * Math.min(1, intensity);
      revBoostEndTime = now + 1.25;
      oscFund.frequency.cancelScheduledValues(now);
      oscFund.frequency.setValueAtTime(Math.max(profile.baseIdleHz, oscFund.frequency.value), now);
      oscFund.frequency.exponentialRampToValueAtTime(peakHz, now + 0.26);
      oscFund.frequency.exponentialRampToValueAtTime(peakHz * 0.90, now + 0.52);
      oscFund.frequency.exponentialRampToValueAtTime(profile.baseIdleHz * 1.15, now + 1.28);
      cabinFilter.frequency.cancelScheduledValues(now);
      cabinFilter.frequency.setValueAtTime(sp.lowpassBaseHz, now);
      cabinFilter.frequency.exponentialRampToValueAtTime(sp.lowpassBaseHz + sp.lowpassSpanHz, now + 0.26);
      cabinFilter.frequency.exponentialRampToValueAtTime(sp.lowpassBaseHz, now + 1.28);
      if (sp.overrunPops) {
        const tid = window.setTimeout(() => {
          popTimers.delete(tid);
          triggerOverrunPop(0.85, false);
        }, 540);
        popTimers.add(tid);
      }
    },
    triggerBrakeScrub: () => {
      if (!ensureNodesStarted() || !ctx || !roadFilter || !roadGain) return;
      const now = ctx.currentTime;
      roadFilter.frequency.setTargetAtTime(340, now, 0.03);
      roadGain.gain.setValueAtTime(muted ? 0.0001 : 0.34, now);
      roadGain.gain.setTargetAtTime(0.025, now + 0.50, 0.12);
    },
    setTelemetry: applyTelemetry,
    setThrottle: (rpmRatio: number, speedRatio = 0) => {
      applyTelemetry({
        rpmRatio: Math.max(0.18, Math.min(1, rpmRatio)),
        speedMs: speedRatio * 5.0,
      });
    },
    setMuted: (m: boolean) => {
      muted = m;
      setGlobalAudioMuted(m);
      applyMasterLevel(1.0);
    },
    isMuted: () => muted,
    setVolume: (vol: number) => {
      volume = Math.max(0, Math.min(1, vol));
      setGlobalAudioVolume(volume);
      applyMasterLevel(1.0);
    },
    getVolume: () => volume,
    isUnlocked: () => unlocked,
    stopAll: () => {
      if (activeAudioCleanup === myCleanup) {
        activeAudioCleanup = null;
      }
      myCleanup();
    },
  };
  if (typeof window !== "undefined") {
    (window as unknown as { __fiActiveAudioCtrl?: EngineAudioController }).__fiActiveAudioCtrl = controller;
  }
  return controller;
}
