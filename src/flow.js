// Stromlinien-Partikel (CPU-Advektion, GPU-Pfad liest das Feld als Textur im Vertex-Shader).
import * as THREE from "three";

const COUNTS = { low: 700, medium: 2200, high: 4500, ultra: 9000 };

const VERT = `
uniform sampler2D uField; uniform float uUseField; uniform float uLength; uniform vec4 uBounds; uniform float uVorticity; uniform vec3 uVortexColor; uniform float uPixelRatio;
attribute vec3 aDir; attribute float aTail; attribute float aSeed;
varying float vTail; varying vec3 vColor;
vec2 fieldUV(vec3 p) { return vec2(p.x / uBounds.x, (p.y - uBounds.y) / uBounds.z); }
void main() {
  vec3 p = position;
  vec3 dir = aDir;
  if (uUseField > 0.5) {
    vec4 f = texture2D(uField, fieldUV(p));
    dir = normalize(vec3(f.r * 1.5, f.g * 1.5, 0.0) + vec3(1e-4, 0.0, 0.0));
    vColor = mix(vec3(0.62, 0.78, 0.95), uVortexColor, uVorticity * f.b);
  } else {
    vColor = vec3(0.62, 0.78, 0.95);
  }
  if (aTail > 0.5) p -= dir * uLength;
  vTail = aTail;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;
const FRAG = `
precision mediump float; varying float vTail; varying vec3 vColor; uniform float uOpacity;
void main() { float a = (0.15 + 0.85 * (1.0 - vTail)) * uOpacity; gl_FragColor = vec4(vColor, a); }
`;

export class FlowParticles {
  constructor(scene, field) {
    this.field = field;
    this.count = COUNTS.medium;
    this.halfY = 1; this.halfZ = 1; this.timeFactor = 1;
    this.gpu = true;
    this.group = new THREE.Group();
    this.group.name = "flow";
    scene.add(this.group);
    this.pos = new Float32Array(this.count * 3);
    this.age = new Float32Array(this.count);
    this.life = new Float32Array(this.count);
    this.scratch = { u: 0, v: 0, w: 0, speed: 0, shear: 0, inside: false };
    this.build();
  }

  build() {
    const n = this.count * 2;
    this.positions = new Float32Array(n * 3);
    this.dirs = new Float32Array(n * 3);
    this.tails = new Float32Array(n);
    this.seeds = new Float32Array(n);
    for (let i = 0; i < this.count; i++) { this.tails[2 * i] = 0; this.tails[2 * i + 1] = 1; const s = Math.random(); this.seeds[2 * i] = s; this.seeds[2 * i + 1] = s; }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aDir", new THREE.BufferAttribute(this.dirs, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute("aTail", new THREE.BufferAttribute(this.tails, 1));
    this.geo.setAttribute("aSeed", new THREE.BufferAttribute(this.seeds, 1));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      uniforms: {
        uField: { value: null }, uUseField: { value: 1 }, uLength: { value: 0.06 }, uVorticity: { value: 0 }, uVortexColor: { value: new THREE.Color("#7df9ff") },
        uBounds: { value: new THREE.Vector4(8, -1, 2, 0) }, uPixelRatio: { value: 1 }, uOpacity: { value: 0.9 },
      },
    });
    this.lines = new THREE.LineSegments(this.geo, this.material);
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
  }

  setDetail(level) {
    const c = COUNTS[level] ?? COUNTS.medium;
    if (c === this.count) return;
    this.group.remove(this.lines); this.geo.dispose();
    this.count = c;
    this.pos = new Float32Array(c * 3); this.age = new Float32Array(c); this.life = new Float32Array(c);
    this.build();
    this.seedAll(true);
  }

  setBounds(halfY, halfZ) { this.halfY = halfY; this.halfZ = halfZ; this.material.uniforms.uBounds.value.set(this.field.length, -halfY, 2 * halfY, 0); }

  setGpu(on) {
    this.gpu = on;
    this.material.uniforms.uUseField.value = on ? 1 : 0;
    this.material.uniforms.uField.value = on ? this.field.getTexture() : null;
  }

  setLength(m) { this.material.uniforms.uLength.value = m; }
  setVorticity(on, color) { this.material.uniforms.uVorticity.value = on ? 1 : 0; if (color) this.material.uniforms.uVortexColor.value.set(color); }
  setVisible(v) { this.group.visible = v; }

  randomStart(p, i) {
    p[i * 3] = Math.random() * this.field.length;
    p[i * 3 + 1] = (Math.random() * 2 - 1) * this.halfY * 0.92;
    p[i * 3 + 2] = (Math.random() * 2 - 1) * this.halfZ * 0.92;
    this.age[i] = 0;
    this.life[i] = 1.5 + Math.random() * 1.5;
  }

  seedAll(fill = false) {
    for (let i = 0; i < this.count; i++) {
      if (fill && Math.random() < 0.6) this.randomStart(this.pos, i);
      else { this.pos[i * 3] = Math.random() * 0.05; this.pos[i * 3 + 1] = (Math.random() * 2 - 1) * this.halfY * 0.92; this.pos[i * 3 + 2] = (Math.random() * 2 - 1) * this.halfZ * 0.92; this.age[i] = 0; this.life[i] = 1.5 + Math.random() * 1.5; }
    }
  }

  update(dt, t) {
    const f = this.field; const s = this.scratch;
    const dtS = Math.min(dt, 1 / 30) * this.timeFactor;
    const P = this.pos, n = this.count;
    for (let i = 0; i < n; i++) {
      let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
      f.sample(x, y, z, t, s);
      x += s.u * dtS; y += s.v * dtS; z += s.w * dtS;
      if (f.isInside(x, y, z)) { const q = f.pushOutside(x, y, z); x = q[0]; y = q[1]; z = q[2]; }
      this.age[i] += dtS;
      if (x > f.length || x < 0 || this.age[i] > this.life[i] || Math.abs(y) > this.halfY * 1.05 || Math.abs(z) > this.halfZ * 1.05) {
        P[i * 3] = Math.random() * 0.02; P[i * 3 + 1] = (Math.random() * 2 - 1) * this.halfY * 0.92; P[i * 3 + 2] = (Math.random() * 2 - 1) * this.halfZ * 0.92;
        this.age[i] = 0; this.life[i] = 1.5 + Math.random() * 1.5;
        this.dirs[i * 6] = 1; this.dirs[i * 6 + 1] = 0; this.dirs[i * 6 + 2] = 0;
        this.dirs[i * 6 + 3] = 1; this.dirs[i * 6 + 4] = 0; this.dirs[i * 6 + 5] = 0;
        this.positions[i * 6] = P[i * 3]; this.positions[i * 6 + 1] = P[i * 3 + 1]; this.positions[i * 6 + 2] = P[i * 3 + 2];
        this.positions[i * 6 + 3] = P[i * 3]; this.positions[i * 6 + 4] = P[i * 3 + 1]; this.positions[i * 6 + 5] = P[i * 3 + 2];
        continue;
      }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
      this.positions[i * 6] = x; this.positions[i * 6 + 1] = y; this.positions[i * 6 + 2] = z;
      this.positions[i * 6 + 3] = x; this.positions[i * 6 + 4] = y; this.positions[i * 6 + 5] = z;
      if (!this.gpu) {
        const sp = Math.max(s.speed, 1e-3);
        const dx = s.u / sp, dy = s.v / sp, dz = s.w / sp;
        this.dirs[i * 6] = dx; this.dirs[i * 6 + 1] = dy; this.dirs[i * 6 + 2] = dz;
        this.dirs[i * 6 + 3] = dx; this.dirs[i * 6 + 4] = dy; this.dirs[i * 6 + 5] = dz;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    if (!this.gpu) this.geo.attributes.aDir.needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.material.dispose(); }
}
