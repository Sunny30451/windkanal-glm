// Zustand, Bedienlogik, Panels/Fenster, Messwerte, Einstellungen, Import/Export, Persistenz.
import { APP, LIMITS, CAMERA, CHANNEL, UI, SMOKE, SENSORS, LAYERS, WORKPIECE } from "./config.js";
import { projectedArea, defaultState, createPart, createSensor, createPlume, defaultSettings, defaultLayers, effectiveBodies, hullBox, isCompound, mergeParts, splitCompound, clampWorkpiece, exceedsChannel, positionLimits, sensorsOnFrontFace, sensorWorldPosition, workpieceOrigin, defaultSensors } from "./parts.js";
import { airState, channelArea, channelHalfHeight, summarize, pressureCoefficient, turbulence } from "./physics.js";
import { buildCatalog, PANEL_DEFS, GROUPS } from "./params.js";
import { buildExport as buildExportIo, validateImport as validateImportIo, applyImport as applyImportIo } from "./io.js";
import { translate } from "./i18n.js";
import { formatNumber, formatLength, formatForce, formatSigned, formatDateISO } from "./format.js";
import { WindTunnelScene } from "./scene.js";
import { renderControl, renderWidget, renderPanelBody, renderSection, h } from "./ui.js";
import { snapSensor, snapPart } from "./snap.js";
import { importModelFile, isSupportedModel } from "./modelImport.js";

const $ = (id) => document.getElementById(id);

class Chart {
  constructor() { this.window = 12; this.data = new Map(); }
  reset() { this.data.clear(); }
  push(t, sensors) {
    for (const s of sensors) {
      let d = this.data.get(s.id);
      if (!d) { d = { t: [], v: [], color: s.color, name: s.name }; this.data.set(s.id, d); }
      d.color = s.color; d.name = s.name;
      d.t.push(t); d.v.push(s.measured?.dp ?? 0);
      const tMin = t - this.window;
      while (d.t.length && d.t[0] < tMin) { d.t.shift(); d.v.shift(); }
    }
  }
  draw(canvas) {
    const c = canvas.getContext("2d");
    const W = canvas.clientWidth || canvas.width || 300, H = canvas.clientHeight || 170;
    if (canvas.width !== W * 2) { canvas.width = W * 2; canvas.height = H * 2; }
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.clearRect(0, 0, W, H);
    let min = -1, max = 1;
    for (const d of this.data.values()) for (const v of d.v) { if (v < min) min = v; if (v > max) max = v; }
    if (max - min < 1) { const m = (max + min) / 2; min = m - 0.5; max = m + 0.5; }
    c.strokeStyle = "#26355a"; c.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const y = 10 + (H - 26) * i / 4; c.beginPath(); c.moveTo(36, y); c.lineTo(W - 8, y); c.stroke(); }
    c.fillStyle = "#6f7f9c"; c.font = "10px IBM Plex Mono";
    c.fillText(formatNumber(max, "de", 0), 2, 12); c.fillText(formatNumber(min, "de", 0), 2, H - 8);
    c.fillStyle = "#a7b6cf"; c.fillText("Δp (Pa) · 12 s", 36, H - 8);
    for (const d of this.data.values()) {
      c.strokeStyle = d.color; c.lineWidth = 1.5; c.beginPath();
      d.t.forEach((t, i) => { const x = 36 + (W - 44) * (1 - (this.window - (this.now - t)) / this.window); const y = 10 + (H - 26) * (1 - (d.v[i] - min) / (max - min)); if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); });
      c.stroke();
    }
  }
}

class App {
  constructor() {
    this.rt = { paused: false, activePart: 1, activeSensor: 1, activePlume: 1, closedSections: {}, selection: null, view: "hero", gpu: true, renderer: "", software: false };
    this.state = defaultState();
    this.layout = defaultLayout();
    this.ctx = {};
    this.chart = new Chart();
    this.syncs = [];
    this.dirty = true; this.saveTimer = null;
    this.sampleAcc = 0; this.lastT = 0; this.simT = 0;
    this.gpuAllowed = true;
  }

  t(s) { return translate(s, this.state.settings.language); }

  // ---------- Kontext (Physik) ----------
  computeContext() {
    const s = this.state;
    const air = airState(s.sim.temperature, s.sim.pressure);
    const bodies = effectiveBodies(s.parts).map((b) => ({ ...b, frontArea: frontAreaOf(b) }));
    const hull = hullBox(bodies);
    const partial = { channel: s.channel, sim: s.sim, hull, bodies };
    const summary = summarize(partial, air);
    const halfHeight = channelHalfHeight(s.channel.form, s.channel.diameter);
    const frontEdge = frontEdgeOf(s, hull);
    const alpha = bodies.length ? (bodies[0].rotation.z ?? 0) : 0;
    const area = summary.front || 1;
    const cD = (() => { let sum = 0; for (const b of bodies) if (b.active) sum += (coefficientFor(b.shape)) * b.frontArea; return sum / area; })();
    this.ctx = { air, summary, hull, bodies, halfHeight, halfWidth: halfHeight, frontEdge, derived: { cD, alpha }, collision: exceedsChannel(s, hull), limits: positionLimits(s, hull) };
    this.catalog = buildCatalog(this, this.ctx);
    this.catalogMap = new Map(this.catalog.map((p) => [p.id, p]));
  }

  // ---------- Layout ----------
  defaultLayout() { return defaultLayout(); }

  // ---------- Commit ----------
  commit(kind = "param") {
    this.computeContext();
    this.scheduleSync();
    this.scheduleSave();
  }

  scheduleSync() {
    if (this.syncPending) return;
    this.syncPending = true;
    requestAnimationFrame(() => { this.syncPending = false; this.syncAll(); });
  }

  syncAll() {
    if (this.scene) {
      this.scene.setState(this.state, this.ctx);
      this.scene.setLength((this.state.layers.flowLength ?? SMOKE.flowLength.default) / 100);
      this.scene.retarget(this.ctx.hull, this.state.workpiece);
    }
    for (const f of this.syncs) f();
    this.renderStatus();
    this.renderHud();
    this.renderLegend();
  }


  // ---------- Persistenz ----------
  scheduleSave() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try { localStorage.setItem(APP.storageKey, JSON.stringify(this.buildExport(true))); } catch (e) { /* Quota oder Datenschutzmodus */ }
    }, APP.saveDelayMs);
  }

  loadPersisted() {
    try {
      const raw = localStorage.getItem(APP.storageKey);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (data?.format !== APP.exportFormat) return false;
      this.applyImport(data, { settings: true, layout: true, objects: true, sensors: true });
      return true;
    } catch { return false; }
  }

  // ---------- Messwerte ----------
  measureSensors(t) {
    const { summary, air } = this.ctx;
    const q = summary.q, vEff = Math.max(1e-6, summary.vEff);
    const field = this.scene?.field;
    const scratch = { u: 0, v: 0, w: 0, speed: 0, shear: 0, inside: false };
    for (const s of this.state.sensors) {
      if (s.active === false) { s.measured = { dp: 0, cp: 0, speed: 0 }; continue; }
      const wp = sensorWorldPosition(this.state, s);
      let speed = vEff;
      if (field?.solved) {
        field.sample(wp.x, wp.y, wp.z, t, scratch);
        speed = scratch.speed;
        // Zellmaske reicht über die Kontur hinaus: Sensor knapp über der Oberfläche leicht nach außen verschiezen
        if (scratch.inside && !field.isInside(wp.x, wp.y, wp.z)) {
          const yc = field.wake.center; const dy = wp.y >= yc ? 0.07 : -0.07;
          speed = field.sample(wp.x, wp.y + dy, wp.z, t, scratch).speed;
        }
      }
      let cp = pressureCoefficient(speed, vEff);
      const turb = turbulence(s.id * 7 + 3, t, UI.turbulenceAmplitude);
      cp = Math.max(-1.6, Math.min(1.4, cp + turb * (0.15 + 0.85 * Math.min(1, Math.abs(cp)))));
      s.measured = { dp: cp * q, cp, speed: Math.max(0, speed * (1 + turb)) };
    }
  }

  // ---------- Aktionen ----------
  togglePause() { this.rt.paused = !this.rt.paused; this.renderTopbar(); this.renderStatus(); }
  resetAll() {
    const keep = { language: this.state.settings.language };
    this.state = defaultState();
    this.state.settings.language = keep.language;
    this.rt.activePart = 1; this.rt.activeSensor = 1; this.rt.activePlume = 1; this.rt.selection = null;
    this.layout = defaultLayout();
    this.chart.reset();
    this.commit("reset");
    this.renderAll();
    this.toast(this.t("Einstellungen zurückgesetzt"));
  }
  setLanguage(lang) { this.state.settings.language = lang; document.documentElement.lang = lang; $("app").dataset.lang = lang; this.renderAll(); this.commit("lang"); }

  addPart() {
    if (isCompound(this.state.parts)) { this.toast(this.t("Grenzen erreicht")); return; }
    if (this.state.parts.length >= LIMITS.parts) { this.toast(this.t("Grenzen erreicht")); return; }
    const id = this.state.parts.length + 1;
    const p = createPart(id, { position: { x: 0.6 + 0.3 * (id - 2), y: 0, z: 0 }, dims: { l: 0.5, b: 0.5, t: 0.5 }, shape: "sphere" });
    this.state.parts.push(p);
    this.rt.activePart = id;
    this.renderPanels(); this.commit();
  }
  removePart(id) {
    if (this.state.parts.length < 2 || isCompound(this.state.parts)) return;
    this.state.parts = this.state.parts.filter((p) => p.id !== id);
    this.state.parts.forEach((p, i) => { if (!isCompound([p])) p.name = `B${i + 1}`; p.id = i + 1; });
    this.rt.activePart = this.state.parts[0].id;
    this.renderPanels(); this.commit();
  }
  merge() { this.state.parts = mergeParts(this.state.parts); this.rt.activePart = 1; this.rt.selection = null; this.renderPanels(); this.commit(); }
  split() {
    if (!isCompound(this.state.parts)) return;
    this.state.parts = splitCompound(this.state.parts);
    this.rt.activePart = 1;
    this.renderPanels(); this.commit();
  }
  async requestModelImport(partId) {
    $("modelFile").click();
    this._modelTarget = partId;
  }
  async onModelFile(file) {
    if (!file) return;
    try {
      if (!isSupportedModel(file.name)) throw new Error("Unsupported");
      const geo = await importModelFile(file);
      const part = this.state.parts.find((p) => p.id === this._modelTarget);
      if (part) { part.shape = "import"; part.dims = { ...part.dims }; this.scene.setModelGeometry(part.id, geo); this.toast(`Modell ${file.name} importiert`); }
      this.renderPanels(); this.commit();
    } catch (e) { this.toast(`Import fehlgeschlagen: ${e.message}`); }
  }
  addSensor() {
    if (this.state.sensors.length >= LIMITS.sensors) { this.toast(this.t("Grenzen erreicht")); return; }
    const id = this.state.sensors.length + 1;
    const s = createSensor(id, { position: { x: 0, y: 0.5, z: 0 } });
    this.state.sensors.push(s); this.rt.activeSensor = id; this.renderPanels(); this.commit();
  }
  removeSensor() {
    if (this.state.sensors.length < 2) return;
    this.state.sensors = this.state.sensors.filter((s) => s.id !== this.rt.activeSensor);
    this.state.sensors.forEach((s, i) => { s.id = i + 1; });
    this.rt.activeSensor = this.state.sensors[0].id;
    this.renderPanels(); this.commit();
  }
  sensorsToFront() { this.state.sensors = sensorsOnFrontFace(this.state.sensors, this.ctx.bodies); this.commit(); this.toast(this.t("Sensoren auf Stirnfläche")); }
  addPlume() {
    if (this.state.plumes.length >= LIMITS.smoke) { this.toast(this.t("Grenzen erreicht")); return; }
    const id = this.state.plumes.length + 1;
    this.state.plumes.push(createPlume(id, { x: 0.6 + 0.4 * (id - 1) }));
    this.rt.activePlume = id; this.renderPanels(); this.commit();
  }
  removePlume() {
    if (this.state.plumes.length < 2) return;
    this.state.plumes = this.state.plumes.filter((p) => p.id !== this.rt.activePlume);
    this.state.plumes.forEach((p, i) => { p.id = i + 1; });
    this.rt.activePlume = this.state.plumes[0].id; this.renderPanels(); this.commit();
  }

  setLayer(key, val) { this.state.layers[key] = val; this.applyGpu(); this.commit(); this.renderPanels(); }

  // ---------- GPU ----------
  applyGpu() {
    const want = this.state.layers.gpu !== false && this.gpuAllowed;
    const use = this.scene ? this.scene.setGpu(want) : false;
    this.rt.gpu = use; this.rt.renderer = this.scene?.rendererInfo.name ?? ""; this.rt.software = !!this.scene?.rendererInfo.software;
    if (this.state.layers.gpu && this.rt.software && want === false) { /* Software-Renderer: automatisch CPU */ }
  }

  // ---------- Auswahl/Bewegung ----------
  select(sel) { this.rt.selection = sel; this.scene?.setSelection(sel); this.renderSelHud(); }
  onClick(sel) { if (sel?.type === "part" && isCompound(this.state.parts)) this.rt.activePart = 1; }
  onMove(sel, d) {
    const snap = this.state.settings;
    if (sel.type === "sensor") {
      const s = this.state.sensors.find((x) => x.id === sel.id); if (!s) return;
      s.position = { x: clampStepTo(s.position.x + d.x), y: clampStepTo(s.position.y + d.y), z: clampStepTo(s.position.z + d.z) };
      if (snap.snapEnabled) { const r = snapSensor(s, this.ctx.bodies, (snap.snapDistance || 0) / 100); if (r) s.position = r.position; }
    } else {
      const parts = this.state.parts;
      if (isCompound(parts)) { parts[0].position = { x: clampStepTo(parts[0].position.x + d.x), y: clampStepTo(parts[0].position.y + d.y), z: clampStepTo(parts[0].position.z + d.z) }; }
      else { const part = parts.find((x) => x.id === sel.id) ?? parts[0]; if (!part) return;
        part.position = { x: clampStepTo(part.position.x + d.x), y: clampStepTo(part.position.y + d.y), z: clampStepTo(part.position.z + d.z) };
        if (snap.snapEnabled) { const r = snapPart(part, effectiveBodies(parts).filter((b) => b.id !== part.id), (snap.snapDistance || 0) / 100); if (r) part.position = r.position; } }
    }
    this.commit();
  }
  onRotate(sel, d) {
    const wrap = (v) => ((v + 540) % 360) - 180;
    if (sel.type === "sensor") { const s = this.state.sensors.find((x) => x.id === sel.id); if (!s) return; s.rotation = { ...s.rotation, y: wrap(s.rotation.y + d.yaw), x: wrap(s.rotation.x + d.pitch) }; }
    else { const parts = this.state.parts; const part = isCompound(parts) ? parts[0] : (parts.find((x) => x.id === sel.id) ?? parts[0]); if (!part) return;
      part.rotation = { ...part.rotation, y: wrap(part.rotation.y + d.yaw), z: wrap(part.rotation.z + d.pitch) }; }
    this.commit();
  }
  nudge(dx, dy, dz) {
    const sel = this.rt.selection; if (!sel) { this.moveWorkpiece(dx, dy, dz); return; }
    this.onMove(sel, { x: dx, y: dy, z: dz });
  }
  moveWorkpiece(dx, dy, dz) {
    const w = this.state.workpiece; w.distance += dx; w.height += dy; w.lateral += dz;
    this.state.workpiece = clampWorkpiece(this.state, this.ctx.hull);
    this.commit();
  }

  // ---------- Tastatur ----------
  onKey(e) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
    const st = e.shiftKey ? WORKPIECE.keyboardStepLarge : WORKPIECE.keyboardStep;
    switch (e.key) {
      case " ": e.preventDefault(); this.togglePause(); return;
      case "r": case "R": this.resetAll(); return;
      case "1": case "2": case "3": case "4": case "5": case "6": this.setView(CAMERA.views[Number(e.key) - 1].id); return;
      case "Escape": if (document.querySelector("dialog[open]")) { document.querySelectorAll("dialog[open]").forEach((d) => d.close()); return; } this.select(null); return;
      case "ArrowLeft": e.preventDefault(); this.nudge(-st, 0, 0); return;
      case "ArrowRight": e.preventDefault(); this.nudge(st, 0, 0); return;
      case "ArrowUp": e.preventDefault(); this.nudge(0, st, 0); return;
      case "ArrowDown": e.preventDefault(); this.nudge(0, -st, 0); return;
      case "w": case "W": this.rotateKey("z", -1, e.shiftKey); return;
      case "s": case "S": this.rotateKey("z", 1, e.shiftKey); return;
      case "a": case "A": this.rotateKey("y", -1, e.shiftKey); return;
      case "d": case "D": this.rotateKey("y", 1, e.shiftKey); return;
      case "q": case "Q": this.rotateKey("x", -1, e.shiftKey); return;
      case "e": case "E": this.rotateKey("x", 1, e.shiftKey); return;
    }
  }
  rotateKey(axis, dir, large) {
    const sel = this.rt.selection; if (!sel) return;
    const step = (large ? WORKPIECE.rotationStepLarge : WORKPIECE.rotationStep) * dir;
    if (sel.type === "sensor") { const s = this.state.sensors.find((x) => x.id === sel.id); if (s) s.rotation = { ...s.rotation, [axis]: wrap180(s.rotation[axis] + step) }; }
    else { const parts = this.state.parts; const p = isCompound(parts) ? parts[0] : parts.find((x) => x.id === sel.id); if (p) p.rotation = { ...p.rotation, [axis]: wrap180(p.rotation[axis] + step) }; }
    this.commit();
  }

  // ---------- Ansicht / HUD ----------
  setView(id) { this.rt.view = id; this.scene?.setView(id); this.renderTopbar(); }
  renderTopbar() {
    const s = this.state, lang = s.settings.language, t = (x) => this.t(x);
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => { const key = el.getAttribute("data-i18n"); el.textContent = translate(key, lang); });
    document.querySelectorAll("[data-i18n-title]").forEach((el) => el.title = t(el.getAttribute("data-i18n-title")));
    const vb = $("viewButtons"); vb.innerHTML = "";
    for (const v of CAMERA.views) vb.append(h("button", { type: "button", "aria-pressed": String(this.rt.view === v.id), "data-view": v.id, text: t({ hero: "3/4", side: "Seite", front: "Front", top: "Oben", rear: "Heck", bottom: "Unten" }[v.id]), onclick: () => this.setView(v.id) }));
    $("btnPause").textContent = this.rt.paused ? t("Fortsetzen") : t("Pause");
    const formText = { round: "Geschlossener Kanal", square: "Geschlossener Kanal", hex: "Geschlossener Kanal", free: "Freies Gelände" }[s.channel.form];
    $("envMeta").textContent = `${t(formText)} · ${formatNumber(s.sim.temperature, lang, 0)} °C · ${s.sim.pressure.toFixed(0)} hPa · ${this.rt.gpu ? "GPU" : "CPU"}`;
    $("livePill").classList.toggle("pill--paused", this.rt.paused);
    $("livePill").querySelector("span").textContent = this.rt.paused ? t("Simulation pausiert") : t("Simulation läuft");
    $("hudRig").textContent = `${t("Prüfstand")} · ${APP.testRig} / ${t({ round: "Rund", square: "Quadrat", hex: "Sechseck", free: "Freies Gelände" }[s.channel.form])}`;
    $("hudSpeed").textContent = formatNumber(s.sim.speed, lang, 1) + " m/s";
  }
  renderHud() { const s = this.state, lang = s.settings.language; if (this.ctx.summary) $("hudSpeed").textContent = formatNumber(this.ctx.summary.vEff, lang, 1) + " m/s"; }
  renderLegend() {
    const s = this.ctx.summary; if (!s) return;
    const [mn, mx] = this.scene?.cpRange ?? [-1, 1];
    $("cpMin").textContent = formatNumber(mn * s.q, this.state.settings.language, 0) + " Pa";
    $("cpMax").textContent = "+" + formatNumber(mx * s.q, this.state.settings.language, 0) + " Pa";
  }
  renderSelHud() {
    const el = $("selHud");
    if (!this.rt.selection) { el.hidden = true; return; }
    el.hidden = false;
    const sel = this.rt.selection;
    const name = sel.type === "sensor" ? (this.state.sensors.find((x) => x.id === sel.id)?.name ?? "S") : "B" + (isCompound(this.state.parts) ? "1" : sel.id);
    el.innerHTML = `<b>${this.t("Ausgewählt")} ${name}</b><span>${this.t("Ziehen bewegt · rechte Maustaste dreht · Pfeiltasten 0,01 m")}</span>`;
  }
  renderDock() {
    const dock = $("dock"); dock.innerHTML = ""; const t = (x) => this.t(x);
    const labels = { flow: "Strömung", marks: "Messmarken", sensors: "Sensoren", shell: "Kanalhülle", pressure: "Druckfarben", forces: "Kraftvektoren" };
    for (const key of LAYERS.dock) dock.append(h("button", { type: "button", "aria-pressed": String(this.state.layers[key] !== false), text: t(labels[key]), onclick: () => this.setLayer(key, this.state.layers[key] === false) }));
  }
  renderStatus() {
    const s = this.ctx.summary; if (!s) return;
    const lang = this.state.settings.language, t = (x) => this.t(x);
    $("sbState").classList.toggle("pill--paused", this.rt.paused);
    $("sbState").querySelector("span").textContent = this.rt.paused ? t("Pausiert") : t("Simulation läuft");
    $("sbQ").innerHTML = `${formatNumber(s.q, lang, 1)} <small>Pa</small>`;
    const lift = s.lift; const arrow = $("liftArrowChar");
    arrow.textContent = Math.abs(lift) < 0.01 ? "→" : lift > 0 ? "↑" : "↓";
    arrow.className = "liftarrow " + (Math.abs(lift) < 0.01 ? "zero" : lift > 0 ? "up" : "down");
    $("sbLiftValue").textContent = formatNumber(Math.abs(lift), lang, 1);
    const chips = $("sbSensors"); chips.innerHTML = "";
    for (const sn of this.state.sensors) chips.append(h("div", { class: "chip" }, [h("b", { text: sn.name }), h("span", { text: sn.active === false ? "–" : formatNumber(sn.measured?.dp ?? 0, lang, 1) + " Pa" })]));
  }

  // ---------- Panels/Fenster ----------
  panelById(id) { return this.layout.panels.find((p) => p.id === id); }
  windowById(id) { return this.layout.windows.find((w) => w.id === id); }

  renderPanels() {
    this.computeContext();
    for (const w of this.layout.windows) this.renderWindow(w);
    const ws = $("workspaceBody");
    if (ws.firstChild) ws.innerHTML = "";
    const main = this.windowById("main");
    const tabs = this.makeTabs(main, "main");
    ws.append(tabs);
    const active = this.panelById(main.active);
    if (active) ws.append(this.panelBodyEl(active));
    $("workspaceTitle").textContent = active ? this.t(active.title) : "";
    this.renderStatus();
  }

  makeTabs(win, winId) {
    const el = h("div", { class: "panel-tabs", role: "tablist" });
    for (const id of win.panels) {
      const p = this.panelById(id); if (!p || !p.visible) continue;
      const b = h("button", { type: "button", role: "tab", "aria-selected": String(win.active === id), draggable: "true", text: p.builtin ? p.title : p.title }, [p.builtin ? h("span", { class: "num", text: PANEL_DEFS.find((d) => d.id === id)?.num ?? "" }) : null]);
      b.addEventListener("click", () => { win.active = id; this.renderPanels(); this.scheduleSave(); });
      b.addEventListener("dragstart", (e) => { this.dragTab = { panelId: id, from: winId, startX: e.clientX, startY: e.clientY }; e.dataTransfer.setData("text/plain", id); });
      b.addEventListener("dragend", () => { setTimeout(() => { this.dragTab = null; }, 50); });
      el.append(b);
    }
    el.append(h("button", { class: "btn btn--sm", type: "button", text: "+", title: this.t("Einstellungen") + " · " + this.t("Panels"), onclick: () => this.openSettings("panels") }));
    return el;
  }

  panelBodyEl(panel) {
    const body = renderPanelBody(this, panel);
    this.syncs = this.syncs.filter((f) => !f._panel);
    const f = () => body.sync();
    f._panel = true;
    this.syncs.push(f);
    return body;
  }

  renderWindow(win) {
    if (win.id === "main") return;
    const host = $("windows");
    let el = host.querySelector(`[data-win="${win.id}"]`);
    if (!el) {
      el = h("div", { class: "window", "data-win": win.id });
      host.append(el);
    }
    el.classList.toggle("window--min", !!win.minimized);
    el.classList.toggle("hidden", !win.visible);
    el.style.left = win.x + "px"; el.style.top = win.y + "px"; el.style.width = win.w + "px"; el.style.height = win.h + "px";
    el.style.zIndex = String(10 + this.layout.zOrder.indexOf(win.id));
    el.innerHTML = "";
    const head = h("div", { class: "window__head", onpointerdown: (e) => this.startWindowDrag(e, win, el) }, [h("span", { class: "window__title", text: this.t(win.title) }), h("button", { class: "window__btn", type: "button", "aria-label": this.t("Minimieren"), text: "▾", onclick: (e) => { e.stopPropagation(); win.minimized = !win.minimized; this.renderWindow(win); this.scheduleSave(); } }), h("button", { class: "window__btn", type: "button", "aria-label": this.t("Schließen"), text: "✕", onclick: () => this.closeWindow(win.id) })]);
    const tabs = this.makeTabs(win, win.id);
    const body = h("div", { class: "window__body" });
    const active = this.panelById(win.active);
    if (active) body.append(this.panelBodyEl(active));
    const grip = h("div", { class: "window__grip", onpointerdown: (e) => this.startWindowResize(e, win) });
    el.append(head, tabs, body, grip);
    el.addEventListener("pointerdown", () => this.focusWindow(win.id), { once: true });
    el.onpointerdown = () => this.focusWindow(win.id);
  }

  focusWindow(id) { this.layout.zOrder = this.layout.zOrder.filter((x) => x !== id).concat(id); for (const w of this.layout.windows) if (w.id !== "main") this.renderWindow(w); }
  startWindowDrag(e, win, el) {
    if (e.target.closest("button")) return;
    const sx = e.clientX - win.x, sy = e.clientY - win.y;
    const move = (ev) => { win.x = Math.max(0, ev.clientX - sx); win.y = Math.max(0, ev.clientY - sy); el.style.left = win.x + "px"; el.style.top = win.y + "px"; };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); this.scheduleSave(); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    this.focusWindow(win.id);
  }
  startWindowResize(e, win) {
    e.preventDefault();
    const sw = win.w, sh = win.h, sx = e.clientX, sy = e.clientY;
    const move = (ev) => { win.w = Math.max(UI.windowMin.width, Math.min(UI.windowMax.width, sw + ev.clientX - sx)); win.h = Math.max(UI.windowMin.height, Math.min(UI.windowMax.height, sh + ev.clientY - sy)); this.renderWindow(win); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); this.scheduleSave(); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  }
  closeWindow(id) {
    const win = this.windowById(id); if (!win || id === "main") return;
    for (const pid of win.panels) { const p = this.panelById(pid); if (p) { p.window = "main"; this.windowById("main").panels.push(pid); } }
    this.layout.windows = this.layout.windows.filter((w) => w.id !== id);
    this.layout.zOrder = this.layout.zOrder.filter((z) => z !== id);
    $("windows").querySelector(`[data-win="${id}"]`)?.remove();
    this.renderPanels(); this.scheduleSave();
  }
  addWindow(title) {
    const id = "w" + Date.now().toString(36);
    const n = this.layout.windows.length;
    this.layout.windows.push({ id, title: title || this.t("Fenster") + " " + (n + 1), x: 60 + n * 24, y: 60 + n * 24, w: 360, h: 420, minimized: false, visible: true, panels: [], active: null });
    this.layout.zOrder.push(id);
    return id;
  }
  addPanel() {
    const id = "p" + Date.now().toString(36);
    this.layout.panels.push({ id, title: this.t("Panel") + " " + (this.layout.panels.length - 6), builtin: false, params: [], visible: true, window: "main" });
    this.windowById("main").panels.push(id);
    this.windowById("main").active = id;
    this.renderPanels(); this.scheduleSave();
    return id;
  }
  deletePanel(id) {
    const p = this.panelById(id); if (!p || p.builtin) return;
    this.layout.panels = this.layout.panels.filter((x) => x.id !== id);
    for (const w of this.layout.windows) { w.panels = w.panels.filter((x) => x !== id); if (w.active === id) w.active = w.panels[0] ?? null; }
    this.renderPanels(); this.scheduleSave();
  }

  // Tab per Drag aus dem Fenster lösen (Desktop).
  initDragOut() {
    const stage = document.querySelector(".stage-wrap");
    stage.addEventListener("dragover", (e) => { e.preventDefault(); });
    stage.addEventListener("drop", (e) => {
      e.preventDefault();
      const drag = this.dragTab; if (!drag) return;
      const panel = this.panelById(drag.panelId); if (!panel) return;
      const fromWin = this.windowById(drag.from);
      if (fromWin) { fromWin.panels = fromWin.panels.filter((x) => x !== drag.panelId); if (fromWin.active === drag.panelId) fromWin.active = fromWin.panels[0] ?? null; }
      let win = this.layout.windows.find((w) => w.id !== "main" && w.visible && e.clientX >= w.x && e.clientX <= w.x + w.w && e.clientY >= w.y && e.clientY <= w.y + w.h);
      if (!win) { const id = this.addWindow(panel.title); win = this.windowById(id); win.x = Math.max(0, e.clientX - 180); win.y = Math.max(0, e.clientY - 20); }
      win.panels.push(drag.panelId); win.active = drag.panelId; panel.window = win.id;
      this.focusWindow(win.id);
      this.renderPanels(); this.scheduleSave();
      this.dragTab = null;
    });
  }

  // ---------- Einstellungen (Dialog) ----------
  openSettings(area = "general") { this.settingsArea = area; this.renderSettings(); $("settingsDialog").showModal(); }
  renderSettings() {
    const t = (x) => this.t(x);
    const areas = [["general", "Allgemein"], ["panels", "Panels"], ["windows", "Fenster"], ["sensors", "Sensoren"], ["io", "Import / Export"]];
    const tabs = $("settingsTabs"); tabs.innerHTML = "";
    for (const [id, label] of areas) tabs.append(h("button", { type: "button", role: "tab", "aria-selected": String(this.settingsArea === id), text: t(label), onclick: () => { this.settingsArea = id; this.renderSettings(); } }));
    const body = $("settingsBody"); body.innerHTML = "";
    if (this.settingsArea === "general") {
      const { el, body: sb } = renderSection(this, t("Allgemein"), null, false);
      for (const id of ["settings.language", "settings.units", "settings.detail", "settings.fontHeadings", "settings.fontText", "settings.fontValues", "settings.snapEnabled", "settings.snapDistance"]) { const p = this.catalogMap.get(id); if (p) sb.append(renderControl(this, p).el); }
      el.append(h("p", { class: "hintline", text: t("Die drei Schriftgrößen wirken getrennt auf Überschriften, Fließtexte und Messwerte in Panels, Tabs, Dialogen und Statusleiste.") }));
      body.append(el);
    } else if (this.settingsArea === "panels") {
      const sec = renderSection(this, t("Panels"), null, false);
      const rows = h("div", { class: "rows" });
      for (const p of this.layout.panels) rows.append(h("div", { class: "row" }, [h("input", { type: "text", value: p.title, "aria-label": t("Name"), onchange: (e) => { p.title = e.target.value; this.renderPanels(); this.scheduleSave(); } }), h("button", { class: "btn btn--sm", type: "button", "aria-pressed": String(p.visible), text: p.visible ? t("Sichtbar") : t("Ausgeblendet"), onclick: (e) => { p.visible = !p.visible; e.target.textContent = p.visible ? t("Sichtbar") : t("Ausgeblendet"); this.renderPanels(); this.scheduleSave(); } }), h("button", { class: "btn btn--sm", type: "button", text: t("Fensterposition X/Y"), onclick: () => this.focusPanelWindow(p) }), p.builtin ? h("span", { class: "hintline", text: "fest" }) : h("button", { class: "btn btn--sm btn--danger", type: "button", text: t("Panel löschen"), onclick: () => this.deletePanel(p.id) })]));
      rows.append(h("button", { class: "btn btn--sm", type: "button", text: t("+ Panel"), onclick: () => this.addPanel() }));
      sec.body.append(rows);
      body.append(sec.el);
      const cat = renderSection(this, t("Alle Objekte"), null, false);
      const wrap = h("div", { class: "catalog" });
      const target = h("select", { "aria-label": t("Panel") }, this.layout.panels.filter((p) => !p.builtin).map((p) => h("option", { value: p.id, text: p.title })));
      if (!target.options.length) target.append(h("option", { value: "", text: t("+ Panel") + " …" }));
      const byGroup = Map.groupBy ? Map.groupBy(this.catalog.filter((p) => p.type !== "widget"), (p) => p.group) : null;
      const groups = byGroup ? [...byGroup.entries()] : GROUPS.map((g) => [g.id, this.catalog.filter((p) => p.group === g.id)]);
      for (const [gid, params] of groups) {
        const g = GROUPS.find((x) => x.id === gid);
        const box = h("div", { class: "catalog__group" }, [h("h5", { text: g ? g.label : gid })]);
        for (const p of params) box.append(h("label", {}, [h("input", { type: "checkbox", onchange: (e) => { const id = target.value; if (!id) { this.toast(t("+ Panel") + " zuerst"); e.target.checked = false; return; } const panel = this.panelById(id); if (e.target.checked) { if (!panel.params.includes(p.id)) panel.params.push(p.id); } else panel.params = panel.params.filter((x) => x !== p.id); this.scheduleSave(); this.renderPanels(); } }), " " + p.label + (p.label !== t(p.label) ? "" : "")]));
        wrap.append(box);
      }
      cat.body.append(h("div", { class: "export__row" }, [h("span", { class: "hintline", text: t("Panel") + " → " }), target]), wrap);
      body.append(cat.el);
    } else if (this.settingsArea === "windows") {
      const sec = renderSection(this, t("Fenster"), null, false);
      const rows = h("div", { class: "rows" });
      for (const w of this.layout.windows) {
        rows.append(h("div", { class: "row" }, [h("input", { type: "text", value: w.title, disabled: w.id === "main", "aria-label": t("Name"), onchange: (e) => { w.title = e.target.value; this.renderPanels(); this.scheduleSave(); } }), h("label", {}, [h("input", { type: "checkbox", checked: w.visible, onchange: (e) => { w.visible = e.target.checked; this.renderPanels(); this.scheduleSave(); } }), " " + t("Sichtbar")]), w.id === "main" ? h("span", { class: "hintline", text: t("Hauptfenster") }) : h("button", { class: "btn btn--sm btn--danger", type: "button", text: t("Fenster schließen"), onclick: () => this.closeWindow(w.id) })]));
        const pos = h("div", { class: "row" }, [h("span", { class: "hintline", text: t("Links / Oben") }), h("input", { type: "number", value: w.x, onchange: (e) => { w.x = Number(e.target.value); this.renderPanels(); this.scheduleSave(); } }), h("input", { type: "number", value: w.y, onchange: (e) => { w.y = Number(e.target.value); this.renderPanels(); this.scheduleSave(); } }), h("span", { class: "hintline", text: t("Breite / Höhe") })]);
        const size = h("div", { class: "row" }, [h("input", { type: "number", value: w.w, min: UI.windowMin.width, onchange: (e) => { w.w = Number(e.target.value); this.renderPanels(); this.scheduleSave(); } }), h("input", { type: "number", value: w.h, min: UI.windowMin.height, onchange: (e) => { w.h = Number(e.target.value); this.renderPanels(); this.scheduleSave(); } }), h("button", { class: "btn btn--sm", type: "button", text: t("Auto"), onclick: () => { w.w = 420; w.h = 460; this.renderPanels(); this.scheduleSave(); } })]);
        rows.append(pos, size);
        const inWin = h("div", { class: "row" }, [h("span", { class: "hintline", text: t("Panels in diesem Fenster") })]);
        for (const p of this.layout.panels) inWin.append(h("label", { style: "margin-right:8px;font-size:.9em" }, [h("input", { type: "checkbox", checked: w.panels.includes(p.id), onchange: (e) => { if (e.target.checked) { for (const o of this.layout.windows) o.panels = o.panels.filter((x) => x !== p.id); w.panels.push(p.id); if (!w.active) w.active = p.id; } else w.panels = w.panels.filter((x) => x !== p.id); this.renderPanels(); this.scheduleSave(); } }), " " + p.title]));
        rows.append(inWin);
      }
      rows.append(h("button", { class: "btn btn--sm", type: "button", text: t("+ Fenster"), onclick: () => { this.addWindow(); this.renderSettings(); this.scheduleSave(); } }));
      sec.body.append(rows);
      body.append(sec.el);
    } else if (this.settingsArea === "sensors") {
      const sec = renderSection(this, t("Sensoren"), null, false);
      const tabs = renderWidget(this, { kind: "sensorTabs" });
      sec.body.append(tabs);
      for (const id of [`sensor.${this.rt.activeSensor}.active`, `sensor.${this.rt.activeSensor}.hidden`, `sensor.${this.rt.activeSensor}.name`, `sensor.${this.rt.activeSensor}.color`, `sensor.${this.rt.activeSensor}.shape`, `sensor.${this.rt.activeSensor}.fontSize`, `sensor.${this.rt.activeSensor}.x`, `sensor.${this.rt.activeSensor}.y`, `sensor.${this.rt.activeSensor}.z`, `sensor.${this.rt.activeSensor}.rotx`, `sensor.${this.rt.activeSensor}.roty`, `sensor.${this.rt.activeSensor}.rotz`]) { const p = this.catalogMap.get(id); if (p) sec.body.append(renderControl(this, p).el); }
      body.append(sec.el);
      this.syncs.push(() => { tabs.sync(); });
    } else if (this.settingsArea === "io") {
      body.append(this.renderIo());
    }
  }

  focusPanelWindow(p) {
    const w = this.windowById(p.window ?? "main");
    this.toast(`${p.title}: ${w.id === "main" ? "Hauptfenster" : `${Math.round(w.x)}, ${Math.round(w.y)}`}`);
  }

  // ---------- Import / Export ----------
  buildExport() { return buildExportIo(this.state, this.layout); }
  validateImport(data) { return validateImportIo(data); }
  applyImport(data, sel = { settings: true, layout: true, objects: true, sensors: true }) {
    applyImportIo(this.state, this.layout, data, sel);
    this.rt.activePart = 1; this.rt.activeSensor = 1; this.rt.activePlume = 1;
    this.chart.reset();
    this.commit(); this.renderAll();
  }
  exportJson() { return JSON.stringify(this.buildExport(true), null, 2); }
  downloadExport() {
    const blob = new Blob([this.exportJson()], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
    a.download = `aerolab-testaufbau-${formatDateISO()}.json`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  renderIo() {
    const t = (x) => this.t(x);
    const wrap = h("div", { class: "export" });
    const checks = {};
    const row = h("div", { class: "export__row" }, [["settings", "Einstellungen"], ["layout", "Panels & Fenster"], ["objects", "Objekte"], ["sensors", "Sensoren"]].map(([k, label]) => h("label", {}, [h("input", { type: "checkbox", checked: true, onchange: (e) => { checks[k] = e.target.checked; } }), " " + t(label)])));
    const area = h("textarea", { "aria-label": "JSON", spellcheck: "false" });
    const status = h("p", { class: "hintline", text: `Format: ${APP.exportFormat} · Version ${APP.exportVersion}` });
    const doExport = () => { area.value = this.exportJson(); status.textContent = t("Exportiert") + " · " + new Date().toLocaleString(this.state.settings.language === "en" ? "en-US" : "de-DE"); };
    wrap.append(row, h("div", { class: "export__row" }, [h("button", { class: "btn", type: "button", text: t("Exportieren"), onclick: doExport }), h("button", { class: "btn", type: "button", text: t("Download"), onclick: () => this.downloadExport() }), h("button", { class: "btn", type: "button", text: t("Datei wählen"), onclick: () => { const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json"; inp.onchange = async () => { try { const txt = await inp.files[0].text(); area.value = txt; } catch (e) { this.toast(e.message); } }; inp.click(); } })]), area, h("div", { class: "export__row" }, [h("button", { class: "btn btn--primary", type: "button", text: t("Importieren"), onclick: () => { try { const data = JSON.parse(area.value); this.applyImport(data, { settings: checks.settings !== false, layout: checks.layout !== false, objects: checks.objects !== false, sensors: checks.sensors !== false }); status.textContent = t("Importiert") + " · " + new Date().toLocaleTimeString(); this.renderSettings(); } catch (e) { status.textContent = t("Ungültiges Format") + ": " + e.message; } } })]), status);
    doExport();
    return wrap;
  }

  toast(msg) {
    const el = $("toast"); el.textContent = msg; el.hidden = false;
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => { el.hidden = true; }, UI.toastMs);
  }

  renderAll() {
    this.renderTopbar(); this.renderDock(); this.renderPanels(); this.renderSelHud();
    document.documentElement.style.setProperty("--scale-head", this.state.settings.fontHeadings / 100);
    document.documentElement.style.setProperty("--scale-text", this.state.settings.fontText / 100);
    document.documentElement.style.setProperty("--scale-values", this.state.settings.fontValues / 100);
  }

  // ---------- Loop ----------
  startLoop() {
    const loop = (now) => {
      const dt = Math.min(0.05, this.lastT ? (now - this.lastT) / 1000 : 0.016);
      this.lastT = now;
      if (!this.rt.paused) {
        this.simT += dt * this.state.sim.timeFactor;
        this.sampleAcc += dt * this.state.sim.timeFactor;
        const interval = 1 / this.state.sim.sampleRate;
        if (this.sampleAcc >= interval) {
          this.sampleAcc = 0;
          this.measureSensors(this.simT);
          this.chart.now = this.simT;
          this.chart.push(this.simT, this.state.sensors);
          this.renderStatus();
          for (const f of this.syncs) f();
        }
      }
      this.scene?.frame(this.rt.paused ? 0 : dt, this.state.sim.timeFactor);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  // ---------- Initialisierung ----------
  async init(progress) {
    const step = async (label, fn, frac) => { $("loadingStatus").textContent = label; $("loadingBar").style.width = frac * 100 + "%"; await new Promise((r) => setTimeout(r, 20)); if (fn) fn(); };
    await step("Zustand wird geladen…", () => { this.loadPersisted(); this.computeContext(); }, 0.1);
    await step("Szene wird aufgebaut…", () => {
      try {
        this.scene = new WindTunnelScene($("gl"), $("labels"), { onSelect: (sel) => this.select(sel), onMove: (a, b) => this.onMove(a, b), onRotate: (a, b) => this.onRotate(a, b), onClick: (h) => this.onClick(h), onHud: () => {}, onLegend: (l) => this.cpLegend = l });
        this.rt.renderer = this.scene.rendererInfo.name; this.rt.software = this.scene.rendererInfo.software;
      } catch (e) {
        $("webglError").classList.remove("hidden");
        console.error(e);
      }
    }, 0.35);
    await step("Strömungsfeld wird gelöst…", () => { this.scene?.setState(this.state, this.ctx); }, 0.6);
    await step("Partikel und Rauchfahnen…", () => { this.scene?.flow.seedAll(true); this.scene?.syncPlumes(); }, 0.8);
    await step("Panels und Fenster…", () => {
      this.applyGpu();
      this.renderAll();
      this.scene?.setLength(this.state.layers.flowLength ?? SMOKE.flowLength.default);
      this.scene?.retarget(this.ctx.hull, this.state.workpiece);
      this.setView("hero");
      this.measureSensors(0);
      this.bindUi();
      window.addEventListener("resize", () => this.scene?.resize());
      document.addEventListener("keydown", (e) => this.onKey(e));
    }, 1);
    $("loading").classList.add("hidden");
    this.startLoop();
  }

  bindUi() {
    $("btnPause").addEventListener("click", () => this.togglePause());
    $("btnReset").addEventListener("click", () => this.resetAll());
    $("btnSettings").addEventListener("click", () => this.openSettings("general"));
    $("wsSettings").addEventListener("click", () => this.openSettings("panels"));
    $("wsMinimize").addEventListener("click", () => { $("workspace").classList.toggle("workspace--min"); });
    $("btnHelp").addEventListener("click", () => $("helpDialog").showModal());
    document.querySelectorAll("dialog [data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));
    document.querySelectorAll("dialog").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));
    $("modelFile").addEventListener("change", (e) => this.onModelFile(e.target.files[0]));
    this.initDragOut();
    this.applyResponsive();
    window.matchMedia("(max-width: 1180px)").addEventListener("change", () => this.applyResponsive());
  }
  applyResponsive() {
    const compact = window.innerWidth <= 1180;
    $("windows").classList.toggle("windows--stacked", compact);
  }
}

function defaultLayout() {
  const panels = PANEL_DEFS.map((d) => ({ id: d.id, title: d.title, builtin: true, params: [], visible: true, window: "main" }));
  return { panels, windows: [{ id: "main", title: "Hauptfenster", x: 0, y: 0, w: 380, h: 600, minimized: false, visible: true, panels: panels.map((p) => p.id), active: "windkanal" }], zOrder: ["main"] };
}

function frontAreaOf(b) { return projectedArea(b); }
function coefficientFor(shape) { return ({ box: 1.05, sphere: 0.47, cylinder: 1.0, cone: 0.5, import: 0.9 })[shape] ?? 0.9; }
function frontEdgeOf(s, hull) { return s.workpiece.distance + (hull.empty ? 0 : hull.min.x); }
function clampStepTo(v) { return Math.round(Math.min(2.5, Math.max(-2.5, v)) * 100) / 100; }
function wrap180(v) { return ((v + 540) % 360) - 180; }

const app = new App();
window.__aerolab = app;
app.init().catch((e) => { console.error(e); $("loadingStatus").textContent = "Fehler: " + e.message; });
