// Snap-In für Werkstücke und Sensoren: rastet bis zu 5 cm an Werkstückoberflächen bzw. Sensoren ein.
import { rotationMatrix, applyMatrix, hullBox } from "./parts.js";

const DEG = Math.PI / 180;

// Nächster Punkt auf der Oberfläche eines Körpers (lokale Frame-Transformation, Hüllflächen bzw. Kugel).
export function nearestSurfacePoint(body, point) {
  const M = rotationMatrix(body.rotation.x, body.rotation.y, body.rotation.z);
  const local = applyMatrix(transpose(M), { x: point.x - body.position.x, y: point.y - body.position.y, z: point.z - body.position.z });
  const { l, b, t } = body.dims;
  let lp;
  if (body.shape === "sphere") {
    const r = l / 2; const d = Math.hypot(local.x, local.y, local.z) || 1;
    lp = { x: local.x / d * r, y: local.y / d * r, z: local.z / d * r };
  } else if (body.shape === "cylinder" || body.shape === "cone") {
    const r = b / 2; const d = Math.hypot(local.y, local.z) || 1;
    lp = { x: Math.max(-l / 2, Math.min(l / 2, local.x)), y: local.y / d * r, z: local.z / d * r };
  } else {
    lp = { x: Math.max(-l / 2, Math.min(l / 2, local.x)), y: Math.max(-t / 2, Math.min(t / 2, local.y)), z: Math.max(-b / 2, Math.min(b / 2, local.z)) };
  }
  const world = applyMatrix(M, lp);
  return { x: world.x + body.position.x, y: world.y + body.position.y, z: world.z + body.position.z, local, lp };
}

function transpose(M) { return [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]]; }

// Sensor-Snap: liefert gerastete Position oder null.
export function snapSensor(sensor, bodies, maxDistance) {
  let best = null, bestD = Infinity;
  for (const b of bodies) {
    const s = nearestSurfacePoint(b, sensor.position);
    const d = Math.hypot(s.x - sensor.position.x, s.y - sensor.position.y, s.z - sensor.position.z);
    if (d < bestD) { bestD = d; best = s; }
  }
  if (best && bestD <= maxDistance && bestD > 0) return { position: { x: best.x, y: best.y, z: best.z }, distance: bestD };
  return null;
}

// Bauteil-Snap: Flächen an Flächen (Achsen-Ausrichtung), wenn der Abstand unter der Schwelle liegt.
export function snapPart(part, others, maxDistance) {
  let best = null, bestD = Infinity;
  for (const o of others) {
    const box = o.dims; const a = part.dims;
    for (const axis of ["x", "y", "z"]) {
      const halfA = axis === "x" ? a.l / 2 : axis === "y" ? a.t / 2 : a.b / 2;
      const halfO = axis === "x" ? box.l / 2 : axis === "y" ? box.t / 2 : box.b / 2;
      for (const sign of [-1, 1]) {
        const target = o.position[axis] + sign * (halfO + halfA);
        const d = Math.abs(part.position[axis] - target);
        if (d < bestD && d < maxDistance) { bestD = d; best = { axis, value: target }; }
      }
    }
  }
  if (best) return { ...part, position: { ...part.position, [best.axis]: best.value } };
  return null;
}
