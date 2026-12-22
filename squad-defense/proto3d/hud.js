// Live state only: health, ammo, stamina, wave, squad, radar, crosshair. DOM writes happen only on change.
import { WEAPONS } from '../src/config.js';
const RADAR_M = 40;
export function createHud(root) {
  root.innerHTML = `
    <div id="wave" class="panel"></div>
    <div id="squad" class="panel"></div>
    <canvas id="radar" width="264" height="264"></canvas>
    <div id="vit" class="panel"><b id="hp"></b><div class="bar"><i id="hpBar"></i></div><div class="bar thin"><i id="stBar"></i></div></div>
    <div id="wpn" class="panel"><div class="nm" id="gun"></div><div><b id="mag"></b><span id="res"></span></div><div class="bar thin"><i id="rlBar"></i></div></div>
    <div id="cross"><i></i><i></i><i></i><i></i><s></s><u id="mark"></u></div>
    <div id="hurt"></div><div id="dirs"></div>
    <div id="down" class="panel"></div>
    <div id="hint" class="panel"></div>`;
  const $ = (id) => root.querySelector('#' + id);
  const el = { wave: $('wave'), gun: $('gun'), squad: $('squad'), radar: $('radar'), hp: $('hp'), hpBar: $('hpBar'), stBar: $('stBar'), mag: $('mag'), res: $('res'), rlBar: $('rlBar'), cross: $('cross'), mark: $('mark'), hurt: $('hurt'), dirs: $('dirs'), down: $('down'), hint: $('hint'), wpn: $('wpn') };
  const last = new Map();
  const set = (key, v, fn) => { if (last.get(key) !== v) { last.set(key, v); fn(v); } };
  const text = (key, node, v) => set(key, v, (s) => { node.textContent = s; });
  const width = (key, node, f) => set(key, Math.round(f * 200), (s) => { node.style.width = `${s / 2}%`; });
  const g = el.radar.getContext('2d');
  const dirs = Array.from({ length: 4 }, () => { const d = document.createElement('div'); d.className = 'dir'; el.dirs.appendChild(d); return { d, t: 0, x: 0, z: 0 }; });
  let dirN = 0, markT = 0, hurtT = 0, hintT = 0, radarT = 0;

  return {
    reset() { last.clear(); for (const d of dirs) { d.t = 0; d.d.style.opacity = 0; } markT = hurtT = 0; el.hurt.style.opacity = 0; el.mark.className = ''; },
    hint(msg, seconds = 7) { el.hint.textContent = msg; el.hint.classList.add('on'); hintT = seconds; },
    hit(kill) { el.mark.className = ''; void el.mark.offsetWidth; el.mark.className = kill ? 'kill' : 'hit'; markT = kill ? 0.35 : 0.14; },
    // from = world direction toward the source (x, z)
    hurt(dx, dz, amount) {
      hurtT = Math.min(1, hurtT + 0.3 + amount);
      const d = dirs[dirN]; dirN = (dirN + 1) % dirs.length;
      d.t = 1.1; d.x = dx; d.z = dz;
    },
    blocked(v) { set('blocked', v, (b) => el.cross.classList.toggle('blocked', b)); },
    update(dt, { state, me, players, yaw, wave, breather, downLeft, spread }) {
      const gun = me.guns[me.slot], w = WEAPONS[gun.id];
      text('gun', el.gun, w.name);
      set('melee', !!w.melee, (v) => { el.wpn.classList.toggle('melee', v); el.cross.classList.toggle('melee', v); });
      text('hp', el.hp, String(Math.max(0, Math.ceil(me.hp))));
      width('hpw', el.hpBar, Math.max(0, me.hp / me.maxHp));
      set('low', me.hp < me.maxHp * 0.35, (v) => el.hpBar.parentElement.parentElement.classList.toggle('low', v));
      width('st', el.stBar, me.stamina / 100);
      set('ex', !!me.exhausted, (v) => el.stBar.classList.toggle('ex', v));
      text('mag', el.mag, String(gun.mag));
      text('res', el.res, `/ ${gun.reserve}`);
      set('empty', !w.melee && gun.mag <= 6, (v) => el.wpn.classList.toggle('low', v));
      width('rl', el.rlBar, gun.reloadLeft > 0 ? 1 - gun.reloadLeft / w.reload : 0);
      text('wave', el.wave, wave ? `Wave ${wave}${breather > 0 ? `  ·  next in ${Math.ceil(breather)}` : ''}` : `Wave 1 in ${Math.ceil(breather)}`);
      let sq = '';
      for (const p of players) if (p !== me) sq += `${p.name}|${Math.max(0, Math.ceil((p.hp / p.maxHp) * 100))}|${p.alive ? 1 : 0};`;
      set('squad', sq, () => { el.squad.innerHTML = players.filter((p) => p !== me).map((p) => `<div class="${p.alive ? '' : 'out'}"><span>${p.name}</span><div class="bar thin"><i style="width:${Math.max(0, (p.hp / p.maxHp) * 100)}%"></i></div></div>`).join(''); });
      set('down', me.alive ? '' : `Down · back in ${Math.ceil(downLeft)}`, (v) => { el.down.textContent = v; el.down.classList.toggle('on', !!v); });
      set('gap', Math.round(spread), (v) => el.cross.style.setProperty('--gap', `${v}px`));
      if (markT > 0 && (markT -= dt) <= 0) el.mark.className = '';
      if (hurtT > 0) { hurtT = Math.max(0, hurtT - dt * 1.6); el.hurt.style.opacity = hurtT.toFixed(2); }
      for (const d of dirs) {
        if (d.t <= 0) continue;
        d.t -= dt;
        // angle on screen: 0 = straight ahead, clockwise
        const f = d.x * Math.sin(yaw) + d.z * Math.cos(yaw), r = -d.x * Math.cos(yaw) + d.z * Math.sin(yaw);
        d.d.style.transform = `rotate(${Math.atan2(r, f)}rad)`;
        d.d.style.opacity = Math.max(0, Math.min(1, d.t)).toFixed(2);
      }
      if (hintT > 0 && (hintT -= dt) <= 0) el.hint.classList.remove('on');
      if ((radarT -= dt) > 0) return;
      radarT = 0.1;
      // radar: heading up
      const R = 132, k = (R - 10) / RADAR_M, s = Math.sin(yaw), c = Math.cos(yaw);
      g.clearRect(0, 0, 264, 264);
      g.fillStyle = 'rgba(17,23,28,.82)'; g.beginPath(); g.arc(R, R, R - 3, 0, 7); g.fill();
      g.strokeStyle = 'rgba(240,180,60,.8)'; g.lineWidth = 3; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 2; g.beginPath(); g.arc(R, R, (R - 3) / 2, 0, 7); g.stroke();
      const dot = (x, y, col, rad) => {
        const dx = x - me.x, dz = y - me.y;
        let px = (-dx * c + dz * s) * k, py = -(dx * s + dz * c) * k;
        const l = Math.hypot(px, py), max = R - 10;
        if (l > max) { px *= max / l; py *= max / l; }
        g.fillStyle = col; g.beginPath(); g.arc(R + px, R + py, rad, 0, 7); g.fill();
      };
      for (const e of state.enemies) dot(e.x, e.y, '#ff5a45', e.type === 'ravager' ? 8 : 5);
      for (const p of players) if (p !== me) dot(p.x, p.y, p.alive ? '#6ec6ff' : '#666', 6);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(R, R - 11); g.lineTo(R + 8, R + 8); g.lineTo(R - 8, R + 8); g.fill();
    },
  };
}
