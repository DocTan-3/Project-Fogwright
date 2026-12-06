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

export function drawJet(c, t) { // ground support jet, 370 x 270, nose to the right
  const W = [[370, 135], [280, 112], [90, 6], [26, 24], [120, 118], [100, 150], [26, 246], [90, 264], [280, 158]];
  c.save(); c.translate(12, 16); c.globalAlpha = 0.3; c.fillStyle = '#000'; c.beginPath(); W.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); c.restore();
  metalBody(c, W, [0, 270], ['#b4bec8', '#8a949e', '#4d5760']);
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; for (const [a, b, d, e] of [[110, 38, 250, 112], [150, 28, 270, 118], [110, 232, 250, 158], [150, 242, 270, 152], [60, 24, 110, 110], [60, 246, 110, 160]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); }
  c.fillStyle = '#e0a93a'; c.fillRect(124, 54, 56, 7); c.fillRect(124, 209, 56, 7); c.fillStyle = '#cf3a2a'; c.fillRect(68, 30, 18, 5); c.fillRect(68, 235, 18, 5);
  // fuselage: a rounded body with a barrel gradient
  c.beginPath(); c.moveTo(16, 112); c.bezierCurveTo(120, 96, 250, 100, 372, 135); c.bezierCurveTo(250, 170, 120, 174, 16, 158); c.closePath();
  const fg = c.createLinearGradient(0, 100, 0, 172); fg.addColorStop(0, '#d2dae0'); fg.addColorStop(0.35, '#9aa5ae'); fg.addColorStop(1, '#4b555f'); c.fillStyle = fg; c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 3; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5; for (const x of [90, 150, 205]) { c.beginPath(); c.moveTo(x, 106 + (x < 150 ? 4 : 0)); c.lineTo(x, 164); c.stroke(); }
  glass(c, 222, 120, 84, 30, 14);
  c.fillStyle = '#0b0e11'; for (const y of [108, 156]) { c.beginPath(); c.roundRect(150, y, 44, 8, 3); c.fill(); }
  c.strokeStyle = '#1b2025'; c.lineWidth = 4; c.beginPath(); c.moveTo(340, 135); c.lineTo(386, 135); c.stroke();
  // tail fins and twin engines with glowing nozzles
  c.fillStyle = '#59636d'; c.strokeStyle = '#161b20'; c.lineWidth = 2; for (const y of [86, 170]) { c.beginPath(); c.roundRect(18, y, 62, 14, 4); c.fill(); c.stroke(); }
  for (const y of [123, 147]) { c.fillStyle = '#1b2025'; c.beginPath(); c.arc(20, y, 13, 0, 7); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#ff8a2a'; c.beginPath(); c.arc(20, y, 7, 0, 7); c.fill(); c.fillStyle = '#ffe2a0'; c.beginPath(); c.arc(20, y, 3.5, 0, 7); c.fill(); }
  // missiles under the wings
  for (const [x, y] of [[150, 40], [150, 66], [150, 204], [150, 230]]) { c.fillStyle = '#c9d0d6'; c.beginPath(); c.roundRect(x, y, 52, 8, 4); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = '#cf3a2a'; c.fillRect(x + 42, y + 1, 9, 6); }
  c.fillStyle = '#ff4a3a'; c.beginPath(); c.arc(30, 24, 3.5, 0, 7); c.fill(); c.fillStyle = '#4fe07a'; c.beginPath(); c.arc(30, 246, 3.5, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.font = '800 11px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('GS-1', 120, 140);
}
export function drawCarrier(c, t) { // troop carrier, 540 x 250, nose (cockpit) to the right
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(20, 40, 520, 210, 30); c.fill();
  for (const x of [60, 300]) { c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(x + 8, 8, 80, 250); rbox(c, x, 0, 80, 250, '#59636d', '#8a959f', 6); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; for (let j = 20; j < 240; j += 22) { c.beginPath(); c.moveTo(x + 4, j); c.lineTo(x + 76, j); c.stroke(); } }
  rbox(c, 10, 28, 520, 194, '#6b7580', '#a5b0ba', 30);
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; for (const x of [160, 250, 390]) { c.beginPath(); c.moveTo(x, 34); c.lineTo(x, 216); c.stroke(); } c.beginPath(); c.moveTo(20, 125); c.lineTo(420, 125); c.stroke();
  for (const [x, y] of [[180, 52], [180, 150], [260, 52], [260, 150]]) { rbox(c, x, y, 56, 42, '#59636d', '#8a959f', 4); c.fillStyle = '#2a3138'; c.fillRect(x + 8, y + 8, 40, 26); }
  for (const [x, y] of [[110, 24], [110, 226], [340, 24], [340, 226]]) fan(c, x, y, 30, t);
  glass(c, 436, 78, 82, 94, 26); c.strokeStyle = '#14212b'; c.lineWidth = 3; c.beginPath(); c.moveTo(478, 80); c.lineTo(478, 170); c.moveTo(438, 125); c.lineTo(516, 125); c.stroke();
  c.fillStyle = '#2b3239'; c.fillRect(-12, 62, 22, 126); hazard(c, 0, 82, 12, 86, 0.9); c.strokeStyle = '#161b20'; c.lineWidth = 2; c.strokeRect(-12, 62, 22, 126);
  c.fillStyle = '#e0a93a'; c.fillRect(30, 40, 90, 8); c.fillRect(30, 202, 90, 8);
  c.fillStyle = '#2b3239'; c.beginPath(); c.arc(300, 125, 20, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 3; c.stroke(); c.strokeStyle = '#161b20'; c.lineWidth = 7; c.beginPath(); c.moveTo(300, 125); c.lineTo(340, 125); c.stroke(); led(c, 300, 125, '#ff4a3a', t, 1, 4);
  c.fillStyle = 'rgba(255,255,255,0.6)'; c.font = '800 14px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('TC-1', 90, 130);
}
export function drawMech(c, t) { // walker mech, 210 x 230 footprint, facing the viewer (south)
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(112, 130, 104, 104, 0, 0, 7); c.fill();
  for (const x of [26, 130]) { // legs: foot, shin with piston, knee joint, thigh
    rbox(c, x - 6, 196, 66, 30, '#2a3138', '#59636d', 6); hazard(c, x - 2, 218, 58, 6, 0.85); c.fillStyle = '#12161a'; for (const tx of [x + 2, x + 22, x + 42]) c.fillRect(tx, 200, 10, 10);
    rbox(c, x + 4, 140, 46, 62, '#4a5560', '#8a959f', 8); c.strokeStyle = '#c9d0d6'; c.lineWidth = 4; c.beginPath(); c.moveTo(x + 14, 146); c.lineTo(x + 14, 196); c.stroke(); c.strokeStyle = '#1b2025'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + 40, 146); c.lineTo(x + 40, 196); c.stroke();
    c.fillStyle = '#12161a'; c.beginPath(); c.arc(x + 27, 138, 15, 0, 7); c.fill(); c.strokeStyle = '#9aa5ae'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#59636d'; c.beginPath(); c.arc(x + 27, 138, 6, 0, 7); c.fill();
    rbox(c, x + 6, 92, 42, 50, '#59636d', '#9aa5ae', 8);
  }
  rbox(c, 56, 78, 98, 34, '#3a434c', '#69737d', 6); // pelvis
  rbox(c, 34, 14, 142, 94, '#5f6b78', '#a5b0ba', 20); // torso
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(105, 18); c.lineTo(105, 104); c.moveTo(38, 64); c.lineTo(172, 64); c.stroke();
  glass(c, 66, 24, 78, 34, 14); c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(98, 34, 14, 14); // canopy with the pilot's seat
  for (let i = 0; i < 4; i++) { c.fillStyle = '#12161a'; c.fillRect(48 + i * 8, 80, 5, 18); c.fillRect(146 + i * 5, 80, 5, 18); }
  c.fillStyle = '#e0a93a'; c.fillRect(46, 70, 18, 5); c.fillRect(146, 70, 18, 5);
  for (const [x, flip] of [[-8, 1], [174, 1]]) { // shoulder missile pod + arm with autocannon pointing forward
    rbox(c, x, 18, 44, 66, '#4a5560', '#8a959f', 10); for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(x + 12 + j * 20, 30 + i * 18, 6, 0, 7); c.fill(); c.fillStyle = '#cf3a2a'; c.beginPath(); c.arc(x + 12 + j * 20, 30 + i * 18, 2.5, 0, 7); c.fill(); }
    rbox(c, x + 8, 84, 28, 44, '#3a434c', '#69737d', 6); c.fillStyle = '#12161a'; c.fillRect(x + 12, 126, 20, 22); c.strokeStyle = '#161b20'; c.lineWidth = 9; c.beginPath(); c.moveTo(x + 22, 128); c.lineTo(x + 22, 186); c.stroke(); c.strokeStyle = '#7d8790'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(x + 22, 186, 5, 0, 7); c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.font = '800 12px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('W-07', 105, 100);
  led(c, 54, 30, '#4fe07a', t, 0); led(c, 156, 30, '#ff4a3a', t, 2);
}
export function drawTank(c, t) { // 250 x 210, barrel to the right
  for (const y of [2, 166]) { // tracks with links, road wheels and a fender
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(10, y + 8, 236, 44, 12); c.fill(); c.fillStyle = '#14181c'; c.beginPath(); c.roundRect(2, y, 236, 44, 12); c.fill(); c.strokeStyle = '#59636d'; c.lineWidth = 2; c.stroke();
    c.strokeStyle = '#3a434c'; c.lineWidth = 3; for (let x = 10; x < 232; x += 9) { c.beginPath(); c.moveTo(x, y + 3); c.lineTo(x, y + 41); c.stroke(); }
    for (const x of [24, 66, 108, 150, 192, 222]) { c.fillStyle = '#2f373e'; c.beginPath(); c.arc(x, y + 22, 13, 0, 7); c.fill(); c.strokeStyle = '#69737d'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#12161a'; c.beginPath(); c.arc(x, y + 22, 4, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(6, y + 3, 228, 3);
  }
  rbox(c, 10, 36, 222, 138, '#5d6847', '#a0ad88', 14); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(170, 40); c.lineTo(214, 62); c.moveTo(170, 170); c.lineTo(214, 148); c.stroke();
  c.fillStyle = '#12161a'; for (let i = 0; i < 6; i++) { c.fillRect(20 + i * 14, 52, 9, 36); c.fillRect(20 + i * 14, 122, 9, 36); }
  rbox(c, 196, 90, 28, 30, '#2f3a2a', '#8a9a70', 5); glass(c, 204, 96, 12, 18, 3); // driver hatch and vision block
  c.fillStyle = '#fff2b0'; c.fillRect(224, 46, 8, 10); c.fillRect(224, 154, 8, 10);
  const tg = c.createRadialGradient(92, 86, 6, 104, 106, 74); tg.addColorStop(0, '#93a472'); tg.addColorStop(1, '#3f4932');
  c.fillStyle = tg; c.beginPath(); c.moveTo(56, 66); c.lineTo(146, 58); c.lineTo(172, 105); c.lineTo(146, 152); c.lineTo(56, 144); c.lineTo(40, 105); c.closePath(); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 3; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.arc(100, 105, 44, 0, 7); c.stroke();
  for (const y of [70, 130]) for (let i = 0; i < 3; i++) { c.fillStyle = '#12161a'; c.fillRect(118 + i * 9, y + (y > 100 ? 4 : -2), 6, 10); } // smoke launchers
  c.fillStyle = '#2b3239'; c.beginPath(); c.arc(84, 90, 16, 0, 7); c.fill(); c.strokeStyle = '#a0ad88'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#12161a'; c.beginPath(); c.arc(84, 90, 8, 0, 7); c.fill(); c.strokeStyle = '#7d8790'; c.lineWidth = 3; c.beginPath(); c.moveTo(84, 90); c.lineTo(104, 80); c.stroke(); c.strokeStyle = '#161b20'; c.lineWidth = 5; c.beginPath(); c.moveTo(104, 80); c.lineTo(116, 76); c.stroke(); // commander hatch with MG
  c.fillStyle = '#2b3239'; c.fillRect(56, 112, 26, 18); c.strokeStyle = '#a0ad88'; c.lineWidth = 2; c.strokeRect(56, 112, 26, 18); // sight
  c.strokeStyle = '#161b20'; c.lineWidth = 17; c.lineCap = 'butt'; c.beginPath(); c.moveTo(168, 105); c.lineTo(246, 105); c.stroke(); c.strokeStyle = '#59636d'; c.lineWidth = 12; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 3; c.beginPath(); c.moveTo(168, 101); c.lineTo(242, 101); c.stroke(); c.fillStyle = '#6a7580'; c.fillRect(190, 95, 22, 20); c.fillStyle = '#161b20'; c.fillRect(230, 93, 18, 24); c.fillStyle = '#0b0e11'; c.fillRect(244, 101, 5, 8);
  c.fillStyle = '#e0a93a'; c.fillRect(22, 100, 26, 6); rbox(c, 14, 158, 34, 12, '#3a4430', '#8a9a70', 2); c.strokeStyle = '#8a9a70'; c.lineWidth = 2; c.beginPath(); c.moveTo(60, 145); c.lineTo(38, 196); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = '800 11px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('T-3', 120, 168);
}
export function drawBuggy(c, t) { // 190 x 200, nose to the right
  for (const [x, y] of [[10, 0], [10, 172], [128, 0], [128, 172]]) wheel(c, x, y, 54, 30);
  rbox(c, 6, 28, 180, 144, '#6e5a46', '#aa8f6c', 18); c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(120, 34); c.lineTo(120, 166); c.stroke();
  rbox(c, 128, 70, 52, 60, '#4a3d30', '#8a7458', 6); c.fillStyle = '#12161a'; for (let i = 0; i < 5; i++) c.fillRect(136, 78 + i * 10, 36, 4); // hood vents
  for (const y of [44, 114]) { // bucket seats with headrests and belts
    c.fillStyle = '#1e1812'; c.beginPath(); c.roundRect(52, y, 44, 44, 9); c.fill(); c.strokeStyle = '#8a7458'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#2c241b'; c.beginPath(); c.roundRect(44, y + 6, 12, 32, 5); c.fill(); c.strokeStyle = '#c9b88a'; c.lineWidth = 3; c.beginPath(); c.moveTo(56, y + 6); c.lineTo(84, y + 40); c.stroke();
  }
  rbox(c, 100, 52, 10, 88, '#2a3138', '#69737d', 3); glass(c, 112, 56, 12, 80, 3); // windshield
  c.strokeStyle = '#161b20'; c.lineWidth = 6; for (const [a, b, d, e] of [[28, 34, 112, 34], [28, 166, 112, 166], [28, 34, 28, 166], [112, 34, 112, 166]]) { c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); } c.strokeStyle = '#b9c2ca'; c.lineWidth = 2.5; for (const [a, b, d, e] of [[28, 34, 112, 34], [28, 166, 112, 166], [28, 34, 28, 166]]) { c.beginPath(); c.moveTo(a, b - 1); c.lineTo(d, e - 1); c.stroke(); }
  c.fillStyle = '#3a434c'; c.beginPath(); c.arc(18, 100, 16, 0, 7); c.fill(); c.strokeStyle = '#9aa5ae'; c.lineWidth = 3; c.stroke(); // gunner ring mount and twin machine guns
  c.strokeStyle = '#161b20'; c.lineWidth = 6; for (const dy of [-5, 5]) { c.beginPath(); c.moveTo(18, 100 + dy); c.lineTo(-20, 100 + dy); c.stroke(); } c.strokeStyle = '#7d8790'; c.lineWidth = 3; for (const dy of [-5, 5]) { c.beginPath(); c.moveTo(18, 100 + dy); c.lineTo(-20, 100 + dy); c.stroke(); }
  rbox(c, 0, 138, 22, 18, '#3d4658', '#8a959f', 3);
  rbox(c, 180, 48, 10, 104, '#2a3138', '#7d8790', 3); // bull bar
  c.fillStyle = '#fff2b0'; c.beginPath(); c.arc(184, 44, 6, 0, 7); c.fill(); c.beginPath(); c.arc(184, 156, 6, 0, 7); c.fill(); c.fillStyle = 'rgba(255,242,176,0.18)'; c.beginPath(); c.moveTo(188, 38); c.lineTo(230, 20); c.lineTo(230, 80); c.closePath(); c.fill(); c.beginPath(); c.moveTo(188, 162); c.lineTo(230, 180); c.lineTo(230, 120); c.closePath(); c.fill();
  c.fillStyle = '#e0a93a'; c.fillRect(66, 24, 40, 6); c.strokeStyle = '#aab4bc'; c.lineWidth = 2; c.beginPath(); c.moveTo(36, 36); c.lineTo(20, 4); c.stroke();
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

