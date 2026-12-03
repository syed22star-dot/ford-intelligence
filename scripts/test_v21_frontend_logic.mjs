import assert from "node:assert/strict";
import {
  VEHICLE_CAMERA_PROFILES,
  computeBoundedCameraGoal,
  getCabinClassification,
  getVehicleCameraProfile,
  isInteriorPreset,
} from "../frontend/src/lib/vehicleCameraProfiles.ts";
import { VEHICLE_AUDIO_PROFILES, getVehicleAudioProfile } from "../frontend/src/lib/vehicleAudioProfiles.ts";
import { VEHICLE_GLB_VERSIONS, getVersionedGlbUrl } from "../frontend/src/lib/vehicleAssetVersions.ts";
import { createInitialTelemetry, stepVehicleMotion } from "../frontend/src/lib/vehicleMotion.ts";
import {
  getDependentSpecOptions,
  precheckVehicleSpec,
  serializeSpecFingerprint,
} from "../frontend/src/lib/valuationState.ts";

console.log("Running Ford Intelligence v2.1 Logic & Kinematics Unit Tests...");

// 1. Verify all 23 camera & capability profiles exist cleanly
const cameraList = Object.values(VEHICLE_CAMERA_PROFILES);
assert.equal(cameraList.length, 23, "All 23 Ford vehicles must have camera profiles");

const exteriorOnly = cameraList.filter((p) => !p.interiorSupported).map((p) => p.model).sort();
assert.equal(
  exteriorOnly.length,
  21,
  "Ford Focus (sculpted CC BY cabin) and Ford Mustang (Representative S550 CC0 cockpit) enable interior views; 21 exterior-focused models expose Exterior Detail views"
);
assert.equal(exteriorOnly.includes("Focus"), false);
assert.equal(exteriorOnly.includes("Mustang"), false);
assert.equal(getCabinClassification(getVehicleCameraProfile("Focus")), "detailed_ccby");
assert.equal(getCabinClassification(getVehicleCameraProfile("Mustang")), "reconstructed_cc0");
assert.equal(getCabinClassification(getVehicleCameraProfile("Fiesta")), "exterior_only");

// Check interior & overhead framing bounds across all 23 vehicles
for (const prof of cameraList) {
  const topGoal = computeBoundedCameraGoal(prof, "top", 16 / 9);
  assert.ok(topGoal.pos[1] >= 4.8 && topGoal.pos[1] <= 6.2, `${prof.model} overhead Y clear below ceiling beams`);
  assert.ok(Math.abs(topGoal.pos[2]) > 0.1, `${prof.model} overhead Z avoids gimbal singularity`);

  const mobHero = computeBoundedCameraGoal(prof, "hero", 390 / 844);
  const deskHero = computeBoundedCameraGoal(prof, "hero", 16 / 9);
  assert.ok(
    Math.hypot(...mobHero.pos) > Math.hypot(...deskHero.pos),
    `${prof.model} mobile portrait aspect should pull back framing proportionally`
  );

  if (prof.interiorSupported) {
    assert.ok(prof.cabinViews !== null, `${prof.model} interior views populated`);
    const cock = computeBoundedCameraGoal(prof, "cockpit", 16 / 9);
    assert.ok(cock.isInterior && cock.near <= 0.03, `${prof.model} cockpit uses tight near plane without clipping`);
    assert.ok(cock.pos[1] < prof.height - 0.15, `${prof.model} driver eye clears headliner roof`);
  }
}
assert.equal(isInteriorPreset("cockpit"), true);
assert.equal(isInteriorPreset("top"), false);
assert.equal(getVehicleCameraProfile("Ka+").model, "Ka+");

// 2. Verify all 23 audio profiles & genuine acoustic differentiation
const audioList = Object.values(VEHICLE_AUDIO_PROFILES);
assert.equal(audioList.length, 23, "All 23 Ford models must have engine-family audio profiles");
const aMustang = getVehicleAudioProfile("Mustang");
const aFiesta = getVehicleAudioProfile("Fiesta");
const aFocus = getVehicleAudioProfile("Focus");
const aKuga = getVehicleAudioProfile("Kuga");
const aRanger = getVehicleAudioProfile("Ranger");
const aTransit = getVehicleAudioProfile("Transit Tourneo");
const aKa = getVehicleAudioProfile("KA");
assert.equal(aMustang.engineFamily, "coyote_v8");
assert.equal(aFiesta.engineFamily, "ecoboost_i3");
assert.equal(aFocus.engineFamily, "ecoboost_st_i4");
assert.equal(aKuga.engineFamily, "tdci_diesel");
assert.equal(aRanger.engineFamily, "duratorq_i5");
assert.equal(aTransit.engineFamily, "duratorq_van_diesel");
assert.equal(aFiesta.synthParams.overrunPops, false, "Ordinary Fiesta hatchback must NOT use aggressive exhaust overrun pops");
assert.equal(aKa.synthParams.overrunPops, false, "Economy city KA must NOT use aggressive exhaust overrun pops");
assert.equal(aKuga.synthParams.overrunPops, false, "Kuga diesel SUV must NOT use petrol exhaust overrun pops");
assert.equal(aRanger.synthParams.overrunPops, false, "Ranger pickup diesel must NOT use petrol exhaust overrun pops");
assert.equal(aTransit.synthParams.overrunPops, false, "Transit Tourneo van diesel must NOT use aggressive sports exhaust pops");
assert.equal(aMustang.synthParams.overrunPops, true, "Mustang V8 enables overrun pops");
assert.equal(aMustang.synthParams.doublePopSnap, true, "Mustang V8 uniquely uses double-snap exhaust crackle");
assert.ok(aMustang.synthParams.waveshaperDrive > aFiesta.synthParams.waveshaperDrive * 2.2);
assert.ok(aTransit.synthParams.dieselKnockGain > 0.6 && aTransit.synthParams.vanCoolingFanGain > 0.3);
assert.ok(aFiesta.synthParams.dieselKnockGain === 0 && aMustang.synthParams.dieselKnockGain === 0);
assert.ok(aTransit.maxRpm < aFocus.maxRpm - 2000 && aTransit.redlineHz < aFiesta.redlineHz - 60);
assert.ok(audioList.every((a) => a.sourceClassification === "illustrative_web_audio_synthesis"));

// Verify content-hash versioned GLB URLs for safe immutable caching
assert.equal(Object.keys(VEHICLE_GLB_VERSIONS).length, 23, "All 23 bundled GLBs must carry SHA-256 cache-busting versions");
assert.ok(/^\/assets\/vehicles\/ford-mustang\.glb\?v=[a-f0-9]{10}$/.test(getVersionedGlbUrl("ford-mustang")));
assert.ok(/^\/assets\/vehicles\/ford-ka-plus\.glb\?v=[a-f0-9]{10}$/.test(getVersionedGlbUrl("Ka+")));

// 3. Verify Motion Kinematics: Drive Circuit loop return, Brake never drifts, Drift smoke + MPV gating
let state = createInitialTelemetry();
for (let t = 0; t <= 8.0; t += 0.05) {
  state = stepVehicleMotion(
    state,
    {
      mode: "drive_circuit",
      modeElapsedSec: t,
      manualSteerRad: 0,
      wheelRadiusM: 0.36,
      wheelRotationCapable: true,
      frontSteerCapable: true,
      performanceClass: "performance",
      engineRunning: true,
      revBoost: 0,
      hazardLights: false,
    },
    0.05
  );
}
assert.ok(state.circuitCompleted, "Mustang drive circuit should mark completion cleanly");
assert.ok(Math.hypot(state.x, state.z) < 0.08, "Mustang drive circuit returns cleanly to showroom origin");
assert.ok(Math.abs(state.yaw) < 0.1, "Mustang drive circuit ends aligned at original yaw");
assert.ok(Math.abs(state.wheelAngleRad) > 10, "Drive circuit spun wheels realistically");

// Verify static-scan models (Edge / Galaxy) ALSO complete full driving circuit and return cleanly to origin without faking wheel spin
let staticState = createInitialTelemetry();
let maxStaticDist = 0;
for (let t = 0; t <= 8.0; t += 0.05) {
  staticState = stepVehicleMotion(
    staticState,
    {
      mode: "drive_circuit",
      modeElapsedSec: t,
      manualSteerRad: 0,
      wheelRadiusM: 0.37,
      wheelRotationCapable: false,
      frontSteerCapable: false,
      performanceClass: "suv",
      engineRunning: true,
      revBoost: 0,
      hazardLights: false,
    },
    0.05
  );
  maxStaticDist = Math.max(maxStaticDist, Math.hypot(staticState.x, staticState.z));
}
assert.ok(maxStaticDist > 1.8, "Static-scan Edge/Galaxy moves through showcase circuit");
assert.ok(staticState.circuitCompleted, "Static-scan drive circuit marks completion cleanly");
assert.ok(Math.hypot(staticState.x, staticState.z) < 0.08, "Static-scan drive circuit returns cleanly to origin");
assert.ok(Math.abs(staticState.yaw) < 0.1, "Static-scan drive circuit ends aligned at original yaw");
assert.equal(staticState.wheelAngleRad, 0, "Static-scan circuit never fakes wheel rotation");

// Drift vs Brake separation
let driftState = createInitialTelemetry();
let maxSlipObserved = 0;
let sawDriftTrue = false;
for (let t = 0; t <= 4.5; t += 0.05) {
  driftState = stepVehicleMotion(
    driftState,
    {
      mode: "drift_demo",
      modeElapsedSec: t,
      manualSteerRad: 0,
      wheelRadiusM: 0.36,
      wheelRotationCapable: true,
      frontSteerCapable: true,
      performanceClass: "performance",
      engineRunning: true,
      revBoost: 0,
      hazardLights: false,
    },
    0.05
  );
  maxSlipObserved = Math.max(maxSlipObserved, Math.abs(driftState.driftSlipRad));
  if (driftState.drifting) sawDriftTrue = true;
}
assert.ok(sawDriftTrue && maxSlipObserved > 0.2, "Mustang Drift Demo achieves controlled oversteer slip & smoke trigger");

// Pressing Brake decelerates cleanly without triggering drift!
let brakeState = driftState;
for (let b = 0; b < 30; b += 1) {
  brakeState = stepVehicleMotion(
    brakeState,
    {
      mode: "brake",
      modeElapsedSec: b * 0.05,
      manualSteerRad: 0,
      wheelRadiusM: 0.36,
      wheelRotationCapable: true,
      frontSteerCapable: true,
      performanceClass: "performance",
      engineRunning: true,
      revBoost: 0,
      hazardLights: false,
    },
    0.05
  );
  assert.equal(brakeState.braking, true, "Brake mode illuminates brake lamps continuously");
  assert.equal(brakeState.drifting, false, "Brake mode MUST NEVER initiate drift");
}
assert.ok(Math.abs(brakeState.speedMs) < 0.25, "Braking visibly decelerates moving car to near stop");

// MPV / Van chassis should gracefully NOT drift
let vanState = createInitialTelemetry();
for (let t = 0; t <= 4.5; t += 0.05) {
  vanState = stepVehicleMotion(
    vanState,
    {
      mode: "drift_demo",
      modeElapsedSec: t,
      manualSteerRad: 0,
      wheelRadiusM: 0.37,
      wheelRotationCapable: true,
      frontSteerCapable: true,
      performanceClass: "mpv_van",
      engineRunning: true,
      revBoost: 0,
      hazardLights: false,
    },
    0.05
  );
  assert.equal(vanState.drifting, false, "Commercial Transit/MPV uses sweep drive, never sports drift");
}

// 4. Verify Valuation State Machine Precheck & Fingerprinting (Edge & Ranger defects!)
const edgeProfile = {
  model: "Edge",
  observed_years: [2016, 2017, 2018, 2019],
  observed_combinations: [
    { year: 2018, fuelType: "Diesel", transmission: "Automatic", engineSize: 2.0, listings: 45, median_price: 22995, median_mileage: 21000, median_mpg: 47.9, median_tax: 145 },
  ],
  typical_spec: { model: "Edge", year: 2018, transmission: "Automatic", mileage: 21000, fuelType: "Diesel", tax: 145, mpg: 47.9, engineSize: 2.0, asking_price: 22995 },
};
const invalidEdgePetrol = precheckVehicleSpec(
  { model: "Edge", year: 2018, transmission: "Manual", mileage: 15000, fuelType: "Petrol", tax: 145, mpg: 55.4, engineSize: 1.0 },
  edgeProfile,
  null
);
assert.equal(invalidEdgePetrol.valid, false, "Edge 2018 Manual Petrol 1.0L MUST fail precheck");
assert.ok(invalidEdgePetrol.suggestedSpec?.fuelType === "Diesel", "Suggests real Diesel recovery spec");

const rangerProfile = {
  model: "Ranger",
  observed_years: [2013],
  observed_combinations: [
    { year: 2013, fuelType: "Diesel", transmission: "Manual", engineSize: 3.2, listings: 1, median_price: 14495, median_mileage: 88000, median_mpg: 28.3, median_tax: 240 },
  ],
  typical_spec: { model: "Ranger", year: 2013, transmission: "Manual", mileage: 88000, fuelType: "Diesel", tax: 240, mpg: 28.3, engineSize: 3.2, asking_price: 14495 },
};
const invalidRanger2012 = precheckVehicleSpec(
  { model: "Ranger", year: 2012, transmission: "Manual", mileage: 88000, fuelType: "Diesel", tax: 240, mpg: 28.3, engineSize: 3.2 },
  rangerProfile,
  null
);
assert.equal(invalidRanger2012.valid, false, "Ranger year 2012 outside 2013-only dataset MUST fail precheck");
assert.equal(invalidRanger2012.suggestedSpec?.year, 2013, "Recovery jumps to 2013 valid Ranger year");
const rangerOpts = getDependentSpecOptions(rangerProfile, rangerProfile.typical_spec, null);
assert.deepEqual(rangerOpts.years, [2013]);
assert.equal(rangerOpts.isComboObserved, true);
assert.notEqual(
  serializeSpecFingerprint(rangerProfile.typical_spec),
  serializeSpecFingerprint({ ...rangerProfile.typical_spec, year: 2012 })
);

// Verify cross-model mismatch guard (never apply Edge profile rules against Fiesta payload!)
const crossModelFiestaAgainstEdge = precheckVehicleSpec(
  { model: "Fiesta", year: 2018, transmission: "Manual", mileage: 7675, fuelType: "Petrol", tax: 145, mpg: 55.4, engineSize: 1.0 },
  edgeProfile,
  null
);
assert.equal(crossModelFiestaAgainstEdge.valid, true, "Cross-model stale profile must never reject Fiesta");

// Verify continuous commercial_showcase 18.5s sequence completes interior steering, drift & returns to origin cleanly
let commState = createInitialTelemetry();
let sawCommDrift = false;
let sawCommBrake = false;
let sawInteriorSteer = false;
for (let t = 0; t <= 18.6; t += 0.05) {
  commState = stepVehicleMotion(
    commState,
    {
      mode: "commercial_showcase",
      modeElapsedSec: t,
      manualSteerRad: 0,
      wheelRadiusM: 0.36,
      wheelRotationCapable: true,
      frontSteerCapable: true,
      performanceClass: "performance",
      engineRunning: true,
      revBoost: 0,
      hazardLights: false,
    },
    0.05
  );
  if (t > 4.6 && t < 9.2 && Math.abs(commState.steerRad) > 0.08) sawInteriorSteer = true;
  if (commState.drifting) sawCommDrift = true;
  if (commState.braking) sawCommBrake = true;
}
assert.ok(sawInteriorSteer, "Commercial showcase includes subtle steering articulation during Scene 3 interior cinematography");
assert.ok(sawCommDrift && sawCommBrake && commState.circuitCompleted, "Commercial showcase sequence drifts, brakes, and completes circuit");
assert.ok(Math.hypot(commState.x, commState.z) < 0.08, "Commercial showcase settles Mustang back onto showroom podium");

console.log("ALL v2.1 LOGIC UNIT TESTS PASSED SUCCESSFULLY!");
