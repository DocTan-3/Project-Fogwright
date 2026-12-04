// Demo autopilot: plays the sample fight by itself so it can be recorded (fw.bot(true)).
// Uses the real controls: target + Space auto-attack, skill key shows the indicator then a
// "left-click" confirms, D to block/parry (timed), F to dodge out of heavy blows and charges.
import * as THREE from 'three';

export function makeBot(combat, player, setGoal) {
  let aimT = 0, think = 0, blockT = 0, kite = 0;
  const home = new THREE.Vector3(1, 0, 4.5);
  return function step(dt) {
    const S = combat.state(), list = combat.scan(), p = player.position;
    if (blockT > 0) { blockT -= dt; if (blockT <= 0) combat.blockUp(); return; }
    if (combat.aiming) {
      aimT -= dt;
      if (aimT <= 0) {
        combat.confirm();
        // Throws are cast on the run: strafe sideways while the arm throws (legs keep jogging).
        if (kite && list.length) { const d = list[0].pos.clone().sub(p).setY(0).normalize(); setGoal(p.clone().add(new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(kite))); }
      }
      return;
    }
    if (!list.length) { if (p.distanceTo(home) > 1.5) setGoal(home); return; }
    const near = list[0];
    combat.setCursor(near.pos);
    const danger = list.find((e) => e.danger);
    if (danger) {
      if (danger.atkKind === 'strike' && danger.fill > 0.82) { combat.blockDown(); blockT = 0.35; return; } // timed: parry
      if (danger.atkKind !== 'strike' && danger.side) {
        const side = new THREE.Vector3(danger.side.z, 0, -danger.side.x);
        combat.setCursor(p.clone().addScaledVector(side, Math.random() < 0.5 ? 4 : -4)); combat.dodge(); return;
      }
    }
    think -= dt; if (think > 0) return; think = 0.2;
    const aim = (k, t = 0.4, run = 0) => { if (combat.ready(k)) { combat.aimStart(k); if (combat.aiming) { aimT = t; kite = run; return true; } } return false; };
    if (S.hp < S.max * 0.45 && combat.ready('2')) { combat.aimStart('2'); return; }
    const close = list.filter((e) => e.dist < 3.4).length;
    if (close >= 2 && aim('r', 0.35)) return;
    if (near.dist > 5 && near.dist < 12 && aim('e', 0.4, Math.random() < 0.5 ? 4 : -4)) return;
    if (near.dist > 3 && near.dist < 6.5 && aim('w', 0.3)) return;
    if (near.dist < 3 && aim('q', 0.3, 0)) return;
    if (close >= 3 && aim('1', 0.3, 3.5)) return;
    if (!S.auto || S.target !== near.kind) { combat.setTarget(near.e); combat.autoAttack(); }
    if (p.distanceTo(home) > 5) setGoal(home);
  };
}
