import * as THREE from "three";

export type CameraPresetKey =
  | "hero"
  | "front"
  | "grille"
  | "rear"
  | "rear_34"
  | "side"
  | "top"
  | "low"
  | "wheel"
  | "headlight"
  | "exhaust"
  | "interior"
  | "cockpit"
  | "dashboard"
  | "cabin"
  | "cinema_tour"
  | "custom";

export type PerformanceClass = "performance" | "suv_saloon" | "mpv_van" | "static_scan";
export type CabinTier = "detailed_ccby" | "reconstructed_cc0" | "exterior_only";

export interface CabinCameraSpec {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  near: number;
}

export interface VehicleCameraProfile {
  model: string;
  slug: string;
  boundsMin: [number, number, number];
  boundsMax: [number, number, number];
  center: [number, number, number];
  width: number;
  height: number;
  length: number;
  interiorSupported: boolean;
  interiorUnavailableReason: string | null;
  performanceClass: PerformanceClass;
  driftCapable: boolean;
  steeringWheelPos: [number, number, number] | null;
  wheelFlPos: [number, number, number];
  headlightCenter: [number, number, number];
  taillightCenter: [number, number, number];
  lightHalfSpanX: number;
  cabinViews: {
    interior: CabinCameraSpec;
    cockpit: CabinCameraSpec;
    dashboard: CabinCameraSpec;
    cabin: CabinCameraSpec;
  } | null;
}

export interface ComputedCameraGoal {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  near: number;
  far: number;
  isInterior: boolean;
  maxPolarAngle: number;
  minDistance: number;
  maxDistance: number;
}

export const VEHICLE_CAMERA_PROFILES: Record<string, VehicleCameraProfile> = {
  "ford-fiesta": {
    "model": "Fiesta",
    "slug": "ford-fiesta",
    "boundsMin": [
      -0.969,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.969,
      1.384,
      1.95
    ],
    "center": [
      0.0,
      0.609,
      0.0
    ],
    "width": 1.938,
    "height": 1.384,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "performance",
    "driftCapable": true,
    "steeringWheelPos": [
      0.271,
      0.867,
      0.32
    ],
    "wheelFlPos": [
      -0.71,
      0.287,
      1.1
    ],
    "headlightCenter": [
      0.0,
      0.51,
      1.76
    ],
    "taillightCenter": [
      0.0,
      0.826,
      -1.877
    ],
    "lightHalfSpanX": 0.64,
    "cabinViews": null
  },
  "ford-focus": {
    "model": "Focus",
    "slug": "ford-focus",
    "boundsMin": [
      -0.886,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.886,
      1.349,
      1.95
    ],
    "center": [
      0.0,
      0.594,
      0.0
    ],
    "width": 1.772,
    "height": 1.349,
    "length": 3.9,
    "interiorSupported": true,
    "interiorUnavailableReason": null,
    "performanceClass": "performance",
    "driftCapable": true,
    "steeringWheelPos": null,
    "wheelFlPos": [
      -0.712,
      0.296,
      1.149
    ],
    "headlightCenter": [
      -0.02,
      0.631,
      1.757
    ],
    "taillightCenter": [
      -0.021,
      1.004,
      -1.534
    ],
    "lightHalfSpanX": 0.585,
    "cabinViews": {
      "interior": {
        "pos": [
          0.043,
          0.92,
          -0.17
        ],
        "target": [
          0.114,
          0.843,
          0.75
        ],
        "fov": 56,
        "near": 0.03
      },
      "cockpit": {
        "pos": [
          0.284,
          0.965,
          -0.25
        ],
        "target": [
          0.261,
          0.853,
          0.81
        ],
        "fov": 58,
        "near": 0.025
      },
      "dashboard": {
        "pos": [
          0.119,
          0.87,
          0.15
        ],
        "target": [
          0.165,
          0.843,
          0.69
        ],
        "fov": 48,
        "near": 0.025
      },
      "cabin": {
        "pos": [
          -0.136,
          0.94,
          -0.35
        ],
        "target": [
          0.071,
          0.82,
          0.67
        ],
        "fov": 58,
        "near": 0.03
      }
    }
  },
  "ford-kuga": {
    "model": "Kuga",
    "slug": "ford-kuga",
    "boundsMin": [
      -0.912,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.912,
      1.444,
      1.95
    ],
    "center": [
      0.0,
      0.635,
      0.0
    ],
    "width": 1.824,
    "height": 1.444,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "suv_saloon",
    "driftCapable": true,
    "steeringWheelPos": [
      0.258,
      0.889,
      0.273
    ],
    "wheelFlPos": [
      -0.677,
      0.29,
      1.109
    ],
    "headlightCenter": [
      0.0,
      0.542,
      1.769
    ],
    "taillightCenter": [
      0.0,
      0.84,
      -1.884
    ],
    "lightHalfSpanX": 0.602,
    "cabinViews": null
  },
  "ford-ecosport": {
    "model": "EcoSport",
    "slug": "ford-ecosport",
    "boundsMin": [
      -0.83,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.83,
      1.538,
      1.95
    ],
    "center": [
      0.0,
      0.677,
      0.0
    ],
    "width": 1.66,
    "height": 1.538,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Third-party CC BY exterior scan lacks modeled dashboard and seat cabin geometry.",
    "performanceClass": "suv_saloon",
    "driftCapable": true,
    "steeringWheelPos": null,
    "wheelFlPos": [
      -0.615,
      0.312,
      1.278
    ],
    "headlightCenter": [
      0.007,
      0.693,
      1.699
    ],
    "taillightCenter": [
      -0.014,
      1.024,
      -1.407
    ],
    "lightHalfSpanX": 0.548,
    "cabinViews": null
  },
  "ford-c-max": {
    "model": "C-MAX",
    "slug": "ford-c-max",
    "boundsMin": [
      -0.907,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.907,
      1.43,
      1.95
    ],
    "center": [
      0.0,
      0.629,
      0.0
    ],
    "width": 1.814,
    "height": 1.43,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Third-party CC BY model uses solid glazing without a modeled cockpit interior.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": null,
    "wheelFlPos": [
      -0.688,
      0.287,
      1.13
    ],
    "headlightCenter": [
      0.0,
      0.397,
      1.554
    ],
    "taillightCenter": [
      0.0,
      0.781,
      -1.694
    ],
    "lightHalfSpanX": 0.599,
    "cabinViews": null
  },
  "ford-ka-plus": {
    "model": "Ka+",
    "slug": "ford-ka-plus",
    "boundsMin": [
      -0.975,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.975,
      1.466,
      1.95
    ],
    "center": [
      0.0,
      0.645,
      0.0
    ],
    "width": 1.95,
    "height": 1.466,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "suv_saloon",
    "driftCapable": true,
    "steeringWheelPos": [
      0.272,
      0.912,
      0.35
    ],
    "wheelFlPos": [
      -0.715,
      0.281,
      1.12
    ],
    "headlightCenter": [
      0.0,
      0.524,
      1.758
    ],
    "taillightCenter": [
      0.0,
      0.954,
      -1.901
    ],
    "lightHalfSpanX": 0.643,
    "cabinViews": null
  },
  "ford-mondeo": {
    "model": "Mondeo",
    "slug": "ford-mondeo",
    "boundsMin": [
      -0.856,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.856,
      1.162,
      1.95
    ],
    "center": [
      0.0,
      0.511,
      0.0
    ],
    "width": 1.712,
    "height": 1.162,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "suv_saloon",
    "driftCapable": true,
    "steeringWheelPos": [
      0.242,
      0.744,
      0.214
    ],
    "wheelFlPos": [
      -0.633,
      0.258,
      1.109
    ],
    "headlightCenter": [
      0.0,
      0.396,
      1.776
    ],
    "taillightCenter": [
      0.0,
      0.698,
      -1.889
    ],
    "lightHalfSpanX": 0.565,
    "cabinViews": null
  },
  "ford-b-max": {
    "model": "B-MAX",
    "slug": "ford-b-max",
    "boundsMin": [
      -0.967,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.967,
      1.519,
      1.95
    ],
    "center": [
      0.0,
      0.668,
      0.0
    ],
    "width": 1.934,
    "height": 1.519,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": [
      0.272,
      0.908,
      0.36
    ],
    "wheelFlPos": [
      -0.711,
      0.284,
      1.108
    ],
    "headlightCenter": [
      0.0,
      0.507,
      1.761
    ],
    "taillightCenter": [
      0.0,
      0.846,
      -1.877
    ],
    "lightHalfSpanX": 0.638,
    "cabinViews": null
  },
  "ford-s-max": {
    "model": "S-MAX",
    "slug": "ford-s-max",
    "boundsMin": [
      -0.892,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.892,
      1.34,
      1.95
    ],
    "center": [
      0.0,
      0.59,
      0.0
    ],
    "width": 1.784,
    "height": 1.34,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": [
      0.254,
      0.786,
      0.398
    ],
    "wheelFlPos": [
      -0.669,
      0.267,
      1.112
    ],
    "headlightCenter": [
      0.0,
      0.427,
      1.774
    ],
    "taillightCenter": [
      0.0,
      0.755,
      -1.888
    ],
    "lightHalfSpanX": 0.589,
    "cabinViews": null
  },
  "ford-grand-c-max": {
    "model": "Grand C-MAX",
    "slug": "ford-grand-c-max",
    "boundsMin": [
      -0.879,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.879,
      1.434,
      1.95
    ],
    "center": [
      0.0,
      0.631,
      0.0
    ],
    "width": 1.758,
    "height": 1.434,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Adapted CC BY MPV model lacks an open sculpted cockpit cabin.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": null,
    "wheelFlPos": [
      -0.668,
      0.279,
      1.155
    ],
    "headlightCenter": [
      0.0,
      0.386,
      1.566
    ],
    "taillightCenter": [
      0.0,
      0.776,
      -1.702
    ],
    "lightHalfSpanX": 0.58,
    "cabinViews": null
  },
  "ford-galaxy": {
    "model": "Galaxy",
    "slug": "ford-galaxy",
    "boundsMin": [
      -0.814,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.814,
      1.426,
      1.95
    ],
    "center": [
      0.0,
      0.627,
      0.0
    ],
    "width": 1.628,
    "height": 1.426,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Photogrammetry exterior scan does not model interior cabin geometry.",
    "performanceClass": "static_scan",
    "driftCapable": false,
    "steeringWheelPos": null,
    "wheelFlPos": [
      -0.602,
      0.29,
      1.11
    ],
    "headlightCenter": [
      0.0,
      0.542,
      1.79
    ],
    "taillightCenter": [
      0.0,
      0.799,
      -1.83
    ],
    "lightHalfSpanX": 0.537,
    "cabinViews": null
  },
  "ford-edge": {
    "model": "Edge",
    "slug": "ford-edge",
    "boundsMin": [
      -0.871,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.871,
      1.419,
      1.95
    ],
    "center": [
      0.0,
      0.624,
      0.0
    ],
    "width": 1.742,
    "height": 1.419,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Photogrammetry exterior scan does not model interior cabin geometry.",
    "performanceClass": "static_scan",
    "driftCapable": false,
    "steeringWheelPos": null,
    "wheelFlPos": [
      -0.645,
      0.29,
      1.11
    ],
    "headlightCenter": [
      0.0,
      0.539,
      1.79
    ],
    "taillightCenter": [
      0.0,
      0.795,
      -1.83
    ],
    "lightHalfSpanX": 0.575,
    "cabinViews": null
  },
  "ford-ka": {
    "model": "KA",
    "slug": "ford-ka",
    "boundsMin": [
      -1.035,
      0.0,
      -1.95
    ],
    "boundsMax": [
      1.035,
      1.566,
      1.95
    ],
    "center": [
      0.0,
      0.689,
      0.0
    ],
    "width": 2.07,
    "height": 1.566,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "suv_saloon",
    "driftCapable": true,
    "steeringWheelPos": [
      0.288,
      0.976,
      0.365
    ],
    "wheelFlPos": [
      -0.754,
      0.296,
      1.104
    ],
    "headlightCenter": [
      0.0,
      0.527,
      1.749
    ],
    "taillightCenter": [
      0.0,
      1.032,
      -1.897
    ],
    "lightHalfSpanX": 0.683,
    "cabinViews": null
  },
  "ford-puma": {
    "model": "Puma",
    "slug": "ford-puma",
    "boundsMin": [
      -0.969,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.969,
      1.392,
      1.95
    ],
    "center": [
      0.0,
      0.612,
      0.0
    ],
    "width": 1.938,
    "height": 1.392,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "performance",
    "driftCapable": true,
    "steeringWheelPos": [
      0.273,
      0.912,
      0.217
    ],
    "wheelFlPos": [
      -0.718,
      0.299,
      1.107
    ],
    "headlightCenter": [
      0.0,
      0.736,
      1.571
    ],
    "taillightCenter": [
      0.0,
      0.861,
      -1.879
    ],
    "lightHalfSpanX": 0.64,
    "cabinViews": null
  },
  "ford-tourneo-custom": {
    "model": "Tourneo Custom",
    "slug": "ford-tourneo-custom",
    "boundsMin": [
      -0.895,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.895,
      1.544,
      1.95
    ],
    "center": [
      0.0,
      0.679,
      0.0
    ],
    "width": 1.79,
    "height": 1.544,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": [
      0.257,
      0.893,
      0.561
    ],
    "wheelFlPos": [
      -0.667,
      0.27,
      1.117
    ],
    "headlightCenter": [
      0.0,
      0.474,
      1.816
    ],
    "taillightCenter": [
      0.0,
      0.875,
      -1.91
    ],
    "lightHalfSpanX": 0.591,
    "cabinViews": null
  },
  "ford-grand-tourneo-connect": {
    "model": "Grand Tourneo Connect",
    "slug": "ford-grand-tourneo-connect",
    "boundsMin": [
      -0.857,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.857,
      1.483,
      1.95
    ],
    "center": [
      0.0,
      0.653,
      0.0
    ],
    "width": 1.714,
    "height": 1.483,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": [
      0.243,
      0.865,
      0.549
    ],
    "wheelFlPos": [
      -0.636,
      0.257,
      1.171
    ],
    "headlightCenter": [
      0.0,
      0.47,
      1.774
    ],
    "taillightCenter": [
      0.0,
      0.848,
      -1.91
    ],
    "lightHalfSpanX": 0.566,
    "cabinViews": null
  },
  "ford-mustang": {
    "model": "Mustang",
    "slug": "ford-mustang",
    "boundsMin": [
      -0.927,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.927,
      1.138,
      1.95
    ],
    "center": [
      0.0,
      0.501,
      0.0
    ],
    "width": 1.854,
    "height": 1.138,
    "length": 3.9,
    "interiorSupported": true,
    "interiorUnavailableReason": null,
    "performanceClass": "performance",
    "driftCapable": true,
    "steeringWheelPos": [
      0.364,
      0.747,
      0.369
    ],
    "wheelFlPos": [
      -0.723,
      0.293,
      1.1
    ],
    "headlightCenter": [
      0.0,
      0.552,
      1.714
    ],
    "taillightCenter": [
      0.0,
      0.67,
      -1.788
    ],
    "lightHalfSpanX": 0.612,
    "cabinViews": {
      "interior": {
        "pos": [
          -0.04,
          0.85,
          -0.14
        ],
        "target": [
          0.16,
          0.68,
          0.52
        ],
        "fov": 58,
        "near": 0.025
      },
      "cockpit": {
        "pos": [
          0.34,
          0.83,
          -0.09
        ],
        "target": [
          0.364,
          0.72,
          0.52
        ],
        "fov": 54,
        "near": 0.025
      },
      "dashboard": {
        "pos": [
          0.12,
          0.75,
          0.03
        ],
        "target": [
          0.10,
          0.62,
          0.44
        ],
        "fov": 52,
        "near": 0.02
      },
      "cabin": {
        "pos": [
          -0.24,
          0.86,
          -0.22
        ],
        "target": [
          0.16,
          0.64,
          0.44
        ],
        "fov": 58,
        "near": 0.025
      }
    }
  },
  "ford-tourneo-connect": {
    "model": "Tourneo Connect",
    "slug": "ford-tourneo-connect",
    "boundsMin": [
      -0.932,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.932,
      1.612,
      1.95
    ],
    "center": [
      0.0,
      0.709,
      0.0
    ],
    "width": 1.864,
    "height": 1.612,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": [
      0.264,
      0.941,
      0.454
    ],
    "wheelFlPos": [
      -0.692,
      0.279,
      1.103
    ],
    "headlightCenter": [
      0.0,
      0.508,
      1.768
    ],
    "taillightCenter": [
      0.0,
      0.921,
      -1.906
    ],
    "lightHalfSpanX": 0.615,
    "cabinViews": null
  },
  "ford-fusion": {
    "model": "Fusion",
    "slug": "ford-fusion",
    "boundsMin": [
      -0.966,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.966,
      1.484,
      1.95
    ],
    "center": [
      0.0,
      0.653,
      0.0
    ],
    "width": 1.932,
    "height": 1.484,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": [
      0.27,
      0.901,
      0.319
    ],
    "wheelFlPos": [
      -0.709,
      0.282,
      1.101
    ],
    "headlightCenter": [
      0.0,
      0.514,
      1.76
    ],
    "taillightCenter": [
      0.0,
      0.897,
      -1.902
    ],
    "lightHalfSpanX": 0.638,
    "cabinViews": null
  },
  "ford-streetka": {
    "model": "Streetka",
    "slug": "ford-streetka",
    "boundsMin": [
      -1.04,
      0.0,
      -1.95
    ],
    "boundsMax": [
      1.04,
      1.375,
      1.95
    ],
    "center": [
      0.0,
      0.605,
      0.0
    ],
    "width": 2.08,
    "height": 1.375,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "performance",
    "driftCapable": true,
    "steeringWheelPos": [
      0.289,
      0.912,
      0.145
    ],
    "wheelFlPos": [
      -0.759,
      0.302,
      1.141
    ],
    "headlightCenter": [
      0.0,
      0.504,
      1.788
    ],
    "taillightCenter": [
      0.0,
      0.79,
      -1.917
    ],
    "lightHalfSpanX": 0.686,
    "cabinViews": null
  },
  "ford-escort": {
    "model": "Escort",
    "slug": "ford-escort",
    "boundsMin": [
      -0.928,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.928,
      1.281,
      1.95
    ],
    "center": [
      0.0,
      0.564,
      0.0
    ],
    "width": 1.856,
    "height": 1.281,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "performance",
    "driftCapable": true,
    "steeringWheelPos": [
      0.259,
      0.814,
      0.252
    ],
    "wheelFlPos": [
      -0.677,
      0.266,
      1.105
    ],
    "headlightCenter": [
      0.0,
      0.448,
      1.8
    ],
    "taillightCenter": [
      0.0,
      0.735,
      -1.878
    ],
    "lightHalfSpanX": 0.612,
    "cabinViews": null
  },
  "ford-ranger": {
    "model": "Ranger",
    "slug": "ford-ranger",
    "boundsMin": [
      -0.785,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.785,
      1.326,
      1.95
    ],
    "center": [
      0.0,
      0.583,
      0.0
    ],
    "width": 1.57,
    "height": 1.326,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "suv_saloon",
    "driftCapable": true,
    "steeringWheelPos": [
      0.222,
      0.859,
      0.501
    ],
    "wheelFlPos": [
      -0.584,
      0.275,
      1.256
    ],
    "headlightCenter": [
      0.0,
      0.494,
      1.819
    ],
    "taillightCenter": [
      0.0,
      0.715,
      -1.913
    ],
    "lightHalfSpanX": 0.518,
    "cabinViews": null
  },
  "ford-transit-tourneo": {
    "model": "Transit Tourneo",
    "slug": "ford-transit-tourneo",
    "boundsMin": [
      -0.832,
      0.0,
      -1.95
    ],
    "boundsMax": [
      0.832,
      1.737,
      1.95
    ],
    "center": [
      0.0,
      0.764,
      0.0
    ],
    "width": 1.664,
    "height": 1.737,
    "length": 3.9,
    "interiorSupported": false,
    "interiorUnavailableReason": "Stylized Exterior Representation \u2014 procedural showcase emphasizes exterior silhouette, optics, wheels & driving dynamics; inspect Ford Focus for full multi-part cabin detail.",
    "performanceClass": "mpv_van",
    "driftCapable": false,
    "steeringWheelPos": [
      0.24,
      0.915,
      0.659
    ],
    "wheelFlPos": [
      -0.625,
      0.257,
      1.192
    ],
    "headlightCenter": [
      0.0,
      0.445,
      1.819
    ],
    "taillightCenter": [
      0.0,
      0.898,
      -1.914
    ],
    "lightHalfSpanX": 0.549,
    "cabinViews": null
  }
};

export function isInteriorPreset(preset: CameraPresetKey): boolean {
  return preset === "interior" || preset === "cockpit" || preset === "dashboard" || preset === "cabin";
}

export function getCabinClassification(profile: VehicleCameraProfile): CabinTier {
  if (!profile.interiorSupported) return "exterior_only";
  if (profile.slug === "ford-focus") return "detailed_ccby";
  return "reconstructed_cc0";
}

export function getVehicleCameraProfile(slugOrModel: string | null | undefined): VehicleCameraProfile {
  if (!slugOrModel) return VEHICLE_CAMERA_PROFILES['ford-mustang'];
  const norm = slugOrModel.trim().toLowerCase();
  if (VEHICLE_CAMERA_PROFILES[norm]) return VEHICLE_CAMERA_PROFILES[norm];
  const byModel = Object.values(VEHICLE_CAMERA_PROFILES).find(
    (p) => p.model.toLowerCase() === norm || p.slug === `ford-${norm.replace(/[^a-z0-9]+/g, '-')}`
  );
  return byModel ?? VEHICLE_CAMERA_PROFILES['ford-fiesta'];
}

/**
 * Computes a bounding-box-fitted, aspect-compensated camera goal anchored to the vehicle's live world position & yaw.
 */
export function computeBoundedCameraGoal(
  profile: VehicleCameraProfile,
  preset: CameraPresetKey,
  aspect: number,
  anchorPos: [number, number, number] = [0, 0, 0],
  anchorYaw = 0
): ComputedCameraGoal {
  const safeAspect = Math.max(0.45, Math.min(2.6, Number.isFinite(aspect) ? aspect : 16 / 9));
  const portraitBoost = safeAspect < 1.0 ? Math.min(1.85, 1.05 / Math.sqrt(safeAspect)) : 1.0;
  const boxRadius = Math.hypot(profile.width * 0.5, profile.height * 0.5, profile.length * 0.5);
  const sinY = Math.sin(anchorYaw);
  const cosY = Math.cos(anchorYaw);
  const toWorld = (local: [number, number, number]): [number, number, number] => [
    anchorPos[0] + local[0] * cosY + local[2] * sinY,
    anchorPos[1] + local[1],
    anchorPos[2] - local[0] * sinY + local[2] * cosY,
  ];

  const fallbackPreset: CameraPresetKey =
    isInteriorPreset(preset) && !profile.interiorSupported ? 'hero' : preset === 'custom' ? 'hero' : preset;

  if (isInteriorPreset(fallbackPreset) && profile.cabinViews) {
    const spec = profile.cabinViews[fallbackPreset as keyof typeof profile.cabinViews];
    return {
      pos: toWorld(spec.pos),
      target: toWorld(spec.target),
      fov: spec.fov,
      near: spec.near,
      far: 90,
      isInterior: true,
      maxPolarAngle: Math.PI * 0.68,
      minDistance: 0.14,
      maxDistance: 2.2,
    };
  }

  const cy = profile.center[1];
  let localPos: [number, number, number] = [3.65, 1.55, 3.85];
  let localTarget: [number, number, number] = [0, cy, 0];
  let fov = 40;

  switch (fallbackPreset) {
    case 'front': {
      const dist = Math.max(3.6, (profile.width * 1.15) / Math.tan((fov * Math.PI) / 360)) * portraitBoost;
      localPos = [0.22, Math.max(1.08, profile.height * 0.78), profile.boundsMax[2] + dist * 0.62];
      localTarget = [0, cy * 0.92, 0.2];
      break;
    }
    case 'grille': {
      const hl = profile.headlightCenter;
      localPos = [0.68 * portraitBoost, Math.max(0.48, hl[1] - 0.02), profile.boundsMax[2] + 1.55 * portraitBoost];
      localTarget = [0, Math.max(0.42, hl[1] * 0.88), hl[2] * 0.92];
      fov = 34;
      break;
    }
    case 'rear_34': {
      const s = Math.max(1.0, boxRadius / 2.2) * portraitBoost;
      localPos = [-2.55 * s, Math.max(1.02, profile.height * 0.88), -3.35 * s];
      localTarget = [0, cy * 0.92, -0.15];
      fov = 36;
      break;
    }
    case 'rear': {
      const dist = Math.max(3.9, (profile.width * 1.2) / Math.tan((fov * Math.PI) / 360)) * portraitBoost;
      localPos = [-0.32, Math.max(1.16, profile.height * 0.84), profile.boundsMin[2] - dist * 0.68];
      localTarget = [0, cy * 0.96, -0.25];
      fov = 38;
      break;
    }
    case 'side': {
      const d = (profile.length * 0.56) / Math.tan((fov * Math.PI) / 360) * portraitBoost;
      localPos = [Math.max(4.4, d + profile.width * 0.55), Math.max(1.15, profile.height * 0.82), 0.04];
      localTarget = [0, cy * 0.96, 0];
      break;
    }
    case 'top': {
      const span = Math.max(profile.length * 0.55, profile.width * 0.72) * portraitBoost;
      const overheadY = Math.min(5.95, Math.max(4.95, span / Math.tan((fov * Math.PI) / 360) * 1.15));
      localPos = [0.08, overheadY, 0.42];
      localTarget = [0, cy * 0.75, 0];
      break;
    }
    case 'low': {
      localPos = [-3.35 * portraitBoost, 0.66, 3.05 * portraitBoost];
      localTarget = [0, cy * 0.92, 0.15];
      fov = 42;
      break;
    }
    case 'wheel': {
      const w = profile.wheelFlPos;
      localPos = [w[0] - 1.38 * portraitBoost, Math.max(0.46, w[1] + 0.14), w[2] + 0.64];
      localTarget = [w[0], w[1], w[2]];
      fov = 34;
      break;
    }
    case 'headlight': {
      const hl = profile.headlightCenter;
      localPos = [-profile.lightHalfSpanX * 1.25 - 0.78, hl[1] + 0.22, hl[2] + 1.38 * portraitBoost];
      localTarget = [-profile.lightHalfSpanX * 0.62, hl[1], hl[2] * 0.95];
      fov = 34;
      break;
    }
    case 'exhaust': {
      const tl = profile.taillightCenter;
      localPos = [profile.lightHalfSpanX * 1.12 + 0.92, Math.max(0.62, tl[1] - 0.04), tl[2] - 1.95 * portraitBoost];
      localTarget = [0, Math.max(0.36, tl[1] * 0.74), tl[2] * 0.85];
      fov = 36;
      break;
    }
    case 'hero':
    default: {
      const s = Math.max(1.0, boxRadius / 2.2) * portraitBoost;
      localPos = [3.48 * s, 1.48 * Math.max(1, portraitBoost * 0.85), 3.68 * s];
      localTarget = [0, cy, 0];
      break;
    }
  }

  const worldPos = clampWorldCameraToShowroom(toWorld(localPos), false);
  return {
    pos: worldPos,
    target: toWorld(localTarget),
    fov,
    near: 0.08,
    far: 120,
    isInterior: false,
    maxPolarAngle: Math.PI * 0.486,
    minDistance: fallbackPreset === 'wheel' || fallbackPreset === 'headlight' || fallbackPreset === 'exhaust' || fallbackPreset === 'grille' ? 1.15 : 1.75,
    maxDistance: 10.8,
  };
}

export function clampWorldCameraToShowroom(pos: [number, number, number], isInterior = false): [number, number, number] {
  if (isInterior) return pos;
  const x = THREE.MathUtils.clamp(pos[0], -11.5, 11.5);
  const y = THREE.MathUtils.clamp(pos[1], 0.24, 6.25);
  const z = THREE.MathUtils.clamp(pos[2], -11.2, 11.2);
  return [x, y, z];
}