"use client";

import React from "react";
import {
  Camera,
  CarFront,
  Compass,
  Eye,
  Flame,
  Gauge,
  Lightbulb,
  OctagonAlert,
  Play,
  Power,
  RotateCcw,
  RotateCw,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import { getCabinClassification, type CameraPresetKey, type VehicleCameraProfile } from "@/lib/vehicleCameraProfiles";
import type { VehicleAudioProfile } from "@/lib/vehicleAudioProfiles";
import type { VehiclePlaybackMode } from "@/lib/vehicleMotion";
import { SHOWROOM_ENVIRONMENTS, type ShowroomEnvironmentId } from "@/components/three/ShowroomEnvironments";
import {
  SHOWROOM_FINISH_PALETTE,
  type VehicleHighlightComponent,
  type VehicleVisualMode,
} from "@/components/three/VehicleRiggedModel";

const EXTERIOR_PRESETS: Array<{ id: CameraPresetKey; label: string }> = [
  { id: "hero", label: "3/4 Hero" },
  { id: "front", label: "Front" },
  { id: "grille", label: "Grille Detail" },
  { id: "rear", label: "Rear" },
  { id: "rear_34", label: "Rear 3/4" },
  { id: "side", label: "Side" },
  { id: "top", label: "Overhead" },
  { id: "low", label: "Low Angle" },
  { id: "wheel", label: "Wheel & Brake" },
  { id: "headlight", label: "Headlights" },
  { id: "exhaust", label: "Exhaust" },
  { id: "cinema_tour", label: "Cinema Tour" },
];

const INTERIOR_PRESETS: Array<{ id: CameraPresetKey; label: string }> = [
  { id: "interior", label: "Interior View" },
  { id: "cockpit", label: "Driver Cockpit" },
  { id: "dashboard", label: "Dashboard Cam" },
  { id: "cabin", label: "Passenger Cabin" },
];

export function StudioStageControls({
  compact = false,
  darkTheme = false,
  cameraProfile,
  audioProfile,
  envId,
  setEnvId,
  cameraPreset,
  onSelectCamera,
  onResetCamera,
  playbackMode,
  onSelectMotion,
  engineRunning,
  onStartEngine,
  onStopEngine,
  manualSteerRad,
  onChangeSteer,
  onTriggerRev,
  onResetVehicle,
  lightsOn,
  onToggleLights,
  brakeTest,
  onToggleBrakeTest,
  hazardLights,
  onToggleHazard,
  paintHex,
  onSelectPaint,
  visualMode,
  onSelectVisualMode,
  highlightComponent,
  onSelectHighlight,
  soundEnabled,
  onToggleSound,
  masterVolume,
  onVolumeChange,
  wheelCapable,
  steerCapable,
  lightCapable,
  paintCapable,
}: {
  compact?: boolean;
  darkTheme?: boolean;
  cameraProfile: VehicleCameraProfile;
  audioProfile: VehicleAudioProfile;
  envId: ShowroomEnvironmentId;
  setEnvId: (env: ShowroomEnvironmentId) => void;
  cameraPreset: CameraPresetKey;
  onSelectCamera: (p: CameraPresetKey) => void;
  onResetCamera: () => void;
  playbackMode: VehiclePlaybackMode;
  onSelectMotion: (m: VehiclePlaybackMode) => void;
  engineRunning: boolean;
  onStartEngine: () => void;
  onStopEngine: () => void;
  manualSteerRad: number;
  onChangeSteer: (rad: number) => void;
  onTriggerRev: () => void;
  onResetVehicle: () => void;
  lightsOn: boolean;
  onToggleLights: () => void;
  brakeTest: boolean;
  onToggleBrakeTest: () => void;
  hazardLights: boolean;
  onToggleHazard: () => void;
  paintHex: string | null;
  onSelectPaint: (hex: string | null) => void;
  visualMode: VehicleVisualMode;
  onSelectVisualMode: (vm: VehicleVisualMode) => void;
  highlightComponent: VehicleHighlightComponent;
  onSelectHighlight: (hl: VehicleHighlightComponent) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  masterVolume: number;
  onVolumeChange: (v: number) => void;
  wheelCapable: boolean;
  steerCapable: boolean;
  lightCapable: boolean;
  paintCapable: boolean;
}) {
  const pillBase = darkTheme
    ? "border-white/15 bg-white/5 text-slate-200 hover:bg-white/15"
    : "border-[#DBE3EC] bg-white text-slate-700 hover:bg-slate-50 dark:border-[#1E3A56] dark:bg-[#0B1D2E] dark:text-slate-200 dark:hover:bg-[#132D46]";
  const pillActive = "border-[#087E8B] bg-[#087E8B] text-white shadow-sm";
  const rowWrap = darkTheme
    ? "border-t border-white/10 bg-[#060E18]/90 text-slate-200"
    : "border-t border-[#DBE3EC] bg-[#F8FAFC] text-slate-700 dark:border-[#1E3A56] dark:bg-[#081624] dark:text-slate-200";

  return (
    <div className={`space-y-2.5 px-3 py-2.5 text-[11px] sm:px-4 ${rowWrap}`}>
      {/* Row 1: Exterior + Validated Interior Cameras + Reset + Environments */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Camera className="h-3 w-3" /> Camera
          </span>
          {(compact ? EXTERIOR_PRESETS.slice(0, 6) : EXTERIOR_PRESETS).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectCamera(p.id)}
              aria-pressed={cameraPreset === p.id}
              className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                cameraPreset === p.id ? pillActive : pillBase
              }`}
            >
              {p.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onResetCamera}
            title="Reset Camera to 3/4 Hero framing"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${pillBase}`}
          >
            <RotateCcw className="h-3 w-3" /> Reset Cam
          </button>
          {cameraPreset === "custom" ? (
            <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-400">
              Free Orbit
            </span>
          ) : null}
        </div>

        {/* Showroom Environment Switcher */}
        <div className="flex flex-wrap items-center gap-1">
          {SHOWROOM_ENVIRONMENTS.map((env) => (
            <button
              key={env.id}
              type="button"
              onClick={() => setEnvId(env.id)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                envId === env.id ? pillActive : pillBase
              }`}
            >
              <span
                className="h-2 w-2 rounded-full border border-white/40"
                style={{ backgroundColor: env.bgHex }}
              />
              {env.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Row 2: Honest Interior / Cockpit Exploration Bar (Distinguishing Artist Cabin vs Reconstructed vs Exterior-Only) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Compass className="h-3 w-3" /> Cabin
          </span>
          {cameraProfile.interiorSupported ? (
            <>
              <span
                className={`mr-1 rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                  getCabinClassification(cameraProfile) === "detailed_ccby"
                    ? "bg-emerald-500/15 text-emerald-400 border border-emerald-400/30"
                    : "bg-sky-500/15 text-sky-300 border border-sky-400/30"
                }`}
              >
                {getCabinClassification(cameraProfile) === "detailed_ccby"
                  ? "Sculpted CC BY Cabin"
                  : cameraProfile.slug === "ford-mustang"
                    ? "Representative S550 Cockpit (CC0 Retrofit)"
                    : "Reconstructed CC0 Cabin"}
              </span>
              {INTERIOR_PRESETS.map((ip) => (
                <button
                  key={ip.id}
                  type="button"
                  onClick={() => onSelectCamera(ip.id)}
                  aria-pressed={cameraPreset === ip.id}
                  className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                    cameraPreset === ip.id ? pillActive : pillBase
                  }`}
                >
                  {ip.label}
                </button>
              ))}
            </>
          ) : (
            <span
              className="rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-500 dark:text-amber-300"
              title={cameraProfile.interiorUnavailableReason ?? undefined}
            >
              Exterior Detail Focus &mdash;{" "}
              {cameraProfile.interiorUnavailableReason ?? "Interior views disabled cleanly"}
            </span>
          )}
        </div>

        {/* Paint + X-Ray Engineering */}
        <div className="flex flex-wrap items-center gap-2">
          {paintCapable ? (
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-medium text-slate-400">Paint:</span>
              {SHOWROOM_FINISH_PALETTE.map((sw) => (
                <button
                  key={sw.hex}
                  type="button"
                  title={sw.name}
                  aria-label={`Paint ${sw.name}`}
                  onClick={() => onSelectPaint(paintHex === sw.hex ? null : sw.hex)}
                  style={{ backgroundColor: sw.hex }}
                  className={`h-4 w-4 rounded-full border transition ${
                    paintHex === sw.hex
                      ? "scale-110 border-[#087E8B] ring-2 ring-[#22B8C9]"
                      : "border-slate-400/40"
                  }`}
                />
              ))}
            </div>
          ) : (
            <span className="text-[10px] text-slate-400">Baked Photogrammetry Finish</span>
          )}

          {!compact ? (
            <div className="flex items-center gap-1">
              {(["standard", "wireframe", "xray"] as const).map((vm) => (
                <button
                  key={vm}
                  type="button"
                  onClick={() => {
                    onSelectVisualMode(vm);
                    if (vm === "standard") onSelectHighlight("all");
                  }}
                  className={`rounded-md border px-2 py-1 text-[10px] font-semibold capitalize transition ${
                    visualMode === vm ? pillActive : pillBase
                  }`}
                >
                  {vm === "xray" ? "X-Ray" : vm}
                </button>
              ))}
              {visualMode !== "standard" ? (
                <select
                  aria-label="Highlight subsystem"
                  value={highlightComponent}
                  onChange={(e) => onSelectHighlight(e.target.value as VehicleHighlightComponent)}
                  className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold ${pillBase}`}
                >
                  <option value="all">All Subsystems</option>
                  <option value="wheels">Wheels &amp; Brakes</option>
                  <option value="steering">Steering Rack</option>
                  <option value="lights">Optics &amp; Lamps</option>
                  <option value="shell">Body Shell</option>
                </select>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {/* Row 3: Authentic Motion State Machine + Lighting + Audio Synthesizer */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Gauge className="h-3 w-3" /> Dynamics
          </span>

          <button
            type="button"
            onClick={engineRunning ? onStopEngine : onStartEngine}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
              engineRunning
                ? "border-emerald-500/45 bg-emerald-600/90 text-white"
                : pillBase
            }`}
          >
            <Power className="h-3 w-3" /> {engineRunning ? "Engine On" : "Start Engine"}
          </button>

          <button
            type="button"
            onClick={() => onSelectMotion("idle")}
            aria-pressed={playbackMode === "idle"}
            className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
              playbackMode === "idle" ? pillActive : pillBase
            }`}
          >
            Idle
          </button>

          <button
            type="button"
            onClick={() => onSelectMotion("drive_circuit")}
            aria-pressed={playbackMode === "drive_circuit"}
            title={
              wheelCapable
                ? "Complete 7.6s driving circuit returning smoothly to turntable origin"
                : "Showroom presentation circuit (chassis glides smoothly; baked wheels stationary)"
            }
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
              playbackMode === "drive_circuit" ? pillActive : pillBase
            }`}
          >
            <Play className="h-3 w-3" /> Drive Circuit
          </button>

          {wheelCapable ? (
            <>
              <button
                type="button"
                onClick={() => onSelectMotion("accelerate")}
                aria-pressed={playbackMode === "accelerate"}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  playbackMode === "accelerate" ? pillActive : pillBase
                }`}
              >
                <CarFront className="h-3 w-3" /> Accelerate
              </button>
              <button
                type="button"
                onClick={() => onSelectMotion("reverse")}
                aria-pressed={playbackMode === "reverse"}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  playbackMode === "reverse" ? pillActive : pillBase
                }`}
              >
                Reverse
              </button>
              <button
                type="button"
                onClick={() => onSelectMotion("brake")}
                aria-pressed={playbackMode === "brake"}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  playbackMode === "brake"
                    ? "border-rose-500 bg-rose-600 text-white"
                    : pillBase
                }`}
              >
                <OctagonAlert className="h-3 w-3" /> Brake
              </button>
              <button
                type="button"
                onClick={() => onSelectMotion("drift_demo")}
                aria-pressed={playbackMode === "drift_demo"}
                title={
                  cameraProfile.driftCapable
                    ? "Controlled drift arc with counter-steer & tire smoke"
                    : "Balanced showroom sweep & braking maneuver for MPV/Commercial chassis"
                }
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  playbackMode === "drift_demo"
                    ? "border-amber-500 bg-amber-600 text-white"
                    : pillBase
                }`}
              >
                <Wind className="h-3 w-3" />{" "}
                {cameraProfile.driftCapable ? "Drift Demo" : "Sweep Demo"}
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => onSelectMotion("turntable")}
            aria-pressed={playbackMode === "turntable"}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
              playbackMode === "turntable" ? pillActive : pillBase
            }`}
          >
            <RotateCw className="h-3 w-3" /> 360° Spin
          </button>

          {steerCapable ? (
            <>
              <button
                type="button"
                onClick={() => onChangeSteer(manualSteerRad > 0.2 ? 0 : 0.38)}
                aria-pressed={manualSteerRad > 0.2}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  manualSteerRad > 0.2 ? pillActive : pillBase
                }`}
              >
                Steer L
              </button>
              <button
                type="button"
                onClick={() => onChangeSteer(manualSteerRad < -0.2 ? 0 : -0.38)}
                aria-pressed={manualSteerRad < -0.2}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  manualSteerRad < -0.2 ? pillActive : pillBase
                }`}
              >
                Steer R
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={onTriggerRev}
            title="Blip throttle & inspect exhaust note (illustrative VFX on Mustang)"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${pillBase}`}
          >
            <Flame className="h-3 w-3 text-amber-500" /> Rev
          </button>

          <button
            type="button"
            onClick={onResetVehicle}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${pillBase}`}
          >
            <RotateCcw className="h-3 w-3" /> Reset Car
          </button>
        </div>

        {/* Lights & Complete 23-Model Engine Audio */}
        <div className="flex flex-wrap items-center gap-1.5">
          {lightCapable ? (
            <>
              <button
                type="button"
                onClick={onToggleLights}
                aria-pressed={lightsOn}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  lightsOn ? "border-amber-400 bg-amber-500/20 text-amber-500 dark:text-amber-300" : pillBase
                }`}
              >
                <Lightbulb className="h-3 w-3" /> Lights
              </button>
              <button
                type="button"
                onClick={onToggleBrakeTest}
                aria-pressed={brakeTest}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  brakeTest ? "border-rose-500 bg-rose-600 text-white" : pillBase
                }`}
              >
                Brake Lamps
              </button>
              <button
                type="button"
                onClick={onToggleHazard}
                aria-pressed={hazardLights}
                className={`rounded-md border px-2 py-1 text-[10px] font-semibold transition ${
                  hazardLights ? "border-amber-500 bg-amber-500 text-white" : pillBase
                }`}
              >
                Hazards
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            title={`${audioProfile.representativeEngine} · ${audioProfile.acousticNote}`}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[10px] font-semibold transition ${
              soundEnabled
                ? "border-emerald-500 bg-emerald-600 text-white"
                : pillBase
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            {soundEnabled ? audioProfile.representativeEngine : "Audio Off"}
          </button>

          {soundEnabled ? (
            <label className="inline-flex items-center gap-1 rounded-md border border-slate-300/40 px-2 py-0.5 text-[10px]">
              <Sparkles className="h-3 w-3 text-[#22B8C9]" />
              <input
                type="range"
                aria-label="Engine master volume"
                min={0}
                max={100}
                value={Math.round(masterVolume * 100)}
                onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
                className="w-16 accent-[#087E8B]"
              />
            </label>
          ) : null}
        </div>
      </div>

      {/* Capability honesty badge strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <Eye className="h-3 w-3" />
          Audio Profile: <strong className="text-slate-300">{audioProfile.representativeEngine}</strong> (Illustrative Synthesized Profile)
        </span>
        {!wheelCapable ? (
          <span>Static photogrammetry scan &mdash; Presentation Circuit active (wheels and paint baked into scan mesh)</span>
        ) : !cameraProfile.driftCapable ? (
          <span>MPV / Commercial Chassis Mode &mdash; sweep drive &amp; braking (drift gated for realism)</span>
        ) : cameraProfile.interiorSupported ? (
          <span>Full Articulated Chassis &mdash; Drive Circuit, Drift VFX, Headlight Projection &amp; Sculpted Cabin Active</span>
        ) : (
          <span>Full Articulated Chassis &mdash; Drive Circuit, Drift VFX &amp; Headlight Projection Active</span>
        )}
      </div>
    </div>
  );
}
