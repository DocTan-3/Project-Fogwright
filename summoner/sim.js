/* Battle rules. No DOM in here, so it can be tested on its own. */
const SIM = (() => {
  const T = { ally: 1.4, wolfHp: 30, wolfDmg: 4, bruteHp: 220 };
  /* Act 1. wolves = pack size, grow = packs per extra wolf, lurk/howl = every nth pack (0 = never). */
  const BOSSES = [
    { name: 'Pack Alpha', place: 'Trenchworks', tests: 'Learning your picks', art: 'alpha', hp: 3000, bite: 8, wolves: 2, every: 14, grow: 8, lurk: 0, howl: 0, brute: 0, roar: true },
    { name: 'Lurker Matriarch', place: 'Sunken Field', tests: 'Protecting yourself', art: 'matriarch', hp: 4200, bite: 9, wolves: 2, every: 11, grow: 8, lurk: 1, howl: 0, brute: 0, roar: false },
    { name: 'Elder Howler', place: 'Gunhill', tests: 'Reaching enemy supports', art: 'elder', hp: 7000, bite: 9, wolves: 3, every: 11, grow: 7, lurk: 0, howl: 2, brute: 0, roar: true },
    { name: 'Many-Eyed Wolf', place: 'Fort Cinder', tests: 'Everything together', art: 'boss', hp: 8400, bite: 12, wolves: 3, every: 11, grow: 6, lurk: 3, howl: 3, brute: 40, roar: true },
  ];
  const W = 960, DEPTH = 170, MID = 85, SUMMONER_X = 34, SPAWN_X = 72, BOSS_X = 905, STEP = 0.05, PICK_EVERY = 15, SIM_LO = 42, SIM_HI = 132, DANGER = 230, LURK_FROM = 35;

  /* foe stats for wolf-sized enemies are scaled by T in addUnit */
  const UNITS = {
    militia: { name: 'Spear', hp: 40, dmg: 6, cd: 1.0, range: 12, speed: 30 },
    archer:  { name: 'Bow', hp: 24, dmg: 6, cd: 1.4, range: 120, speed: 28 },
    heavy:   { name: 'Maul', hp: 110, dmg: 17, cd: 1.7, range: 15, speed: 24 },
    knives:  { name: 'Knife', hp: 38, dmg: 13, cd: 0.8, range: 11, speed: 52 },
    banner:  { name: 'Bannerman', hp: 110, dmg: 5, cd: 1.3, range: 14, speed: 30 },
    adam:    { name: 'Adam', hp: 320, dmg: 18, cd: 1.2, range: 20, speed: 27, big: 8 },
    wolf:    { name: 'Wolf', hp: 1, dmg: 1, cd: 1.0, range: 12, speed: 36 },
    lurker:  { name: 'Lurker', hp: 1.1, dmg: 1.2, cd: 0.9, range: 12, speed: 44 },
    howler:  { name: 'Howler', hp: 1.5, dmg: 0.6, cd: 1.6, range: 12, speed: 30 },
    brute:   { name: 'Elite brute', hp: 1, dmg: 3.5, cd: 1.8, range: 20, speed: 21, big: 9 },
  };
  const FOES = ['wolf', 'lurker', 'howler', 'brute'];

  const CARDS = {
    militia: { name: 'Volunteer Spears', short: 'Spears', type: 'Unit', unit: 'militia', count: 4, text: 'Line fighters who march straight ahead.', move: 'Brace: stops a big enemy.' },
    archers: { name: 'Volunteer Bows', short: 'Bows', type: 'Unit', unit: 'archer', count: 3, text: 'Archers who shoot the weakest enemy in range.', move: 'Volley: hits a bunched group.' },
    heavies: { name: 'Volunteer Mauls', short: 'Mauls', type: 'Unit', unit: 'heavy', count: 2, text: 'Breakers who head for elites and bosses.', move: 'Great Swing: hits all around when surrounded.' },
    knives:  { name: 'Volunteer Knives', short: 'Knives', type: 'Unit', unit: 'knives', count: 2, text: 'Assassins who slip around the edge to kill howlers.' },
    banner:  { name: 'Fallen Bannerman', short: 'Bannerman', type: 'Spirit', unit: 'banner', count: 1, text: 'A spirit who follows your largest group. Nearby allies deal +30% damage.' },
    mercy:   { name: "Merrith's Mercy", short: 'Mercy', type: 'Spell', text: 'Waits, then fully heals a regiment that drops below half health.' },
    rally:   { name: 'Rallying Cry', short: 'Rally', type: 'Spell', text: 'Waits until enemies reach midfield, then your army attacks faster for 8s.' },
  };
  const SKILLS = {
    bulwark: { name: 'Bulwark', text: '+35% health' },
    arm:     { name: 'Heavy Arm', text: '+35% damage' },
    return_: { name: 'Quick Return', text: 'Returns in 6s' },
    guard:   { name: 'Wide Guard', text: 'Draws wolves from farther away' },
    furnace: { name: 'Furnace Heart', text: 'Slowly repairs himself' },
  };
  const STARTER = ['militia', 'militia', 'militia', 'archers', 'heavies'];
  const MOVE_WAIT = 10, WAVE_EVERY = 20;
  /* duplicates empower a card; every 6 plays also strengthens it */
  const useLevel = uses => Math.min(10, Math.floor((uses || 0) / 6));
  const power = (rank, uses) => (1 + 0.12 * (rank || 0)) * (1 + 0.04 * useLevel(uses));

  function rand(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /* setup: { boss, deck: [card ids], ranks, uses, level, skills: [hero skill ids], bonusHp } */
  function create(seed, setup = {}) {
    const cfg = Object.assign({ boss: 0, deck: STARTER, ranks: {}, uses: {}, level: 1, skills: [], bonusHp: 0 }, setup);
    const B = BOSSES[cfg.boss], hp = 100 + cfg.bonusHp;
    const s = { v: 3, seed: seed | 0, cfg, phase: 'prep', t: 0, draw: [], hand: [], discard: [], offer: [], nextPick: PICK_EVERY, played: {},
      summoner: { hp, max: hp },
      boss: { hp: B.hp, max: B.hp, cd: 0, spawnT: 3, howlT: 22, bruteT: B.brute, packs: 0, howling: 0, atk: 0, stun: 0 },
      units: [], regiments: [], armed: [], rally: 0, heroT: 0, nextId: 1, events: [] };
    s.draw = shuffle(s, cfg.deck.map((id, uid) => ({ uid, id, tired: 0 })));
    s.hand = s.draw.splice(0, 5);
    return s;
  }
  /* reinforcements unlock at level 3 for Spears and Bows */
  const reinforced = (level, id) => level >= 3 && (id === 'militia' || id === 'archers');

  function addUnit(s, kind, x, y, extra) {
    const d = UNITS[kind], foe = FOES.includes(kind);
    const hp = kind === 'brute' ? T.bruteHp : foe ? d.hp * T.wolfHp : d.hp;
    let dmg = foe ? d.dmg * T.wolfDmg : d.dmg * T.ally;
    const u = Object.assign({ id: s.nextId++, kind, team: foe ? 'foe' : 'ally', x, y: clamp(y, 2, DEPTH - 2), hp, max: hp, dmg,
      cd: rand(s) * 0.5, reach: d.range + rand(s) * 4, atk: 0, moving: false, edge: 0, off: rand(s) * 80 }, extra);
    if (!foe) {
      let m = 1;
      if (extra && extra.card) m = power(s.cfg.ranks[extra.card], s.cfg.uses[extra.card]);
      u.hp *= m; u.max *= m; u.dmg *= m;
    }
    if (kind === 'adam') {
      const k = s.cfg.skills;
      if (k.includes('bulwark')) { u.hp *= 1.35; u.max *= 1.35; }
      if (k.includes('arm')) u.dmg *= 1.35;
    }
    if (kind === 'knives' || kind === 'lurker') u.edge = rand(s) < 0.5 ? 6 : DEPTH - 6;
    s.units.push(u);
    return u;
  }
  const say = (s, text, fx) => s.events.push(Object.assign({ type: 'msg', text }, fx));
  const living = (s, rid) => s.units.filter(u => u.regiment === rid && u.hp > 0);

  function summon(s, r, n) {
    const band = r.band;
    for (let i = 0; i < n; i++) addUnit(s, CARDS[r.card.id].unit, SPAWN_X - 14 + (i % 2) * 11 + rand(s) * 6, band - 18 + (i * 36 / Math.max(1, n)) + rand(s) * 8, { regiment: r.id, card: r.card.id });
  }
  function play(s, card) {
    const c = CARDS[card.id];
    s.played[card.id] = (s.played[card.id] || 0) + 1;
    if (!c.unit) { s.armed.push(card.id); say(s, `${c.name} is ready and waiting.`); return; }
    const n = c.count - card.tired;
    const r = { id: s.nextId++, card, name: c.name, size: n, band: 30 + rand(s) * (DEPTH - 60), moveT: 0,
      waves: reinforced(s.cfg.level, card.id) ? 2 : 0, waveT: WAVE_EVERY };
    s.regiments.push(r);
    summon(s, r, n);
    say(s, `${c.name} answer your call.`, { fx: 'summon', x: SPAWN_X, y: r.band });
  }

  function start(s, chosen) {
    const need = Math.min(3, s.hand.length);
    if (s.phase !== 'prep' || new Set(chosen).size !== need) return false;
    const picks = chosen.map(i => s.hand[i]);
    s.discard.push(...s.hand.filter((_, i) => !chosen.includes(i)));
    s.hand = []; s.phase = 'battle';
    addUnit(s, 'adam', SPAWN_X + 24, MID);
    picks.forEach(card => play(s, card));
    return true;
  }
  function offerCards(s) {
    if (s.draw.length < 3 && s.discard.length) s.draw.push(...shuffle(s, s.discard.splice(0)));
    s.offer = s.draw.splice(0, 3);
    if (s.offer.length) s.phase = 'pick';
  }
  function pick(s, i) {
    if (s.phase !== 'pick' || !s.offer[i]) return false;
    const card = s.offer[i];
    s.discard.push(...s.offer.filter((_, j) => j !== i));
    s.offer = []; s.phase = 'battle'; s.nextPick = s.t + PICK_EVERY;
    play(s, card);
    return true;
  }
  const cardsLeft = s => s.draw.length + s.discard.length + s.offer.length;
  function regimentTick(s, dt) {
    s.regiments = s.regiments.filter(r => {
      if (r.waves > 0) {
        r.waveT -= dt;
        if (r.waveT <= 0) {
          r.waves--; r.waveT = WAVE_EVERY;
          const n = Math.min(Math.ceil(r.size / 2), CARDS[r.card.id].count - r.card.tired);
          if (n > 0) { summon(s, r, n); say(s, `Reinforcements for ${r.name}.`, { fx: 'summon', x: SPAWN_X, y: r.band }); }
        }
      }
      if (living(s, r.id).length || r.waves > 0) return true;
      if (r.card.tired < CARDS[r.card.id].count) {
        s.discard.push(r.card);
        say(s, `${r.name} leave the field. The card returns with ${CARDS[r.card.id].count - r.card.tired}.`);
      } else say(s, `${r.name} are all exhausted. The card is out for this battle.`);
      return false;
    });
  }

  /* Special moves: one soldier does it, then is exhausted and leaves for the rest of the battle. */
  function specials(s, c, dt) {
    for (const r of s.regiments) {
      r.moveT = Math.max(0, r.moveT - dt);
      if (r.moveT > 0) continue;
      const id = r.card.id;
      if (id !== 'militia' && id !== 'archers' && id !== 'heavies') continue;
      for (const u of s.units) {
        if (u.regiment !== r.id || u.hp <= 0 || u.gone) continue;
        const around = (p, rad) => c.foes.filter(f => f.hp > 0 && dist(p, f) < rad);
        let done = null;
        if (id === 'militia') {
          const brute = c.brutes.find(f => f.hp > 0 && dist(u, f) < 34);
          if (brute) { brute.stun = 3; brute.hp -= 30 * u.dmg / 8; done = { name: 'Brace', x: brute.x, y: brute.y, rad: 20 }; }
          else if (c.boss && c.boss.x - u.off - u.x < 30 && s.boss.stun <= 0) { s.boss.stun = 3; hurt(s, c.boss, 30 * u.dmg / 8); done = { name: 'Brace', x: c.boss.x, y: u.y, rad: 24 }; }
        } else if (id === 'archers') {
          const mid = c.foes.find(f => f.hp > 0 && dist(u, f) <= u.reach && around(f, 40).length >= 3);
          if (mid) { around(mid, 40).forEach(f => { f.hp -= u.dmg * 2.6; }); done = { name: 'Volley', x: mid.x, y: mid.y, rad: 40 }; }
        } else if (around(u, 36).length >= 3) {
          around(u, 36).forEach(f => { f.hp -= u.dmg * 2.2; }); done = { name: 'Great Swing', x: u.x, y: u.y, rad: 36 };
        }
        if (done) {
          u.gone = true; r.card.tired++; r.moveT = MOVE_WAIT;
          say(s, `${done.name}! One of your ${CARDS[id].short} is exhausted.`, { fx: 'move', x: done.x, y: done.y, rad: done.rad, ux: u.x, uy: u.y });
          break;
        }
      }
    }
    s.units = s.units.filter(u => !u.gone);
  }

  const dist = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.2);
  function nearest(u, list, max = Infinity) {
    let t = null, best = max;
    for (const e of list) { if (e.hp <= 0) continue; const d = dist(u, e); if (d < best) { best = d; t = e; } }
    return t;
  }

  /* Each role returns { target } to attack, and/or { go: {x, y} } to walk toward when nothing is in reach. */
  function think(s, u, c) {
    const bossT = c.boss, front = c.front;
    const inReach = nearest(u, c.foes, u.reach);
    if (c.defenders.has(u.id)) {
      const e = nearest(u, c.intruders);
      if (e) return { target: e };
    }
    const bossNear = bossT && dist(u, bossT) <= u.reach ? bossT : null;
    switch (u.kind) {
      case 'militia': {
        const e = nearest(u, c.foes.filter(f => f.kind !== 'lurker' || dist(u, f) < 60), 95); // lurkers are hard to spot
        if (e) return { target: e };
        if (bossT && bossT.x - u.x < 110) return { target: bossT };
        return { go: { x: W, y: u.y } };
      }
      case 'archer': {
        let weak = null;
        for (const e of c.foes) if (e.hp > 0 && dist(u, e) <= u.reach && (!weak || e.hp < weak.hp)) weak = e;
        if (weak) return { target: weak };
        if (bossNear) return { target: bossNear };
        const limit = c.melee ? front - 46 : W;
        if (u.x < limit) return { go: { x: Math.min(limit, bossT ? bossT.x : W), y: u.y } };
        const e = nearest(u, c.foes, 170);
        return e ? { go: { x: Math.min(e.x, limit), y: e.y } } : {};
      }
      case 'heavy': {
        const big = nearest(u, c.brutes, 330) || bossT;
        if (big && dist(u, big) <= u.reach) return { target: big };
        if (inReach && (inReach.kind === 'brute' || u.hp < u.max * 0.6)) return { target: inReach };
        return big ? { go: big } : (inReach ? { target: inReach } : { go: { x: W, y: u.y } });
      }
      case 'knives': {
        const prey = nearest(u, c.howlers);
        const goal = prey || bossT;
        if (prey && dist(u, prey) <= u.reach) return { target: prey };
        if (goal && Math.abs(goal.x - u.x) > 80) return { go: { x: goal.x, y: u.edge }, edge: true };
        if (prey) return { go: prey };
        const e = nearest(u, c.foes, 60);
        return e ? { target: e } : (bossT ? { target: bossT } : {});
      }
      case 'banner': {
        if (inReach) return { target: inReach };
        if (c.crowd) return { go: { x: c.crowd.x - 16, y: c.crowd.y } };
        return { go: { x: Math.min(front, 300), y: MID } };
      }
      case 'adam': {
        if (inReach) return { target: inReach };
        let threat = null;
        for (const e of c.foes) if (e.hp > 0 && e.kind !== 'lurker' && e.x < front + 90 && (!threat || e.x < threat.x)) threat = e;
        if (threat) return { target: threat };
        if (bossT && bossT.x - u.x < 120) return { target: bossT };
        return { go: { x: c.melee > 1 ? front : W, y: MID } };
      }
      default: { /* wolves */
        const summ = c.summ;
        const adam = c.adam;
        if (adam && dist(u, adam) < c.guard) return { target: adam };
        if (u.kind === 'lurker') {
          if (u.x > 150) { const e = nearest(u, c.allies, u.reach); return e ? { target: e } : { go: { x: 130, y: u.edge }, edge: true }; }
          const e = nearest(u, c.allies, 40);
          return { target: e || summ };
        }
        if (u.kind === 'howler') {
          if (inReachOf(u, c.allies)) return { target: inReachOf(u, c.allies) };
          const hold = c.allyFront + 130;
          if (u.x > hold + 8) return { go: { x: hold, y: u.y } };
          if (!c.allies.length) return { target: summ };
          return {};
        }
        const e = nearest(u, c.allies, u.kind === 'brute' ? 130 : 95);
        if (e) return { target: e };
        if (u.x - summ.x < 130) return { target: summ };
        return { go: { x: summ.x, y: u.y } };
      }
    }
  }
  const inReachOf = (u, list) => nearest(u, list, u.reach);

  function walk(u, goal, speed, dt, edge) {
    let dx = goal.x - u.x, dy = goal.y - u.y;
    if (edge && Math.abs(dy) > 6) dx = Math.sign(dx) * Math.min(Math.abs(dx), Math.abs(dy) * 0.8); // reach the edge first
    const d = Math.hypot(dx, dy);
    if (d < 1) return false;
    const m = Math.min(d, speed * dt);
    u.x = clamp(u.x + dx / d * m, SUMMONER_X, BOSS_X - 22);
    u.y = clamp(u.y + dy / d * m, 2, DEPTH - 2);
    return true;
  }

  function hurt(s, target, amount) {
    if (target.boss) s.boss.hp = Math.max(0, s.boss.hp - amount);
    else if (target.summoner) { s.summoner.hp = Math.max(0, s.summoner.hp - amount); s.events.push({ type: 'summonerHit' }); }
    else target.hp -= amount;
  }

  function bossActs(s, dt) {
    const b = s.boss, B = BOSSES[s.cfg.boss];
    b.howling = Math.max(0, b.howling - dt); b.atk = Math.max(0, b.atk - dt); b.stun = Math.max(0, b.stun - dt);
    b.spawnT -= dt;
    if (b.spawnT <= 0) {
      const n = B.wolves + Math.floor(b.packs / B.grow), y = 30 + rand(s) * (DEPTH - 60), k = b.packs + 1;
      for (let i = 0; i < n; i++) addUnit(s, 'wolf', BOSS_X - 60 + rand(s) * 30, y - 24 + rand(s) * 48);
      if (B.lurk && s.t >= LURK_FROM && k % B.lurk === 0) addUnit(s, 'lurker', BOSS_X - 50, rand(s) < 0.5 ? 6 : DEPTH - 6);
      if (B.howl && k % B.howl === 0) addUnit(s, 'howler', BOSS_X - 40, y);
      b.packs++; b.spawnT = B.every;
      say(s, 'A wolf pack comes out of the Fog.', { fx: 'pack', x: BOSS_X - 45, y });
    }
    if (B.brute) {
      b.bruteT -= dt;
      if (b.bruteT <= 0) { b.bruteT = B.brute; addUnit(s, 'brute', BOSS_X - 55, MID); say(s, 'An elite brute steps out of the Fog.', { fx: 'elite', x: BOSS_X - 55, y: MID }); }
    }
    if (B.roar) {
      b.howlT -= dt;
      if (b.howlT <= 0) { b.howlT = 24; b.howling = 6; say(s, `The ${B.name} howls. Its pack speeds up.`, { fx: 'howl', x: BOSS_X, y: MID }); }
    }
    b.cd -= dt;
    if (b.cd <= 0 && b.hp > 0 && b.stun <= 0) {
      const near = s.units.filter(u => u.team === 'ally' && u.hp > 0 && u.x > BOSS_X - 115 && Math.abs(u.y - MID) < 70).slice(0, 3);
      if (near.length) { near.forEach(u => { u.hp -= B.bite; }); b.cd = 1.6; b.atk = 0.3; }
    }
  }

  function spells(s) {
    if (s.armed.includes('mercy')) {
      for (const r of s.regiments) {
        const L = living(s, r.id);
        if (!L.length || L.length * 2 < r.size) continue;
        if (L.reduce((a, u) => a + u.hp, 0) < 0.5 * L.reduce((a, u) => a + u.max, 0)) {
          const extra = power(s.cfg.ranks.mercy, s.cfg.uses.mercy);
          L.forEach(u => { u.hp = u.max * extra; });
          s.armed.splice(s.armed.indexOf('mercy'), 1);
          say(s, `Merrith's Mercy heals ${r.name}.`, { fx: 'heal', x: L[0].x, y: L[0].y });
          break;
        }
      }
    }
    if (s.armed.includes('rally') && s.units.some(u => u.team === 'foe' && u.x < W / 2) && s.units.some(u => u.team === 'ally')) {
      s.rally = 8 * power(s.cfg.ranks.rally, s.cfg.uses.rally);
      s.armed.splice(s.armed.indexOf('rally'), 1);
      say(s, 'Rallying Cry! Your army attacks faster.', { fx: 'rally', x: W / 2, y: MID });
    }
  }

  function context(s) {
    const allies = s.units.filter(u => u.team === 'ally'), foes = s.units.filter(u => u.team === 'foe');
    const melee = allies.filter(u => u.kind === 'militia' || u.kind === 'heavy' || u.kind === 'adam');
    const xs = melee.map(u => u.x).sort((a, b) => b - a);
    const front = xs.length ? xs[Math.floor(xs.length * 0.2)] : 200;
    let crowd = null, most = 0;
    for (const r of s.regiments) {
      if (r.card.id === 'banner') continue;
      const L = allies.filter(u => u.regiment === r.id);
      if (L.length > most) { most = L.length; crowd = { x: L.reduce((a, u) => a + u.x, 0) / L.length, y: L.reduce((a, u) => a + u.y, 0) / L.length }; }
    }
    /* foes near the Summoner: Adam and nearby fighters turn back; if too few are near, the closest others do too */
    const intruders = foes.filter(f => f.x < DANGER), defenders = new Set();
    if (intruders.length) {
      const gapTo = a => Math.min(...intruders.map(f => dist(a, f)));
      const able = allies.map(a => ({ a, d: gapTo(a) })).sort((p, q) => p.d - q.d);
      const wanted = Math.max(3, intruders.length * 2);
      for (const { a, d } of able) if (a.kind === 'adam' || d < 220 || (defenders.size < wanted && a.kind !== 'archer')) defenders.add(a.id);
    }
    return { intruders, defenders, allies, foes, front, crowd, melee: xs.length, allyFront: xs.length ? front : SPAWN_X, guard: s.cfg.skills.includes('guard') ? 95 : 58,
      brutes: foes.filter(u => u.kind === 'brute'), howlers: foes.filter(u => u.kind === 'howler'),
      adam: allies.find(u => u.kind === 'adam'), banners: allies.filter(u => u.kind === 'banner'),
      boss: s.boss.hp > 0 ? { boss: true, x: BOSS_X - 34, y: MID, hp: s.boss.hp } : null,
      summ: { summoner: true, x: SUMMONER_X + 8, y: MID, hp: s.summoner.hp } };
  }

  function step(s) {
    if (s.phase !== 'battle') return;
    const dt = STEP;
    s.t += dt;
    s.rally = Math.max(0, s.rally - dt);
    bossActs(s, dt);
    const c = context(s);
    specials(s, c, dt);
    for (const u of s.units) {
      if (u.hp <= 0) continue;
      const d = UNITS[u.kind], ally = u.team === 'ally';
      const howled = !ally && (s.boss.howling > 0 || (u.kind !== 'howler' && c.howlers.some(h => h.hp > 0 && dist(h, u) < 120)));
      if (u.stun > 0) { u.stun -= dt; u.atk = 0; u.moving = false; continue; }
      const haste = howled ? 1.35 : ally && s.rally > 0 ? 1.5 : 1;
      u.cd -= dt * haste; u.atk = Math.max(0, u.atk - dt); u.moving = false;
      const plan = think(s, u, c);
      let t = plan.target;
      /* each fighter takes its own spot along the boss's wide front */
      if (t && t.boss) t = { boss: true, x: t.x - u.off, y: clamp(u.y, SIM_LO, SIM_HI) };
      if (t) {
        /* the boss is wide, so anyone level with its body can reach it */
        const gap = t.boss ? Math.max(0, t.x - u.x) + Math.abs(u.y - t.y) : t.summoner ? Math.max(0, u.x - t.x) + Math.max(0, Math.abs(u.y - MID) - 30) : dist(u, t) - (UNITS[t.kind].big || 0);
        if (gap <= u.reach) {
          if (u.cd <= 0) {
            let dmg = u.dmg;
            if (ally && u.kind !== 'banner' && c.banners.some(f => f.hp > 0 && dist(f, u) < 75)) dmg *= 1.3;
            hurt(s, t, dmg); u.cd = d.cd; u.atk = 0.22;
            if (u.kind === 'archer') s.events.push({ type: 'arrow', x: u.x, y: u.y, tx: t.x, ty: t.y });
          }
        } else u.moving = walk(u, t, d.speed * haste, dt);
      } else if (plan.go) u.moving = walk(u, plan.go, d.speed * haste, dt, plan.edge);
    }
    /* keep bodies from stacking on one spot */
    const by = s.units.slice().sort((a, b) => a.x - b.x);
    for (let i = 0; i < by.length; i++) for (let j = i + 1; j < by.length && by[j].x - by[i].x < 7; j++) {
      const a = by[i], b = by[j];
      if (a.team === b.team && Math.abs(a.y - b.y) < 8) { const p = (a.y <= b.y ? 1 : -1) * 16 * dt; a.y = clamp(a.y - p, 2, DEPTH - 2); b.y = clamp(b.y + p, 2, DEPTH - 2); }
    }
    for (const u of s.units) {
      if (u.hp > 0) continue;
      s.events.push({ type: 'death', x: u.x, y: u.y, team: u.team });
      if (u.kind === 'adam') { s.heroT = s.cfg.skills.includes('return_') ? 6 : 10; say(s, `Adam falls. He will stand again in ${s.heroT}s.`, { fx: 'herofall', x: u.x, y: u.y }); }
      if (u.kind === 'brute') say(s, 'The elite brute falls.', { fx: 'elitefall', x: u.x, y: u.y });
    }
    s.units = s.units.filter(u => u.hp > 0);
    if (s.heroT > 0) { s.heroT -= dt; if (s.heroT <= 0) { addUnit(s, 'adam', SPAWN_X, MID); say(s, 'Adam stands again.', { fx: 'summon', x: SPAWN_X, y: MID }); } }
    const hero = s.units.find(u => u.kind === 'adam');
    if (hero && s.cfg.skills.includes('furnace')) hero.hp = Math.min(hero.max, hero.hp + hero.max * 0.015 * dt);
    regimentTick(s, dt);
    spells(s);
    if (s.boss.hp <= 0) s.phase = 'won';
    else if (s.summoner.hp <= 0) s.phase = 'lost';
    else if (s.t >= s.nextPick - 1e-9) {
      if (cardsLeft(s) > 0) offerCards(s); else s.nextPick = s.t + PICK_EVERY;
    }
  }

  return { T, W, DEPTH, MID, SUMMONER_X, BOSS_X, STEP, PICK_EVERY, UNITS, CARDS, BOSSES, SKILLS, STARTER, create, start, pick, step, cardsLeft, reinforced, useLevel };
})();
if (typeof module !== 'undefined') module.exports = SIM;
