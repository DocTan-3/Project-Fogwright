// Keys, mouse and pointer lock -> intent. The pure parts (movement, aim mapping) are exported for tests.
import { basis, clampPitch } from './camera.js';

export const AIM = { minForward: 1.5, forwardReach: 8, grazeShare: 0.8, lookSpeed: 0.0022, aimLookScale: 0.65, holdToFireMs: 160, dragSlopPx: 7 };

// WASD (or a stick: sx right, sy forward) relative to the camera -> the sim's mx, my.
export function moveFromStick(sx, sy, yaw) {
  const b = basis(yaw);
  let mx = b.flatX * sy + b.rightX * sx, my = b.flatZ * sy + b.rightZ * sx;
  const l = Math.hypot(mx, my);
  if (l > 1) { mx /= l; my /= l; }
  return { mx, my };
}
export function stickFromKeys(keys) {
  const k = (...c) => (c.some((x) => keys.has(x)) ? 1 : 0);
  return { sx: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), sy: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') };
}

// Where to tell the sim to shoot. The sim is flat: it wants a ground point (ax, ay) and fires from the soldier
// toward it. `hit` = the 3D point under the crosshair; `bug` (optional) = the bug under it, with where it is drawn
// (vx, vz), where the sim has it (x, y) and its sim radius.
export function resolveAim(player, yaw, hit, bug = null) {
  const b = basis(yaw);
  const fwd = (hit.x - player.x) * b.flatX + (hit.z - player.y) * b.flatZ;
  if (bug) {
    // keep the crosshair's sideways offset, but never wider than the sim's circle for that bug
    const dx = bug.vx - player.x, dz = bug.vz - player.y, d = Math.hypot(dx, dz) || 1, nx = -dz / d, nz = dx / d;
    const max = bug.r * AIM.grazeShare, off = Math.max(-max, Math.min(max, (hit.x - bug.vx) * nx + (hit.z - bug.vz) * nz));
    return { x: bug.x + nx * off, y: bug.y + nz * off, forward: false };
  }
  // closer than the muzzle, or behind it (shoulder parallax): fire straight ahead
  if (fwd < AIM.minForward) return { x: player.x + b.flatX * AIM.forwardReach, y: player.y + b.flatZ * AIM.forwardReach, forward: true };
  return { x: hit.x, y: hit.z, forward: false };
}

export function createInput(canvas, rig, handlers) {
  const keys = new Set();
  const api = { keys, fire: false, aim: false, reload: false, interact: false, slot: null, swap: false, click: false, dragMode: false, locked: false };
  let drag = null, lockTimer = 0, everLocked = false;
  const look = (dx, dy) => {
    const k = AIM.lookSpeed * (1 - (1 - AIM.aimLookScale) * rig.aim);
    rig.yaw -= dx * k; rig.pitch = clampPitch(rig.pitch - dy * k);
  };
  api.look = look;
  // once a lock has worked, a refusal is passing (browsers refuse for a moment after Esc): the next click tries again
  const useDrag = () => { if (everLocked) return; api.dragMode = true; canvas.style.cursor = 'grab'; };
  const lock = () => {
    if (api.dragMode || api.locked) return;
    try {
      const p = canvas.requestPointerLock?.();
      if (p && p.catch) p.catch(useDrag);
      if (!canvas.requestPointerLock) useDrag();
    } catch { useDrag(); }
    clearTimeout(lockTimer);
    lockTimer = setTimeout(() => { if (!api.locked) useDrag(); }, 600); // a sandboxed frame can fail silently
  };
  api.lock = lock;
  api.release = () => { api.fire = api.aim = api.click = false; keys.clear(); drag = null; };
  api.unlock = () => { try { if (document.pointerLockElement) document.exitPointerLock(); } catch { /* not allowed here */ } };
  document.addEventListener('pointerlockchange', () => {
    const was = api.locked;
    api.locked = document.pointerLockElement === canvas;
    everLocked ||= api.locked;
    if (was && !api.locked) { api.release(); handlers.lockLost(); }
  });
  document.addEventListener('pointerlockerror', useDrag);
  canvas.addEventListener('mousedown', (e) => {
    if (e.sourceCapabilities?.firesTouchEvents) return;
    e.preventDefault();
    window.focus(); // preventDefault would otherwise keep the keyboard outside an embedding frame
    if (handlers.isPaused()) return;
    if (!api.locked && !api.dragMode) { lock(); return; }
    if (e.button === 2) api.aim = true;
    if (api.locked) { if (e.button === 0) api.fire = api.click = true; return; }
    if (!drag) {
      // drag mode: move = look; holding still fires (and you can keep dragging while it does)
      drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, button: e.button, moved: false, timer: 0 };
      if (e.button === 0) drag.timer = setTimeout(() => { if (drag && !drag.moved) api.fire = true; }, AIM.holdToFireMs);
    }
  });
  addEventListener('mousemove', (e) => {
    if (handlers.isPaused()) return;
    if (api.locked) { look(e.movementX || 0, e.movementY || 0); return; }
    if (!drag) return;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > AIM.dragSlopPx) drag.moved = true;
    look((e.clientX - drag.x) * 2, (e.clientY - drag.y) * 2);
    drag.x = e.clientX; drag.y = e.clientY;
  });
  addEventListener('mouseup', (e) => {
    if (e.button === 0) api.fire = false;
    if (e.button === 2) api.aim = false;
    if (drag && e.button === drag.button) { clearTimeout(drag.timer); if (e.button === 0 && !drag.moved) api.click = true; drag = null; }
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) handlers.togglePause(); return; }
    if (handlers.isPaused()) return;
    keys.add(e.code);
    if (e.repeat) return;
    if (e.code === 'KeyR') api.reload = true;
    if (e.code === 'Digit1' || e.code === 'Digit2') api.slot = Number(e.code[5]) - 1;
    if (e.code === 'KeyF') api.click = true;
    if (e.code === 'KeyE') api.interact = true;
    if (e.code === 'KeyV') rig.side = -rig.side;
  });
  let wheelAt = 0; // one notch, one switch, however many events the wheel sends
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (handlers.isPaused() || !e.deltaY) return; if (e.timeStamp - wheelAt > 180) api.swap = true; wheelAt = e.timeStamp; }, { passive: false });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => api.release());
  return api;
}
