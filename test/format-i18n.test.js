import { test } from "node:test";
import assert from "node:assert/strict";
import { formatNumber, formatLength, formatArea, formatVolumeFlow, formatPercent, formatForce, formatDimension, formatSpeedKmh, formatSigned, parseNumber, formatDateISO, formatTimestamp, formatUnit } from "../src/format.js";
import { translate, I18N_KEYS, hasTranslation } from "../src/i18n.js";

test("Zahlenformat de-DE / en-US", () => {
  assert.equal(formatNumber(1234.5, "de", 1), "1.234,5");
  assert.equal(formatNumber(1234.5, "en", 1), "1,234.5");
  assert.equal(formatNumber(NaN, "de"), "–");
  assert.equal(formatNumber(null, "de"), "–");
  assert.equal(formatUnit(22, "m/s", "de", 0), "22 m/s");
});
test("Längen, Flächen, Volumenstrom mit Einheitenwechsel", () => {
  assert.equal(formatLength(1.5, "de"), "1,50 m");
  assert.equal(formatLength(0.05, "en"), "5.0 cm");
  assert.equal(formatArea(0.005, "de"), "50,0 cm²");
  assert.equal(formatVolumeFlow(0.005, "de"), "5,00 l/s");
  assert.equal(formatVolumeFlow(0.005, "en"), "5.00 dm³/s");
  assert.equal(formatVolumeFlow(69, "de"), "69,00 m³/s");
  assert.equal(formatVolumeFlow(0, "de"), "0 m³/s");
  assert.equal(formatDimension(1, 0.6, 0.4, "de"), "1,00 m × 0,60 m × 0,40 m");
  assert.equal(formatLength(0.04, "de"), "4,0 cm");
});
test("Prozent, Kraft, Geschwindigkeit, vorzeichenbehaftet", () => {
  assert.equal(formatPercent(0.125, "de", 0), "13 %");
  assert.equal(formatForce(15000, "de"), "15,00 kN");
  assert.equal(formatForce(250, "de"), "250 N");
  assert.equal(formatForce(-3.2, "en"), "−3.20 N");
  assert.equal(formatSpeedKmh(10, "de"), "36 km/h");
  assert.equal(formatSigned(-2.5, "de"), "−2,50");
  assert.equal(formatSigned(2.5, "en"), "+2.50");
  assert.equal(formatSigned(0.0001, "de"), "0,00");
  assert.equal(formatSigned(0, "de"), "0,00");
});
test("Parsing und Datumsmuster", () => {
  assert.equal(parseNumber("1,5 m", "de"), 1.5);
  assert.equal(parseNumber("2.75", "en"), 2.75);
  assert.match(formatDateISO(new Date(2026, 11, 5)), /^2026-12-05$/);
  assert.match(formatTimestamp(new Date(0)), /^1970-01-01T/);
});
test("Übersetzungsdatenbank: nicht leer, eindeutig,_ROUNDTRIP", () => {
  assert.ok(I18N_KEYS.length > 250);
  assert.equal(new Set(I18N_KEYS).size, I18N_KEYS.length);
  assert.equal(translate("Windkanal", "en"), "Wind tunnel");
  assert.equal(translate("Windkanal", "de"), "Windkanal");
  assert.equal(translate("Unbekannter Text", "en"), "Unbekannter Text");
  assert.ok(hasTranslation("Staudruck"));
});
