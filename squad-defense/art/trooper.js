// Garrison trooper: generic ship infantry, deliberately NOT like the armored players.
// Slim, slate-blue fatigues, sand helmet cover, canvas webbing, orange armband (Garrison Drop colour).
// Faces +x, +y is the trooper's right. 1 unit = size/72 px.
const TAU = Math.PI * 2;
const BASE = { cloth: '#5f7082', clothD: '#46535f', web: '#a28a5e', webD: '#7b6742', helm: '#b9a77a', helmD: '#8e7e57', band: '#e8862a', glove: '#8a7a58', skin: '#c9a07c', gun: '#2d3237', gunL: '#4a525a', pack: '#7d6c4a', white: '#e9ece8', green: '#2f9e5a' };
function sh(h, k) { const n = parseInt(h.slice(1), 16); const f = (v) => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(n >> 16 & 255)},${f(n >> 8 & 255)},${f(n & 255)})`; }
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); }
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); }
function limb(c, a, b, r0, r1) { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(ang), ny = Math.cos(ang); c.beginPath(); c.moveTo(a[0] + nx * r0, a[1] + ny * r0); c.lineTo(b[0] + nx * r1, b[1] + ny * r1); c.arc(b[0], b[1], r1, ang + Math.PI / 2, ang - Math.PI / 2, true); c.lineTo(a[0] - nx * r0, a[1] - ny * r0); c.arc(a[0], a[1], r0, ang - Math.PI / 2, ang + Math.PI / 2, true); c.closePath(); }
function ik(s, h, a, b, side) { const dx = h[0] - s[0], dy = h[1] - s[1]; const d = Math.min(Math.max(Math.hypot(dx, dy), Math.abs(a - b) + .01), a + b - .01); const base = Math.atan2(dy, dx), off = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))); const g = base + off * side; return [s[0] + Math.cos(g) * a, s[1] + Math.sin(g) * a]; }
function fill(c, base, cx, cy, r, ow = 1) { const g = c.createRadialGradient(cx - r * .35, cy - r * .45, r * .05, cx, cy, r * 1.2); g.addColorStop(0, sh(base, .22)); g.addColorStop(.6, base); g.addColorStop(1, sh(base, -.38)); c.fillStyle = g; c.fill(); c.lineJoin = 'round'; c.strokeStyle = 'rgba(15,18,22,.85)'; c.lineWidth = 1.1 * ow; c.stroke(); }

let P = BASE; // the palette in use; drawTrooper swaps it per call (ship crew wear their own colours)
const GUNS = { // length measured from the grip hand forward
  ar: { grip: [-9, 0], len: 46 }, smg: { grip: [-6, 0], len: 30 }, pistol: { grip: [-3, 0], len: 13 },
};
function drawGun(c, kind) {
  c.save();
  if (kind === 'ar') { // generic carbine: stock, receiver, ribbed handguard, thin barrel with a flash hider, top rail, sight
    rr(c, -9, -2.2, 10, 4.4, 1.6); fill(c, P.gun, -4, 0, 5);                 // stock
    rr(c, 1, -2.6, 15, 5.2, 1.2); fill(c, P.gunL, 8, 0, 8);                  // receiver
    rr(c, 16, -2.2, 14, 4.4, 1.2); fill(c, P.gun, 23, 0, 7);                 // handguard
    for (let i = 0; i < 4; i++) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(18 + i * 3, -1.4, 1.3, 2.8); }
    rr(c, 30, -.8, 9, 1.6, .6); fill(c, '#222', 34, 0, 4, .6);               // barrel
    rr(c, 38, -1.5, 5, 3, .8); fill(c, '#1b1f23', 40, 0, 3, .6);             // flash hider
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(2, -.4, 27, .8);       // top rail glint
    rr(c, 11, -1.4, 3, 2.8, .6); fill(c, '#111', 12, 0, 2, .5);              // rear sight
    rr(c, 27, -1.2, 2.2, 2.4, .5); fill(c, '#111', 28, 0, 2, .5);            // front sight post
  } else if (kind === 'smg') { // short, boxy, folded stock, vertical foregrip
    rr(c, -6, -2, 7, 4, 1.2); fill(c, P.gun, -3, 0, 4);                       // folded stock block
    rr(c, 1, -3, 14, 6, 1.4); fill(c, P.gunL, 8, 0, 8);                       // receiver/body
    rr(c, 15, -2, 8, 4, 1); fill(c, P.gun, 19, 0, 5);                         // shroud
    rr(c, 23, -.8, 6, 1.6, .6); fill(c, '#222', 26, 0, 3, .6);                // barrel
    c.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 0; i < 3; i++) c.fillRect(16 + i * 2.2, -1.2, 1, 2.4);
    c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(2, -.4, 20, .8);
    rr(c, 11, -1.2, 2.6, 2.4, .5); fill(c, '#111', 12, 0, 2, .5);
  } else { // pistol
    rr(c, -2, -1.8, 11, 3.6, 1); fill(c, P.gunL, 3, 0, 5); rr(c, 9, -.9, 4, 1.8, .6); fill(c, '#222', 11, 0, 3, .6);
  }
  c.restore();
}

export function drawTrooper(c, x, y, size, o = {}) {
  P = o.pal ? { ...BASE, ...o.pal } : BASE;
  const armed = !o.unarmed, rig = o.webbing !== false;
  const role = o.role || 'ar', face = o.facing || 0, k = size / 72, gk = role === 'ar' ? 'ar' : role === 'smg' ? 'smg' : 'pistol';
  c.save(); c.translate(x, y); c.rotate(face); c.scale(k, k);
  // soft ground shadow
  if (!o.noShadow) { c.save(); c.rotate(-face); c.translate(3, 5); c.rotate(face); ell(c, -2, 0, 17, 15); c.fillStyle = 'rgba(0,0,0,.22)'; c.fill(); c.restore(); }
  // pack on the back: small field pack; medic carries a bigger white-and-green aid bag
  if (role === 'medic') {
    rr(c, -22, -11, 16, 22, 3); fill(c, P.white, -14, 0, 14);
    c.fillStyle = P.green; c.fillRect(-16.5, -2, 9, 4); c.fillRect(-13, -5.5, 4, 11);   // green cross on the bag
    c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = .7; c.beginPath(); c.moveTo(-19, -9.5); c.lineTo(-19, 9.5); c.stroke(); // flap seam
  } else {
    rr(c, -19, -9, 13, 18, 3); fill(c, P.pack, -12, 0, 11);
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = .7; c.strokeRect(-17, -6.5, 9, 4.5); c.strokeRect(-17, 2, 9, 4.5); // pouches
    rr(c, -21, -3, 3, 6, 1); fill(c, '#5c5c4a', -20, 0, 3, .6);  // rolled mat / entrenching tool end
  }
  // torso: slim shoulders, slate fatigues
  ell(c, 0, 0, 8.5, 14.5); fill(c, P.cloth, 0, 0, 14);
  // webbing: crossed straps + chest rig
  if (rig) { c.strokeStyle = P.webD; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-4, -11); c.lineTo(5, 3); c.moveTo(-4, 11); c.lineTo(5, -3); c.stroke();
  c.strokeStyle = P.web; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-4, -11); c.lineTo(5, 3); c.moveTo(-4, 11); c.lineTo(5, -3); c.stroke();
  } const pouches = role === 'ar' ? [-6, -2, 2, 6] : role === 'smg' ? [-5, 0, 5] : [-5, 5];
  if (rig) for (const py of pouches) { rr(c, 6, py - 1.8, 4.6, 3.6, .9); fill(c, P.web, 8, py, 4, .55); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(8, py - 1.8, .5, 3.6); }
  if (role === 'medic') { rr(c, 5.5, -2.5, 5, 5, 1); fill(c, P.white, 8, 0, 4, .55); c.fillStyle = P.green; c.fillRect(7.1, -.5, 3, 1); c.fillRect(8.1, -1.5, 1, 3); } // small trauma pouch with cross
  // grip points + arms
  const gunGrip = { ar: [14, 5.5], smg: [10, 5], pistol: [14, 3] }[gk];
  const gunAt = { ar: [5, 4], smg: [5, 3.5], pistol: [11, 2] }[gk];
  const off = gunAt; // gun origin in body space
  const rHand = !armed ? [3.5, 10.5] : [off[0] + (gk === 'ar' ? 3 : gk === 'smg' ? 2 : 3), off[1]];       // trigger hand at the grip
  const lHand = !armed ? [3.5, -10.5] : role === 'medic' ? [9, -9] : [off[0] + (gk === 'ar' ? 22 : 14), off[1] - 0.5]; // support hand on the handguard (medic: holds a kit at her chest)
  const rS = [-0.5, 12.5], lS = [-0.5, -12.5];
  const rE = ik(rS, rHand, 11, 11, -1), lE = ik(lS, lHand, 11, 11, 1);
  for (const [s, e, h] of [[rS, rE, rHand], [lS, lE, lHand]]) { limb(c, s, e, 4.4, 3.6); fill(c, P.cloth, e[0], e[1], 8, .9); limb(c, e, h, 3.5, 2.9); fill(c, P.clothD, h[0], h[1], 8, .9); }
  // orange armband on the upper left arm
  { const e = lE, s = lS; const mx = s[0] + (e[0] - s[0]) * .45, my = s[1] + (e[1] - s[1]) * .45, ang = Math.atan2(e[1] - s[1], e[0] - s[0]); c.save(); c.translate(mx, my); c.rotate(ang); rr(c, -1.6, -4.4, 3.2, 8.8, .8); fill(c, P.band, 0, 0, 5, .55); c.restore(); }
  // gun
  if (armed) { c.save(); c.translate(off[0], off[1]); drawGun(c, gk); c.restore(); }
  // hands (gloved)
  for (const h of [rHand, lHand]) { ell(c, h[0], h[1], 2.9, 2.6); fill(c, P.glove, h[0], h[1], 3, .7); }
  if (role === 'medic' && armed) { rr(c, 6, -13.5, 8, 9, 1.4); fill(c, P.white, 10, -9, 6, .8); c.fillStyle = P.green; c.fillRect(8.2, -9.6, 3.6, 1.4); c.fillRect(9.4, -10.8, 1.4, 3.6); ell(c, lHand[0], lHand[1], 2.9, 2.6); fill(c, P.glove, lHand[0], lHand[1], 3, .7); } // hand-held aid kit
  // helmet: round open-brim cloth-covered shell with a net band; role marking on top
  ell(c, 1, 0, 9.4, 9.8); fill(c, P.helm, 1, 0, 10);
  ell(c, 1, 0, 7.3, 7.7); c.strokeStyle = 'rgba(0,0,0,.28)'; c.lineWidth = .8; c.stroke();     // brim / crown line
  c.strokeStyle = P.helmD; c.lineWidth = 1.4; ell(c, 1, 0, 8.3, 8.7); c.stroke();            // elastic band
  for (const [lx, ly] of [[-4.5, -5], [-4.5, 5], [-7, 0]]) { ell(c, lx, ly, 1.3, 1.3); c.fillStyle = P.helmD; c.fill(); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = .5; c.stroke(); } // cloth tie loops
  if (role === 'medic') { c.fillStyle = P.white; ell(c, 1, 0, 6.6, 6.8); c.fill(); c.fillStyle = P.green; c.fillRect(-2, -1.2, 6, 2.4); c.fillRect(.2, -3.4, 2.4, 6.8); }
  c.restore();
}
