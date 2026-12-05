import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCatalog, PANEL_DEFS, resolvePanel, countCatalog, GROUPS, paramById } from "../src/params.js";
import { defaultState, defaultParts } from "../src/parts.js";
import { airState, summarize } from "../src/physics.js";

function makeView() {
  const state = defaultState();
  const calls = [];
  const view = { state, touch: () => calls.push("touch"), requestModelImport: (id) => calls.push("import:" + id), removePart: (id) => calls.push("rm:" + id), addPart: () => calls.push("add"), merge: () => calls.push("merge"), split: () => calls.push("split"), addSensor: () => calls.push("sensor"), sensorsToFront: () => calls.push("front") };
  return { view, calls };
}
function ctx() {
  const s = defaultState(); const parts = defaultParts();
  return { air: airState(20, 1013), summary: { q: 300, vEff: 23, surcharge: 0.05, beta: 0.05, re: 1.4e6, drag: 100, cL: 0, volumeFlow: 69, mach: 0.07, area: 3.14, front: 0.24 }, hull: { length: 1, width: 0.6, depth: 0.4 }, frontEdge: 2.3 };
}

test("Katalog: ≥ 140 Parameter, alle Gruppen vertreten", () => {
  const { view } = makeView();
  const c = buildCatalog(view, ctx());
  assert.ok(countCatalog(c) >= 140, "non-widget params " + countCatalog(c));
  for (const g of GROUPS) assert.ok(c.some((p) => p.group === g.id), g.id);
  assert.equal(new Set(c.map((p) => p.id)).size, c.length);
});
test("Katalog: get/set-Roundtrip für Bereiche, Schalter, Auswahlen", () => {
  const { view } = makeView();
  const c = buildCatalog(view, ctx());
  const p = paramById(c, "sim.speed");
  p.set(55.5); assert.equal(view.state.sim.speed, 55.5); assert.equal(p.get(), 55.5);
  p.set(999); assert.equal(p.get(), 70, "geklemmt am Maximum"); p.set(-3); assert.equal(p.get(), 0);
  paramById(c, "channel.form").set("hex"); assert.equal(view.state.channel.form, "hex");
  paramById(c, "layer.pressure").set(true); assert.equal(view.state.layers.pressure, true);
  paramById(c, "sensor.1.name").set("Heck"); assert.equal(view.state.sensors[0].name, "Heck");
  paramById(c, "plume.1.nozzle").set(7.3); assert.equal(view.state.plumes[0].nozzle, 7.3);
  assert.equal(paramById(c, "plume.1.nozzle").get(), 7.3);
  paramById(c, "part.1.rotz").set(-15); assert.equal(view.state.parts[0].rotation.z, -15);
  paramById(c, "settings.language").set("en"); assert.equal(view.state.settings.language, "en");
  assert.equal(paramById(c, "nicht.vorhanden"), null);
});
test("Aktionen rufen App-Funktionen; Sensoren/Bauteile wachsen mit dem Zustand", () => {
  const { view, calls } = makeView();
  view.state.sensors.push({ id: 4, name: "S4", active: true, hidden: false, color: "#fff", shape: "cube", fontSize: 11, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } });
  view.state.parts.push({ id: 2, name: "B2", shape: "sphere", active: true, dims: { l: 0.5, b: 0.5, t: 0.5 }, position: { x: 1, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, children: null });
  const c = buildCatalog(view, ctx());
  assert.ok(paramById(c, "sensor.4.color")); assert.ok(paramById(c, "part.2.l"));
  paramById(c, "part.merge").run(); assert.deepEqual(calls, ["merge"]);
  paramById(c, "sensor.frontFace").run(); assert.equal(calls[1], "front");
  assert.equal(paramById(c, "part.2.import").disabled, false);
});
test("Readouts reagieren auf Kontext", () => {
  const { view } = makeView();
  const c = buildCatalog(view, ctx());
  assert.equal(paramById(c, "analysis.q").get(), "300,0 Pa");
  assert.match(paramById(c, "analysis.re").get(), /Mio\./);
  assert.equal(paramById(c, "analysis.cL").get(), "0,000");
});
test("Panel-Definitionen: 7 eingebaute Panels, Abschnitte lösen sich auf", () => {
  assert.equal(PANEL_DEFS.length, 7);
  const { view } = makeView();
  const c = buildCatalog(view, ctx());
  for (const def of PANEL_DEFS) {
    const r = resolvePanel(def, c, { part: 1, sensor: 1, plume: 1 });
    assert.equal(r.length, def.sections.reduce((n, s) => n + s.params.length, 0), def.id);
    assert.ok(r.every(Boolean));
  }
  const r2 = resolvePanel(PANEL_DEFS.find((d) => d.id === "messpunkte"), c, { part: 1, sensor: 2, plume: 1 });
  assert.ok(r2.some((p) => p.id === "sensor.2.name"));
});
test("Summary im Katalog-Kontext konsistent", () => {
  const { view } = makeView();
  const state = view.state; state.channel.form = "free";
  const parts = defaultParts();
  const sum = summarize({ ...state, hull: { length: 1 }, bodies: [] }, airState(20, 1013));
  assert.equal(sum.beta, 0);
});
