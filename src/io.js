// JSON-Testaufbau (Format aerolab.windkanal.testaufbau, Version 3): Export, Prüfung, selektiver Import.
import { APP, LIMITS } from "./config.js";
import { defaultState, defaultSettings, defaultLayers, defaultParts, createSensor } from "./parts.js";
import { formatTimestamp } from "./format.js";

export function buildExport(state, layout) {
  return {
    format: APP.exportFormat, version: APP.exportVersion, timestamp: formatTimestamp(),
    settings: { ...state.settings, layers: { ...state.layers } },
    layout: { panels: layout.panels.map((p) => ({ ...p, params: [...p.params] })), windows: layout.windows.map((w) => ({ ...w, panels: [...w.panels] })), zOrder: [...layout.zOrder] },
    objects: { parts: JSON.parse(JSON.stringify(state.parts)), workpiece: { ...state.workpiece }, plumes: JSON.parse(JSON.stringify(state.plumes)), channel: { ...state.channel }, sim: { ...state.sim } },
    sensors: state.sensors.map((x) => { const { measured, ...rest } = x; return JSON.parse(JSON.stringify(rest)); }),
  };
}

export function validateImport(data) {
  if (!data || typeof data !== "object") return "Ungültiges Format";
  if (data.format !== APP.exportFormat) return "Ungültige Formatkennung";
  if (Number(data.version) !== APP.exportVersion) return "Unbekannte Version";
  return null;
}

export const IMPORT_AREAS = Object.freeze(["settings", "layout", "objects", "sensors"]);

export function applyImport(state, layout, data, sel = { settings: true, layout: true, objects: true, sensors: true }) {
  const err = validateImport(data); if (err) throw new Error(err);
  if (sel.settings && data.settings) {
    state.settings = { ...defaultSettings(), ...data.settings };
    state.layers = { ...defaultLayers(), ...(data.settings.layers ?? {}) };
  }
  if (sel.objects && data.objects) {
    const o = data.objects;
    if (Array.isArray(o.parts) && o.parts.length >= 1 && o.parts.length <= LIMITS.parts) state.parts = o.parts.map((p, i) => (p.shape === "compound" ? p : { ...p, id: i + 1 }));
    if (o.workpiece) state.workpiece = { ...state.workpiece, ...o.workpiece };
    if (Array.isArray(o.plumes) && o.plumes.length) state.plumes = o.plumes.slice(0, LIMITS.smoke);
    if (o.channel) state.channel = { ...state.channel, ...o.channel };
    if (o.sim) state.sim = { ...state.sim, ...o.sim };
  }
  if (sel.sensors && Array.isArray(data.sensors) && data.sensors.length) {
    state.sensors = data.sensors.slice(0, LIMITS.sensors).map((x) => ({ ...createSensor(1), ...x, position: { x: 0, y: 0, z: 0, ...x.position }, rotation: { x: 0, y: 0, z: 0, ...x.rotation } })).map((x, i) => ({ ...x, id: i + 1 }));
  }
  if (sel.layout && data.layout && Array.isArray(data.layout.panels)) {
    const builtinIds = layout.panels.filter((p) => p.builtin).map((p) => p.id);
    const custom = data.layout.panels.filter((p) => !p.builtin && !builtinIds.includes(p.id));
    layout.panels = [...layout.panels.filter((p) => p.builtin), ...custom];
    if (Array.isArray(data.layout.windows) && data.layout.windows.length) layout.windows = data.layout.windows.map((w) => ({ ...w, panels: [...(w.panels ?? [])] }));
    if (Array.isArray(data.layout.zOrder)) layout.zOrder = [...data.layout.zOrder];
    const ids = new Set(layout.panels.map((p) => p.id));
    for (const w of layout.windows) w.panels = w.panels.filter((x) => ids.has(x));
    for (const p of layout.panels) if (p.window && !layout.windows.some((w) => w.id === p.window)) p.window = "main";
  }
  return { state, layout };
}
