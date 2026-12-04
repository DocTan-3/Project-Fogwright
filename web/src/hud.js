// Combat HUD: health / energy / stamina, skill bar (1-4 and QWER) with cooldown sweeps,
// a red pulse when hurt, and the hint line.
export function buildHud(keys, skills = {}) {
  const wrap = document.createElement('div'); wrap.id = 'hudwrap';
  wrap.innerHTML = `<div id="skills"></div>`;
  document.body.appendChild(wrap);
  // WoW-style unit frames, top left: player (portrait, name, level, bars) and the target.
  const frames = document.createElement('div'); frames.id = 'frames';
  const frame = (id, name, lvl, extra) => `<div class="uf" id="${id}"><div class="pt"><img alt=""><b>${lvl}</b></div>
      <div class="ub"><div class="nm">${name}</div><div class="bar hp"><i></i><span></span></div>${extra}</div></div>`;
  frames.innerHTML = frame('uf-me', 'Hero', 1, '<div class="bar en"><i></i><span></span></div><div class="bar st"><i></i></div>')
    + frame('uf-tg', '', '', '');
  document.body.appendChild(frames);
  const meImg = frames.querySelector('#uf-me img'), tg = frames.querySelector('#uf-tg');
  const tgImg = tg.querySelector('img'), tgName = tg.querySelector('.nm'), tgLvl = tg.querySelector('b'), tgHp = tg.querySelector('.hp i'), tgHpT = tg.querySelector('.hp span');
  const enT = frames.querySelector('.en span');
  let portraits = {};
  const bar = wrap.querySelector('#skills');
  const rows = Array.isArray(keys[0]) ? keys : [keys];
  for (const r of rows) {
    const row = document.createElement('div'); row.className = 'krow'; bar.appendChild(row);
    for (const k of r) {
      const s = document.createElement('div'); const sk = skills[k];
      s.className = 'slot' + (sk ? '' : ' empty') + (sk && sk.defence ? ' def' : ''); s.dataset.key = k;
      s.innerHTML = `<b>${sk ? sk.icon : ''}</b><em></em><span>${k.toUpperCase()}</span>${sk ? `<small>${sk.name}</small>` : ''}`;
      row.appendChild(s);
    }
  }
  const hint = document.createElement('div'); hint.id = 'hint';
  hint.textContent = 'Right-click move · left-click an enemy to target · Space auto-attack · skill key shows the indicator, left-click fires · D block (tap to parry) · F dodge';
  document.body.appendChild(hint);
  const legend = document.createElement('div'); legend.id = 'legend';
  legend.innerHTML = '<b>Enemy indicators</b><span class="k s"></span>Strike: block, parry or dodge<span class="k h"></span>Heavy blow: dodge<span class="k c"></span>Charge: dodge or step aside';
  document.body.appendChild(legend);
  const hurt = document.createElement('div'); hurt.id = 'hurt'; document.body.appendChild(hurt);
  const hp = frames.querySelector('#uf-me .hp i'), hpT = frames.querySelector('#uf-me .hp span'), en = frames.querySelector('.en i'), st = frames.querySelector('.st i');
  const slots = Object.fromEntries([...bar.querySelectorAll('.slot')].map((s) => [s.dataset.key, s.querySelector('em')]));
  return {
    setPortraits(p) { portraits = p; if (p.hero) meImg.src = p.hero; },
    flash(k) {
      const s = document.querySelector(`.slot[data-key="${k}"]`);
      if (!s) return; s.classList.remove('cast'); void s.offsetWidth; s.classList.add('cast');
    },
    hurt() { hurt.classList.remove('on'); void hurt.offsetWidth; hurt.classList.add('on'); },
    update(S) {
      hp.style.width = `${(S.hp / S.max) * 100}%`; hpT.textContent = `${Math.ceil(S.hp)} / ${S.max}`;
      en.style.width = `${S.energy}%`; st.style.width = `${S.stamina}%`; enT.textContent = Math.floor(S.energy);
      const T = S.tgt; tg.classList.toggle('on', !!T);
      if (T) {
        if (tgName.textContent !== T.name) { tgName.textContent = T.name; tgLvl.textContent = T.kind === 'wrought' ? '??' : 2; tgImg.src = portraits[T.kind] || ''; tg.classList.toggle('elite', T.kind === 'wrought'); }
        tgHp.style.width = `${(T.hp / T.max) * 100}%`; tgHpT.textContent = `${Math.ceil(T.hp)} / ${T.max}`;
      }
      for (const k in slots) {
        const sk = S.skills[k]; if (!sk) continue;
        const f = S.cds[k] / sk.cd;
        slots[k].style.background = f > 0 ? `conic-gradient(rgba(0,0,0,0) ${(1 - f) * 360}deg, rgba(0,0,0,0.7) 0)` : 'none';
        slots[k].textContent = f > 0 ? S.cds[k].toFixed(S.cds[k] < 1 ? 1 : 0) : '';
      }
    },
  };
}
