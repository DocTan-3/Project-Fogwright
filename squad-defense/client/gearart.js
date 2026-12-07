// Drawn pictures for loadout gear, so a gun or a support call is something you can see and not
// only a row of stats. Weapons reuse the soldier art's own gun drawings; armor and helmets draw the
// soldier wearing them; items, support calls and implants are drawn here. Everything is canvas.

import { STRATAGEMS } from '../src/config.js';
import { drawPackSide } from '../art/packs.js';
import { drawGunIcon, drawSoldier, GAME_WEAPON_ART } from '../art/soldier.js';

const TAU = Math.PI * 2;
const ol = '#14181b';
function body(c, fill, edge = ol) { c.fillStyle = fill; c.fill(); c.lineWidth = 2; c.strokeStyle = edge; c.stroke(); }
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
function shine(c, x, y, w, h) { c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x, y, w, h); }
function flame(c, x, y, s = 1) { const g = c.createRadialGradient(x, y, 1, x, y, 14 * s); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.4, '#ffa43a'); g.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, 16 * s, 9 * s, 0, 0, TAU); c.fill(); }
function sentryBase(c) { c.beginPath(); c.arc(0, 8, 11, 0, TAU); body(c, '#5a636b'); c.strokeStyle = '#3b4249'; c.lineWidth = 3; for (const a of [2.5, 0.64, -1.57]) { c.beginPath(); c.moveTo(0, 8); c.lineTo(Math.cos(a) * 17, 8 + Math.sin(a) * 9 + 6); c.stroke(); } }
function mine(c, x, y, r, col) { c.beginPath(); c.arc(x, y, r, 0, TAU); body(c, '#3d4147'); c.beginPath(); c.arc(x, y, r * 0.62, 0, TAU); c.fillStyle = col; c.fill(); c.beginPath(); c.arc(x, y, r * 0.2, 0, TAU); c.fillStyle = '#111'; c.fill(); }
function tube(c, x, y, w, h, col) { rrect(c, x, y, w, h, h / 2); body(c, col); shine(c, x + 3, y + 2, w - 6, 2); c.fillStyle = '#e0b234'; c.fillRect(x + 4, y, 4, h); c.fillRect(x + w - 8, y, 4, h); }

const ITEM = {
  frag(c) { c.beginPath(); c.ellipse(0, 3, 12, 14, 0, 0, TAU); body(c, '#4d5a3a'); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 1.5; for (const dy of [-6, 0, 6, 12]) { c.beginPath(); c.moveTo(-11, 3 + dy * 0.8); c.lineTo(11, 3 + dy * 0.8); c.stroke(); } c.beginPath(); c.moveTo(0, -11); c.lineTo(0, 15); c.stroke(); rrect(c, -4, -18, 8, 8, 2); body(c, '#7b858c'); c.beginPath(); c.moveTo(4, -15); c.lineTo(14, -12); c.lineTo(15, -6); c.strokeStyle = '#aab3b9'; c.lineWidth = 2.5; c.stroke(); c.beginPath(); c.arc(16, -4, 4, 0, TAU); c.stroke(); },
  medkit(c) { rrect(c, -17, -11, 34, 24, 4); body(c, '#e8ebe8'); shine(c, -15, -9, 30, 3); c.fillStyle = '#d33a2c'; c.fillRect(-4, -8, 8, 18); c.fillRect(-9, -3, 18, 8); rrect(c, -7, -16, 14, 7, 3); c.strokeStyle = ol; c.lineWidth = 2.5; c.stroke(); },
  stun(c) { // olive canister, yellow band, spoon lever and pull ring
    rrect(c, -10, -14, 20, 30, 5); body(c, '#58613f'); shine(c, -8, -12, 4, 24); c.fillStyle = '#e0b234'; c.fillRect(-10, -3, 20, 6); c.fillStyle = '#14181b'; for (let i = 0; i < 4; i++) c.fillRect(-9 + i * 5, -3, 2.5, 6);
    rrect(c, -5, -19, 10, 6, 2); body(c, '#7b858c'); c.beginPath(); c.moveTo(5, -17); c.quadraticCurveTo(16, -16, 13, 2); c.strokeStyle = '#9aa4ac'; c.lineWidth = 3; c.stroke(); c.beginPath(); c.arc(-9, -19, 4, 0, TAU); c.strokeStyle = '#aab3b9'; c.lineWidth = 2; c.stroke(); },
  foam(c) { // orange canister with a wide nozzle and a blue foam band
    rrect(c, -9, -12, 18, 28, 4); body(c, '#d6781f'); shine(c, -7, -10, 3, 22); c.fillStyle = '#4fb2ff'; c.fillRect(-9, 2, 18, 5);
    c.beginPath(); c.moveTo(-5, -12); c.lineTo(-8, -20); c.lineTo(8, -20); c.lineTo(5, -12); c.closePath(); body(c, '#3d4147'); c.fillStyle = '#e8f4ff'; c.beginPath(); c.ellipse(0, -22, 7, 3, 0, 0, TAU); c.fill(); },
  mend(c) { // white canister, green band, red cross, side vent
    rrect(c, -10, -13, 20, 28, 5); body(c, '#e4e8e4'); shine(c, -8, -11, 3, 22); c.fillStyle = '#3fbf6a'; c.fillRect(-10, 6, 20, 5); c.fillStyle = '#d33a2c'; c.fillRect(-2, -8, 4, 11); c.fillRect(-5.5, -4.5, 11, 4);
    rrect(c, -5, -18, 10, 6, 2); body(c, '#8a949c'); rrect(c, 10, -4, 6, 4, 1); body(c, '#5a646c'); },
  cluster(c) { // round pod with five bomblet ports
    c.beginPath(); c.ellipse(0, 2, 15, 15, 0, 0, TAU); body(c, '#5b5f66'); shine(c, -10, -8, 12, 3);
    c.beginPath(); c.moveTo(-7, -12); c.lineTo(-5, -20); c.lineTo(5, -20); c.lineTo(7, -12); c.closePath(); body(c, '#3d4147');
    for (const [x, y] of [[-7, -3], [7, -3], [0, 3], [-7, 9], [7, 9]]) { c.beginPath(); c.arc(x, y, 3.2, 0, TAU); c.fillStyle = '#e0a93a'; c.fill(); c.strokeStyle = ol; c.lineWidth = 1.5; c.stroke(); }
    c.fillStyle = '#d33a2c'; c.fillRect(-15, 1, 30, 2.5); },
  haze(c) { // squat grey can, green-yellow band, warning triangle, pull ring, chimney vent
    rrect(c, -13, -8, 26, 22, 5); body(c, '#8a9094'); shine(c, -11, -6, 22, 2); c.fillStyle = '#b8d23a'; c.fillRect(-13, 0, 26, 6);
    c.beginPath(); c.moveTo(0, -5); c.lineTo(-5, 3); c.lineTo(5, 3); c.closePath(); c.fillStyle = '#14181b'; c.fill(); c.fillStyle = '#b8d23a'; c.fillRect(-0.8, -2, 1.6, 3.5); c.fillRect(-0.8, 2, 1.6, 1);
    rrect(c, 4, -16, 6, 9, 1); body(c, '#5a636b'); c.beginPath(); c.arc(-8, -11, 4, 0, TAU); c.strokeStyle = '#aab3b9'; c.lineWidth = 2; c.stroke(); rrect(c, -10, -9, 4, 3, 1); body(c, '#7b858c'); },
  decoy(c) { // beacon speaker on a stand with an antenna and sound arcs
    rrect(c, -9, -4, 18, 18, 4); body(c, '#3f464d'); c.beginPath(); c.arc(0, 5, 5, 0, TAU); c.fillStyle = '#12161a'; c.fill(); c.beginPath(); c.arc(0, 5, 2.2, 0, TAU); c.fillStyle = '#e0a93a'; c.fill();
    c.strokeStyle = ol; c.lineWidth = 2; c.beginPath(); c.moveTo(5, -4); c.lineTo(9, -20); c.stroke(); c.beginPath(); c.arc(9, -21, 2.4, 0, TAU); c.fillStyle = '#d33a2c'; c.fill();
    c.strokeStyle = '#62d6ff'; c.lineWidth = 1.6; for (const r of [7, 11]) { c.beginPath(); c.arc(0, 5, r + 8, -0.9, 0.9); c.stroke(); } },
  ammo(c) { rrect(c, -17, -2, 34, 18, 3); body(c, '#55603f'); shine(c, -15, 0, 30, 2); c.fillStyle = '#2f3724'; c.fillRect(-12, 6, 24, 3); for (const x of [-10, -2, 6]) { rrect(c, x, -14, 6, 14, 2); body(c, '#c9a24a'); c.fillStyle = '#7d5a2a'; c.fillRect(x, -14, 6, 4); } },
};
const STRAT = {
  resupply(c) { rrect(c, -9, -16, 18, 32, 8); body(c, '#9aa4ac'); c.fillStyle = '#3a8ad8'; c.fillRect(-9, -3, 18, 8); c.fillStyle = '#fff'; c.fillRect(-1.5, -14, 3, 10); c.fillRect(-5, -11, 10, 3); c.strokeStyle = '#d8d8d0'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, -22, 12, Math.PI, 0); c.stroke(); },
  repair(c) { c.rotate(-0.7); rrect(c, -4, -18, 8, 36, 4); body(c, '#8a949c'); c.beginPath(); c.arc(0, -18, 8, 0, TAU); body(c, '#8a949c'); c.fillStyle = '#12161a'; c.fillRect(-3, -28, 6, 11); c.rotate(0.7); c.beginPath(); c.arc(11, 11, 3, 0, TAU); c.fillStyle = '#4fb2ff'; c.fill(); },
  gun_sentry(c) { sentryBase(c); rrect(c, -9, -8, 18, 14, 3); body(c, '#6d777f'); rrect(c, 6, -5, 22, 5, 2); body(c, '#2d3338'); shine(c, -7, -6, 14, 2); },
  rocket_sentry(c) { sentryBase(c); rrect(c, -10, -9, 20, 15, 3); body(c, '#5c6a45'); for (const dy of [-8, -1]) { rrect(c, 4, dy - 2, 24, 7, 3); body(c, '#4a5538'); c.fillStyle = '#ff5a3a'; c.fillRect(26, dy, 2, 3); } },
  flame_sentry(c) { sentryBase(c); rrect(c, -9, -8, 18, 14, 3); body(c, '#7a4a2a'); rrect(c, 6, -5, 16, 6, 2); body(c, '#2d3338'); flame(c, 28, -2, 1.1); },
  minefield(c) { mine(c, -13, -6, 8, '#e0a93a'); mine(c, 9, -9, 8, '#e0a93a'); mine(c, -3, 9, 8, '#e0a93a'); mine(c, 17, 8, 7, '#e0a93a'); },
  at_mines(c) { mine(c, -9, -3, 12, '#d33a2c'); mine(c, 11, 7, 11, '#d33a2c'); },
  barricades(c) { for (const [x, y] of [[-22, 4], [-7, -4], [8, 4]]) { c.save(); c.translate(x, y); rrect(c, 0, -6, 18, 22, 2); body(c, '#8a8f92'); c.fillStyle = '#e0a93a'; c.fillRect(0, 0, 18, 5); c.fillStyle = '#1a1c1f'; for (let i = 0; i < 3; i++) c.fillRect(i * 6 + 1, 0, 3, 5); shine(c, 1, -5, 16, 2); c.restore(); } },
  tar_pit(c) { c.beginPath(); c.moveTo(-20, 2); c.bezierCurveTo(-22, -12, -4, -16, 6, -10); c.bezierCurveTo(20, -14, 26, 2, 16, 10); c.bezierCurveTo(8, 18, -14, 16, -20, 2); body(c, '#17140f', '#3b342a'); c.fillStyle = 'rgba(255,255,255,0.2)'; c.beginPath(); c.ellipse(-6, -4, 7, 3, -0.3, 0, TAU); c.fill(); c.fillStyle = '#0c0a07'; c.beginPath(); c.arc(10, 2, 3, 0, TAU); c.fill(); },
  rocket_drop(c) { c.save(); c.rotate(-0.25); tube(c, -26, -12, 52, 10, '#5c6a45'); c.restore(); c.save(); c.rotate(0.12); tube(c, -26, 2, 52, 10, '#5c6a45'); c.restore(); },
  railgun_drop(c) { rrect(c, -22, 2, 44, 18, 3); body(c, '#4a4630'); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2; c.strokeRect(-17, 6, 34, 10); for (const dy of [-12, -6]) { rrect(c, -22, dy, 48, 4, 2); body(c, '#5a6a78'); } c.fillStyle = '#8fe6ff'; c.fillRect(-14, -9, 36, 2); c.fillStyle = 'rgba(143,230,255,0.35)'; c.beginPath(); c.ellipse(24, -9, 6, 8, 0, 0, TAU); c.fill(); },
  napalm(c) { c.save(); c.rotate(0.5); rrect(c, -7, -20, 14, 36, 7); body(c, '#6d3a2a'); c.fillStyle = '#e0a93a'; c.fillRect(-7, -6, 14, 5); c.fillStyle = '#4a4f55'; c.beginPath(); c.moveTo(-7, 12); c.lineTo(-14, 22); c.lineTo(-3, 16); c.moveTo(7, 12); c.lineTo(14, 22); c.lineTo(3, 16); c.fill(); c.restore(); flame(c, -14, -14, 1.2); flame(c, 14, 16, 0.9); },
  sentry_drop(c) { sentryBase(c); rrect(c, -12, -10, 24, 18, 4); body(c, '#6d777f'); rrect(c, 8, -9, 22, 5, 2); body(c, '#2d3338'); rrect(c, 8, -1, 22, 5, 2); body(c, '#2d3338'); c.fillStyle = '#e0a93a'; c.fillRect(-12, -2, 24, 4); },
};
const PACK = {
  _base(c, fill, w = 30, h = 34) { rrect(c, -w / 2, -h / 2, w, h, 7); body(c, fill); shine(c, -w / 2 + 3, -h / 2 + 3, w - 6, 2); for (const y of [-h / 2 + 5, h / 2 - 5]) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(-w / 2, y, w, 2); } },
  lookout(c) { PACK._base(c, '#6b6f48'); rrect(c, -8, -22, 16, 8, 2); body(c, '#8a8f6a'); c.fillStyle = '#c9b27a'; c.fillRect(-9, 2, 18, 8); c.beginPath(); c.arc(0, -18, 2.4, 0, TAU); c.fillStyle = '#8fd3ff'; c.fill(); c.strokeStyle = ol; c.lineWidth = 1.2; c.stroke(); },
  tool_rig(c) { PACK._base(c, '#d6a62a'); c.fillStyle = '#14181b'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-15 + i * 8, 17); c.lineTo(-11 + i * 8, 17); c.lineTo(-7 + i * 8, 9); c.lineTo(-11 + i * 8, 9); c.fill(); } rrect(c, -13, -14, 8, 18, 2); body(c, '#5a636b'); rrect(c, 3, -14, 10, 10, 2); body(c, '#3d4147'); c.strokeStyle = ol; c.lineWidth = 2; c.beginPath(); c.moveTo(8, -24); c.lineTo(8, -14); c.stroke(); },
  triage(c) { PACK._base(c, '#e4e8e4'); c.fillStyle = '#d33a2c'; c.fillRect(-3, -9, 6, 18); c.fillRect(-9, -3, 18, 6); c.fillStyle = '#3fbf6a'; c.fillRect(-15, 11, 30, 4); },
  reload_rig(c) { PACK._base(c, '#c9742a', 34, 30); for (const x of [-12, -4, 4, 12]) { rrect(c, x - 3, -20, 6, 26, 3); body(c, '#5c6a45'); c.fillStyle = '#e0b234'; c.fillRect(x - 3, -18, 6, 3); } c.fillStyle = '#14181b'; c.fillRect(-14, 8, 28, 3); },
  wing(c) { PACK._base(c, '#a9c7e8', 22, 36); for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(sx * 11, -10); c.lineTo(sx * 26, -16); c.lineTo(sx * 24, 6); c.lineTo(sx * 11, 8); c.closePath(); body(c, '#7fa8d4'); } c.beginPath(); c.moveTo(-5, 18); c.lineTo(5, 18); c.lineTo(3, 26); c.lineTo(-3, 26); c.closePath(); body(c, '#3d4147'); c.fillStyle = '#e0813a'; c.fillRect(-9, -6, 18, 5); },
  heron(c) { PACK._base(c, '#eef0ee'); c.beginPath(); c.arc(0, -4, 9, 0, TAU); body(c, '#cfd4d2'); c.beginPath(); c.arc(0, -4, 5, 0, TAU); c.fillStyle = '#6a7a80'; c.fill(); c.fillStyle = '#d33a2c'; c.fillRect(-1.5, 8, 3, 8); c.fillRect(-5, 11, 10, 2.5); },
};
Object.assign(STRAT, {
  garrison_drop(c) { rrect(c, -24, -11, 48, 22, 5); body(c, '#7c8791'); shine(c, -22, -9, 44, 3); for (const [x, y] of [[-14, -13], [-14, 13], [10, -13], [10, 13]]) { c.beginPath(); c.arc(x, y, 6, 0, TAU); body(c, '#3d454c'); c.fillStyle = '#9aa5ad'; c.fillRect(x - 5, y - 0.6, 10, 1.2); } c.fillStyle = '#ff8a1f'; c.fillRect(-22, -2, 30, 4); rrect(c, 12, -7, 10, 14, 4); body(c, '#5fa8d8'); },
  ironfall(c) { c.save(); c.rotate(0.9); rrect(c, -6, -20, 12, 34, 6); body(c, '#2f343a'); c.fillStyle = '#e0a93a'; c.fillRect(-6, -4, 12, 4); c.fillStyle = '#4a4f55'; c.beginPath(); c.moveTo(-6, 10); c.lineTo(-12, 20); c.lineTo(-2, 14); c.moveTo(6, 10); c.lineTo(12, 20); c.lineTo(2, 14); c.fill(); c.restore(); c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-16, -20); c.lineTo(-6, -10); c.stroke(); flame(c, 14, 14, 1.3); },
  hailfall(c) { for (const [x, y] of [[-14, -10], [0, -14], [14, -8], [-8, 4], [8, 6], [-16, 14], [16, 16], [0, 16]]) { c.beginPath(); c.arc(x, y, 4.2, 0, TAU); body(c, '#3d4147'); c.fillStyle = '#e0813a'; c.fillRect(x - 1, y - 7, 2, 3); } flame(c, 0, 20, 0.6); },
  guard_orbit(c) { c.strokeStyle = '#62d6ff'; c.lineWidth = 2; c.setLineDash([4, 3]); c.beginPath(); c.ellipse(0, 4, 22, 11, 0, 0, TAU); c.stroke(); c.setLineDash([]); c.save(); c.translate(14, -4); c.rotate(-0.4); c.beginPath(); c.moveTo(8, 0); c.lineTo(-6, -6); c.lineTo(-3, 0); c.lineTo(-6, 6); c.closePath(); body(c, '#8a949c'); c.restore(); },
  rolling_salvo(c) { for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(-18 + i * 12, 8 - i * 2, 4 + i * 0.6, 0, TAU); body(c, '#e0813a'); } c.strokeStyle = '#d33a2c'; c.lineWidth = 1.5; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(-24, 10); c.lineTo(26, 2); c.stroke(); c.setLineDash([]); },
  skybolt(c) { c.beginPath(); c.moveTo(4, -22); c.lineTo(-6, -2); c.lineTo(2, -2); c.lineTo(-6, 20); c.lineTo(12, 0); c.lineTo(4, 0); c.closePath(); c.fillStyle = '#e8e0ff'; c.fill(); c.strokeStyle = '#8a6cff'; c.lineWidth = 2; c.stroke(); },
  sunsweep(c) { c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(-24, -2, 48, 4); c.fillStyle = 'rgba(98,214,255,0.5)'; c.fillRect(-24, -6, 48, 12); c.fillStyle = '#3a2a1e'; c.fillRect(-24, 6, 48, 4); },
  sundering_volley(c) { for (const [x, y] of [[-12, -8], [10, -10], [0, 2], [-12, 12], [12, 10]]) { c.beginPath(); c.arc(x, y, 5.5, 0, TAU); body(c, '#f0f0e8'); flame(c, x, y, 0.5); } },
  care_crate(c) { rrect(c, -15, -11, 30, 24, 3); body(c, '#e8ebe8'); shine(c, -13, -9, 26, 3); c.fillStyle = '#d33a2c'; c.fillRect(-3, -8, 6, 17); c.fillRect(-8, -3, 16, 6); c.fillStyle = '#3fbf6a'; c.fillRect(-15, -4, 3, 7); c.fillRect(12, -4, 3, 7); c.beginPath(); c.arc(0, -15, 3, 0, TAU); c.fillStyle = '#4fe07a'; c.fill(); },
});
const CYBER = {
  heart(c) { c.beginPath(); c.moveTo(0, 14); c.bezierCurveTo(-26, -2, -14, -20, 0, -8); c.bezierCurveTo(14, -20, 26, -2, 0, 14); body(c, '#b8433a'); c.fillStyle = '#4fe07a'; c.beginPath(); c.arc(0, -1, 4, 0, TAU); c.fill(); },
  arms(c) { rrect(c, -22, -6, 30, 12, 6); body(c, '#8a949c'); rrect(c, 4, -9, 20, 18, 4); body(c, '#5a646c'); c.fillStyle = '#62d6ff'; c.fillRect(8, -2, 12, 4); },
  spine(c) { for (let i = 0; i < 5; i++) { rrect(c, -9 + (i % 2), -20 + i * 8.5, 18, 7, 3); body(c, '#9aa4ac'); } c.fillStyle = '#62d6ff'; c.fillRect(-1, -20, 2, 40); },
  eyes(c) { c.beginPath(); c.ellipse(0, 0, 22, 12, 0, 0, TAU); body(c, '#d8dcd8'); c.beginPath(); c.arc(0, 0, 8, 0, TAU); body(c, '#2a7fd0'); c.fillStyle = '#0a1a28'; c.beginPath(); c.arc(0, 0, 3.5, 0, TAU); c.fill(); c.strokeStyle = '#62d6ff'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 13, -0.9, 0.9); c.stroke(); },
  legs(c) { rrect(c, -6, -22, 12, 24, 5); body(c, '#8a949c'); rrect(c, -9, 0, 28, 12, 5); body(c, '#5a646c'); c.fillStyle = '#e0a93a'; c.fillRect(-6, -8, 12, 3); },
};

// Draw `id` of `kind` (weapon | item | strat | armor | helmet | cyber) centered in a w x h box.
export function drawGear(ctx, kind, id, w, h) {
  if (kind === 'strat' && STRATAGEMS[id]?.pack && !STRATAGEMS[id].weapon) { kind = 'backpack'; id = STRATAGEMS[id].pack; } // backpack calls show the pack
  if (kind === 'strat' && STRATAGEMS[id]?.weapon && !STRAT[id]) { kind = 'weapon'; id = STRATAGEMS[id].weapon; }

  ctx.save(); ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  if (kind === 'weapon') drawGunIcon(ctx, 0, 0, Math.min(w - 4, h * 3.2), GAME_WEAPON_ART[id] ?? 'rifle', 'side', h - 6);
  else if (kind === 'armor' || kind === 'helmet') {
    const size = kind === 'armor' ? Math.min(w, h) * 1.25 : Math.min(w, h) * 2;
    drawSoldier(ctx, 0, kind === 'helmet' ? 2 : 0, size, { cls: 'cadet', [kind]: id, backpack: 'none', unarmed: true, pose: 'idle', facing: -Math.PI / 2, t: 0 });
  } else {
    const draw = kind === 'backpack' && drawPackSide(ctx, id, 0.001) ? (c) => drawPackSide(c, id, 56) : { item: ITEM, strat: STRAT, cyber: CYBER, backpack: PACK }[kind]?.[id];
    const s = Math.min(w / 56, h / 44);
    ctx.scale(s, s); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (['stun', 'foam', 'mend', 'cluster', 'haze', 'decoy'].includes(id) || kind === 'backpack') { ctx.translate(0, 1); ctx.scale(0.8, 0.8); }
    if (draw) draw(ctx);
  }
  ctx.restore();
}
