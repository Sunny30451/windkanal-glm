// Statischer Server für Dokploy mit CSP und /healthz. APP_BASE_PATH (z. B. /aerolab) wird pro Request abgezogen.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const BASE = (process.env.APP_BASE_PATH || "").replace(/\/+$/, "");
const ROOT = resolve(here, process.env.STATIC_DIR || "build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const CSP = ["default-src 'self'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:", "connect-src 'self'", "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'self'"].join("; ");

const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  let path = decodeURIComponent(url.pathname);
  if (path === "/healthz" || path === BASE + "/healthz") { res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify({ ok: true, app: "aerolab-wk01", base: BASE, time: new Date().toISOString() })); return; }
  if (BASE) { if (!path.startsWith(BASE)) { res.writeHead(404, { "content-type": "text/plain" }); res.end("Not found"); return; } path = path.slice(BASE.length) || "/"; }
  if (path === "/") path = "/index.html";
  const file = resolve(ROOT, "." + path);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end("Forbidden"); return; }
  try {
    const s = await stat(file);
    if (!s.isFile()) throw new Error("no file");
    const data = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream", "content-security-policy": CSP, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": path.endsWith(".html") ? "no-cache" : "public, max-age=3600", "content-length": data.length });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain; charset=utf-8" }); res.end("Nicht gefunden");
  }
});
server.listen(PORT, () => console.log(`aerolab-wk01 serving ${ROOT} at http://0.0.0.0:${PORT}${BASE || "/"}`));
