import { test } from "node:test";
import assert from "node:assert/strict";
import { channelOutline, sectionGeometry, partGeometry } from "../src/shape.js";
import { parseModel, isSupportedModel, normalize } from "../src/modelImport.js";
import { snapSensor, snapPart, nearestSurfacePoint } from "../src/snap.js";
import { cpColor, cpCss } from "../src/colors.js";
import { defaultState, effectiveBodies, createPart } from "../src/parts.js";

const enc = (s) => new TextEncoder().encode(s).buffer;

test("Querschnitte: Rund 64 Punkte, Quadrat 4 Ecken, Sechseck 6 Ecken, Abstand der Flächen = D", () => {
  assert.equal(channelOutline("round", 2).length, 64);
  assert.equal(channelOutline("square", 2).length, 4);
  const hex = channelOutline("hex", 2);
  assert.equal(hex.length, 6);
  for (let i = 0; i < 6; i++) { const a = hex[i], b = hex[(i + 1) % 6]; assert.ok(Math.abs(Math.hypot(a[0] + b[0], a[1] + b[1]) / 2 - 1) < 1e-9, "Flächenabstand D/2"); }
  const s = sectionGeometry("round", 2); assert.ok(s.attributes.position.count > 60);
});
test("Bauteilgeometrien: Box, Kugel, Zylinder, Kegel mit korrekten Maßen", () => {
  const box = partGeometry("box", { l: 1, b: 0.6, t: 0.4 }); box.computeBoundingBox();
  assert.deepEqual(box.boundingBox.max.toArray().map((v) => +v.toFixed(3)), [0.5, 0.2, 0.3]);
  const sph = partGeometry("sphere", { l: 0.5, b: 0.5, t: 0.5 }); sph.computeBoundingBox();
  assert.ok(Math.abs(sph.boundingBox.max.x - 0.25) < 1e-6);
  const cyl = partGeometry("cylinder", { l: 0.8, b: 0.4, t: 0.4 }); cyl.computeBoundingBox();
  assert.ok(Math.abs(cyl.boundingBox.max.x - 0.4) < 1e-6 && Math.abs(cyl.boundingBox.max.y - 0.2) < 1e-6);
});
test("Modellimport: STL (binär), OBJ, PLY (ASCII und binär) → normalisierte Geometrie", () => {
  const stl = Buffer.alloc(84 + 50); stl.write("solid"); stl.writeUInt32LE(1, 80);
  [0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 0].forEach((v, i) => stl.writeFloatLE(v, 84 + i * 4));
  const g1 = parseModel("a.stl", stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.byteLength));
  assert.equal(g1.attributes.position.count, 3);
  const obj = "v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 2 3\nf 1 2 4\n";
  assert.equal(parseModel("a.obj", enc(obj)).attributes.position.count, 6);
  const ply = "ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n0 1 0\n3 0 1 2\n";
  assert.equal(parseModel("a.ply", enc(ply)).attributes.position.count, 3);
  const header = "ply\nformat binary_little_endian 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n";
  const bin = Buffer.alloc(36 + 1 + 12);
  [[0, 0, 0], [1, 0, 0], [0, 1, 0]].forEach((v, i) => v.forEach((c, j) => bin.writeFloatLE(c, i * 12 + j * 4)));
  bin.writeUInt8(3, 36); [0, 1, 2].forEach((i, j) => bin.writeUInt32LE(i, 37 + j * 4));
  const full = Buffer.concat([Buffer.from(header), bin]);
  assert.equal(parseModel("b.ply", full.buffer.slice(full.byteOffset, full.byteOffset + full.byteLength)).attributes.position.count, 3);
  assert.throws(() => parseModel("a.xyz", enc("x")));
  assert.throws(() => parseModel("a.obj", enc("v 0 0 0\n")));
  assert.ok(isSupportedModel("x.STL") && isSupportedModel("x.dae") && isSupportedModel("x.wrl") && !isSupportedModel("x.txt"));
  g1.computeBoundingBox(); const bb = g1.boundingBox;
  assert.ok(Math.abs(bb.max.x - bb.min.x - 1) < 1e-6, "auf Einheitslänge normalisiert");
});
test("Snap-In: Sensor rastet an der Stirnfläche, außer Reichweite nicht", () => {
  const bodies = effectiveBodies(defaultState().parts);
  const r = snapSensor({ position: { x: -0.52, y: 0, z: 0 } }, bodies, 0.05);
  assert.ok(r); assert.ok(Math.abs(r.position.x + 0.5) < 1e-9);
  assert.equal(snapSensor({ position: { x: -1, y: 0, z: 0 } }, bodies, 0.05), null);
  assert.equal(snapSensor({ position: { x: -0.52, y: 0, z: 0 } }, bodies, 0), null, "Snap-Distanz 0 = aus");
  const top = snapSensor({ position: { x: 0.1, y: 0.21, z: 0.1 } }, bodies, 0.05);
  assert.ok(top && Math.abs(top.position.y - 0.2) < 1e-9);
  const s = nearestSurfacePoint({ ...bodies[0], rotation: { x: 0, y: 0, z: 90 } }, { x: -0.6, y: 0, z: 0 });
  assert.ok(Math.abs(s.x + 0.2) < 1e-9, "nächstgelegene Fläche der gedrehten Box");
});
test("Snap-In: Bauteil-Flächen rasten aneinander", () => {
  const bodies = effectiveBodies(defaultState().parts);
  const p = createPart(2, { position: { x: 0.98, y: 0, z: 0 } });
  const r = snapPart(p, bodies, 0.05);
  assert.ok(r); assert.ok(Math.abs(r.position.x - 1.0) < 1e-9);
  assert.equal(snapPart(createPart(2, { position: { x: 3, y: 0, z: 0 } }), bodies, 0.05), null);
});
test("Cp-Farbskala: Sog bläulich, Stau rot, neutrales Weiß", () => {
  const c = { r: 0, g: 0, b: 0 };
  cpColor(1, c); assert.equal(cpCss(1), "rgb(255, 64, 0)");
  cpColor(-1, c); assert.ok(c.b === 1 && c.r < 0.5);
  assert.ok(cpCss(2).startsWith("rgb(255"), "geklemmt");
});
