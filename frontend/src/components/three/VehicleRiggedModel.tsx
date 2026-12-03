"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import type { VehicleCapabilities } from "@/lib/types";
import {
  createInitialTelemetry,
  stepVehicleMotion,
  type VehicleMotionTelemetry,
  type VehiclePlaybackMode as MotionPlaybackMode,
} from "@/lib/vehicleMotion";
import { getVehicleCameraProfile } from "@/lib/vehicleCameraProfiles";

export type VehiclePlaybackMode =
  | MotionPlaybackMode
  | "forward"
  | "turn_left"
  | "turn_right"
  | "intro_drive";

export type { VehicleMotionTelemetry };

export const SHOWROOM_FINISH_PALETTE = [
  { name: "Magnetic Slate", hex: "#3B4A59" },
  { name: "Deep Navy", hex: "#0B2135" },
  { name: "Studio Teal", hex: "#087E8B" },
  { name: "Glacier Silver", hex: "#CBD5E1" },
  { name: "Crimson Red", hex: "#9E2A2B" },
  { name: "Oxford White", hex: "#F8FAFC" },
  { name: "Obsidian Carbon", hex: "#171C24" },
  { name: "Race Copper", hex: "#B45309" },
] as const;

const EXCLUDE_PAINT_RE =
  /tire|tyre|wheel|rim|alloy|glass|window|windshield|interior|seat|dash|chrome|brake|caliper|light|lamp|lens|emblem|badge|logo|rubber|grille|plate|underbody|exhaust|mirror|shadow|ground|black_trim|plastic|leather|cloth|rotor|barrel|hub|trim_matte|plastik|silver|black|scan/i;
const INCLUDE_PAINT_RE = /paint|carpaint|lacquer|clearcoat|bodywork|body_paint|car_body|car_paint_body|exterior|\bbody\d*\b/i;

function isPaintableStandardMaterial(
  mat: THREE.Material,
  meshName: string,
  slug?: string,
): mat is THREE.MeshStandardMaterial {
  if (!mat || !("color" in mat)) return false;
  const std = mat as THREE.MeshStandardMaterial;
  if (std.transparent) return false;
  const matName = std.name || "";
  if (slug === "ford-mustang") return matName === "CarPaint2" || /^carpaint/i.test(matName);
  if (slug === "ford-c-max") return matName === "Material";
  if (slug === "ford-ecosport") return matName === "Car_Paint_Body";
  if (slug === "ford-focus") return matName === "body1";
  if (EXCLUDE_PAINT_RE.test(matName) || EXCLUDE_PAINT_RE.test(meshName)) return false;
  return INCLUDE_PAINT_RE.test(matName);
}

export type VehicleVisualMode = "standard" | "wireframe" | "xray";
export type VehicleHighlightComponent = "all" | "wheels" | "steering" | "lights" | "shell";

// Cache GLB bounding-box normalization per asset URL so repeat mounts/replays skip scanning ~240k+ vertices on CPU.
const GLB_BOUNDS_NORM_CACHE = new Map<
  string,
  { scaleFactor: number; posX: number; posY: number; posZ: number }
>();

interface RigHandles {
  wheels: THREE.Object3D[];
  steers: THREE.Object3D[];
  steeringWheel: THREE.Object3D | null;
  headlightMats: THREE.MeshStandardMaterial[];
  taillightMats: THREE.MeshStandardMaterial[];
  reverseMats: THREE.MeshStandardMaterial[];
  glassMats: THREE.MeshStandardMaterial[];
  dashMats: THREE.MeshStandardMaterial[];
  interiorMats: THREE.MeshStandardMaterial[];
  shellMats: THREE.MeshStandardMaterial[];
  hardwareMats: THREE.MeshStandardMaterial[];
  allTrackedMats: THREE.MeshStandardMaterial[];
}

export function VehicleRiggedModel({
  url,
  slug,
  capabilities,
  paintHex,
  lightsOn = false,
  brakeLightsOn = false,
  hazardLights = false,
  interiorViewActive = false,
  manualSteerRad = 0,
  revBoost = 0,
  playbackMode = "idle",
  visualMode = "standard",
  highlightComponent = "all",
  highQualityFinish = false,
  playing = true,
  reducedMotion = false,
  transitionOpacity = 1,
  introProgressRef,
  externalTelemetryRef,
  onCircuitComplete,
  onReady,
  onMaterialAnalysis,
}: {
  url: string;
  slug?: string;
  capabilities?: VehicleCapabilities;
  paintHex: string | null;
  lightsOn?: boolean;
  brakeLightsOn?: boolean;
  hazardLights?: boolean;
  interiorViewActive?: boolean;
  manualSteerRad?: number;
  revBoost?: number;
  playbackMode?: VehiclePlaybackMode;
  visualMode?: VehicleVisualMode;
  highlightComponent?: VehicleHighlightComponent;
  highQualityFinish?: boolean;
  playing?: boolean;
  reducedMotion?: boolean;
  transitionOpacity?: number;
  introProgressRef?: React.MutableRefObject<number>;
  externalTelemetryRef?: React.MutableRefObject<VehicleMotionTelemetry>;
  onCircuitComplete?: () => void;
  onReady?: () => void;
  onMaterialAnalysis?: (paintSlotCount: number) => void;
}) {
  const { scene } = useGLTF(url);
  const rootGroupRef = useRef<THREE.Group>(null);
  const chassisGroupRef = useRef<THREE.Group>(null);
  const indMeshRefs = useRef<Array<THREE.Mesh | null>>([]);
  const simTimeRef = useRef(0);
  const modeElapsedRef = useRef(0);
  const prevModeRef = useRef<VehiclePlaybackMode>(playbackMode);
  const wheelSpinRef = useRef(0);
  const telemetryRef = useRef<VehicleMotionTelemetry>(createInitialTelemetry());
  const circuitDoneFiredRef = useRef(false);
  const matLerpActiveRef = useRef(true);

  const onReadyRef = useRef(onReady);
  const onMaterialAnalysisRef = useRef(onMaterialAnalysis);
  const onCircuitCompleteRef = useRef(onCircuitComplete);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);
  useEffect(() => {
    onMaterialAnalysisRef.current = onMaterialAnalysis;
  }, [onMaterialAnalysis]);
  useEffect(() => {
    onCircuitCompleteRef.current = onCircuitComplete;
  }, [onCircuitComplete]);

  useEffect(() => {
    if (prevModeRef.current !== playbackMode) {
      prevModeRef.current = playbackMode;
      modeElapsedRef.current = 0;
      circuitDoneFiredRef.current = false;
    }
  }, [playbackMode]);

  const cameraProfile = useMemo(() => getVehicleCameraProfile(slug), [slug]);

  const rigRef = useRef<RigHandles & { paintMaterials: THREE.MeshStandardMaterial[] }>({
    wheels: [],
    steers: [],
    steeringWheel: null,
    headlightMats: [],
    taillightMats: [],
    reverseMats: [],
    glassMats: [],
    dashMats: [],
    interiorMats: [],
    paintMaterials: [],
    shellMats: [],
    hardwareMats: [],
    allTrackedMats: [],
  });

  const { cloned, wheelRadiusScene } = useMemo(() => {
    const copy = scene.clone(true);
    let norm = GLB_BOUNDS_NORM_CACHE.get(url);
    if (!norm) {
      const box = new THREE.Box3().setFromObject(copy);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      // Normalize length smoothly into ~3.85m-4.05m showcase stage envelope while keeping ground contact at y=0
      const sfVal = 3.9 / maxDim;
      norm = {
        scaleFactor: sfVal,
        posX: -center.x * sfVal,
        posY: -box.min.y * sfVal,
        posZ: -center.z * sfVal,
      };
      GLB_BOUNDS_NORM_CACHE.set(url, norm);
    }
    const sf = norm.scaleFactor;
    copy.scale.setScalar(sf);
    copy.position.set(norm.posX, norm.posY, norm.posZ);

    const allowPaint = capabilities?.paintCustomization ?? (slug !== "ford-galaxy" && slug !== "ford-edge");
    const matCache = new Map<THREE.Material, THREE.Material>();

    copy.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const oname = (mesh.name || "").toLowerCase();
        const skipShadow = /interior|seat|dash|gauge|screen|pedal|console|speaker|shifter|steering|glass|window|windshield/.test(oname);
        mesh.castShadow = !skipShadow;
        mesh.receiveShadow = !skipShadow;
        const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const clonedMats = origMats.map((m) => {
          if (!m) return m;
          const cached = matCache.get(m);
          if (cached) return cached;
          const mname = (m.name || "").toLowerCase();
          const isPaint = Boolean(allowPaint && isPaintableStandardMaterial(m, mesh.name || "", slug));

          // Default uses fast MeshStandardMaterial so Intel UHD D3D11 ANGLE avoids synchronous
          // multi-lobe FXC clearcoat compiles; optional HQ mode restores dual-lobe clearcoat PBR.
          const isGlassMatName = /glass|window|windshield|black_glass/i.test(mname);
          let std: THREE.MeshStandardMaterial;
          if ((m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial || (highQualityFinish && isPaint)) {
            const pm = m as THREE.MeshPhysicalMaterial;
            const sharedParams = {
              name: pm.name,
              color: pm.color ? pm.color.clone() : new THREE.Color("#FFFFFF"),
              map: pm.map,
              normalMap: pm.normalMap,
              normalScale: pm.normalScale ? pm.normalScale.clone() : undefined,
              roughnessMap: pm.roughnessMap,
              metalnessMap: pm.metalnessMap,
              aoMap: pm.aoMap,
              aoMapIntensity: pm.aoMapIntensity ?? 1,
              emissive: pm.emissive ? pm.emissive.clone() : new THREE.Color("#000000"),
              emissiveMap: pm.emissiveMap,
              emissiveIntensity: pm.emissiveIntensity ?? 1,
              roughness: pm.roughness ?? 0.5,
              metalness: pm.metalness ?? 0.2,
              transparent: Boolean(pm.transparent),
              opacity: pm.opacity ?? 1,
              depthWrite: pm.depthWrite,
              side: pm.side,
              alphaTest: pm.alphaTest,
              vertexColors: pm.vertexColors,
            };
            std = highQualityFinish
              ? new THREE.MeshPhysicalMaterial({
                  ...sharedParams,
                  roughness: isPaint ? 0.16 : sharedParams.roughness,
                  metalness: isPaint ? 0.72 : sharedParams.metalness,
                  clearcoat: isPaint ? 1.0 : pm.clearcoat ?? 0.4,
                  clearcoatRoughness: isPaint ? 0.06 : pm.clearcoatRoughness ?? 0.12,
                  ior: 1.52,
                })
              : new THREE.MeshStandardMaterial(sharedParams);
          } else {
            std = m.clone() as THREE.MeshStandardMaterial;
          }
          const mc = std;
          if (isPaint && std.isMeshStandardMaterial) {
            std.metalness = Math.max(0.66, std.metalness ?? 0.68);
            std.roughness = Math.min(0.16, std.roughness ?? 0.16);
            std.envMapIntensity = 1.65;
          } else if ("envMapIntensity" in std) {
            std.envMapIntensity = isGlassMatName || mname.includes("chrome") || mname.includes("alloy") ? 1.32 : 1.05;
          }

          if ("color" in mc && (mc as THREE.MeshStandardMaterial).color) {
            mc.userData.__origColor = (mc as THREE.MeshStandardMaterial).color.clone();
          }
          std.userData.__origTransparent = std.transparent;
          std.userData.__origOpacity = std.opacity;
          std.userData.__origDepthWrite = std.depthWrite;
          if ("emissive" in std && std.emissive) {
            std.userData.__origEmissive = std.emissive.clone();
            std.userData.__origEmissiveIntensity = std.emissiveIntensity ?? 1.0;
          }

          const isRev = /reverse_light|reverse_lamp|backup/i.test(mname);
          const isHl = Boolean(
            !isRev &&
              (oname.includes("light_headlights") ||
                mname.includes("light_headlight_led") ||
                mname.includes("detail_glass_cle") ||
                (slug === "ford-c-max" && mname === "material.010")),
          );
          const isTl = Boolean(
            oname.includes("light_taillights") ||
            mname.includes("light_taillight_brake") ||
            mname.includes("tail_light") ||
            mname.includes("detail_glass_red") ||
            (slug === "ford-c-max" && mname === "material.021"),
          );
          const isGlass = isGlassMatName && !isHl && !isTl && !isRev;
          if (isGlass) {
            std.transparent = true;
            std.userData.__origTransparent = true;
          }
          const isDashGlow = /dash_gauges|interior_screen|digital_gauge|screen_ui/i.test(`${mname} ${oname}`);
          const isInteriorMat =
            !isDashGlow &&
            !isGlass &&
            /interior|seat|dash|console|pedal|shifter|steering|speaker|carpet|pillar/i.test(`${mname} ${oname}`);
          const isSteering = /steer|steering/.test(`${mname} ${oname}`);
          const isHardware = /wheel|tire|tyre|rim|alloy|caliper|brake|rotor|steer|steering|hub|gum|weels|barrel/.test(
            `${mname} ${oname}`,
          );

          mc.userData.__isPaintable = isPaint;
          mc.userData.__isHeadlight = isHl;
          mc.userData.__isTaillight = isTl;
          mc.userData.__isReverse = isRev;
          mc.userData.__isGlass = isGlass;
          mc.userData.__isDashGlow = isDashGlow;
          mc.userData.__isInterior = isInteriorMat;
          mc.userData.__isHardware = isHardware && !isPaint;
          mc.userData.__isShell = !isHardware && !isHl && !isTl && !isRev;
          mc.userData.__partGroup = isHl || isTl || isRev ? "lights" : isSteering ? "steering" : isHardware && !isPaint ? "wheels" : "shell";
          mc.userData.__targetOpacity = std.opacity ?? 1;
          mc.userData.__targetEmissiveInt = std.emissiveIntensity ?? 0;
          matCache.set(m, mc);
          return mc;
        });
        mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
      }
    });

    const rScene = (capabilities?.wheelRadiusM ?? 0.34) * sf;
    return {
      cloned: copy,
      scaleFactor: sf,
      wheelRadiusScene: rScene,
    };
  }, [scene, url, slug, capabilities, highQualityFinish]);

  // Populate mutable rig handles in ref, reset kinematics, and dispose cloned materials cleanly on unmount
  useEffect(() => {
    const paintMats: THREE.MeshStandardMaterial[] = [];
    const hlMats: THREE.MeshStandardMaterial[] = [];
    const tlMats: THREE.MeshStandardMaterial[] = [];
    const revMats: THREE.MeshStandardMaterial[] = [];
    const glassMats: THREE.MeshStandardMaterial[] = [];
    const dashMats: THREE.MeshStandardMaterial[] = [];
    const interiorMats: THREE.MeshStandardMaterial[] = [];
    const shellMats: THREE.MeshStandardMaterial[] = [];
    const hardwareMats: THREE.MeshStandardMaterial[] = [];
    const allTrackedMats: THREE.MeshStandardMaterial[] = [];

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mats = (obj as THREE.Mesh).material;
        const arr = Array.isArray(mats) ? mats : [mats];
        arr.forEach((m) => {
          if (!m) return;
          const std = m as THREE.MeshStandardMaterial;
          allTrackedMats.push(std);
          if (std.userData.__isPaintable) paintMats.push(std);
          if (std.userData.__isHeadlight) hlMats.push(std);
          if (std.userData.__isTaillight) tlMats.push(std);
          if (std.userData.__isReverse) revMats.push(std);
          if (std.userData.__isGlass) glassMats.push(std);
          if (std.userData.__isDashGlow) dashMats.push(std);
          if (std.userData.__isInterior) interiorMats.push(std);
          if (std.userData.__isShell) shellMats.push(std);
          if (std.userData.__isHardware) hardwareMats.push(std);
        });
      }
    });

    const wheels = ["Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"]
      .map((n) => cloned.getObjectByName(n))
      .filter((x): x is THREE.Object3D => Boolean(x));
    const steers = ["Steer_FL", "Steer_FR"]
      .map((n) => cloned.getObjectByName(n))
      .filter((x): x is THREE.Object3D => Boolean(x));
    const steeringWheel = cloned.getObjectByName("SteeringWheel") ?? null;

    rigRef.current = {
      wheels,
      steers,
      steeringWheel,
      headlightMats: hlMats,
      taillightMats: tlMats,
      reverseMats: revMats,
      glassMats,
      dashMats,
      interiorMats,
      paintMaterials: paintMats,
      shellMats,
      hardwareMats,
      allTrackedMats,
    };

    simTimeRef.current = 0;
    wheelSpinRef.current = 0;
    modeElapsedRef.current = 0;
    telemetryRef.current = createInitialTelemetry();
    if (chassisGroupRef.current) {
      chassisGroupRef.current.position.set(0, 0, 0);
      chassisGroupRef.current.rotation.set(0, 0, 0);
    }
    steers.forEach((s) => {
      s.rotation.y = 0;
    });
    wheels.forEach((w) => {
      w.rotation.x = 0;
    });

    onMaterialAnalysisRef.current?.(paintMats.length);
    onReadyRef.current?.();

    return () => {
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mats = (obj as THREE.Mesh).material;
          if (Array.isArray(mats)) {
            mats.forEach((m) => m?.dispose?.());
          } else {
            mats?.dispose?.();
          }
        }
      });
    };
  }, [cloned, url]);

  // Apply Exterior Finish Color + Engineering Visualization Mode + Selective Subsystem Highlight
  useEffect(() => {
    const restoreOriginalColor = (mat: THREE.MeshStandardMaterial) => {
      if (mat.userData.__isPaintable && paintHex) {
        mat.color.set(paintHex);
      } else if (mat.userData.__origColor instanceof THREE.Color) {
        mat.color.copy(mat.userData.__origColor);
      }
    };

    const isFocused = (mat: THREE.MeshStandardMaterial) => {
      if (highlightComponent === "all") return true;
      const grp = mat.userData.__partGroup as string | undefined;
      if (highlightComponent === "steering") {
        // Steer pivots hold hardware tires/calipers/knuckles too on front axles
        return grp === "steering" || grp === "wheels";
      }
      return grp === highlightComponent;
    };

    rigRef.current.shellMats.forEach((mat) => {
      if (!("color" in mat)) return;
      const prevWire = mat.wireframe;
      const prevTransp = mat.transparent;
      const focused = isFocused(mat);
      const forceGhostShell = visualMode === "xray" || (highlightComponent !== "all" && highlightComponent !== "shell");
      if (visualMode === "wireframe") {
        mat.wireframe = true;
        mat.transparent = !focused;
        mat.userData.__targetOpacity = focused ? 1 : 0.25;
        if (reducedMotion) mat.opacity = mat.userData.__targetOpacity;
        mat.depthWrite = focused;
        mat.color.set(focused ? (mat.userData.__isPaintable ? "#22B8C9" : "#64748B") : "#334155");
      } else if (forceGhostShell) {
        mat.wireframe = false;
        mat.transparent = true;
        mat.userData.__targetOpacity = mat.userData.__isPaintable ? 0.16 : 0.13;
        if (reducedMotion) mat.opacity = mat.userData.__targetOpacity;
        mat.depthWrite = false;
        mat.color.set("#164E63");
      } else {
        mat.wireframe = false;
        mat.transparent = Boolean(mat.userData.__origTransparent);
        mat.userData.__targetOpacity = typeof mat.userData.__origOpacity === "number" ? mat.userData.__origOpacity : 1;
        if (reducedMotion) mat.opacity = mat.userData.__targetOpacity;
        mat.depthWrite = typeof mat.userData.__origDepthWrite === "boolean" ? mat.userData.__origDepthWrite : true;
        restoreOriginalColor(mat);
      }
      if (mat.wireframe !== prevWire || mat.transparent !== prevTransp) {
        mat.needsUpdate = true;
      }
    });

    rigRef.current.hardwareMats.forEach((mat) => {
      if (!("emissive" in mat) || !mat.emissive) return;
      const prevTransp = mat.transparent;
      const focused = isFocused(mat);
      const dimmedOther = highlightComponent !== "all" && !focused;
      if (dimmedOther) {
        mat.transparent = true;
        mat.userData.__targetOpacity = 0.22;
        if (reducedMotion) mat.opacity = 0.22;
        mat.emissive.set("#000000");
        mat.userData.__targetEmissiveInt = 0;
      } else if (visualMode === "xray" || (highlightComponent !== "all" && focused)) {
        mat.transparent = Boolean(mat.userData.__origTransparent);
        mat.userData.__targetOpacity = typeof mat.userData.__origOpacity === "number" ? mat.userData.__origOpacity : 1;
        mat.emissive.set(highlightComponent === "steering" ? "#F59E0B" : "#0EA5E9");
        mat.userData.__targetEmissiveInt = highlightComponent !== "all" ? 0.45 : 0.28;
        if (reducedMotion) {
          mat.opacity = mat.userData.__targetOpacity;
          mat.emissiveIntensity = mat.userData.__targetEmissiveInt;
        }
      } else {
        mat.transparent = Boolean(mat.userData.__origTransparent);
        mat.userData.__targetOpacity = typeof mat.userData.__origOpacity === "number" ? mat.userData.__origOpacity : 1;
        if (mat.userData.__origEmissive instanceof THREE.Color) {
          mat.emissive.copy(mat.userData.__origEmissive);
          mat.userData.__targetEmissiveInt =
            typeof mat.userData.__origEmissiveIntensity === "number" ? mat.userData.__origEmissiveIntensity : 0;
        } else {
          mat.emissive.set("#000000");
          mat.userData.__targetEmissiveInt = 0;
        }
        if (reducedMotion) {
          mat.opacity = mat.userData.__targetOpacity;
          mat.emissiveIntensity = mat.userData.__targetEmissiveInt;
        }
      }
      if (mat.transparent !== prevTransp) {
        mat.needsUpdate = true;
      }
    });
    matLerpActiveRef.current = true;
  }, [cloned, paintHex, visualMode, highlightComponent, reducedMotion]);

  // Softly open window glass opacity & illuminate dashboard/cabin surfaces without triggering dynamic light shader compiles
  useEffect(() => {
    rigRef.current.glassMats.forEach((m) => {
      const origOp = typeof m.userData.__origOpacity === "number" ? m.userData.__origOpacity : 0.45;
      m.userData.__targetOpacity = interiorViewActive ? Math.min(origOp, 0.16) : origOp;
    });
    rigRef.current.dashMats.forEach((m) => {
      const origEm = typeof m.userData.__origEmissiveInt === "number" ? m.userData.__origEmissiveInt : 0.45;
      m.userData.__targetEmissiveInt =
        playbackMode === "engine_off" ? 0.05 : interiorViewActive ? Math.max(origEm, 1.35) : Math.max(origEm, 0.65);
    });
    rigRef.current.interiorMats.forEach((m) => {
      if (interiorViewActive) {
        if (m.userData.__origEmissive instanceof THREE.Color && m.userData.__origEmissive.getHex() > 0) {
          m.emissive.copy(m.userData.__origEmissive);
        } else if (m.color) {
          m.emissive.copy(m.color);
        }
        m.userData.__targetEmissiveInt = 0.28;
      } else if (m.userData.__origEmissive instanceof THREE.Color) {
        m.emissive.copy(m.userData.__origEmissive);
        m.userData.__targetEmissiveInt =
          typeof m.userData.__origEmissiveIntensity === "number" ? m.userData.__origEmissiveIntensity : 0;
      }
    });
    matLerpActiveRef.current = true;
  }, [cloned, interiorViewActive, playbackMode]);

  // Apply Live Light Illumination (uniforms only — never set needsUpdate = true)
  useEffect(() => {
    const engineActive = playbackMode !== "engine_off";
    const activeHl =
      lightsOn ||
      (engineActive &&
        (playbackMode === "intro_drive" ||
          playbackMode === "forward" ||
          playbackMode === "slow_cruise" ||
          playbackMode === "accelerate" ||
          playbackMode === "drive_circuit" ||
          playbackMode === "drift_demo"));
    const activeTl =
      lightsOn ||
      brakeLightsOn ||
      playbackMode === "brake" ||
      playbackMode === "reverse" ||
      playbackMode === "drive_circuit" ||
      playbackMode === "drift_demo";
    const activeBrake = brakeLightsOn || playbackMode === "brake";
    const activeRev = playbackMode === "reverse";

    rigRef.current.headlightMats.forEach((m) => {
      if (activeHl) {
        m.emissive.set("#F0F7FF");
        m.emissiveIntensity = lightsOn ? 2.6 : 1.3;
      } else if (engineActive) {
        m.emissive.set("#DCEBFF");
        m.emissiveIntensity = 0.42; // subtle DRL accent when engine idling
      } else {
        m.emissive.set("#000000");
        m.emissiveIntensity = 0;
      }
    });
    rigRef.current.taillightMats.forEach((m) => {
      if (activeTl) {
        m.emissive.set(activeBrake ? "#FF1E2D" : "#B91C1C");
        m.emissiveIntensity = activeBrake ? 3.3 : 1.35;
      } else {
        m.emissive.set("#000000");
        m.emissiveIntensity = 0;
      }
    });
    rigRef.current.reverseMats.forEach((m) => {
      if (activeRev) {
        m.emissive.set("#F1F8FF");
        m.emissiveIntensity = 2.4;
      } else {
        m.emissive.set("#000000");
        m.emissiveIntensity = 0;
      }
    });
  }, [cloned, lightsOn, brakeLightsOn, playbackMode]);

  useFrame((_, rawDelta) => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    const chassis = chassisGroupRef.current;
    const root = rootGroupRef.current;
    const currentRig = rigRef.current;
    if (!chassis || !root) return;

    const sCurve = 0.94 + 0.06 * Math.min(1, Math.max(0, transitionOpacity));
    root.scale.setScalar(sCurve);

    const dt = Math.min(rawDelta, 0.05);
    if (matLerpActiveRef.current) {
      const shaderAlpha = 1 - Math.exp(-9.0 * dt);
      let stillMoving = false;
      currentRig.allTrackedMats.forEach((mat) => {
        const targetOp = mat.userData.__targetOpacity;
        if (typeof targetOp === "number" && Math.abs(mat.opacity - targetOp) > 0.005) {
          mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetOp, shaderAlpha);
          stillMoving = true;
        }
        const targetEm = mat.userData.__targetEmissiveInt;
        if (!mat.userData.__isHeadlight && !mat.userData.__isTaillight && !mat.userData.__isReverse && typeof targetEm === "number" && Math.abs(mat.emissiveIntensity - targetEm) > 0.005) {
          mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, targetEm, shaderAlpha);
          stillMoving = true;
        }
      });
      matLerpActiveRef.current = stillMoving;
    }

    if (reducedMotion || !playing) {
      const staticSteer =
        playbackMode === "turn_left" ? 0.38 : playbackMode === "turn_right" ? -0.38 : manualSteerRad;
      currentRig.steers.forEach((s) => {
        s.rotation.y = staticSteer;
      });
      return;
    }

    simTimeRef.current += dt;
    modeElapsedRef.current += dt;
    const hasWheels = currentRig.wheels.length > 0;

    // Legacy homepage intro progress fallback compatibility
    if (playbackMode === "intro_drive" && introProgressRef) {
      const p = Math.min(1, Math.max(0, introProgressRef.current));
      const eased = 1 - Math.pow(1 - p, 3);
      const targetZ = -3.2 * (1 - eased);
      const dz = targetZ - chassis.position.z;
      chassis.position.set(0, 0, targetZ);
      chassis.rotation.set(0, 0, 0);
      if (hasWheels && Math.abs(wheelRadiusScene) > 1e-4) {
        wheelSpinRef.current += dz / wheelRadiusScene;
        currentRig.wheels.forEach((w) => {
          w.rotation.x = wheelSpinRef.current;
        });
      }
      const brakeWindow = p > 0.78 && p < 0.96 ? Math.sin(((p - 0.78) / 0.18) * Math.PI) : 0;
      chassis.rotation.x = brakeWindow * 0.012;
      currentRig.taillightMats.forEach((m) => {
        m.emissive.set(brakeWindow > 0.1 ? "#FF1E2D" : "#B91C1C");
        m.emissiveIntensity = brakeWindow > 0.1 ? 3.2 : 1.1;
      });
      if (externalTelemetryRef) {
        externalTelemetryRef.current = {
          ...createInitialTelemetry(),
          z: targetZ,
          speedMs: (dz / Math.max(0.001, dt)),
          rpmRatio: p < 0.8 ? 0.48 : 0.2,
          braking: brakeWindow > 0.1,
        };
      }
      return;
    }

    // Map legacy mode aliases seamlessly onto canonical motion state machine
    const canonicalMode: MotionPlaybackMode =
      playbackMode === "forward"
        ? "slow_cruise"
        : playbackMode === "turn_left" || playbackMode === "turn_right"
        ? "idle"
        : (playbackMode as MotionPlaybackMode);

    const steerOverride =
      playbackMode === "turn_left"
        ? 0.4
        : playbackMode === "turn_right"
        ? -0.4
        : manualSteerRad;

    const nextTel = stepVehicleMotion(
      telemetryRef.current,
      {
        mode: canonicalMode,
        modeElapsedSec: modeElapsedRef.current,
        manualSteerRad: steerOverride,
        wheelRadiusM: Math.max(0.16, wheelRadiusScene || capabilities?.wheelRadiusM || 0.33),
        wheelRotationCapable: capabilities?.wheelRotation ?? hasWheels,
        frontSteerCapable: capabilities?.frontSteering ?? currentRig.steers.length > 0,
        performanceClass: cameraProfile.performanceClass,
        engineRunning: playbackMode !== "engine_off",
        revBoost,
        hazardLights,
      },
      dt
    );
    telemetryRef.current = nextTel;
    if (externalTelemetryRef) {
      externalTelemetryRef.current = nextTel;
    }

    // Only apply engine vibration pulse during active rev bursts so static parked inspections run zero-GPU on demand
    const idleVibe =
      playbackMode === "idle" && revBoost > 0.05
        ? Math.sin(simTimeRef.current * 42) * 0.0028 * revBoost
        : 0;

    chassis.position.set(nextTel.x, nextTel.y + idleVibe, nextTel.z);
    chassis.rotation.set(-nextTel.pitch, nextTel.yaw, nextTel.roll);

    if (hasWheels) {
      currentRig.wheels.forEach((w) => {
        w.rotation.x = nextTel.wheelAngleRad;
      });
    }
    currentRig.steers.forEach((s) => {
      s.rotation.y = nextTel.steerRad;
    });
    if (currentRig.steeringWheel) {
      if (slug === "ford-mustang") {
        currentRig.steeringWheel.rotation.z = -nextTel.steerRad * 2.2;
      } else {
        currentRig.steeringWheel.rotation.y = nextTel.steerRad * 2.1;
      }
    }

    // Real-time brake / tail / reverse lamp modulation synchronized with motion state machine
    const showBrake = brakeLightsOn || nextTel.braking;
    const showTail = lightsOn || showBrake || nextTel.reversing || canonicalMode === "drive_circuit" || canonicalMode === "drift_demo";
    currentRig.taillightMats.forEach((m) => {
      if (showTail) {
        m.emissive.set(showBrake ? "#FF1728" : "#DC2626");
        m.emissiveIntensity = showBrake ? 3.6 : 1.95;
      } else {
        m.emissive.set("#000000");
        m.emissiveIntensity = 0;
      }
    });
    currentRig.reverseMats.forEach((m) => {
      if (nextTel.reversing) {
        m.emissive.set("#F1F8FF");
        m.emissiveIntensity = 2.5;
      } else {
        m.emissive.set("#000000");
        m.emissiveIntensity = 0;
      }
    });

    // Pulse optional corner indicator markers (~1.8 Hz)
    const blinkOn = Math.sin(simTimeRef.current * Math.PI * 3.6) > 0;
    indMeshRefs.current.forEach((mesh, idx) => {
      if (!mesh) return;
      const isLeftSide = idx % 2 === 0;
      const activeSide =
        hazardLights || (isLeftSide && nextTel.indicatorLeft) || (!isLeftSide && nextTel.indicatorRight);
      mesh.visible = Boolean(activeSide && blinkOn);
    });

    if (nextTel.circuitCompleted && !circuitDoneFiredRef.current) {
      circuitDoneFiredRef.current = true;
      onCircuitCompleteRef.current?.();
    }
  });

  const engineOn = playbackMode !== "engine_off";
  const showBeams =
    (lightsOn ||
      (engineOn &&
        (playbackMode === "intro_drive" ||
          playbackMode === "forward" ||
          playbackMode === "accelerate" ||
          playbackMode === "drive_circuit" ||
          playbackMode === "commercial_showcase" ||
          playbackMode === "drift_demo"))) &&
    (capabilities?.lightAnimation ?? false);

  const groundBeamTextures = useMemo(() => {
    if (typeof document === "undefined") return { beam: null, brake: null };
    const mkBeam = () => {
      const c = document.createElement("canvas");
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.clearRect(0, 0, 128, 128);
      // Tapered fanned automotive headlamp projection pool (origin bottom center -> fans forward top)
      const g = ctx.createRadialGradient(64, 120, 4, 64, 112, 116);
      g.addColorStop(0, "rgba(241, 248, 255, 0.72)");
      g.addColorStop(0.35, "rgba(219, 236, 255, 0.36)");
      g.addColorStop(0.72, "rgba(186, 224, 255, 0.11)");
      g.addColorStop(1, "rgba(186, 224, 255, 0.0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(56, 122);
      ctx.lineTo(14, 10);
      ctx.lineTo(114, 10);
      ctx.lineTo(72, 122);
      ctx.closePath();
      ctx.fill();
      return new THREE.CanvasTexture(c);
    };
    const mkBrake = () => {
      const c = document.createElement("canvas");
      c.width = 96;
      c.height = 96;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      const g = ctx.createRadialGradient(48, 48, 4, 48, 48, 44);
      g.addColorStop(0, "rgba(255, 255, 255, 0.68)");
      g.addColorStop(0.45, "rgba(255, 255, 255, 0.25)");
      g.addColorStop(1, "rgba(255, 255, 255, 0.0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 96, 96);
      return new THREE.CanvasTexture(c);
    };
    return { beam: mkBeam(), brake: mkBrake() };
  }, []);

  useEffect(() => {
    return () => {
      groundBeamTextures.beam?.dispose();
      groundBeamTextures.brake?.dispose();
    };
  }, [groundBeamTextures]);

  const hlPos = cameraProfile.headlightCenter;
  const tlPos = cameraProfile.taillightCenter;
  const halfX = cameraProfile.lightHalfSpanX;
  const hlY = Math.max(0.45, hlPos[1]);
  const hlZ = Math.max(1.4, hlPos[2]);
  const tlY = Math.max(0.55, tlPos[1]);
  const tlZ = Math.min(-1.4, tlPos[2]);

  return (
    <group ref={rootGroupRef}>
      <group ref={chassisGroupRef}>
        <primitive object={cloned} />

        {/* Projected LED headlamp floor beam pools (zero dynamic spotLight/pointLight shader recompiles) */}
        {showBeams &&
          [-halfX * 0.72, halfX * 0.72].map((bx, idx) => (
            <mesh key={idx} position={[bx, 0.011, hlZ + 2.05]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[1.65, 3.6]} />
              <meshBasicMaterial
                map={groundBeamTextures.beam}
                color="#E8F4FF"
                transparent
                opacity={lightsOn ? 0.38 : 0.18}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          ))}

        {/* Rear brake / reverse subtle floor glow strictly behind rear bumper */}
        {(brakeLightsOn || playbackMode === "brake" || playbackMode === "reverse" || (showBeams && lightsOn)) && (
          <mesh position={[0, 0.012, tlZ - 0.75]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[2.25, 1.45]} />
            <meshBasicMaterial
              map={groundBeamTextures.brake}
              color={playbackMode === "reverse" ? "#E2F1FF" : "#FF1E2D"}
              transparent
              opacity={playbackMode === "reverse" ? 0.24 : brakeLightsOn || playbackMode === "brake" ? 0.36 : 0.14}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
        )}

        {/* Subtle corner turn/hazard amber indicators aligned to headlight/taillight edges */}
        {[
          [-halfX * 1.12, hlY, hlZ - 0.02],
          [halfX * 1.12, hlY, hlZ - 0.02],
          [-halfX * 1.05, tlY, tlZ + 0.02],
          [halfX * 1.05, tlY, tlZ + 0.02],
        ].map((pos, idx) => (
          <mesh
            key={idx}
            ref={(el) => {
              indMeshRefs.current[idx] = el;
            }}
            position={[pos[0], pos[1], pos[2]]}
            visible={false}
          >
            <sphereGeometry args={[0.042, 8, 8]} />
            <meshBasicMaterial color="#F59E0B" transparent opacity={0.92} depthWrite={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
