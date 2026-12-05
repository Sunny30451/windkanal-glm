// UI-Bausteine: Bedienelemente aus dem Parameterkatalog, Panels, Fenster, Dialoge, Statusleiste.
import { PANEL_DEFS, resolvePanel, buildCatalog, GROUPS } from "./params.js";
import { translate } from "./i18n.js";
import { formatNumber, formatLength, formatForce, formatSigned, formatPercent } from "./format.js";
import { isCompound } from "./parts.js";
import { LIMITS } from "./config.js";

export function h(tag, attrs = {}, children = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k === "html") el.innerHTML = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c) el.append(c);
  return el;
}

export function ctrlRow(labelText, control, valueEl, extraClass = "") {
  const row = h("div", { class: "ctrl " + extraClass }, [h("label", { class: "ctrl__label", text: labelText }), control, valueEl].filter(Boolean));
  return row;
}

// Bedienelement für einen Parameter; liefert { el, sync }.
export function renderControl(app, p) {
  const t = (s) => app.t(s);
  const lang = app.state.settings.language;
  const valueEl = h("span", { class: "ctrl__value" });
  let control;
  const syncs = [];
  const fmt = (v) => {
    if (p.unit === "m") return formatLength(v, lang);
    if (typeof v === "number") return formatNumber(v, lang, p.step >= 1 ? 0 : p.step >= 0.1 ? 1 : 2) + (p.unit ? " " + p.unit : "");
    return String(v);
  };
  switch (p.type) {
    case "range": {
      control = h("div", { class: "ctrl__range" });
      const range = h("input", { type: "range", min: p.min, max: p.max, step: p.step, "aria-label": t(p.label) });
      const num = h("input", { type: "number", min: p.min, max: p.max, step: p.step, "aria-label": t(p.label) });
      control.append(range, num);
      const apply = (v) => {
        if (p.disabled) return;
        const vv = Math.min(p.max, Math.max(p.min, v));
        p.set(vv); app.commit("param");
        sync();
      };
      range.addEventListener("input", () => apply(Number(range.value)));
      num.addEventListener("change", () => apply(Number(num.value)));
      syncs.push(() => {
        const v = p.get();
        range.value = v; num.value = typeof v === "number" ? v : "";
        range.disabled = !!p.disabled; num.disabled = !!p.disabled;
        valueEl.textContent = fmt(v);
      });
      if (p.quick) {
        const quick = h("div", { class: "quick" }, p.quick.map((q) => h("button", { class: "btn btn--sm", type: "button", text: formatNumber(q, lang, 2) + "×", onclick: () => apply(q) })));
        control.append(quick);
      }
      break;
    }
    case "toggle": {
      control = h("button", { class: "switch", type: "button", role: "switch", "aria-label": t(p.label) });
      control.addEventListener("click", () => { if (p.disabled) return; p.set(!p.get()); app.commit("param"); sync(); });
      syncs.push(() => { control.setAttribute("aria-checked", String(!!p.get())); control.disabled = !!p.disabled; valueEl.textContent = p.get() ? t("Ein") : t("Aus"); });
      break;
    }
    case "select": {
      control = h("select", { "aria-label": t(p.label) }, (p.options || []).map(([v, label]) => h("option", { value: v, text: t(label), disabled: p.disabled?.includes(v) })));
      control.addEventListener("change", () => { p.set(control.value); app.commit("param"); sync(); });
      syncs.push(() => { control.value = String(p.get()); valueEl.textContent = t((p.options || []).find((o) => String(o[0]) === String(p.get()))?.[1] ?? p.get()); });
      break;
    }
    case "color": {
      control = h("input", { type: "color", "aria-label": t(p.label) });
      control.addEventListener("input", () => { p.set(control.value); app.commit("param"); });
      syncs.push(() => { control.value = p.get(); valueEl.textContent = p.get(); });
      break;
    }
    case "text": {
      control = h("input", { type: "text", maxlength: p.maxLength ?? 40, "aria-label": t(p.label) });
      control.addEventListener("input", () => { p.set(control.value.slice(0, p.maxLength ?? 40)); app.commit("param"); });
      syncs.push(() => { if (document.activeElement !== control) control.value = p.get(); });
      break;
    }
    case "readout": {
      control = h("span", { class: "ctrl__readout" });
      syncs.push(() => { valueEl.textContent = String(p.get() ?? "–"); valueEl.classList.add("ctrl__value--accent"); });
      break;
    }
    case "action": {
      control = h("button", { class: "btn btn--sm", type: "button", text: t(p.label) });
      control.addEventListener("click", () => { if (control.disabled) return; p.run(); });
      syncs.push(() => { control.disabled = !!p.disabled; valueEl.remove(); control.style.gridColumn = "1 / -1"; control.style.justifySelf = "start"; });
      break;
    }
    default: control = h("span", { text: "?" });
  }
  const row = ctrlRow(t(p.label), control, valueEl, p.type === "readout" ? "ctrl--readout" : p.type === "action" ? "ctrl--action" : p.type === "select" || p.type === "color" || p.type === "text" ? "" : "");
  if (p.type === "action") { row.classList.add("ctrl--wide"); }
  const sync = () => syncs.forEach((f) => f());
  sync();
  return { el: row, sync };
}

export function renderSection(app, title, params, collapsible = true) {
  const closedKey = "sec." + title;
  const closed = app.rt.closedSections[closedKey];
  const sec = h("div", { class: "section" + (closed ? " section--closed" : "") });
  const body = h("div", { class: "section__body" });
  const head = h("div", { class: "section__head", role: "button", tabindex: "0", onclick: () => toggleSection(app, closedKey, sec), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSection(app, closedKey, sec); } } }, [h("h4", { text: title })]);
  sec.append(head, body);
  return { el: sec, body };
}

function toggleSection(app, key, sec) {
  app.rt.closedSections[key] = !app.rt.closedSections[key];
  sec.classList.toggle("section--closed", !!app.rt.closedSections[key]);
}

// Widget-Renderer je Art.
export function renderWidget(app, w) {
  const lang = app.state.settings.language;
  const t = (s) => app.t(s);
  switch (w.kind) {
    case "qTile": {
      const s = app.ctx.summary;
      const el = h("div", { class: "tile" }, [h("div", {}, [h("div", { class: "tile__label", text: t("Staudruck") + " q∞" }), h("div", { class: "tile__value" }, [h("span", { class: "qval", text: formatNumber(s.q, lang, 1) }), h("span", { class: "tile__unit", text: "Pa" })])])]);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 110 54"); svg.setAttribute("class", "gauge");
      svg.innerHTML = `<path d="M8 48 A47 47 0 0 1 102 48" fill="none" stroke="#26355a" stroke-width="7" stroke-linecap="round"/><path d="M8 48 A47 47 0 0 1 102 48" fill="none" stroke="#4da3ff" stroke-width="7" stroke-linecap="round" stroke-dasharray="147" stroke-dashoffset="147" id="gaugeArc"/><text x="55" y="46" text-anchor="middle" fill="#e6edf7" font-size="10" font-family="IBM Plex Mono">50 %</text>`;
      el.append(svg);
      el.sync = () => { el.querySelector(".qval").textContent = formatNumber(s.q, lang, 1); const frac = Math.min(1, s.q / 3000); const arc = el.querySelector("#gaugeArc"); if (arc) arc.setAttribute("stroke-dashoffset", String(147 * (1 - frac))); const txt = svg.querySelector("text"); if (txt) txt.textContent = formatPercent(frac, lang, 0); };
      return el;
    }
    case "sensorList": {
      const wrap = h("div");
      const render = () => {
        wrap.innerHTML = "";
        const tbl = h("table", { class: "list" });
        tbl.append(h("tr", {}, [h("th", { text: t("Sensor") }), h("th", { text: t("Druck Δp") + " (Pa)" }), h("th", { text: "Cp" }), h("th", { text: t("Lokale Geschwindigkeit") + " (m/s)" })]));
        for (const s of app.state.sensors) {
          tbl.append(h("tr", {}, [h("td", {}, [h("i", { class: "sw", style: "background:" + s.color }), s.name + (s.active === false ? " (" + t("Aus") + ")" : "")]), h("td", { text: formatNumber(s.measured?.dp ?? 0, lang, 1) }), h("td", { text: formatNumber(s.measured?.cp ?? 0, lang, 3) }), h("td", { text: formatNumber(s.measured?.speed ?? 0, lang, 2) })]));
        }
        wrap.append(tbl);
      };
      render(); wrap.sync = render;
      return wrap;
    }
    case "chart": {
      const canvas = h("canvas", { class: "chart" });
      const draw = () => app.chart.draw(canvas);
      canvas.sync = draw;
      return canvas;
    }
    case "derivedTiles": {
      const s = app.ctx.summary; const d = app.ctx.derived;
      const mk = (label, value, unit, extra) => h("div", { class: "tile" }, [h("div", { class: "tile__label", text: t(label) }), h("div", { class: "tile__value" }, [h("span", { text: value }), h("span", { class: "tile__unit", text: unit })]), extra].filter(Boolean));
      const liftTile = mk("Auftrieb / Abtrieb", formatSigned(s.lift, lang, 1), "N", h("div", { class: "bar" }, [h("div", { style: "width:" + Math.min(100, Math.abs(s.lift) / Math.max(1, s.q * app.ctx.hull.width * app.ctx.hull.depth) * 50) + "%;background:" + (s.lift >= 0 ? "#38d398" : "#ff9f43") })]));
      const el = h("div", { class: "tiles" }, [
        mk("Reynolds-Zahl", s.re > 1e6 ? formatNumber(s.re / 1e6, lang, 2) : formatNumber(s.re / 1e3, lang, 0), s.re > 1e6 ? "Mio." : "Tsd."),
        mk("Blockage", formatPercent(s.beta, lang, 1), ""),
        mk("Widerstand (c_D)", formatNumber(d.cD, lang, 3), " · " + formatForce(s.drag, lang)),
        mk("Volumenstrom", formatNumber(s.volumeFlow, lang, 2), "m³/s"),
        liftTile,
      ]);
      el.sync = () => {};
      return el;
    }
    case "partTabs": {
      const el = h("div", { class: "tabs", role: "tablist" });
      const render = () => {
        el.innerHTML = "";
        app.state.parts.forEach((p) => el.append(h("button", { type: "button", role: "tab", "aria-selected": String(app.rt.activePart === p.id), text: p.shape === "compound" ? `${t("Werkstück 1")} (${t("Verbund aus")} ${p.children.length} ${t("Bauteilen")})` : p.name, onclick: () => { app.rt.activePart = p.id; app.renderPanels(); } })));
        if (isCompound(app.state.parts)) el.append(h("span", { class: "hintline", text: t("Werkstück 1 ist die Bezeichnung für den Verbund") }));
      };
      render(); el.sync = render;
      return el;
    }
    case "sensorTabs": {
      const el = h("div", { class: "tabs", role: "tablist" });
      const render = () => {
        el.innerHTML = "";
        app.state.sensors.forEach((s) => el.append(h("button", { type: "button", role: "tab", "aria-selected": String(app.rt.activeSensor === s.id), text: s.name, onclick: () => { app.rt.activeSensor = s.id; app.renderPanels(); } }, [h("i", { class: "dotc", style: "background:" + s.color })])));
        el.append(h("button", { class: "btn btn--sm", type: "button", text: t("+ Sensor"), disabled: app.state.sensors.length >= LIMITS.sensors, onclick: () => app.addSensor() }), h("button", { class: "btn btn--sm btn--danger", type: "button", text: t("Entfernen"), disabled: app.state.sensors.length < 2, onclick: () => app.removeSensor() }));
      };
      render(); el.sync = render;
      return el;
    }
    case "plumeTabs": {
      const el = h("div", { class: "tabs", role: "tablist" });
      const render = () => {
        el.innerHTML = "";
        app.state.plumes.forEach((p) => el.append(h("button", { type: "button", role: "tab", "aria-selected": String(app.rt.activePlume === p.id), text: p.name, onclick: () => { app.rt.activePlume = p.id; app.renderPanels(); } })));
        el.append(h("button", { class: "btn btn--sm", type: "button", text: t("+ Rauchfahne"), disabled: app.state.plumes.length >= LIMITS.smoke, onclick: () => app.addPlume() }), h("button", { class: "btn btn--sm btn--danger", type: "button", text: t("Entfernen"), disabled: app.state.plumes.length < 2, onclick: () => app.removePlume() }));
      };
      render(); el.sync = render;
      return el;
    }
    default: return h("div", { text: w.kind });
  }
}

// Panel-Körper mit Abschnitten (reine Parameter + Widgets).
export function renderPanelBody(app, panel) {
  const body = h("div", { class: "panel-body" });
  const syncs = [];
  const params = panel.builtin ? resolvePanel(PANEL_DEFS.find((d) => d.id === panel.id), app.catalog, { part: app.rt.activePart, sensor: app.rt.activeSensor, plume: app.rt.activePlume }) : panel.params.map((id) => app.catalog.find((p) => p.id === id)).filter(Boolean);
  if (panel.builtin) {
    const def = PANEL_DEFS.find((d) => d.id === panel.id);
    let idx = 0;
    for (const sec of def.sections) {
      const n = sec.params.length;
      const { el, body: sb } = renderSection(app, app.t(sec.title), null);
      for (const w of params.slice(idx, idx + n)) { if (!w) continue; const node = w.type === "widget" ? renderWidget(app, w) : renderControl(app, w); sb.append(node.el ?? node); if (node.sync) syncs.push(node.sync); }
      idx += n;
      body.append(el);
    }
  } else {
    for (const w of params) { const node = w.type === "widget" ? renderWidget(app, w) : renderControl(app, w); body.append(node.el ?? node); if (node.sync) syncs.push(node.sync); }
  }
  // Kontrolle-Syncs registrieren (alle .ctrl-Elemente über einen gemeinsamen Refresh)
  body.sync = () => syncs.forEach((f) => f());
  body.append(h("div", { class: "morehint", text: app.t("Weitere Parameter ↓") }));
  return body;
}
