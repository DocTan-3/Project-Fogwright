// Landscape phones: left thumb stick moves (push to the edge to sprint), drag on the right looks, and the fire
// button also looks while held. Aim is a toggle.
export function wantTouch() {
  const q = new URLSearchParams(location.search).get('touch');
  if (q === '1') return true;
  if (q === '0') return false;
  return matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
}
export const STICK = { travel: 60, dead: 0.14, sprintAt: 0.95, lookScale: 2.6 };

export function stickVector(dx, dy, travel = STICK.travel) {
  const d = Math.hypot(dx, dy), m = d / travel, k = d > travel ? travel / d : 1;
  if (m < STICK.dead) return { sx: 0, sy: 0, run: false, kx: dx * k, ky: dy * k };
  return { sx: (dx * k) / travel, sy: (-dy * k) / travel, run: m >= STICK.sprintAt, kx: dx * k, ky: dy * k };
}

export function createTouch(root, look, handlers) {
  const api = { sx: 0, sy: 0, run: false, fire: false, aim: false, reload: false, swap: false, click: false, release() {} };
  document.body.classList.add('touch');
  root.innerHTML = '<div id="stick"><i></i></div><button id="tFire" type="button">FIRE</button><button id="tAim" type="button">AIM</button><button id="tReload" type="button">RELOAD</button><button id="tSwap" type="button">SWAP</button><button id="tPause" type="button">II</button>';
  const $ = (id) => root.querySelector(id), stick = $('#stick'), knob = stick.firstElementChild;
  const fingers = new Map(); // pointerId -> { kind, x, y, ox, oy }
  const endStick = () => { api.sx = api.sy = 0; api.run = false; stick.classList.remove('on', 'run'); };
  api.release = () => { fingers.clear(); endStick(); api.fire = false; $('#tFire').classList.remove('on'); };
  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const id = e.target.id;
    if (id === 'tPause') { handlers.togglePause(); return; }
    if (id === 'tAim') { api.aim = !api.aim; e.target.classList.toggle('on', api.aim); return; }
    if (id === 'tSwap') { api.swap = true; return; }
    if (id === 'tReload') { api.reload = true; return; }
    const kind = id === 'tFire' ? 'fire' : e.clientX < root.clientWidth * 0.45 ? 'move' : 'look';
    if (kind !== 'look' && [...fingers.values()].some((f) => f.kind === kind)) return;
    try { root.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
    fingers.set(e.pointerId, { kind, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY });
    if (kind === 'fire') { api.fire = api.click = true; $('#tFire').classList.add('on'); }
    if (kind === 'move') { stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; stick.classList.add('on'); knob.style.transform = ''; }
  });
  root.addEventListener('pointermove', (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    if (f.kind === 'move') {
      const v = stickVector(e.clientX - f.ox, e.clientY - f.oy);
      api.sx = v.sx; api.sy = v.sy; api.run = v.run;
      knob.style.transform = `translate(${v.kx}px,${v.ky}px)`; stick.classList.toggle('run', v.run);
    } else { look((e.clientX - f.x) * STICK.lookScale, (e.clientY - f.y) * STICK.lookScale); f.x = e.clientX; f.y = e.clientY; }
  });
  const end = (e) => {
    const f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    if (f.kind === 'move') endStick();
    if (f.kind === 'fire') { api.fire = false; $('#tFire').classList.remove('on'); }
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  for (const t of ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart']) document.addEventListener(t, (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (!e.target.closest('#card')) e.preventDefault(); }, { passive: false });
  return api;
}
