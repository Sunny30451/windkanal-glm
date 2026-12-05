// AEROLAB WK–01 – zentrale Konstanten und Voreinstellungen.
// Koordinatensystem: x = Strömungsrichtung (Windquelle bei x = 0), y = Höhe, z = Querlage.

export const APP = Object.freeze({
  id: "aerolab.wt01",
  brand: "AEROLAB",
  model: "WK–01",
  title: "Virtueller Windkanal",
  storageKey: "aerolab.wt01.settings.v1",
  saveDelayMs: 320,
  exportFormat: "aerolab.windkanal.testaufbau",
  exportVersion: 3,
  testRig: "WT–01",
  measuringPlane: "M–01",
});

export const LIMITS = Object.freeze({ parts: 4, sensors: 12, smoke: 4, nameLength: 40 });

export const CHANNEL = Object.freeze({
  length: 8,
  forms: Object.freeze(["round", "square", "hex", "free"]),
  diameter: Object.freeze({ min: 0.8, max: 5.0, step: 0.01, default: 2.0 }),
  wallInset: 0.04,
  endMargin: 0.35,
  minDistance: 0.15,
  blockageCap: 0.45,
  blockageWarn: 0.1,
  freeFieldHalfHeight: 2.5,
});

export const SIM = Object.freeze({
  speed: { min: 0, max: 70, step: 0.1, default: 22 },
  temperature: { min: -10, max: 50, step: 0.5, default: 20 },
  pressure: { min: 850, max: 1100, step: 1, default: 1013 },
  timeFactor: { min: 0.1, max: 4.0, step: 0.05, default: 1.0 },
  sampleRate: { min: 1, max: 60, step: 1, default: 20 },
  chartWindow: 12,
});

export const WORKPIECE = Object.freeze({
  distance: { default: 2.8, step: 0.01 },
  height: { default: 0.1, step: 0.01 },
  lateral: { default: 0, step: 0.01 },
  dim: { min: 0.05, max: 2.0, step: 0.01 },
  position: { min: -2.5, max: 2.5, step: 0.01 },
  rotation: { min: -180, max: 180, step: 1 },
  keyboardStep: 0.01,
  keyboardStepLarge: 0.05,
  rotationStep: 5,
  rotationStepLarge: 15,
});

export const PARTS = Object.freeze({
  shapes: Object.freeze(["box", "sphere", "cylinder", "cone", "import", "compound"]),
  defaults: Object.freeze({ box: [1.0, 0.6, 0.4], sphere: [0.5, 0.5, 0.5], cylinder: [0.8, 0.4, 0.4], cone: [0.8, 0.5, 0.5], import: [1.0, 0.6, 0.4] }),
  defaultShape: "box",
});

export const SENSORS = Object.freeze({
  shapes: Object.freeze(["sphere", "cube", "diamond", "ring"]),
  fontSize: { min: 7, max: 18, step: 1, default: 11 },
  colors: Object.freeze(["#ff6b6b", "#4ecdc4", "#ffe66d", "#a29bfe", "#ff9f43", "#54a0ff", "#1dd1a1", "#ff7f50", "#c56cf0", "#f368e0", "#ff4757", "#7bed9f"]),
  defaultColor: "#ff6b6b",
});

export const SMOKE = Object.freeze({
  modes: Object.freeze(["particle", "smoke"]),
  positionX: { min: 0, max: 8, step: 0.05 },
  positionYZ: { min: -2.5, max: 2.5, step: 0.05 },
  nozzle: { min: 0.5, max: 20, step: 0.1, default: 2 },
  intensity: { min: 0, max: 100, step: 1, default: 70 },
  length: { min: 0.1, max: 8.0, step: 0.1, default: 2.0 },
  flowLength: { min: 1, max: 20, step: 1, default: 6 },
  defaultColor: "#d8dee9",
});

export const SETTINGS = Object.freeze({
  languages: Object.freeze(["de", "en"]),
  details: Object.freeze(["low", "medium", "high", "ultra"]),
  activeDetail: "medium",
  fontScale: { min: 80, max: 160, step: 5, default: 100 },
  snap: { enabled: true, distance: { min: 0, max: 5, step: 0.1, default: 2.5 } },
});

export const LAYERS = Object.freeze({
  order: Object.freeze(["flow", "marks", "sensors", "shell", "vorticity", "liftArrow", "pressure", "forces", "legend", "gpu"]),
  defaults: Object.freeze({ flow: true, marks: true, sensors: true, shell: true, vorticity: false, liftArrow: true, pressure: false, forces: false, legend: true, gpu: true }),
  dock: Object.freeze(["flow", "marks", "sensors", "shell", "pressure", "forces"]),
  vorticityColor: "#7df9ff",
});

export const CAMERA = Object.freeze({
  minDistance: 2.0,
  maxDistance: 18.0,
  minPolar: 0.12 * Math.PI,
  maxPolar: 0.88 * Math.PI,
  transitionMs: 820,
  fov: 42,
  views: Object.freeze([
    Object.freeze({ id: "hero", key: "1", azimuth: -2.05, polar: 1.18, distance: 7.0 }),
    Object.freeze({ id: "side", key: "2", azimuth: 1.5708, polar: 1.5708, distance: 5.4 }),
    Object.freeze({ id: "front", key: "3", azimuth: 3.1416, polar: 1.62, distance: 2.6 }),
    Object.freeze({ id: "top", key: "4", azimuth: 1.5708, polar: 0.42, distance: 6.8 }),
    Object.freeze({ id: "rear", key: "5", azimuth: 0, polar: 1.5708, distance: 5.4 }),
    Object.freeze({ id: "bottom", key: "6", azimuth: 2.2, polar: 2.7, distance: 5.6 }),
  ]),
});

export const UI = Object.freeze({
  compactBreakpoint: 1180,
  mobileBreakpoint: 700,
  windowMin: Object.freeze({ width: 280, height: 180 }),
  windowMax: Object.freeze({ width: 1200, height: 2000 }),
  toastMs: 2600,
  turbulenceAmplitude: 0.045,
  pressureRefreshMs: 220,
});
