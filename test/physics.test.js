import { test } from "node:test";
import assert from "node:assert/strict";
import { airState, channelArea, blockageRatio, effectiveVelocity, blockageSurcharge, stagnationPressure, reynolds, pressureCoefficient, volumeFlow, dragForce, liftForce, totalLiftCoefficient, summarize, turbulence, coefficientsFor, speedOfSound, machNumber } from "../src/physics.js";
import { defaultState, effectiveBodies, projectedArea } from "../src/parts.js";

const approx = (a, b, rel = 1e-3, _msg) => assert.ok(Math.abs(a - b) <= rel * Math.max(1e-12, Math.abs(b)), `${a} ≈ ${b}`);

test("Luftzustand bei 20 °C / 1013 hPa (IUPAC-Näherung)", () => {
  const a = airState(20, 1013);
  approx(a.rho, 1.204, 0.005);
  approx(a.mu, 1.81e-5, 0.01);
  approx(a.nu, 1.51e-5, 0.01);
  assert.equal(a.T, 293.15); approx(a.p, 101300, 1e-9);
});
test("Dichte sinkt mit der Temperatur, Zähigkeit steigt (Sutherland)", () => {
  const cold = airState(-10, 1013), hot = airState(50, 1013);
  assert.ok(cold.rho > hot.rho); assert.ok(hot.mu > cold.mu);
  const low = airState(20, 850); assert.ok(low.rho < airState(20, 1013).rho);
});
test("Kanalflächen: Rund π/4 D², Quadrat D², Sechseck (√3/2) D²", () => {
  approx(channelArea("round", 2), Math.PI, 1e-12);
  approx(channelArea("square", 2), 4, 1e-12);
  approx(channelArea("hex", 2), 2 * Math.sqrt(3), 1e-12);
  approx(channelArea("free", 2), 4);
});
test("Blockage: freies Gelände ohne Korrektur, gedeckelt bei 45 %", () => {
  assert.equal(blockageRatio(1, 4, "free"), 0);
  approx(blockageRatio(1, 4, "round"), 0.25);
  approx(effectiveVelocity(20, 0.25), 20 / 0.75);
  approx(effectiveVelocity(20, 0.8), 20 / 0.55);
  approx(effectiveVelocity(20, 0), 20);
  approx(blockageSurcharge(0), 0); approx(blockageSurcharge(0.25), 1 / 0.75 - 1);
});
test("Staudruck, Reynolds, Cp, Volumenstrom", () => {
  approx(stagnationPressure(1.2, 10), 60);
  approx(reynolds(10, 1, 1.5e-5), 6.6667e5);
  assert.equal(reynolds(10, 1, 0), 0);
  assert.equal(pressureCoefficient(0, 10), 1);
  approx(pressureCoefficient(20, 10), -3);
  assert.equal(pressureCoefficient(5, 0), 0);
  approx(volumeFlow(3, 2), 6);
});
test("Beiwerte und Widerstand F = q Σ cD A", () => {
  const bodies = effectiveBodies(defaultState().parts).map((b) => ({ ...b, frontArea: projectedArea(b) }));
  const q = 500;
  approx(dragForce(q, bodies), q * 1.05 * 0.24);
  assert.equal(coefficientsFor("kugel").cD, 0.9, "unbekannte Form → Import-Beiwert");
  assert.equal(coefficientsFor("sphere").cLmax, 0);
});
test("Auftrieb c_L = c_L,max · sin(2α): positiv bei positivem Anströmwinkel", () => {
  const mk = (z) => [{ shape: "box", active: true, frontArea: 0.24, rotationDeg: { z } }];
  assert.ok(liftForce(500, mk(5)) > 0);
  assert.ok(liftForce(500, mk(-5)) < 0);
  assert.equal(liftForce(500, mk(0)), 0);
  assert.ok(Math.abs(liftForce(500, mk(90))) < 1e-9, "sin(180°)=0");
  assert.ok(Math.abs(liftForce(500, mk(45))) > Math.abs(liftForce(500, mk(5))), "Maximum bei 45°");
  approx(totalLiftCoefficient(mk(45)), 0.62);
  assert.equal(liftForce(500, [{ shape: "sphere", active: true, frontArea: 1, rotationDeg: { z: 10 } }]), 0);
});
test("Summary: Blockage-Warnung ab 10 %, Volumenstrom, Mach", () => {
  const s = defaultState();
  const bodies = effectiveBodies(s.parts).map((b) => ({ ...b, frontArea: projectedArea(b) }));
  const air = airState(20, 1013);
  const sum = summarize({ ...s, bodies, hull: { length: 1 } }, air);
  approx(sum.beta, 0.24 / Math.PI);
  assert.equal(sum.warn, false);
  approx(sum.vEff, 22 / (1 - sum.beta));
  approx(sum.volumeFlow, 22 * Math.PI);
  assert.ok(sum.re > 1e6 && sum.re < 2e6);
  assert.ok(sum.mach < 0.1);
  const narrow = { ...s, channel: { form: "square", diameter: 0.9 }, bodies, hull: { length: 1 } };
  assert.equal(summarize(narrow, air).warn, true);
});
test("Turbulenz deterministisch, beschränkt und zeitabhängig", () => {
  assert.equal(turbulence(1, 2.5, 0.05), turbulence(1, 2.5, 0.05));
  for (let t = 0; t < 10; t += 0.1) assert.ok(Math.abs(turbulence(3, t)) <= 1.0001);
  assert.notEqual(turbulence(1, 1), turbulence(1, 2));
});
test("Schallgeschwindigkeit und Machzahl", () => { approx(speedOfSound(20), 343.1, 0.003); approx(machNumber(34.3, 20), 0.1, 0.003); });
