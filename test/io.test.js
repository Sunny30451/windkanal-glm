import { test } from "node:test";
import assert from "node:assert/strict";
import { buildExport, validateImport, applyImport, IMPORT_AREAS } from "../src/io.js";
import { defaultState, isCompound, mergeParts, createPart, defaultPlumes } from "../src/parts.js";
import { APP } from "../src/config.js";

function layout() {
  const panels = [{ id: "windkanal", title: "Windkanal", builtin: true, params: [], visible: true, window: "main" }];
  return { panels, windows: [{ id: "main", title: "Hauptfenster", panels: ["windkanal"], active: "windkanal", x: 0, y: 0, w: 380, h: 600 }], zOrder: ["main"] };
}
test("Export trägt Formatkennung, Version 3, Zeitstempel und alle vier Bereiche", () => {
  const s = defaultState(); const ex = buildExport(s, layout());
  assert.equal(ex.format, APP.exportFormat); assert.equal(ex.version, 3); assert.match(ex.timestamp, /^\d{4}-\d{2}-\d{2}T/);
  for (const k of IMPORT_AREAS) assert.ok(k === "layout" ? ex.layout : ex[k], k);
  assert.equal(ex.sensors.length, 3); assert.ok(!("measured" in ex.sensors[0]));
});
test("Validierung: falsche Kennung, falsche Version, kein Objekt", () => {
  const ex = buildExport(defaultState(), layout());
  assert.equal(validateImport(ex), null);
  assert.equal(validateImport({ ...ex, format: "x" }), "Ungültige Formatkennung");
  assert.equal(validateImport({ ...ex, version: 2 }), "Unbekannte Version");
  assert.equal(validateImport(null), "Ungültiges Format");
  assert.throws(() => applyImport(defaultState(), layout(), { format: "x" }), /Formatkennung/);
});
test("Import vollständig: Verbund, Sensoren, Werkstückposition überleben Roundtrip", () => {
  const s = defaultState();
  s.parts = mergeParts([createPart(1), createPart(2, { position: { x: 0.8, y: 0, z: 0 } })]);
  s.parts[0].position.x = 0.3;
  s.workpiece.distance = 4.2; s.sensors[0].name = "Heck";
  const ex = JSON.parse(JSON.stringify(buildExport(s, layout())));
  const target = defaultState(); const L = layout();
  applyImport(target, L, ex);
  assert.ok(isCompound(target.parts)); assert.equal(target.parts[0].children.length, 2); assert.equal(target.parts[0].position.x, 0.3);
  assert.equal(target.workpiece.distance, 4.2); assert.equal(target.sensors[0].name, "Heck");
});
test("Import selektiv: nur Sensoren übernehmen, Objekte unangetastet", () => {
  const src = defaultState(); src.sim.speed = 50; src.sensors[0].name = "Neu";
  const ex = buildExport(src, layout());
  const t = defaultState(); t.sim.speed = 11;
  applyImport(t, layout(), ex, { settings: false, layout: false, objects: false, sensors: true });
  assert.equal(t.sim.speed, 11); assert.equal(t.sensors[0].name, "Neu");
  applyImport(t, layout(), ex, { settings: false, layout: false, objects: true, sensors: false });
  assert.equal(t.sim.speed, 50);
});
test("Layout-Import: eigene Panels bleiben, fehlende Fensterreferenzen werden ins Hauptfenster geroutet", () => {
  const src = defaultState(); const L = layout();
  L.panels.push({ id: "p1", title: "Eigen", builtin: false, params: ["sim.speed"], visible: true, window: "main" });
  L.windows.push({ id: "w1", title: "Fenster 2", panels: ["p1"], active: "p1", x: 10, y: 10, w: 300, h: 300 });
  L.zOrder.push("w1");
  const ex = buildExport(src, L);
  const t = defaultState(); const T = layout();
  applyImport(t, T, ex);
  assert.ok(T.panels.some((p) => p.id === "p1")); assert.equal(T.windows.length, 2); assert.equal(T.windows[1].panels[0], "p1");
  const ex2 = JSON.parse(JSON.stringify(ex)); ex2.layout.windows = [ex2.layout.windows[0]];
  const T2 = layout(); T2.panels.push({ id: "p1", title: "Eigen", builtin: false, params: [], visible: true, window: "w1" });
  applyImport(defaultState(), T2, ex2);
  assert.equal(T2.panels.find((p) => p.id === "p1").window, "main");
});
test("Sensoren werden auf 12 begrenzt und mit Positions-/Rotationsdefaults ergänzt", () => {
  const s = defaultState();
  const many = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: "S" + i, color: "#fff" }));
  const ex = { ...buildExport(s, layout()), sensors: many };
  applyImport(s, layout(), ex, { settings: false, layout: false, objects: false, sensors: true });
  assert.equal(s.sensors.length, 12); assert.deepEqual(s.sensors[0].position, { x: 0, y: 0, z: 0 });
  assert.equal(defaultPlumes().length, 3);
});
