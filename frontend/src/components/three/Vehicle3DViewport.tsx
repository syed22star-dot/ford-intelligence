"use client";

import React, { Component, Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { AlertTriangle, Box, Camera, ExternalLink, Eye, Image as ImageIcon, ShieldCheck } from "lucide-react";
import { getVehicleMedia } from "@/lib/vehicleMedia";
import { getVersionedGlbUrl } from "@/lib/vehicleAssetVersions";
import { stopAllActiveVehicleAudio } from "@/lib/engineAudio";
import { useIntelligence } from "@/context/IntelligenceContext";
import { useShowroomController } from "@/lib/useShowroomController";
import { VehicleRiggedModel } from "@/components/three/VehicleRiggedModel";
import { ShowroomEnvironmentStage } from "@/components/three/ShowroomEnvironments";
import { ShowroomLoadingPlaceholder } from "@/components/three/ShowroomLoadingPlaceholder";
import { ShowroomCameraRig } from "@/components/three/ShowroomCameraRig";
import { VehicleVfxEffects } from "@/components/three/VehicleVfxEffects";
import { StudioStageControls } from "@/components/three/StudioStageControls";
import type { VehicleAssetEntry } from "@/lib/types";

function ViewportDemandInvalidator({ signal }: { signal: string }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, signal]);
  return null;
}

class CanvasErrorBoundary extends Component<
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

function AcceptanceStagePill({ asset }: { asset: VehicleAssetEntry | null }) {
  if (!asset) return null;
  const status = asset.final_acceptance_status;
  if (status === "benchmark_verified_glb") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
        <ShieldCheck className="h-3 w-3" /> Benchmark CC BY GLB
      </span>
    );
  }
  if (status === "stylized_representative_reconstruction") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-200">
        Stylized Clean-Room GLB (CC0)
      </span>
    );
  }
  if (status === "accepted_static_scan") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
        Disclosed Photogrammetry Scan
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200">
      CC BY Adapted Native GLB
    </span>
  );
}

export function Vehicle3DViewport({
  asset,
  modelName,
  compact = false,
  lazyEmbed = false,
}: {
  asset: VehicleAssetEntry | null;
  modelName: string;
  compact?: boolean;
  lazyEmbed?: boolean;
}) {
  const { lightweightMode, modeResolved } = useIntelligence();
  const media = getVehicleMedia(modelName, asset?.preview_path);
  const fallbackSlug = asset?.slug ?? `ford-${modelName.toLowerCase().replace(/\+/g, "-plus").replace(/[^a-z0-9]+/g, "-")}`;
  const glbPath = getVersionedGlbUrl(fallbackSlug, asset?.asset_path);
  const hasNativeGlb = Boolean(glbPath);

  const [viewMode, setViewMode] = useState<"native3d" | "photo" | "embed">("photo");
  const [softwareDetected, setSoftwareDetected] = useState(false);
  const [isInView, setIsInView] = useState(true);
  const [modelReady, setModelReady] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const ctrl = useShowroomController({
    slugOrModel: asset?.slug ?? modelName,
    capabilities: asset?.capabilities ?? null,
    defaultEnv: "carbon",
  });

  // Reset mode cleanly on vehicle swap, initial mode resolution, or Lightweight Mode toggle
  useEffect(() => {
    setModelReady(false);
    setViewMode(!modeResolved || lightweightMode || lazyEmbed ? "photo" : hasNativeGlb ? "native3d" : "photo");
  }, [asset?.slug, hasNativeGlb, lazyEmbed, lightweightMode, modeResolved]);

  // Preload target GLB only when native 3D view mode is actively enabled after client resolution
  useEffect(() => {
    if (modeResolved && glbPath && viewMode === "native3d") {
      try {
        useGLTF.preload(glbPath);
      } catch {
        // ignore
      }
    }
  }, [glbPath, modeResolved, viewMode]);

  // Throttle WebGL cleanly when scrolled out of viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        const vis = entry.isIntersecting;
        setIsInView(vis);
        if (!vis) stopAllActiveVehicleAudio();
      },
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const staticPhotoFallback = (
    <div className={`relative w-full overflow-hidden bg-[#07111D] ${compact ? "h-[300px]" : "h-[380px] sm:h-[440px]"}`}>
      {media.photoSrc ? (
        <img
          src={media.photoSrc}
          alt={`Ford ${modelName} reference exterior`}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-slate-400">
          Preview image unavailable
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#060D16]/90 via-transparent to-transparent" />
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
        <div>
          <p className="font-semibold">
            {softwareDetected
              ? "Static Reference Mode (Software WebGL Detected)"
              : lightweightMode
                ? `Lightweight Mode · Ford ${modelName} Preview`
                : `Ford ${modelName} Reference Preview`}
          </p>
          <p className="text-[11px] text-slate-300">
            {media.attribution
              ? `Photo: ${media.attribution} (${media.license ?? "Wikimedia Commons"})`
              : "On-demand 3D loading saves mobile bandwidth until clicked"}
          </p>
        </div>
        {hasNativeGlb ? (
          <button
            type="button"
            onClick={() => {
              setSoftwareDetected(false);
              setViewMode("native3d");
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066873]"
          >
            <Box className="h-3.5 w-3.5" /> Launch Interactive 3D
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <div
      ref={containerRef}
      className="overflow-hidden rounded-2xl border border-[#DBE3EC] bg-[#07111D] shadow-sm dark:border-[#1E3A56]"
    >
      {/* Top Viewport Mode Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#07111D] px-3.5 py-2.5 text-white">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold tracking-tight">Ford {modelName} · 3D Viewport</span>
          <AcceptanceStagePill asset={asset} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasNativeGlb ? (
            <button
              type="button"
              onClick={() => {
                setSoftwareDetected(false);
                setViewMode("native3d");
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${viewMode === "native3d" ? "bg-[#087E8B] text-white" : "bg-white/10 text-slate-300 hover:bg-white/20"
                }`}
            >
              <Box className="h-3 w-3" /> Interactive 3D
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              stopAllActiveVehicleAudio();
              setViewMode("photo");
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${viewMode === "photo" ? "bg-[#087E8B] text-white" : "bg-white/10 text-slate-300 hover:bg-white/20"
              }`}
          >
            <ImageIcon className="h-3 w-3" /> Photo View
          </button>
          {asset?.embed_url ? (
            <button
              type="button"
              onClick={() => {
                stopAllActiveVehicleAudio();
                setViewMode("embed");
              }}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${viewMode === "embed" ? "bg-[#087E8B] text-white" : "bg-white/10 text-slate-300 hover:bg-white/20"
                }`}
            >
              <ExternalLink className="h-3 w-3" /> Source Embed
            </button>
          ) : null}
        </div>
      </div>

      {/* Stage Area */}
      {viewMode === "native3d" && glbPath && !softwareDetected ? (
        <div className={`relative w-full bg-[#060D16] ${compact ? "h-[300px]" : "h-[380px] sm:h-[440px]"}`}>
          <CanvasErrorBoundary fallback={staticPhotoFallback}>
            <Canvas
              shadows="basic"
              dpr={[1, compact ? 1.1 : 1.2]}
              performance={{ min: 0.5 }}
              frameloop={
                !isInView
                  ? "never"
                  : !modelReady ||
                    ctrl.trackingMotion ||
                    ctrl.cameraPreset === "cinema_tour" ||
                    ctrl.revBoost > 0.01 ||
                    ctrl.hazardLights ||
                    ctrl.playbackMode === "turntable" ||
                    ctrl.playbackMode === "slow_cruise" ||
                    ctrl.playbackMode === "reverse"
                  ? "always"
                  : "demand"
              }
              camera={{ position: [3.6, 1.5, 3.8], fov: 40, near: 0.08, far: 120 }}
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
                    const r = String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || "");
                    if (/swiftshader|llvmpipe|software/i.test(r)) {
                      setSoftwareDetected(true);
                      setViewMode("photo");
                    }
                  }
                } catch {
                  // proceed smoothly
                }
              }}
            >
              <ViewportDemandInvalidator
                signal={`${glbPath}-${ctrl.envId}-${ctrl.cameraPreset}-${ctrl.cameraResetSeq}-${ctrl.paintHex ?? "orig"}-${ctrl.lightsOn}-${ctrl.brakeTest}-${ctrl.hazardLights}-${ctrl.manualSteerRad}-${ctrl.visualMode}-${ctrl.highlightComponent}-${ctrl.playbackMode}-${modelReady}`}
              />
              <ShowroomEnvironmentStage
                envId={ctrl.envId}
                compact={compact}
                shadowResolution={128}
                animateReflections={ctrl.playbackMode === "drive_circuit" || ctrl.playbackMode === "drift_demo"}
                reflectiveFloor={!compact}
                mirrorPass={ctrl.mirrorFloorPass}
              />

              <Suspense fallback={<ShowroomLoadingPlaceholder />}>
                <VehicleRiggedModel
                  url={glbPath}
                  slug={asset?.slug ?? modelName}
                  capabilities={asset?.capabilities}
                  paintHex={ctrl.paintHex}
                  lightsOn={ctrl.lightsOn}
                  brakeLightsOn={ctrl.brakeTest}
                  hazardLights={ctrl.hazardLights}
                  interiorViewActive={ctrl.interiorViewActive}
                  manualSteerRad={ctrl.manualSteerRad}
                  revBoost={ctrl.revBoost}
                  playbackMode={ctrl.playbackMode}
                  visualMode={ctrl.visualMode}
                  highlightComponent={ctrl.highlightComponent}
                  playing={isInView}
                  externalTelemetryRef={ctrl.telemetryRef}
                  onCircuitComplete={() => ctrl.setMotionMode("idle")}
                  onReady={() => setModelReady(true)}
                />
                <VehicleVfxEffects
                  telemetryRef={ctrl.telemetryRef}
                  halfTrackX={ctrl.cameraProfile.width * 0.37}
                  rearAxleZ={-ctrl.cameraProfile.length * 0.28}
                  tailZ={ctrl.cameraProfile.slug === "ford-mustang" ? -1.852 : ctrl.cameraProfile.boundsMin[2]}
                  exhaustHalfX={ctrl.cameraProfile.slug === "ford-mustang" ? 0.503 : undefined}
                  exhaustY={ctrl.cameraProfile.slug === "ford-mustang" ? 0.238 : undefined}
                  dualExhaust={ctrl.cameraProfile.performanceClass === "performance"}
                  exhaustAllowed={ctrl.cameraProfile.performanceClass === "performance"}
                  exhaustActive={ctrl.revBoost > 0.2 && ctrl.cameraProfile.performanceClass === "performance"}
                  smokeEnabled={ctrl.cameraProfile.driftCapable}
                />
              </Suspense>

              <ShowroomCameraRig
                profile={ctrl.cameraProfile}
                preset={ctrl.cameraPreset}
                resetSeq={ctrl.cameraResetSeq}
                telemetryRef={ctrl.telemetryRef}
                trackingMotion={ctrl.trackingMotion}
                onUserInteract={ctrl.handleUserCameraInteract}
                onTourComplete={() => ctrl.selectCameraPreset("hero")}
              />
            </Canvas>
          </CanvasErrorBoundary>

          {!modelReady ? (
            <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#060D16]/75">
              {media.photoSrc ? (
                <img
                  src={media.photoSrc}
                  alt={`Preparing Ford ${modelName} 3D model`}
                  className="h-full w-full object-cover opacity-55"
                />
              ) : null}
              <div className="absolute inset-0 bg-gradient-to-t from-[#060D16] via-[#060D16]/45 to-[#060D16]/75" />
              <div className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-cyan-400/35 bg-[#07111D]/90 px-3 py-1 text-[11px] text-cyan-200">
                <Camera className="h-3.5 w-3.5 animate-pulse text-[#22B8C9]" /> Initializing Ford {modelName} 3D...
              </div>
            </div>
          ) : null}

          {ctrl.cameraPreset === "cinema_tour" ? (
            <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-[#07111D]/85 px-3 py-1 text-[11px] font-semibold text-cyan-200">
              <Eye className="h-3.5 w-3.5" /> Guided Exterior &rarr; Cabin Cinema Tour Active (drag to take manual control)
            </div>
          ) : null}
        </div>
      ) : viewMode === "embed" && asset?.embed_url ? (
        <div className={`w-full bg-[#07111D] ${compact ? "h-[300px]" : "h-[380px] sm:h-[440px]"}`}>
          <iframe
            title={`${modelName} Sketchfab 3D Embed`}
            src={`${asset.embed_url}?autostart=1&ui_theme=dark`}
            allow="autoplay; fullscreen; xr-spatial-tracking"
            className="h-full w-full border-0"
          />
        </div>
      ) : (
        staticPhotoFallback
      )}

      {/* Unified Camera, Interior, Dynamics, Lighting & 23-Model Audio Control Bars */}
      {viewMode === "native3d" && !softwareDetected ? (
        <StudioStageControls
          compact={compact}
          darkTheme
          cameraProfile={ctrl.cameraProfile}
          audioProfile={ctrl.audioProfile}
          envId={ctrl.envId}
          setEnvId={ctrl.setEnvId}
          cameraPreset={ctrl.cameraPreset}
          onSelectCamera={ctrl.selectCameraPreset}
          onResetCamera={ctrl.resetCamera}
          playbackMode={ctrl.playbackMode}
          onSelectMotion={ctrl.setMotionMode}
          engineRunning={ctrl.engineRunning}
          onStartEngine={ctrl.startEngine}
          onStopEngine={ctrl.stopEngine}
          manualSteerRad={ctrl.manualSteerRad}
          onChangeSteer={ctrl.setManualSteerRad}
          onTriggerRev={ctrl.triggerRev}
          onResetVehicle={ctrl.resetVehicle}
          lightsOn={ctrl.lightsOn}
          onToggleLights={() => ctrl.setLightsOn((v) => !v)}
          brakeTest={ctrl.brakeTest}
          onToggleBrakeTest={() => ctrl.setBrakeTest((v) => !v)}
          hazardLights={ctrl.hazardLights}
          onToggleHazard={() => ctrl.setHazardLights((v) => !v)}
          paintHex={ctrl.paintHex}
          onSelectPaint={ctrl.setPaintHex}
          visualMode={ctrl.visualMode}
          onSelectVisualMode={ctrl.setVisualMode}
          highlightComponent={ctrl.highlightComponent}
          onSelectHighlight={ctrl.setHighlightComponent}
          soundEnabled={ctrl.soundEnabled}
          onToggleSound={ctrl.toggleSound}
          masterVolume={ctrl.masterVolume}
          onVolumeChange={ctrl.handleVolumeChange}
          wheelCapable={ctrl.wheelCapable}
          steerCapable={ctrl.steerCapable}
          lightCapable={ctrl.lightCapable}
          paintCapable={ctrl.paintCapable}
        />
      ) : null}

      {/* Attribution & Limitations Footer */}
      {asset || media.attribution ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#050C14] px-3.5 py-2 text-[10px] text-slate-300">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {asset ? (
              <span>
                <strong>3D Asset:</strong> {asset.creator ?? "Clean-Room Studio"} · {asset.license ?? "CC0"}
                {asset.attribution ? ` (${asset.attribution})` : ""}
              </span>
            ) : null}
            {media.attribution ? (
              <span>
                <strong>Reference Photo:</strong> {media.attribution} ({media.license ?? "Wikimedia Commons"})
              </span>
            ) : null}
          </div>
          {asset?.known_limitations ? (
            <span className="inline-flex items-center gap-1 text-amber-300/90">
              <AlertTriangle className="h-3 w-3 shrink-0" /> {asset.known_limitations}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
