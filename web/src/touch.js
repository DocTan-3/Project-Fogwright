// Phone and tablet controls, Albion style (design.md "Direction change"):
// left joystick moves; tap an enemy to target; Attack button auto-attacks;
// six skill buttons arced round Attack, drag to aim with the ground indicator, release to cast
// (a quick tap fires at the target or straight ahead); Dodge and Block buttons beside Attack;
// a page switcher for the second page of six (stub in this test).
import * as THREE from 'three';
import { CAM } from './camera.js';

export function makeTouch({ combat, player, setMove, skills }) {
  document.body.classList.add('touch');
  const ui = document.createElement('div'); ui.id = 'touchui';
  ui.innerHTML = `<div id="stick"><i></i></div>
    <div id="tbtns">
      <button class="atk" data-a="atk">Attack</button>
      <button class="def dodge" data-a="f">Dodge</button>
      <button class="def block" data-a="d">Block</button>
      ${['q', 'w', 'e', 'r', '1', '2'].map((k, i) => `<button class="sk s${i}" data-k="${k}"><b>${skills[k].icon}</b><em></em></button>`).join('')}
      <button class="page" data-a="page">1/2</button>
    </div>`;
  document.body.appendChild(ui);
  const fwdW = new THREE.Vector3(Math.sin(CAM.yaw) * -1, 0, -Math.cos(CAM.yaw));
  const rightW = new THREE.Vector3(Math.cos(CAM.yaw), 0, -Math.sin(CAM.yaw));
  const toWorld = (dx, dy) => rightW.clone().multiplyScalar(dx).addScaledVector(fwdW, -dy);

  // Joystick.
  const stick = ui.querySelector('#stick'), knob = stick.querySelector('i');
  let sid = null, sc = null;
  stick.addEventListener('pointerdown', (e) => { sid = e.pointerId; const r = stick.getBoundingClientRect(); sc = [r.left + r.width / 2, r.top + r.height / 2]; stick.setPointerCapture(sid); move(e); });
  const move = (e) => {
    if (e.pointerId !== sid) return;
    let dx = e.clientX - sc[0], dy = e.clientY - sc[1]; const L = Math.hypot(dx, dy), max = 50;
    if (L > max) { dx *= max / L; dy *= max / L; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const v = toWorld(dx / max, dy / max); setMove(v.length() > 0.2 ? v : null); combat.stopAuto();
  };
  stick.addEventListener('pointermove', move);
  const end = (e) => { if (e.pointerId !== sid) return; sid = null; knob.style.transform = ''; setMove(null); };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);

  // Buttons.
  for (const b of ui.querySelectorAll('button')) {
    const k = b.dataset.k, a = b.dataset.a;
    let start = null;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); b.setPointerCapture(e.pointerId); start = [e.clientX, e.clientY];
      if (a === 'atk') combat.autoAttack();
      else if (a === 'f') combat.dodge();
      else if (a === 'd') combat.blockDown();
      else if (a === 'page') b.textContent = b.textContent === '1/2' ? '2/2' : '1/2';
      else if (k) {
        const t = combat.targetPos() || player.position.clone().addScaledVector(new THREE.Vector3(Math.sin(player.rotation.y), 0, Math.cos(player.rotation.y)), 4);
        combat.setCursor(t); combat.aimStart(k);
      }
    });
    b.addEventListener('pointermove', (e) => {
      if (!start || !k || !combat.aiming) return;
      const dx = (e.clientX - start[0]) / 12, dy = (e.clientY - start[1]) / 12;
      if (Math.hypot(dx, dy) > 0.5) combat.setCursor(player.position.clone().add(toWorld(dx, dy)));
    });
    const up = () => { if (a === 'd') combat.blockUp(); if (k && combat.aiming) combat.confirm(); start = null; };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
  }
  // Tap an enemy to target it.
  return {
    tapTarget(ray) { combat.leftClick(ray); },
    update(S) {
      for (const b of ui.querySelectorAll('.sk')) {
        const k = b.dataset.k, f = S.cds[k] / S.skills[k].cd;
        b.querySelector('em').style.background = f > 0 ? `conic-gradient(rgba(0,0,0,0) ${(1 - f) * 360}deg, rgba(0,0,0,0.7) 0)` : 'none';
      }
    },
  };
}
