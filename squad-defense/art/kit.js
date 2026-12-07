// Shared drawing kit for the bug and base art (soft-shaded realism style, same
// look as soldier.js). Canvas 2D only: paths, gradients and outlines.
//
// Light comes from the top-left of the screen; drop shadows fall down-right.

export const TAU = Math.PI * 2;
export const WORLD_LIGHT = [-0.62, -0.78];
export const SHADOW_DIR = [0.58, 0.81];

// ---------------------------------------------------------------- colors ---
export function hexToRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgba = (a, al = 1) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`;
export function toHex(c) {
  if (c[0] === '#') return c;
  const m = c.match(/[\d.]+/g).map(Number);
  return '#' + m.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}
// mix() runs for every part of every figure on every frame with the same few arguments, so its answers are remembered
const MIX_CACHE = new Map();
export function mix(h, t, amt) {
  const key = `${h}|${t}|${amt}`;
  let r = MIX_CACHE.get(key);
  if (r !== undefined) return r;
  const a = hexToRgb(toHex(h)), b = hexToRgb(toHex(t));
  r = toHex(rgba(a.map((v, i) => v + (b[i] - v) * amt)));
  if (MIX_CACHE.size > 6000) MIX_CACHE.clear();
  MIX_CACHE.set(key, r);
  return r;
}
export const light = (h, a) => mix(h, '#ffffff', a);
export const dark = (h, a) => mix(h, '#000000', a);
const ALPHA_CACHE = new Map();
export const alpha = (h, a) => {
  const key = h + '|' + a;
  let r = ALPHA_CACHE.get(key);
  if (r === undefined) { r = rgba(hexToRgb(toHex(h)), a); if (ALPHA_CACHE.size > 6000) ALPHA_CACHE.clear(); ALPHA_CACHE.set(key, r); }
  return r;
};

export function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = (k) => k * k * (3 - 2 * k);

// ------------------------------------------------------------ path utils ---
export function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(rx, 0.01), Math.max(ry, 0.01), rot, 0, TAU); }
export function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))); }
export function capsule(c, ax, ay, bx, by, ra, rb) {
  const ang = Math.atan2(by - ay, bx - ax), nx = -Math.sin(ang), ny = Math.cos(ang);
  c.beginPath(); c.moveTo(ax + nx * ra, ay + ny * ra); c.lineTo(bx + nx * rb, by + ny * rb);
  c.arc(bx, by, rb, ang + Math.PI / 2, ang - Math.PI / 2, true);
  c.lineTo(ax - nx * ra, ay - ny * ra);
  c.arc(ax, ay, ra, ang - Math.PI / 2, ang + Math.PI / 2, true); c.closePath();
}
export function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
// smooth closed blob through points (quadratic midpoints)
export function smooth(c, pts) {
  const n = pts.length;
  c.beginPath();
  const m = (i) => [(pts[i % n][0] + pts[(i + 1) % n][0]) / 2, (pts[i % n][1] + pts[(i + 1) % n][1]) / 2];
  const s = m(n - 1); c.moveTo(s[0], s[1]);
  for (let i = 0; i < n; i++) { const e = m(i); c.quadraticCurveTo(pts[i][0], pts[i][1], e[0], e[1]); }
  c.closePath();
}
// two-bone IK: knee position bending toward `side` (+1 / -1)
export function ik(s, h, a, b, side) {
  const dx = h[0] - s[0], dy = h[1] - s[1];
  const d = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 0.01, a + b - 0.01);
  const base = Math.atan2(dy, dx);
  const off = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const ang = base + off * side;
  return [s[0] + Math.cos(ang) * a, s[1] + Math.sin(ang) * a];
}
// world light turned into an object's local space
export function lightFor(facing) {
  return [
    WORLD_LIGHT[0] * Math.cos(-facing) - WORLD_LIGHT[1] * Math.sin(-facing),
    WORLD_LIGHT[0] * Math.sin(-facing) + WORLD_LIGHT[1] * Math.cos(-facing),
  ];
}
// soft elliptical drop shadow
export function blob(c, ex, ey, rx, ry, a, rot = 0) {
  c.save(); c.translate(ex, ey); c.rotate(rot); c.scale(Math.max(rx, 0.01), Math.max(ry, 0.01));
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore();
}

// --------------------------------------------------------------- painter ---
// Soft-shaded fill: radial gradient lit from L, thin outline, rim light on the
// lit edge, optional gloss highlight (chitin, paint, glass).
export function painter(c, L, scale, outline = 'rgba(10,6,4,0.85)') {
  const hi = scale >= 0.95;
  const ow = 1.3;
  function stroke(w = 1, col = outline) { c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = col; c.lineWidth = ow * w; c.stroke(); }
  function grad(base, cx, cy, r, gloss = 0) {
    const g = c.createRadialGradient(cx + L[0] * r * 0.5, cy + L[1] * r * 0.5, r * 0.05, cx, cy, r * 1.25);
    g.addColorStop(0, light(base, 0.22 + gloss * 0.22));
    g.addColorStop(0.55, base);
    g.addColorStop(1, dark(base, 0.55));
    return g;
  }
  function part(build, base, cx, cy, r, o = {}) {
    build(); c.fillStyle = grad(base, cx, cy, r, o.gloss ? 1 : 0); c.fill();
    if (o.under) o.under();
    if (o.ow !== 0) { build(); stroke(o.ow ?? 1); }
    if (hi && o.rim !== false) {
      c.save(); build(); c.clip(); build();
      c.lineWidth = 1.6 * (o.rimW ?? 1);
      const g = c.createLinearGradient(cx + L[0] * r, cy + L[1] * r, cx - L[0] * r, cy - L[1] * r);
      g.addColorStop(0, `rgba(255,255,255,${o.rimA ?? 0.3})`); g.addColorStop(0.35, 'rgba(255,255,255,0)');
      c.strokeStyle = g; c.stroke(); c.restore();
    }
    if (o.gloss) { c.save(); build(); c.clip(); spec(cx, cy, r, o.gloss === true ? 1 : o.gloss); c.restore(); }
  }
  // specular dot on glossy parts, toward the light
  function spec(cx, cy, r, k = 1) {
    const x = cx + L[0] * r * 0.45, y = cy + L[1] * r * 0.45;
    const g = c.createRadialGradient(x, y, 0, x, y, r * 0.45);
    g.addColorStop(0, `rgba(255,250,235,${0.42 * k})`); g.addColorStop(1, 'rgba(255,250,235,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 0.45, 0, TAU); c.fill();
  }
  function line(pts, col, w, dash) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
    if (dash) c.setLineDash(dash); c.stroke(); if (dash) c.setLineDash([]);
  }
  function rivet(x, y, r = 0.7) {
    if (!hi) return;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(x + 0.25, y + 0.25, r, 0, TAU); c.fill();
    c.fillStyle = '#a9b2ba'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(x + L[0] * r * 0.4, y + L[1] * r * 0.4, r * 0.35, 0, TAU); c.fill();
  }
  function glow(x, y, r, col, a = 0.6) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, alpha(col, a)); g.addColorStop(1, alpha(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  function shade(build, cx, cy, r, a = 0.35) {
    c.save(); build(); c.clip();
    const g = c.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.3);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`);
    c.fillStyle = g; c.fillRect(cx - r * 1.4, cy - r * 1.4, r * 2.8, r * 2.8); c.restore();
  }
  // diagonal hazard stripes clipped to a path
  function hazard(build, x, y, w, h, k = 4, cols = ['#e0b234', '#1d1d1b']) {
    c.save(); build(); c.clip('evenodd');
    c.fillStyle = cols[1]; c.fillRect(x, y, w, h);
    c.fillStyle = cols[0];
    for (let s = -h; s < w + h; s += k * 2) { c.beginPath(); c.moveTo(x + s, y); c.lineTo(x + s + k, y); c.lineTo(x + s + k - h, y + h); c.lineTo(x + s - h, y + h); c.closePath(); c.fill(); }
    c.restore();
  }
  return { part, stroke, line, rivet, glow, shade, grad, spec, hazard, hi, c, L };
}
