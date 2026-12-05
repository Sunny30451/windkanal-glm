// Druckbeiwert-Farbskala Cp ∈ [−1, 1]: blau (Sog) → weiß → rot (Stau).
export function cpColor(cp, out) {
  const t = Math.max(-1, Math.min(1, cp));
  if (t >= 0) { out.r = 1; out.g = 1 - t * 0.75; out.b = 1 - t; }
  else { out.r = 1 + t * 0.6; out.g = 1 + t * 0.45; out.b = 1; }
  return out;
}

export function cpCss(cp) {
  const c = cpColor(cp, { r: 0, g: 0, b: 0 });
  return `rgb(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)})`;
}
