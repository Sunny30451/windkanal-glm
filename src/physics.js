// Luftdaten, Kanalflächen, Blockage, Reynolds, Widerstand und Auftrieb (reine Funktionen, testbar in Node).
import { CHANNEL } from "./config.js";

export const AIR = Object.freeze({ R: 287.05, gamma: 1.4, mu0: 1.716e-5, T0: 273.15, S: 110.4 });
export const COEFFICIENTS = Object.freeze({
  box: Object.freeze({ cD: 1.05, cLmax: 0.62 }),
  sphere: Object.freeze({ cD: 0.47, cLmax: 0 }),
  cylinder: Object.freeze({ cD: 1.0, cLmax: 0.3 }),
  cone: Object.freeze({ cD: 0.5, cLmax: 0.28 }),
  import: Object.freeze({ cD: 0.9, cLmax: 0.66 }),
});

// Ideales Gas + Sutherland-Zähigkeit. T in °C, p in hPa.
export function airState(temperatureC, pressureHpa) {
  const T = temperatureC + 273.15;
  const p = pressureHpa * 100;
  const rho = p / (AIR.R * T);
  const ratio = T / AIR.T0;
  const mu = AIR.mu0 * Math.pow(ratio, 1.5) * (AIR.T0 + AIR.S) / (T + AIR.S);
  return { T, p, rho, mu, nu: mu / rho };
}

export function speedOfSound(temperatureC) {
  return Math.sqrt(AIR.gamma * AIR.R * (temperatureC + 273.15));
}

export function machNumber(v, temperatureC) {
  const a = speedOfSound(temperatureC);
  return a > 0 ? v / a : 0;
}

export function channelArea(form, D) {
  switch (form) {
    case "round": return Math.PI * D * D / 4;
    case "square": return D * D;
    case "hex": return Math.sqrt(3) / 2 * D * D;
    case "free": return D * D; // Referenzfläche des Testbereichs, keine Wände
    default: return 0;
  }
}

export function channelHalfHeight(form, D) {
  return form === "free" ? CHANNEL.freeFieldHalfHeight : D / 2;
}

export function blockageRatio(frontArea, area, form) {
  if (form === "free" || !(area > 0)) return 0;
  return Math.max(0, frontArea / area);
}

export function effectiveVelocity(v, beta) {
  const b = Math.min(Math.max(beta, 0), CHANNEL.blockageCap);
  return v / (1 - b);
}

export function blockageSurcharge(beta) {
  const b = Math.min(Math.max(beta, 0), CHANNEL.blockageCap);
  return 1 / (1 - b) - 1;
}

export function stagnationPressure(rho, v) {
  return 0.5 * rho * v * v;
}

export function reynolds(v, length, nu) {
  if (!(nu > 0)) return 0;
  return Math.abs(v) * length / nu;
}

export function pressureCoefficient(localSpeed, vRef) {
  if (!(vRef > 0)) return 0;
  return 1 - (localSpeed / vRef) * (localSpeed / vRef);
}

export function volumeFlow(v, area) {
  return v * area;
}

export function coefficientsFor(shape) {
  return COEFFICIENTS[shape] ?? COEFFICIENTS.import;
}

// Anströmwinkel (Grad) aus der Drehung um die Querachse (z): positiv = Nase nach oben.
export function angleOfAttack(rotationDeg) {
  return rotationDeg?.z ?? 0;
}

// Druckbeiwert-Auftriebsformel: c_L = c_L,max · sin(2α).
export function liftCoefficient(cLmax, alphaDeg) {
  if (!cLmax) return 0;
  return cLmax * Math.sin(2 * alphaDeg * Math.PI / 180);
}

// Widerstand F = q · Σ c_D,i · A_i über alle wirksamen Körper.
export function dragForce(q, bodies) {
  let sum = 0;
  for (const b of bodies) {
    if (!b.active) continue;
    sum += coefficientsFor(b.shape).cD * b.frontArea;
  }
  return q * sum;
}

export function dragCoefficientArea(bodies) {
  let sum = 0;
  for (const b of bodies) if (b.active) sum += coefficientsFor(b.shape).cD * b.frontArea;
  return sum;
}

// Auftrieb L = q · c_L · A je Körper, summiert; positiv = Auftrieb.
export function liftForce(q, bodies) {
  let sum = 0;
  for (const b of bodies) {
    if (!b.active) continue;
    const cL = liftCoefficient(coefficientsFor(b.shape).cLmax, angleOfAttack(b.rotationDeg));
    sum += cL * b.frontArea;
  }
  return q * sum;
}

export function totalLiftCoefficient(bodies) {
  let area = 0;
  let sum = 0;
  for (const b of bodies) {
    if (!b.active) continue;
    const cL = liftCoefficient(coefficientsFor(b.shape).cLmax, angleOfAttack(b.rotationDeg));
    sum += cL * b.frontArea;
    area += b.frontArea;
  }
  return area > 0 ? sum / area : 0;
}

// Deterministische, glatte Pseudo-Turbulenz (Summe zweier Inkommensurabler Sinus + Rauschterm) für Sensoren.
export function turbulence(seed, t, amplitude = 1) {
  const s = (seed * 12.9898 + 78.233) % 6.283185;
  const a = Math.sin(t * 9.7 + s) * 0.6 + Math.sin(t * 23.1 + s * 2.3) * 0.25 + Math.sin(t * 3.3 + s * 0.7) * 0.15;
  return a * amplitude;
}

export function summarize(state, air) {
  const { channel, sim, workpiece, bodies } = state;
  const area = channelArea(channel.form, channel.diameter);
  const front = bodies.reduce((s, b) => s + (b.active ? b.frontArea : 0), 0);
  const beta = blockageRatio(front, area, channel.form);
  const vEff = effectiveVelocity(sim.speed, beta);
  const q = stagnationPressure(air.rho, vEff);
  const hullLength = state.hull.length;
  return {
    area, front, beta, vEff, q, surcharge: blockageSurcharge(beta),
    re: reynolds(vEff, hullLength, air.nu),
    drag: dragForce(q, bodies),
    lift: liftForce(q, bodies),
    cL: totalLiftCoefficient(bodies),
    volumeFlow: volumeFlow(sim.speed, area),
    warn: beta > CHANNEL.blockageWarn && channel.form !== "free",
    mach: machNumber(vEff, sim.temperature),
  };
}
