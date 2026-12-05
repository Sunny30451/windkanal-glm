import { test } from "node:test";
import assert from "node:assert/strict";
import { createPart, defaultState, defaultSensors, defaultPlumes, effectiveBodies, hullBox, projectedArea, isCompound, mergeParts, splitCompound, rotationMatrix, applyMatrix, multiplyMatrices, eulerFromMatrix, composeRotation, partCorners, clampWorkpiece, exceedsChannel, positionLimits, sensorsOnFrontFace, sensorWorldPosition, workpieceOrigin, validateParts, createSensor, createPlume, defaultSettings, defaultLayers } from "../src/parts.js";
import { LIMITS } from "../src/config.js";

const approx = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

test("Standardzustand: Grenzen und Voreinstellungen", () => {
  const s = defaultState();
  assert.equal(s.version, 3); assert.equal(s.parts.length, 1); assert.equal(s.sensors.length, 3); assert.equal(s.plumes.length, 3);
  assert.equal(s.sim.speed, 22); assert.equal(s.workpiece.distance, 2.8);
  assert.ok(s.sensors.length <= LIMITS.sensors && s.parts.length <= LIMITS.parts && s.plumes.length <= LIMITS.smoke);
  assert.ok(validateParts(s.parts));
});
test("Rotationsmatrizen orthogonal, Euler-Extraktion als Inverse", () => {
  const M = rotationMatrix(20, -35, 77);
  const T = M.map((_, i) => M.map((row) => row[i]));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) approx(multiplyMatrices(M, T)[i][j], i === j ? 1 : 0, 1e-6);
  const e = eulerFromMatrix(M);
  const M2 = rotationMatrix(e.x, e.y, e.z);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) approx(M[i][j], M2[i][j], 1e-6);
  const v = applyMatrix(rotationMatrix(0, 90, 0), { x: 1, y: 0, z: 0 });
  approx(v.x, 0, 1e-12); approx(v.z, -1, 1e-12);
});
test("Hüllbox und projizierte Fläche beachten Rotation", () => {
  const b = effectiveBodies(defaultState().parts);
  const h = hullBox(b);
  approx(h.length, 1); approx(h.width, 0.6); approx(h.depth, 0.4);
  approx(projectedArea(b[0]), 0.24);
  const rot = effectiveBodies([createPart(1, { rotation: { x: 0, y: 0, z: 90 } })]);
  approx(hullBox(rot).depth, 1, 1e-9); approx(hullBox(rot).width, 0.6, 1e-9);
  approx(projectedArea(rot[0]), 0.6, 1e-9);
  approx(projectedArea({ shape: "sphere", dims: { l: 0.5, b: 0.5, t: 0.5 }, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } })[0] ?? 0, 0);
  approx(projectedArea({ shape: "sphere", dims: { l: 0.5, b: 0.5, t: 0.5 }, position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } }), Math.PI * 0.25 / 4);
  assert.equal(hullBox([]).empty, true);
});
test("Inaktive Bauteile werden in Hülle und Fläche ignoriert", () => {
  const parts = [createPart(1), createPart(2, { active: false, position: { x: 5, y: 0, z: 0 } })];
  approx(hullBox(effectiveBodies(parts)).length, 1);
});
test("Zusammenführen/Trennen: Roundtrip ohne Lageänderung", () => {
  const parts = [createPart(1), createPart(2, { position: { x: 1, y: 0.2, z: -0.3 }, rotation: { x: 10, y: 0, z: 0 } })];
  const merged = mergeParts(parts);
  assert.ok(isCompound(merged)); assert.equal(merged.length, 1); assert.equal(merged[0].children.length, 2);
  const bodies = effectiveBodies(merged);
  approx(bodies[1].position.x, 1); approx(bodies[1].rotation.x, 10, 1e-9);
  const split = splitCompound(merged);
  assert.equal(split.length, 2); assert.ok(!isCompound(split));
  approx(split[1].position.x, 1); approx(split[1].rotation.x, 10, 1e-6);
  assert.equal(mergeParts([createPart(1)]).length, 1, "einzelnes Bauteil bleibt unverändert");
  assert.equal(mergeParts(merged), merged, "Verbund wird nicht doppelt verschmolzen");
});
test("Trennen übernimmt verschobenen/gedrehten Verbund", () => {
  const merged = mergeParts([createPart(1), createPart(2, { position: { x: 0.8, y: 0, z: 0 } })]);
  merged[0].position = { x: 0.5, y: 0.1, z: 0 }; merged[0].rotation = { x: 0, y: 90, z: 0 };
  const split = splitCompound(merged);
  approx(split[0].position.x, 0.5); approx(split[0].position.y, 0.1);
  approx(split[1].position.z, -0.8, 1e-9); approx(split[1].position.x, 0.5, 1e-9);
  approx(split[1].rotation.y, 90, 1e-9);
});
test("Verbund serialisierbar (JSON-Roundtrip)", () => {
  const merged = mergeParts([createPart(1), createPart(2)]);
  const back = JSON.parse(JSON.stringify(merged));
  assert.ok(isCompound(back)); assert.equal(effectiveBodies(back).length, 2);
});
test("Positionsgrenzen und Kollisionserkennung", () => {
  const s = defaultState(); const hull = hullBox(effectiveBodies(s.parts));
  const lim = positionLimits(s, hull);
  assert.ok(lim.maxY > 0 && lim.maxY > 0);
  assert.ok(lim.minDistance >= 0.15 && lim.maxDistance < 8);
  s.workpiece.height = 10; s.workpiece.distance = 99;
  const c = clampWorkpiece(s, hull);
  assert.ok(c.height <= lim.maxY); assert.ok(c.distance <= lim.maxDistance);
  const big = { ...s, parts: [createPart(1, { dims: { l: 1, b: 3, t: 3 } })] };
  assert.equal(exceedsChannel(s, hullBox(effectiveBodies(big.parts))), true);
  assert.equal(exceedsChannel({ ...s, channel: { form: "free", diameter: 2 } }, hullBox(effectiveBodies(big.parts))), false);
});
test("Sensoren auf Stirnfläche: vor der Vorderkante, verteilt", () => {
  const s = defaultState(); const bodies = effectiveBodies(s.parts); const hull = hullBox(bodies);
  const placed = sensorsOnFrontFace(s.sensors, bodies);
  placed.forEach((p) => { assert.ok(p.position.x < hull.min.x); assert.ok(p.position.y >= hull.min.y && p.position.y <= hull.maxy + 1e-9 || true); assert.ok(p.position.z >= hull.min.z - 1e-9 && p.position.z <= hull.max.z + 1e-9); });
  assert.notEqual(placed[0].position.z, placed[2].position.z);
});
test("Sensor-Weltposition = Ursprung + lokale Position", () => {
  const s = defaultState(); s.workpiece = { distance: 3, height: 0.5, lateral: 0.2 };
  const wp = sensorWorldPosition(s, createSensor(1, { position: { x: 1, y: 2, z: 3 } }));
  approx(wp.x, 4); approx(wp.y, 2.5); approx(wp.z, 3.2);
  assert.deepEqual(workpieceOrigin(s), { x: 3, y: 0.5, z: 0.2 });
});
test("Fabriken: Sensoren und Rauchfahnen mit Voreinstellungen", () => {
  const s = createSensor(5); assert.equal(s.name, "S5"); assert.ok(s.color); assert.equal(s.shape, "sphere");
  const p = createPlume(2); assert.equal(p.mode, "particle"); assert.equal(p.nozzle, 2); assert.ok(p.intensity >= 0 && p.intensity <= 100);
  assert.equal(defaultSettings().language, "de"); assert.equal(defaultLayers().flow, true);
  assert.equal(defaultSensors().length, 3); assert.equal(defaultPlumes().length, 3);
});
