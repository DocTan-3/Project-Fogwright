// Combat effects: slash arcs, sparks, fire bursts, Fog deaths, a thrown lantern,
// damage numbers and screen shake. Lights are pooled so no shader recompiles mid-fight.
import * as THREE from 'three';
import { makeArrow } from '../weapons.js';
import { puff } from '../textures.js';

export function makeVfx(scene, camera) {
  const live = [];
  const add = (obj, life, update, done) => { scene.add(obj); live.push({ obj, life, t: 0, update, done }); return obj; };
  const additive = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const spriteMat = (color, opacity = 1, blending = THREE.AdditiveBlending) => new THREE.SpriteMaterial({ map: puff(), color, transparent: true, opacity, blending, depthWrite: false, fog: blending !== THREE.AdditiveBlending });

  // Pooled point lights (created up front, intensity 0 when idle).
  const pool = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xff8a3a, 0, 8, 1.6); scene.add(l); return l; });
  const light = (pos, color, intensity, life, dist = 8) => {
    const l = pool.reduce((a, b) => (a.intensity <= b.intensity ? a : b));
    l.color.set(color); l.position.copy(pos); l.distance = dist;
    const o = new THREE.Object3D(); add(o, life, (k) => { l.intensity = intensity * (1 - k); }, () => { l.intensity = 0; });
    return l;
  };

  // Damage numbers and shake.
  const layer = document.createElement('div'); layer.id = 'dmg'; document.body.appendChild(layer);
  const nums = [];
  let shakeT = 0, shakeAmp = 0;
  const v = new THREE.Vector3();

  return {
    slash(pos, ry, radius = 2.2, color = 0xffe0b0, arc = 2.0, tilt = 0.25) {
      const geo = new THREE.RingGeometry(radius * 0.55, radius, 24, 1, -arc / 2, arc);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, additive(color, 0.9));
      m.position.copy(pos); m.position.y += 1.0; m.rotation.order = 'YXZ'; m.rotation.y = ry - Math.PI / 2; m.rotation.x = tilt; // ring's 0 angle is +X; -90 deg turns it onto the facing
      add(m, 0.28, (k) => { m.material.opacity = 0.9 * (1 - k); m.scale.setScalar(0.85 + k * 0.35); m.rotation.y += 0.02; });
    },
    sparks(pos, color = 0xffc070, n = 12, speed = 5) {
      for (let i = 0; i < n; i++) {
        const s = new THREE.Sprite(spriteMat(color, 1)); s.scale.setScalar(0.12 + Math.random() * 0.1);
        s.position.copy(pos);
        const vel = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.2 + 0.3, (Math.random() - 0.5) * 2).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
        add(s, 0.35 + Math.random() * 0.25, (k, dt) => { vel.y -= 14 * dt; s.position.addScaledVector(vel, dt); s.material.opacity = 1 - k; });
      }
    },
    burst(pos, color = 0xff7a2a, radius = 2.5, withLight = true) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.5, 32).rotateX(-Math.PI / 2), additive(color, 0.9));
      ring.position.copy(pos); ring.position.y += 0.08;
      add(ring, 0.45, (k) => { const s = 0.5 + k * radius * 2; ring.scale.set(s, 1, s); ring.material.opacity = 0.9 * (1 - k); });
      for (let i = 0; i < 10; i++) {
        const f = new THREE.Sprite(spriteMat(i % 2 ? color : 0xffd080, 0.9)); f.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * radius, 0.3, (Math.random() - 0.5) * radius));
        const rise = 1 + Math.random() * 2;
        add(f, 0.6 + Math.random() * 0.3, (k, dt) => { f.position.y += rise * dt; f.scale.setScalar(0.6 + k * 1.4); f.material.opacity = 0.9 * (1 - k); });
      }
      for (let i = 0; i < 6; i++) { // soot left behind
        const sm = new THREE.Sprite(spriteMat(0x2a2624, 0.5, THREE.NormalBlending)); sm.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * radius, 0.5, (Math.random() - 0.5) * radius));
        add(sm, 1.4, (k, dt) => { sm.position.y += 0.8 * dt; sm.scale.setScalar(1 + k * 2); sm.material.opacity = 0.5 * Math.sin(k * Math.PI); });
      }
      if (withLight) light(pos.clone().add(new THREE.Vector3(0, 1, 0)), color, 25, 0.5, radius * 4);
    },
    dust(pos, radius = 3) {
      for (let i = 0; i < 14; i++) {
        const a = i / 14 * Math.PI * 2;
        const d = new THREE.Sprite(spriteMat(0x8a7e6a, 0.55, THREE.NormalBlending)); d.position.copy(pos).add(new THREE.Vector3(Math.cos(a) * 0.5, 0.3, Math.sin(a) * 0.5));
        add(d, 0.8, (k, dt) => { d.position.x += Math.cos(a) * radius * 1.6 * dt * (1 - k); d.position.z += Math.sin(a) * radius * 1.6 * dt * (1 - k); d.scale.setScalar(0.8 + k * 1.6); d.material.opacity = 0.55 * (1 - k); });
      }
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 32).rotateX(-Math.PI / 2), additive(0xd0b080, 0.6));
      ring.position.copy(pos); ring.position.y += 0.06;
      add(ring, 0.4, (k) => { const s = 0.5 + k * radius; ring.scale.set(s, 1, s); ring.material.opacity = 0.6 * (1 - k); });
    },
    // The Greyed come apart into the Fog they're made of.
    fogDeath(pos, big = false) {
      for (let i = 0; i < (big ? 26 : 14); i++) {
        const f = new THREE.Sprite(spriteMat(0xa8aca8, 0.7, THREE.NormalBlending));
        f.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * (big ? 1.6 : 0.8), Math.random() * (big ? 2.6 : 1.6), (Math.random() - 0.5) * (big ? 1.6 : 0.8)));
        const drift = new THREE.Vector3(-0.6 - Math.random(), 0.6 + Math.random(), -0.3);
        add(f, 1.4 + Math.random() * 0.8, (k, dt) => { f.position.addScaledVector(drift, dt); f.scale.setScalar(0.5 + k * 2.2); f.material.opacity = 0.7 * (1 - k); });
      }
    },
    // A Vigil lantern hurled along a line; returns a handle to move it.
    // Arrow or bolt: flies to the target's chest (or straight on if there is none).
    arrow(from, targetObj, dir, range, speed, len, onHit) {
      const a = makeArrow(len); if (len < 0.5) a.scale.set(1.6, 1.6, 1);
      a.position.copy(from); scene.add(a);
      const aim = new THREE.Vector3(), v = dir.clone(); let flown = 0, done = false;
      add(a, range / speed + 0.6, (k, dt) => {
        if (done) return;
        if (targetObj) { aim.copy(targetObj.position); aim.y += 1.2; v.copy(aim).sub(a.position); const d = v.length(); if (d < speed * dt + 0.3) { done = true; a.visible = false; onHit(null); return; } v.divideScalar(d); }
        a.position.addScaledVector(v, speed * dt); flown += speed * dt;
        a.lookAt(a.position.clone().add(v));
        if (flown > range * 1.3) { done = true; a.visible = false; }
      });
    },
    lanternShot(from, dir, range, speed, onHit) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.2), new THREE.MeshBasicMaterial({ color: 0xffb050 }));
      const glow = new THREE.Sprite(spriteMat(0xff9a40, 0.9)); glow.scale.setScalar(1.2);
      g.add(core, glow); g.position.copy(from); g.position.y += 1.3;
      const l = light(g.position, 0xff9a40, 8, range / speed, 7);
      let dist = 0, hit = false;
      add(g, range / speed, (k, dt) => {
        if (hit) return;
        g.position.addScaledVector(dir, speed * dt); dist += speed * dt;
        g.position.y = from.y + 1.3 + Math.sin(dist / range * Math.PI) * 0.8;
        core.rotation.x += dt * 12; l.position.copy(g.position);
        if (Math.random() < 0.6) { const t = new THREE.Sprite(spriteMat(0xff7a30, 0.6)); t.position.copy(g.position); t.scale.setScalar(0.35); add(t, 0.3, (kk) => { t.material.opacity = 0.6 * (1 - kk); }); }
        if (onHit(g.position)) { hit = true; }
      }, () => { if (!hit) onHit(g.position, true); });
      return g;
    },
    // Gunshot: muzzle flash, a lingering puff of black-powder smoke, and a bright tracer line.
    gunshot(muzzle, dir, to, big = false) {
      light(muzzle, 0xffc070, big ? 40 : 25, 0.12, 7);
      const f = new THREE.Sprite(spriteMat(0xffd090, 1)); f.position.copy(muzzle); f.scale.setScalar(big ? 0.9 : 0.6);
      add(f, 0.09, (k) => { f.material.opacity = 1 - k; f.scale.setScalar((big ? 0.9 : 0.6) * (1 + k)); });
      for (let i = 0; i < (big ? 9 : 5); i++) {
        const sm = new THREE.Sprite(spriteMat(0x8a8680, 0.55, THREE.NormalBlending)); sm.position.copy(muzzle).addScaledVector(dir, 0.1 + i * 0.08);
        const drift = new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.35 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4).addScaledVector(dir, 0.6 + Math.random());
        const s0 = 0.3 + Math.random() * 0.25;
        add(sm, 1.2 + Math.random() * 0.8, (k, dt) => { sm.position.addScaledVector(drift, dt * (1 - k)); sm.scale.setScalar(s0 * (1 + k * 3)); sm.material.opacity = 0.55 * (1 - k) * (1 - k); });
      }
      for (const t of Array.isArray(to) ? to : [to]) {
        const g = new THREE.BufferGeometry().setFromPoints([muzzle.clone(), t.clone()]);
        const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, fog: false }));
        add(line, 0.08, (k) => { line.material.opacity = 0.9 * (1 - k); });
      }
    },
    trail(from, to, color = 0xd8e0ff) {
      const d = to.clone().sub(from), n = 8;
      for (let i = 0; i < n; i++) {
        const s = new THREE.Sprite(spriteMat(color, 0.6)); s.position.copy(from).addScaledVector(d, i / n); s.position.y += 1; s.scale.setScalar(0.9);
        add(s, 0.3 + i * 0.03, (k) => { s.material.opacity = 0.6 * (1 - k); s.scale.setScalar(0.9 * (1 - k * 0.5)); });
      }
    },
    heal(pos) {
      for (let i = 0; i < 10; i++) {
        const s = new THREE.Sprite(spriteMat(0x9ad87a, 0.8)); s.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.8, Math.random() * 0.6, (Math.random() - 0.5) * 0.8)); s.scale.setScalar(0.2);
        add(s, 0.9, (k, dt) => { s.position.y += 1.6 * dt; s.material.opacity = 0.8 * (1 - k); });
      }
    },
    shield(target, life) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 10, 0, Math.PI * 2, 0, Math.PI / 1.6), additive(0x9ab8ff, 0.25));
      add(m, life, (k) => { m.position.copy(target.position); m.position.y += 0.9; m.material.opacity = 0.25 * (1 - k * k); });
    },
    number(pos, text, kind = 'hit') {
      const el = document.createElement('div'); el.className = 'num ' + kind; el.textContent = text; layer.appendChild(el);
      nums.push({ el, pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.4, 2.1, 0)), t: 0 });
    },
    shake(amp = 0.15, t = 0.25) { shakeAmp = Math.max(shakeAmp, amp); shakeT = Math.max(shakeT, t); },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const e = live[i]; e.t += dt; const k = Math.min(1, e.t / e.life);
        e.update && e.update(k, dt);
        if (e.t >= e.life) { e.done && e.done(); scene.remove(e.obj); live.splice(i, 1); }
      }
      for (let i = nums.length - 1; i >= 0; i--) {
        const n = nums[i]; n.t += dt; n.pos.y += dt * 1.2;
        v.copy(n.pos).project(camera);
        n.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.3 - n.t) * 2})`;
        n.el.style.opacity = String(1 - Math.max(0, n.t - 0.6) / 0.4);
        if (n.t > 1) { n.el.remove(); nums.splice(i, 1); }
      }
    },
    // Camera shake offset to add after the camera has been placed.
    shakeOffset(dt) {
      if (shakeT <= 0) return null;
      shakeT -= dt; const a = shakeAmp * Math.min(1, shakeT / 0.15);
      if (shakeT <= 0) shakeAmp = 0;
      return new THREE.Vector3((Math.random() - 0.5) * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * a);
    },
  };
}
