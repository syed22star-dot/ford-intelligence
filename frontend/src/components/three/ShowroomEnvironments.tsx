"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";

/**
 * Dynamically hides high ceiling/architrave geometry whenever camera elevation enters
 * overhead inspection territory (camera.position.y >= ceilingThresholdY) so overhead
 * vehicle views remain completely unobstructed across every room.
 */
function OverheadClearanceGroup({
  ceilingThresholdY = 3.8,
  children,
}: {
  ceilingThresholdY?: number;
  children: React.ReactNode;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  useFrame(({ camera }) => {
    if (!groupRef.current) return;
    groupRef.current.visible = camera.position.y < ceilingThresholdY;
  });
  return <group ref={groupRef}>{children}</group>;
}

export type ShowroomEnvironmentId = "carbon" | "gallery" | "architectural" | "outdoor";

export interface ShowroomEnvironmentMeta {
  id: ShowroomEnvironmentId;
  label: string;
  shortLabel: string;
  subtitle: string;
  bgHex: string;
  isLight: boolean;
  swatchHex: string;
}

export const SHOWROOM_ENVIRONMENTS: readonly ShowroomEnvironmentMeta[] = [
  {
    id: "carbon",
    label: "Carbon Atelier",
    shortLabel: "Carbon Atelier",
    subtitle: "Honed basalt studio · fluted slate light-slot colonnade · brushed obsidian plinth",
    bgHex: "#080D15",
    isLight: false,
    swatchHex: "#0F172A",
  },
  {
    id: "gallery",
    label: "White Gallery",
    shortLabel: "White Gallery",
    subtitle: "Daylight museum hall · travertine colonnade & frosted clerestory louvers",
    bgHex: "#DDE4EC",
    isLight: true,
    swatchHex: "#F1F5F9",
  },
  {
    id: "architectural",
    label: "Architectural Showroom",
    shortLabel: "Architectural",
    subtitle: "Glass curtain-wall flagship · warm bronze mullions · linear honed terrazzo deck",
    bgHex: "#0E1622",
    isLight: false,
    swatchHex: "#1E293B",
  },
  {
    id: "outdoor",
    label: "Outdoor Presentation",
    shortLabel: "Outdoor",
    subtitle: "Twilight travertine courtyard colonnade · flamed basalt pavers · amber dusk glow",
    bgHex: "#142033",
    isLight: false,
    swatchHex: "#334155",
  },
] as const;

interface RoomFloorMaps {
  map: THREE.CanvasTexture | null;
  roughnessMap: THREE.CanvasTexture | null;
  coveRingTex: THREE.CanvasTexture | null;
}

function createArchitecturalMaps(envId: ShowroomEnvironmentId): RoomFloorMaps {
  if (typeof document === "undefined") {
    return { map: null, roughnessMap: null, coveRingTex: null };
  }

  const palettes: Record<ShowroomEnvironmentId, { base: string; alt: string; seam: string; roughMin: number; roughMax: number }> = {
    carbon: { base: "#121A26", alt: "#0F1621", seam: "#070B12", roughMin: 68, roughMax: 122 },
    gallery: { base: "#DFE5EC", alt: "#D6DEE7", seam: "#BAC5D3", roughMin: 115, roughMax: 162 },
    architectural: { base: "#1C2634", alt: "#18212D", seam: "#6B563B", roughMin: 58, roughMax: 110 },
    outdoor: { base: "#1E2836", alt: "#232E3D", seam: "#101620", roughMin: 138, roughMax: 196 },
  };
  const pal = palettes[envId];

  const cMap = document.createElement("canvas");
  cMap.width = 256;
  cMap.height = 256;
  const ctx = cMap.getContext("2d");

  const cRough = document.createElement("canvas");
  cRough.width = 256;
  cRough.height = 256;
  const rctx = cRough.getContext("2d");

  if (ctx && rctx) {
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, 256, 256);
    rctx.fillStyle = `rgb(${pal.roughMin},${pal.roughMin},${pal.roughMin})`;
    rctx.fillRect(0, 0, 256, 256);

    // Architectural staggered stone/terrazzo grid tiles
    const rows = envId === "outdoor" ? 4 : 2;
    const cols = envId === "outdoor" ? 4 : 2;
    const tw = 256 / cols;
    const th = 256 / rows;
    for (let r = 0; r < rows; r += 1) {
      const xOff = envId === "outdoor" && r % 2 === 1 ? tw * 0.5 : 0;
      for (let c = -1; c <= cols; c += 1) {
        const tx = c * tw + xOff;
        const ty = r * th;
        ctx.fillStyle = (r + c) % 2 === 0 ? pal.base : pal.alt;
        ctx.fillRect(tx + 1, ty + 1, tw - 2, th - 2);
        const rv = (r + c) % 2 === 0 ? pal.roughMin : Math.round((pal.roughMin + pal.roughMax) * 0.5);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(tx + 1, ty + 1, tw - 2, th - 2);
      }
    }

    // Subtle aggregate & brushed surface grain (deterministic pseudo-random for zero flicker)
    let seed = 4219;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 900; i += 1) {
      const px = nextRand() * 256;
      const py = nextRand() * 256;
      const sz = 1 + nextRand() * 1.6;
      const bright = nextRand() > 0.5;
      ctx.fillStyle = bright ? "rgba(255,255,255,0.032)" : "rgba(0,0,0,0.045)";
      ctx.fillRect(px, py, sz, sz);
      const rg = Math.round(pal.roughMin + nextRand() * (pal.roughMax - pal.roughMin));
      rctx.fillStyle = `rgba(${rg},${rg},${rg},0.25)`;
      rctx.fillRect(px, py, sz * 1.4, sz * 1.4);
    }

    // Precision architectural expansion seams
    ctx.strokeStyle = pal.seam;
    ctx.lineWidth = envId === "architectural" ? 2 : 1.5;
    rctx.strokeStyle = `rgb(${pal.roughMax},${pal.roughMax},${pal.roughMax})`;
    rctx.lineWidth = 2;
    for (let r = 0; r <= rows; r += 1) {
      const y = r * th;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
      rctx.beginPath();
      rctx.moveTo(0, y);
      rctx.lineTo(256, y);
      rctx.stroke();
    }
    for (let c = 0; c <= cols; c += 1) {
      const x = c * tw;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
      rctx.beginPath();
      rctx.moveTo(x, 0);
      rctx.lineTo(x, 256);
      rctx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(cRough);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(9, 9);
  roughnessMap.anisotropy = 4;

  // Soft perimeter cove halo texture for sunken turntable podium
  const cRing = document.createElement("canvas");
  cRing.width = 256;
  cRing.height = 256;
  const r2 = cRing.getContext("2d");
  if (r2) {
    r2.clearRect(0, 0, 256, 256);
    const g = r2.createRadialGradient(128, 128, 86, 128, 128, 124);
    g.addColorStop(0, "rgba(255,255,255,0.0)");
    g.addColorStop(0.55, "rgba(226,232,240,0.45)");
    g.addColorStop(0.75, "rgba(186,230,253,0.18)");
    g.addColorStop(1, "rgba(255,255,255,0.0)");
    r2.fillStyle = g;
    r2.fillRect(0, 0, 256, 256);
  }
  const coveRingTex = new THREE.CanvasTexture(cRing);

  return { map, roughnessMap, coveRingTex };
}

function MovingStudioSweep({ active, isLight }: { active: boolean; isLight: boolean }) {
  const sweepRef = useRef<THREE.Mesh>(null);
  const timeRef = useRef(0);
  const prewarmRef = useRef(0);

  useFrame((_, rawDelta) => {
    if (!sweepRef.current) return;
    if (!active) {
      if (prewarmRef.current < 1) {
        prewarmRef.current += 1;
        sweepRef.current.visible = true;
      } else {
        sweepRef.current.visible = false;
      }
      return;
    }
    sweepRef.current.visible = true;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    timeRef.current += Math.min(rawDelta, 0.05);
    const t = timeRef.current * 0.45;
    sweepRef.current.position.x = Math.sin(t) * 4.5;
    sweepRef.current.rotation.y = Math.sin(t) * 0.14;
  });

  return (
    <mesh ref={sweepRef} position={[0, 6.2, 0.2]} rotation={[Math.PI / 2, 0, 0]} visible>
      <planeGeometry args={[1.65, 10.5]} />
      <meshBasicMaterial
        color={isLight ? "#FFFFFF" : "#E0F2FE"}
        transparent
        opacity={active ? (isLight ? 0.12 : 0.08) : 0.0}
        depthWrite={false}
      />
    </mesh>
  );
}

interface FloorSpec {
  floorColor: string;
  floorMetalness: number;
  floorRoughness: number;
  plinthColor: string;
  plinthMetalness: number;
  plinthRoughness: number;
  bezelColor: string;
  bezelMetalness: number;
  coveHex: string;
}

const FLOOR_SPECS: Record<ShowroomEnvironmentId, FloorSpec> = {
  carbon: {
    floorColor: "#B8C4D4",
    floorMetalness: 0.22,
    floorRoughness: 0.72,
    plinthColor: "#141D2A",
    plinthMetalness: 0.44,
    plinthRoughness: 0.34,
    bezelColor: "#64748B",
    bezelMetalness: 0.88,
    coveHex: "#7DD3FC",
  },
  gallery: {
    floorColor: "#FFFFFF",
    floorMetalness: 0.08,
    floorRoughness: 0.76,
    plinthColor: "#ECEFF4",
    plinthMetalness: 0.08,
    plinthRoughness: 0.44,
    bezelColor: "#94A3B8",
    bezelMetalness: 0.76,
    coveHex: "#E2E8F0",
  },
  architectural: {
    floorColor: "#CBD5E1",
    floorMetalness: 0.20,
    floorRoughness: 0.64,
    plinthColor: "#212B3A",
    plinthMetalness: 0.36,
    plinthRoughness: 0.30,
    bezelColor: "#A68255",
    bezelMetalness: 0.86,
    coveHex: "#FCD34D",
  },
  outdoor: {
    floorColor: "#C8D0DC",
    floorMetalness: 0.06,
    floorRoughness: 0.88,
    plinthColor: "#252F3E",
    plinthMetalness: 0.12,
    plinthRoughness: 0.68,
    bezelColor: "#64748B",
    bezelMetalness: 0.45,
    coveHex: "#FDBA74",
  },
};

const ROOM_MAPS_CACHE = new Map<ShowroomEnvironmentId, RoomFloorMaps>();

function getCachedArchitecturalMaps(envId: ShowroomEnvironmentId): RoomFloorMaps {
  const hit = ROOM_MAPS_CACHE.get(envId);
  if (hit) return hit;
  const built = createArchitecturalMaps(envId);
  ROOM_MAPS_CACHE.set(envId, built);
  return built;
}

function ShowroomFloorAndPlinth({ envId }: { envId: ShowroomEnvironmentId }) {
  const spec = FLOOR_SPECS[envId];
  const maps = useMemo(() => getCachedArchitecturalMaps(envId), [envId]);

  return (
    <group>
      {/* Textured wide driving arena & showroom floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.022, 0]} receiveShadow>
        <planeGeometry args={[52, 52]} />
        <meshStandardMaterial
          map={maps.map}
          roughnessMap={maps.roughnessMap}
          color={spec.floorColor}
          metalness={spec.floorMetalness}
          roughness={spec.floorRoughness}
          envMapIntensity={envId === "gallery" ? 0.55 : 0.92}
        />
      </mesh>

      {/* Recessed circular turntable center platform */}
      <mesh position={[0, -0.008, 0]} receiveShadow>
        <cylinderGeometry args={[3.42, 3.48, 0.014, 72]} />
        <meshStandardMaterial
          color={spec.plinthColor}
          metalness={spec.plinthMetalness}
          roughness={spec.plinthRoughness}
          envMapIntensity={1.15}
        />
      </mesh>

      {/* Outer machined metallic chamfer ring */}
      <mesh position={[0, -0.004, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[3.40, 3.55, 72]} />
        <meshStandardMaterial color={spec.bezelColor} metalness={spec.bezelMetalness} roughness={0.22} />
      </mesh>

      {/* Outer plinth perimeter bezel & recessed architectural floor border */}
      <mesh position={[0, -0.009, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.55, 3.74, 72]} />
        <meshStandardMaterial color="#0A0F18" metalness={0.25} roughness={0.68} />
      </mesh>

      {/* Soft perimeter LED cove ring aura around turntable */}
      <mesh position={[0, -0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[8.1, 8.1]} />
        <meshBasicMaterial
          map={maps.coveRingTex}
          color={spec.coveHex}
          transparent
          opacity={envId === "gallery" ? 0.25 : 0.42}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      {/* Secondary architectural arena outer track guide ring (for driving & drift sequences) */}
      <mesh position={[0, -0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[7.8, 7.86, 84]} />
        <meshStandardMaterial color={spec.bezelColor} metalness={0.5} roughness={0.45} transparent opacity={0.35} />
      </mesh>
    </group>
  );
}

function CarbonAtelierArchitecture() {
  const pillarXs = [-11.5, -7.6, -3.8, 0, 3.8, 7.6, 11.5];
  const sideZs = [-10.0, -5.0, 0, 5.0, 10.0];
  return (
    <group>
      {/* Distant matte slate acoustic back wall */}
      <mesh position={[0, 4.2, -13.2]}>
        <boxGeometry args={[30, 8.8, 0.4]} />
        <meshStandardMaterial color="#0B111B" roughness={0.86} metalness={0.14} />
      </mesh>
      {/* Fluted vertical pilasters with integrated recessed linear light slots */}
      {pillarXs.map((px) => (
        <group key={`cp-${px}`} position={[px, 4.2, -12.7]}>
          <mesh>
            <boxGeometry args={[1.05, 8.6, 0.65]} />
            <meshStandardMaterial color="#121A28" roughness={0.62} metalness={0.28} />
          </mesh>
          <mesh position={[0.62, 0, 0.15]}>
            <boxGeometry args={[0.045, 7.2, 0.04]} />
            <meshBasicMaterial color="#BAE6FD" toneMapped={false} />
          </mesh>
        </group>
      ))}

      {/* Side acoustic colonnade */}
      {[-13.8, 13.8].map((sx, sideIdx) => (
        <group key={`cs-${sx}`} position={[sx, 4.2, 0]}>
          <mesh>
            <boxGeometry args={[0.4, 8.8, 28]} />
            <meshStandardMaterial color="#0B111B" roughness={0.88} metalness={0.14} />
          </mesh>
          {sideZs.map((pz) => (
            <group key={`csp-${sideIdx}-${pz}`} position={[sideIdx === 0 ? 0.35 : -0.35, 0, pz]}>
              <mesh>
                <boxGeometry args={[0.45, 8.4, 0.85]} />
                <meshStandardMaterial color="#151E2E" roughness={0.58} metalness={0.32} />
              </mesh>
              <mesh position={[sideIdx === 0 ? 0.25 : -0.25, 0, 0]}>
                <boxGeometry args={[0.03, 6.8, 0.04]} />
                <meshBasicMaterial color="#94A3B8" />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      {/* High ceiling louver & linear softbox rigs (auto-hidden when Overhead cam rises) */}
      <OverheadClearanceGroup ceilingThresholdY={3.8}>
        <mesh position={[0, 8.1, -2]}>
          <boxGeometry args={[28, 0.28, 26]} />
          <meshStandardMaterial color="#070B12" roughness={0.92} />
        </mesh>
        {[-2.2, 2.2].map((lx) => (
          <mesh key={`clight-${lx}`} position={[lx, 7.82, 0]}>
            <boxGeometry args={[0.55, 0.14, 14.0]} />
            <meshBasicMaterial color="#F1F7FF" toneMapped={false} />
          </mesh>
        ))}
        {[-9.5, -4.5, 4.5, 9.5].map((bz) => (
          <mesh key={`cbeam-${bz}`} position={[0, 7.65, bz]}>
            <boxGeometry args={[27.2, 0.26, 0.28]} />
            <meshStandardMaterial color="#111926" metalness={0.7} roughness={0.38} />
          </mesh>
        ))}
      </OverheadClearanceGroup>
    </group>
  );
}

function WhiteGalleryArchitecture() {
  const pillarXs = [-11.2, -5.6, 0, 5.6, 11.2];
  return (
    <group>
      <mesh position={[0, 4.2, -13.2]}>
        <boxGeometry args={[30, 8.8, 0.4]} />
        <meshStandardMaterial color="#E6EBF1" roughness={0.85} />
      </mesh>
      {pillarXs.map((px) => (
        <group key={`gp-${px}`} position={[px, 4.2, -12.6]}>
          <mesh>
            <boxGeometry args={[1.15, 8.6, 0.75]} />
            <meshStandardMaterial color="#F1F5F9" roughness={0.72} />
          </mesh>
          <mesh position={[0, -4.05, 0.42]}>
            <boxGeometry args={[1.35, 0.35, 0.92]} />
            <meshStandardMaterial color="#CBD5E1" roughness={0.62} />
          </mesh>
        </group>
      ))}
      {/* Frosted glass gallery partition rail */}
      <mesh position={[0, 1.35, -11.9]}>
        <boxGeometry args={[22.4, 2.05, 0.06]} />
        <meshStandardMaterial color="#F8FAFC" transparent opacity={0.28} roughness={0.22} metalness={0.04} />
      </mesh>
      <mesh position={[0, 2.38, -11.9]}>
        <boxGeometry args={[22.4, 0.055, 0.11]} />
        <meshStandardMaterial color="#D8E0E8" metalness={0.22} roughness={0.48} />
      </mesh>

      {[-13.8, 13.8].map((sx) => (
        <mesh key={`gw-${sx}`} position={[sx, 4.2, 0]}>
          <boxGeometry args={[0.4, 8.8, 28]} />
          <meshStandardMaterial color="#E2E8F0" roughness={0.84} />
        </mesh>
      ))}

      <OverheadClearanceGroup ceilingThresholdY={3.8}>
        <mesh position={[0, 8.1, -2]}>
          <boxGeometry args={[28, 0.28, 26]} />
          <meshStandardMaterial color="#F8FAFC" roughness={0.86} />
        </mesh>
        {[-3.4, 0, 3.4].map((rx) => (
          <mesh key={`gskylight-${rx}`} position={[rx, 7.86, 0]}>
            <boxGeometry args={[1.8, 0.1, 13.5]} />
            <meshBasicMaterial color="#FFFFFF" toneMapped={false} />
          </mesh>
        ))}
      </OverheadClearanceGroup>
    </group>
  );
}

function ArchitecturalFlagshipStage() {
  const mullions = [-12.0, -8.0, -4.0, 0, 4.0, 8.0, 12.0];
  return (
    <group>
      {/* Distant dark slate evening backing wall behind glass curtain facade */}
      <mesh position={[0, 4.4, -13.9]}>
        <boxGeometry args={[31, 9.2, 0.35]} />
        <meshStandardMaterial color="#0A121C" roughness={0.9} />
      </mesh>
      {/* Warm bronze gallery feature panel wall & upwashed soffit */}
      <mesh position={[0, 4.2, -12.8]}>
        <boxGeometry args={[27, 8.4, 0.18]} />
        <meshStandardMaterial color="#17202D" roughness={0.68} metalness={0.22} />
      </mesh>
      {/* Glass curtain facade in front of rear wall */}
      <mesh position={[0, 4.1, -12.3]}>
        <boxGeometry args={[27.2, 8.2, 0.05]} />
        <meshStandardMaterial color="#1E293B" transparent opacity={0.32} roughness={0.10} metalness={0.25} />
      </mesh>
      {/* Slender anodized bronze structural mullions */}
      {mullions.map((mx) => (
        <group key={`am-${mx}`} position={[mx, 4.1, -12.24]}>
          <mesh>
            <boxGeometry args={[0.16, 8.2, 0.28]} />
            <meshStandardMaterial color="#8A6C44" metalness={0.78} roughness={0.28} />
          </mesh>
          <mesh position={[0, -3.7, 0.32]}>
            <boxGeometry args={[0.24, 0.05, 0.24]} />
            <meshBasicMaterial color="#FDE68A" />
          </mesh>
        </group>
      ))}
      {[-13.8, 13.8].map((sx) => (
        <mesh key={`aw-${sx}`} position={[sx, 4.2, 0]}>
          <boxGeometry args={[0.4, 8.8, 28]} />
          <meshStandardMaterial color="#131C28" roughness={0.78} />
        </mesh>
      ))}

      <OverheadClearanceGroup ceilingThresholdY={3.8}>
        <mesh position={[0, 8.1, -2]}>
          <boxGeometry args={[28, 0.28, 26]} />
          <meshStandardMaterial color="#0E1520" roughness={0.86} />
        </mesh>
        {[-9.5, -5.0, -0.5, 4.0, 8.5].map((z) => (
          <mesh key={`atimber-${z}`} position={[0, 7.65, z]}>
            <boxGeometry args={[26.8, 0.24, 0.42]} />
            <meshStandardMaterial color="#4B382A" roughness={0.76} />
          </mesh>
        ))}
        {[-2.8, 2.8].map((lx) => (
          <mesh key={`alamp-${lx}`} position={[lx, 7.82, 0]}>
            <boxGeometry args={[0.45, 0.1, 13.0]} />
            <meshBasicMaterial color="#FEF3C7" toneMapped={false} />
          </mesh>
        ))}
      </OverheadClearanceGroup>
    </group>
  );
}

function OutdoorPresentationCourtyard() {
  const cols = [-11.5, -6.9, -2.3, 2.3, 6.9, 11.5];
  return (
    <group>
      {/* Distant twilight architectural travertine colonnade & horizon cornice */}
      <mesh position={[0, 6.9, -12.6]}>
        <boxGeometry args={[28.4, 0.72, 0.95]} />
        <meshStandardMaterial color="#3A424E" roughness={0.86} />
      </mesh>
      {cols.map((cx) => (
        <group key={`oc-${cx}`} position={[cx, 3.3, -12.6]}>
          <mesh>
            <boxGeometry args={[0.92, 6.6, 0.92]} />
            <meshStandardMaterial color="#333C48" roughness={0.88} />
          </mesh>
          <mesh position={[0, -3.05, 0]}>
            <boxGeometry args={[1.18, 0.5, 1.18]} />
            <meshStandardMaterial color="#475569" roughness={0.82} />
          </mesh>
          {/* Warm architectural courtyard bollard glow strip */}
          <mesh position={[0, -2.55, 0.52]}>
            <boxGeometry args={[0.55, 0.07, 0.04]} />
            <meshBasicMaterial color="#FDBA74" toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Distant dusk treeline / architectural horizon silhouette */}
      <mesh position={[0, 1.8, -22]}>
        <boxGeometry args={[60, 4.2, 1]} />
        <meshStandardMaterial color="#0F1929" roughness={0.98} />
      </mesh>
      {/* Soft warm sunset horizon sky strip */}
      <mesh position={[0, 8.5, -26]}>
        <planeGeometry args={[72, 14]} />
        <meshBasicMaterial color="#1F3452" />
      </mesh>
    </group>
  );
}

export function ShowroomEnvironmentStage({
  envId,
  shadowResolution = 256,
  envResolution = 32,
  compact = false,
  animateReflections = true,
  lightScale = 1.0,
}: {
  envId: ShowroomEnvironmentId;
  shadowResolution?: number;
  envResolution?: number;
  compact?: boolean;
  animateReflections?: boolean;
  reflectiveFloor?: boolean;
  mirrorPass?: boolean;
  lightScale?: number;
}) {
  const active = SHOWROOM_ENVIRONMENTS.find((e) => e.id === envId) ?? SHOWROOM_ENVIRONMENTS[0];
  const s = Math.max(0.05, lightScale);

  return (
    <>
      <color attach="background" args={[active.bgHex]} />
      <fog attach="fog" args={[active.bgHex, 20, 48]} />

      {/* Calibrated 3-Point Automotive Key/Fill/Rim Studio Lighting */}
      <ambientLight intensity={(active.isLight ? 0.52 : 0.36) * s} color={active.isLight ? "#FFFFFF" : "#D8E4F2"} />
      <hemisphereLight
        intensity={(active.isLight ? 0.65 : 0.42) * s}
        color={envId === "outdoor" ? "#FDBA74" : "#F8FAFC"}
        groundColor={active.isLight ? "#CBD5E1" : "#0B121D"}
      />

      <directionalLight
        position={[6.5, 9.5, 6.2]}
        intensity={(active.isLight ? 1.85 : 2.15) * s}
        color={envId === "outdoor" ? "#FFE4C4" : envId === "architectural" ? "#FEF3C7" : "#FFFFFF"}
        castShadow
        shadow-mapSize={[compact ? 256 : 384, compact ? 256 : 384]}
        shadow-camera-near={1}
        shadow-camera-far={26}
        shadow-camera-left={-7.5}
        shadow-camera-right={7.5}
        shadow-camera-top={7.5}
        shadow-camera-bottom={-7.5}
        shadow-bias={-0.0008}
        shadow-normalBias={0.045}
      />

      <directionalLight
        position={[-6.5, 4.2, -7.0]}
        intensity={(active.isLight ? 0.95 : 1.35) * s}
        color={envId === "outdoor" ? "#7DD3FC" : "#CBD5E1"}
      />

      <ShowroomFloorAndPlinth envId={envId} />

      {envId === "carbon" ? <CarbonAtelierArchitecture /> : null}
      {envId === "gallery" ? <WhiteGalleryArchitecture /> : null}
      {envId === "architectural" ? <ArchitecturalFlagshipStage /> : null}
      {envId === "outdoor" ? <OutdoorPresentationCourtyard /> : null}

      {/* Linear automotive softbox reflection rig (creates crisp hood & roofline clearcoat highlights) */}
      <Environment key={`env-${envId}-${envResolution}`} resolution={envResolution} frames={1}>
        {/* Dual longitudinal overhead softbox light rails */}
        <Lightformer
          form="rect"
          intensity={(envId === "gallery" ? 2.6 : 2.95) * s}
          position={[-1.45, 5.8, 0]}
          scale={[0.85, 11.5, 1]}
          rotation={[Math.PI / 2, 0, 0]}
          color={envId === "outdoor" ? "#FED7AA" : "#FFFFFF"}
        />
        <Lightformer
          form="rect"
          intensity={(envId === "gallery" ? 2.6 : 2.95) * s}
          position={[1.45, 5.8, 0]}
          scale={[0.85, 11.5, 1]}
          rotation={[Math.PI / 2, 0, 0]}
          color={envId === "outdoor" ? "#FED7AA" : "#FFFFFF"}
        />
        {/* Waist-line side sculpting strips for shoulder crease contrast */}
        <Lightformer
          form="rect"
          intensity={(envId === "architectural" ? 1.95 : 1.75) * s}
          position={[7.2, 1.45, 0.5]}
          scale={[10.5, 0.85, 1]}
          rotation={[0, -Math.PI / 2, 0]}
          color={envId === "architectural" ? "#FEF3C7" : "#F8FAFC"}
        />
        <Lightformer
          form="rect"
          intensity={1.65 * s}
          position={[-7.2, 1.45, 0.5]}
          scale={[10.5, 0.85, 1]}
          rotation={[0, Math.PI / 2, 0]}
          color={envId === "outdoor" ? "#7DD3FC" : "#DCE7F5"}
        />
        {/* Crisp rear horizon lightformer strip */}
        <Lightformer
          form="rect"
          intensity={(envId === "gallery" ? 1.15 : 1.05) * s}
          position={[0, 2.2, -9.0]}
          scale={[9.0, 1.1, 1]}
          color={envId === "outdoor" ? "#FDBA74" : "#E2E8F0"}
        />
      </Environment>

      <MovingStudioSweep active={animateReflections} isLight={active.isLight} />

      <ContactShadows
        key={`shadow-${envId}-${shadowResolution}`}
        frames={1}
        resolution={shadowResolution}
        position={[0, 0.001, 0]}
        opacity={active.isLight ? 0.45 : 0.68}
        scale={9.2}
        blur={active.isLight ? 1.75 : 1.32}
        far={3.4}
      />
    </>
  );
}
