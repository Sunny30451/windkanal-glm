// Zahlen-, Einheiten- und Volumenstromformatierung (de-DE / en-US).
const LOCALES = { de: "de-DE", en: "en-US" };

export function localeOf(lang) {
  return LOCALES[lang] || "de-DE";
}

export function formatNumber(value, lang, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "–";
  return Number(value).toLocaleString(localeOf(lang), { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function formatUnit(value, unit, lang, digits = 2) {
  return unit ? `${formatNumber(value, lang, digits)} ${unit}` : formatNumber(value, lang, digits);
}

// Wählt eine passende Einheit für Längen (m oder cm) – metrisch, Zoll folgt.
export function formatLength(meters, lang) {
  const a = Math.abs(meters);
  if (a > 0 && a < 0.1) return `${formatNumber(meters * 100, lang, 1)} cm`;
  return `${formatNumber(meters, lang, 2)} m`;
}

export function formatArea(m2, lang) {
  const a = Math.abs(m2);
  if (a > 0 && a < 0.01) return `${formatNumber(m2 * 10000, lang, 1)} cm²`;
  return `${formatNumber(m2, lang, 3)} m²`;
}

export function formatVolumeFlow(m3s, lang) {
  const a = Math.abs(m3s);
  if (a === 0) return `0 ${unitVolume(lang)}`;
  if (a < 0.01) return `${formatNumber(m3s * 1000, lang, 2)} ${lang === "en" ? "dm³/s" : "l/s"}`;
  if (a >= 100) return `${formatNumber(m3s / 1000, lang, 2)} ${lang === "en" ? "×10³ m³/s" : "Tausend m³/s"}`;
  return `${formatNumber(m3s, lang, 2)} ${unitVolume(lang)}`;
}

function unitVolume(lang) {
  return "m³/s";
}

export function formatPercent(fraction, lang, digits = 1) {
  return `${formatNumber(fraction * 100, lang, digits)} %`;
}

export function formatForce(newton, lang) {
  const sign = newton < 0 ? "−" : "";
  const a = Math.abs(newton);
  if (a >= 10000) return `${sign}${formatNumber(a / 1000, lang, 2)} kN`;
  if (a >= 100) return `${sign}${formatNumber(a, lang, 0)} N`;
  return `${sign}${formatNumber(a, lang, 2)} N`;
}

export function formatDimension(l, b, t, lang) {
  return `${formatLength(l, lang)} × ${formatLength(b, lang)} × ${formatLength(t, lang)}`;
}

export function formatSpeedKmh(ms, lang) {
  return `${formatNumber(ms * 3.6, lang, 0)} km/h`;
}

export function formatTime(seconds, lang) {
  return `${formatNumber(seconds, lang, 1)} s`;
}

export function formatSigned(value, lang, digits = 2) {
  const n = Number(value) || 0;
  const text = formatNumber(Math.abs(n), lang, digits);
  if (Math.abs(n) < Math.pow(10, -digits) / 2) return text;
  return `${n < 0 ? "−" : "+"}${text}`;
}

export function formatTemperature(celsius, lang) {
  return `${formatNumber(celsius, lang, 1)} °C`;
}

export function formatPressure(hPa, lang) {
  return `${formatNumber(hPa, lang, 0)} hPa`;
}

export function parseNumber(text, lang) {
  if (typeof text !== "string") return Number(text);
  const cleaned = text.trim().replace(/[^0-9,\-+.]/g, "").replace(",", ".");
  return Number(cleaned);
}

export function formatDateISO(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatTimestamp(date = new Date()) {
  return date.toISOString();
}
