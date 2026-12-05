// Albion-style input: right-click (or tap) to move, wheel/pinch to zoom,
// skills on 1234 and QWER (later 5-0, ASDF, ZXCV).
import * as THREE from 'three';

// Keyboard-shaped bar: number row 1-9 above Q W E R A S D F (empty keys are spare slots).
export const SKILL_ROWS = [['1', '2', '3', '4', '5', '6', '7', '8', '9'], ['q', 'w', 'e', 'r', 'a', 's', 'd', 'f']];
export const SKILL_KEYS = SKILL_ROWS.flat();

export function makeControls({ dom, camRig, ground, walkables = [], onMove, onCursor, onLeftClick, onSkillDown, onSkillUp, onSpace }) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  function groundPoint(x, y) {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camRig.cam);
    // The pier deck stands above the terrain under it: hit the deck first, or clicks land on the seabed.
    const hit = ray.intersectObjects([ground, ...walkables], true)[0];
    return hit ? hit.point : null;
  }
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  let rightDown = false;
  dom.addEventListener('pointerdown', (e) => {
    if (e.button === 2) {
      rightDown = e.button === 2;
      const p = groundPoint(e.clientX, e.clientY); if (p) onMove(p, true);
    }
  });
  // Holding right-click keeps steering toward the cursor, as in Albion.
  dom.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camRig.cam); onLeftClick(ray);
  });
  dom.addEventListener('pointermove', (e) => {
    const c = groundPoint(e.clientX, e.clientY); if (c) onCursor(c);
    if (rightDown) { const p = groundPoint(e.clientX, e.clientY); if (p) onMove(p, false); }
  });
  addEventListener('pointerup', (e) => { if (e.button === 2) rightDown = false; });
  dom.addEventListener('wheel', (e) => { camRig.zoom = camRig.zoom * (e.deltaY > 0 ? 1.12 : 1 / 1.12); e.preventDefault(); }, { passive: false });
  // Pinch zoom on phones.
  const touches = new Map(); let pinch0 = 0, zoom0 = 0;
  dom.addEventListener('touchstart', (e) => {
    for (const t of e.changedTouches) touches.set(t.identifier, t);
    if (e.touches.length === 2) { const [a, b] = e.touches; pinch0 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); zoom0 = camRig.zoom; }
  });
  dom.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinch0) { const [a, b] = e.touches; camRig.zoom = zoom0 * pinch0 / Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); e.preventDefault(); }
  }, { passive: false });
  dom.addEventListener('touchend', () => { pinch0 = 0; });
  const held = new Set();
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (e.code === 'Space') { e.preventDefault(); onSpace(); return; }
    if (SKILL_KEYS.includes(k) && !held.has(k)) { held.add(k); onSkillDown(k); }
  });
  addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (held.has(k)) { held.delete(k); onSkillUp(k); }
  });
}
