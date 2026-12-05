// Hand-painted look textures, painted at load time on canvases.
// Muted grimdark palette: soot, rust, wear. No image files to download.
import * as THREE from 'three';
import { rng } from './util.js';

const cache = new Map();

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return [c, c.getContext('2d')];
}

function toTex(c, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const hsl = (h, s, l, a = 1) => `hsla(${h},${s}%,${l}%,${a})`;

// Soft painterly dabs: the base of every material.
function dabs(g, S, r, n, h, s, l, spread, size, alpha = 0.18) {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, rad = size * (0.4 + r());
    g.fillStyle = hsl(h + (r() - .5) * spread, s + (r() - .5) * 10, l + (r() - .5) * 14, alpha);
    g.beginPath(); g.ellipse(x, y, rad, rad * (0.5 + r() * .6), r() * 3, 0, 7); g.fill();
    // Wrap so the texture tiles.
    for (const [dx, dy] of [[S, 0], [-S, 0], [0, S], [0, -S]]) {
      if (x + dx > -rad && x + dx < S + rad && y + dy > -rad && y + dy < S + rad) {
        g.beginPath(); g.ellipse(x + dx, y + dy, rad, rad * .7, 0, 0, 7); g.fill();
      }
    }
  }
}

function strokes(g, S, r, n, len, w, colorFn, angle = Math.PI / 2, wob = 0.3) {
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, a = angle + (r() - .5) * wob, L = len * (0.5 + r());
    g.strokeStyle = colorFn(r);
    g.lineWidth = w * (0.5 + r());
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
      g.beginPath(); g.moveTo(x + dx, y + dy);
      g.lineTo(x + dx + Math.cos(a) * L, y + dy + Math.sin(a) * L); g.stroke();
    }
  }
}

// Drystone: irregular flat stones laid in rough courses, dark gaps, lit top edges.
export function drystone(seed = 1, tint = 0) {
  const key = 'drystone' + seed + tint;
  if (cache.has(key)) return cache.get(key);
  const S = 512, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(30, 12, 13); g.fillRect(0, 0, S, S); // dark mortarless gaps
  let y = 0;
  while (y < S) {
    const ch = 16 + r() * 22; let x = -r() * 60;
    while (x < S) {
      const w = 40 + r() * 90, h = ch * (0.7 + r() * .35);
      const l = 30 + r() * 20, hue = 30 + tint + (r() - .5) * 26, sat = 5 + r() * 12;
      // Flat slabs: squared-off ends with chipped corners, not pebbles.
      const pts = [], cut = () => 2 + r() * 7;
      pts.push([x + cut(), y], [x + w - cut(), y + r() * 3], [x + w, y + cut()], [x + w - r() * 4, y + h - cut()],
               [x + w - cut(), y + h], [x + cut(), y + h - r() * 3], [x, y + h - cut()], [x + r() * 4, y + cut()]);
      for (const [ox, oy] of [[0, 0], [0, S], [S, 0], [-S, 0], [0, -S]]) {
        g.beginPath(); pts.forEach(([px, py], i) => i ? g.lineTo(px + ox, py + oy) : g.moveTo(px + ox, py + oy)); g.closePath();
        const grd = g.createLinearGradient(0, y + oy, 0, y + h + oy);
        grd.addColorStop(0, hsl(hue, sat, l + 8)); grd.addColorStop(0.25, hsl(hue, sat, l));
        grd.addColorStop(1, hsl(hue, sat, l - 10));
        g.fillStyle = grd; g.fill();
      }
      x += w + 2 + r() * 3;
    }
    y += ch + 2;
  }
  // Lichen, damp and soot.
  dabs(g, S, r, 60, 70, 20, 38, 20, 10, 0.12);
  dabs(g, S, r, 90, 30, 10, 12, 10, 18, 0.10);
  return cache.set(key, toTex(c)).get(key);
}

// Tarred ship timber: dark boards, grain, pale salt-worn edges, rusty nails.
export function tarredTimber(seed = 2, horizontal = true) {
  const key = 'tar' + seed + horizontal;
  if (cache.has(key)) return cache.get(key);
  const S = 256, r = rng(seed), [c, g] = canvas(S);
  const n = 6, bw = S / n;
  for (let i = 0; i < n; i++) {
    const l = 13 + r() * 8;
    g.fillStyle = hsl(25 + r() * 10, 18, l); g.fillRect(0, i * bw, S, bw);
    strokes(g, S, r, 40, 60, 1.4, (rr) => hsl(25, 15, l + (rr() - .5) * 10, 0.5), 0, 0.05);
    g.fillStyle = hsl(30, 10, l + 14, 0.5); g.fillRect(0, i * bw, S, 2);   // salt-worn top edge
    g.fillStyle = hsl(20, 20, 5, 0.8); g.fillRect(0, i * bw + bw - 3, S, 3); // shadow gap
    for (let k = 0; k < 3; k++) { g.fillStyle = hsl(18, 45, 25, 0.9); g.fillRect(r() * S, i * bw + bw / 2, 3, 3); }
  }
  dabs(g, S, r, 30, 30, 10, 40, 10, 14, 0.07);
  const t = toTex(c);
  if (!horizontal) t.rotation = Math.PI / 2;
  return cache.set(key, t).get(key);
}

// Weathered grey wood for props, posts, fences.
export function greyWood(seed = 3) {
  const key = 'grey' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 256, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(32, 10, 33); g.fillRect(0, 0, S, S);
  strokes(g, S, r, 220, 90, 2, (rr) => hsl(30, 8 + rr() * 8, 22 + rr() * 22, 0.45), Math.PI / 2, 0.06);
  dabs(g, S, r, 40, 30, 15, 18, 10, 16, 0.12);
  return cache.set(key, toTex(c)).get(key);
}

// Heather thatch: dense downward strands, ash-purple and brown, darker damp bands.
export function heatherThatch(seed = 4) {
  const key = 'thatch' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 256, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(28, 14, 20); g.fillRect(0, 0, S, S);
  strokes(g, S, r, 900, 22, 2.2, (rr) => {
    const t = rr();
    return t < .35 ? hsl(300 + rr() * 30, 8, 26 + rr() * 14, 0.7) : hsl(30 + rr() * 15, 18, 22 + rr() * 22, 0.7);
  }, Math.PI / 2, 0.5);
  for (let y = 0; y < S; y += 64) { // damp course bands
    const grd = g.createLinearGradient(0, y, 0, y + 64);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(0.85, 'rgba(10,8,6,0.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, y, S, 64);
  }
  dabs(g, S, r, 40, 80, 18, 30, 20, 10, 0.12); // moss
  return cache.set(key, toTex(c)).get(key);
}

// Ground detail: neutral painted noise; vertex colours give grass vs mud.
export function groundDetail(seed = 5) {
  const key = 'ground' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 512, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(0, 0, 70); g.fillRect(0, 0, S, S);
  dabs(g, S, r, 500, 40, 10, 70, 30, 14, 0.25);
  strokes(g, S, r, 900, 9, 1.6, (rr) => hsl(60, 10, 50 + rr() * 40, 0.35), -Math.PI / 2, 0.8);
  for (let i = 0; i < 160; i++) { // pebbles
    const x = r() * S, y = r() * S, s = 2 + r() * 4;
    g.fillStyle = hsl(30, 6, 82, 0.6); g.beginPath(); g.ellipse(x, y, s, s * .7, 0, 0, 7); g.fill();
    g.fillStyle = hsl(30, 6, 35, 0.5); g.beginPath(); g.ellipse(x + 1, y + 1.5, s, s * .5, 0, 0, 7); g.fill();
  }
  return cache.set(key, toTex(c)).get(key);
}

// Rusted iron.
export function rust(seed = 6) {
  const key = 'rust' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 128, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(20, 10, 18); g.fillRect(0, 0, S, S);
  dabs(g, S, r, 120, 20, 45, 28, 14, 8, 0.35);
  dabs(g, S, r, 60, 30, 8, 40, 10, 5, 0.25);
  return cache.set(key, toTex(c)).get(key);
}

// Worn steel: cool grey with long brushed streaks, dark pits and a few rust dabs. Tint at material level.
export function steel(seed = 40) {
  const key = 'steel' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 128, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(210, 7, 58); g.fillRect(0, 0, S, S);
  strokes(g, S, r, 260, 70, 1.2, (rr) => hsl(210, 6, 40 + rr() * 38, 0.4), Math.PI / 2, 0.04);
  dabs(g, S, r, 40, 205, 8, 30, 10, 6, 0.3);
  dabs(g, S, r, 22, 22, 45, 32, 14, 8, 0.4);
  dabs(g, S, r, 30, 210, 5, 82, 6, 3, 0.35);
  return cache.set(key, toTex(c)).get(key);
}

// Coarse cloth / leather, tinted at material level.
export function cloth(seed = 8) {
  const key = 'cloth' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 128, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(0, 0, 78); g.fillRect(0, 0, S, S);
  strokes(g, S, r, 300, 10, 1, (rr) => hsl(0, 0, 60 + rr() * 35, 0.4), 0, 0.1);
  strokes(g, S, r, 300, 10, 1, (rr) => hsl(0, 0, 60 + rr() * 35, 0.4), Math.PI / 2, 0.1);
  dabs(g, S, r, 30, 30, 10, 40, 10, 14, 0.12);
  return cache.set(key, toTex(c)).get(key);
}

// Soft round puff for fog and smoke sprites.
export function puff() {
  if (cache.has('puff')) return cache.get('puff');
  const S = 128, [c, g] = canvas(S);
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.35)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, S, S);
  return cache.set('puff', toTex(c, false)).get('puff');
}

// Inn sign: a painted gull and a lantern on a faded board.
export function innSign() {
  const S = 256, r = rng(11), [c, g] = canvas(S);
  g.fillStyle = hsl(200, 12, 28); g.fillRect(0, 0, S, S);
  dabs(g, S, r, 80, 200, 10, 30, 10, 20, 0.2);
  g.strokeStyle = hsl(40, 25, 60); g.lineWidth = 8; g.strokeRect(10, 10, S - 20, S - 20);
  g.strokeStyle = hsl(40, 15, 80); g.lineWidth = 10; g.lineCap = 'round';
  g.beginPath(); g.moveTo(50, 110); g.quadraticCurveTo(90, 70, 128, 108); g.quadraticCurveTo(166, 70, 206, 110); g.stroke();
  g.fillStyle = hsl(38, 70, 55); g.fillRect(108, 140, 40, 56);
  g.fillStyle = hsl(30, 20, 15); g.fillRect(104, 132, 48, 10); g.fillRect(104, 194, 48, 10);
  dabs(g, S, r, 50, 30, 10, 15, 10, 18, 0.15); // grime over paint
  const t = toTex(c, false); return t;
}

// Pine needles: dense short dark strokes with paler sunlit tips.
export function needles(seed = 15) {
  const key = 'needles' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 256, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(110, 14, 14); g.fillRect(0, 0, S, S);
  strokes(g, S, r, 1400, 10, 1.6, (rr) => hsl(95 + rr() * 30, 12 + rr() * 14, 14 + rr() * 22, 0.8), -Math.PI / 4, 1.2);
  dabs(g, S, r, 40, 60, 10, 45, 20, 10, 0.08);
  return cache.set(key, toTex(c)).get(key);
}

// Pine bark: deep vertical fissures, plated reddish-grey.
export function bark(seed = 16) {
  const key = 'bark' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 128, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(18, 16, 22); g.fillRect(0, 0, S, S);
  strokes(g, S, r, 140, 30, 4, (rr) => hsl(15 + rr() * 15, 14, 28 + rr() * 14, 0.6), Math.PI / 2, 0.15);
  strokes(g, S, r, 60, 30, 1.5, () => hsl(15, 20, 8, 0.8), Math.PI / 2, 0.1);
  return cache.set(key, toTex(c)).get(key);
}

// Weathered rock: broad painted planes, cracks, lichen spots. For boulders and loose stones.
export function rockTex(seed = 17) {
  const key = 'rock' + seed;
  if (cache.has(key)) return cache.get(key);
  const S = 256, r = rng(seed), [c, g] = canvas(S);
  g.fillStyle = hsl(35, 6, 36); g.fillRect(0, 0, S, S);
  dabs(g, S, r, 160, 35, 8, 38, 20, 26, 0.25);
  strokes(g, S, r, 40, 40, 1.5, () => hsl(30, 10, 14, 0.7), 0, 3);
  dabs(g, S, r, 50, 75, 18, 48, 20, 5, 0.3);
  return cache.set(key, toTex(c)).get(key);
}
