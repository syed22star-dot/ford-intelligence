import type { PerformanceClass } from "./vehicleCameraProfiles";

export type VehiclePlaybackMode =
  | "engine_off"
  | "idle"
  | "turntable"
  | "slow_cruise"
  | "accelerate"
  | "drive_circuit"
  | "drift_demo"
  | "commercial_showcase"
  | "brake"
  | "reverse"
  | "paused";

export interface VehicleMotionTelemetry {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speedMs: number;
  rpmRatio: number; // 0 (off) -> 0.18 (idle) -> 1.0 (redline)
  steerRad: number;
  wheelAngleRad: number;
  braking: boolean;
  reversing: boolean;
  drifting: boolean;
  driftSlipRad: number;
  indicatorLeft: boolean;
  indicatorRight: boolean;
  exhaustPulse: number; // 0..1
  circuitCompleted: boolean;
}

export function createInitialTelemetry(): VehicleMotionTelemetry {
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    speedMs: 0,
    rpmRatio: 0.18,
    steerRad: 0,
    wheelAngleRad: 0,
    braking: false,
    reversing: false,
    drifting: false,
    driftSlipRad: 0,
    indicatorLeft: false,
    indicatorRight: false,
    exhaustPulse: 0,
    circuitCompleted: false,
  };
}

export interface MotionInputState {
  mode: VehiclePlaybackMode;
  modeElapsedSec: number;
  manualSteerRad: number; // -0.45..+0.45 user steer override
  wheelRadiusM: number;
  wheelRotationCapable: boolean;
  frontSteerCapable: boolean;
  performanceClass: PerformanceClass;
  engineRunning: boolean;
  revBoost: number; // 0..1 momentary rev/exhaust pulse
  hazardLights: boolean;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Pure per-frame vehicle kinematics & showroom circuit/drift integrator.
 * Keeps `Static Scan` models stationary/turntable-only and scales dynamic maneuvers honestly by vehicle class.
 */
export function stepVehicleMotion(
  state: VehicleMotionTelemetry,
  input: MotionInputState,
  dt: number
): VehicleMotionTelemetry {
  const safeDt = Math.min(0.05, Math.max(0.0005, dt));
  const blend = 1 - Math.exp(-safeDt * 7.5);
  const wheelR = Math.max(0.24, input.wheelRadiusM || 0.33);

  const canSpinWheels = input.wheelRotationCapable && input.performanceClass !== "static_scan";
  const canDrift =
    canSpinWheels &&
    (input.performanceClass === "performance" || input.performanceClass === "suv_saloon");

  let targetX = state.x;
  let targetZ = state.z;
  let targetYaw = state.yaw;
  let targetPitch = 0;
  let targetRoll = 0;
  let targetSpeed = 0;
  let targetRpm = input.engineRunning ? 0.19 : 0.0;
  let targetSteer = input.frontSteerCapable ? clamp(input.manualSteerRad, -0.42, 0.42) : 0;
  let targetSlip = 0;
  let braking = false;
  let reversing = false;
  let drifting = false;
  let indicatorLeft = input.hazardLights;
  let indicatorRight = input.hazardLights;
  let circuitCompleted = false;
  let exhaustPulse = input.revBoost;

  const t = input.modeElapsedSec;

  if (input.mode === "engine_off") {
    targetX = lerp(state.x, 0, blend * 0.8);
    targetZ = lerp(state.z, 0, blend * 0.8);
    targetYaw = lerp(state.yaw, 0, blend * 0.8);
    targetRpm = 0;
    targetSpeed = 0;
  } else if (input.mode === "paused") {
    return state;
  } else if (input.mode === "idle") {
    targetX = lerp(state.x, 0, blend);
    targetZ = lerp(state.z, 0, blend);
    targetYaw = lerp(state.yaw, 0, blend);
    targetSpeed = 0;
    targetRpm = input.engineRunning ? 0.21 + input.revBoost * 0.68 : 0.0;
    if (Math.hypot(state.x, state.z) > 0.04 || Math.abs(state.speedMs) > 0.2) {
      braking = true;
    }
  } else if (input.mode === "turntable") {
    targetX = lerp(state.x, 0, blend);
    targetZ = lerp(state.z, 0, blend);
    targetYaw = state.yaw + safeDt * 0.34;
    targetSpeed = 0;
    targetRpm = input.engineRunning ? 0.16 : 0;
  } else if (input.mode === "brake") {
    // Decelerate smoothly without teleporting or drifting, keeping brake lamps illuminated
    braking = true;
    const prevSpd = Math.abs(state.speedMs);
    targetSpeed = Math.max(0, prevSpd - 8.5 * safeDt) * Math.sign(state.speedMs || 1);
    if (Math.abs(targetSpeed) < 0.08) targetSpeed = 0;
    const avgSpd = 0.5 * (state.speedMs + targetSpeed);
    const courseYaw = state.yaw + state.driftSlipRad * 0.25;
    targetX = clamp(state.x + Math.sin(courseYaw) * avgSpd * safeDt, -5.8, 5.8);
    targetZ = clamp(state.z + Math.cos(courseYaw) * avgSpd * safeDt, -5.8, 5.8);
    targetPitch = Math.abs(state.speedMs) > 0.25 ? -0.018 : -0.005; // visible forward dive under braking
    targetRpm = Math.max(0.16, state.rpmRatio * (1 - safeDt * 3.8));
    targetSlip = 0;
  } else if (!canSpinWheels) {
    // Static photogrammetry scan vehicles execute a graceful presentation circuit returning to turntable origin
    // while keeping baked wheels strictly stationary (honest mechanical disclosure).
    if (input.mode === "drive_circuit") {
      const dur = 7.6;
      const p = Math.min(1, t / dur);
      if (p >= 1) {
        targetX = lerp(state.x, 0, blend);
        targetZ = lerp(state.z, 0, blend);
        targetYaw = lerp(state.yaw, 0, blend);
        targetSpeed = 0;
        targetRpm = 0.20;
        braking = false;
        circuitCompleted = true;
      } else {
        const R = 2.45;
        const eased = 0.5 - 0.5 * Math.cos(p * Math.PI);
        const theta = eased * Math.PI * 2;
        targetX = R * (1 - Math.cos(theta));
        targetZ = R * Math.sin(theta);
        targetYaw = normalizeAngle(-theta);
        targetSpeed = Math.sin(p * Math.PI) * 3.1;
        braking = p > 0.72 && p < 0.99;
        targetRoll = braking ? -0.006 : 0.015 * Math.sin(p * Math.PI);
        targetRpm = braking ? 0.22 : 0.38;
      }
      targetSteer = 0;
    } else {
      targetX = lerp(state.x, 0, blend);
      targetZ = lerp(state.z, 0, blend);
      targetYaw = input.mode === "slow_cruise" ? state.yaw + safeDt * 0.22 : lerp(state.yaw, 0, blend);
      targetRpm = input.engineRunning ? 0.18 + input.revBoost * 0.55 : 0;
      targetSpeed = 0;
      targetSteer = 0;
    }
  } else if (input.mode === "slow_cruise") {
    const ph = t * 1.15;
    targetZ = Math.sin(ph) * 0.58;
    targetSpeed = Math.cos(ph) * 0.67;
    targetX = lerp(state.x, 0, blend);
    targetYaw = lerp(state.yaw, 0, blend);
    braking = targetSpeed < 0.12 && targetSpeed > -0.12;
    targetRpm = 0.32 + Math.abs(targetSpeed) * 0.22;
  } else if (input.mode === "accelerate") {
    // Straight brisk arena roll forward then hold speed or loop gently back
    const seg = t % 5.0;
    if (seg < 2.2) {
      targetSpeed = lerp(state.speedMs, 3.6, safeDt * 3.5);
      targetZ = clamp(state.z + targetSpeed * safeDt, -4.6, 4.6);
      targetPitch = 0.015; // rear squat under launch acceleration
      targetRpm = clamp(0.45 + seg * 0.24, 0.35, 0.94);
      exhaustPulse = Math.max(exhaustPulse, seg > 0.3 ? 0.55 : 0.2);
    } else if (seg < 3.4) {
      // Smooth braking deceleration before returning
      braking = true;
      targetSpeed = lerp(state.speedMs, 0, safeDt * 4.2);
      targetZ = clamp(state.z + targetSpeed * safeDt, -4.6, 4.6);
      targetPitch = -0.016;
      targetRpm = 0.26;
    } else {
      // Gentle return back to showroom origin
      const returnT = (seg - 3.4) / 1.6;
      targetZ = lerp(state.z, 0, Math.min(1, returnT * 0.25 + safeDt * 2.6));
      targetSpeed = -1.8;
      reversing = true;
      targetRpm = 0.28;
    }
    targetX = lerp(state.x, 0, blend);
    targetYaw = lerp(state.yaw, 0, blend);
  } else if (input.mode === "reverse") {
    const cycle = t % 4.6;
    if (cycle < 2.1) {
      reversing = true;
      targetSpeed = -1.65;
      targetZ = lerp(0, -2.25, Math.min(1, cycle / 2.1));
      targetRpm = 0.32;
      targetPitch = -0.008;
      if (Math.abs(input.manualSteerRad) < 0.02) {
        targetSteer = 0.18;
      }
      indicatorRight = true;
    } else if (cycle < 2.9) {
      braking = true;
      reversing = true;
      targetSpeed = lerp(state.speedMs, 0, safeDt * 5);
      targetZ = state.z;
      targetRpm = 0.21;
    } else {
      targetSpeed = 1.65;
      targetZ = lerp(state.z, 0, Math.min(1, (cycle - 2.9) / 1.7 * 0.35 + safeDt * 2.5));
      targetRpm = 0.30;
    }
    targetX = lerp(state.x, Math.sin(targetZ * 0.28) * 0.35, blend);
    targetYaw = lerp(state.yaw, -targetZ * 0.08, blend);
  } else if (input.mode === "drive_circuit") {
    // Smooth architectural figure/loop showcase circuit (7.6s complete lap returning smoothly & stopping at (0,0,0))
    const dur = 7.6;
    const p = Math.min(1, t / dur);
    if (p >= 1) {
      targetX = lerp(state.x, 0, blend);
      targetZ = lerp(state.z, 0, blend);
      targetYaw = lerp(state.yaw, 0, blend);
      targetSpeed = 0;
      targetRpm = 0.20;
      braking = false;
      circuitCompleted = true;
    } else {
      // Smooth closed figure loop tangent to Z at p=0 & p=1:
      // Circle offset at (+R, 0) traversed counter-clockwise so at p=0 car starts at (0,0) heading +Z!
      const R = input.performanceClass === "mpv_van" ? 2.85 : 3.25;
      const eased = 0.5 - 0.5 * Math.cos(p * Math.PI); // 0..1 smooth accel -> cruise -> decel
      const theta = eased * Math.PI * 2;
      targetX = R * (1 - Math.cos(theta));
      targetZ = R * Math.sin(theta);
      // Center of loop is (+R, 0); shift center slightly left by offsetting X so stage stays balanced:
      // Wait: if center is (-R/2, 0)? Keep center at (+R*0.5, 0) or just offset X = (1-cos(theta))*R - 0 -> keep starting/ending at exact (0,0,0)!
      // Even better: figure-arc starting at (0,0,0) heading +Z, sweeping right to (+2R, 0), curving around back to (0,0,0) facing +Z!
      const rawDx = R * Math.sin(theta);
      const rawDz = R * Math.cos(theta);
      targetYaw = normalizeAngle(-theta);
      targetSpeed = Math.sin(p * Math.PI) * (input.performanceClass === "mpv_van" ? 3.2 : 4.6);
      const isSlowing = p > 0.72 && p < 0.99;
      braking = isSlowing;
      targetSteer = input.frontSteerCapable ? clamp(-0.28 + input.manualSteerRad * 0.5, -0.44, 0.44) : 0;
      targetRoll = braking ? -0.008 : 0.022 * Math.sin(p * Math.PI); // subtle body roll into right/left curve
      targetPitch = p < 0.2 ? 0.012 : isSlowing ? -0.015 : 0;
      targetRpm = braking ? 0.25 : 0.34 + (targetSpeed / 5.0) * 0.45;
      if (rawDx > 0.2 || rawDz !== 0) {
        // left turn throughout counter-clockwise loop
        indicatorLeft = p < 0.7;
      }
    }
  } else if (input.mode === "drift_demo") {
    if (!canDrift) {
      // Believable, composed low-speed arrival/braking sweep for vans/MPVs instead of cartoonish drift
      const dur = 6.2;
      const p = Math.min(1, t / dur);
      if (p >= 1) {
        targetX = lerp(state.x, 0, blend);
        targetZ = lerp(state.z, 0, blend);
        targetYaw = lerp(state.yaw, 0, blend);
        targetSpeed = 0;
        targetRpm = 0.20;
        circuitCompleted = true;
      } else {
        const R = 2.6;
        const eased = 0.5 - 0.5 * Math.cos(p * Math.PI);
        const theta = eased * Math.PI * 2;
        targetX = R * (1 - Math.cos(theta));
        targetZ = R * Math.sin(theta);
        targetYaw = normalizeAngle(-theta);
        targetSpeed = Math.sin(p * Math.PI) * 2.8;
        braking = p > 0.72;
        targetSteer = input.frontSteerCapable ? -0.22 : 0;
        targetRpm = braking ? 0.24 : 0.42;
      }
    } else {
      // Genuine controlled performance drift sequence (7.2s):
      // Launch -> Initiate wide tail-out arc w/ counter-steer & tire smoke -> Transition -> Smooth brake & settle at origin
      const dur = 7.2;
      const p = Math.min(1, t / dur);
      if (p >= 1) {
        targetX = lerp(state.x, 0, blend);
        targetZ = lerp(state.z, 0, blend);
        targetYaw = lerp(state.yaw, 0, blend);
        targetSpeed = 0;
        targetRpm = 0.21;
        circuitCompleted = true;
      } else {
        const R = 3.35;
        const eased = 0.5 - 0.5 * Math.cos(p * Math.PI);
        const theta = eased * Math.PI * 2;
        targetX = R * (1 - Math.cos(theta));
        targetZ = R * Math.sin(theta);
        const driftEnv = Math.sin(Math.max(0, Math.min(1, (p - 0.14) / 0.62)) * Math.PI);
        drifting = driftEnv > 0.24;
        const slipSign = -1; // turning left (-theta), tail steps out rightward (+Yaw nose inwards!)
        targetSlip = slipSign * -0.46 * driftEnv; // yaw swings ~26 deg inward into apex!
        targetYaw = normalizeAngle(-theta + targetSlip);
        targetSpeed = Math.sin(p * Math.PI) * 5.6;
        braking = p > 0.78;
        // Front wheels visibly COUNTER-STEER opposite to drift nose!
        targetSteer = input.frontSteerCapable
          ? drifting
            ? clamp(0.36 * driftEnv + input.manualSteerRad * 0.4, -0.46, 0.46)
            : -0.20
          : 0;
        targetRoll = -0.036 * driftEnv;
        targetPitch = p < 0.18 ? 0.018 : braking ? -0.022 : 0.008;
        targetRpm = braking ? 0.30 : clamp(0.55 + driftEnv * 0.42, 0.35, 0.98);
        exhaustPulse = Math.max(exhaustPulse, driftEnv > 0.78 ? 0.72 : 0);
      }
    }
  } else if (input.mode === "commercial_showcase") {
    // Synchronized 18.5s 6-scene homepage showcase:
    // 0.00..0.24: Ignition & interior window threshold entry (stationary)
    // 0.24..0.50: Interior cinematography w/ gentle steering articulation (stationary)
    // 0.50..0.86: Exterior profile transition, arena launch, controlled drift + smoke, downshift exhaust & braking deceleration
    // 0.86..1.00: Settled turntable return & hero sweep
    const dur = 18.5;
    const p = clamp(t / dur, 0, 1);
    if (p < 0.24) {
      targetX = 0;
      targetZ = 0;
      targetYaw = 0;
      targetSpeed = 0;
      targetSteer = input.frontSteerCapable ? (p < 0.12 ? 0.08 : lerp(0.08, 0, (p - 0.12) / 0.12)) : 0;
      targetRpm = p < 0.05 ? lerp(0.0, 0.54, p / 0.05) : lerp(0.54, 0.22, (p - 0.05) / 0.19);
      exhaustPulse = Math.max(exhaustPulse, p > 0.03 && p < 0.08 ? 0.35 : 0);
    } else if (p < 0.50) {
      // Interior showcase: stationary chassis, subtle realistic left/right steering-wheel turn & mild pedal blip
      const ip = (p - 0.24) / 0.26;
      targetX = 0;
      targetZ = 0;
      targetYaw = 0;
      targetSpeed = 0;
      targetSteer = input.frontSteerCapable ? Math.sin(ip * Math.PI * 2) * 0.22 : 0;
      targetRpm = 0.22 + 0.18 * Math.max(0, Math.sin((ip - 0.15) * Math.PI));
    } else if (p < 0.86) {
      const lp = (p - 0.50) / 0.36; // 0..1 exterior launch -> wide drift arena -> braking back onto podium
      const R = 4.25;
      const eased = 0.5 - 0.5 * Math.cos(lp * Math.PI);
      const theta = eased * Math.PI * 2;
      targetX = R * (1 - Math.cos(theta));
      targetZ = R * Math.sin(theta);
      const driftEnv = Math.sin(clamp((lp - 0.26) / 0.48, 0, 1) * Math.PI);
      drifting = driftEnv > 0.25;
      targetSlip = -0.45 * driftEnv;
      targetYaw = normalizeAngle(-theta + targetSlip);
      targetSpeed = Math.sin(lp * Math.PI) * 6.3;
      braking = lp > 0.72;
      targetSteer = input.frontSteerCapable
        ? drifting
          ? clamp(0.38 * driftEnv, -0.46, 0.46)
          : lp < 0.22
          ? lerp(0, -0.18, lp / 0.22)
          : 0
        : 0;
      targetRoll = -0.038 * driftEnv;
      targetPitch = lp < 0.18 ? 0.018 : braking ? -0.025 : 0.008;
      targetRpm = braking ? 0.32 : clamp(0.40 + Math.sin(lp * Math.PI) * 0.56, 0.28, 0.96);
      exhaustPulse = Math.max(exhaustPulse, lp > 0.66 && lp < 0.88 ? 0.86 : 0);
    } else {
      targetX = lerp(state.x, 0, blend * 1.6);
      targetZ = lerp(state.z, 0, blend * 1.6);
      targetYaw = lerp(state.yaw, 0, blend * 1.6);
      targetSpeed = 0;
      targetSteer = 0;
      targetRpm = 0.20;
      exhaustPulse = Math.max(exhaustPulse, p < 0.91 ? 0.42 : 0);
      braking = p < 0.88;
      circuitCompleted = p >= 0.99;
    }
  }

  // Wheel rotation scales strictly with ground travel + rear wheelspin bonus during drift
  const travelSpeed = targetSpeed;
  const spinBonus = drifting ? 1.55 : 1.0;
  const nextWheelAngle = canSpinWheels
    ? state.wheelAngleRad + (travelSpeed * spinBonus * safeDt) / wheelR
    : 0;

  // Shortest-path yaw lerp helper
  const directTrack =
    input.mode === "drive_circuit" ||
    input.mode === "drift_demo" ||
    input.mode === "commercial_showcase";
  const yawDelta = normalizeAngle(targetYaw - state.yaw);
  const nextYaw =
    input.mode === "turntable"
      ? targetYaw
      : normalizeAngle(state.yaw + yawDelta * (directTrack ? 1 : blend));

  return {
    x:
      directTrack || input.mode === "accelerate" || input.mode === "reverse" || input.mode === "brake"
        ? targetX
        : lerp(state.x, targetX, blend),
    y: 0,
    z:
      directTrack || input.mode === "accelerate" || input.mode === "reverse" || input.mode === "brake"
        ? targetZ
        : lerp(state.z, targetZ, blend),
    yaw: nextYaw,
    pitch: lerp(state.pitch, targetPitch, blend),
    roll: lerp(state.roll, targetRoll, blend),
    speedMs: input.mode === "brake" ? targetSpeed : lerp(state.speedMs, targetSpeed, blend),
    rpmRatio: lerp(state.rpmRatio, targetRpm, blend),
    steerRad: lerp(state.steerRad, targetSteer, blend),
    wheelAngleRad: nextWheelAngle,
    braking,
    reversing,
    drifting,
    driftSlipRad: lerp(state.driftSlipRad, targetSlip, blend),
    indicatorLeft,
    indicatorRight,
    exhaustPulse: lerp(state.exhaustPulse, exhaustPulse, blend),
    circuitCompleted,
  };
}
