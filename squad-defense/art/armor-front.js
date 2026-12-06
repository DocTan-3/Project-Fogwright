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
