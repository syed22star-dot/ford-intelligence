"use client";

import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Canvas, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Gauge,
  Grid2x2,
  Image as ImageIcon,
  Info,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { fmtNum, modelToSlug } from "@/lib/format";
import { getVehicleMedia } from "@/lib/vehicleMedia";
import { getVersionedGlbUrl } from "@/lib/vehicleAssetVersions";
import { stopAllActiveVehicleAudio } from "@/lib/engineAudio";
import { useIntelligence } from "@/context/IntelligenceContext";
import { useShowroomController } from "@/lib/useShowroomController";
import { getVehicleCameraProfile } from "@/lib/vehicleCameraProfiles";
import { VehicleRiggedModel } from "@/components/three/VehicleRiggedModel";
import { ShowroomEnvironmentStage } from "@/components/three/ShowroomEnvironments";
import { ShowroomLoadingPlaceholder } from "@/components/three/ShowroomLoadingPlaceholder";
import { ShowroomCameraRig } from "@/components/three/ShowroomCameraRig";
import { VehicleVfxEffects } from "@/components/three/VehicleVfxEffects";
import { StudioStageControls } from "@/components/three/StudioStageControls";
import { AutomotiveCockpitDrawer } from "@/components/three/AutomotiveCockpitDrawer";
import { FordBrandEmblem } from "@/components/ui/FordBrandEmblem";
import type { VehicleCapabilities, VehicleCatalogItem, VehiclesCatalogResponse } from "@/lib/types";

function StageDemandInvalidator({ signal }: { signal: string }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [invalidate, signal]);
  return null;
}

class ShowroomCanvasErrorBoundary extends Component<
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

const BODY_CATEGORY_FILTERS = [
  "All Models (23)",
  "Rigged & Articulated (21)",
  "Hatchback",
  "SUV & Crossover",
  "MPV & Tourneo",
  "Performance & Roadster",
  "Saloon & Estate",
  "Pickup Truck",
] as const;

export function ShowroomExperienceClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialModelParam = searchParams.get("model");
  const { setSelectedModel, lightweightMode, modeResolved } = useIntelligence();

  const [catalog, setCatalog] = useState<VehiclesCatalogResponse | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [category, setCategory] = useState<(typeof BODY_CATEGORY_FILTERS)[number]>("All Models (23)");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [cockpitOpen, setCockpitOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [staticPreviewMode, setStaticPreviewMode] = useState(true);
  const [highQualityFinish, setHighQualityFinish] = useState(false);
  const [softwareNotice, setSoftwareNotice] = useState(false);
  const [modelReady, setModelReady] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);

  const initialAppliedRef = useRef(false);

  // Respect prefers-reduced-motion, sync Lightweight Mode once resolved, & pause canvas cleanly if browser tab goes hidden
  useEffect(() => {
    if (!modeResolved) return;
    setStaticPreviewMode(lightweightMode);
  }, [lightweightMode, modeResolved]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onVis = () => {
      const hidden = document.visibilityState === "hidden";
      setTabHidden(hidden);
      if (hidden) stopAllActiveVehicleAudio();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .vehicles()
      .then((res) => {
        if (!active) return;
        setCatalog(res);
      })
      .catch(() => { })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredVehicles = useMemo<VehicleCatalogItem[]>(() => {
    const all = catalog?.vehicles ?? [];
    return all.filter((v) => {
      if (category === "Rigged & Articulated (21)") {
        if (!v.asset?.capabilities?.wheelRotation) return false;
      } else if (category !== "All Models (23)") {
        if (v.asset?.body_style !== category) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${v.model} ${v.asset?.body_style ?? ""} ${v.asset?.generation ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog, category, searchQuery]);

  // Honor initial URL ?model= cleanly once catalog loads
  useEffect(() => {
    if (!filteredVehicles.length || initialAppliedRef.current) return;
    initialAppliedRef.current = true;
    if (initialModelParam) {
      const idx = filteredVehicles.findIndex(
        (v) => v.model.toLowerCase() === initialModelParam.trim().toLowerCase()
      );
      if (idx >= 0) {
        setActiveIndex(idx);
        return;
      }
    }
    const mustangIdx = filteredVehicles.findIndex((v) => v.model === "Mustang");
    setActiveIndex(mustangIdx >= 0 ? mustangIdx : 0);
  }, [filteredVehicles, initialModelParam]);

  useEffect(() => {
    if (activeIndex >= filteredVehicles.length && filteredVehicles.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, filteredVehicles.length]);

  const activeVehicle = filteredVehicles[activeIndex] ?? catalog?.vehicles?.[0] ?? null;
  const activeAsset = activeVehicle?.asset ?? null;
  const initialFallbackProfile = useMemo(
    () => getVehicleCameraProfile(initialModelParam ?? "Mustang"),
    [initialModelParam]
  );
  const resolvedModelName = activeVehicle?.model ?? initialFallbackProfile.model;
  const media = getVehicleMedia(resolvedModelName, activeAsset?.preview_path);
  const fallbackGlbSlug =
    activeAsset?.slug ??
    (activeVehicle ? getVehicleCameraProfile(activeVehicle.model).slug : initialFallbackProfile.slug);
  const glbPath = getVersionedGlbUrl(fallbackGlbSlug, activeAsset?.asset_path);

  // Retain the previously loaded 3D vehicle on turntable while the next GLB downloads/preloads,
  // so vehicle switching never drops to an empty showroom floor.
  const [renderedAsset, setRenderedAsset] = useState<{
    url: string;
    slug: string;
    model: string;
    capabilities: VehicleCapabilities | undefined;
  }>(() => ({
    url: getVersionedGlbUrl(initialFallbackProfile.slug),
    slug: initialFallbackProfile.slug,
    model: initialFallbackProfile.model,
    capabilities: undefined,
  }));
  const [switchingVehicle, setSwitchingVehicle] = useState(false);

  // Preload/fetch target GLB only when 3D view is active (skipped cleanly in static/lightweight mode)
  useEffect(() => {
    if (staticPreviewMode) {
      setSwitchingVehicle(false);
      return;
    }
    try {
      useGLTF.preload(glbPath);
    } catch {
      // ignore
    }
    if (glbPath === renderedAsset.url) {
      if (renderedAsset.capabilities !== activeAsset?.capabilities) {
        setRenderedAsset((prev) =>
          prev.url === glbPath ? { ...prev, capabilities: activeAsset?.capabilities } : prev
        );
      }
      setSwitchingVehicle(false);
      return;
    }

    let cancelled = false;
    setSwitchingVehicle(true);
    fetch(glbPath, { cache: "force-cache" })
      .then(() => {
        try {
          useGLTF.preload(glbPath);
        } catch {
          // ignore
        }
      })
      .catch(() => { })
      .finally(() => {
        if (cancelled) return;
        setRenderedAsset({
          url: glbPath,
          slug: fallbackGlbSlug,
          model: resolvedModelName,
          capabilities: activeAsset?.capabilities,
        });
        setSwitchingVehicle(false);
      });
    return () => {
      cancelled = true;
    };
  }, [glbPath, fallbackGlbSlug, resolvedModelName, activeAsset?.capabilities, renderedAsset.url, renderedAsset.capabilities, staticPreviewMode]);

  useEffect(() => {
    if (activeVehicle?.model) {
      setSelectedModel(activeVehicle.model);
    }
  }, [activeVehicle?.model, setSelectedModel]);

  const selectIndex = useCallback(
    (nextIdx: number) => {
      if (!filteredVehicles.length) return;
      const wrapped = (nextIdx + filteredVehicles.length) % filteredVehicles.length;
      setActiveIndex(wrapped);
      const target = filteredVehicles[wrapped];
      if (target) {
        setSelectedModel(target.model);
        router.replace(`/showroom/experience?model=${encodeURIComponent(target.model)}`, { scroll: false });
      }
    },
    [filteredVehicles, router, setSelectedModel]
  );

  // Left/Right keyboard arrows switch cars gracefully when input is not focused
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowRight") selectIndex(activeIndex + 1);
      else if (e.key === "ArrowLeft") selectIndex(activeIndex - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeIndex, selectIndex]);

  const ctrl = useShowroomController({
    slugOrModel: activeAsset?.slug ?? activeVehicle?.model ?? "Mustang",
    capabilities: activeAsset?.capabilities ?? null,
    defaultEnv: "carbon",
  });

  const { soundEnabled: ctrlSoundEnabled, stopSound: ctrlStopSound } = ctrl;
  useEffect(() => {
    if ((tabHidden || staticPreviewMode) && ctrlSoundEnabled) {
      ctrlStopSound();
    }
  }, [tabHidden, staticPreviewMode, ctrlSoundEnabled, ctrlStopSound]);

  const stageContinuousMotion =
    !modelReady ||
    switchingVehicle ||
    ctrl.trackingMotion ||
    ctrl.cameraPreset === "cinema_tour" ||
    ctrl.revBoost > 0.01 ||
    ctrl.hazardLights ||
    ctrl.playbackMode === "turntable" ||
    ctrl.playbackMode === "slow_cruise" ||
    ctrl.playbackMode === "reverse";

  const staticFallback = (
    <div className="relative flex h-full w-full items-center justify-center bg-[#060D16]">
      {media.photoSrc ? (
        <img
          src={media.photoSrc}
          alt={`Ford ${activeVehicle?.model ?? "Vehicle"} high-resolution exterior`}
          className="h-full w-full object-cover opacity-85"
        />
      ) : null}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050B12] via-[#050B12]/20 to-[#050B12]/65" />
      <div className="absolute inset-x-6 top-24 max-w-lg rounded-2xl border border-white/15 bg-[#07111D]/85 p-4 text-white backdrop-blur-md">
        <p className="text-xs font-bold text-cyan-300">
          {softwareNotice ? "Static Reference Fallback (Software WebGL Detected)" : "Static Reference Preview"}
        </p>
        <p className="mt-1 text-xs text-slate-300">
          Viewing Ford {activeVehicle?.model}. You can keep using Cockpit Live Valuation &amp; Catalog Filters or toggle interactive 3D anytime.
        </p>
        <button
          type="button"
          onClick={() => {
            setSoftwareNotice(false);
            setStaticPreviewMode(false);
          }}
          className="mt-2.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066873]"
        >
          Resume 3D WebGL Theater
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative flex h-[calc(100dvh-1rem)] min-h-[680px] flex-col overflow-hidden rounded-2xl border border-[#1E3A56] bg-[#060D16] text-white shadow-2xl">
      {/* Top Theater HUD Bar */}
      <header className="z-30 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#07111D]/95 px-3 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <FordBrandEmblem size="xs" />
          <Link
            href="/showroom"
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/15"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Catalog
          </Link>

          <div className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1">
            <button
              type="button"
              onClick={() => selectIndex(activeIndex - 1)}
              aria-label="Previous vehicle model"
              className="rounded p-1 hover:bg-white/15"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-[140px] px-1 text-center">
              <h1 className="text-xs font-bold leading-tight">
                {activeVehicle ? `Ford ${activeVehicle.model}` : loadingCatalog ? "Loading..." : "Showroom"}
              </h1>
              <p className="text-[10px] text-slate-300">
                {activeIndex + 1} / {Math.max(1, filteredVehicles.length)} ·{" "}
                {activeAsset?.body_style ?? "Dataset Model"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => selectIndex(activeIndex + 1)}
              aria-label="Next vehicle model"
              className="rounded p-1 hover:bg-white/15"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {activeVehicle ? (
            <span className="hidden items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] text-slate-200 md:inline-flex">
              <Sparkles className="h-3 w-3 text-[#22B8C9]" />
              {fmtNum(activeVehicle.listings)} listings · Median Asking{" "}
              <strong className="text-white tabular-nums">{fmtNum(activeVehicle.median_price)}</strong>
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${drawerOpen
                ? "border-[#087E8B] bg-[#087E8B] text-white"
                : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
              }`}
          >
            <Grid2x2 className="h-3.5 w-3.5" /> Collection ({filteredVehicles.length})
          </button>

          <button
            type="button"
            onClick={() => setCockpitOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${cockpitOpen
                ? "border-cyan-400 bg-cyan-600 text-white"
                : "border-white/15 bg-white/5 text-cyan-200 hover:bg-white/15"
              }`}
          >
            <Gauge className="h-3.5 w-3.5" /> Intelligence Cockpit
          </button>

          <button
            type="button"
            onClick={() => setHighQualityFinish((v) => !v)}
            aria-pressed={highQualityFinish}
            title="Toggle between smooth fast default shading and dual-lobe Clearcoat PBR High-Quality Finish"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${highQualityFinish
                ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
              }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> {highQualityFinish ? "HQ Clearcoat On" : "HQ Finish"}
          </button>

          <button
            type="button"
            onClick={() => {
              stopAllActiveVehicleAudio();
              setStaticPreviewMode((v) => !v);
            }}
            title="Switch between interactive WebGL 3D and fast static photo preview"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${staticPreviewMode
                ? "border-amber-400 bg-amber-500/20 text-amber-200"
                : "border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
              }`}
          >
            <ImageIcon className="h-3.5 w-3.5" /> {staticPreviewMode ? "Live 3D" : "Static Photo"}
          </button>

          <button
            type="button"
            onClick={() => setInfoOpen((v) => !v)}
            aria-label="Vehicle model metadata and provenance"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${infoOpen ? "border-white/40 bg-white/20 text-white" : "border-white/15 bg-white/5 text-slate-300"
              }`}
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main 3D Stage */}
      <div className="relative flex-1 overflow-hidden">
        {!staticPreviewMode ? (
          <ShowroomCanvasErrorBoundary fallback={staticFallback}>
            <Canvas
              shadows="basic"
              dpr={highQualityFinish ? [1, 1.5] : [1, 1.2]}
              performance={{ min: 0.5 }}
              frameloop={tabHidden ? "never" : stageContinuousMotion ? "always" : "demand"}
              camera={{ position: [3.65, 1.5, 3.85], fov: 40, near: 0.08, far: 120 }}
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
                      setSoftwareNotice(true);
                      setStaticPreviewMode(true);
                    }
                  }
                } catch {
                  // ignore
                }
              }}
            >
              <StageDemandInvalidator
                signal={`${renderedAsset.url}-${ctrl.envId}-${ctrl.cameraPreset}-${ctrl.cameraResetSeq}-${ctrl.paintHex ?? "orig"}-${ctrl.lightsOn}-${ctrl.brakeTest}-${ctrl.hazardLights}-${ctrl.manualSteerRad}-${ctrl.visualMode}-${ctrl.highlightComponent}-${ctrl.playbackMode}-${highQualityFinish}-${modelReady}`}
              />
              <ShowroomEnvironmentStage
                envId={ctrl.envId}
                compact={false}
                shadowResolution={128}
                envResolution={highQualityFinish ? 128 : 32}
                animateReflections={
                  ctrl.playbackMode === "drive_circuit" || ctrl.playbackMode === "drift_demo"
                }
                reflectiveFloor
                mirrorPass={ctrl.mirrorFloorPass}
              />

              <Suspense fallback={<ShowroomLoadingPlaceholder />}>
                <VehicleRiggedModel
                  url={renderedAsset.url}
                  slug={renderedAsset.slug}
                  capabilities={renderedAsset.capabilities}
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
                  highQualityFinish={highQualityFinish}
                  playing={!tabHidden}
                  reducedMotion={reducedMotion}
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
                  smokeEnabled={ctrl.cameraProfile.driftCapable && !reducedMotion}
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
          </ShowroomCanvasErrorBoundary>
        ) : (
          staticFallback
        )}

        {/* Non-empty visual veil during initial GLB cold parse; fades smoothly once ready */}
        {!modelReady && !staticPreviewMode ? (
          <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden bg-[#060D16]/75">
            {media.photoSrc ? (
              <img
                src={media.photoSrc}
                alt={`Preparing Ford ${resolvedModelName} 3D stage`}
                className="h-full w-full object-cover opacity-55"
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-t from-[#060D16] via-[#060D16]/45 to-[#060D16]/75" />
            <div className="absolute bottom-5 left-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/40 bg-[#07111D]/90 px-3.5 py-1.5 text-xs text-cyan-200 backdrop-blur-md">
              <span className="h-2 w-2 animate-ping rounded-full bg-[#22B8C9]" />
              Initializing Ford {resolvedModelName} 3D Stage...
            </div>
          </div>
        ) : null}

        {switchingVehicle && modelReady && !staticPreviewMode ? (
          <div className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full border border-cyan-400/35 bg-[#07111D]/85 px-3 py-1 text-[11px] font-medium text-cyan-200 backdrop-blur-md">
            Loading Ford {resolvedModelName}...
          </div>
        ) : null}

        {/* Info Metadata Drawer */}
        {infoOpen && activeVehicle ? (
          <div className="absolute left-3 top-3 z-30 max-w-sm rounded-2xl border border-white/15 bg-[#07111D]/92 p-4 text-xs shadow-2xl backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-white">Ford {activeVehicle.model}</h3>
                <p className="text-[11px] text-cyan-300">{activeAsset?.generation ?? activeAsset?.body_style}</p>
              </div>
              <button type="button" onClick={() => setInfoOpen(false)} aria-label="Close details">
                <X className="h-4 w-4 text-slate-400 hover:text-white" />
              </button>
            </div>
            <div className="mt-2.5 space-y-1 text-[11px] text-slate-300">
              <p>
                <strong>3D Asset License:</strong> {activeAsset?.creator ?? "Clean-Room Studio"} ·{" "}
                {activeAsset?.license ?? "CC0"} ({activeAsset?.attribution ?? "Clean-room Blender 5.3 studio model"})
              </p>
              {media.attribution ? (
                <p>
                  <strong>Photo License:</strong> {media.attribution} ({media.license ?? "Wikimedia Commons"})
                </p>
              ) : null}
              <p>
                <strong>Audio Engine Family:</strong> {ctrl.audioProfile.representativeEngine} (
                {ctrl.audioProfile.acousticNote})
              </p>
              <p>
                <strong>Limitations:</strong> {activeAsset?.known_limitations}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href={`/showroom/${modelToSlug(activeVehicle.model)}`}
                className="rounded-lg bg-[#087E8B] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#066873]"
              >
                Full Profile Page
              </Link>
              <Link
                href={`/deal-analyzer?model=${encodeURIComponent(activeVehicle.model)}`}
                className="rounded-lg border border-white/20 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-white/10"
              >
                Analyze Deals
              </Link>
            </div>
          </div>
        ) : null}

        {/* Collection Fleet Drawer */}
        {drawerOpen ? (
          <div className="absolute inset-y-3 left-3 z-40 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#07111D]/95 shadow-2xl backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <span className="text-xs font-bold">23-Model Showroom Fleet</span>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close fleet drawer">
                <X className="h-4 w-4 text-slate-400 hover:text-white" />
              </button>
            </div>
            <div className="space-y-2 border-b border-white/10 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter model, body style..."
                  className="w-full rounded-lg border border-white/15 bg-[#0B1D2E] py-1.5 pl-8 pr-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#087E8B] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {BODY_CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${category === cat
                        ? "bg-[#087E8B] text-white"
                        : "bg-white/5 text-slate-300 hover:bg-white/15"
                      }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex-1 divide-y divide-white/5 overflow-y-auto">
              {filteredVehicles.map((v, idx) => (
                <button
                  key={v.model}
                  type="button"
                  onClick={() => {
                    selectIndex(idx);
                    setDrawerOpen(false);
                  }}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left transition ${activeVehicle?.model === v.model ? "bg-[#087E8B]/20 text-cyan-200" : "hover:bg-white/5"
                    }`}
                >
                  <div>
                    <p className="text-xs font-bold">{v.model}</p>
                    <p className="text-[10px] text-slate-400">
                      {v.asset?.body_style} · {fmtNum(v.listings)} rows
                    </p>
                  </div>
                  <span className="font-mono text-xs text-slate-300 tabular-nums">
                    {fmtNum(v.median_price)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {/* Toggleable Live API Automotive Intelligence Cockpit Drawer */}
        {cockpitOpen && activeVehicle ? (
          <AutomotiveCockpitDrawer
            vehicle={activeVehicle}
            asset={activeAsset}
            onClose={() => setCockpitOpen(false)}
          />
        ) : null}
      </div>

      {/* Unified Camera, Interior, Dynamics, Lighting & 23-Model Audio Theater Control Dock */}
      {!staticPreviewMode ? (
        <StudioStageControls
          compact={false}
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
    </div>
  );
}
