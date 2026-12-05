// Rauchfahnen: Advektion im gemeinsamen Strömungsfeld, Diffusion (Random Walk), Dichte-Darstellung.
import * as THREE from "three";
import { SMOKE } from "./config.js";

const MAX_PARTICLES = { particle: 600, smoke: 1400 };

const VERT = `
attribute float aAlpha; attribute float aSize; uniform float uPixelRatio;
varying float vAlpha;
void main() { vAlpha = aAlpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * uPixelRatio * (300.0 / -mv.z); }
`;
const FRAG = `
uniform sampler2D uSprite; uniform vec3 uColor; uniform float uIntensity; varying float vAlpha;
void main() { vec4 t = texture2D(uSprite, gl_PointCoord); gl_FragColor = vec4(uColor, t.a * vAlpha * uIntensity); }
`;

let sprite = null;
export function smokeSprite() {
  if (sprite) return sprite;
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,0.75)"); grd.addColorStop(0.45, "rgba(255,255,255,0.4)"); grd.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  sprite = new THREE.CanvasTexture(c);
  return sprite;
}

class PlumeEmitter {
  constructor(parent, field, spriteTex, id) {
    this.field = field; this.id = id;
    this.max = MAX_PARTICLES.particle;
    this.pos = new Float32Array(this.max * 3); this.alpha = new Float32Array(this.max); this.size = new Float32Array(this.max);
    this.age = new Float32Array(this.max); this.dist = new Float32Array(this.max);
    this.scratch = { u: 0, v: 0, w: 0, speed: 0, shear: 0, inside: false };
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      uniforms: { uSprite: { value: spriteTex }, uColor: { value: new THREE.Color(SMOKE.defaultColor) }, uIntensity: { value: 0.7 }, uPixelRatio: { value: 1 } },
    });
    this.points = new THREE.Points(new THREE.BufferGeometry(), this.material);
    this.points.frustumCulled = false;
    parent.add(this.points);
    this.rebuild();
  }

  setMode(mode) {
    this.mode = mode;
    const max = MAX_PARTICLES[mode] ?? MAX_PARTICLES.particle;
    if (max !== this.max) {
      this.max = max;
      this.pos = new Float32Array(max * 3); this.alpha = new Float32Array(max); this.size = new Float32Array(max); this.age = new Float32Array(max); this.dist = new Float32Array(max);
      this.rebuild();
    }
  }

  rebuild() {
    this.points.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points.geometry = g;
    for (let i = 0; i < this.max; i++) this.alpha[i] = 0;
  }

  // Fahnen-Parameter aus dem Zustand übernehmen.
  configure(cfg, halfY, halfZ) {
    this.cfg = cfg; this.halfY = halfY; this.halfZ = halfZ;
    this.material.uniforms.uColor.value.set(cfg.color);
    this.material.uniforms.uIntensity.value = 0.25 + 0.75 * cfg.intensity / 100;
    this.points.visible = cfg.active !== false;
    this.emission = 0;
  }

  update(dt, t, timeFactor) {
    const cfg = this.cfg; if (!cfg) return;
    const f = this.field; const s = this.scratch;
    const dtS = Math.min(dt, 1 / 30) * timeFactor;
    const n = this.max; const smokeMode = this.mode === "smoke";
    const nozzleR = cfg.nozzle / 200; // cm → m Radius
    const emissionRate = (smokeMode ? 4200 : 420) * (cfg.intensity / 100) * this.max / MAX_PARTICLES[smokeMode ? "smoke" : "particle"];
    const sigma = smokeMode ? 0.045 : 0.012;
    const spread = Math.sqrt(Math.max(dtS, 0)) * sigma;
    this.emission += dtS * emissionRate;
    let budget = Math.floor(this.emission); this.emission -= budget;
    const limit = Math.max(0.1, cfg.length);
    for (let i = 0; i < n; i++) {
      if (this.alpha[i] <= 0) {
        if (budget > 0 && this.emission >= 0) {
          budget--;
          const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * nozzleR;
          const px = cfg.x, py = cfg.y + Math.sin(a) * r, pz = cfg.z + Math.cos(a) * r;
          // Sub-ZeitSchritt: gleichmäßige Verteilung entlang der Fahne statt Burst-Cluster je Frame
          const tau = Math.random() * dtS;
          f.sample(px, py, pz, t, s);
          this.pos[i * 3] = px + s.u * tau; this.pos[i * 3 + 1] = py + s.v * tau; this.pos[i * 3 + 2] = pz + s.w * tau;
          this.age[i] = 0; this.dist[i] = s.speed * tau; this.alpha[i] = smokeMode ? 0.5 : 0.9; this.size[i] = smokeMode ? 0.22 + nozzleR : 0.018;
        }
        continue;
      }
      let x = this.pos[i * 3], y = this.pos[i * 3 + 1], z = this.pos[i * 3 + 2];
      f.sample(x, y, z, t, s);
      const sp = Math.max(s.speed, 1e-3);
      x += s.u * dtS + (Math.random() - 0.5) * 2 * spread * (smokeMode ? 2.2 : 1);
      y += s.v * dtS + (Math.random() - 0.5) * 2 * spread * (smokeMode ? 2.2 : 1);
      z += s.w * dtS + (Math.random() - 0.5) * 2 * spread * (smokeMode ? 2.2 : 1);
      if (f.isInside(x, y, z)) { const q = f.pushOutside(x, y, z); x = q[0]; y = q[1]; z = q[2]; }
      this.dist[i] += sp * dtS;
      this.age[i] += dtS;
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
      const lifeFrac = this.dist[i] / limit;
      const fade = lifeFrac > 0.75 ? 1 - (lifeFrac - 0.75) / 0.25 : 1;
      if (smokeMode) { this.alpha[i] = 0.5 * fade; this.size[i] = (0.22 + nozzleR) * (1 + lifeFrac * 1.6); }
      else this.alpha[i] = 0.9 * fade;
      if (lifeFrac >= 1 || x > f.length || Math.abs(y) > this.halfY * 1.1 || Math.abs(z) > this.halfZ * 1.1) this.alpha[i] = 0;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.aAlpha.needsUpdate = true;
    this.points.geometry.attributes.aSize.needsUpdate = true;
  }

  dispose() { this.points.geometry.dispose(); this.material.dispose(); this.points.removeFromParent(); }
}

export class SmokePlumes {
  constructor(scene, field) {
    this.group = new THREE.Group(); this.group.name = "smoke"; scene.add(this.group);
    this.field = field; this.sprite = smokeSprite(); this.emitters = [];
    this.timeFactor = 1;
  }
  sync(configs, halfY, halfZ) {
    while (this.emitters.length < configs.length) this.emitters.push(new PlumeEmitter(this.group, this.field, this.sprite, this.emitters.length + 1));
    while (this.emitters.length > configs.length) this.emitters.pop().dispose();
    configs.forEach((c, i) => {
      const e = this.emitters[i];
      if (e.mode !== c.mode) e.setMode(c.mode);
      e.configure(c, halfY, halfZ);
    });
  }
  setVisible(v) { this.group.visible = v; }
  update(dt, t) { for (const e of this.emitters) e.update(dt, t, this.timeFactor); }
  dispose() { for (const e of this.emitters) e.dispose(); }
}
