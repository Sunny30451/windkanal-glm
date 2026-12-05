// Parameterkatalog für Panel-Zuordnungen: jeder Wert der App ist ein Parameter mit get/set, Bereich und Gruppe.
import { CHANNEL, SIM, WORKPIECE, PARTS, SENSORS, SMOKE, SETTINGS } from "./config.js";
import { formatLength, formatSpeedKmh, formatUnit, formatPercent, formatForce, formatNumber, formatVolumeFlow, formatSigned } from "./format.js";

const r3 = (v) => Math.round(v * 1000) / 1000;

function range(id, group, label, min, max, step, unit, get, set, extra = {}) {
  return { id, group, label, type: "range", min, max, step, unit, get, set, ...extra };
}
function toggle(id, group, label, get, set, extra = {}) { return { id, group, label, type: "toggle", get, set, ...extra }; }
function select(id, group, label, options, get, set, extra = {}) { return { id, group, label, type: "select", options, get, set, ...extra }; }
function color(id, group, label, get, set) { return { id, group, label, type: "color", get, set }; }
function text(id, group, label, get, set, extra = {}) { return { id, group, label, type: "text", maxLength: extra.maxLength ?? 40, get, set }; }
function readout(id, group, label, get, unit, extra = {}) { return { id, group, label, type: "readout", unit, get, ...extra }; }
function action(id, group, label, run, extra = {}) { return { id, group, label, type: "action", run, ...extra }; }
function widget(id, group, label, kind, extra = {}) { return { id, group, label, type: "widget", kind, ...extra }; }

const clampStep = (v, min, max, step) => Number(Math.min(max, Math.max(min, Math.round(v / step) * step)).toFixed(6));

export const GROUPS = Object.freeze([
  Object.freeze({ id: "settings", label: "Einstellungen" }),
  Object.freeze({ id: "windkanal", label: "Windkanal" }),
  Object.freeze({ id: "simulation", label: "Simulation" }),
  Object.freeze({ id: "analysis", label: "Auswertung" }),
  Object.freeze({ id: "display", label: "Anzeige" }),
  Object.freeze({ id: "smoke", label: "Visualisierungshilfen" }),
  Object.freeze({ id: "position", label: "Testobjekt" }),
  Object.freeze({ id: "part", label: "Werkstück", per: "part" }),
  Object.freeze({ id: "sensor", label: "Sensoren", per: "sensor" }),
]);

export function buildCatalog(view, ctx = {}) {
  const state = view;
  const list = [];
  const S = view.state;
  const set = (fn) => (v) => fn(S, v);
  const num = (v, d = 2) => formatNumber(v, S.settings.language, d);

  // --- Einstellungen ---
  list.push(select("settings.language", "settings", "Sprache", [["de", "Deutsch"], ["en", "English"]], () => S.settings.language, set((s, v) => { s.settings.language = v; })));
  list.push(select("settings.units", "settings", "Zahlensystem", [["metric", "Metrisch (m, cm)"], ["inch", "Zoll (folgt)"]], () => S.settings.units, set((s, v) => { if (v === "metric") s.settings.units = v; }), { disabled: ["inch"] }));
  list.push(select("settings.detail", "settings", "Detaillevel", SETTINGS.details.map((d) => [d, { low: "Niedrig", medium: "Mittel", high: "Hoch", ultra: "Ultra" }[d]]), () => S.settings.detail, set((s, v) => { if (v === "medium") s.settings.detail = v; }), { disabled: ["low", "high", "ultra"] }));
  for (const key of ["fontHeadings", "fontText", "fontValues"]) {
    const label = { fontHeadings: "Schriftgröße Überschriften", fontText: "Schriftgröße Text", fontValues: "Schriftgröße Werte" }[key];
    list.push(range("settings." + key, "settings", label, 80, 160, 5, "%", () => S.settings[key], set((s, v) => { s.settings[key] = clampStep(v, 80, 160, 5); })));
  }
  list.push(toggle("settings.snapEnabled", "settings", "Snap-In", () => S.settings.snapEnabled, set((s, v) => { s.settings.snapEnabled = !!v; })));
  list.push(range("settings.snapDistance", "settings", "Snap-Entfernung", 0, 5, 0.1, "cm", () => S.settings.snapDistance, set((s, v) => { s.settings.snapDistance = clampStep(v, 0, 5, 0.1); })));

  // --- Windkanal ---
  list.push(select("channel.form", "windkanal", "Form", CHANNEL.forms.map((f) => [f, { round: "Rund", square: "Quadrat", hex: "Sechseck", free: "Freies Gelände" }[f]]), () => S.channel.form, set((s, v) => { if (CHANNEL.forms.includes(v)) s.channel.form = v; })));
  list.push(range("channel.diameter", "windkanal", "Durchmesser / Kanalweite D", CHANNEL.diameter.min, CHANNEL.diameter.max, CHANNEL.diameter.step, "m", () => S.channel.diameter, set((s, v) => { s.channel.diameter = clampStep(v, CHANNEL.diameter.min, CHANNEL.diameter.max, CHANNEL.diameter.step); })));
  list.push(readout("channel.status", "windkanal", "Status", () => ({ round: "Rund", square: "Quadrat", hex: "Sechseck", free: "Freies Gelände" }[S.channel.form]), ""));

  // --- Simulation ---
  list.push(range("sim.speed", "simulation", "Durchflussgeschwindigkeit v∞", SIM.speed.min, SIM.speed.max, SIM.speed.step, "m/s", () => S.sim.speed, set((s, v) => { s.sim.speed = clampStep(v, SIM.speed.min, SIM.speed.max, SIM.speed.step); })));
  list.push(readout("sim.kmh", "simulation", "Entspricht", () => formatSpeedKmh(S.sim.speed, S.settings.language), ""));
  list.push(readout("sim.volumeFlow", "simulation", "Volumenstrom", () => ctx.summary ? formatVolumeFlow(ctx.summary.volumeFlow, S.settings.language) : "–", ""));
  list.push(range("sim.temperature", "simulation", "Temperatur", SIM.temperature.min, SIM.temperature.max, SIM.temperature.step, "°C", () => S.sim.temperature, set((s, v) => { s.sim.temperature = clampStep(v, SIM.temperature.min, SIM.temperature.max, SIM.temperature.step); })));
  list.push(range("sim.pressure", "simulation", "Luftdruck", SIM.pressure.min, SIM.pressure.max, SIM.pressure.step, "hPa", () => S.sim.pressure, set((s, v) => { s.sim.pressure = clampStep(v, SIM.pressure.min, SIM.pressure.max, SIM.pressure.step); })));
  list.push(range("sim.timeFactor", "simulation", "Zeitfaktor", SIM.timeFactor.min, SIM.timeFactor.max, SIM.timeFactor.step, "×", () => S.sim.timeFactor, set((s, v) => { s.sim.timeFactor = clampStep(v, SIM.timeFactor.min, SIM.timeFactor.max, SIM.timeFactor.step); }), { quick: [0.25, 0.5, 1.0, 2.0] }));
  list.push(readout("sim.density", "simulation", "Luftdichte", () => ctx.air ? formatUnit(ctx.air.rho, "kg/m³", S.settings.language, 3) : "–", ""));
  list.push(readout("sim.nu", "simulation", "Kinematische Zähigkeit", () => ctx.air ? formatUnit(ctx.air.nu, "m²/s", S.settings.language, 7) : "–", ""));
  list.push(range("sim.sampleRate", "simulation", "Abtastrate", SIM.sampleRate.min, SIM.sampleRate.max, SIM.sampleRate.step, "Hz", () => S.sim.sampleRate, set((s, v) => { s.sim.sampleRate = clampStep(v, SIM.sampleRate.min, SIM.sampleRate.max, SIM.sampleRate.step); })));
  list.push(readout("sim.status", "simulation", "Status", () => `${formatNumber(S.sim.temperature, S.settings.language, 1)} °C · ${formatNumber(S.sim.pressure, S.settings.language, 0)} hPa`, ""));

  // --- Auswertung (Readouts) ---
  const q = () => ctx.summary?.q ?? 0;
  list.push(readout("analysis.q", "analysis", "Staudruck (q∞)", () => formatUnit(q(), "Pa", S.settings.language, 1), ""));
  list.push(readout("analysis.vEff", "analysis", "Korrigiert v_eff", () => formatUnit(ctx.summary?.vEff ?? 0, "m/s", S.settings.language, 2), ""));
  list.push(readout("analysis.surcharge", "analysis", "Blockage-Korrektur (Zuschlag)", () => formatPercent(ctx.summary?.surcharge ?? 0, S.settings.language, 1), ""));
  list.push(readout("analysis.beta", "analysis", "Blockage", () => formatPercent(ctx.summary?.beta ?? 0, S.settings.language, 1), ""));
  list.push(readout("analysis.re", "analysis", "Reynolds-Zahl", () => ctx.summary ? (ctx.summary.re / 1e6).toLocaleString(S.settings.language === "en" ? "en-US" : "de-DE", { maximumFractionDigits: 2 }) + " Mio." : "–", ""));
  list.push(readout("analysis.cD", "analysis", "Widerstand (c_D)", () => formatUnit(ctx.derived?.cD ?? 0, "", S.settings.language, 3), ""));
  list.push(readout("analysis.drag", "analysis", "Widerstand", () => formatForce(ctx.summary?.drag ?? 0, S.settings.language), ""));
  list.push(readout("analysis.volumeFlow", "analysis", "Volumenstrom", () => ctx.summary ? formatVolumeFlow(ctx.summary.volumeFlow, S.settings.language) : "–", ""));
  list.push(readout("analysis.lift", "analysis", "Auftrieb / Abtrieb", () => formatSigned(ctx.summary?.lift ?? 0, S.settings.language, 2) + " N", ""));
  list.push(readout("analysis.cL", "analysis", "c_L", () => formatSigned(ctx.summary?.cL ?? 0, S.settings.language, 3), ""));
  list.push(readout("analysis.alpha", "analysis", "α", () => `${formatNumber(ctx.derived?.alpha ?? 0, S.settings.language, 0)}°`, ""));
  list.push(readout("analysis.mach", "analysis", "Machzahl", () => formatNumber(ctx.summary?.mach ?? 0, S.settings.language, 3), ""));
  list.push(readout("analysis.area", "analysis", "Kanalfläche", () => ctx.summary ? formatUnit(ctx.summary.area, "m²", S.settings.language, 3) : "–", ""));
  list.push(readout("analysis.front", "analysis", "Stirnfläche", () => ctx.summary ? formatUnit(ctx.summary.front, "m²", S.settings.language, 3) : "–", ""));
  list.push(readout("analysis.hull", "analysis", "Hüllmaß", () => ctx.hull ? `${formatLength(ctx.hull.length, S.settings.language)} × ${formatLength(ctx.hull.width, S.settings.language)} × ${formatLength(ctx.hull.depth, S.settings.language)}` : "–", ""));
  list.push(readout("analysis.frontEdge", "analysis", "Vorderkante tatsächlich", () => ctx.frontEdge !== undefined ? formatLength(ctx.frontEdge, S.settings.language) : "–", ""));
  list.push(widget("analysis.tile", "analysis", "Staudruck-Kachel", "qTile"));
  list.push(widget("analysis.sensors", "analysis", "Drucksensoren", "sensorList"));
  list.push(widget("analysis.chart", "analysis", "Diagramm", "chart"));
  list.push(widget("analysis.derived", "analysis", "Abgeleitete Größen", "derivedTiles"));

  // --- Anzeige ---
  const layerDefs = [
    ["flow", "Strömung"], ["marks", "Messmarken"], ["sensors", "Sensoren"], ["shell", "Kanalhülle"], ["vorticity", "Verwirbelungen"],
    ["liftArrow", "Auftriebspfeil"], ["pressure", "Druckfarben"], ["forces", "Kraftvektoren"], ["legend", "Farblegende"], ["gpu", "GPU-Beschleunigung"],
  ];
  for (const [key, label] of layerDefs) list.push(toggle("layer." + key, "display", label, () => !!S.layers[key], set((s, v) => { s.layers[key] = !!v; })));
  list.push(color("layer.vorticityColor", "display", "Verwirbelungsfarbe", () => S.layers.vorticityColor, set((s, v) => { s.layers.vorticityColor = v; })));
  list.push(readout("layer.gpuStatus", "display", "Status", () => ctx.gpu ? `GPU aktiv · ${ctx.renderer}` : `CPU-Modus · ${ctx.renderer}`, ""));

  // --- Visualisierungshilfen ---
  S.plumes.forEach((p, i) => {
    const g = "smoke"; const id = (k) => `plume.${p.id}.${k}`; const setP = (k) => set((s, v) => { const t = s.plumes[i]; if (t) t[k] = v; });
    list.push(select(id("mode"), g, "Betriebsmodus", SMOKE.modes.map((m) => [m, { particle: "Partikel", smoke: "Rauch" }[m]]), () => p.mode, setP("mode")));
    list.push(toggle(id("active"), g, "Rauchfahne aktiv", () => p.active, setP("active")));
    list.push(text(id("name"), g, "Name", () => p.name, setP("name")));
    list.push(range(id("x"), g, "Position X", SMOKE.positionX.min, SMOKE.positionX.max, SMOKE.positionX.step, "m", () => p.x, (v) => setP("x")(clampStep(v, 0, 8, 0.05))));
    list.push(range(id("y"), g, "Position Y", SMOKE.positionYZ.min, SMOKE.positionYZ.max, SMOKE.positionYZ.step, "m", () => p.y, (v) => setP("y")(clampStep(v, -2.5, 2.5, 0.05))));
    list.push(range(id("z"), g, "Position Z", SMOKE.positionYZ.min, SMOKE.positionYZ.max, SMOKE.positionYZ.step, "m", () => p.z, (v) => setP("z")(clampStep(v, -2.5, 2.5, 0.05))));
    list.push(range(id("nozzle"), g, "Düsen-Durchmesser", SMOKE.nozzle.min, SMOKE.nozzle.max, SMOKE.nozzle.step, "cm", () => p.nozzle, (v) => setP("nozzle")(clampStep(v, 0.5, 20, 0.1))));
    list.push(range(id("intensity"), g, "Intensität", 0, 100, 1, "%", () => p.intensity, (v) => setP("intensity")(clampStep(v, 0, 100, 1))));
    list.push(color(id("color"), g, "Farbe", () => p.color, setP("color")));
    list.push(range(id("length"), g, "Partikel-Länge", 0.1, 8, 0.1, "m", () => p.length, (v) => setP("length")(clampStep(v, 0.1, 8, 0.1))));
  });
  list.push(range("smoke.flowLength", "smoke", "Strömungslänge", SMOKE.flowLength.min, SMOKE.flowLength.max, SMOKE.flowLength.step, "cm", () => S.layers.flowLength ?? SMOKE.flowLength.default, set((s, v) => { s.layers.flowLength = clampStep(v, 1, 20, 1); })));
  list.push(widget("smoke.tabs", "smoke", "Rauchfahnen-Tabs", "plumeTabs"));

  // --- Testobjekt / Position ---
  list.push(action("position.center", "position", "Zentrieren", () => { S.workpiece.height = 0; S.workpiece.lateral = 0; state.touch(); }));
  list.push(range("position.distance", "position", "Abstand zur Windquelle", 0.15, CHANNEL.length, WORKPIECE.distance.step, "m", () => S.workpiece.distance, set((s, v) => { s.workpiece.distance = Math.round(v / 0.01) * 0.01; }), { dynamic: true }));
  list.push(range("position.height", "position", "Höhe Y", -2.5, 2.5, WORKPIECE.height.step, "m", () => S.workpiece.height, set((s, v) => { s.workpiece.height = Math.round(v / 0.01) * 0.01; }), { dynamic: true }));
  list.push(range("position.lateral", "position", "Querlage Z", -2.5, 2.5, WORKPIECE.lateral.step, "m", () => S.workpiece.lateral, set((s, v) => { s.workpiece.lateral = Math.round(v / 0.01) * 0.01; }), { dynamic: true }));

  // --- Werkstücke (je Bauteil) ---
  S.parts.forEach((part, i) => {
    const g = "part"; const id = (k) => `part.${part.id}.${k}`;
    const setP = (k) => set((s, v) => { const t = s.parts[i]; if (t) t[k] = v; });
    const locked = part.shape === "compound";
    list.push(toggle(id("active"), g, "Bauteil aktiv", () => part.active, setP("active")));
    list.push(select(id("shape"), g, "Form", PARTS.shapes.map((s) => [s, { box: "Quader", sphere: "Kugel", cylinder: "Zylinder", cone: "Kegel", import: "Import", compound: "Verbund" }[s]]), () => part.shape, setP("shape"), { disabled: locked ? PARTS.shapes : [] }));
    for (const [k, label] of [["l", "Länge"], ["b", "Breite"], ["t", "Tiefe"]]) {
      list.push(range(id(k), g, label, WORKPIECE.dim.min, WORKPIECE.dim.max, WORKPIECE.dim.step, "m", () => part.dims[k], (v) => setP("dims")({ ...part.dims, [k]: clampStep(v, 0.05, 2, 0.01) }), { disabled: locked }));
    }
    for (const [k, label] of [["x", "Position X"], ["y", "Position Y"], ["z", "Position Z"]]) {
      list.push(range(id(k), g, label, WORKPIECE.position.min, WORKPIECE.position.max, WORKPIECE.position.step, "m", () => part.position[k], (v) => setP("position")({ ...part.position, [k]: clampStep(v, -2.5, 2.5, 0.01) }), { section: "Rotation / Lage" }));
    }
    for (const [k, label] of [["x", "Rotation X"], ["y", "Rotation Y"], ["z", "Rotation Z"]]) {
      list.push(range(`part.${part.id}.rot${k}`, g, label, -180, 180, 1, "°", () => part.rotation[k], (v) => setP("rotation")({ ...part.rotation, [k]: clampStep(v, -180, 180, 1) }), { collapsed: true }));
    }
    list.push(action(id("import"), g, "3D-Modell importieren", () => state.requestModelImport(part.id), { disabled: locked }));
    list.push(action(id("remove"), g, "Bauteil entfernen", () => state.removePart(part.id), { disabled: S.parts.length < 2 }));
  });
  list.push(action("part.add", "part", "+ Bauteil", () => state.addPart(), { disabled: S.parts.length >= 4 }));
  list.push(action("part.merge", "part", "Zusammenführen", () => state.merge(), { disabled: S.parts.length < 2 }));
  list.push(action("part.split", "part", "Trennen", () => state.split(), { disabled: S.parts.length === 1 && S.parts[0].shape === "compound" ? false : true }));
  list.push(readout("part.hull", "part", "Hüllmaß", () => ctx.hull ? `${formatLength(ctx.hull.length, S.settings.language)} × ${formatLength(ctx.hull.width, S.settings.language)} × ${formatLength(ctx.hull.depth, S.settings.language)}` : "–", ""));
  list.push(widget("part.tabs", "part", "Bauteil-Tabs", "partTabs"));

  // --- Sensoren (je Sensor) ---
  S.sensors.forEach((sensor, i) => {
    const g = "sensor"; const id = (k) => `sensor.${sensor.id}.${k}`;
    const setS = (k) => set((s, v) => { const t = s.sensors[i]; if (t) t[k] = v; });
    list.push(toggle(id("active"), g, "Aktiv", () => sensor.active, setS("active")));
    list.push(toggle(id("hidden"), g, "Ausblenden", () => sensor.hidden, setS("hidden")));
    list.push(text(id("name"), g, "Name", () => sensor.name, setS("name")));
    list.push(color(id("color"), g, "Farbe", () => sensor.color, setS("color")));
    list.push(select(id("shape"), g, "Form", SENSORS.shapes.map((s) => [s, { sphere: "Kugel", cube: "Würfel", diamond: "Diamant", ring: "Ring" }[s]]), () => sensor.shape, setS("shape")));
    list.push(range(id("fontSize"), g, "Schriftgröße", SENSORS.fontSize.min, SENSORS.fontSize.max, SENSORS.fontSize.step, "px", () => sensor.fontSize, (v) => setS("fontSize")(clampStep(v, 7, 18, 1))));
    for (const [k, label] of [["x", "Sensor X"], ["y", "Sensor Y"], ["z", "Sensor Z"]]) {
      list.push(range(id(k), g, label, -2.5, 2.5, 0.01, "m", () => sensor.position[k], (v) => setS("position")({ ...sensor.position, [k]: clampStep(v, -2.5, 2.5, 0.01) })));
    }
    for (const [k, label] of [["x", "Rotation X"], ["y", "Rotation Y"], ["z", "Rotation Z"]]) {
      list.push(range(`sensor.${sensor.id}.rot${k}`, g, label, -180, 180, 1, "°", () => sensor.rotation[k], (v) => setS("rotation")({ ...sensor.rotation, [k]: clampStep(v, -180, 180, 1) }), { collapsed: true }));
    }
    list.push(readout(id("pressure"), g, "Druck Δp", () => formatUnit(sensor.measured?.dp ?? 0, "Pa", S.settings.language, 1), ""));
    list.push(readout(id("cp"), g, "Cp", () => formatNumber(sensor.measured?.cp ?? 0, S.settings.language, 3), ""));
    list.push(readout(id("localSpeed"), g, "Lokale Geschwindigkeit", () => formatUnit(sensor.measured?.speed ?? 0, "m/s", S.settings.language, 2), ""));
  });
  list.push(action("sensor.add", "sensor", "+ Sensor", () => state.addSensor(), { disabled: S.sensors.length >= 12 }));
  list.push(action("sensor.frontFace", "sensor", "Sensoren auf Stirnfläche setzen", () => state.sensorsToFront()));
  list.push(select("sensor.labelMode", "sensor", "Anzeige Name / Wert", [["name", "Name"], ["value", "Messwert"]], () => S.settings.labelMode, set((s, v) => { s.settings.labelMode = v; })));
  list.push(widget("sensor.tabs", "sensor", "Sensor-Tabs", "sensorTabs"));
  list.push(widget("sensor.list", "sensor", "Sensorliste", "sensorList"));

  return list;
}

export function paramById(catalog, id) { return catalog.find((p) => p.id === id) || null; }

export function countCatalog(catalog) { return catalog.filter((p) => p.type !== "widget").length; }

export const PANEL_DEFS = Object.freeze([
  Object.freeze({ id: "windkanal", num: "01", title: "Windkanal", sections: [
    Object.freeze({ title: "Kanal", params: ["channel.form", "channel.diameter"] }),
    Object.freeze({ title: "Status", params: ["channel.status"] }),
  ] }),
  Object.freeze({ id: "simulation", num: "02", title: "Simulation", subtitle: "Strömung + Umgebung & Takt", sections: [
    Object.freeze({ title: "Strömung", params: ["sim.speed", "sim.kmh", "sim.volumeFlow"] }),
    Object.freeze({ title: "Umgebung", params: ["sim.temperature", "sim.pressure", "sim.density", "sim.nu", "sim.status"] }),
    Object.freeze({ title: "Takt", params: ["sim.timeFactor", "sim.sampleRate"] }),
  ] }),
  Object.freeze({ id: "auswertung", num: "03", title: "Auswertung", sections: [
    Object.freeze({ title: "Staudruck", params: ["analysis.tile", "analysis.vEff", "analysis.surcharge"] }),
    Object.freeze({ title: "Drucksensoren", params: ["analysis.sensors"] }),
    Object.freeze({ title: "Druckverlauf", params: ["analysis.chart"] }),
    Object.freeze({ title: "Abgeleitete Größen", params: ["analysis.derived"] }),
  ] }),
  Object.freeze({ id: "werkstuecke", num: "04", title: "Werkstücke", sections: [
    Object.freeze({ title: "Bauteil", params: ["part.tabs", "part.hull", "part.1.active", "part.1.shape", "part.1.import", "part.1.l", "part.1.b", "part.1.t", "part.merge", "part.split", "part.add", "part.1.remove"] }),
    Object.freeze({ title: "Lage / Rotation", params: ["part.1.x", "part.1.y", "part.1.z", "part.1.rotx", "part.1.roty", "part.1.rotz"] }),
    Object.freeze({ title: "Werkstückposition", params: ["position.center", "position.distance", "analysis.frontEdge", "position.height", "position.lateral"] }),
  ] }),
  Object.freeze({ id: "messpunkte", num: "05", title: "Messpunkte", sections: [
    Object.freeze({ title: "Sensor", params: ["sensor.tabs", "sensor.1.active", "sensor.1.hidden", "sensor.labelMode", "sensor.1.name", "sensor.1.color", "sensor.1.shape", "sensor.1.fontSize", "sensor.1.rotx", "sensor.1.roty", "sensor.1.rotz", "sensor.1.x", "sensor.1.y", "sensor.1.z", "sensor.frontFace", "sensor.add", "sensor.1.pressure", "sensor.1.cp", "sensor.1.localSpeed"] }),
  ] }),
  Object.freeze({ id: "anzeige", num: "06", title: "Anzeige", sections: [
    Object.freeze({ title: "Ebenen", params: ["layer.flow", "layer.marks", "layer.sensors", "layer.shell", "layer.vorticity", "layer.vorticityColor", "layer.liftArrow", "layer.pressure", "layer.forces", "layer.legend", "layer.gpu", "layer.gpuStatus"] }),
  ] }),
  Object.freeze({ id: "visualisierung", num: "07", title: "Visualisierungshilfen", sections: [
    Object.freeze({ title: "Rauchfahne", params: ["smoke.tabs", "plume.1.mode", "plume.1.active", "plume.1.name", "plume.1.x", "plume.1.y", "plume.1.z", "plume.1.nozzle", "plume.1.intensity", "plume.1.color", "plume.1.length", "smoke.flowLength"] }),
  ] }),
]);

// Löst die panel-Param-Ids gegen den aktuellen Katalog auf (aktives Bauteil/Sensor wird ersetzt).
export function resolvePanel(def, catalog, active) {
  const ids = [];
  for (const sec of def.sections) for (const raw of sec.params) ids.push(raw);
  return ids.map((id) => {
    let id2 = id;
    if (id.startsWith("part.") && !["part.tabs", "part.hull", "part.add", "part.merge", "part.split"].includes(id)) {
      const rest = id.slice("part.".length).split(".").slice(1).join(".");
      id2 = `part.${active.part}.${rest}`;
    }
    if (id.startsWith("sensor.") && !["sensor.tabs", "sensor.list", "sensor.add", "sensor.frontFace", "sensor.labelMode"].includes(id)) {
      const rest = id.slice("sensor.".length).split(".").slice(1).join(".");
      id2 = `sensor.${active.sensor}.${rest}`;
    }
    if (id.startsWith("plume.")) {
      const rest = id.slice("plume.".length).split(".").slice(1).join(".");
      id2 = `plume.${active.plume}.${rest}`;
    }
    return paramById(catalog, id2);
  }).filter(Boolean);
}
