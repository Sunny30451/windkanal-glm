import { test } from "node:test";
import assert from "node:assert/strict";
import { FlowField, smoothstep } from "../src/flowfield.js";
import { defaultState, effectiveBodies, workpieceOrigin } from "../src/parts.js";

function field(U = 22, halfHeight = 1) {
  const s = defaultState();
  const f = new FlowField({ nx: 120, ny: 48 });
  f.setGeometry({ length: 8, halfHeight, U, bodies: effectiveBodies(s.parts), origin: workpieceOrigin(s) });
  return f;
}
const out = { u: 0, v: 0, w: 0, speed: 0, shear: 0, inside: false };
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b} ± ${tol}`);

test("Einlass weit vor dem Körper: u = U, keine Querströmung", () => {
  const f = field();
  f.sample(0.1, 0.6, 0, 0, out); near(out.u, 22, 0.6); near(out.v, 0, 0.1);
  f.sample(0.1, -0.6, 0, 0, out); near(out.u, 22, 0.6);
});
test("Staupunkt vor dem Körper: Geschwindigkeit ≈ 0, Cp ≈ 1", () => {
  const f = field();
  const sp = f.speedAt(2.79, 0.1, 0, 0);
  assert.ok(sp < 0.2 * 22, "speed " + sp);
  assert.ok(f.speedAt(2.8, 0.1, 0, 0) < 1e-3, "im Körper ruht die Strömung");
});
test("Beschleunigung über dem Körper (Kontinuität): u > U", () => {
  const f = field();
  const uTop = f.speedAt(2.8, 0.37, 0, 0);
  assert.ok(uTop > 22 * 1.1 && uTop < 22 * 1.6, "u_top " + uTop);
});
test("Feld skaliert linear mit U (Potenzialströmung)", () => {
  const a = field(22).speedAt(2.8, 0.37, 0, 0) / 22;
  const b = field(40).speedAt(2.8, 0.37, 0, 0) / 40;
  near(a, b, 1e-6);
});
test("Divergenzfrei: closed loop flux ≈ 0 um ein freies Volumenelement", () => {
  const f = field();
  const dx = 0.1; const x = 1.4, y = 0.7;
  let flux = 0;
  const pts = [[x - dx, y], [x, y + dx], [x + dx, y], [x, y - dx]];
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let i = 0; i < 4; i++) { f.sample(pts[i][0], pts[i][1], 0, 0, out); flux += (out.u * dirs[i][0] + out.v * dirs[i][1]) * dx; }
  assert.ok(Math.abs(flux) / (dx * 22) < 0.05, "flux " + flux);
});
test("Nachlauf: Impulsdefizit und Rückströmung direkt hinter dem Körper", () => {
  const f = field();
  const core = f.speedAt(3.35, 0.1, 0, 0);
  const uCore = (f.sample(3.35, 0.1, 0, 0, out), out.u);
  assert.ok(uCore < 0.5 * 22, "u_wake " + uCore);
  assert.ok(f.sample(3.45, 0.1, 0, 0, out).u < 0, "Rückströmung im Rezirkulationskern");
  assert.ok(f.sample(3.35, 0.9, 0, 0, out).u > 0.8 * 22, "außerhalb des Nachlaufs fast ungestört");
});
test("Instationäre Querströmung: v ändert sich mit der Zeit", () => {
  const f = field();
  f.sample(3.6, 0.3, 0, 0, out); const v1 = out.v;
  f.sample(3.6, 0.3, 0, 0.7, out); const v2 = out.v;
  assert.notEqual(v1, v2);
});
test("z-Abblendung: seitlich vom Körper ungestörte Strömung, Body-Maske nur im Körperbereich", () => {
  const f = field();
  assert.ok(f.speedAt(2.8, 0.37, 1.2, 0) < 22.05 && f.speedAt(2.8, 0.37, 1.2, 0) > 21.9);
  assert.equal(f.isInside(2.8, 0.1, 0), true);
  assert.equal(f.isInside(2.8, 0.1, 2), false);
  assert.equal(f.isInside(5, 0.1, 0), false);
});
test("pushOutside verschiebt Punkte aus der Kontur, Feld bleibt lösbar bei U = 0", () => {
  const f = field();
  const [x, y] = f.pushOutside(2.9, 0.1, 0);
  assert.equal(f.isInside(x, y, 0), false);
  const g = new FlowField({ nx: 40, ny: 20 });
  g.setGeometry({ length: 8, halfHeight: 1, U: 0, bodies: [], origin: { x: 2.8, y: 0, z: 0 } });
  g.sample(3, 0.1, 0, 0, out); assert.equal(out.speed, 0);
  assert.equal(g.bodies.length, 0);
});
test("smoothstep und Textur (RGBA8) korrekt dimensioniert", () => {
  assert.equal(smoothstep(0, 1, 0), 0); assert.equal(smoothstep(0, 1, 1), 1); assert.equal(smoothstep(0, 1, -1), 0);
  const f = field();
  const d = f.textureData();
  assert.equal(d.length, 120 * 48 * 4);
  assert.ok([...d].every((v) => v >= 0 && v <= 255));
});
