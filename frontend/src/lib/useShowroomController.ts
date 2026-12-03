"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createEngineAudioController,
  getGlobalAudioPrefs,
  subscribeGlobalAudioStop,
  type EngineAudioController,
} from "./engineAudio";
import { getVehicleAudioProfile } from "./vehicleAudioProfiles";
import {
  getVehicleCameraProfile,
  isInteriorPreset,
  type CameraPresetKey,
  type VehicleCameraProfile,
} from "./vehicleCameraProfiles";
import {
  createInitialTelemetry,
  type VehicleMotionTelemetry,
  type VehiclePlaybackMode,
} from "./vehicleMotion";
import type { ShowroomEnvironmentId } from "@/components/three/ShowroomEnvironments";
import type {
  VehicleHighlightComponent,
  VehicleVisualMode,
} from "@/components/three/VehicleRiggedModel";
import type { VehicleCapabilities } from "./types";

export function useShowroomController({
  slugOrModel,
  capabilities,
  defaultEnv = "carbon",
}: {
  slugOrModel: string;
  capabilities?: VehicleCapabilities | null;
  defaultEnv?: ShowroomEnvironmentId;
}) {
  const cameraProfile: VehicleCameraProfile = useMemo(
    () => getVehicleCameraProfile(slugOrModel),
    [slugOrModel]
  );
  const audioProfile = useMemo(
    () => getVehicleAudioProfile(slugOrModel),
    [slugOrModel]
  );

  const [envId, setEnvIdState] = useState<ShowroomEnvironmentId>(defaultEnv);
  const envIdRef = useRef<ShowroomEnvironmentId>(defaultEnv);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetKey>("hero");
  const [cameraResetSeq, setCameraResetSeq] = useState(0);
  const [playbackMode, setPlaybackMode] = useState<VehiclePlaybackMode>("idle");
  const [engineRunning, setEngineRunning] = useState(true);
  const [manualSteerRad, setManualSteerRad] = useState(0);
  const [revBoost, setRevBoost] = useState(0);
  const [lightsOn, setLightsOn] = useState(false);
  const [brakeTest, setBrakeTest] = useState(false);
  const [hazardLights, setHazardLights] = useState(false);
  const [paintHex, setPaintHex] = useState<string | null>(null);
  const [visualMode, setVisualMode] = useState<VehicleVisualMode>("standard");
  const [highlightComponent, setHighlightComponent] =
    useState<VehicleHighlightComponent>("all");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [masterVolume, setMasterVolume] = useState(() => getGlobalAudioPrefs().volume);
  const [mirrorFloorPass, setMirrorFloorPass] = useState(false);

  const telemetryRef = useRef<VehicleMotionTelemetry>(createInitialTelemetry());
  const audioRef = useRef<EngineAudioController | null>(null);
  const revTimerRef = useRef<number | null>(null);
  const audioAutoStopTimerRef = useRef<number | null>(null);
  const audioFinishTimerRef = useRef<number | null>(null);

  const clearAudioAutoTimers = useCallback(() => {
    if (audioAutoStopTimerRef.current) {
      window.clearTimeout(audioAutoStopTimerRef.current);
      audioAutoStopTimerRef.current = null;
    }
    if (audioFinishTimerRef.current) {
      window.clearTimeout(audioFinishTimerRef.current);
      audioFinishTimerRef.current = null;
    }
  }, []);

  const stopAudioImmediately = useCallback(() => {
    clearAudioAutoTimers();
    audioRef.current?.stopAll();
    setSoundEnabled(false);
  }, [clearAudioAutoTimers]);

  const scheduleAudioAutoCutoff = useCallback(
    (delayMs: number) => {
      const arm = (ms: number) => {
        clearAudioAutoTimers();
        audioAutoStopTimerRef.current = window.setTimeout(() => {
          if ((window as unknown as { __fiPauseAudioSync?: boolean }).__fiPauseAudioSync) {
            arm(2000);
            return;
          }
          audioRef.current?.triggerShutdown();
          setSoundEnabled(false);
          audioFinishTimerRef.current = window.setTimeout(() => {
            audioRef.current?.stopAll();
          }, 440);
        }, ms);
      };
      arm(delayMs);
    },
    [clearAudioAutoTimers]
  );

  const setEnvId = useCallback(
    (nextEnv: ShowroomEnvironmentId) => {
      if (envIdRef.current !== nextEnv) {
        envIdRef.current = nextEnv;
        // Switching showroom architectural spaces immediately silences prior space audio
        stopAudioImmediately();
      }
      setEnvIdState(nextEnv);
    },
    [stopAudioImmediately]
  );

  const wheelCapable =
    capabilities?.wheelRotation ?? cameraProfile.performanceClass !== "static_scan";
  const steerCapable = capabilities?.frontSteering ?? wheelCapable;
  const lightCapable = capabilities?.lightAnimation ?? wheelCapable;
  const paintCapable =
    capabilities?.paintCustomization ?? cameraProfile.performanceClass !== "static_scan";

  // Initialize & dispose audio controller safely on route/unmount
  useEffect(() => {
    const ctrl = createEngineAudioController(cameraProfile.slug);
    audioRef.current = ctrl;
    ctrl.setVolume(masterVolume);
    const unsubStop = subscribeGlobalAudioStop(() => {
      clearAudioAutoTimers();
      setSoundEnabled(false);
    });
    return () => {
      unsubStop();
      if (revTimerRef.current) window.clearTimeout(revTimerRef.current);
      clearAudioAutoTimers();
      ctrl.stopAll();
      audioRef.current = null;
    };
    // Only instantiate once per mount; profile switches call setProfile dynamically
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reset per-vehicle overrides & silence prior vehicle audio when switching vehicles
  useEffect(() => {
    setPaintHex(null);
    setManualSteerRad(0);
    setBrakeTest(false);
    setRevBoost(0);
    setPlaybackMode(engineRunning ? "idle" : "engine_off");
    setCameraPreset((prev) =>
      isInteriorPreset(prev) && !cameraProfile.interiorSupported ? "hero" : isInteriorPreset(prev) ? prev : "hero"
    );
    setCameraResetSeq((s) => s + 1);
    telemetryRef.current = createInitialTelemetry();

    clearAudioAutoTimers();
    if (audioRef.current) {
      audioRef.current.stopAll();
      audioRef.current.setProfile(cameraProfile.slug);
    }
    setSoundEnabled(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraProfile.slug, cameraProfile.interiorSupported]);

  // Continuous light telemetry audio sync loop only when sound is active
  useEffect(() => {
    if (!soundEnabled || !audioRef.current) return;
    const ctrl = audioRef.current;
    const id = window.setInterval(() => {
      if ((window as unknown as { __fiPauseAudioSync?: boolean }).__fiPauseAudioSync) return;
      const t = telemetryRef.current;
      ctrl.setTelemetry({
        rpmRatio: engineRunning ? t.rpmRatio : 0,
        speedMs: t.speedMs,
        drifting: t.drifting,
        braking: t.braking || brakeTest,
        reversing: t.reversing,
        xOffsetM: t.x,
        interiorPerspective: isInteriorPreset(cameraPreset) && cameraProfile.interiorSupported,
      });
    }, 60);
    return () => window.clearInterval(id);
  }, [soundEnabled, engineRunning, brakeTest, cameraPreset, cameraProfile.interiorSupported]);

  const selectCameraPreset = useCallback(
    (preset: CameraPresetKey) => {
      if (isInteriorPreset(preset) && !cameraProfile.interiorSupported) {
        return;
      }
      setCameraPreset(preset);
      setCameraResetSeq((s) => s + 1);
    },
    [cameraProfile.interiorSupported]
  );

  const resetCamera = useCallback(() => {
    setCameraPreset("hero");
    setCameraResetSeq((s) => s + 1);
  }, []);

  const handleUserCameraInteract = useCallback(() => {
    setCameraPreset((prev) => (prev === "custom" ? prev : "custom"));
  }, []);

  const startEngine = useCallback(() => {
    setEngineRunning(true);
    setPlaybackMode("idle");
    if (soundEnabled && audioRef.current) {
      audioRef.current.unlockAndStart(cameraProfile.slug);
      audioRef.current.triggerIgnition();
      scheduleAudioAutoCutoff(4800);
    }
  }, [cameraProfile.slug, scheduleAudioAutoCutoff, soundEnabled]);

  const stopEngine = useCallback(() => {
    setEngineRunning(false);
    setPlaybackMode("engine_off");
    setLightsOn(false);
    setBrakeTest(false);
    setRevBoost(0);
    clearAudioAutoTimers();
    if (soundEnabled && audioRef.current) {
      setSoundEnabled(false);
      audioRef.current.triggerShutdown();
      audioFinishTimerRef.current = window.setTimeout(() => {
        audioRef.current?.stopAll();
      }, 450);
    }
  }, [clearAudioAutoTimers, soundEnabled]);

  const setMotionMode = useCallback(
    (nextMode: VehiclePlaybackMode) => {
      if (nextMode === "engine_off") {
        stopEngine();
        return;
      }
      if (!engineRunning && nextMode !== "turntable") {
        setEngineRunning(true);
        if (soundEnabled && audioRef.current) {
          audioRef.current.unlockAndStart(cameraProfile.slug);
          audioRef.current.triggerIgnition();
        }
      }
      if (nextMode === "brake") {
        setBrakeTest(true);
        if (soundEnabled && audioRef.current) {
          audioRef.current.triggerBrakeScrub();
        }
      } else {
        setBrakeTest(false);
      }
      setPlaybackMode(nextMode);
      if (soundEnabled) {
        if (nextMode === "drive_circuit" || nextMode === "drift_demo") {
          scheduleAudioAutoCutoff(8200);
        } else if (nextMode === "idle") {
          scheduleAudioAutoCutoff(1800);
        } else {
          scheduleAudioAutoCutoff(4800);
        }
      }
    },
    [cameraProfile.slug, engineRunning, scheduleAudioAutoCutoff, soundEnabled, stopEngine]
  );

  const triggerRev = useCallback(() => {
    if (!engineRunning) {
      setEngineRunning(true);
      setPlaybackMode("idle");
    }
    setRevBoost(0.95);
    if (revTimerRef.current) window.clearTimeout(revTimerRef.current);
    revTimerRef.current = window.setTimeout(() => {
      setRevBoost(0);
    }, 1150);

    if (soundEnabled && audioRef.current) {
      audioRef.current.unlockAndStart(cameraProfile.slug);
      audioRef.current.triggerRevBurst(0.95);
      scheduleAudioAutoCutoff(4200);
    }
  }, [cameraProfile.slug, engineRunning, scheduleAudioAutoCutoff, soundEnabled]);

  const resetVehicle = useCallback(() => {
    telemetryRef.current = createInitialTelemetry();
    setManualSteerRad(0);
    setBrakeTest(false);
    setRevBoost(0);
    setPlaybackMode(engineRunning ? "idle" : "engine_off");
    setCameraPreset("hero");
    setCameraResetSeq((s) => s + 1);
    stopAudioImmediately();
  }, [engineRunning, stopAudioImmediately]);

  const toggleSound = useCallback(() => {
    if (!audioRef.current) return;
    if (!soundEnabled) {
      const ok = audioRef.current.unlockAndStart(cameraProfile.slug);
      if (ok) {
        audioRef.current.setMuted(false);
        audioRef.current.setVolume(masterVolume);
        if (engineRunning) {
          audioRef.current.triggerIgnition();
        }
        setSoundEnabled(true);
        const dur =
          playbackMode === "drive_circuit" || playbackMode === "drift_demo"
            ? 8200
            : playbackMode === "accelerate" || playbackMode === "slow_cruise" || playbackMode === "reverse"
            ? 4800
            : 4200;
        scheduleAudioAutoCutoff(dur);
      }
    } else {
      stopAudioImmediately();
    }
  }, [cameraProfile.slug, engineRunning, masterVolume, playbackMode, scheduleAudioAutoCutoff, soundEnabled, stopAudioImmediately]);

  const handleVolumeChange = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setMasterVolume(clamped);
    audioRef.current?.setVolume(clamped);
  }, []);

  const trackingMotion =
    playbackMode === "drive_circuit" ||
    playbackMode === "drift_demo" ||
    playbackMode === "accelerate" ||
    playbackMode === "brake";

  return {
    cameraProfile,
    audioProfile,
    envId,
    setEnvId,
    cameraPreset,
    cameraResetSeq,
    selectCameraPreset,
    resetCamera,
    handleUserCameraInteract,
    playbackMode,
    setMotionMode,
    engineRunning,
    startEngine,
    stopEngine,
    manualSteerRad,
    setManualSteerRad,
    revBoost,
    triggerRev,
    lightsOn,
    setLightsOn,
    brakeTest,
    setBrakeTest,
    hazardLights,
    setHazardLights,
    paintHex,
    setPaintHex,
    visualMode,
    setVisualMode,
    highlightComponent,
    setHighlightComponent,
    soundEnabled,
    toggleSound,
    stopSound: stopAudioImmediately,
    masterVolume,
    handleVolumeChange,
    mirrorFloorPass,
    setMirrorFloorPass,
    resetVehicle,
    telemetryRef,
    trackingMotion,
    wheelCapable,
    steerCapable,
    lightCapable,
    paintCapable,
    interiorViewActive: isInteriorPreset(cameraPreset) && cameraProfile.interiorSupported,
  };
}
