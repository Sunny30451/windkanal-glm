// 3D-Modellimport: STL, OBJ, PLY, AMF, VRML, X3D, Collada → normalisierte BufferGeometry (in Einheitsbox zentriert).
import * as THREE from "three";

const SUPPORTED = ["stl", "obj", "ply", "amf", "wrl", "vrml", "x3d", "dae"];

export function isSupportedModel(name) {
  const ext = name.toLowerCase().split(".").pop();
  return SUPPORTED.includes(ext);
}

export function parseModel(name, buffer) {
  const ext = name.toLowerCase().split(".").pop();
  let geo;
  if (ext === "stl") geo = parseSTL(buffer);
  else if (ext === "obj") geo = parseOBJ(buffer);
  else if (ext === "ply") geo = parsePLY(buffer);
  else if (ext === "amf") geo = parseAmfXML(buffer);
  else if (ext === "x3d") geo = parseX3D(buffer);
  else if (ext === "dae") geo = parseCollada(buffer);
  else if (ext === "wrl" || ext === "vrml") geo = parseVRML(buffer);
  else throw new Error("Unsupported model format: " + ext);
  if (!geo || !geo.attributes.position || geo.attributes.position.count < 3) throw new Error("Model contains no triangles");
  geo.computeBoundingBox();
  normalize(geo);
  geo.computeVertexNormals();
  return geo;
}

export async function importModelFile(file) {
  const buf = await file.arrayBuffer();
  return parseModel(file.name, buf);
}

function textOf(buffer) { return new TextDecoder().decode(buffer instanceof ArrayBuffer ? buffer : new Uint8Array(buffer)); }

export function normalize(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox; const size = new THREE.Vector3(); bb.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const c = new THREE.Vector3(); bb.getCenter(c);
  geo.translate(-c.x, -c.y, -c.z);
  geo.scale(1 / maxDim, 1 / maxDim, 1 / maxDim);
  geo.computeBoundingBox();
  return geo;
}

function buildGeometry(positions, indices) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  if (indices && indices.length) g.setIndex(indices);
  return g;
}

function pushTri(P, a, b, c) { P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }

// ---- STL ----
export function parseSTL(buffer) {
  const bytes = new Uint8Array(buffer);
  const head = textOf(bytes.slice(0, 400)).trim().toLowerCase();
  if (head.startsWith("solid") && head.includes("facet")) return parseSTLAscii(textOf(buffer));
  // Binär: 80 Bytes Header, uint32 Anzahl, je 50 Bytes
  const dv = new DataView(buffer);
  const n = dv.getUint32(80, true);
  const P = [];
  for (let i = 0; i < n; i++) {
    const o = 84 + i * 50;
    pushTri(P, [dv.getFloat32(o + 12, true), dv.getFloat32(o + 16, true), dv.getFloat32(o + 20, true)],
      [dv.getFloat32(o + 24, true), dv.getFloat32(o + 28, true), dv.getFloat32(o + 32, true)],
      [dv.getFloat32(o + 36, true), dv.getFloat32(o + 40, true), dv.getFloat32(o + 44, true)]);
  }
  return buildGeometry(P);
}

function parseSTLAscii(text) {
  const P = []; const v = [];
  const re = /vertex\s+([-+\d.eE]+)\s+([-+\d.eE]+)\s+([-+\d.eE]+)/g;
  let m;
  while ((m = re.exec(text))) { v.push([+m[1], +m[2], +m[3]]); if (v.length === 3) { pushTri(P, v[0], v[1], v[2]); v.length = 0; } }
  return buildGeometry(P);
}

// ---- OBJ ----
export function parseOBJ(buffer) {
  const verts = []; const P = [];
  for (const raw of textOf(buffer).split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("v ")) { const p = line.slice(2).trim().split(/\s+/); verts.push([+p[0], +p[1], +p[2]]); }
    else if (line.startsWith("f ")) {
      const idx = line.slice(2).trim().split(/\s+/).map((t) => Math.abs(parseInt(t.split("/")[0], 10)) - 1);
      for (let i = 1; i < idx.length - 1; i++) pushTri(P, verts[idx[0]], verts[idx[i]], verts[idx[i + 1]]);
    }
  }
  return buildGeometry(P);
}

// ---- PLY (ASCII und binär little/big endian) ----
export function parsePLY(buffer) {
  const bytes = new Uint8Array(buffer);
  const headerEnd = findHeaderEnd(bytes);
  const header = textOf(bytes.slice(0, headerEnd)).toLowerCase();
  const body = buffer.slice(headerEnd);
  const nV = +(header.match(/element\s+vertex\s+(\d+)/)?.[1] ?? 0);
  const nF = +(header.match(/element\s+face\s+(\d+)/)?.[1] ?? 0);
  const props = [...header.matchAll(/property\s+(\w+)\s+(\w+)/g)].map((m) => [m[1], m[2]]);
  const vertexProps = header.slice(0, header.indexOf("element face") > 0 ? header.indexOf("element face") : header.length);
  const nProps = [...vertexProps.matchAll(/property\s+\w+\s+\w+/g)].length;
  const P = [];
  if (header.includes("format ascii")) {
    const lines = textOf(body).trim().split(/\s+/);
    let k = 0; const verts = [];
    for (let i = 0; i < nV; i++) { verts.push([+lines[k], +lines[k + 1], +lines[k + 2]]); k += nProps; }
    for (let i = 0; i < nF; i++) { const n = +lines[k++]; const idx = []; for (let j = 0; j < n; j++) idx.push(+lines[k++]); for (let j = 1; j < n - 1; j++) pushTri(P, verts[idx[0]], verts[idx[j]], verts[idx[j + 1]]); }
  } else {
    const le = header.includes("binary_little_endian");
    const dv = new DataView(body);
    let o = 0; const verts = [];
    const propSize = (type) => (type?.includes("double") ? 8 : type?.includes("32") || type === "float" || type === "int" ? 4 : type?.includes("16") ? 2 : 1);
    for (let i = 0; i < nV; i++) { const v = []; for (let p = 0; p < nProps; p++) { if (p < 3) v.push(dv.getFloat32(o, le)); o += propSize(props[p]?.[0]); } verts.push(v); }
    const nFaceProps = props.length - nProps;
    for (let i = 0; i < nF; i++) { const n = dv.getUint8(o++); const idx = []; for (let j = 0; j < n; j++) { idx.push(dv.getUint32(o, le)); o += 4; } o += nFaceProps * 0; for (let j = 1; j < n - 1; j++) pushTri(P, verts[idx[0]], verts[idx[j]], verts[idx[j + 1]]); }
  }
  return buildGeometry(P);
}

function findHeaderEnd(bytes) { const s = "end_header"; const t = textOf(bytes.slice(0, Math.min(bytes.length, 4096))); const i = t.indexOf(s); return i + s.length + 1; }

// ---- XML-basierte Formate ----
function xml(buffer) { const doc = new DOMParser().parseFromString(textOf(buffer), "application/xml"); if (doc.querySelector("parsererror")) throw new Error("Invalid XML"); return doc; }
function floats(text) { return text.trim().split(/[\s,]+/).filter(Boolean).map(Number); }

export function parseAmf(buffer) {
  const doc = xml(buffer);
  const verts = [...doc.querySelectorAll("vertex > coordinates")].map((c) => [+c.querySelector("x").textContent, +c.querySelector("y").textContent, +c.querySelector("z").textContent]);
  const P = [];
  for (const t of doc.querySelectorAll("triangle")) { pushTri(P, verts[+t.querySelector("v1").textContent], verts[+t.querySelector("v2").textContent], verts[+t.querySelector("v3").textContent]); }
  return buildGeometry(P);
}

export function parseX3D(buffer) {
  const doc = xml(buffer);
  const P = [];
  for (const set of doc.querySelectorAll("TriangleSet, IndexedTriangleSet, IndexedFaceSet, TriangleStripSet")) {
    const points = floats(set.querySelector("coordinate > point")?.getAttribute("point") ?? set.getAttribute("point") ?? "");
    const verts = []; for (let i = 0; i < points.length; i += 3) verts.push([points[i], points[i + 1], points[i + 2]]);
    const idx = floats(set.getAttribute("index") ?? set.querySelector("TriangleSet > coordIndex")?.textContent ?? "");
    if (set.tagName === "IndexedFaceSet") { for (let i = 0; i < idx.length; i++) { const poly = []; while (idx[i] !== -1 && i < idx.length) poly.push(idx[i++]); for (let j = 1; j < poly.length - 1; j++) pushTri(P, verts[poly[0]], verts[poly[j]], verts[poly[j + 1]]); } }
    else if (set.tagName === "IndexedTriangleSet") { for (let i = 0; i < idx.length; i += 3) pushTri(P, verts[idx[i]], verts[idx[i + 1]], verts[idx[i + 2]]); }
    else { for (let i = 0; i < verts.length; i += 3) pushTri(P, verts[i], verts[i + 1], verts[i + 2]); }
  }
  return buildGeometry(P);
}

export function parseCollada(buffer) {
  const doc = xml(buffer);
  const arrays = {};
  for (const fa of doc.querySelectorAll("float_array")) arrays[fa.getAttribute("id")] = floats(fa.textContent);
  const P = [];
  const sources = {};
  for (const src of doc.querySelectorAll("source")) {
    const id = src.getAttribute("id"); const fa = src.querySelector("float_array"); if (!fa) continue;
    const acc = src.querySelector("accessor"); const stride = +(acc?.getAttribute("stride") ?? 3);
    sources[id] = { data: floats(fa.textContent), stride };
  }
  for (const tri of doc.querySelectorAll("triangles, polylist, polygonlist, polygons")) {
    const inputs = {};
    for (const inp of tri.querySelectorAll("input")) {
      const offset = +inp.getAttribute("offset"); const src = inp.getAttribute("source").slice(1);
      const sid = doc.querySelector(`source[id="${src}"]`) ? src : src;
      inputs[offset] = sources[src] ?? { data: arrays[src], stride: 3 };
    }
    const offsets = Object.keys(inputs).map(Number).sort();
    const vOff = +([...tri.querySelectorAll("input")].find((i) => (i.getAttribute("semantic") || "").toUpperCase() === "VERTEX")?.getAttribute("offset") ?? 0);
    const stride = offsets.length;
    const p = floats(tri.querySelector("p")?.textContent ?? "");
    const vcount = tri.getAttribute("count") ? floats(tri.getAttribute("count")) : tri.querySelector("vcount") ? floats(tri.querySelector("vcount").textContent) : null;
    const idx = [];
    const getV = (k) => { const src = inputs[vOff]; const i = p[k * stride + vOff]; return src.data.slice(i * src.stride, i * src.stride + 3); };
    let k = 0;
    if (tri.tagName === "polylist" && vcount) { for (const n of vcount) { const poly = []; for (let j = 0; j < n; j++) poly.push(getV(k++)); for (let j = 1; j < n - 1; j++) pushTri(P, poly[0], poly[j], poly[j + 1]); } }
    else { while (k + 2 < p.length / stride) { for (let j = 1; j < 2; j++) pushTri(P, getV(k), getV(k + 1), getV(k + 2)); k += 3; } }
  }
  return buildGeometry(P);
}

// ---- VRML (Text, coord/coordIndex) ----
export function parseVRML(buffer) {
  const text = textOf(buffer);
  const P = [];
  const re = /coord\s+\[([^\]]*)\]\s*(?:texCoord|color|normal)?[^]*?coordIndex\s+\[([^\]]*)\]/g;
  let m;
  while ((m = re.exec(text))) {
    const nums = floats(m[1].replace(/,/g, " "));
    const verts = []; for (let i = 0; i < nums.length; i += 3) verts.push([nums[i], nums[i + 1], nums[i + 2]]);
    const idx = m[2].split(/[,\s]+/).filter(Boolean).map(Number);
    const poly = [];
    for (const i of idx) { if (i === -1) { for (let j = 1; j < poly.length - 1; j++) pushTri(P, verts[poly[0]], verts[poly[j]], verts[poly[j + 1]]); poly.length = 0; } else poly.push(i); }
  }
  return buildGeometry(P);
}
