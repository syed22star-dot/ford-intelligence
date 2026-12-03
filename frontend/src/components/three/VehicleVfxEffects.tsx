"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { VehicleMotionTelemetry } from "@/lib/vehicleMotion";

interface SmokeParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  roll: number;
  rollSpeed: number;
}

interface CombustionParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  scale: number;
  roll: number;
}

const MAX_SMOKE = 56;
const MAX_SKIDS = 56;
const MAX_FLAMES = 28;

function createVolumetricSmokeTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 128, 128);
  const lobes = [
    [64, 64, 44, 0.42],
    [44, 54, 34, 0.34],
    [84, 56, 33, 0.32],
    [52, 78, 31, 0.30],
    [78, 76, 30, 0.28],
    [62, 40, 28, 0.26],
    [34, 68, 24, 0.22],
    [92, 70, 23, 0.20],
    [58, 92, 22, 0.16],
    [48, 42, 19, 0.18],
    [82, 42, 18, 0.18],
  ];
  for (const [cx, cy, r, a] of lobes) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.10, cx, cy, r);
    g.addColorStop(0, `rgba(248, 250, 252, ${a})`);
    g.addColorStop(0.42, `rgba(226, 232, 240, ${a * 0.68})`);
    g.addColorStop(0.80, `rgba(148, 163, 184, ${a * 0.22})`);
    g.addColorStop(1, "rgba(148, 163, 184, 0.0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createCombustionSpriteTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, 128, 128);
  const wisps = [
    [64, 66, 38, 0.80],
    [54, 50, 26, 0.52],
    [74, 52, 24, 0.48],
    [64, 86, 22, 0.60],
    [50, 74, 20, 0.38],
    [78, 72, 20, 0.36],
    [64, 34, 18, 0.28],
  ];
  for (const [cx, cy, r, a] of wisps) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${a})`);
    g.addColorStop(0.36, `rgba(255, 228, 188, ${a * 0.70})`);
    g.addColorStop(0.74, `rgba(251, 146, 60, ${a * 0.26})`);
    g.addColorStop(1, "rgba(234, 88, 12, 0.0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Physically-grounded, zero-cone GPU instanced VFX layer:
 * - Precision tailpipe multi-lobe additive combustion sprites + overrun floor flicker
 * - Dense multi-sprite drifting tire smoke clouds with outward eddy curl & linger
 * - Persistent twin rear tire rubber skid tracks aligned cleanly with wheel path
 */
export function VehicleVfxEffects({
  telemetryRef,
  halfTrackX = 0.72,
  rearAxleZ = -1.12,
  tailZ = -1.86,
  exhaustHalfX,
  exhaustY = 0.238,
  dualExhaust = true,
  exhaustAllowed = true,
  exhaustActive = false,
  smokeEnabled = true,
}: {
  telemetryRef: React.MutableRefObject<VehicleMotionTelemetry>;
  halfTrackX?: number;
  rearAxleZ?: number;
  tailZ?: number;
  exhaustHalfX?: number;
  exhaustY?: number;
  dualExhaust?: boolean;
  exhaustAllowed?: boolean;
  exhaustActive?: boolean;
  smokeEnabled?: boolean;
}) {
  const smokeMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const skidMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const flameMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const exhaustGlowRef = useRef<THREE.Mesh | null>(null);

  const smokeDirtyRef = useRef(true);
  const skidDirtyRef = useRef(true);
  const flameDirtyRef = useRef(true);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const rollQuat = useMemo(() => new THREE.Quaternion(), []);
  const zAxis = useMemo(() => new THREE.Vector3(0, 0, 1), []);
  const tmpColor = useMemo(() => new THREE.Color(), []);
  const coreBlue = useMemo(() => new THREE.Color("#BAE6FD"), []);
  const flameAmber = useMemo(() => new THREE.Color("#FB923C"), []);
  const emberDeep = useMemo(() => new THREE.Color("#9A3412"), []);

  const spawnAccumRef = useRef(0);
  const skidAccumRef = useRef(0);
  const flameAccumRef = useRef(0);
  const vfxPrewarmCountRef = useRef(0);

  const particlesRef = useRef<SmokeParticle[]>(
    Array.from({ length: MAX_SMOKE }, () => ({
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 99,
      maxAge: 1,
      scale: 0.1,
      roll: 0,
      rollSpeed: 0,
    }))
  );
  const smokeIdxRef = useRef(0);

  const flamesRef = useRef<CombustionParticle[]>(
    Array.from({ length: MAX_FLAMES }, () => ({
      x: 0,
      y: -50,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 99,
      maxAge: 0.16,
      scale: 0.08,
      roll: 0,
    }))
  );
  const flameIdxRef = useRef(0);

  const skidsRef = useRef<
    Array<{ x: number; z: number; yaw: number; age: number; maxAge: number }>
  >(
    Array.from({ length: MAX_SKIDS }, () => ({
      x: 0,
      z: 0,
      yaw: 0,
      age: 99,
      maxAge: 7.5,
    }))
  );
  const skidIdxRef = useRef(0);

  const smokeMat = useMemo(() => {
    const tex = createVolumetricSmokeTexture();
    return new THREE.MeshBasicMaterial({
      map: tex,
      color: "#E2E8F0",
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }, []);

  const flameMat = useMemo(() => {
    const tex = createCombustionSpriteTexture();
    return new THREE.MeshBasicMaterial({
      map: tex,
      color: "#FFFFFF",
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
  }, []);

  const skidMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#090E17",
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    []
  );

  const skidGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const exhaustGlowMat = useMemo(() => {
    const tex = createCombustionSpriteTexture();
    return new THREE.MeshBasicMaterial({
      map: tex,
      color: "#FB923C",
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
  }, []);

  useEffect(() => {
    return () => {
      smokeMat.map?.dispose();
      smokeMat.dispose();
      flameMat.map?.dispose();
      flameMat.dispose();
      exhaustGlowMat.map?.dispose();
      exhaustGlowMat.dispose();
      skidMat.dispose();
      skidGeo.dispose();
    };
  }, [smokeMat, flameMat, exhaustGlowMat, skidMat, skidGeo]);

  useFrame(({ camera, clock }, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const t = telemetryRef.current;
    const isPrewarmFrame = vfxPrewarmCountRef.current < 1;
    if (isPrewarmFrame) {
      vfxPrewarmCountRef.current += 1;
    }
    const sinY = Math.sin(t.yaw);
    const cosY = Math.cos(t.yaw);
    const toWorld = (lx: number, lz: number): [number, number] => [
      t.x + lx * cosY + lz * sinY,
      t.z - lx * sinY + lz * cosY,
    ];

    // 1. Dense Volumetric Drift Tire Smoke Clouds (zero work & zero buffer upload when idle)
    if (smokeMeshRef.current && smokeEnabled) {
      const mesh = smokeMeshRef.current;
      const slipEmission = t.drifting || (t.rpmRatio > 0.74 && Math.abs(t.speedMs) > 2.0);
      if (slipEmission) {
        spawnAccumRef.current += dt * (t.drifting ? 34 : 14);
        while (spawnAccumRef.current >= 1) {
          spawnAccumRef.current -= 1;
          smokeDirtyRef.current = true;
          for (const side of [-1, 1]) {
            const p = particlesRef.current[smokeIdxRef.current % MAX_SMOKE];
            smokeIdxRef.current += 1;
            const [wx, wz] = toWorld(side * halfTrackX, rearAxleZ - 0.10);
            const sideDirX = cosY * side * 0.32 - sinY * (0.55 + Math.random() * 0.55);
            const sideDirZ = -sinY * side * 0.32 - cosY * (0.55 + Math.random() * 0.55);
            p.x = wx + (Math.random() - 0.5) * 0.14;
            p.y = 0.08 + Math.random() * 0.08;
            p.z = wz + (Math.random() - 0.5) * 0.14;
            p.vx = sideDirX + (Math.random() - 0.5) * 0.48;
            p.vy = 0.32 + Math.random() * 0.38;
            p.vz = sideDirZ + (Math.random() - 0.5) * 0.48;
            p.age = 0;
            p.maxAge = 1.45 + Math.random() * 0.85;
            p.scale = 0.36 + Math.random() * 0.24;
            p.roll = Math.random() * Math.PI * 2;
            p.rollSpeed = (Math.random() - 0.5) * 1.6;
          }
        }
      }

      if (smokeDirtyRef.current) {
        let aliveCount = 0;
        for (let i = 0; i < MAX_SMOKE; i += 1) {
          const p = particlesRef.current[i];
          if (p.age >= p.maxAge) {
            dummy.position.set(0, -50, 0);
            dummy.scale.setScalar(0.001);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            continue;
          }
          aliveCount += 1;
          p.age += dt;
          p.x += p.vx * dt;
          p.y = Math.max(0.08, p.y + p.vy * dt);
          p.z += p.vz * dt;
          p.vx *= 1 - dt * 1.45;
          p.vz *= 1 - dt * 1.45;
          p.vy *= 1 - dt * 0.65;
          p.roll += p.rollSpeed * dt;

          const life = Math.min(1, p.age / p.maxAge);
          const envelope = Math.sin(Math.pow(life, 0.52) * Math.PI);
          const radius = p.scale * (0.75 + life * 2.55) * Math.max(0.06, envelope);
          dummy.position.set(p.x, p.y, p.z);
          rollQuat.setFromAxisAngle(zAxis, p.roll);
          dummy.quaternion.copy(camera.quaternion).multiply(rollQuat);
          dummy.scale.setScalar(Math.max(0.001, radius));
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = isPrewarmFrame || aliveCount > 0;
        if (!isPrewarmFrame && aliveCount === 0 && !slipEmission) {
          smokeDirtyRef.current = false;
        }
      }
    }

    // 2. Persistent Curved Tarmac Skid Ribbons
    if (skidMeshRef.current) {
      const skMesh = skidMeshRef.current;
      if (t.drifting) {
        skidAccumRef.current += dt * 28;
        while (skidAccumRef.current >= 1) {
          skidAccumRef.current -= 1;
          skidDirtyRef.current = true;
          for (const side of [-1, 1]) {
            const s = skidsRef.current[skidIdxRef.current % MAX_SKIDS];
            skidIdxRef.current += 1;
            const [wx, wz] = toWorld(side * halfTrackX, rearAxleZ);
            s.x = wx;
            s.z = wz;
            s.yaw = t.yaw - t.driftSlipRad * 0.45;
            s.age = 0;
            s.maxAge = 7.5;
          }
        }
      }

      if (skidDirtyRef.current) {
        let aliveSkids = 0;
        for (let i = 0; i < MAX_SKIDS; i += 1) {
          const s = skidsRef.current[i];
          if (s.age >= s.maxAge) {
            dummy.position.set(0, -50, 0);
            dummy.scale.setScalar(0.001);
            dummy.updateMatrix();
            skMesh.setMatrixAt(i, dummy.matrix);
            continue;
          }
          aliveSkids += 1;
          s.age += dt;
          const fade = Math.max(0.001, 1 - s.age / s.maxAge);
          dummy.position.set(s.x, 0.007, s.z);
          dummy.rotation.set(0, s.yaw, 0);
          dummy.scale.set(0.18, 1, 0.52 * fade);
          dummy.updateMatrix();
          skMesh.setMatrixAt(i, dummy.matrix);
        }
        skMesh.instanceMatrix.needsUpdate = true;
        skMesh.visible = isPrewarmFrame || aliveSkids > 0;
        if (!isPrewarmFrame && aliveSkids === 0 && !t.drifting) {
          skidDirtyRef.current = false;
        }
      }
    }

    // 3. Multi-Stage Exhaust Overrun Combustion Sprites anchored precisely at Tailpipes
    const activeIntensity = exhaustAllowed
      ? exhaustActive
        ? Math.max(t.exhaustPulse, 0.88)
        : t.exhaustPulse
      : 0;
    const isCombusting = exhaustAllowed && activeIntensity > 0.34;
    const pipeX = exhaustHalfX ?? Math.max(0.42, halfTrackX * 0.72);
    const pipeLocalXs = dualExhaust ? [-pipeX, pipeX] : [pipeX * 0.78];

    if (flameMeshRef.current) {
      const fMesh = flameMeshRef.current;
      if (isCombusting) {
        flameAccumRef.current += dt * 74 * activeIntensity;
        while (flameAccumRef.current >= 1) {
          flameAccumRef.current -= 1;
          flameDirtyRef.current = true;
          for (const px of pipeLocalXs) {
            const f = flamesRef.current[flameIdxRef.current % MAX_FLAMES];
            flameIdxRef.current += 1;
            const [wx, wz] = toWorld(px + (Math.random() - 0.5) * 0.015, tailZ - 0.02);
            const speedBack = 1.9 + Math.random() * 1.5;
            f.x = wx;
            f.y = exhaustY + (Math.random() - 0.5) * 0.022;
            f.z = wz;
            f.vx = -sinY * speedBack + (Math.random() - 0.5) * 0.34;
            f.vy = 0.05 + (Math.random() - 0.5) * 0.22;
            f.vz = -cosY * speedBack + (Math.random() - 0.5) * 0.34;
            f.age = 0;
            f.maxAge = 0.12 + Math.random() * 0.09;
            f.scale = 0.105 + Math.random() * 0.085;
            f.roll = Math.random() * Math.PI * 2;
          }
        }
      }

      if (flameDirtyRef.current) {
        let aliveFlames = 0;
        for (let i = 0; i < MAX_FLAMES; i += 1) {
          const f = flamesRef.current[i];
          if (f.age >= f.maxAge) {
            dummy.position.set(0, -50, 0);
            dummy.scale.setScalar(0.001);
            dummy.updateMatrix();
            fMesh.setMatrixAt(i, dummy.matrix);
            fMesh.setColorAt(i, emberDeep);
            continue;
          }
          aliveFlames += 1;
          f.age += dt;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          f.z += f.vz * dt;
          f.vx *= 1 - dt * 4.5;
          f.vz *= 1 - dt * 4.5;

          const life = Math.min(1, f.age / f.maxAge);
          if (life < 0.36) {
            tmpColor.copy(coreBlue).lerp(flameAmber, life / 0.36);
          } else {
            tmpColor.copy(flameAmber).lerp(emberDeep, (life - 0.36) / 0.64);
          }
          const popScale = f.scale * (1.0 - Math.pow(life, 1.35)) * (0.85 + 0.4 * (1 - life));
          dummy.position.set(f.x, f.y, f.z);
          rollQuat.setFromAxisAngle(zAxis, f.roll + life * 2.4);
          dummy.quaternion.copy(camera.quaternion).multiply(rollQuat);
          dummy.scale.setScalar(Math.max(0.001, popScale));
          dummy.updateMatrix();
          fMesh.setMatrixAt(i, dummy.matrix);
          fMesh.setColorAt(i, tmpColor);
        }
        fMesh.instanceMatrix.needsUpdate = true;
        if (fMesh.instanceColor) fMesh.instanceColor.needsUpdate = true;
        fMesh.visible = isPrewarmFrame || aliveFlames > 0;
        if (!isPrewarmFrame && aliveFlames === 0 && !isCombusting) {
          flameDirtyRef.current = false;
        }
      }
    }

    if (exhaustGlowRef.current) {
      if (isCombusting) {
        const flicker = (0.36 + Math.abs(Math.sin(clock.elapsedTime * 68)) * 0.42) * activeIntensity;
        const [gx, gz] = toWorld(0, tailZ - 0.38);
        exhaustGlowRef.current.visible = true;
        exhaustGlowRef.current.position.set(gx, 0.013, gz);
        exhaustGlowRef.current.rotation.set(-Math.PI / 2, 0, t.yaw);
        const mat = exhaustGlowRef.current.material;
        if (mat && !Array.isArray(mat) && "opacity" in mat) {
          (mat as THREE.MeshBasicMaterial).opacity = Math.min(0.62, flicker);
        }
      } else if (isPrewarmFrame) {
        exhaustGlowRef.current.visible = true;
        const mat = exhaustGlowRef.current.material;
        if (mat && !Array.isArray(mat) && "opacity" in mat) {
          (mat as THREE.MeshBasicMaterial).opacity = 0.0;
        }
      } else {
        exhaustGlowRef.current.visible = false;
      }
    }
  });

  return (
    <group>
      <instancedMesh ref={smokeMeshRef} args={[undefined, undefined, MAX_SMOKE]} visible={false} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <primitive object={smokeMat} attach="material" />
      </instancedMesh>

      <instancedMesh ref={skidMeshRef} args={[undefined, undefined, MAX_SKIDS]} visible={false} frustumCulled={false}>
        <primitive object={skidGeo} attach="geometry" />
        <primitive object={skidMat} attach="material" />
      </instancedMesh>

      <instancedMesh ref={flameMeshRef} args={[undefined, undefined, MAX_FLAMES]} visible={false} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
        <primitive object={flameMat} attach="material" />
      </instancedMesh>

      <mesh ref={exhaustGlowRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[dualExhaust ? 1.8 : 1.1, 1.35]} />
        <primitive object={exhaustGlowMat} attach="material" />
      </mesh>
    </group>
  );
}
