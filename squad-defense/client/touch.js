// Touch controls for tablets (landscape). Off on desktop unless forced with ?tablet=1.
// Design: twin sticks. Left thumb anywhere on the left side moves (and pulling it all the way runs).
// Right thumb anywhere on the right side aims; pull past the inner ring to fire. Action buttons sit
// above the right thumb. Everything feeds the same keyboard and mouse paths as the PC build by
// dispatching the same events, so the sim and the network layer see no difference.

const KEY = {
  reload: ['r', 'KeyR'], map: ['m', 'KeyM'], interact: ['e', 'KeyE'], boost: [' ', 'Space'], pause: ['Escape', 'Escape'],
  ready: ['Enter', 'Enter'], q: ['q', 'KeyQ'], 1: ['1', 'Digit1'], 2: ['2', 'Digit2'], 3: ['3', 'Digit3'], 4: ['4', 'Digit4'],
  g: ['g', 'KeyG'], x: ['x', 'KeyX'], c: ['c', 'KeyC'],
};
const down = (n) => dispatchEvent(new KeyboardEvent('keydown', { key: KEY[n][0], code: KEY[n][1], bubbles: true, cancelable: true }));
const up = (n) => dispatchEvent(new KeyboardEvent('keyup', { key: KEY[n][0], code: KEY[n][1], bubbles: true }));
const tap = (n) => { down(n); up(n); };

export function wantTouch() {
  const q = new URLSearchParams(location.search).get('tablet');
  if (q === '1' || q === 'on') return true;
  if (q === '0' || q === 'off') return false;
  const saved = localStorage.getItem('sd.touch');
  if (saved === 'on') return true;
  if (saved === 'off') return false;
  return matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
}

export function createTouch({ canvas, hud, playerScreen, ringCenter, isArmed }) {
  const enabled = wantTouch();
  const api = { enabled, mx: 0, my: 0, run: false, update() {}, setEnabled() {} };
  document.body.classList.toggle('touch', enabled);
  if (!enabled) return api;

  const root = document.createElement('div');
  root.id = 'touch';
  root.className = 'hidden';
  root.innerHTML = `
    <div class="tz" id="tzL"></div><div class="tz" id="tzR"></div>
    <div class="stick" id="stL"><i></i></div><div class="stick aim" id="stR"><b></b><i></i></div>
    <button class="tb" id="tbPause" data-a="pause" type="button">II</button>
    <button class="tb" id="tbMap" data-a="map" type="button">Map</button>
    <button class="tb" id="tbReady" data-a="ready" type="button">Start wave</button>
    <div id="tbCol">
      <button class="tb big" id="tbQ" type="button">Calls</button>
      <button class="tb" id="tbBoost" data-a="boost" type="button">Boost</button>
      <button class="tb" id="tbInteract" data-a="interact" type="button">Use</button>
      <button class="tb" id="tbReload" data-a="reload" type="button">Reload</button>
    </div>`;
  hud.appendChild(root);
  const $ = (id) => root.querySelector(id);
  const stL = $('#stL'), stR = $('#stR'), tzL = $('#tzL'), tzR = $('#tzR'), tbQ = $('#tbQ');

  const mouseAt = (type, x, y) => canvas.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }));
  const STICK = 64; // stick travel in css px
  const place = (el, x, y) => { el.style.left = `${x}px`; el.style.top = `${y}px`; el.classList.add('on'); };
  const knob = (el, dx, dy) => { el.firstElementChild.style.transform = `translate(${dx}px,${dy}px)`; };

  let L = null, R = null, QP = null, tapPlace = null, firing = false, lastAim = null;

  // pointer routing: each finger belongs to one control for its whole life
  const vec = (c, e) => {
    let dx = e.clientX - c.ox, dy = e.clientY - c.oy;
    const d = Math.hypot(dx, dy), k = d > STICK ? STICK / d : 1;
    dx *= k; dy *= k;
    return { dx, dy, m: Math.min(1, d / STICK) };
  };
  const setFire = (on, x, y) => {
    if (on && !firing) { mouseAt('mousedown', x, y); firing = true; }
    else if (!on && firing) { dispatchEvent(new MouseEvent('mouseup', { button: 0 })); firing = false; }
  };

  function aimFrom(v, e) {
    const [cx, cy] = playerScreen();
    const len = Math.hypot(v.dx, v.dy) || 1;
    const reach = 150 + 150 * v.m;
    const x = cx + (v.dx / len) * reach, y = cy + (v.dy / len) * reach;
    lastAim = [x, y];
    mouseAt('mousemove', x, y);
    return [x, y];
  }

  root.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.tb')) return; // buttons handle themselves
    e.preventDefault();
    if (isArmed()) { // a support call is waiting for a spot: any tap places it
      mouseAt('mousemove', e.clientX, e.clientY); mouseAt('mousedown', e.clientX, e.clientY);
      dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
      return;
    }
    root.setPointerCapture?.(e.pointerId);
    const left = e.clientX < innerWidth * 0.42;
    if (left && !L) {
      L = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
      place(stL, e.clientX, e.clientY); knob(stL, 0, 0);
    } else if (!left && !R) {
      R = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
      place(stR, e.clientX, e.clientY); knob(stR, 0, 0); stR.classList.remove('fire');
    }
  });
  root.addEventListener('pointermove', (e) => {
    if (QP && e.pointerId === QP.id) { // dragging out of the Calls button picks a wedge
      const [cx, cy] = ringCenter();
      const dx = e.clientX - QP.x, dy = e.clientY - QP.y, d = Math.hypot(dx, dy) || 1;
      mouseAt('mousemove', cx + (dx / d) * Math.min(d, 90), cy + (dy / d) * Math.min(d, 90));
      return;
    }
    if (L && e.pointerId === L.id) {
      const v = vec(L, e);
      api.mx = v.dx / STICK; api.my = v.dy / STICK;
      if (v.m < 0.12) { api.mx = api.my = 0; }
      api.run = v.m > 0.92;
      knob(stL, v.dx, v.dy);
    } else if (R && e.pointerId === R.id) {
      const v = vec(R, e);
      knob(stR, v.dx, v.dy);
      if (v.m > 0.12) {
        const [x, y] = aimFrom(v, e);
        const fire = v.m > 0.5;
        stR.classList.toggle('fire', fire);
        setFire(fire, x, y);
      } else { stR.classList.remove('fire'); setFire(false); }
    }
  });
  const end = (e) => {
    if (QP && e.pointerId === QP.id) return;
    if (L && e.pointerId === L.id) { L = null; api.mx = api.my = 0; api.run = false; stL.classList.remove('on'); }
    if (R && e.pointerId === R.id) { R = null; setFire(false); stR.classList.remove('on', 'fire'); }
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);

  // plain buttons
  root.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    b.classList.add('press'); tap(b.dataset.a);
    const off = () => { b.classList.remove('press'); b.removeEventListener('pointerup', off); b.removeEventListener('pointerleave', off); };
    b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off);
  }));
  // support calls: press opens the ring around the soldier, drag to a wedge, lift to arm it, then tap the ground
  tbQ.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (isArmed()) { tap('q'); return; } // tapping again cancels
    tbQ.setPointerCapture(e.pointerId);
    QP = { id: e.pointerId, x: e.clientX, y: e.clientY };
    tbQ.classList.add('press');
    const [cx, cy] = ringCenter();
    mouseAt('mousemove', cx, cy - 1);
    down('q');
  });
  const qend = (e) => { if (!QP || e.pointerId !== QP.id) return; QP = null; tbQ.classList.remove('press'); up('q'); };
  tbQ.addEventListener('pointerup', qend); tbQ.addEventListener('pointercancel', qend);

  // slot taps on the existing bottom HUD (it redraws every frame, so listen on the container)
  const bottom = hud.querySelector('#bottom');
  bottom.addEventListener('pointerdown', (e) => {
    const s = e.target.closest('[data-key]');
    if (!s) return;
    e.preventDefault();
    const k = s.dataset.key.toLowerCase();
    if (KEY[k]) tap(k);
  });
  hud.querySelector('#mini').addEventListener('pointerdown', (e) => { e.preventDefault(); tap('map'); });
  // keep the hint-less controls out of the browser's way
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('#touch,#hud,#game')) e.preventDefault(); });

  // show only while the mission HUD is up
  const sync = () => { const on = !hud.classList.contains('hidden'); root.classList.toggle('hidden', !on); if (!on) { L = R = QP = null; api.mx = api.my = 0; api.run = false; setFire(false); } };
  new MutationObserver(sync).observe(hud, { attributes: true, attributeFilter: ['class'] });
  sync();

  api.update = (s) => {
    $('#tbReady').classList.toggle('hidden', !s.ready);
    $('#tbBoost').classList.toggle('hidden', !s.boost);
    $('#tbQ').classList.toggle('hidden', !s.strats);
    tbQ.textContent = s.armed ? 'Cancel call' : 'Calls';
    tbQ.classList.toggle('armed', !!s.armed);
  };
  return api;
}
