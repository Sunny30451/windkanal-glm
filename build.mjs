import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dev = process.argv.includes("--dev");

const bundle = await build({
  entryPoints: [resolve(here, "src/main.js")],
  bundle: true,
  format: "iife",
  target: ["es2020"],
  minify: !dev,
  sourcemap: false,
  legalComments: "none",
  write: false,
  logLevel: "warning",
  define: { "process.env.NODE_ENV": JSON.stringify(dev ? "development" : "production") },
});

const appCode = bundle.outputFiles[0].text.replaceAll("</script", "<\\/script");
const template = await readFile(resolve(here, "src/template.html"), "utf8");
const styles = await readFile(resolve(here, "src/styles.css"), "utf8");

const fontFiles = [
  { family: "Space Grotesk", weight: "300 700", file: "space-grotesk-latin-var.woff2" },
  { family: "IBM Plex Mono", weight: "400", file: "ibm-plex-mono-400.woff2" },
  { family: "IBM Plex Mono", weight: "500", file: "ibm-plex-mono-500.woff2" },
  { family: "IBM Plex Mono", weight: "600", file: "ibm-plex-mono-600.woff2" },
];
const fontRules = [];
for (const f of fontFiles) {
  const data = await readFile(resolve(here, "src/fonts", f.file));
  fontRules.push(`@font-face { font-family: "${f.family}"; font-style: normal; font-weight: ${f.weight}; font-display: swap; src: url("data:font/woff2;base64,${data.toString("base64")}") format("woff2"); }`);
}
const threeLicense = (await readFile(resolve(here, "node_modules/three/LICENSE"), "utf8")).replace(/--/g, "- -").trim().replace(/\n/g, "\n  ");
const ofl = (await readFile(resolve(here, "licenses/OFL-1.1.txt"), "utf8")).replace(/--/g, "- -").trim().replace(/\n/g, "\n  ");
const notices = `<!--
  AEROLAB / WK–01 — eigenständiger virtueller Windkanal (Three.js r169, esbuild-Bundle). Keine Laufzeit-Netzwerkanfragen.
  Three.js r169 — MIT License
  ${threeLicense}
  Space Grotesk (Copyright 2020 The Space Grotesk Project Authors) und IBM Plex Mono (Copyright (c) 2017 IBM Corp.) — SIL Open Font License 1.1
  ${ofl}
-->`;

let html = template
  .replace("/*__FONTS__*/", () => fontRules.join("\n"))
  .replace("/*__STYLES__*/", () => styles)
  .replace("<!--__APP_JS__-->", () => `<script>${appCode}</script>`)
  .replace("</body>", () => notices + "\n</body>");
await mkdir(resolve(here, "build"), { recursive: true });
await writeFile(resolve(here, "build/index.html"), html, "utf8");
const bytes = Buffer.byteLength(html, "utf8");
console.log(`build/index.html written (${(bytes / 1024).toFixed(1)} KiB, ${bytes} bytes, ${dev ? "development" : "minified"})`);
