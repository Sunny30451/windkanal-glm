// Kanalquerschnitte und -flächen (Geometrie).
import * as THREE from "three";

export function channelOutline(form, D, segments = 64) {
  if (form === "square") {
    const h = D / 2;
    return [[h, h], [h, -h], [-h, -h], [-h, h]];
  }
  if (form === "hex") {
    const r = D / 2 / Math.cos(Math.PI / 6); // Eckenradius bei gegebenem Abstand der Flächen
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + i * Math.PI / 3;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    return pts;
  }
  const r = D / 2;
  const pts = [];
  for (let i = 0; i < segments; i++) {
    const a = i / segments * Math.PI * 2;
    pts.push([r * Math.cos(a), r * Math.sin(a)]);
  }
  return pts;
}

// Querschnittsfläche als Three-Mesh (in der y/z-Ebene, Normal +x).
export function sectionGeometry(form, D) {
  const pts = channelOutline(form, D);
  const shape = new THREE.Shape(pts.map(([y, z]) => new THREE.Vector2(z, y)));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateY(Math.PI / 2); // Ebene x=0, Normal in +x
  return geo;
}

export function sectionWireframe(form, D) {
  const pts = channelOutline(form, D).map(([y, z]) => new THREE.Vector3(0, y, z));
  const geo = new THREE.BufferGeometry().setFromPoints(pts.concat([pts[0]]));
  return geo;
}

export function makeNozzleGeometry(radius, length = 0.5, segments = 32) {
  return new THREE.CylinderGeometry(radius, radius * 1.35, length, segments, 1, true).rotateZ(Math.PI / 2);
}

export function makeGroundGeometry(half = 6) {
  return new THREE.PlaneGeometry(half * 2, half * 2).rotateX(-Math.PI / 2);
}

// Quader-, Kugel-, Zylinder- und Kegelgeometrie für Bauteile (x = Länge, y = Tiefe, z = Breite).
export function partGeometry(shape, dims, detail = "medium") {
  const [l, b, t] = [dims.l, dims.b, dims.t];
  const seg = detail === "low" ? 12 : detail === "high" ? 48 : detail === "ultra" ? 96 : 24;
  switch (shape) {
    case "sphere":
      return new THREE.SphereGeometry(l / 2, seg, seg / 2);
    case "cylinder":
      return new THREE.CylinderGeometry(b / 2, b / 2, l, seg, 1, false).rotateZ(Math.PI / 2);
    case "cone":
      return new THREE.ConeGeometry(b / 2, l, seg, 1, false).rotateZ(Math.PI / 2); // Spitze gegen die Strömung (−x)
    default:
      return new THREE.BoxGeometry(l, t, b, 8, 6, 8);
  }
}
