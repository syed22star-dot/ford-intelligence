"use client";

import React, { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import {
  clampWorldCameraToShowroom,
  computeBoundedCameraGoal,
  isInteriorPreset,
  type CameraPresetKey,
  type VehicleCameraProfile,
} from "@/lib/vehicleCameraProfiles";
import type { VehicleMotionTelemetry } from "@/lib/vehicleMotion";

export function ShowroomCameraRig({
  profile,
  preset,
  resetSeq = 0,
  telemetryRef,
  trackingMotion = false,
  onUserInteract,
  onTourComplete,
  enableZoom = true,
  enablePan = false,
}: {
  profile: VehicleCameraProfile;
  preset: CameraPresetKey;
  resetSeq?: number;
  telemetryRef?: React.MutableRefObject<VehicleMotionTelemetry>;
  trackingMotion?: boolean;
  onUserInteract?: () => void;
  onTourComplete?: () => void;
  enableZoom?: boolean;
  enablePan?: boolean;
}) {
  const size = useThree((s) => s.size);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const transitionActiveRef = useRef(false);
  const lensDirtyRef = useRef(true);
  const goalPosRef = useRef(new THREE.Vector3(3.6, 1.5, 3.8));
  const goalTargetRef = useRef(new THREE.Vector3(0, 0.56, 0));
  const goalFovRef = useRef(40);
  const goalNearRef = useRef(0.08);
  const goalFarRef = useRef(120);
  const tourElapsedRef = useRef(0);
  const lastTrackedAnchorRef = useRef(new THREE.Vector3(0, 0, 0));

  const aspect = size.width / Math.max(1, size.height);
  const inInterior = isInteriorPreset(preset) && profile.interiorSupported;

  // Compute new goal without mutating R3F camera inside useEffect; lens/position apply safely in useFrame
  useEffect(() => {
    if (preset === "custom") {
      transitionActiveRef.current = false;
      return;
    }

    const t = telemetryRef?.current;
    const anchor: [number, number, number] = t ? [t.x, t.y, t.z] : [0, 0, 0];
    const yaw = t ? t.yaw : 0;

    if (preset === "cinema_tour") {
      tourElapsedRef.current = 0;
      transitionActiveRef.current = true;
      lensDirtyRef.current = true;
      return;
    }

    const goal = computeBoundedCameraGoal(profile, preset, aspect, anchor, yaw);
    goalPosRef.current.set(...goal.pos);
    goalTargetRef.current.set(...goal.target);
    goalFovRef.current = goal.fov;
    goalNearRef.current = goal.near;
    goalFarRef.current = goal.far;
    lensDirtyRef.current = true;
    transitionActiveRef.current = true;

    if (controlsRef.current) {
      controlsRef.current.minDistance = goal.minDistance;
      controlsRef.current.maxDistance = goal.maxDistance;
      controlsRef.current.maxPolarAngle = goal.maxPolarAngle;
    }
  }, [profile, preset, resetSeq, aspect, telemetryRef]);

  useFrame((state, rawDelta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    const cam = state.camera;
    const dt = Math.min(rawDelta, 0.05);
    const t = telemetryRef?.current;
    const persp = cam as THREE.PerspectiveCamera;

    if (lensDirtyRef.current && preset !== "cinema_tour") {
      lensDirtyRef.current = false;
      persp.near = goalNearRef.current;
      persp.far = goalFarRef.current;
      persp.fov = goalFovRef.current;
      persp.updateProjectionMatrix();
    }

    // Cinematic Exterior-to-Interior-to-Overhead Tour when selected
    if (preset === "cinema_tour") {
      state.invalidate();
      tourElapsedRef.current += dt;
      const elapsed = tourElapsedRef.current;
      const anchor: [number, number, number] = t ? [t.x, t.y, t.z] : [0, 0, 0];
      const yaw = t ? t.yaw : 0;

      let stepGoal = computeBoundedCameraGoal(profile, "hero", aspect, anchor, yaw);
      if (!profile.interiorSupported) {
        if (elapsed < 2.2) {
          stepGoal = computeBoundedCameraGoal(profile, "hero", aspect, anchor, yaw);
        } else if (elapsed < 4.6) {
          stepGoal = computeBoundedCameraGoal(profile, "grille", aspect, anchor, yaw);
        } else if (elapsed < 7.0) {
          stepGoal = computeBoundedCameraGoal(profile, "wheel", aspect, anchor, yaw);
        } else if (elapsed < 9.4) {
          stepGoal = computeBoundedCameraGoal(profile, "rear_34", aspect, anchor, yaw);
        } else if (elapsed < 11.6) {
          stepGoal = computeBoundedCameraGoal(profile, "top", aspect, anchor, yaw);
        } else {
          onTourComplete?.();
          return;
        }
      } else if (elapsed < 2.2) {
        stepGoal = computeBoundedCameraGoal(profile, "hero", aspect, anchor, yaw);
      } else if (elapsed < 4.5) {
        stepGoal = computeBoundedCameraGoal(profile, "cockpit", aspect, anchor, yaw);
      } else if (elapsed < 6.8) {
        stepGoal = computeBoundedCameraGoal(profile, "dashboard", aspect, anchor, yaw);
      } else if (elapsed < 8.8) {
        stepGoal = computeBoundedCameraGoal(profile, "cabin", aspect, anchor, yaw);
      } else if (elapsed < 11.2) {
        stepGoal = computeBoundedCameraGoal(profile, "top", aspect, anchor, yaw);
      } else {
        onTourComplete?.();
        return;
      }

      const alpha = 1 - Math.exp(-3.4 * dt);
      persp.near = THREE.MathUtils.lerp(persp.near, stepGoal.near, alpha);
      persp.fov = THREE.MathUtils.lerp(persp.fov, stepGoal.fov, alpha);
      persp.updateProjectionMatrix();

      cam.position.lerp(new THREE.Vector3(...stepGoal.pos), alpha);
      controls.target.lerp(new THREE.Vector3(...stepGoal.target), alpha);
      controls.maxPolarAngle = stepGoal.maxPolarAngle;
      controls.minDistance = stepGoal.minDistance;
      controls.update();
      return;
    }

    // Track moving vehicle delta cleanly so moving car stays framed in drive/drift circuits
    if (trackingMotion && t) {
      const dx = t.x - lastTrackedAnchorRef.current.x;
      const dz = t.z - lastTrackedAnchorRef.current.z;
      if (Math.abs(dx) > 1e-4 || Math.abs(dz) > 1e-4) {
        if (!transitionActiveRef.current) {
          controls.target.x += dx;
          controls.target.z += dz;
          cam.position.x += dx * 0.78;
          cam.position.z += dz * 0.78;
          const clamped = clampWorldCameraToShowroom(
            [cam.position.x, cam.position.y, cam.position.z],
            inInterior
          );
          cam.position.set(clamped[0], clamped[1], clamped[2]);
        } else {
          goalTargetRef.current.x += dx;
          goalTargetRef.current.z += dz;
          goalPosRef.current.x += dx * 0.82;
          goalPosRef.current.z += dz * 0.82;
        }
      }
      lastTrackedAnchorRef.current.set(t.x, t.y, t.z);
    } else if (t) {
      lastTrackedAnchorRef.current.set(t.x, t.y, t.z);
    }

    if (transitionActiveRef.current) {
      state.invalidate();
      const alpha = 1 - Math.exp(-6.2 * dt);
      cam.position.lerp(goalPosRef.current, alpha);
      controls.target.lerp(goalTargetRef.current, alpha);
      if (Math.abs(persp.fov - goalFovRef.current) > 0.05) {
        persp.fov = THREE.MathUtils.lerp(persp.fov, goalFovRef.current, alpha);
        persp.updateProjectionMatrix();
      }
      controls.update();
      if (
        cam.position.distanceTo(goalPosRef.current) < 0.025 &&
        controls.target.distanceTo(goalTargetRef.current) < 0.02
      ) {
        cam.position.copy(goalPosRef.current);
        controls.target.copy(goalTargetRef.current);
        transitionActiveRef.current = false;
      }
      return;
    }

    // Free manual orbit damping while clamping outside walls/floor (unless inside interior view)
    if (!inInterior) {
      const clamped = clampWorldCameraToShowroom(
        [cam.position.x, cam.position.y, cam.position.z],
        false
      );
      cam.position.set(clamped[0], clamped[1], clamped[2]);
    }
    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enablePan={enablePan}
      enableZoom={enableZoom}
      minDistance={inInterior ? 0.14 : 1.5}
      maxDistance={inInterior ? 2.2 : 10.2}
      minPolarAngle={0.06}
      maxPolarAngle={inInterior ? Math.PI * 0.68 : Math.PI * 0.486}
      onStart={() => {
        transitionActiveRef.current = false;
        onUserInteract?.();
      }}
    />
  );
}
