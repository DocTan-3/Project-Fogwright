// Modeled props and craft, drawn in code and lit from the top left: furniture, vehicles, and the two support craft
// (ground support jet and troop carrier). drawJet / drawCarrier take a canvas context already translated to the
// craft's top-left corner (jet 370 x 270, carrier 540 x 250, both nose to the right) and the clock `t`.
export const hazard = (c, x, y, w, h, a = 0.9) => { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.globalAlpha = a; for (let i = -h; i < w + h; i += 24) { c.fillStyle = '#e0a93a'; c.beginPath(); c.moveTo(x + i, y + h); c.lineTo(x + i + 12, y + h); c.lineTo(x + i + 12 + h, y); c.lineTo(x + i + h, y); c.fill(); } c.restore(); };
// ---- Modeled props: shaded, lit from the top left, with shadows and real parts ------------------
export const shade = (hex, f) => { const m = /^#([0-9a-f]{6})$/i.exec(hex); if (!m) return hex; const n = parseInt(m[1], 16); const ch = (v) => Math.max(0, Math.min(255, Math.round(f >= 0 ? v + (255 - v) * f : v * (1 + f)))); return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`; };
const drop = (c, x, y, w, h, rad = 4, k = 1) => { c.fillStyle = `rgba(0,0,0,${0.28 * k})`; c.beginPath(); c.roundRect(x + 4, y + 6, w, h, rad); c.fill(); c.fillStyle = `rgba(0,0,0,${0.14 * k})`; c.beginPath(); c.roundRect(x + 9, y + 12, w, h, rad); c.fill(); };
export const rbox = (c, x, y, w, h, fill, edge = '#59636d', rad = 3) => {
  drop(c, x, y, w, h, rad);
  const g = c.createLinearGradient(x, y, x + w * 0.45, y + h); g.addColorStop(0, shade(fill, 0.22)); g.addColorStop(0.45, fill); g.addColorStop(1, shade(fill, -0.32));
  c.fillStyle = g; c.beginPath(); c.roundRect(x, y, w, h, rad); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 1.2; c.beginPath(); c.roundRect(x + 1.5, y + 1.5, w - 3, h - 3, Math.max(0, rad - 1)); c.stroke();
  c.strokeStyle = edge; c.lineWidth = 1.5; c.beginPath(); c.roundRect(x, y, w, h, rad); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.16)'; c.fillRect(x + 3, y + 2, w - 6, Math.min(3, h / 4));
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x + 3, y + h - 3, w - 6, 2);
  if (w > 46 && h > 46) { c.fillStyle = 'rgba(0,0,0,0.38)'; for (const [rx, ry] of [[x + 6, y + 6], [x + w - 6, y + 6], [x + 6, y + h - 6], [x + w - 6, y + h - 6]]) { c.beginPath(); c.arc(rx, ry, 1.8, 0, 7); c.fill(); } }
};
export const led = (c, x, y, col, t, ph = 0, r = 2.2) => { const on = Math.sin(t * 3 + ph) > -0.3; c.fillStyle = '#0c0f12'; c.beginPath(); c.arc(x, y, r + 1, 0, 7); c.fill(); c.fillStyle = on ? col : '#242a30'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); if (on) { c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.35, 0, 7); c.fill(); c.globalAlpha = 0.25; c.fillStyle = col; c.beginPath(); c.arc(x, y, r * 2.6, 0, 7); c.fill(); c.globalAlpha = 1; } };
export const monitor = (c, x, y, w, h, col, t = 0, seed = 0) => {
  c.fillStyle = '#0a0d10'; c.beginPath(); c.roundRect(x - 2, y - 2, w + 4, h + 4, 3); c.fill(); c.strokeStyle = '#4a555f'; c.lineWidth = 1.2; c.stroke();
  const g = c.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#0b1318'); g.addColorStop(1, '#04080b'); c.fillStyle = g; c.fillRect(x, y, w, h);
  c.fillStyle = col; c.globalAlpha = 0.85;
  for (let i = 4; i < h - 3; i += 5) c.fillRect(x + 3, y + i, (w - 6) * (0.3 + ((i * 13 + seed * 7 + Math.floor(t * 0.7)) % 10) / 14), 1.8);
  c.globalAlpha = 0.07; c.fillStyle = col; c.fillRect(x, y, w, h); c.globalAlpha = 0.14; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + w * 0.55, y); c.lineTo(x, y + h * 0.7); c.closePath(); c.fill(); c.globalAlpha = 1;
};
export const crate = (c, x, y, w, h, col = '#4a4630') => {
  rbox(c, x, y, w, h, col, shade(col, 0.4), 2);
  c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 1.2; for (let j = y + 10; j < y + h - 4; j += 12) { c.beginPath(); c.moveTo(x + 3, j); c.lineTo(x + w - 3, j); c.stroke(); }
  c.fillStyle = shade(col, 0.28); c.fillRect(x + w * 0.2, y + 1, 5, h - 2); c.fillRect(x + w * 0.75, y + 1, 5, h - 2);
  c.fillStyle = 'rgba(0,0,0,0.4)'; for (const [cx, cy] of [[x + 2, y + 2], [x + w - 8, y + 2], [x + 2, y + h - 8], [x + w - 8, y + h - 8]]) c.fillRect(cx, cy, 6, 6);
  if (w > 60) { c.fillStyle = 'rgba(255,255,255,0.35)'; c.font = '700 9px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('SD', x + w / 2, y + h / 2 + 3); }
};
export const glass = (c, x, y, w, h, rad = 8) => { const g = c.createLinearGradient(x, y, x + w * 0.6, y + h); g.addColorStop(0, '#d6f2ff'); g.addColorStop(0.45, '#4aa0d0'); g.addColorStop(1, '#10405f'); c.fillStyle = g; c.beginPath(); c.roundRect(x, y, w, h, rad); c.fill(); c.strokeStyle = '#14212b'; c.lineWidth = 2.5; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(x + w * 0.08, y + h * 0.12); c.lineTo(x + w * 0.5, y + h * 0.12); c.lineTo(x + w * 0.2, y + h * 0.55); c.lineTo(x + w * 0.08, y + h * 0.5); c.closePath(); c.fill(); };
const metalBody = (c, pts, a, b) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); const g = c.createLinearGradient(0, a[0], 0, a[1]); g.addColorStop(0, b[0]); g.addColorStop(0.5, b[1]); g.addColorStop(1, b[2]); c.fillStyle = g; c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 3; c.stroke(); };
export const wheel = (c, x, y, w, h) => { c.fillStyle = '#0d1013'; c.beginPath(); c.roundRect(x, y, w, h, 7); c.fill(); c.strokeStyle = '#2f373e'; c.lineWidth = 1.5; for (let i = 3; i < w; i += 6) { c.beginPath(); c.moveTo(x + i, y + 2); c.lineTo(x + i, y + h - 2); c.stroke(); } c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(x + 2, y + 2, w - 4, 3); };
export const fan = (c, x, y, r, t) => { c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = '#6b757f'; c.lineWidth = 4; c.stroke(); c.strokeStyle = '#2a3138'; c.lineWidth = 3; for (let i = 0; i < 7; i++) { const a = i * 0.9 + t * 14; c.beginPath(); c.moveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5); c.lineTo(x + Math.cos(a) * (r - 4), y + Math.sin(a) * (r - 4)); c.stroke(); } c.fillStyle = '#59636d'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); };

export function drawJet(c, t, o = {}) { // ground support jet, 370 x 270, nose to the right. o.burn 0..1 is the afterburner
  const burn = o.burn ?? 0.22, fl = 26 + burn * 150 + 8 * Math.sin(t * 40);
  for (const y of [123, 147]) { const g = c.createLinearGradient(14, 0, 14 - fl, 0); g.addColorStop(0, '#fff6d0'); g.addColorStop(0.25, '#ffb347'); g.addColorStop(0.7, 'rgba(255,90,30,0.6)'); g.addColorStop(1, 'rgba(255,60,20,0)'); c.fillStyle = g; c.beginPath(); c.moveTo(16, y - 9); c.lineTo(14 - fl, y); c.lineTo(16, y + 9); c.closePath(); c.fill(); }
  const W = [[370, 135], [280, 112], [90, 6], [26, 24], [120, 118], [100, 150], [26, 246], [90, 264], [280, 158]];
  c.save(); c.translate(12, 16); c.globalAlpha = 0.3; c.fillStyle = '#000'; c.beginPath(); W.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); c.restore();
  metalBody(c, W, [0, 270], ['#b4bec8', '#8a949e', '#4d5760']);
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; for (const [a, b, d, e] of [[110, 38, 250, 112], [150, 28, 270, 118], [110, 232, 250, 158], [150, 242, 270, 152], [60, 24, 110, 110], [60, 246, 110, 160]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
  const flap = Math.sin(t * 1.3) * 2; c.fillStyle = '#6b7580'; c.strokeStyle = '#161b20'; c.lineWidth = 2; for (const y of [30, 218]) { c.beginPath(); c.roundRect(40 + flap, y, 50, 18, 3); c.fill(); c.stroke(); }
  c.fillStyle = '#e0a93a'; c.fillRect(124, 54, 56, 7); c.fillRect(124, 209, 56, 7); c.fillStyle = '#cf3a2a'; c.fillRect(68, 30, 18, 5); c.fillRect(68, 235, 18, 5);
  c.beginPath(); c.moveTo(16, 112); c.bezierCurveTo(120, 96, 250, 100, 372, 135); c.bezierCurveTo(250, 170, 120, 174, 16, 158); c.closePath();
  const fg = c.createLinearGradient(0, 100, 0, 172); fg.addColorStop(0, '#d2dae0'); fg.addColorStop(0.35, '#9aa5ae'); fg.addColorStop(1, '#4b555f'); c.fillStyle = fg; c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 3; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5; for (const x of [90, 150, 205]) { c.beginPath(); c.moveTo(x, 106 + (x < 150 ? 4 : 0)); c.lineTo(x, 164); c.stroke(); }
  glass(c, 222, 120, 84, 30, 14); c.save(); c.beginPath(); c.roundRect(222, 120, 84, 30, 14); c.clip(); c.fillStyle = 'rgba(255,255,255,0.5)'; const gx = 214 + ((t * 36) % 110); c.beginPath(); c.moveTo(gx, 120); c.lineTo(gx + 10, 120); c.lineTo(gx - 6, 150); c.lineTo(gx - 16, 150); c.closePath(); c.fill(); c.restore();
  c.fillStyle = '#0b0e11'; for (const y of [108, 156]) { c.beginPath(); c.roundRect(150, y, 44, 8, 3); c.fill(); }
  c.strokeStyle = '#1b2025'; c.lineWidth = 4; c.beginPath(); c.moveTo(340, 135); c.lineTo(386, 135); c.stroke();
  c.fillStyle = '#59636d'; c.strokeStyle = '#161b20'; c.lineWidth = 2; for (const y of [86, 170]) { c.beginPath(); c.roundRect(18, y, 62, 14, 4); c.fill(); c.stroke(); }
  for (const y of [123, 147]) { c.fillStyle = '#1b2025'; c.beginPath(); c.arc(20, y, 13, 0, 7); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 3; c.stroke(); c.fillStyle = `rgb(255,${130 + 60 * burn},${40 + 100 * burn})`; c.beginPath(); c.arc(20, y, 7, 0, 7); c.fill(); c.fillStyle = '#fff1c0'; c.beginPath(); c.arc(20, y, 3.5 + burn * 2, 0, 7); c.fill(); }
  for (const [x, y] of [[150, 40], [150, 66], [150, 204], [150, 230]]) { c.fillStyle = '#c9d0d6'; c.beginPath(); c.roundRect(x, y, 52, 8, 4); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = '#cf3a2a'; c.fillRect(x + 42, y + 1, 9, 6); }
  const st = Math.sin(t * 6) > 0.6; led(c, 30, 24, st ? '#ff4a3a' : '#5a1a14', 0, 0, 3.5); led(c, 30, 246, Math.sin(t * 6 + 3) > 0.6 ? '#4fe07a' : '#143a1e', 0, 0, 3.5);
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.font = '800 11px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('GS-1', 120, 140);
}
export function drawCarrier(c, t, o = {}) { // troop carrier, 540 x 250, cockpit to the right. o.ramp 0..1, o.spin fan speed, o.lift 0..1
  const r0 = 0.5 + 0.5 * Math.sin(t * 0.4), ramp = o.ramp ?? r0 * r0 * (3 - 2 * r0), spin = o.spin ?? 9, lift = o.lift ?? 0.3;
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(20, 40, 520, 210, 30); c.fill();
  const fans = [[110, 24], [110, 226], [340, 24], [340, 226]];
  for (const x of [60, 300]) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + 8, 8, 80, 250); rbox(c, x, 0, 80, 250, '#59636d', '#8a959f', 6); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; for (let j = 20; j < 240; j += 22) { c.beginPath(); c.moveTo(x + 4, j); c.lineTo(x + 76, j); c.stroke(); } }
  // rear ramp lowering out of the stern, with a hazard-striped lip
  if (ramp > 0.02) { const L = 70 * ramp; c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-L + 4, 66, L + 8, 126); const rg = c.createLinearGradient(-L, 0, 10, 0); rg.addColorStop(0, '#3a434c'); rg.addColorStop(1, '#59636d'); c.fillStyle = rg; c.fillRect(-L, 62, L + 10, 126); c.strokeStyle = '#161b20'; c.lineWidth = 2; c.strokeRect(-L, 62, L + 10, 126); c.strokeStyle = 'rgba(0,0,0,0.4)'; for (let x = -L + 10; x < 8; x += 10) { c.beginPath(); c.moveTo(x, 66); c.lineTo(x, 184); c.stroke(); } hazard(c, -L, 62, 8, 126, 0.9); for (const y of [68, 180]) led(c, 4, y, '#4fe07a', t, y, 3); }
  rbox(c, 10, 28, 520, 194, '#6b7580', '#a5b0ba', 30);
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; for (const x of [160, 250, 390]) { c.beginPath(); c.moveTo(x, 34); c.lineTo(x, 216); c.stroke(); } c.beginPath(); c.moveTo(20, 125); c.lineTo(420, 125); c.stroke();
  for (const [x, y] of [[180, 52], [180, 150], [260, 52], [260, 150]]) { rbox(c, x, y, 56, 42, '#59636d', '#8a959f', 4); c.fillStyle = '#2a3138'; c.fillRect(x + 8, y + 8, 40, 26); led(c, x + 48, y + 5, ramp > 0.5 ? '#4fe07a' : '#e0a93a', t, x, 2.2); }
  for (const [x, y] of fans) { c.fillStyle = `rgba(110,190,255,${0.12 + 0.2 * lift})`; c.beginPath(); c.arc(x, y, 44 + 6 * Math.sin(t * 9 + x), 0, 7); c.fill(); fan(c, x, y, 30, t * spin / 14); c.fillStyle = 'rgba(180,220,255,0.12)'; c.beginPath(); c.arc(x, y, 28, 0, 7); c.fill(); }
  glass(c, 436, 78, 82, 94, 26); c.strokeStyle = '#14212b'; c.lineWidth = 3; c.beginPath(); c.moveTo(478, 80); c.lineTo(478, 170); c.moveTo(438, 125); c.lineTo(516, 125); c.stroke();
  c.fillStyle = '#e0a93a'; c.fillRect(30, 40, 90, 8); c.fillRect(30, 202, 90, 8);
  c.save(); c.translate(300, 125); c.rotate(Math.sin(t * 0.7) * 0.8); c.fillStyle = '#2b3239'; c.beginPath(); c.arc(0, 0, 20, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 3; c.stroke(); c.strokeStyle = '#161b20'; c.lineWidth = 7; c.beginPath(); c.moveTo(0, 0); c.lineTo(42, 0); c.stroke(); c.strokeStyle = '#7d8790'; c.lineWidth = 3.5; c.stroke(); c.restore();
  led(c, 300, 125, '#ff4a3a', t, 1, 4); led(c, 18, 40, '#ff4a3a', t * 2, 0, 3); led(c, 18, 210, '#4fe07a', t * 2, 3, 3);
  c.fillStyle = 'rgba(255,255,255,0.6)'; c.font = '800 14px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('TC-1', 90, 130);
}
export function drawMech(c, t, o = {}) { // walker mech seen from above, facing right, 232 x 210. o.walk 0..1, o.aim head angle, o.fire
  const walk = o.walk ?? 0, ph = t * 7 * walk, scan = o.aim ?? Math.sin(t * 0.6) * 0.35, bob = walk ? Math.sin(ph * 2) * 1.6 : Math.sin(t * 1.3) * 0.5;
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(122, 116, 104, 84, 0, 0, 7); c.fill();
  for (const side of [-1, 1]) { // legs: foot plant, shin, knee, thigh, drawn as a walking cycle
    const p = ph + (side > 0 ? Math.PI : 0), step = walk ? Math.sin(p) * 30 : (side > 0 ? 6 : -6), lift = walk ? Math.max(0, Math.cos(p)) : 0;
    const hx = 112, hy = 105 + side * 30, fx = 120 + step, fy = 105 + side * 86, kx = (hx + fx) / 2 + 12 + lift * 8, ky = 105 + side * 62;
    const limb = (x1, y1, x2, y2, w, col) => { c.lineCap = 'round'; c.strokeStyle = '#12161a'; c.lineWidth = w + 5; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x1, y1 - 3); c.lineTo(x2, y2 - 3); c.stroke(); };
    c.fillStyle = `rgba(0,0,0,${0.25 + lift * 0.1})`; c.beginPath(); c.roundRect(fx - 36 + 4 + lift * 6, fy - 17 + 6 + lift * 8, 76, 36, 8); c.fill();
    const sc = 1 + lift * 0.08; c.save(); c.translate(fx, fy); c.scale(sc, sc); rbox(c, -38, -17, 76, 34, '#2a3138', '#69737d', 8); hazard(c, 26, -15, 10, 30, 0.85); c.fillStyle = '#12161a'; for (const ty of [-12, 0, 8]) c.fillRect(30, ty, 8, 6); c.fillStyle = '#4a5560'; c.fillRect(-30, -10, 40, 20); c.restore();
    limb(fx - 4, fy - side * 14, kx, ky, 17, '#59636d'); limb(kx, ky, hx, hy, 20, '#4a5560');
    c.fillStyle = '#12161a'; c.beginPath(); c.arc(kx, ky, 12, 0, 7); c.fill(); c.strokeStyle = '#9aa5ae'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#59636d'; c.beginPath(); c.arc(kx, ky, 5, 0, 7); c.fill();
  }
  c.save(); c.translate(0, bob);
  const heat = 0.5 + 0.5 * Math.sin(t * 5); rbox(c, 8, 72, 56, 66, '#3a434c', '#69737d', 8); for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(255,${120 + 60 * heat},40,${0.45 + 0.4 * heat})`; c.fillRect(12, 78 + i * 15, 12, 8); c.fillStyle = '#12161a'; c.fillRect(28, 78 + i * 15, 28, 8); } glowGlow(c, 0, 105, 30, 'rgba(255,150,60,A)', 0.2 * heat);
  rbox(c, 54, 56, 130, 98, '#5f6b78', '#a5b0ba', 24); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(60, 105); c.lineTo(178, 105); c.moveTo(120, 60); c.lineTo(120, 150); c.stroke(); for (const y of [64, 146]) { c.fillStyle = '#e0a93a'; c.fillRect(72, y, 26, 5); }
  for (const side of [-1, 1]) { // shoulder armour with a missile pod, arm and autocannon
    const sy = 105 + side * 43;
    rbox(c, 100, sy - 15, 70, 30, '#4a5560', '#8a959f', 8); for (let i = 0; i < 3; i++) { c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(116 + i * 18, sy, 6, 0, 7); c.fill(); c.fillStyle = '#cf3a2a'; c.beginPath(); c.arc(116 + i * 18, sy, 2.4, 0, 7); c.fill(); }
    rbox(c, 168, sy - 11, 38, 22, '#3a434c', '#69737d', 6); const rec = o.fire ? (Math.sin(t * 30 + side) > 0 ? 3 : 0) : 0; c.strokeStyle = '#161b20'; c.lineWidth = 9; c.lineCap = 'butt'; c.beginPath(); c.moveTo(204 - rec, sy); c.lineTo(232 - rec, sy); c.stroke(); c.strokeStyle = '#7d8790'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#0b0e11'; c.fillRect(228 - rec, sy - 3, 5, 6);
    if (o.fire && Math.sin(t * 30 + side) > 0.3) { c.fillStyle = '#ffd36a'; c.beginPath(); c.moveTo(232, sy - 7); c.lineTo(252, sy); c.lineTo(232, sy + 7); c.closePath(); c.fill(); }
  }
  c.save(); c.translate(150, 105); c.rotate(scan); // head pod scans left and right
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(3, 5, 34, 24, 0, 0, 7); c.fill(); const hg = c.createLinearGradient(-30, -22, 30, 22); hg.addColorStop(0, '#7a8794'); hg.addColorStop(1, '#3a434c'); c.fillStyle = hg; c.beginPath(); c.ellipse(0, 0, 32, 22, 0, 0, 7); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 2.5; c.stroke();
  glass(c, -6, -13, 34, 26, 11); c.fillStyle = '#ff4a3a'; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4); c.fillRect(24, -2, 8, 4); c.globalAlpha = 1; c.strokeStyle = '#9aa5ae'; c.lineWidth = 2; c.beginPath(); c.moveTo(-24, -10); c.lineTo(-40, -22); c.stroke(); c.restore();
  c.restore();
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = '800 11px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('W-07', 90, 108);
}
const glowGlow = (c, x, y, r, col, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
export function drawTank(c, t, o = {}) { // 250 x 210, barrel to the right. o.move -1..1 scrolls the tracks, o.aim turret angle, o.fire
  const mv = o.move ?? 0, off = ((t * 60 * mv) % 9 + 9) % 9, aim = o.aim ?? Math.sin(t * 0.5) * 0.4, cyc = t % 7, rec = o.fire ? 8 : (cyc < 0.25 ? 8 * (1 - cyc / 0.25) : 0), flash = (o.fire && Math.sin(t * 25) > 0) || (cyc < 0.07);
  const vib = Math.sin(t * 38) * 0.6; c.save(); c.translate(0, vib);
  for (let k = 0; k < 4; k++) { const ph = (t * 0.9 + k * 0.25) % 1; c.fillStyle = `rgba(150,150,150,${0.28 * (1 - ph)})`; c.beginPath(); c.arc(8 - ph * 26, 70 + (k % 2) * 70 + ph * (k % 2 ? 6 : -6), 5 + ph * 9, 0, 7); c.fill(); }
  for (const y of [2, 166]) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(10, y + 8, 236, 44, 12); c.fill(); c.fillStyle = '#14181c'; c.beginPath(); c.roundRect(2, y, 236, 44, 12); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#3a434c'; c.lineWidth = 3; for (let x = 10 - off; x < 232; x += 9) { if (x < 8) continue; c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x, y + 41); c.stroke(); }
    for (const x of [24, 66, 108, 150, 192, 222]) { c.fillStyle = '#2f373e'; c.beginPath(); c.arc(x, y + 22, 13, 0, 7); c.fill(); c.strokeStyle = '#69737d'; c.lineWidth = 2; c.stroke(); c.strokeStyle = '#12161a'; c.lineWidth = 2; const a = t * 8 * mv; c.beginPath(); c.moveTo(x + Math.cos(a) * 9, y + 22 + Math.sin(a) * 9); c.lineTo(x - Math.cos(a) * 9, y + 22 - Math.sin(a) * 9); c.stroke(); }
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(6, y + 3, 228, 3); }
  rbox(c, 10, 36, 222, 138, '#5d6847', '#a0ad88', 14); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(170, 40); c.lineTo(214, 62); c.moveTo(170, 170); c.lineTo(214, 148); c.stroke();
  c.fillStyle = '#12161a'; for (let i = 0; i < 6; i++) { c.fillRect(20 + i * 14, 52, 9, 36); c.fillRect(20 + i * 14, 122, 9, 36); }
  rbox(c, 196, 90, 28, 30, '#2f3a2a', '#8a9a70', 5); glass(c, 204, 96, 12, 18, 3); c.fillStyle = `rgba(255,242,176,${0.8 + 0.2 * Math.sin(t * 20)})`; c.fillRect(224, 46, 8, 10); c.fillRect(224, 154, 8, 10);
  c.save(); c.translate(100, 105); c.rotate(aim); c.translate(-100, -105);
  const tg = c.createRadialGradient(92, 86, 6, 104, 106, 74); tg.addColorStop(0, '#93a472'); tg.addColorStop(1, '#3f4932');
  c.fillStyle = tg; c.beginPath(); c.moveTo(56, 66); c.lineTo(146, 58); c.lineTo(172, 105); c.lineTo(146, 152); c.lineTo(56, 144); c.lineTo(40, 105); c.closePath(); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 3; c.stroke();
  for (const y of [70, 130]) for (let i = 0; i < 3; i++) { c.fillStyle = '#12161a'; c.fillRect(118 + i * 9, y + (y > 100 ? 4 : -2), 6, 10); }
  c.fillStyle = '#2b3239'; c.beginPath(); c.arc(84, 90, 16, 0, 7); c.fill(); c.strokeStyle = '#a0ad88'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#12161a'; c.beginPath(); c.arc(84, 90, 8, 0, 7); c.fill();
  c.save(); c.translate(84, 90); c.rotate(Math.sin(t * 0.9) * 0.6); c.strokeStyle = '#7d8790'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(20, 0); c.stroke(); c.strokeStyle = '#161b20'; c.lineWidth = 5; c.beginPath(); c.moveTo(20, 0); c.lineTo(32, 0); c.stroke(); c.restore();
  c.fillStyle = '#2b3239'; c.fillRect(56, 112, 26, 18); c.strokeStyle = '#a0ad88'; c.lineWidth = 2; c.strokeRect(56, 112, 26, 18);
  c.strokeStyle = '#161b20'; c.lineWidth = 17; c.lineCap = 'butt'; c.beginPath(); c.moveTo(168 - rec, 105); c.lineTo(246 - rec, 105); c.stroke(); c.strokeStyle = '#59636d'; c.lineWidth = 12; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 3; c.beginPath(); c.moveTo(168 - rec, 101); c.lineTo(242 - rec, 101); c.stroke(); c.fillStyle = '#6a7580'; c.fillRect(190 - rec, 95, 22, 20); c.fillStyle = '#161b20'; c.fillRect(230 - rec, 93, 18, 24); c.fillStyle = '#0b0e11'; c.fillRect(244 - rec, 101, 5, 8);
  if (flash) { const fg = c.createRadialGradient(256, 105, 2, 262, 105, 36); fg.addColorStop(0, '#fff8d0'); fg.addColorStop(0.4, '#ffb347'); fg.addColorStop(1, 'rgba(255,100,30,0)'); c.fillStyle = fg; c.beginPath(); c.arc(262, 105, 36, 0, 7); c.fill(); }
  c.restore();
  c.fillStyle = '#e0a93a'; c.fillRect(22, 100, 26, 6); rbox(c, 14, 158, 34, 12, '#3a4430', '#8a9a70', 2); c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = '800 11px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('T-3', 120, 168);
  c.restore();
}
export function drawBuggy(c, t, o = {}) { // 190 x 200, nose to the right. o.move -1..1 spins the wheels
  const mv = o.move ?? 0, off = ((t * 50 * mv) % 6 + 6) % 6, vib = Math.sin(t * 52) * 0.7 + (mv ? Math.sin(t * 17) * 1.2 : 0);
  c.save(); c.translate(0, vib);
  for (let k = 0; k < 3; k++) { const ph = (t * 1.1 + k * 0.33) % 1; c.fillStyle = `rgba(150,150,150,${0.25 * (1 - ph)})`; c.beginPath(); c.arc(8 - ph * 22, 150 + ph * 8, 4 + ph * 7, 0, 7); c.fill(); }
  for (const [x, y] of [[10, 0], [10, 172], [128, 0], [128, 172]]) { c.fillStyle = '#0d1013'; c.beginPath(); c.roundRect(x, y, 54, 30, 8); c.fill(); c.strokeStyle = '#2f373e'; c.lineWidth = 2; for (let i = 3 - off; i < 54; i += 6) { if (i < 2) continue; c.beginPath(); c.moveTo(x + i, y + 2); c.lineTo(x + i, y + 28); c.stroke(); } c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(x + 3, y + 2, 48, 3); }
  rbox(c, 6, 28, 180, 144, '#6e5a46', '#aa8f6c', 18); c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(120, 34); c.lineTo(120, 166); c.stroke();
  rbox(c, 128, 70, 52, 60, '#4a3d30', '#8a7458', 6); c.fillStyle = '#12161a'; for (let i = 0; i < 5; i++) c.fillRect(136, 78 + i * 10, 36, 4);
  for (const y of [44, 114]) { c.fillStyle = '#1e1812'; c.beginPath(); c.roundRect(52, y, 44, 44, 9); c.fill(); c.strokeStyle = '#8a7458'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#2c241b'; c.beginPath(); c.roundRect(44, y + 6, 12, 32, 5); c.fill(); c.strokeStyle = '#c9b88a'; c.lineWidth = 3; c.beginPath(); c.moveTo(56, y + 6); c.lineTo(84, y + 40); c.stroke(); }
  rbox(c, 100, 52, 10, 88, '#2a3138', '#69737d', 3); glass(c, 112, 56, 12, 80, 3);
  c.strokeStyle = '#161b20'; c.lineWidth = 6; for (const [a, b, d, e] of [[28, 34, 112, 34], [28, 166, 112, 166], [28, 34, 28, 166], [112, 34, 112, 166]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); } c.strokeStyle = '#b9c2ca'; c.lineWidth = 2.5; for (const [a, b, d, e] of [[28, 34, 112, 34], [28, 166, 112, 166], [28, 34, 28, 166]]) { c.beginPath(); c.moveTo(a, b - 1); c.lineTo(d, e - 1); c.stroke(); }
  c.save(); c.translate(18, 100); c.rotate(Math.PI + Math.sin(t * 0.9) * 0.5); c.fillStyle = '#3a434c'; c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fill(); c.strokeStyle = '#9aa5ae'; c.lineWidth = 3; c.stroke(); c.strokeStyle = '#161b20'; c.lineWidth = 6; for (const dy of [-5, 5]) { c.beginPath(); c.moveTo(0, dy); c.lineTo(38, dy); c.stroke(); } c.strokeStyle = '#7d8790'; c.lineWidth = 3; for (const dy of [-5, 5]) { c.beginPath(); c.moveTo(0, dy); c.lineTo(38, dy); c.stroke(); } c.restore();
  rbox(c, 0, 138, 22, 18, '#3d4658', '#8a959f', 3); rbox(c, 180, 48, 10, 104, '#2a3138', '#7d8790', 3);
  const hl = 0.75 + 0.25 * Math.sin(t * 22); c.fillStyle = `rgba(255,242,176,${hl})`; c.beginPath(); c.arc(184, 44, 6, 0, 7); c.fill(); c.beginPath(); c.arc(184, 156, 6, 0, 7); c.fill(); c.fillStyle = `rgba(255,242,176,${0.16 * hl})`; c.beginPath(); c.moveTo(188, 38); c.lineTo(230, 20); c.lineTo(230, 80); c.closePath(); c.fill(); c.beginPath(); c.moveTo(188, 162); c.lineTo(230, 180); c.lineTo(230, 120); c.closePath(); c.fill();
  led(c, 86, 27, Math.sin(t * 5) > 0 ? '#ffb020' : '#5a3a10', 0, 0, 4); c.strokeStyle = '#aab4bc'; c.lineWidth = 2; c.beginPath(); c.moveTo(36, 36); c.lineTo(20 + Math.sin(t * 6) * 2, 4); c.stroke();
  c.restore();
}
export const BUNK_COLS = ['#4a5a3d', '#3d4a5a', '#5a4a3d', '#4a4a52'];
export function drawBunk(c, x, y, w, h, blanket, t, i) { // frame, mattress, folded blanket, pillow, locker
  rbox(c, x, y, w, h, '#343b34', '#6a766a', 4);
  const mg = c.createLinearGradient(x, y, x, y + h); mg.addColorStop(0, '#8a8f84'); mg.addColorStop(1, '#5a5f55'); c.fillStyle = mg; c.beginPath(); c.roundRect(x + 5, y + 5, w - 10, h - 10, 5); c.fill();
  const bg = c.createLinearGradient(x, y + h * 0.3, x, y + h); bg.addColorStop(0, shade(blanket, 0.22)); bg.addColorStop(1, shade(blanket, -0.3)); c.fillStyle = bg; c.beginPath(); c.roundRect(x + 6, y + h * 0.34, w - 12, h * 0.6, 5); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + 10, y + h * 0.5); c.bezierCurveTo(x + w * 0.35, y + h * 0.44, x + w * 0.65, y + h * 0.58, x + w - 10, y + h * 0.5); c.stroke(); c.beginPath(); c.moveTo(x + 10, y + h * 0.7); c.bezierCurveTo(x + w * 0.35, y + h * 0.66, x + w * 0.65, y + h * 0.78, x + w - 10, y + h * 0.7); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x + 8, y + h * 0.36, w - 16, 3);
  const pg = c.createRadialGradient(x + 26, y + 16, 2, x + 26, y + 16, 22); pg.addColorStop(0, '#f2f0e8'); pg.addColorStop(1, '#b9b6aa'); c.fillStyle = pg; c.beginPath(); c.roundRect(x + 9, y + 7, 40, 24, 9); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1; c.stroke();
  rbox(c, x + w - 30, y + 8, 22, 26, '#2a3138', '#59636d', 3); led(c, x + w - 19, y + 16, '#62d6ff', t, i, 1.8); c.fillStyle = '#8a949c'; c.fillRect(x + w - 26, y + 24, 14, 3);
}
export function drawPad(c, x, y, n, t) { // arrival pad: lit glass floor, corner clamps, chevrons pointing at the airlock
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x + 3, y + 4, 120, 120);
  const g = c.createLinearGradient(x, y, x + 120, y + 120); g.addColorStop(0, '#1d4468'); g.addColorStop(1, '#0c2234'); c.fillStyle = g; c.fillRect(x, y, 120, 120);
  c.strokeStyle = '#6fb4ee'; c.lineWidth = 3; c.strokeRect(x + 1.5, y + 1.5, 117, 117);
  c.strokeStyle = 'rgba(111,180,238,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.arc(x + 60, y + 60, 40, 0, 7); c.stroke(); c.strokeRect(x + 14, y + 14, 92, 92);
  c.fillStyle = '#8a949e'; for (const [cx, cy, sx, sy] of [[x, y, 1, 1], [x + 120, y, -1, 1], [x, y + 120, 1, -1], [x + 120, y + 120, -1, -1]]) { c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 20 * sx, cy); c.lineTo(cx + 20 * sx, cy + 6 * sy); c.lineTo(cx + 6 * sx, cy + 6 * sy); c.lineTo(cx + 6 * sx, cy + 20 * sy); c.lineTo(cx, cy + 20 * sy); c.closePath(); c.fill(); }
  c.strokeStyle = `rgba(242,184,75,${0.5 + 0.3 * Math.sin(t * 3 - n * 0.4)})`; c.lineWidth = 4; c.lineJoin = 'miter'; for (let k = 0; k < 2; k++) { c.beginPath(); c.moveTo(x + 44, y + 52 - k * 14); c.lineTo(x + 60, y + 38 - k * 14); c.lineTo(x + 76, y + 52 - k * 14); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.6)'; c.font = '800 24px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(String(n), x + 60, y + 100);
  for (const [lx, ly] of [[x + 12, y + 12], [x + 108, y + 12], [x + 12, y + 108], [x + 108, y + 108]]) led(c, lx, ly, '#62d6ff', t, n + lx, 2.8);
}


// Point-defense turret for the hull: a toothed traverse ring, an armored housing that turns, twin sleeved barrels,
// an ammo box with a feed belt, and a sensor. `ang` points the barrels (radians); o.fire adds recoil and muzzle flash.
export function drawTurret(c, x, y, ang, t, o = {}) {
  const R = 36, rec = o.fire ? 5 : 0;
  c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(0,0,0,0.38)'; c.beginPath(); c.arc(4, 6, R + 5, 0, 7); c.fill();
  const bg = c.createRadialGradient(-8, -10, 4, 0, 0, R + 4); bg.addColorStop(0, '#79848f'); bg.addColorStop(1, '#262d34'); c.fillStyle = bg; c.beginPath(); c.arc(0, 0, R + 2, 0, 7); c.fill(); c.strokeStyle = '#12161a'; c.lineWidth = 3; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.283; c.beginPath(); c.moveTo(Math.cos(a) * (R - 9), Math.sin(a) * (R - 9)); c.lineTo(Math.cos(a) * (R - 3), Math.sin(a) * (R - 3)); c.stroke(); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283 + 0.2; c.fillStyle = '#10151a'; c.beginPath(); c.arc(Math.cos(a) * (R - 1), Math.sin(a) * (R - 1), 2.6, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.arc(Math.cos(a) * (R - 1) - 0.6, Math.sin(a) * (R - 1) - 0.6, 1.2, 0, 7); c.fill(); }
  c.rotate(ang);
  // twin barrels: breech block, cooling sleeve with vents, barrel and muzzle brake
  for (const by of [-9, 9]) {
    const r = by < 0 ? rec : rec * 0.6;
    c.fillStyle = '#12161a'; c.fillRect(14 - r, by - 5, 18, 10);
    const sg = c.createLinearGradient(0, by - 5, 0, by + 5); sg.addColorStop(0, '#9aa5ae'); sg.addColorStop(1, '#4a545e'); c.fillStyle = sg; c.fillRect(30 - r, by - 5, 28, 10); c.strokeStyle = '#161b20'; c.lineWidth = 1.5; c.strokeRect(30 - r, by - 5, 28, 10);
    c.fillStyle = '#12161a'; for (let i = 0; i < 4; i++) c.fillRect(34 + i * 6 - r, by - 3, 3, 6);
    c.fillStyle = '#7d8790'; c.fillRect(58 - r, by - 2.2, 30, 4.4); c.strokeStyle = '#161b20'; c.strokeRect(58 - r, by - 2.2, 30, 4.4);
    c.fillStyle = '#2a3138'; c.fillRect(86 - r, by - 4, 8, 8); c.fillStyle = '#0b0e11'; c.fillRect(92 - r, by - 2, 3, 4);
    if (o.fire) { const fg = c.createRadialGradient(98 - r, by, 1, 104 - r, by, 15); fg.addColorStop(0, '#fff6d0'); fg.addColorStop(0.45, '#ffb347'); fg.addColorStop(1, 'rgba(255,100,30,0)'); c.fillStyle = fg; c.beginPath(); c.arc(104 - r, by, 15, 0, 7); c.fill(); }
  }
  // armored housing
  const hp = [[-26, -24], [6, -28], [24, -17], [28, -6], [28, 6], [24, 17], [6, 28], [-26, 24]];
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); hp.forEach(([px, py], i) => (i ? c.lineTo(px + 3, py + 4) : c.moveTo(px + 3, py + 4))); c.closePath(); c.fill();
  c.beginPath(); hp.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py))); c.closePath(); const hg = c.createLinearGradient(-26, -28, 26, 28); hg.addColorStop(0, '#8d98a3'); hg.addColorStop(0.5, '#5c6772'); hg.addColorStop(1, '#2f373f'); c.fillStyle = hg; c.fill(); c.strokeStyle = '#12161a'; c.lineWidth = 2.5; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-22, -20); c.lineTo(6, -24); c.lineTo(20, -14); c.stroke(); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-4, -26); c.lineTo(-4, 26); c.moveTo(12, -22); c.lineTo(12, 22); c.stroke();
  c.fillStyle = '#e0a93a'; c.fillRect(14, -24, 6, 3); c.fillRect(14, 21, 6, 3);
  // ammo box on the back with a feed belt, a hatch and the optic
  rbox(c, -46, -16, 22, 32, '#3a4048', '#6a7480', 3); c.strokeStyle = '#c9a84f'; c.lineWidth = 2; for (const by of [-9, 9]) { c.beginPath(); c.moveTo(-24, by); c.bezierCurveTo(-14, by, -10, by * 0.9, 12, by); c.stroke(); } c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-18 + i * 4, -11); c.lineTo(-18 + i * 4, -7); c.moveTo(-18 + i * 4, 7); c.lineTo(-18 + i * 4, 11); c.stroke(); }
  c.fillStyle = '#20262c'; c.beginPath(); c.arc(-8, 0, 9, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 2; c.stroke(); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.moveTo(-14, 0); c.lineTo(-2, 0); c.stroke();
  c.fillStyle = '#0b0e11'; c.fillRect(8, -22, 10, 6); c.fillStyle = `rgba(98,214,255,${0.6 + 0.4 * Math.sin(t * 3)})`; c.fillRect(10, -21, 6, 4);
  if (o.offline) { c.fillStyle = 'rgba(8,10,14,0.38)'; c.beginPath(); c.arc(-4, 0, 52, 0, 7); c.fill(); led(c, -16, 20, '#ff4a3a', 0, 0, 2.2); } else led(c, -16, 20, Math.sin(t * 2.2) > 0 ? '#4fe07a' : '#143a1e', 0, 0, 2.2);
  c.restore();
}
