// Front-view cards for armor sets (menu/reference art). Canvas 2D, same palette as soldier.js.
// Figure space: x = 0 is the centerline, y = 0 is the ground, the figure stands about 340 units tall.
import { ART_UTIL as U, ARMOR_LOOKS, HELMET_LOOKS } from './soldier.js';
const { ell, rr, poly, light, dark, alpha } = U;
const OUT = 'rgba(8,10,8,0.9)';

function shp(c, build, base, cx, r, lw = 2.6) {
  build();
  const g = c.createLinearGradient(cx - r, 0, cx + r, 0);
  g.addColorStop(0, light(base, 0.2)); g.addColorStop(0.45, base); g.addColorStop(1, dark(base, 0.45));
  c.fillStyle = g; c.fill();
  build(); c.lineJoin = 'round'; c.strokeStyle = OUT; c.lineWidth = lw; c.stroke();
}
function line(c, pts, col, w) { c.beginPath(); c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke(); }
function rivet(c, x, y, r = 2.4) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(x + 0.8, y + 0.8, r, 0, 7); c.fill(); c.fillStyle = '#a9b2ba'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(x - 0.7, y - 0.7, r * 0.35, 0, 7); c.fill(); }

// shared bare body: boots, legs, arms in fabric; the armor draws over it
function body(c, pal, o) {
  const { hip = 30, shoulder = 58, legW = 21, armW = 14, torsoW = 50 } = o;
  for (const s of [-1, 1]) {
    // boot
    shp(c, () => { c.beginPath(); c.moveTo(s * (hip - 2) - 15, -34); c.lineTo(s * (hip - 2) + 15, -34); c.lineTo(s * (hip + 3) + 19, -4); c.quadraticCurveTo(s * (hip + 3) + 20, 0, s * (hip + 3) + 14, 0); c.lineTo(s * (hip - 2) - 17, 0); c.quadraticCurveTo(s * (hip - 3) - 20, -2, s * (hip - 3) - 16, -10); c.closePath(); }, pal.boot, s * hip, 22);
    // leg
    shp(c, () => rr(c, s * hip - legW, -148, legW * 2, 118, 8), pal.fabric, s * hip, legW);
  }
  // torso base
  shp(c, () => { c.beginPath(); c.moveTo(-torsoW, -250); c.lineTo(torsoW, -250); c.lineTo(torsoW - 8, -140); c.lineTo(-torsoW + 8, -140); c.closePath(); }, pal.fabric, 0, torsoW);
  // arms: upper arm + forearm hanging, glove
  for (const s of [-1, 1]) {
    const ax = s * (shoulder + 4);
    shp(c, () => rr(c, ax - armW, -248, armW * 2, 82, 8), pal.fabric, ax, armW);
    shp(c, () => rr(c, ax - armW + 2, -172, armW * 2 - 4, 76, 8), light(pal.fabric, 0.04), ax, armW);
    shp(c, () => ell(c, ax, -88, armW - 1, 13), pal.glove, ax, armW);
  }
}

export const FRONT = {
  breacherPlate(c) {
    const AL = ARMOR_LOOKS.breacherPlate, pal = AL.pal, trim = AL.trim;
    body(c, pal, { shoulder: 60, torsoW: 52 });
    // cummerbund with pouches
    shp(c, () => rr(c, -50, -186, 100, 38, 5), '#46433f', 0, 50);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { shp(c, () => rr(c, s * (28 + i * 14) - 8, -182, 16, 28, 3), '#524e49', s * (28 + i * 14), 8, 2); }
    // chest plate, chamfered
    const plate = () => poly(c, [[-40, -248], [40, -248], [52, -226], [48, -196], [30, -168], [-30, -168], [-48, -196], [-52, -226]]);
    shp(c, plate, pal.armor, 0, 52);
    c.save(); plate(); c.clip();
    line(c, [[0, -248], [0, -168]], 'rgba(0,0,0,0.35)', 2.4); line(c, [[3, -248], [3, -168]], 'rgba(255,255,255,0.12)', 1.6);
    line(c, [[-52, -214], [0, -208], [52, -214]], 'rgba(0,0,0,0.3)', 2);
    c.fillStyle = trim; c.fillRect(-52, -240, 104, 10);
    c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(-52, -240, 104, 2.4);
    const sc = c.createRadialGradient(24, -200, 0, 24, -200, 26); sc.addColorStop(0, 'rgba(8,6,4,0.5)'); sc.addColorStop(1, 'rgba(8,6,4,0)'); c.fillStyle = sc; c.fillRect(0, -230, 52, 56);
    c.restore();
    for (const p of [[-34, -222], [34, -222], [-26, -184], [26, -184]]) rivet(c, ...p);
    // shoulder caps, two lames each
    for (const s of [-1, 1]) {
      const x = s * 62;
      shp(c, () => poly(c, [[x - s * 26, -262], [x + s * 22, -256], [x + s * 30, -216], [x - s * 10, -212]]), dark(pal.armor, 0.06), x, 30);
      c.fillStyle = trim; c.save(); poly(c, [[x - s * 26, -262], [x + s * 22, -256], [x + s * 30, -216], [x - s * 10, -212]]); c.clip(); c.fillRect(x - 40, -226, 80, 9); c.restore();
      shp(c, () => poly(c, [[x - s * 22, -264], [x + s * 16, -260], [x + s * 22, -236], [x - s * 8, -232]]), pal.armor, x, 24);
      rivet(c, x - s * 6, -250, 2.2);
      // knee pad
    }
    for (const s of [-1, 1]) shp(c, () => rr(c, s * 30 - 17, -92, 34, 30, 8), pal.armor, s * 30, 17);
    // gorget at the neck
    shp(c, () => { c.beginPath(); c.moveTo(-34, -266); c.quadraticCurveTo(0, -246, 34, -266); c.lineTo(28, -250); c.quadraticCurveTo(0, -234, -28, -250); c.closePath(); }, dark(pal.armor, 0.08), 0, 34);
  },
  juggernaut(c) {
    const AL = ARMOR_LOOKS.juggernaut, pal = AL.pal, trim = AL.trim;
    body(c, pal, { hip: 34, shoulder: 74, legW: 26, armW: 18, torsoW: 62 });
    // abdomen lames
    for (let i = 0; i < 4; i++) shp(c, () => rr(c, -56 + i * 3, -180 + i * 12, 112 - i * 6, 16, 5), dark(pal.armor, 0.02 + i * 0.05), 0, 56, 2.2);
    // thigh plates and knee armor
    for (const s of [-1, 1]) {
      shp(c, () => rr(c, s * 34 - 25, -150, 50, 50, 9), pal.armor, s * 34, 25);
      shp(c, () => { c.beginPath(); c.moveTo(s * 34 - 24, -100); c.lineTo(s * 34 + 24, -100); c.lineTo(s * 34 + 20, -62); c.lineTo(s * 34 - 20, -62); c.closePath(); }, dark(pal.armor, 0.1), s * 34, 24);
      c.fillStyle = trim; c.fillRect(s * 34 - 24, -110, 48, 7);
      rivet(c, s * 34 - 12, -128); rivet(c, s * 34 + 12, -128);
    }
    // chest slab
    const slab = () => poly(c, [[-56, -252], [56, -252], [68, -224], [64, -182], [-64, -182], [-68, -224]]);
    shp(c, slab, pal.armor, 0, 68);
    c.save(); slab(); c.clip();
    for (const y of [-226, -204]) line(c, [[-70, y], [70, y]], 'rgba(0,0,0,0.3)', 2.2);
    line(c, [[0, -252], [0, -182]], 'rgba(0,0,0,0.32)', 2.4);
    c.fillStyle = trim; c.fillRect(-70, -246, 140, 10); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(-70, -246, 140, 2.4);
    c.restore();
    for (const p of [[-44, -216], [44, -216], [-44, -192], [44, -192]]) rivet(c, ...p);
    // upper-arm shells and vambraces
    for (const s of [-1, 1]) {
      const ax = s * 78;
      shp(c, () => rr(c, ax - 22, -230, 44, 64, 12), pal.armor, ax, 22);
      c.save(); rr(c, ax - 22, -230, 44, 64, 12); c.clip(); c.fillStyle = trim; c.fillRect(ax - 24, -176, 48, 8); c.restore();
      shp(c, () => rr(c, ax - 19, -158, 38, 62, 10), dark(pal.armor, 0.06), ax, 19);
      c.save(); rr(c, ax - 19, -158, 38, 62, 10); c.clip(); c.fillStyle = trim; c.fillRect(ax - 22, -156, 44, 7); c.restore();
      // shoulder dome
      shp(c, () => { c.beginPath(); c.ellipse(s * 86, -250, 40, 34, 0, 0, 7); }, pal.armor, s * 86, 40);
      c.save(); c.beginPath(); c.ellipse(s * 86, -250, 40, 34, 0, 0, 7); c.clip(); c.fillStyle = trim; c.fillRect(s * 86 - 42, -232, 84, 9);
      for (const dy of [-12, 0, 12]) line(c, [[s * 86 - 42, -250 + dy], [s * 86 + 42, -250 + dy]], 'rgba(0,0,0,0.25)', 1.6); c.restore();
      rivet(c, s * 86 - 14, -262); rivet(c, s * 86 + 14, -262);
    }
    // collar
    shp(c, () => { c.beginPath(); c.moveTo(-50, -270); c.quadraticCurveTo(0, -300, 50, -270); c.lineTo(44, -246); c.quadraticCurveTo(0, -222, -44, -246); c.closePath(); }, dark(pal.armor, 0.04), 0, 50);
    line(c, [[-44, -260], [0, -252], [44, -260]], alpha(trim, 0.95), 4);
  },
};

export const FRONT_HELMET = {
  bulwarkHelm(c, y = -284) {
    const H = HELMET_LOOKS.bulwarkHelm, col = H.color;
    c.save(); c.translate(0, y);
    // neck guard flares behind the jaw
    shp(c, () => { c.beginPath(); c.moveTo(-28, 14); c.lineTo(-40, 34); c.quadraticCurveTo(0, 40, 40, 34); c.lineTo(28, 14); c.closePath(); }, dark(col, 0.32), 0, 38);
    for (const x of [-18, -6, 6, 18]) line(c, [[x, 22], [x * 1.15, 36]], 'rgba(0,0,0,0.3)', 1.6);
    // face (dark under visor)
    shp(c, () => ell(c, 0, 10, 20, 26), '#2a2623', 0, 20);
    // dome
    const dome = () => { c.beginPath(); c.moveTo(-36, 10); c.bezierCurveTo(-40, -36, -22, -50, 0, -50); c.bezierCurveTo(22, -50, 40, -36, 36, 10); c.lineTo(34, 18); c.lineTo(-34, 18); c.closePath(); };
    shp(c, dome, col, 0, 40);
    c.save(); dome(); c.clip();
    c.fillStyle = '#a23a30'; c.fillRect(-4, -52, 8, 40); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(-4, -52, 2, 40);
    for (const d of [[-17, -24, 7], [14, -34, 5]]) { const g = c.createRadialGradient(d[0], d[1], 0, d[0], d[1], d[2] * 1.6); g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(d[0], d[1], d[2] * 1.6, 0, 7); c.fill(); }
    c.restore();
    // thick brow ridge
    shp(c, () => { c.beginPath(); c.moveTo(-38, 0); c.quadraticCurveTo(0, -10, 38, 0); c.lineTo(38, 12); c.quadraticCurveTo(0, 2, -38, 12); c.closePath(); }, dark(col, 0.2), 0, 38);
    // visor slit
    c.beginPath(); c.moveTo(-30, 16); c.quadraticCurveTo(0, 10, 30, 16); c.lineTo(28, 24); c.quadraticCurveTo(0, 19, -28, 24); c.closePath();
    c.fillStyle = '#e8a73a'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    const gl = c.createRadialGradient(0, 20, 0, 0, 20, 46); gl.addColorStop(0, 'rgba(232,167,58,0.35)'); gl.addColorStop(1, 'rgba(232,167,58,0)'); c.fillStyle = gl; c.fillRect(-50, -20, 100, 80);
    c.restore();
  },
  juggernautVisor(c, y = -290) {
    const H = HELMET_LOOKS.juggernautVisor, col = H.color;
    c.save(); c.translate(0, y);
    shp(c, () => { c.beginPath(); c.moveTo(-36, 14); c.lineTo(-50, 38); c.quadraticCurveTo(0, 46, 50, 38); c.lineTo(36, 14); c.closePath(); }, dark(col, 0.32), 0, 48);
    const dome = () => { c.beginPath(); c.moveTo(-44, 22); c.bezierCurveTo(-50, -34, -26, -54, 0, -54); c.bezierCurveTo(26, -54, 50, -34, 44, 22); c.closePath(); };
    shp(c, dome, col, 0, 48);
    c.save(); dome(); c.clip();
    c.fillStyle = dark(col, 0.22); c.fillRect(-12, -56, 24, 50); c.fillStyle = '#a8392e'; c.fillRect(-5, -56, 10, 50); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(-5, -56, 2, 50);
    for (const x of [-26, 26]) line(c, [[x, -52], [x * 1.15, 10]], 'rgba(0,0,0,0.35)', 2);
    line(c, [[-46, -8], [46, -8]], 'rgba(0,0,0,0.3)', 2);
    c.restore();
    // cheek plates
    for (const s of [-1, 1]) shp(c, () => rr(c, s * 38 - 9, 4, 18, 36, 6), dark(col, 0.16), s * 38, 9);
    // blast visor frame + slit
    shp(c, () => rr(c, -42, 4, 84, 32, 10), dark(col, 0.1), 0, 42);
    c.beginPath(); c.moveTo(-34, 11); c.lineTo(34, 11); c.lineTo(30, 27); c.lineTo(-30, 27); c.closePath(); c.fillStyle = '#e8a73a'; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    c.save(); c.clip(); c.fillStyle = 'rgba(120,60,0,0.4)'; c.fillRect(-40, 11, 80, 6); c.restore();
    for (const s of [-1, 1]) rivet(c, s * 38, 8, 2.2);
    const gl = c.createRadialGradient(0, 20, 0, 0, 20, 54); gl.addColorStop(0, 'rgba(232,167,58,0.35)'); gl.addColorStop(1, 'rgba(232,167,58,0)'); c.fillStyle = gl; c.fillRect(-60, -20, 120, 90);
    c.restore();
  },
};

// ---- front cards for the remaining divisions --------------------------------
const hz = (c, x, y, w, h) => { c.save(); rr(c, x, y, w, h, 1); c.clip(); c.fillStyle = '#e2b52e'; c.fillRect(x, y, w, h); c.fillStyle = '#16161a'; for (let i = -4; i < w / 10 + 4; i++) { c.save(); c.translate(x + i * 14, y); c.rotate(0.6); c.fillRect(0, -h, 6, h * 3); c.restore(); } c.restore(); };
const band = (c, build, x, y, w, h, col) => { c.save(); build(); c.clip(); c.fillStyle = col; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(x, y, w, 2); c.restore(); };
const rolls = (c, build, x0, x1, ys) => { c.save(); build(); c.clip(); for (const y of ys) line(c, [[x0, y], [x1, y]], 'rgba(0,0,0,0.3)', 2.2); c.restore(); };
const facePanel = (c, pal) => { /* neck stub */ shp(c, () => rr(c, -14, -278, 28, 30, 6), '#6f5a48', 0, 14); };
const shoulderPad = (c, s, x, y, w, h, col, trim, hazardEdge) => { const b = () => rr(c, x - w / 2, y - h / 2, w, h, 10); shp(c, b, col, x, w / 2); c.save(); b(); c.clip(); if (hazardEdge) hz(c, x - w / 2, y + h / 2 - 12, w, 10); else { c.fillStyle = trim; c.fillRect(x - w / 2, y + h / 2 - 11, w, 9); } c.restore(); rivet(c, x - w * 0.22, y - 6, 2.2); rivet(c, x + w * 0.22, y - 6, 2.2); };
const cross = (c, x, y, r, col) => { c.fillStyle = col; c.fillRect(x - r, y - r / 3, r * 2, r * 2 / 3); c.fillRect(x - r / 3, y - r, r * 2 / 3, r * 2); };

Object.assign(FRONT, {
  fortifier(c) {
    const AL = ARMOR_LOOKS.fortifier, pal = AL.pal, trim = AL.trim; body(c, pal, { shoulder: 62, torsoW: 52 });
    shp(c, () => rr(c, -50, -184, 100, 36, 5), '#4d513c', 0, 50);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) shp(c, () => rr(c, s * (26 + i * 15) - 8, -180, 16, 26, 3), '#5a5b40', s * (26 + i * 15), 8, 2);
    const plate = () => rr(c, -48, -250, 96, 82, 14); shp(c, plate, pal.armor, 0, 48);
    hz(c, -48, -214, 96, 12); c.save(); plate(); c.clip(); line(c, [[0, -250], [0, -168]], 'rgba(0,0,0,0.3)', 2.2); c.restore();
    for (const p of [[-34, -234], [34, -234], [-34, -182], [34, -182]]) rivet(c, ...p);
    line(c, [[18, -238], [34, -240]], '#c9cdd1', 3); line(c, [[18, -228], [32, -229]], '#e05a2a', 4);
    for (const s of [-1, 1]) { shoulderPad(c, s, s * 68, -240, 50, 36, pal.armor, trim, true); shp(c, () => rr(c, s * 30 - 17, -92, 34, 30, 8), pal.armor, s * 30, 17); }
  },
  forge(c) {
    const AL = ARMOR_LOOKS.forge, pal = AL.pal, trim = AL.trim; body(c, pal, { hip: 34, shoulder: 72, legW: 25, armW: 17, torsoW: 60 });
    for (let i = 0; i < 3; i++) shp(c, () => rr(c, -56 + i * 3, -184 + i * 12, 112 - i * 6, 16, 4), dark(pal.armor, 0.02 + i * 0.05), 0, 56, 2.2);
    for (const s of [-1, 1]) { shp(c, () => rr(c, s * 34 - 24, -150, 48, 56, 5), pal.armor, s * 34, 24); band(c, () => rr(c, s * 34 - 24, -150, 48, 56, 5), s * 34 - 24, -104, 48, 8, trim); rivet(c, s * 34, -128); }
    const slab = () => rr(c, -58, -254, 116, 74, 7); shp(c, slab, pal.armor, 0, 58);
    c.save(); slab(); c.clip(); line(c, [[-58, -254], [58, -180]], 'rgba(0,0,0,0.35)', 5); line(c, [[58, -254], [-58, -180]], 'rgba(0,0,0,0.35)', 5); c.fillStyle = trim; c.fillRect(-58, -184, 116, 8); c.restore();
    shp(c, () => rr(c, -16, -230, 32, 24, 4), '#272a2e', 0, 16); c.fillStyle = trim; c.fillRect(-10, -219, 20, 4);
    for (const s of [-1, 1]) {
      const ax = s * 76; for (let i = 1; i >= 0; i--) shoulderPad(c, s, s * (86 - i * 4), -252 + i * 14, 60 - i * 8, 40 - i * 6, i ? dark(pal.armor, 0.08) : pal.armor, trim, false);
      shp(c, () => rr(c, ax - 20, -214, 40, 62, 6), pal.armor, ax, 20); band(c, () => rr(c, ax - 20, -214, 40, 62, 6), ax - 20, -160, 40, 8, trim);
      shp(c, () => rr(c, ax - 18, -148, 36, 58, 6), dark(pal.armor, 0.06), ax, 18); band(c, () => rr(c, ax - 18, -148, 36, 58, 6), ax - 18, -98, 36, 7, trim);
    }
  },
  medicVest(c) {
    const AL = ARMOR_LOOKS.medicVest, pal = AL.pal, trim = AL.trim; body(c, pal, { shoulder: 54, torsoW: 46, armW: 12, legW: 19, hip: 27 });
    const vest = () => poly(c, [[-38, -248], [38, -248], [42, -214], [34, -170], [-34, -170], [-42, -214]]); shp(c, vest, pal.armor, 0, 42);
    c.fillStyle = trim; for (const s of [-1, 1]) c.fillRect(s * 38 - 3, -246, 6, 76);
    line(c, [[0, -248], [0, -170]], 'rgba(0,0,0,0.25)', 2);
    shp(c, () => rr(c, 8, -230, 24, 22, 3), '#eceee9', 20, 12); cross(c, 20, -219, 7, trim);
    shp(c, () => rr(c, -34, -196, 24, 20, 4), '#dfe2da', -22, 12); cross(c, -22, -186, 5, trim);
    for (const s of [-1, 1]) { shp(c, () => rr(c, s * 54 - 17, -262, 34, 28, 13), pal.armor, s * 54, 17); cross(c, s * 54, -248, 6, trim); shp(c, () => rr(c, s * 27 - 15, -94, 30, 28, 8), pal.armor, s * 27, 15); }
  },
  surgeon(c) {
    const AL = ARMOR_LOOKS.surgeon, pal = AL.pal, trim = AL.trim; body(c, pal, { shoulder: 58, torsoW: 50 });
    // long coat skirt over the thighs
    const skirt = () => poly(c, [[-48, -168], [48, -168], [58, -92], [-58, -92]]); shp(c, skirt, pal.armor, 0, 58); line(c, [[0, -168], [0, -92]], 'rgba(0,0,0,0.2)', 2);
    const coat = () => rr(c, -48, -252, 96, 90, 14); shp(c, coat, pal.armor, 0, 48);
    c.save(); coat(); c.clip(); c.fillStyle = trim; c.beginPath(); c.moveTo(-48, -252); c.lineTo(0, -192); c.lineTo(-14, -192); c.lineTo(-48, -234); c.closePath(); c.fill(); c.beginPath(); c.moveTo(48, -252); c.lineTo(0, -192); c.lineTo(14, -192); c.lineTo(48, -234); c.closePath(); c.fill(); c.restore();
    shp(c, () => rr(c, -50, -190, 100, 16, 4), '#c9cfc6', 0, 50); for (const s of [-1, 1]) shp(c, () => rr(c, s * 30 - 10, -184, 20, 28, 4), '#d9ddd5', s * 30, 10, 2);
    for (const s of [-1, 1]) { shp(c, () => rr(c, s * 58 - 20, -262, 40, 30, 14), pal.armor, s * 58, 20); c.save(); rr(c, s * 58 - 20, -262, 40, 30, 14); c.clip(); c.fillStyle = trim; c.fillRect(s * 58 - 22, -238, 44, 4); c.restore(); }
    shp(c, () => { c.beginPath(); c.moveTo(-34, -268); c.lineTo(-26, -250); c.lineTo(26, -250); c.lineTo(34, -268); c.lineTo(20, -258); c.lineTo(-20, -258); c.closePath(); }, '#f2f4ef', 0, 34);
  },
  blastPlate(c) {
    const AL = ARMOR_LOOKS.blastPlate, pal = AL.pal, trim = AL.trim; body(c, pal, { shoulder: 60, torsoW: 52 });
    for (let i = 0; i < 6; i++) shp(c, () => rr(c, -50 + i * 17, -170, 16, 34, 3), dark(pal.armor, 0.1), -42 + i * 17, 8, 2.2);
    const shield = () => poly(c, [[-44, -252], [44, -252], [54, -222], [50, -184], [30, -168], [-30, -168], [-50, -184], [-54, -222]]); shp(c, shield, pal.armor, 0, 54);
    c.save(); shield(); c.clip(); c.fillStyle = trim; c.beginPath(); c.moveTo(-54, -252); c.lineTo(-14, -252); c.lineTo(-54, -212); c.closePath(); c.fill(); c.beginPath(); c.moveTo(54, -252); c.lineTo(14, -252); c.lineTo(54, -212); c.closePath(); c.fill(); line(c, [[0, -252], [0, -168]], 'rgba(0,0,0,0.3)', 2.4); line(c, [[-54, -206], [54, -206]], 'rgba(0,0,0,0.25)', 2.2); c.restore();
    for (const p of [[-30, -226], [30, -226], [-24, -186], [24, -186]]) rivet(c, ...p);
    for (const s of [-1, 1]) { for (let i = 1; i >= 0; i--) shp(c, () => poly(c, [[s * 62 - s * 24, -262 + i * 6], [s * 62 + s * 22, -256 + i * 8], [s * 62 + s * 30, -214 + i * 14], [s * 62 - s * 10, -210 + i * 14]]), i ? dark(pal.armor, 0.1) : pal.armor, s * 62, 28); shp(c, () => rr(c, s * 30 - 17, -92, 34, 30, 8), pal.armor, s * 30, 17); }
  },
  ordnance(c) {
    const AL = ARMOR_LOOKS.ordnance, pal = AL.pal, trim = AL.trim; body(c, pal, { hip: 34, shoulder: 74, legW: 27, armW: 19, torsoW: 62 });
    for (const s of [-1, 1]) { const b = () => rr(c, s * 34 - 26, -152, 52, 92, 16); shp(c, b, pal.armor, s * 34, 26); rolls(c, b, s * 34 - 26, s * 34 + 26, [-128, -106, -84]); band(c, b, s * 34 - 26, -118, 52, 7, trim); }
    const slab = () => rr(c, -62, -254, 124, 90, 20); shp(c, slab, pal.armor, 0, 62); rolls(c, slab, -62, 62, [-232, -210, -188]);
    c.save(); slab(); c.clip(); for (const s of [-1, 1]) { c.fillStyle = trim; c.fillRect(s * 34 - 5, -254, 10, 90); } c.restore();
    for (const s of [-1, 1]) {
      const ax = s * 80; const ab = () => rr(c, ax - 24, -230, 48, 70, 18); shp(c, ab, pal.armor, ax, 24); rolls(c, ab, ax - 24, ax + 24, [-210, -190, -170]);
      const fb = () => rr(c, ax - 20, -158, 40, 66, 14); shp(c, fb, dark(pal.armor, 0.06), ax, 20); rolls(c, fb, ax - 20, ax + 20, [-138, -118]); band(c, fb, ax - 20, -104, 40, 7, trim);
      const sb = () => c.ellipse(s * 88, -252, 42, 34, 0, 0, 7); shp(c, () => { c.beginPath(); sb(); }, pal.armor, s * 88, 42); rolls(c, () => { c.beginPath(); sb(); }, s * 88 - 44, s * 88 + 44, [-264, -250, -236]); band(c, () => { c.beginPath(); sb(); }, s * 88 - 44, -232, 88, 8, trim);
    }
    shp(c, () => { c.beginPath(); c.moveTo(-54, -272); c.quadraticCurveTo(0, -304, 54, -272); c.lineTo(48, -246); c.quadraticCurveTo(0, -222, -48, -246); c.closePath(); }, dark(pal.armor, 0.04), 0, 54);
  },
  ghillie(c) {
    const AL = ARMOR_LOOKS.ghillie, pal = AL.pal; body(c, pal, { shoulder: 54, torsoW: 46, armW: 13, legW: 20, hip: 28 });
    const cols = ['#4d5a34', '#6b6a3a', '#7a5f3a', '#3e4a2d', '#5d6b3c', '#85703f']; let seed = 9; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const fringe = (x0, y0, w, h, n, len) => { for (let i = 0; i < n; i++) { const x = x0 + r() * w, y = y0 + r() * h, L = len * (0.6 + r() * 0.9), sw = (r() - 0.5) * 8; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + sw, y + L * 0.5, x + sw * 1.6, y + L); c.strokeStyle = 'rgba(8,10,8,0.85)'; c.lineWidth = 7; c.lineCap = 'round'; c.stroke(); c.strokeStyle = cols[(r() * 6) | 0]; c.lineWidth = 4.6; c.stroke(); } };
    shp(c, () => rr(c, -44, -250, 88, 120, 18), '#4f5a36', 0, 44);
    fringe(-44, -250, 88, 110, 90, 34);
    for (const s of [-1, 1]) { fringe(s * 54 - 26, -262, 52, 40, 40, 30); fringe(s * 56 - 14, -220, 28, 70, 30, 30); fringe(s * 28 - 14, -150, 28, 30, 18, 28); }
  },
  skyrunner(c) {
    const AL = ARMOR_LOOKS.skyrunner, pal = AL.pal, trim = AL.trim; body(c, pal, { shoulder: 54, torsoW: 46, armW: 13, legW: 20, hip: 28 });
    for (const s of [-1, 1]) { const b = () => rr(c, s * 28 - 18, -150, 36, 90, 12); shp(c, b, pal.armor, s * 28, 18); rolls(c, b, s * 28 - 18, s * 28 + 18, [-128, -106, -84]); }
    const suit = () => rr(c, -46, -250, 92, 104, 20); shp(c, suit, pal.armor, 0, 46);
    c.save(); suit(); c.clip(); for (const x of [-26, 0, 26]) line(c, [[x, -250], [x, -146]], 'rgba(60,90,120,0.35)', 2.2);
    c.fillStyle = '#fff'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 4, -204); c.quadraticCurveTo(s * 26, -222, s * 38, -192); c.quadraticCurveTo(s * 22, -204, s * 4, -196); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.5; c.stroke(); }
    c.fillStyle = trim; c.beginPath(); c.arc(0, -200, 5, 0, 7); c.fill(); c.restore();
    shp(c, () => rr(c, -46, -158, 92, 16, 6), '#b9cfe2', 0, 46);
    for (const s of [-1, 1]) { const b = () => rr(c, s * 56 - 20, -266, 40, 32, 14); shp(c, b, pal.armor, s * 56, 20); band(c, b, s * 56 - (s < 0 ? 22 : 0), -266, 22, 32, trim); }
  },
});

const hfShell = (c, col, top, w) => { const d = () => { c.beginPath(); c.moveTo(-w, 18); c.bezierCurveTo(-w - 4, -34, -w * 0.5, top, 0, top); c.bezierCurveTo(w * 0.5, top, w + 4, -34, w, 18); c.closePath(); }; shp(c, d, col, 0, w); return d; };
const slit = (c, y, w, col) => { c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.lineTo(w - 4, y + 15); c.lineTo(-w + 4, y + 15); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke(); };
const head = (c) => shp(c, () => ell(c, 0, 12, 20, 26), '#6f5a48', 0, 20);
Object.assign(FRONT_HELMET, {
  hardhatMk(c, y = -286) {
    const col = HELMET_LOOKS.hardhatMk.color; c.save(); c.translate(0, y);
    shp(c, () => { c.beginPath(); c.moveTo(-30, 12); c.lineTo(-38, 38); c.lineTo(38, 38); c.lineTo(30, 12); c.closePath(); }, dark(col, 0.3), 0, 38); head(c);
    const d = hfShell(c, col, -52, 38); c.save(); d(); c.clip(); for (const x of [-14, 14]) line(c, [[x, -52], [x * 1.1, 16]], 'rgba(0,0,0,0.18)', 2); c.fillStyle = dark(col, 0.14); c.fillRect(-7, -54, 14, 70); c.fillStyle = '#16171a'; c.fillRect(-36, -4, 10, 16); c.fillRect(26, -4, 10, 16); c.restore();
    shp(c, () => { c.beginPath(); c.moveTo(-40, 8); c.quadraticCurveTo(0, 22, 40, 8); c.lineTo(40, 18); c.quadraticCurveTo(0, 32, -40, 18); c.closePath(); }, dark(col, 0.1), 0, 40);
    shp(c, () => rr(c, -9, -34, 18, 16, 4), '#222528', 0, 9); c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(0, -26, 4, 0, 7); c.fill(); c.restore();
  },
  forgeCowl(c, y = -292) {
    const col = HELMET_LOOKS.forgeCowl.color; c.save(); c.translate(0, y);
    shp(c, () => { c.beginPath(); c.moveTo(-36, 14); c.lineTo(-52, 40); c.quadraticCurveTo(0, 48, 52, 40); c.lineTo(36, 14); c.closePath(); }, dark(col, 0.2), 0, 50); for (const x of [-30, -15, 0, 15, 30]) line(c, [[x, 24], [x * 1.1, 38]], 'rgba(0,0,0,0.5)', 2);
    const d = hfShell(c, col, -54, 42); c.save(); d(); c.clip(); c.fillStyle = '#d9a21f'; c.fillRect(-30, -56, 7, 80); c.fillRect(23, -56, 7, 80); c.restore();
    shp(c, () => rr(c, -38, 0, 76, 38, 8), '#202327', 0, 38); slit(c, 6, 32, '#e8a73a'); c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(-24, 8, 12, 4);
    for (const s of [-1, 1]) shp(c, () => rr(c, s * 38 - 5, -4, 10, 14, 3), '#d9a21f', s * 38, 5, 2);
    c.restore();
  },
  triageCap(c, y = -282) {
    const col = HELMET_LOOKS.triageCap.color; c.save(); c.translate(0, y); head(c);
    for (const s of [-1, 1]) shp(c, () => ell(c, s * 34, 14, 7, 14), dark(col, 0.18), s * 34, 7, 2);
    const d = hfShell(c, col, -44, 34); c.save(); d(); c.clip(); cross(c, 0, -22, 10, '#3fbf6a'); c.restore();
    shp(c, () => { c.beginPath(); c.moveTo(-34, 6); c.quadraticCurveTo(0, 16, 34, 6); c.lineTo(34, 14); c.quadraticCurveTo(0, 24, -34, 14); c.closePath(); }, dark(col, 0.14), 0, 34); c.restore();
  },
  surgeonHelm(c, y = -284) {
    const col = HELMET_LOOKS.surgeonHelm.color; c.save(); c.translate(0, y);
    shp(c, () => { c.beginPath(); c.moveTo(-28, 14); c.lineTo(-34, 34); c.lineTo(34, 34); c.lineTo(28, 14); c.closePath(); }, dark(col, 0.2), 0, 34); head(c);
    const d = hfShell(c, col, -50, 38); c.save(); d(); c.clip(); cross(c, 0, -28, 11, '#c93a3a'); c.restore();
    c.beginPath(); c.moveTo(-32, 2); c.quadraticCurveTo(0, -6, 32, 2); c.lineTo(30, 26); c.quadraticCurveTo(0, 32, -30, 26); c.closePath(); const g = c.createLinearGradient(-30, 0, 30, 0); g.addColorStop(0, '#2a6a52'); g.addColorStop(0.5, '#4aa97a'); g.addColorStop(1, '#245a45'); c.fillStyle = g; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2.4; c.stroke(); c.restore();
  },
  blastCap(c, y = -284) {
    const col = HELMET_LOOKS.blastCap.color; c.save(); c.translate(0, y);
    shp(c, () => { c.beginPath(); c.moveTo(-32, 12); c.lineTo(-44, 40); c.lineTo(44, 40); c.lineTo(32, 12); c.closePath(); }, dark(col, 0.28), 0, 44); for (const x of [-30, -10, 10, 30]) line(c, [[x, 22], [x * 1.1, 40]], 'rgba(0,0,0,0.3)', 2);
    head(c); const d = hfShell(c, col, -50, 38); c.save(); d(); c.clip(); c.fillStyle = '#e0782a'; c.fillRect(-14, -52, 6, 60); c.fillRect(8, -52, 6, 60); c.restore();
    for (const s of [-1, 1]) { shp(c, () => ell(c, s * 14, -8, 12, 10), '#17191c', s * 14, 10, 2); c.fillStyle = 'rgba(150,190,210,0.55)'; c.beginPath(); c.ellipse(s * 14 + 3, -11, 3, 4, 0.4, 0, 7); c.fill(); }
    line(c, [[-38, -8], [38, -8]], '#17191c', 3); c.restore();
  },
  ordnanceHelm(c, y = -292) {
    const col = HELMET_LOOKS.ordnanceHelm.color; c.save(); c.translate(0, y);
    shp(c, () => { c.beginPath(); c.moveTo(-38, 14); c.lineTo(-52, 42); c.quadraticCurveTo(0, 52, 52, 42); c.lineTo(38, 14); c.closePath(); }, dark(col, 0.3), 0, 52);
    const d = hfShell(c, col, -54, 44); c.save(); d(); c.clip(); c.fillStyle = '#e0782a'; c.fillRect(-18, -56, 7, 80); c.fillRect(11, -56, 7, 80); c.restore();
    shp(c, () => rr(c, -42, -8, 84, 52, 16), dark(col, 0.18), 0, 42);
    c.beginPath(); rr(c, -34, -2, 68, 38, 12); const g = c.createLinearGradient(-34, 0, 34, 36); g.addColorStop(0, '#0a0d10'); g.addColorStop(0.5, '#1f3340'); g.addColorStop(1, '#0a0d10'); c.fillStyle = g; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2; c.stroke();
    c.fillStyle = 'rgba(200,235,255,0.5)'; c.beginPath(); c.ellipse(-16, 8, 5, 10, 0.5, 0, 7); c.fill(); c.restore();
  },
  spotterHood(c, y = -284) {
    const col = HELMET_LOOKS.spotterHood.color; c.save(); c.translate(0, y);
    const cols = ['#4d5a34', '#6b6a3a', '#7a5f3a', '#3e4a2d', '#5d6b3c', '#85703f']; let seed = 4; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    shp(c, () => { c.beginPath(); c.moveTo(-34, 16); c.lineTo(-44, 42); c.lineTo(44, 42); c.lineTo(34, 16); c.closePath(); }, dark(col, 0.25), 0, 44);
    shp(c, () => ell(c, 0, 14, 17, 22), '#6f5a48', 0, 17);
    const d = hfShell(c, col, -50, 38); c.save(); d(); c.clip(); for (const p of [[-14, -22, '#7a5f3a'], [12, -8, '#3e4a2d'], [-6, -40, '#6b6a3a']]) { c.fillStyle = p[2]; rr(c, p[0] - 9, p[1] - 7, 18, 14, 3); c.fill(); c.strokeStyle = OUT; c.lineWidth = 1.4; c.stroke(); } c.restore();
    for (let i = 0; i < 34; i++) { const a = r() * 6.28, x = Math.cos(a) * 36, yy = -8 + Math.sin(a) * 34 + 20, L = 10 + r() * 12; c.beginPath(); c.moveTo(x, yy); c.quadraticCurveTo(x + (r() - 0.5) * 8, yy + L * 0.5, x + (r() - 0.5) * 10, yy + L); c.strokeStyle = 'rgba(8,10,8,0.85)'; c.lineWidth = 5; c.lineCap = 'round'; c.stroke(); c.strokeStyle = cols[(r() * 6) | 0]; c.lineWidth = 3.2; c.stroke(); }
    shp(c, () => { c.beginPath(); c.moveTo(-38, 4); c.quadraticCurveTo(0, 12, 38, 4); c.lineTo(38, 12); c.quadraticCurveTo(0, 20, -38, 12); c.closePath(); }, dark(col, 0.12), 0, 38);
    shp(c, () => rr(c, 20, 2, 14, 12, 3), '#2a2d30', 27, 7, 2); c.fillStyle = '#d6c58a'; c.beginPath(); c.arc(27, 8, 4, 0, 7); c.fill(); c.restore();
  },
  skyrunnerVisor(c, y = -286) {
    const col = HELMET_LOOKS.skyrunnerVisor.color; c.save(); c.translate(0, y);
    shp(c, () => { c.beginPath(); c.moveTo(-30, 14); c.lineTo(-36, 36); c.lineTo(36, 36); c.lineTo(30, 14); c.closePath(); }, '#f2f6fa', 0, 36);
    const d = hfShell(c, col, -50, 38); c.save(); d(); c.clip(); c.fillStyle = '#fff'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 3, -30); c.quadraticCurveTo(s * 18, -42, s * 28, -22); c.quadraticCurveTo(s * 14, -30, s * 3, -24); c.fill(); } c.fillStyle = '#e8862e'; c.beginPath(); c.arc(0, -28, 4, 0, 7); c.fill(); c.restore();
    c.beginPath(); c.ellipse(0, 8, 32, 26, 0, 0, 7); const g = c.createLinearGradient(-30, -10, 30, 30); g.addColorStop(0, '#13283a'); g.addColorStop(0.5, '#3a6a92'); g.addColorStop(1, '#10222f'); c.fillStyle = g; c.fill(); c.strokeStyle = OUT; c.lineWidth = 2.6; c.stroke();
    c.fillStyle = 'rgba(230,248,255,0.6)'; c.beginPath(); c.ellipse(-14, -4, 4, 10, 0.5, 0, 7); c.fill(); c.restore();
  },
});
