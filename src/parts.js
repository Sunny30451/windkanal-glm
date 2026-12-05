// Bauteile, Hüllboxen, Rotationen, Verbund (Zusammenführen/Trennen), Sensoren, Rauchfahnen, Standardzustand.
import { LIMITS, PARTS, SENSORS, SMOKE, SETTINGS, LAYERS, SIM, CHANNEL, WORKPIECE } from "./config.js";
import { channelArea, channelHalfHeight, coefficientsFor } from "./physics.js";

const DEG = Math.PI / 180;

export function clamp(v, min, max) { return Math.min(Math.max(v, min), max); }
export function roundStep(v, step) { return Math.round(v / step) * step; }
export function clone(obj) { return JSON.parse(JSON.stringify(obj)); }

// Euler XYZ (Three-Konvention): R = Rx · Ry · Rz.
export function rotationMatrix(rx = 0, ry = 0, rz = 0) {
  const a = Math.cos(rx * DEG), b = Math.sin(rx * DEG);
  const c = Math.cos(ry * DEG), d = Math.sin(ry * DEG);
  const e = Math.cos(rz * DEG), f = Math.sin(rz * DEG);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [
    [c * e, -c * f, d],
    [af + be * d, ae - bf * d, -b * c],
    [bf - ae * d, be + af * d, a * c],
  ];
}

export function multiplyMatrices(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) C[i][j] += A[i][k] * B[k][j];
  return C;
}

export function applyMatrix(M, v) {
  return {
    x: M[0][0] * v.x + M[0][1] * v.y + M[0][2] * v.z,
    y: M[1][0] * v.x + M[1][1] * v.y + M[1][2] * v.z,
    z: M[2][0] * v.x + M[2][1] * v.y + M[2][2] * v.z,
  };
}

export function eulerFromMatrix(m) {
  const y = Math.asin(clamp(m[0][2], -1, 1));
  let x, z;
  if (Math.abs(m[0][2]) < 0.9999999) {
    x = Math.atan2(-m[1][2], m[2][2]);
    z = Math.atan2(-m[0][1], m[0][0]);
  } else {
    x = Math.atan2(m[1][1], m[1][0]);
    z = 0;
  }
  return { x: x / DEG, y: y / DEG, z: z / DEG };
}

export function composeRotation(a, b) {
  return eulerFromMatrix(multiplyMatrices(rotationMatrix(a.x, a.y, a.z), rotationMatrix(b.x, b.y, b.z)));
}

export function partCorners(part) {
  const hl = part.dims.l / 2, ht = part.dims.t / 2, hb = part.dims.b / 2;
  const M = rotationMatrix(part.rotation.x, part.rotation.y, part.rotation.z);
  const out = [];
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const r = applyMatrix(M, { x: sx * hl, y: sy * ht, z: sz * hb });
    out.push({ x: r.x + part.position.x, y: r.y + part.position.y, z: r.z + part.position.z });
  }
  return out;
}

export function isCompound(parts) {
  return parts.length === 1 && parts[0].shape === "compound";
}

// Wirksame Körper (Verbund aufgelöst) mit Weltmatrix im Werkstück-Bezugssystem.
export function effectiveBodies(parts) {
  const out = [];
  for (const p of parts) {
    if (p.shape === "compound") {
      const C = rotationMatrix(p.rotation.x, p.rotation.y, p.rotation.z);
      for (const child of p.children ?? []) {
        const M = multiplyMatrices(C, rotationMatrix(child.rotation.x, child.rotation.y, child.rotation.z));
        const pos = applyMatrix(C, child.position);
        out.push({
          ...clone(child),
          position: { x: pos.x + p.position.x, y: pos.y + p.position.y, z: pos.z + p.position.z },
          rotation: eulerFromMatrix(M),
          parentId: p.id,
          active: p.active !== false && child.active !== false,
        });
      }
    } else out.push({ ...clone(p), parentId: p.id });
  }
  return out;
}

export function hullBox(bodies) {
  const min = { x: Infinity, y: Infinity, z: Infinity };
  const max = { x: -Infinity, y: -Infinity, z: -Infinity };
  let any = false;
  for (const b of bodies) {
    if (b.active === false) continue;
    for (const c of partCorners(b)) {
      any = true;
      min.x = Math.min(min.x, c.x); min.y = Math.min(min.y, c.y); min.z = Math.min(min.z, c.z);
      max.x = Math.max(max.x, c.x); max.y = Math.max(max.y, c.y); max.z = Math.max(max.z, c.z);
    }
  }
  if (!any) return { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 }, length: 0, width: 0, depth: 0, empty: true };
  return { min, max, length: max.x - min.x, width: max.z - min.z, depth: max.y - min.y, empty: false };
}

export function projectedArea(body) {
  const pts = partCorners(body);
  let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const c of pts) { minY = Math.min(minY, c.y); maxY = Math.max(maxY, c.y); minZ = Math.min(minZ, c.z); maxZ = Math.max(maxZ, c.z); }
  const rect = (maxY - minY) * (maxZ - minZ);
  if (body.shape === "box" || body.shape === "import") return rect;
  return rect * Math.PI / 4;
}

export function createPart(index, overrides = {}) {
  const [l, b, t] = PARTS.defaults.box;
  return {
    id: index, name: `B${index}`, shape: PARTS.defaultShape, active: true,
    dims: { l, b, t }, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    children: null, ...overrides,
  };
}

export function defaultParts() { return [createPart(1)]; }

export function createSensor(index, overrides = {}) {
  return {
    id: index, name: `S${index}`, active: true, hidden: false, color: SENSORS.colors[(index - 1) % SENSORS.colors.length],
    shape: "sphere", fontSize: SENSORS.fontSize.default, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, ...overrides,
  };
}

export function defaultSensors() {
  const [l, b, t] = PARTS.defaults.box;
  return [
    createSensor(1, { name: "S1", position: { x: -l / 2 - 0.02, y: 0, z: 0 } }),
    createSensor(2, { name: "S2", position: { x: 0, y: t / 2 + 0.02, z: 0 } }),
    createSensor(3, { name: "S3", position: { x: l / 2 + 0.5, y: 0, z: 0 } }),
  ];
}

export function sensorsOnFrontFace(sensors, bodies) {
  const hull = hullBox(bodies);
  const n = sensors.length;
  const cols = Math.min(4, n);
  const rows = Math.ceil(n / cols);
  return sensors.map((s, i) => {
    const row = Math.floor(i / cols), col = i % cols;
    const y = hull.empty ? 0 : hull.min.y + hull.depth * ((row + 0.5) / rows);
    const z = hull.empty ? 0 : hull.min.z + hull.width * ((col + 0.5) / cols);
    return { ...s, position: { x: (hull.empty ? 0 : hull.min.x) - 0.02, y, z } };
  });
}

export function createPlume(index, overrides = {}) {
  return {
    id: index, name: `R${index}`, mode: "particle", active: true, x: 0.6 + (index - 1) * 0.4, y: 0, z: 0,
    nozzle: SMOKE.nozzle.default, intensity: SMOKE.intensity.default, color: SMOKE.defaultColor, length: SMOKE.length.default, ...overrides,
  };
}

export function defaultPlumes() { return [createPlume(1), createPlume(2, { x: 1.0, y: 0.35 }), createPlume(3, { x: 1.4, y: -0.35 })]; }

export function defaultSettings() {
  return {
    language: "de", units: "metric", detail: SETTINGS.activeDetail, fontHeadings: 100, fontText: 100, fontValues: 100,
    snapEnabled: SETTINGS.snap.enabled, snapDistance: SETTINGS.snap.distance.default, labelMode: "name",
  };
}

export function defaultLayers() { return { ...LAYERS.defaults, vorticityColor: LAYERS.vorticityColor }; }

export function defaultState() {
  return {
    format: "aerolab.windkanal.testaufbau", version: 3,
    channel: { form: "round", diameter: CHANNEL.diameter.default },
    sim: { speed: SIM.speed.default, temperature: SIM.temperature.default, pressure: SIM.pressure.default, timeFactor: SIM.timeFactor.default, sampleRate: SIM.sampleRate.default },
    workpiece: { distance: WORKPIECE.distance.default, height: WORKPIECE.height.default, lateral: WORKPIECE.lateral.default },
    parts: defaultParts(), sensors: defaultSensors(), plumes: defaultPlumes(),
    settings: defaultSettings(), layers: defaultLayers(), layersDock: [...LAYERS.dock],
  };
}

// Positionsgrenzen für das Werkstück abhängig von Kanal und Hülle.
export function positionLimits(state, hull) {
  const half = channelHalfHeight(state.channel.form, state.channel.diameter) - CHANNEL.wallInset;
  const maxY = Math.max(0, half - hull.depth / 2);
  const maxZ = Math.max(0, half - hull.width / 2);
  const minDistance = CHANNEL.minDistance + Math.max(0, -hull.min.x);
  const maxDistance = CHANNEL.length - CHANNEL.endMargin - Math.max(0, hull.max.x);
  return { maxY, maxZ, minDistance, maxDistance };
}

export function clampWorkpiece(state, hull) {
  const lim = positionLimits(state, hull);
  const w = state.workpiece;
  return { ...w, distance: clamp(w.distance, lim.minDistance, Math.max(lim.minDistance, lim.maxDistance)), height: clamp(w.height, -lim.maxY, lim.maxY), lateral: clamp(w.lateral, -lim.maxZ, lim.maxZ) };
}

export function exceedsChannel(state, hull) {
  const half = channelHalfHeight(state.channel.form, state.channel.diameter) - CHANNEL.wallInset;
  if (state.channel.form === "free") return false;
  return hull.depth / 2 > half || hull.width / 2 > half;
}

export function mergeParts(parts) {
  if (parts.length < 2 || isCompound(parts)) return parts;
  const compound = { ...createPart(1, { name: "Werkstück 1", shape: "compound" }), children: parts.map((p) => ({ ...clone(p), active: p.active !== false })) };
  compound.active = parts.some((p) => p.active !== false);
  return [compound];
}

export function splitCompound(parts) {
  if (!isCompound(parts)) return parts;
  const c = parts[0];
  const C = rotationMatrix(c.rotation.x, c.rotation.y, c.rotation.z);
  return (c.children ?? []).map((child, i) => {
    const pos = applyMatrix(C, child.position);
    return { ...clone(child), id: i + 1, name: `B${i + 1}`, position: { x: pos.x + c.position.x, y: pos.y + c.position.y, z: pos.z + c.position.z },
      rotation: composeRotation(c.rotation, child.rotation), children: null };
  });
}

export function sensorWorldPosition(state, sensor) {
  const o = workpieceOrigin(state);
  return { x: o.x + sensor.position.x, y: o.y + sensor.position.y, z: o.z + sensor.position.z };
}

export function workpieceOrigin(state) {
  return { x: state.workpiece.distance, y: state.workpiece.height, z: state.workpiece.lateral };
}

export function frontEdge(state, hull) { return state.workpiece.distance + (hull.empty ? 0 : hull.min.x); }

export function validateParts(parts) {
  return Array.isArray(parts) && parts.length >= 1 && parts.length <= LIMITS.parts;
}

export function coeffTable() { return coefficientsFor("box"); }

export { channelArea };