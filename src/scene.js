// 3D-Szene: Kanal, Werkstück, Sensoren, Farben, Kraft-/Auftriebspfeile, Kamera, Maus-Interaktion.
import * as THREE from "three";
import { CAMERA, CHANNEL, UI } from "./config.js";
import { channelOutline, sectionGeometry, makeNozzleGeometry, partGeometry } from "./shape.js";
import { effectiveBodies, hullBox, workpieceOrigin, isCompound, sensorWorldPosition } from "./parts.js";
import { FlowField } from "./flowfield.js";
import { FlowParticles } from "./flow.js";
import { SmokePlumes } from "./smoke.js";
import { snapSensor, snapPart } from "./snap.js";
import { cpColor } from "./colors.js";

const DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0);

export class WindTunnelScene {
  constructor(canvas, overlay, hooks = {}) {
    this.canvas = canvas; this.overlay = overlay; this.hooks = hooks;
    this.state = null; this.ctx = null; this.bodies = []; this.origin = { x: 2.8, y: 0.1, z: 0 };
    this.selection = null; this.layers = { ...CAMERA.views[0] };
    this.labels = new Map();
    this.pointer = { down: false, button: 0, lastX: 0, lastY: 0, mode: null, moved: false };
    this.rendererInfo = { software: false, name: "", gpuAllowed: true };
    this.buildRenderer();
    this.buildScene();
    this.field = new FlowField({ nx: 160, ny: 64 });
    this.flow = new FlowParticles(this.scene, this.field);
    this.smoke = new SmokePlumes(this.scene, this.field);
    this.pressureTimer = 0; this.simTime = 0;
    this.raycaster = new THREE.Raycaster();
    this.bindEvents();
  }

  // ---------- Aufbau ----------
  buildRenderer() {
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    const gl = this.renderer.getContext();
    let name = "unbekannt";
    try {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      if (ext) name = gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || name;
      if (!name || name === "unbekannt") name = gl.getParameter(gl.RENDERER) || name;
    } catch { name = gl.getParameter(gl.RENDERER) || name; }
    this.rendererInfo.name = String(name);
    this.rendererInfo.software = /swiftshader|llvmpipe|softpipe|software|mesa offscreen|basic render/i.test(this.rendererInfo.name);
  }

  buildScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#0b1020");
    this.scene.fog = new THREE.Fog("#0b1020", 14, 30);
    this.camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.05, 100);
    this.scene.add(new THREE.HemisphereLight("#9fb8ff", "#1a1a2a", 0.75));
    const sun = new THREE.DirectionalLight("#ffffff", 1.6);
    sun.position.set(-6, 9, 4);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight("#7aa2ff", 0.5);
    fill.position.set(6, 3, -6);
    this.scene.add(fill);
    this.channelGroup = new THREE.Group(); this.scene.add(this.channelGroup);
    this.partsGroup = new THREE.Group(); this.scene.add(this.partsGroup);
    this.sensorsGroup = new THREE.Group(); this.scene.add(this.sensorsGroup);
    this.arrowsGroup = new THREE.Group(); this.scene.add(this.arrowsGroup);
    this.marksGroup = new THREE.Group(); this.scene.add(this.marksGroup);
    this.bodyMeshes = new Map(); this.sensorMeshes = new Map();
    this.rig = new CameraRig(this.camera);
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || 800;
    const h = this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || 600;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    if (this.flow) this.flow.material.uniforms.uPixelRatio.value = this.renderer.getPixelRatio();
  }

  // ---------- Zustand ----------
  setState(state, ctx) {
    const prev = this.state;
    this.state = state; this.ctx = ctx;
    this.bodies = ctx.bodies ?? effectiveBodies(state.parts);
    this.origin = workpieceOrigin(state);
    const k = (v) => JSON.stringify(v);
    if (!prev || k(prev.channel) !== k(state.channel) || k(prev.settings.detail) !== k(state.settings.detail) || this.origin.x !== this._chOrigin) { this.rebuildChannel(); this._chOrigin = this.origin.x; }
    const partsKey = k([this.bodies.map((b) => [b.shape, b.dims, b.position, b.rotation, b.active]), state.settings.detail]);
    if (partsKey !== this._partsKey) { this.rebuildParts(); this._partsKey = partsKey; this.updateArrows(); }
    const sensKey = k(state.sensors);
    if (sensKey !== this._sensKey) { this.rebuildSensors(); this._sensKey = sensKey; }
    const markKey = k([state.layers.marks, ctx.hull]);
    if (markKey !== this._markKey) { this.updateMarks(); this._markKey = markKey; }
    if (k([prev?.layers, state.layers]) !== this._layerKey) { this._layerKey = k(state.layers); this.applyLayers(); this.setSelection(this.selection); }
    if (state.layers.pressure && !prev?.layers.pressure) this.pressureTimer = 1;
    if (!state.layers.pressure && prev?.layers.pressure) this.clearPressure();
    this.syncField();
    this.syncPlumes();
    this.updateArrows();
    this.updateMarks();
    this.pressureTimer = 0;
  }

  halfHeight() { return this.ctx?.halfHeight ?? 1; }
  halfWidth() { return this.ctx?.halfWidth ?? this.halfHeight(); }

  rebuildChannel() {
    const g = this.channelGroup;
    for (const c of [...g.children]) { g.remove(c); disposeObject(c); }
    const { form, diameter: D } = this.state.channel;
    const L = CHANNEL.length;
    const free = form === "free";
    if (!free) {
      const shape = new THREE.Shape(channelOutline(form, D, 64).map(([y, z]) => new THREE.Vector2(z, y)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false, curveSegments: 48 });
      geo.rotateY(Math.PI / 2);
      const wall = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: "#5aa9ff", transparent: true, opacity: 0.1, roughness: 0.15, metalness: 0, side: THREE.DoubleSide, depthWrite: false }));
      wall.name = "shell";
      g.add(wall);
      this.shellMesh = wall;
      for (const x of [0, L]) {
        const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(channelOutline(form, D, 64).map(([y, z]) => new THREE.Vector3(x, y, z))), new THREE.LineBasicMaterial({ color: "#7fc8ff", transparent: true, opacity: 0.7 }));
        g.add(ring);
      }
      // Strömungsgleichrichter (Wabenstruktur) am Einlass
      const honey = new THREE.Group();
      const cell = D / 10;
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        if (Math.hypot(i, j) * cell > D / 2 - cell * 0.5) continue;
        if (form === "square" && Math.abs(i * cell) > D / 2 - cell) continue;
        const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, cell * 0.92, cell * 0.92), new THREE.MeshStandardMaterial({ color: "#2b3b55", metalness: 0.6, roughness: 0.35 }));
        m.position.set(0.05, i * cell, j * cell);
        honey.add(m);
      }
      g.add(honey);
      this.honeycomb = honey;
      // Axialventilator am Kanalende
      this.fan = new THREE.Group();
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(D * 0.12, D * 0.12, 0.3, 24).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#c9d4e3", metalness: 0.8, roughness: 0.3 }));
      this.fan.add(hub);
      for (let i = 0; i < 7; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, D * 0.38, D * 0.11), new THREE.MeshStandardMaterial({ color: "#8ea3c0", metalness: 0.5, roughness: 0.5 }));
        blade.position.set(0, D * 0.22, 0);
        const pivot = new THREE.Group(); pivot.add(blade); pivot.rotation.x = i * Math.PI * 2 / 7; blade.rotation.x = 0.5;
        this.fan.add(pivot);
      }
      this.fan.position.set(L - 0.4, 0, 0);
      g.add(this.fan);
      // Traverse / Stützung
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 0.08), new THREE.MeshStandardMaterial({ color: "#33425c" }));
      stand.position.set(this.origin.x, -D / 2 + 0.04, 0);
      g.add(stand);
      this.standMesh = stand;
    } else {
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#141b2e", roughness: 0.95 }));
      ground.position.y = -0.02;
      g.add(ground);
      const grid = new THREE.GridHelper(20, 40, "#2b3b55", "#1c2740");
      grid.position.y = -0.01;
      g.add(grid);
      this.shellMesh = null; this.fan = null; this.standMesh = null; this.honeycomb = null;
    }
    // Windquelle / Düse
    const nozzle = new THREE.Mesh(makeNozzleGeometry(0.22, 0.5), new THREE.MeshStandardMaterial({ color: "#7fc8ff", metalness: 0.5, roughness: 0.3, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    nozzle.position.x = -0.25;
    g.add(nozzle);
    this.nozzleMesh = nozzle;
    this.applyLayers();
  }

  rebuildParts() {
    const g = this.partsGroup;
    for (const c of [...g.children]) { g.remove(c); disposeObject(c); }
    this.bodyMeshes.clear();
    const detail = this.state.settings.detail;
    this.bodies.forEach((b, i) => {
      let geo;
      if (b.shape === "import" && this.ctx?.models?.[b.id]) geo = this.ctx.models[b.id].clone();
      else geo = partGeometry(b.shape === "import" ? "box" : b.shape, b.dims, detail);
      const mat = new THREE.MeshStandardMaterial({ color: partColor(b, i), metalness: 0.25, roughness: 0.45, vertexColors: false });
      if (b.shape === "import") { const bb = geo.boundingBox ?? (geo.computeBoundingBox(), geo.boundingBox); const size = bb.getSize(new THREE.Vector3()); geo.scale(b.dims.l / (size.x || 1), b.dims.t / (size.y || 1), b.dims.b / (size.z || 1)); }
      const mesh = new THREE.Mesh(geo, mat);
      const mat0 = mat;
      mesh.position.set(b.position.x, b.position.y, b.position.z);
      mesh.rotation.set(b.rotation.x * DEG, b.rotation.y * DEG, b.rotation.z * DEG, "XYZ");
      mesh.userData = { bodyId: b.parentId ?? b.id, kind: "part" };
      g.add(mesh);
      this.bodyMeshes.set(mesh.userData.bodyId === b.id ? b.id : b.id, mesh);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: "#dbe7ff", transparent: true, opacity: 0.25 }));
      mesh.add(edges);
    });
    g.position.set(this.origin.x, this.origin.y, this.origin.z);
    this.selectionOutline = new THREE.Box3Helper(new THREE.Box3(), "#ffe66d");
    this.selectionOutline.visible = false;
    this.scene.add(this.selectionOutline);
  }

  rebuildSensors() {
    const g = this.sensorsGroup;
    for (const c of [...g.children]) { g.remove(c); disposeObject(c); }
    this.sensorMeshes.clear();
    this.state.sensors.forEach((s) => {
      const mesh = sensorMesh(s);
      mesh.position.set(s.position.x, s.position.y, s.position.z);
      mesh.rotation.set(s.rotation.x * DEG, s.rotation.y * DEG, s.rotation.z * DEG);
      mesh.userData = { kind: "sensor", id: s.id };
      mesh.visible = s.active !== false && !s.hidden;
      g.add(mesh);
      this.sensorMeshes.set(s.id, mesh);
    });
    g.position.set(this.origin.x, this.origin.y, this.origin.z);
  }

  applyLayers() {
    const L = this.state?.layers ?? {};
    if (this.shellMesh) this.shellMesh.visible = L.shell !== false;
    if (this.fan) this.fan.visible = L.shell !== false;
    if (this.honeycomb) this.honeycomb.visible = L.shell !== false;
    if (this.standMesh) this.standMesh.visible = L.shell !== false;
    this.flow.setVisible(L.flow !== false);
    this.smoke.setVisible(L.flow !== false);
    this.sensorsGroup.visible = L.sensors !== false;
    this.marksGroup.visible = L.marks !== false;
    this.flow.setVorticity(!!L.vorticity, L.vorticityColor);
    this.arrowsGroup.children.forEach((c) => { c.visible = c.userData.layer ? L[c.userData.layer] !== false : true; });
  }

  syncField() {
    const U = this.ctx?.summary?.vEff ?? 0;
    this.flow.setBounds(this.halfHeight(), this.halfWidth());
    if (this.field.solved && this.field.origin.x === this.origin.x && this.field.origin.y === this.origin.y && this.field.origin.z === this.origin.z && this.field.bodies.length === this.bodies.length && this.field.halfHeight === this.halfHeight() && this.field.version > 0 && this._fieldKey === this.fieldKey()) return;
    this.field.setGeometry({ length: CHANNEL.length, halfHeight: this.halfHeight(), U: Math.max(U, 0.01), bodies: this.bodies, origin: this.origin });
    this._fieldKey = this.fieldKey();
  }
  syncPlumes() { this.smoke.sync(this.state.plumes.map((p) => ({ ...p })), this.halfHeight(), this.halfWidth()); }

  fieldKey() { return JSON.stringify([this.bodies.map((b) => [b.shape, b.dims, b.position, b.rotation]), this.origin, this.halfHeight()]); }

  setGpu(on) {
    const use = on && !this.rendererInfo.software;
    this.flow.setGpu(use);
    return use;
  }
  setDetail(level) { this.flow.setDetail(level); this.rebuildParts(); }
  setLength(cm) { this.flow.setLength(cm / 100); }
  setView(id) { this.rig.animateTo(CAMERA.views.find((v) => v.id === id)); }
  setSelection(sel) {
    this.selection = sel;
    let box = null;
    if (sel?.type === "sensor") { const m = this.sensorMeshes.get(sel.id); if (m) { m.geometry.computeBoundingBox(); box = m.geometry.boundingBox.clone().translate(m.position).expandByScalar(0.03); } }
    if (sel?.type === "part") {
      const h = hullBox(this.bodies);
      if (!h.empty) box = new THREE.Box3(new THREE.Vector3(h.min.x - 0.05, h.min.y - 0.05, h.min.z - 0.05), new THREE.Vector3(h.max.x + 0.05, h.max.y + 0.05, h.max.z + 0.05));
    }
    if (box) { this.selectionOutline.box = box; this.selectionOutline.visible = true; this.selectionOutline.position.copy(this.partsGroup.position); }
    else this.selectionOutline.visible = false;
    this.bodyMeshes.forEach((m) => { m.material.emissive?.setHex(sel?.type === "part" ? 0x333311 : 0x000000); });
  }

  retarget(hull, wp) {
    if (!hull || hull.empty) { this.rig.setTarget(new THREE.Vector3(wp.distance, wp.height, wp.lateral)); return; }
    this.rig.setTarget(new THREE.Vector3(wp.distance + (hull.min.x + hull.max.x) / 2, wp.height + (hull.min.y + hull.max.y) / 2, wp.lateral + (hull.min.z + hull.max.z) / 2));
  }

  setModelGeometry(bodyId, geo) {
    if (!this.ctx.models) this.ctx.models = {};
    this.ctx.models[bodyId] = geo;
    this.rebuildParts();
  }

  // ---------- Pfeile ----------
  updateArrows() {
    for (const c of [...this.arrowsGroup.children]) { this.arrowsGroup.remove(c); disposeObject(c); }
    const s = this.ctx?.summary; if (!s) return;
    const hull = this.ctx.hull; if (!hull || hull.empty) return;
    const cx = this.origin.x + (hull.min.x + hull.max.x) / 2, cz = this.origin.z + (hull.min.z + hull.max.z) / 2;
    const scaleRef = Math.max(1e-6, s.q * hull.width * hull.depth * 1.2);
    const lift = mkArrow("#38d398", 0.035, this.state.layers.liftArrow !== false);
    lift.userData.layer = "liftArrow";
    const dir = Math.sign(s.lift || 0);
    const lenL = Math.min(2.5, Math.abs(s.lift) / scaleRef * 1.2);
    lift.setDir(new THREE.Vector3(0, dir || 1, 0), lenL, dir < 0 ? "#ff9f43" : "#38d398");
    lift.position.set(cx, this.origin.y + hull.max.y + (dir < 0 ? -lenL : 0.05), cz);
    lift.visible = this.state.layers.liftArrow !== false && Math.abs(s.lift) > 1e-6;
    this.arrowsGroup.add(lift);
    this.liftArrow = lift;
    const drag = mkArrow("#c56cf0", 0.03, true);
    drag.userData.layer = "forces";
    drag.setDir(new THREE.Vector3(1, 0, 0), Math.min(2.5, Math.abs(s.drag) / scaleRef * 1.2), "#c56cf0");
    drag.position.set(this.origin.x + hull.max.x, this.origin.y + (hull.min.y + hull.max.y) / 2, cz);
    drag.visible = this.state.layers.forces !== false;
    this.arrowsGroup.add(drag);
    // Lokale Drucklastpfeile um die Stirnfläche (8 Pfeile, Länge ∝ Cp·q)
    const front = this.origin.x + hull.min.x;
    const rows = 2, cols = 3;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const y = this.origin.y + hull.min.y + hull.depth * (r + 0.5) / rows;
      const z = cz - hull.width / 2 + hull.width * (c + 0.5) / cols;
      const pos = new THREE.Vector3(front - 0.03, y, z);
      const sm = this.field.sample(pos.x, pos.y, pos.z, this.simTime, tmp).speed;
      const cp = 1 - Math.pow(sm / Math.max(1e-6, s.vEff), 2);
      const a = mkArrow("#ff6b6b", 0.02, true);
      a.userData.layer = "forces";
      a.setDir(new THREE.Vector3(cp > 0 ? 1 : -1, 0, 0), 0.12 + Math.abs(cp) * 0.45, cp > 0 ? "#ff6b6b" : "#54a0ff");
      a.position.copy(pos);
      this.arrowsGroup.add(a);
    }
  }

  // ---------- Messmarken ----------
  updateMarks() {
    for (const c of [...this.marksGroup.children]) { this.marksGroup.remove(c); disposeObject(c); }
    const L = CHANNEL.length; const y = -this.halfHeight() - 0.12;
    const pts = [new THREE.Vector3(0, y, 0), new THREE.Vector3(L, y, 0)];
    this.marksGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: "#7fc8ff" })));
    for (let x = 0; x <= L + 1e-6; x += 0.5) {
      const h = Math.abs(x % 1) < 1e-6 ? 0.12 : 0.06;
      this.marksGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, y, 0), new THREE.Vector3(x, y + h, 0)]), new THREE.LineBasicMaterial({ color: "#7fc8ff" })));
    }
    const hull = this.ctx?.hull; if (!hull || hull.empty) return;
    const front = this.origin.x + hull.min.x;
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, y - 0.25, 0), new THREE.Vector3(front, y - 0.25, 0)]), new THREE.LineDashedMaterial({ color: "#ffe66d", dashSize: 0.08, gapSize: 0.05 }));
    line.computeLineDistances();
    this.marksGroup.add(line);
    this.distanceLineEnds = [new THREE.Vector3(0, y - 0.25, 0), new THREE.Vector3(front, y - 0.25, 0)];
  }

  // ---------- Frame ----------
  frame(dt, timeFactor) {
    const s = this.ctx?.summary;
    if (this._qKey !== s?.q + ':' + s?.lift + ':' + s?.drag) { this._qKey = s?.q + ':' + s?.lift + ':' + s?.drag; this.updateArrows(); this.applyLayers(); }
    this.simTime += dt * timeFactor;
    this.flow.timeFactor = timeFactor; this.smoke.timeFactor = timeFactor;
    if (this.state?.layers.flow !== false && s) { this.flow.update(dt, this.simTime); this.smoke.update(dt, this.simTime); }
    if (this.fan) this.fan.rotation.x += dt * timeFactor * (s ? s.vEff : 0) * 0.35;
    this.rig.update(dt * 1000);
    this.pressureTimer += dt;
    if (this.state?.layers.pressure) { if (this.pressureTimer > UI.pressureRefreshMs / 1000) { this.pressureTimer = 0; this.paintPressure(); } }
    this.updateLabels();
    this.renderer.render(this.scene, this.camera);
  }

  paintPressure() {
    const s = this.ctx?.summary; if (!s) return;
    const tmpV = new THREE.Vector3(); const n = new THREE.Vector3();
    let min = 1, max = -1;
    this.bodyMeshes.forEach((mesh) => {
      const geo = mesh.geometry;
      const pos = geo.attributes.position; const nor = geo.attributes.normal;
      if (!geo.attributes.color || geo.attributes.color.count !== pos.count) geo.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
      const col = geo.attributes.color;
      const meshM = new THREE.Matrix4().compose(mesh.position, mesh.quaternion, mesh.scale).premultiply(this.partsGroup.matrixWorld);
      this.partsGroup.updateMatrixWorld();
      const full = new THREE.Matrix4().multiplyMatrices(this.partsGroup.matrixWorld, mesh.matrix);
      const nrm = new THREE.Matrix3().getNormalMatrix(full);
      for (let i = 0; i < pos.count; i++) {
        tmpV.fromBufferAttribute(pos, i);
        n.fromBufferAttribute(nor, i).applyMatrix3(nrm).normalize();
        const wx = tmpV.clone().applyMatrix4(full);
        const p = wx.clone().addScaledVector(n, 0.02);
        const sp = this.field.sample(p.x, p.y, p.z, this.simTime, tmp).speed;
        const cp = 1 - Math.pow(sp / Math.max(1e-6, s.vEff), 2);
        min = Math.min(min, cp); max = Math.max(max, cp);
        cpColor(cp, tmpC);
        col.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
      }
      col.needsUpdate = true;
      mesh.material.vertexColors = true;
      mesh.material.color.set("#ffffff");
      mesh.material.needsUpdate = true;
    });
    this.cpRange = [min, max];
    this.hooks.onLegend?.({ cpMin: min * s.q, cpMax: max * s.q, cpMinCp: min, cpMaxCp: max });
  }

  clearPressure() {
    this.bodyMeshes.forEach((mesh) => { mesh.material.vertexColors = false; mesh.material.color.set(partColor(mesh.userData.bodyId, 0)); mesh.material.needsUpdate = true; });
  }

  // ---------- Labels (HTML-Overlay) ----------
  updateLabels() {
    if (!this.overlay) return;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const cam = this.camera;
    const items = [];
    const proj = (v) => { const p = v.clone().project(cam); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h, behind: p.z > 1 }; };
    const sensorsOn = this.state?.layers.sensors !== false;
    if (sensorsOn) {
      this.state.sensors.forEach((s) => {
        if (s.active === false || s.hidden) return;
        const wp = sensorWorldPosition(this.state, s);
        const p = proj(new THREE.Vector3(wp.x, wp.y, wp.z));
        const text = this.state.settings.labelMode === "value" ? `${s.name}: ${(s.measured?.dp ?? 0).toFixed(1)} Pa` : s.name;
        items.push({ id: `sensor-${s.id}`, x: p.x, y: p.y, text, color: s.color, font: s.fontSize, kind: "sensor", behind: p.behind });
      });
    }
    const hull = this.ctx?.hull;
    if (hull && !hull.empty && this.state.layers.marks !== false) {
      const p = proj(new THREE.Vector3(this.origin.x + (hull.min.x + hull.max.x) / 2, this.origin.y + hull.max.y + 0.15, this.origin.z + (hull.min.z + hull.max.z) / 2));
      items.push({ id: "workpiece", x: p.x, y: p.y, text: `Werkstück · ${hull.length.toFixed(2)} × ${hull.width.toFixed(2)} × ${hull.depth.toFixed(2)} m`, kind: "object" });
      if (this.distanceLineEnds) {
        const m = this.distanceLineEnds[0].clone().add(this.distanceLineEnds[1]).multiplyScalar(0.5);
        const q = proj(m);
        items.push({ id: "distance", x: q.x, y: q.y, text: `Abstand ${this.ctx.frontEdge.toFixed(2)} m`, kind: "distance" });
      }
    }
    const nz = proj(new THREE.Vector3(0, -this.halfHeight() / 2, 0));
    items.push({ id: "source", x: nz.x, y: nz.y, text: "Windquelle · Ø 44 cm", kind: "source" });
    const placed = [];
    for (const it of items) {
      const el = this.getOrCreateLabel(it.id);
      el.textContent = it.text;
      el.style.color = it.color || "";
      el.style.fontSize = it.font ? `${it.font}px` : "";
      const width = el.offsetWidth || 80, height = el.offsetHeight || 18;
      let x = it.x + 10, y = it.y - height / 2;
      for (let attempt = 0; attempt < 6; attempt++) {
        const hit = placed.find((r) => Math.abs(r.x - x) < (r.w + width) / 2 + 4 && Math.abs(r.y - y) < (r.h + height) / 2 + 2);
        if (!hit) break;
        y = hit.y + hit.h + 2;
      }
      placed.push({ x, y, w: width, h: height });
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.display = it.behind ? "none" : "block";
    }
    for (const [id, el] of this.labels) if (!items.find((i) => i.id === id)) { el.style.display = "none"; }
    this.hooks.onHud?.({ labels: items.length });
  }

  getOrCreateLabel(id) {
    let el = this.labels.get(id);
    if (!el) {
      el = document.createElement("div");
      el.className = "label label--" + id.split("-")[0];
      this.overlay.appendChild(el);
      this.labels.set(id, el);
    }
    el.style.display = "block";
    return el;
  }

  // ---------- Interaktion ----------
  bindEvents() {
    const c = this.canvas;
    c.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    c.addEventListener("pointermove", (e) => this.onPointerMove(e));
    c.addEventListener("pointerup", (e) => this.onPointerUp(e));
    c.addEventListener("pointercancel", (e) => this.onPointerUp(e));
    c.addEventListener("wheel", (e) => { e.preventDefault(); this.rig.zoom(Math.sign(e.deltaY) * 0.08); }, { passive: false });
    c.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  hitTest(x, y) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const sensorHits = this.raycaster.intersectObjects([...this.sensorMeshes.values()], false);
    if (sensorHits.length) return { type: "sensor", id: sensorHits[0].object.userData.id, point: sensorHits[0].point };
    const bodyHits = this.raycaster.intersectObjects([...this.bodyMeshes.values()], true);
    if (bodyHits.length) return { type: "part", id: bodyHits[0].object.userData.bodyId ?? 1, point: bodyHits[0].point };
    return null;
  }

  onPointerDown(e) {
    const hit = this.hitTest(e.clientX, e.clientY);
    this.pointer = { down: true, button: e.button, lastX: e.clientX, lastY: e.clientY, mode: hit ? (e.button === 2 ? "rotate" : "move") : "orbit", moved: false, hit };
    this.canvas.setPointerCapture?.(e.pointerId);
    if (hit) this.hooks.onSelect?.({ type: hit.type, id: hit.id });
    else if (e.button === 0) this.hooks.onSelect?.(null);
  }

  onPointerMove(e) {
    if (!this.pointer.down) return;
    const dx = e.clientX - this.pointer.lastX, dy = e.clientY - this.pointer.lastY;
    this.pointer.lastX = e.clientX; this.pointer.lastY = e.clientY;
    if (!this.pointer.moved && Math.hypot(dx, dy) < 2 && Math.abs(dx) + Math.abs(dy) < 4) return;
    this.pointer.moved = true;
    if (this.pointer.mode === "orbit") { this.rig.orbit(dx * 0.005, dy * 0.005); return; }
    const sel = this.selection;
    if (!sel) return;
    if (this.pointer.mode === "move") {
      const { right, up } = this.rig.planeAxes();
      const scale = this.rig.distance / this.canvas.clientHeight;
      const delta = right.clone().multiplyScalar(dx * scale).add(up.clone().multiplyScalar(-dy * scale));
      this.hooks.onMove?.(sel, { x: delta.x, y: delta.y, z: delta.z });
    } else {
      this.hooks.onRotate?.(sel, { yaw: -dx * 0.6, pitch: dy * 0.6 });
    }
  }

  onPointerUp(e) {
    if (this.pointer.down && this.pointer.mode === "move" && !this.pointer.moved) this.hooks.onClick?.(this.pointer.hit);
    this.pointer.down = false; this.pointer.mode = null;
  }

  dispose() {
    this.flow.dispose(); this.smoke.dispose(); this.field.dispose();
    this.renderer.dispose();
  }
}

// ---------- Kamera-Rig ----------
class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.azimuth = CAMERA.views[0].azimuth; this.polar = CAMERA.views[0].polar; this.distance = CAMERA.views[0].distance;
    this.target = new THREE.Vector3(2.8, 0.1, 0);
    this.anim = null;
    this.update(0);
  }
  animateTo(view) {
    this.anim = { from: { az: this.azimuth, po: this.polar, d: this.distance }, to: { az: view.azimuth, po: view.polar, d: view.distance }, t: 0 };
  }
  orbit(dAz, dPo) {
    this.anim = null;
    this.azimuth -= dAz;
    this.polar = clamp(this.polar + dPo, CAMERA.minPolar, CAMERA.maxPolar);
  }
  zoom(step) { this.distance = clamp(this.distance * (1 + step), CAMERA.minDistance, CAMERA.maxDistance); this.anim = null; }
  update(dtMs) {
    if (this.anim) {
      this.anim.t = Math.min(1, this.anim.t + dtMs / CAMERA.transitionMs);
      const k = easeInOut(this.anim.t);
      this.azimuth = lerp(this.anim.from.az, this.anim.to.az, k);
      this.polar = lerp(this.anim.from.po, this.anim.to.po, k);
      this.distance = lerp(this.anim.from.d, this.anim.to.d, k);
      if (this.anim.t >= 1) this.anim = null;
    }
    const sp = Math.sin(this.polar), cp = Math.cos(this.polar);
    this.camera.position.set(
      this.target.x + this.distance * sp * Math.cos(this.azimuth),
      this.target.y + this.distance * cp,
      this.target.z + this.distance * sp * Math.sin(this.azimuth),
    );
    this.camera.lookAt(this.target);
  }
  planeAxes() {
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    return { right, up };
  }
  setTarget(v) { this.target.copy(v); }
}

function mkArrow(color, radius, visible) {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1, 10), new THREE.MeshStandardMaterial({ color }));
  const head = new THREE.Mesh(new THREE.ConeGeometry(radius * 2.6, radius * 9, 14), new THREE.MeshStandardMaterial({ color }));
  g.add(shaft, head);
  g.userData = { shaft, head };
  g.visible = visible;
  g.setDir = (dir, len, col) => {
    const L = Math.max(0.05, len);
    g.children[0].scale.set(1, L * 0.72, 1); g.children[0].position.set(0, L * 0.36, 0);
    g.children[1].position.set(0, L * 0.86, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize());
    g.quaternion.copy(q);
    if (col) g.children.forEach((m) => m.material.color.set(col));
  };
  return g;
}

function sensorMesh(s) {
  let geo;
  switch (s.shape) {
    case "cube": geo = new THREE.BoxGeometry(0.045, 0.045, 0.045); break;
    case "diamond": geo = new THREE.OctahedronGeometry(0.035); break;
    case "ring": geo = new THREE.TorusGeometry(0.035, 0.011, 8, 20); break;
    default: geo = new THREE.SphereGeometry(0.03, 16, 12);
  }
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: s.color, emissive: s.color, emissiveIntensity: 0.35, metalness: 0.2, roughness: 0.4 }));
  return mesh;
}

function partColor(body, i) { return ["#8ea3c0", "#c7a6ff", "#7ed6a0", "#ffb86b"][i % 4]; }

function disposeObject(o) { o.geometry?.dispose?.(); if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose()); else o.material?.dispose?.(); }

function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
const tmp = { u: 0, v: 0, w: 0, speed: 0, shear: 0, inside: false };
const tmpC = { r: 0, g: 0, b: 0 };
