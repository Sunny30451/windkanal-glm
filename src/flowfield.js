// Hindernis-auflösendes Strömungsfeld: Laplace-Gleichung für die Stromfunktion um die tatsächliche Geometrie
// (Undurchdringlichkeitsbedingung am Körper, Wände als Stromlinien), überlagert mit Rezirkulation,
// Impulsdefizit und instationärer Querströmung im Nachlauf. Das Feld wird als Textur für den GPU-Pfad bereitgestellt.
import * as THREE from "three";
import { rotationMatrix } from "./parts.js";

const DEG = Math.PI / 180;

export class FlowField {
  constructor({ nx = 160, ny = 64 } = {}) {
    this.nx = nx; this.ny = ny;
    this.length = 8; this.halfHeight = 1.0;
    this.U = 1;
    this.psi = new Float32Array(nx * ny);
    this.u = new Float32Array(nx * ny);
    this.v = new Float32Array(nx * ny);
    this.shear = new Float32Array(nx * ny);
    this.mask = new Uint8Array(nx * ny);
    this.bodies = [];
    this.origin = { x: 2.8, y: 0.1, z: 0 };
    this.texture = null;
    this.version = 0;
    this.wake = { back: 0, height: 0.4, length: 1, center: 0.1, halfWidthZ: 0.3 };
    this.solved = false;
  }

  // Körper im Werkstück-Bezugssystem + Ursprung (Welt) setzen; löst die Potenzialströmung neu.
  setGeometry({ length, halfHeight, U, bodies, origin }) {
    this.length = length; this.halfHeight = halfHeight; this.U = U;
    this.bodies = bodies.filter((b) => b.active !== false);
    this.origin = { ...origin };
    this.solve();
  }

  dx() { return this.length / (this.nx - 1); }
  dy() { return (2 * this.halfHeight) / (this.ny - 1); }

  xOf(i) { return i * this.dx(); }
  yOf(j) { return -this.halfHeight + j * this.dy(); }
  iOf(x) { return x / this.dx(); }
  jOf(y) { return (y + this.halfHeight) / this.dy(); }

  // Seitenprofil (x/y) eines Körpers: Punkt invers gedreht (Nickung um z), Gierung staucht x.
  insideBody(body, x, y) {
    const dx = x - (this.origin.x + body.position.x);
    const dy = y - (this.origin.y + body.position.y);
    const rot = body.rotation ?? { x: 0, y:0, z: 0 };
    const c = Math.cos(-rot.z * DEG), s = Math.sin(-rot.z * DEG);
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    const yaw = Math.abs(Math.cos(rot.y * DEG));
    const lx2 = yaw > 0.2 ? lx / yaw : lx * 5;
    const { l, b, t } = body.dims;
    switch (body.shape) {
      case "sphere": return lx2 * lx2 + ly * ly <= (l / 2) * (l / 2);
      case "cylinder": return Math.abs(lx2) <= l / 2 && Math.abs(ly) <= b / 2;
      case "cone": { // Spitze gegen −x, Radius wächst nach +x
        if (lx2 < -l / 2 || lx2 > l / 2) return false;
        const r = (b / 2) * (lx2 + l / 2) / l;
        return Math.abs(ly) <= r;
      }
      default: return Math.abs(lx2) <= l / 2 && Math.abs(ly) <= t / 2;
    }
  }

  bodyBounds() {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxAbsZ = 0;
    for (const b of this.bodies) {
      const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sy) => ({ x: sx * b.dims.l / 2, y: sy * b.dims.t / 2 })));
      const rot = b.rotation?.z ?? 0; const c = Math.cos(rot * DEG), s = Math.sin(rot * DEG);
      for (const p of corners) {
        const x = this.origin.x + b.position.x + p.x * c - p.y * s;
        const y = this.origin.y + b.position.y + p.x * s + p.y * c;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      maxAbsZ = Math.max(maxAbsZ, Math.abs(this.origin.z + b.position.z) + b.dims.b / 2, Math.abs(this.origin.z + b.position.z - b.dims.b / 2));
    }
    if (!Number.isFinite(minX)) { minX = maxX = this.origin.x; minY = maxY = this.origin.y; }
    return { minX, maxX, minY, maxY, height: maxY - minY, center: (minY + maxY) / 2, halfWidthZ: Math.max(0.1, maxAbsZ) };
  }

  solve() {
    const { nx, ny } = this;
    const dx = this.dx(), dy = this.dy();
    const psi = this.psi, mask = this.mask;
    const Ureal = this.U; this.U = 1; // Potenzialströmung skaliert linear mit U → mit U = 1 lösen
    const bounds = this.bodyBounds();
    this.wake = { back: bounds.maxX, front: bounds.minX, height: Math.max(0.05, bounds.height), length: Math.max(0.1, bounds.maxX - bounds.minX), center: bounds.center, halfWidthZ: bounds.halfWidthZ };
    // Randwerte: ψ = U·(y + H) an Ein-/Auslass und Wänden → körperfreie Kanalströmung.
    const boundary = (x, y) => this.U * (y + this.halfHeight);
    const bodyPsi = this.U * (bounds.center + this.halfHeight);
    const bodyCenterPsi = this.bodies.length ? this.U * (bounds.center + this.halfHeight) : 0;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = i + j * nx;
        const x = this.xOf(i), y = this.yOf(j);
        const edge = i === 0 || i === nx - 1 || j === 0 || j === ny - 1;
        let inside = false;
        if (this.bodies.length && x > bounds.minX - dx && x < bounds.maxX + dx && y > bounds.minY - dy && y < bounds.maxY + dy) {
          inside = this.bodies.some((b) => this.insideBody(b, x, y));
        }
        mask[k] = inside ? 1 : 0;
        psi[k] = inside ? bodyCenterPsi : edge ? boundary(x, y) : boundary(x, y);
      }
    }
    // Gauss–Seidel-Iteration (harmonisch), Körper und Rand fest.
    const it = 260;
    for (let n = 0; n < it; n++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const k = i + j * nx;
          if (mask[k]) continue;
          const left = psi[k - 1], right = psi[k + 1], up = psi[k + nx], down = psi[k - nx];
          psi[k] = 0.25 * (left + right + up + down);
        }
      }
    }
    this.computeVelocities();
    this.U = Ureal;
    this.solved = true;
    this.version++;
  }

  computeVelocities() {
    const { nx, ny } = this; const dx = this.dx(), dy = this.dy();
    const psi = this.psi, u = this.u, v = this.v;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const k = i + j * nx;
        const jp = Math.min(ny - 1, j + 1), jm = Math.max(0, j - 1);
        const ip = Math.min(nx - 1, i + 1), im = Math.max(0, i - 1);
        const dpsiY = (psi[i + jp * nx] - psi[i + jm * nx]) / ((jp - jm) * dy);
        const dpsiX = (psi[ip + j * nx] - psi[im + j * nx]) / ((ip - im) * dx);
        u[k] = maskFree(this.mask, k) ? dpsiY : 0;
        v[k] = maskFree(this.mask, k) ? -dpsiX : 0;
      }
    }
    // Scherung |∂v/∂x − ∂u/∂y| (qualitativ) für die Verwirbelungsfärbung.
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = i + j * nx;
      const dvdx = (v[k + 1] - v[k - 1]) / (2 * dx);
      const dudy = (u[k + nx] - u[k - nx]) / (2 * dy);
      this.shear[k] = Math.abs(dvdx - dudy) / Math.max(1e-6, this.U) * Math.min(this.halfHeight, 1);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = i + j * nx; if (!maskFree(this.mask, k)) { this.u[k] = 0; this.v[k] = 0; } }
  }

  // Bilineare Interpolation des Basisfelds (ohne Nachlaufmodell).
  sampleBase(x, y, out) {
    const fi = Math.min(this.nx - 1.001, Math.max(0, this.iOf(x)));
    const fj = Math.min(this.ny - 1.001, Math.max(0, this.jOf(y)));
    const i = Math.floor(fi), j = Math.floor(fj);
    const tx = fi - i, ty = fj - j;
    const k00 = i + j * this.nx, k10 = Math.min(this.nx - 1, i + 1) + j * this.nx;
    const k01 = i + Math.min(this.ny - 1, j + 1) * this.nx, k11 = Math.min(this.nx - 1, i + 1) + Math.min(this.ny - 1, j + 1) * this.nx;
    out.u = this.U * bilerp(this.u[k00], this.u[k10], this.u[k01], this.u[k11], tx, ty);
    out.v = this.U * bilerp(this.v[k00], this.v[k10], this.v[k01], this.v[k11], tx, ty);
    out.shear = bilerp(this.shear[k00], this.shear[k10], this.shear[k01], this.shear[k11], tx, ty);
    out.inside = this.mask[k00] === 1;
    return out;
  }

  // Vollständiges 3D-Feld: Basis (x/y) + Nachlaufmodell + z-Abblendung + Instationarität.
  sample(x, y, z, t, out) {
    const U = this.U;
    if (!this.solved || U <= 0) { out.u = U; out.v = 0; out.w = 0; out.speed = U; out.shear = 0; out.inside = false; return out; }
    const b = this.sampleBase(x, y, tmpBase);
    const w = this.wake;
    const dz = Math.abs(z - this.origin.z);
    const fade = 1 - smoothstep(w.halfWidthZ, w.halfWidthZ + 0.35, dz); // 1 im Körperbereich, 0 weit seitlich
    let u = U + (b.u - U) * fade;
    let v = b.v * fade;
    let ww = 0;
    const xr = x - w.back;
    if (this.bodies.length && xr > -0.2 * w.length) {
      const yc = w.center;
      const width = 0.5 * w.height + 0.12 * Math.max(0, xr);
      const g = Math.exp(-Math.pow((y - yc) / Math.max(0.05, width), 2));
      const decay = Math.exp(-Math.max(0, xr) / (3 * w.length + 0.5));
      // Impulsdefizit (Nachlauf wird mit wachsender Entfernung aufgefüllt)
      u -= U * 0.55 * g * decay * (xr > 0 ? 1 : 0.2);
      // Rezirkulation: gegenläufiges Wirbelpaar hinter dem Körper (Rückströmung im Nachlaufkern)
      const xc = w.back + 0.45 * w.length;
      const off = 0.22 * w.height;
      const rc = Math.pow(0.12 * w.height, 2);
      const gamma = 0.35 * U * w.height / (2 * Math.PI);
      for (const sgn of [1, -1]) {
        const yc2 = yc + sgn * off;
        const rx = x - xc, ry = y - yc2;
        const r2 = rx * rx + ry * ry + rc;
        u += -(-sgn * gamma) * ry / r2 * fade;
        v += (-sgn * gamma) * rx / r2 * fade;
      }
      // Instationäre Querströmung (Wirbelablösung, St ≈ 0,2)
      const st = 0.2;
      const omega = 2 * Math.PI * st * U / Math.max(0.1, w.length);
      const k = omega / Math.max(U, 0.1);
      const amp = U * 0.12 * Math.exp(-Math.max(0, xr) / (6 * w.length + 1));
      v += amp * Math.sin(omega * t - k * xr + (y - yc) * 3) * g * fade;
      ww += amp * 0.35 * Math.cos(omega * 0.7 * t - k * xr * 0.5) * g * fade * Math.sin((z - this.origin.z) * 4);
    }
    out.u = u; out.v = v; out.w = ww;
    out.speed = Math.hypot(u, v, ww);
    out.shear = b.shear * fade + Math.abs(ww) / Math.max(1e-6, U);
    out.inside = b.inside && fade > 0.5;
    return out;
  }

  speedAt(x, y, z, t) { return this.sample(x, y, z, t, tmpBase).speed; }

  isInside(x, y, z) {
    const w = this.wake;
    if (Math.abs(z - this.origin.z) > w.halfWidthZ + 0.02) return false;
    return this.bodies.some((b) => this.insideBody(b, x, y));
  }

  // Nächstgelegener Punkt auf der Körperkontur (für Partikel-Sicherheit und Sensor-Snap).
  pushOutside(x, y, z) {
    if (!this.isInside(x, y, z)) return [x, y, z];
    const b = this.bodyBounds();
    const dTop = Math.abs(y - b.maxY), dBot = Math.abs(y - b.minY), dFront = Math.abs(x - b.minX), dBack = Math.abs(x - b.maxX);
    const m = Math.min(dTop, dBot, dFront, dBack);
    if (m === dTop) y = b.maxY + 0.01; else if (m === dBot) y = b.minY - 0.01; else if (m === dFront) x = b.minX - 0.01; else x = b.maxX + 0.01;
    return [x, y, z];
  }

  // RGBA8-Textur (R: u/U−1, G: v/U, B: Scherung, A: |u|/U) für den Vertex-Shader.
  textureData() {
    const n = this.nx * this.ny;
    if (!this.texData || this.texData.length !== n * 4) this.texData = new Uint8Array(n * 4);
    const d = this.texData;
    const U = Math.max(1e-6, this.U);
    for (let k = 0; k < n; k++) {
      d[k * 4] = Math.round(127.5 + 127.5 * clampUnit(this.u[k] - 1, 1.5));
      d[k * 4 + 1] = Math.round(127.5 + 127.5 * clampUnit(this.v[k], 1.5));
      d[k * 4 + 2] = Math.min(255, Math.round(255 * Math.min(1, this.shear[k])));
      d[k * 4 + 3] = Math.min(255, Math.round(255 * Math.min(1.5, Math.hypot(this.u[k], this.v[k])) / 1.5));
    }
    return d;
  }

  getTexture() {
    if (!this.texture) {
      this.texture = new THREE.DataTexture(this.textureData(), this.nx, this.ny, THREE.RGBAFormat, THREE.UnsignedByteType);
      this.texture.minFilter = THREE.LinearFilter; this.texture.magFilter = THREE.LinearFilter;
      this.texture.wrapS = THREE.ClampToEdgeWrapping; this.texture.wrapT = THREE.ClampToEdgeWrapping;
      this.texture.needsUpdate = true;
    } else {
      this.texture.image.data = this.textureData();
      this.texture.needsUpdate = true;
    }
    return this.texture;
  }

  dispose() { if (this.texture) { this.texture.dispose(); this.texture = null; } }
}

function maskFree(mask, k) { return mask[k] !== 1; }
function bilerp(a, b, c, d, tx, ty) { return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty; }
function clampUnit(v, limit) { return Math.max(-limit, Math.min(limit, v)) / limit; }
export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
const tmpBase = { u: 0, v: 0, shear: 0, inside: false };
