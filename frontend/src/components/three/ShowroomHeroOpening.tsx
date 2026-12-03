"use client";

import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import {
  ArrowRight,
  Compass,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  SHOWROOM_FINISH_PALETTE,
  VehicleRiggedModel,
  type VehiclePlaybackMode,
} from "@/components/three/VehicleRiggedModel";
import { ShowroomEnvironmentStage } from "@/components/three/ShowroomEnvironments";
import { VehicleVfxEffects } from "@/components/three/VehicleVfxEffects";
import { FordBrandEmblem } from "@/components/ui/FordBrandEmblem";
import { AUTHOR_PROFILE } from "@/lib/authorProfile";
import {
  createEngineAudioController,
  getGlobalAudioPrefs,
  subscribeGlobalAudioStop,
  type EngineAudioController,
} from "@/lib/engineAudio";
import { getVehicleAudioProfile } from "@/lib/vehicleAudioProfiles";
import { getVersionedGlbUrl } from "@/lib/vehicleAssetVersions";
import { computeBoundedCameraGoal, getVehicleCameraProfile } from "@/lib/vehicleCameraProfiles";
import { createInitialTelemetry, type VehicleMotionTelemetry } from "@/lib/vehicleMotion";
import type { VehicleCapabilities } from "@/lib/types";

const MUSTANG_VERSIONED_GLB = getVersionedGlbUrl("ford-mustang");

// Module-level marker: replays automatically on every fresh document load or browser refresh,
// while skipping unrequested replays during internal SPA navigation.
let heroIntroPlayedThisDocumentLoad = false;

const MUSTANG_CAPS: VehicleCapabilities = {
  nativeGlb: true,
  interactive3D: true,
  paintCustomization: true,
  paintMethod: "multi_material_pbr",
  wheelRotation: true,
  frontSteering: true,
  steeringWheelRotation: true,
  lightAnimation: true,
  doorsOpenable: false,
  turntable: true,
  drivePreview: true,
  reversePreview: true,
  frontYawRad: 0,
  wheelRadiusM: 0.36,
  wheelNodeNames: ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"],
  frontSteerNodeNames: ["Steer_FL", "Steer_FR"],
  lightNodeNames: ["Light_Headlights", "Light_Taillights"],
  polygons: 242810,
  drawCallsEst: 36,
  optimizedBytes: 1711876,
};

const SHOT_METADATA = [
  { label: "01 · Ignition & Grille Reveal", range: [0, 0.13] },
  { label: "02 · S550 Interior Entry", range: [0.13, 0.24] },
  { label: "03 · Cockpit, Console & Pedals", range: [0.24, 0.50] },
  { label: "04 · Exterior Profile & Launch", range: [0.50, 0.62] },
  { label: "05 · Arena Drift, Smoke & Braking", range: [0.62, 0.86] },
  { label: "06 · Flagship Showroom Reveal", range: [0.86, 1.0] },
] as const;

const TOTAL_INTRO_SECONDS = 18.5;

function HeroFirstFrameSignal({
  ready,
  onPainted,
}: {
  ready: boolean;
  onPainted: () => void;
}) {
  const firedRef = useRef(false);
  useEffect(() => {
    if (!ready) firedRef.current = false;
  }, [ready]);
  useFrame(() => {
    if (ready && !firedRef.current) {
      firedRef.current = true;
      onPainted();
    }
  });
  return null;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

class HeroCanvasErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function resolveShotIndex(progress: number): number {
  for (let i = 0; i < SHOT_METADATA.length; i += 1) {
    if (progress < SHOT_METADATA[i].range[1]) return i;
  }
  return SHOT_METADATA.length - 1;
}

function HeroDemandInvalidator({ signal }: { signal: string }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, signal]);
  return null;
}

function HeroCommercialDirector({
  introPlaying,
  paused,
  introProgressRef,
  telemetryRef,
  audioCtrlRef,
  soundEnabled,
  modelReady,
  controlsRef,
  progressBarRef,
  veilDivRef,
  onShotChange,
  onExhaustRevChange,
  onIntroComplete,
  onInteriorStateChange,
}: {
  introPlaying: boolean;
  paused: boolean;
  introProgressRef: React.MutableRefObject<number>;
  telemetryRef: React.MutableRefObject<VehicleMotionTelemetry>;
  audioCtrlRef: React.MutableRefObject<EngineAudioController | null>;
  soundEnabled: boolean;
  modelReady: boolean;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
  progressBarRef: React.RefObject<HTMLDivElement | null>;
  veilDivRef: React.RefObject<HTMLDivElement | null>;
  onShotChange: (shot: number) => void;
  onExhaustRevChange: (active: boolean) => void;
  onIntroComplete: () => void;
  onInteriorStateChange: (inside: boolean) => void;
}) {
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const profile = useMemo(() => getVehicleCameraProfile("ford-mustang"), []);
  const lastShotRef = useRef(-1);
  const lastInteriorRef = useRef(false);
  const lastExhaustRevRef = useRef(false);
  const lastVeilRef = useRef(0);
  const revFiredRef = useRef(false);
  const launchRevFiredRef = useRef(false);
  const ignitionFiredRef = useRef(false);
  const settledOnceRef = useRef(false);

  const aspect = size.width / Math.max(1, size.height);
  const lookVec = useMemo(() => new THREE.Vector3(), []);
  const currentLookVec = useMemo(() => new THREE.Vector3(0, 0.42, 0.6), []);
  const goalVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const cam = state.camera;
    const controls = controlsRef.current;
    const persp = cam as THREE.PerspectiveCamera;

    const pCur = introProgressRef.current;
    if (introPlaying && pCur < 0.015 && lastShotRef.current > 0) {
      lastShotRef.current = -1;
      ignitionFiredRef.current = false;
      launchRevFiredRef.current = false;
      revFiredRef.current = false;
    }
    const isInsideCabin = introPlaying && pCur >= 0.195 && pCur < 0.50;
    if (isInsideCabin !== lastInteriorRef.current) {
      lastInteriorRef.current = isInsideCabin;
      onInteriorStateChange(isInsideCabin);
    }

    const exhaustPhase = introPlaying && pCur >= 0.77 && pCur < 0.87;
    if (exhaustPhase !== lastExhaustRevRef.current) {
      lastExhaustRevRef.current = exhaustPhase;
      onExhaustRevChange(exhaustPhase);
    }

    // Update thin progress bar & optical veil directly in DOM to eliminate 10Hz-30Hz React re-renders
    if (progressBarRef.current) {
      progressBarRef.current.style.width = `${Math.round(pCur * 100)}%`;
    }
    let veilAlpha = 0;
    if (introPlaying) {
      const entryDist = Math.abs(pCur - 0.195);
      const exitDist = Math.abs(pCur - 0.50);
      if (entryDist < 0.022) {
        veilAlpha = Math.max(veilAlpha, Math.cos((entryDist / 0.022) * (Math.PI * 0.5)) * 0.92);
      }
      if (exitDist < 0.022) {
        veilAlpha = Math.max(veilAlpha, Math.cos((exitDist / 0.022) * (Math.PI * 0.5)) * 0.92);
      }
    }
    if (Math.abs(veilAlpha - lastVeilRef.current) > 0.02 || (veilAlpha === 0 && lastVeilRef.current !== 0)) {
      lastVeilRef.current = veilAlpha;
      if (veilDivRef.current) {
        veilDivRef.current.style.opacity = veilAlpha.toFixed(3);
        veilDivRef.current.style.display = veilAlpha > 0.01 ? "block" : "none";
      }
    }

    // Continuous Web Audio synchronization whenever sound is enabled (muffled interior vs rich exterior)
    if (soundEnabled && audioCtrlRef.current) {
      const tel = telemetryRef.current;
      audioCtrlRef.current.setTelemetry({
        rpmRatio: exhaustPhase ? Math.max(tel.rpmRatio, 0.88) : tel.rpmRatio,
        speedMs: tel.speedMs,
        drifting: tel.drifting,
        braking: tel.braking,
        reversing: tel.reversing,
        xOffsetM: tel.x,
        interiorPerspective: isInsideCabin,
      });
    }

    if (!introPlaying) {
      if (!settledOnceRef.current && controls) {
        const heroGoal = computeBoundedCameraGoal(profile, "hero", aspect);
        persp.near = heroGoal.near;
        persp.fov = heroGoal.fov;
        persp.updateProjectionMatrix();
        cam.position.set(...heroGoal.pos);
        controls.target.set(...heroGoal.target);
        controls.update();
        settledOnceRef.current = true;
        invalidate();
      }
      return;
    }

    settledOnceRef.current = false;
    if (!modelReady || paused) return;

    const nextP = Math.min(1, introProgressRef.current + dt / TOTAL_INTRO_SECONDS);
    introProgressRef.current = nextP;

    const shot = resolveShotIndex(nextP);
    if (shot !== lastShotRef.current) {
      lastShotRef.current = shot;
      onShotChange(shot);
    }

    if (soundEnabled && audioCtrlRef.current) {
      if (nextP < 0.10 && !ignitionFiredRef.current) {
        ignitionFiredRef.current = true;
        audioCtrlRef.current.triggerIgnition();
      }
      if (nextP >= 0.53 && !launchRevFiredRef.current) {
        launchRevFiredRef.current = true;
        audioCtrlRef.current.triggerRevBurst(0.84);
      }
      if (nextP >= 0.77 && !revFiredRef.current) {
        revFiredRef.current = true;
        audioCtrlRef.current.triggerRevBurst(0.95);
      }
    }

    if (nextP >= 1) {
      ignitionFiredRef.current = false;
      launchRevFiredRef.current = false;
      revFiredRef.current = false;
      if (lastExhaustRevRef.current) {
        lastExhaustRevRef.current = false;
        onExhaustRevChange(false);
      }
      if (veilDivRef.current) {
        veilDivRef.current.style.opacity = "0";
        veilDivRef.current.style.display = "none";
      }
      onInteriorStateChange(false);
      onIntroComplete();
      return;
    }

    const tel = telemetryRef.current;
    const sinY = Math.sin(tel.yaw);
    const cosY = Math.cos(tel.yaw);
    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      tel.x + lx * cosY + lz * sinY,
      ly,
      tel.z - lx * sinY + lz * cosY,
    ];

    let targetNear = 0.08;
    let targetFov = 36;
    let camAlpha = 1 - Math.exp(-4.6 * dt);
    let snapImmediate = false;

    if (shot === 0) {
      // Scene 1 (0..0.13): Dark ignition & front pony grille / LED headlamp reveal
      const u = smoothstep(0, 0.13, nextP);
      goalVec.set(
        THREE.MathUtils.lerp(0.85, -1.65, u),
        THREE.MathUtils.lerp(0.44, 0.84, u),
        THREE.MathUtils.lerp(3.65, 2.55, u)
      );
      lookVec.set(
        THREE.MathUtils.lerp(0.0, -0.22, u),
        THREE.MathUtils.lerp(0.48, 0.58, u),
        THREE.MathUtils.lerp(1.55, 1.05, u)
      );
      targetFov = THREE.MathUtils.lerp(31, 35, u);
      camAlpha = 1 - Math.exp(-4.0 * dt);
    } else if (shot === 1) {
      // Scene 2 (0.13..0.24): Glide to driver side glass (0.13..0.195), optical veil entry, then establish inside cockpit (0.195..0.24)
      if (nextP < 0.195) {
        const u = smoothstep(0.13, 0.195, nextP);
        goalVec.set(
          THREE.MathUtils.lerp(-1.65, -1.16, u),
          THREE.MathUtils.lerp(0.84, 0.94, u),
          THREE.MathUtils.lerp(2.55, 0.12, u)
        );
        lookVec.set(
          THREE.MathUtils.lerp(-0.22, 0.34, u),
          THREE.MathUtils.lerp(0.58, 0.74, u),
          THREE.MathUtils.lerp(1.05, 0.36, u)
        );
        targetFov = THREE.MathUtils.lerp(35, 38, u);
        camAlpha = 1 - Math.exp(-4.8 * dt);
      } else {
        const u = smoothstep(0.195, 0.24, nextP);
        // Directly inside verified interior bounds (near = 0.02, zero clipping)
        goalVec.set(
          THREE.MathUtils.lerp(-0.18, 0.26, u),
          THREE.MathUtils.lerp(0.86, 0.84, u),
          THREE.MathUtils.lerp(-0.18, -0.10, u)
        );
        lookVec.set(
          THREE.MathUtils.lerp(0.16, 0.36, u),
          THREE.MathUtils.lerp(0.68, 0.72, u),
          THREE.MathUtils.lerp(0.48, 0.52, u)
        );
        targetNear = 0.02;
        targetFov = 56;
        snapImmediate = nextP < 0.205;
        camAlpha = 1 - Math.exp(-4.4 * dt);
      }
    } else if (shot === 2) {
      // Scene 3 (0.24..0.50): Unhurried interior cinematography showing steering wheel, gauges, dash, SYNC display, console, shifter, seats & pedals
      targetNear = 0.018;
      camAlpha = 1 - Math.exp(-3.8 * dt);
      if (nextP < 0.33) {
        // 3a: Steering wheel & illuminated dual-barrel instrument cluster (subtle steering motion synced in vehicleMotion)
        const u = smoothstep(0.24, 0.33, nextP);
        goalVec.set(
          THREE.MathUtils.lerp(0.26, 0.35, u),
          THREE.MathUtils.lerp(0.84, 0.81, u),
          THREE.MathUtils.lerp(-0.10, -0.07, u)
        );
        lookVec.set(0.364, 0.72, 0.52);
        targetFov = THREE.MathUtils.lerp(56, 52, u);
      } else if (nextP < 0.415) {
        // 3b: Dashboard, turbine vents, 8" SYNC infotainment display & center console toggle switches
        const u = smoothstep(0.33, 0.415, nextP);
        goalVec.set(
          THREE.MathUtils.lerp(0.35, 0.08, u),
          THREE.MathUtils.lerp(0.81, 0.75, u),
          THREE.MathUtils.lerp(-0.07, 0.02, u)
        );
        lookVec.set(
          THREE.MathUtils.lerp(0.36, 0.05, u),
          THREE.MathUtils.lerp(0.72, 0.62, u),
          THREE.MathUtils.lerp(0.52, 0.44, u)
        );
        targetFov = THREE.MathUtils.lerp(52, 50, u);
      } else {
        // 3c: Panoramic cabin framing center console, gear shifter, handbrake, sport seats & drilled footwell pedals
        const u = smoothstep(0.415, 0.50, nextP);
        goalVec.set(
          THREE.MathUtils.lerp(0.08, -0.24, u),
          THREE.MathUtils.lerp(0.75, 0.86, u),
          THREE.MathUtils.lerp(0.02, -0.22, u)
        );
        lookVec.set(
          THREE.MathUtils.lerp(0.05, 0.16, u),
          THREE.MathUtils.lerp(0.62, 0.52, u),
          THREE.MathUtils.lerp(0.44, 0.34, u)
        );
        targetFov = THREE.MathUtils.lerp(50, 58, u);
      }
    } else if (shot === 3) {
      // Scene 4 (0.50..0.62): Optical exit from cabin into crisp low side profile & alloy wheel launch acceleration
      const u = smoothstep(0.51, 0.62, nextP);
      const sidePos = toWorld(
        THREE.MathUtils.lerp(-2.45, -2.85, u),
        THREE.MathUtils.lerp(0.62, 0.78, u),
        THREE.MathUtils.lerp(0.85, -0.45, u)
      );
      const sideLook = toWorld(0, 0.46, THREE.MathUtils.lerp(0.45, 0.05, u));
      goalVec.set(...sidePos);
      lookVec.set(...sideLook);
      targetNear = 0.08;
      targetFov = 35;
      snapImmediate = nextP < 0.522;
      camAlpha = 1 - Math.exp(-5.0 * dt);
    } else if (shot === 4) {
      // Scene 5 (0.62..0.86): Wide-angle arena drift, billowing tire smoke, braking lights & rear 3/4 exhaust overrun
      const u = smoothstep(0.62, 0.86, nextP);
      if (u < 0.62) {
        const du = u / 0.62;
        const driftPos = toWorld(
          THREE.MathUtils.lerp(-3.35, -4.55, du),
          THREE.MathUtils.lerp(1.02, 1.82, du),
          THREE.MathUtils.lerp(-0.25, -3.65, du)
        );
        const driftLook = toWorld(0, 0.50, -0.35);
        goalVec.set(...driftPos);
        lookVec.set(...driftLook);
        targetFov = THREE.MathUtils.lerp(36, 44, du);
      } else {
        const eu = (u - 0.62) / 0.38;
        const rPos = toWorld(
          THREE.MathUtils.lerp(-4.55, -1.95, eu),
          THREE.MathUtils.lerp(1.82, 0.96, eu),
          THREE.MathUtils.lerp(-3.65, -4.25, eu)
        );
        const rLook = toWorld(0, 0.50, -0.50);
        goalVec.set(...rPos);
        lookVec.set(...rLook);
        targetFov = THREE.MathUtils.lerp(44, 36, eu);
      }
      camAlpha = 1 - Math.exp(-4.6 * dt);
    } else {
      // Scene 6 (0.86..1.00): Return to podium & graceful luxury showroom hero reveal
      const heroGoal = computeBoundedCameraGoal(profile, "hero", aspect);
      const u6 = smoothstep(0.86, 1.0, nextP);
      const startAng = Math.atan2(-1.95, -4.25); // matches end of Scene 5b (-1.95, -4.25)
      const endAng = Math.atan2(heroGoal.pos[0], heroGoal.pos[2]);
      // Sweep counter-clockwise cleanly outside driver (-X) flank (-2.72 -> -0.78 rad)
      const ang = THREE.MathUtils.lerp(startAng, endAng > 0 ? endAng - Math.PI * 2 : endAng, u6);
      const rStart = Math.hypot(-1.95, -4.25);
      const rEnd = Math.hypot(heroGoal.pos[0], heroGoal.pos[2]);
      const rad = THREE.MathUtils.lerp(rStart, rEnd, u6);
      goalVec.set(
        Math.sin(ang) * rad,
        THREE.MathUtils.lerp(0.94, heroGoal.pos[1], u6),
        Math.cos(ang) * rad
      );
      lookVec.set(
        THREE.MathUtils.lerp(0, heroGoal.target[0], u6),
        THREE.MathUtils.lerp(0.50, heroGoal.target[1], u6),
        THREE.MathUtils.lerp(-0.45, heroGoal.target[2], u6)
      );
      targetFov = heroGoal.fov;
      targetNear = heroGoal.near;
      camAlpha = 1 - Math.exp(-3.8 * dt);
    }

    if (snapImmediate) {
      cam.position.copy(goalVec);
      currentLookVec.copy(lookVec);
      cam.lookAt(currentLookVec);
      persp.near = targetNear;
      persp.fov = targetFov;
      persp.updateProjectionMatrix();
      return;
    }

    cam.position.lerp(goalVec, camAlpha);
    currentLookVec.lerp(lookVec, camAlpha);
    cam.lookAt(currentLookVec);
    if (Math.abs(persp.near - targetNear) > 0.004 || Math.abs(persp.fov - targetFov) > 0.08) {
      persp.near = THREE.MathUtils.lerp(persp.near, targetNear, camAlpha);
      persp.fov = THREE.MathUtils.lerp(persp.fov, targetFov, camAlpha);
      persp.updateProjectionMatrix();
    }
  });

  return null;
}

export function ShowroomHeroOpening({
  activePortfolioModel,
  onEnterImmersive,
}: {
  activePortfolioModel?: string;
  onEnterImmersive?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [stagePainted, setStagePainted] = useState(false);
  const [introPlaying, setIntroPlaying] = useState<boolean>(() => !heroIntroPlayedThisDocumentLoad);
  const [paused, setPaused] = useState(false);
  const [activeShot, setActiveShot] = useState(0);
  const [exhaustRevActive, setExhaustRevActive] = useState(false);
  const [selectedPaint, setSelectedPaint] = useState<string | null>("#9E2A2B");
  const [lightsOn, setLightsOn] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [masterVolume, setMasterVolume] = useState(0.78);
  const [interiorActive, setInteriorActive] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isVisible, setIsVisible] = useState(true);
  const [softwareFallback, setSoftwareFallback] = useState(false);

  const introProgressRef = useRef(0);
  const telemetryRef = useRef<VehicleMotionTelemetry>(createInitialTelemetry());
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const audioRef = useRef<EngineAudioController | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const veilDivRef = useRef<HTMLDivElement | null>(null);
  const audioShutoffTimerRef = useRef<number | null>(null);
  const audioClearTimerRef = useRef<number | null>(null);

  const mustangAudioProfile = useMemo(() => getVehicleAudioProfile("ford-mustang"), []);

  const clearAudioTimers = useCallback(() => {
    if (audioShutoffTimerRef.current) {
      window.clearTimeout(audioShutoffTimerRef.current);
      audioShutoffTimerRef.current = null;
    }
    if (audioClearTimerRef.current) {
      window.clearTimeout(audioClearTimerRef.current);
      audioClearTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    try {
      useGLTF.preload(MUSTANG_VERSIONED_GLB);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    if (mq.matches) {
      introProgressRef.current = 1;
      setIntroPlaying(false);
      setActiveShot(5);
      heroIntroPlayedThisDocumentLoad = true;
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.08 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const ctrl = createEngineAudioController("ford-mustang");
    audioRef.current = ctrl;
    const prefs = getGlobalAudioPrefs();
    ctrl.setVolume(prefs.volume);
    setMasterVolume(prefs.volume);
    const unsubStop = subscribeGlobalAudioStop(() => {
      clearAudioTimers();
      setSoundEnabled(false);
    });
    return () => {
      unsubStop();
      clearAudioTimers();
      ctrl.stopAll();
      audioRef.current = null;
    };
  }, [clearAudioTimers]);

  const scheduleSettledAutoCutoff = useCallback(
    (delayMs: number) => {
      clearAudioTimers();
      audioShutoffTimerRef.current = window.setTimeout(() => {
        audioRef.current?.triggerShutdown();
        audioClearTimerRef.current = window.setTimeout(() => {
          audioRef.current?.stopAll();
          setSoundEnabled(false);
        }, 420);
      }, delayMs);
    },
    [clearAudioTimers]
  );

  const finishIntro = useCallback(() => {
    introProgressRef.current = 1;
    heroIntroPlayedThisDocumentLoad = true;
    setIntroPlaying(false);
    setPaused(false);
    setActiveShot(5);
    setExhaustRevActive(false);
    setInteriorActive(false);
    if (veilDivRef.current) {
      veilDivRef.current.style.opacity = "0";
      veilDivRef.current.style.display = "none";
    }
    clearAudioTimers();
    setSoundEnabled(false);
    // Auto-silence engine audio once opening completes or Skip is clicked (never loop continuous idle drone)
    if (audioRef.current) {
      if (soundEnabled) {
        audioRef.current.triggerShutdown();
        audioClearTimerRef.current = window.setTimeout(() => {
          audioRef.current?.stopAll();
        }, 420);
      } else {
        audioRef.current.stopAll();
      }
    }
  }, [clearAudioTimers, soundEnabled]);

  const replayIntro = useCallback(() => {
    introProgressRef.current = 0;
    heroIntroPlayedThisDocumentLoad = false;
    clearAudioTimers();
    audioRef.current?.stopAll();
    setSoundEnabled(false);
    setActiveShot(0);
    setExhaustRevActive(false);
    setInteriorActive(false);
    if (veilDivRef.current) {
      veilDivRef.current.style.opacity = "0";
      veilDivRef.current.style.display = "none";
    }
    if (progressBarRef.current) {
      progressBarRef.current.style.width = "0%";
    }
    setPaused(false);
    setIntroPlaying(true);
    setLightsOn(true);
  }, [clearAudioTimers]);

  const toggleSound = useCallback(() => {
    if (!audioRef.current) return;
    if (!soundEnabled) {
      clearAudioTimers();
      const ok = audioRef.current.unlockAndStart("ford-mustang");
      if (ok) {
        audioRef.current.setVolume(masterVolume);
        audioRef.current.setMuted(false);
        audioRef.current.triggerIgnition();
        setSoundEnabled(true);
        if (!introPlaying) {
          // After showcase has settled, cap sound to a crisp 4.8s preview before auto-turning off
          scheduleSettledAutoCutoff(4800);
        }
      }
    } else {
      clearAudioTimers();
      audioRef.current.stopAll();
      setSoundEnabled(false);
    }
  }, [clearAudioTimers, introPlaying, masterVolume, scheduleSettledAutoCutoff, soundEnabled]);

  const handlePauseToggle = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      if (next && soundEnabled) {
        clearAudioTimers();
        audioRef.current?.stopAll();
        setSoundEnabled(false);
      }
      return next;
    });
  }, [clearAudioTimers, soundEnabled]);

  const handleVolumeChange = useCallback((v: number) => {
    setMasterVolume(v);
    audioRef.current?.setVolume(v);
  }, []);

  const activePlaybackMode: VehiclePlaybackMode = useMemo(() => {
    if (reducedMotion || paused) return "paused";
    if (!introPlaying) return "idle";
    return "commercial_showcase";
  }, [introPlaying, paused, reducedMotion]);

  const lightIntensityScale = !introPlaying ? 1.0 : activeShot === 0 ? 0.56 : interiorActive ? 0.92 : 1.0;

  const staticFallbackView = (
    <div className="relative h-[440px] w-full overflow-hidden rounded-2xl bg-[#07111D] sm:h-[520px]">
      <img
        src="/assets/photos/ford-mustang.jpg"
        alt="Ford Mustang GT Fastback Showroom Showcase"
        className="h-full w-full object-cover opacity-85"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#07111D] via-transparent to-[#07111D]/60" />
      <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4 text-white">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-300">
            Static Fallback Mode · Hardware WebGL Paused
          </span>
          <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Ford Mustang GT Fastback</h1>
          <p className="mt-1 text-xs text-slate-300">
            Featured flagship vehicle presentation (57 cleaned dataset listings; 15 holdout test split records).
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSoftwareFallback(false)}
          className="rounded-xl bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
        >
          Resume Interactive 3D
        </button>
      </div>
    </div>
  );

  return (
    <section
      ref={containerRef}
      aria-label="Ford Flagship 3D Showroom Opening"
      className="relative overflow-hidden rounded-2xl border border-[#1E3A56] bg-[#060D16] shadow-xl"
    >
      {softwareFallback ? (
        staticFallbackView
      ) : (
        <div className="relative h-[460px] w-full sm:h-[540px] lg:h-[580px]">
          <HeroCanvasErrorBoundary fallback={staticFallbackView}>
            <Canvas
              shadows
              dpr={[1, 1.15]}
              performance={{ min: 0.5 }}
              frameloop={isVisible ? (introPlaying && !paused ? "always" : "demand") : "never"}
              camera={{ position: [0.95, 0.46, 3.55], fov: 32, near: 0.08, far: 120 }}
              gl={{
                antialias: true,
                powerPreference: "high-performance",
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.08,
              }}
              onCreated={({ gl }) => {
                try {
                  const ctx = gl.getContext();
                  const dbg = ctx.getExtension("WEBGL_debug_renderer_info");
                  if (dbg) {
                    const renderer = String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
                    if (/swiftshader|llvmpipe|software/i.test(renderer)) {
                      setSoftwareFallback(true);
                    }
                  }
                } catch {
                  // keep canvas active safely
                }
              }}
            >
              <HeroDemandInvalidator
                signal={`${selectedPaint ?? "orig"}-${lightsOn}-${introPlaying}-${paused}-${activeShot}-${exhaustRevActive}-${modelReady}-${stagePainted}`}
              />
              <ShowroomEnvironmentStage
                envId="carbon"
                compact={false}
                shadowResolution={96}
                animateReflections={introPlaying && !paused}
                lightScale={lightIntensityScale}
              />

              <Suspense fallback={null}>
                <VehicleRiggedModel
                  url={MUSTANG_VERSIONED_GLB}
                  slug="ford-mustang"
                  capabilities={MUSTANG_CAPS}
                  paintHex={selectedPaint}
                  lightsOn={lightsOn}
                  interiorViewActive={interiorActive}
                  revBoost={exhaustRevActive ? 0.92 : 0}
                  playbackMode={activePlaybackMode}
                  playing={!paused && isVisible}
                  reducedMotion={reducedMotion}
                  externalTelemetryRef={telemetryRef}
                  onReady={() => setModelReady(true)}
                />
                <HeroFirstFrameSignal
                  ready={modelReady}
                  onPainted={() => setStagePainted(true)}
                />
                <VehicleVfxEffects
                  telemetryRef={telemetryRef}
                  halfTrackX={0.72}
                  rearAxleZ={-1.12}
                  tailZ={-1.852}
                  exhaustHalfX={0.503}
                  exhaustY={0.238}
                  dualExhaust
                  exhaustAllowed
                  exhaustActive={exhaustRevActive}
                  smokeEnabled={!reducedMotion}
                />
              </Suspense>

              <HeroCommercialDirector
                introPlaying={introPlaying}
                paused={paused}
                introProgressRef={introProgressRef}
                telemetryRef={telemetryRef}
                audioCtrlRef={audioRef}
                soundEnabled={soundEnabled}
                modelReady={modelReady}
                controlsRef={controlsRef}
                progressBarRef={progressBarRef}
                veilDivRef={veilDivRef}
                onShotChange={setActiveShot}
                onExhaustRevChange={setExhaustRevActive}
                onIntroComplete={finishIntro}
                onInteriorStateChange={setInteriorActive}
              />

              {!introPlaying ? (
                <OrbitControls
                  ref={controlsRef}
                  makeDefault
                  enabled
                  enableDamping
                  dampingFactor={0.08}
                  enablePan={false}
                  minDistance={1.9}
                  maxDistance={10.2}
                  maxPolarAngle={Math.PI * 0.486}
                />
              ) : null}
            </Canvas>
          </HeroCanvasErrorBoundary>

          {/* Smooth optical aperture dissolve strictly during glass threshold transitions to avoid geometry clipping */}
          <div
            ref={veilDivRef}
            className="pointer-events-none absolute inset-0 z-[15] bg-[#040A12]"
            style={{ opacity: 0, display: "none" }}
          />

          {/* Clean opaque poster cover while WebGL initializes — unmounts cleanly once first GPU Mustang frame paints (zero wireframe ghosting) */}
          {!stagePainted ? (
            <div className="pointer-events-none absolute inset-0 z-10 bg-[#050B12]">
              <img
                src="/assets/photos/ford-mustang.jpg"
                alt="Ford Mustang GT initializing 3D WebGL stage"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050B12] via-[#050B12]/40 to-[#050B12]/70" />
              <div className="absolute bottom-20 left-6 inline-flex items-center gap-2.5 rounded-full border border-cyan-400/35 bg-[#07111D]/90 px-3.5 py-1.5 text-[11px] font-medium text-cyan-100 shadow-lg backdrop-blur-md">
                <FordBrandEmblem size="xs" />
                <span className="h-2 w-2 animate-ping rounded-full bg-[#22B8C9]" />
                <span>Preparing Live Ford Mustang 3D Atelier...</span>
              </div>
            </div>
          ) : null}

          {/* Discreet Commercial HUD Top Bar */}
          <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-4 sm:top-4">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-full border border-white/15 bg-[#07111D]/80 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              <FordBrandEmblem size="xs" />
              <span className="inline-block h-2 w-2 rounded-full bg-[#22B8C9]" />
              <span>
                {introPlaying
                  ? SHOT_METADATA[activeShot]?.label
                  : "CARBON ATELIER · FEATURED FLAGSHIP SHOWCASE"}
              </span>
              {interiorActive ? (
                <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9.5px] font-semibold text-cyan-200">
                  Representative S550 Cockpit (CC0 Retrofit) · Cabin Audio Perspective
                </span>
              ) : null}
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSound}
                aria-label={soundEnabled ? "Mute Engine Sound" : "Enable Engine Sound"}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold backdrop-blur-md transition ${soundEnabled
                  ? "border-emerald-400/50 bg-emerald-600/80 text-white"
                  : "border-white/20 bg-[#07111D]/75 text-white hover:bg-[#0B2135]"
                  }`}
                title={`${mustangAudioProfile.representativeEngine} (${mustangAudioProfile.sourceClassification})`}
              >
                {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
                {soundEnabled ? "Sound Active" : "Enable Engine Sound"}
              </button>

              <label
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#07111D]/75 px-2.5 py-1 text-[10px] text-slate-200 backdrop-blur-md"
                title="Adjust engine audio volume"
              >
                <span className="sr-only">Engine audio volume</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(masterVolume * 100)}
                  onChange={(e) => handleVolumeChange(Number(e.target.value) / 100)}
                  aria-label="Engine audio volume"
                  className="h-1 w-14 cursor-pointer accent-[#22B8C9]"
                />
              </label>

              {introPlaying ? (
                <>
                  <button
                    type="button"
                    onClick={handlePauseToggle}
                    className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#07111D]/75 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-white/15"
                  >
                    {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                    {paused ? "Resume" : "Pause"}
                  </button>
                  <button
                    type="button"
                    onClick={finishIntro}
                    className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#07111D]/75 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-white/15"
                  >
                    <SkipForward className="h-3 w-3" /> Skip
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={replayIntro}
                  className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-[#07111D]/75 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md hover:bg-white/15"
                >
                  <RotateCcw className="h-3 w-3" /> Replay Showcase
                </button>
              )}
            </div>
          </div>

          {/* During Commercial Intro: Pure minimal automotive typography (no BI/statistical overlays) */}
          {introPlaying ? (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#050B12]/90 via-[#050B12]/40 to-transparent px-5 pb-3.5 pt-10 sm:px-7">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-300/90">
                    {activeShot === 5
                      ? "Ford Intelligence · Market & Valuation Platform"
                      : activeShot === 1 || activeShot === 2
                        ? "Representative S550 Cockpit (CC0 Retrofit)"
                        : "Ford Performance Heritage Presentation"}
                  </p>
                  <h1 className="mt-0.5 text-lg font-bold tracking-tight text-white sm:text-2xl">
                    {activeShot === 5 ? "Ford Intelligence — Mustang GT Fastback" : "Ford Mustang GT Fastback"}
                  </h1>
                </div>
                <span className="hidden font-mono text-[10px] text-slate-300 sm:inline">
                  5.0L V8 Illustrative Audio &amp; Kinematics
                </span>
              </div>
              <div className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-white/15">
                <div
                  ref={progressBarRef}
                  className="h-full bg-[#22B8C9]"
                  style={{ width: "0%" }}
                />
              </div>
            </div>
          ) : (
            /* Post-Intro Executive Platform Transition Bar (clean distinction between Flagship Visual & Analytical Focus) */
            <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#050B12] via-[#050B12]/85 to-transparent px-4 pb-3.5 pt-8 sm:px-6 sm:pb-4">
              <div className="pointer-events-auto flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
                <div className="max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-semibold text-cyan-300">
                    <FordBrandEmblem size="xs" />
                    <span>FEATURED SHOWCASE: FORD MUSTANG</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-200">
                      57 cleaned listings (42 train / 15 holdout split)
                    </span>
                    {activePortfolioModel ? (
                      <>
                        <span className="text-slate-400">·</span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-white">
                          Analytical Context: {activePortfolioModel}
                        </span>
                      </>
                    ) : null}
                    <span className="text-slate-400">·</span>
                    <span className="max-w-full rounded bg-[#003478] px-2.5 py-0.5 text-[11px] font-bold leading-snug text-white ring-1 ring-cyan-300/40">
                      {AUTHOR_PROFILE.creditWithRole}
                    </span>
                  </div>
                  <h1 className="mt-0.5 text-lg font-bold tracking-tight text-white sm:text-xl">
                    Ford Intelligence Executive Digital Showroom &amp; Pricing Desk
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 rounded-full border border-white/15 bg-[#07111D]/85 px-2.5 py-1">
                    {SHOWROOM_FINISH_PALETTE.slice(0, 6).map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => setSelectedPaint((p) => (p === sw.hex ? null : sw.hex))}
                        aria-label={`Paint ${sw.name}`}
                        title={sw.name}
                        style={{ backgroundColor: sw.hex }}
                        className={`h-4 w-4 rounded-full border transition ${selectedPaint === sw.hex ? "scale-110 border-white ring-2 ring-cyan-400" : "border-white/30"
                          }`}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => setLightsOn((v) => !v)}
                      aria-label="Toggle Mustang headlamps"
                      className={`ml-1 rounded-full p-1 transition ${lightsOn ? "bg-amber-400/20 text-amber-300" : "text-slate-400 hover:text-white"
                        }`}
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {onEnterImmersive ? (
                    <button
                      type="button"
                      onClick={onEnterImmersive}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
                    >
                      <Compass className="h-3.5 w-3.5" /> Enter 3D Experience
                    </button>
                  ) : (
                    <Link
                      href="/showroom/experience"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#087E8B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066873]"
                    >
                      <Compass className="h-3.5 w-3.5" /> Full 3D Showroom <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
