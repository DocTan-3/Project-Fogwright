/* The run around the battles: acts, stages, story pages, rewards, events, packs, and what carries over between runs. No DOM.
   A run: story pages -> map -> stage battle -> pick 1 of 3 rewards -> ... each place is two lieutenant stages and a boss;
   after a boss: choose Adam's new skill, story pages, an event. The Summoner's health carries over between stages.
   When she falls the run ends: Merrith puts her spirit in a new claimed, Grace buys blessings, and a new run begins.
   Between runs these carry over: level (with a reward at each), Grace and blessings. */
const ACT = (() => {
  const S = typeof SIM !== 'undefined' ? SIM : require('./sim.js');
  const ST = typeof STORY !== 'undefined' ? STORY : require('./story.js');
  /* 20 levels; each needs a little more than the last */
  const LEVEL_XP = Array.from({ length: 20 }, (_, i) => Math.round(i * 50 + i * i * 10));
  const level = xp => LEVEL_XP.filter(n => xp >= n).length;
  /* what each level gives, for good */
  const LEVEL_REWARDS = { 2: "Spells unlock: Merrith's Mercy joins your starting deck, and spell cards can be found.", 3: 'Spears and Bows bring two waves of reinforcements.',
    4: 'Structures unlock: structure cards can be found and gained from choices.', 5: '+10 starting health, and Volunteer Knives can be found.',
    6: 'Spirits unlock: spirit cards can be found and gained from choices.', 7: '+10 starting health.', 8: 'Rewards offer four choices.',
    9: 'Each run starts with a free upgrade.', 10: '+10 starting health.',
    11: 'Volunteer Spears start every run one strength stronger.', 12: '+10 starting health.', 13: 'Volunteer Bows start every run one strength stronger.',
    14: 'Resting heals 10% more.', 15: '+10 starting health.', 16: 'Volunteer Mauls start every run one strength stronger.',
    17: 'The first pick of every battle comes 3 seconds sooner.', 18: '+10 starting health.', 19: 'Each run starts with a second free upgrade.',
    20: 'Each run starts with a skill for Adam, of your choice.' };
  /* card types unlock with level; story choices pick the theme (pack), but a card only comes once its type is unlocked */
  const TYPE_LEVEL = { Unit: 1, Spell: 2, Structure: 4, Spirit: 6 };
  const typeOpen = (meta, id) => level(meta.xp) >= (TYPE_LEVEL[S.CARDS[id].type] || 1);
  /* Merrith's blessings, bought with Grace between runs */
  const BLESSINGS = [
    { id: 'thread', name: "Merrith's Thread", text: '+8 starting health.', cost: [2, 4, 6, 9, 12] },
    { id: 'kind', name: 'Kind Hands', text: 'Resting heals 45% of your health instead of 30%.', cost: [3] },
    { id: 'swift', name: 'Swift Answer', text: 'The first pick of every battle comes 5 seconds sooner.', cost: [3] },
    { id: 'veterans', name: 'Veterans', text: 'Volunteer Spears start every run one strength stronger.', cost: [4] },
    { id: 'steady', name: 'Steady Call', text: 'Keep 4 of your 5 starting cards instead of 3.', cost: [6] },
    { id: 'foresight', name: 'Foresight', text: 'Rewards offer one more choice.', cost: [7] },
  ];
  const blessed = (meta, id) => (meta.blessings || {})[id] || 0;

  /* the old Act 1 events, now on the Old Front in Act 3 */
  const WOLF_EVENTS = [
    { title: 'A torn banner', art: ['banner'], text: 'A spirit still stands in the trench, holding what is left of his colours.', choices: [
      { label: 'Call him back', gain: 'The Fallen Bannerman joins your deck.', effect: 'card:banner' },
      { label: 'Let him rest', gain: 'You heal 20 health.', effect: 'hp:+20' } ] },
    { title: 'The bridge at Gunhill', art: ['adam'], text: 'Adam stops at a narrow bridge and looks at it for a long while.', choices: [
      { label: 'Ask what he remembers', gain: 'Choose a skill for Adam.', effect: 'skill' },
      { label: 'Cross and arm the Mauls', gain: 'Mauls grow stronger.', effect: 'card:heavies' } ] },
    { title: 'Voices in the mud', art: ['militia'], text: 'Survivors crawl out of the Sunken Field. Some can still hold a spear.', choices: [
      { label: 'Rally them', gain: 'Another Spears card joins your deck.', effect: 'deck:militia' },
      { label: 'Have them fletch arrows', gain: 'Bows grow stronger.', effect: 'card:archers' } ] },
  ];
  const ban = ST.acts[0], fords = ST.acts.find(x => x.id === 'fords');
  /* Act 3 (the Drowning) is not written yet; after Act 2 the run skips ahead to Act 4 */
  const ACTS = [
    { id: 'prologue', name: 'Prologue', title: 'The waystone camp', intro: ST.prologue, battles: [Object.assign({ id: 'drill' }, ST.training)], events: [], outro: [] },
    { id: 'ban', name: ban.name, title: 'The Ban', intro: ban.intro, battles: ban.battles, events: ban.events, outro: ban.outro },
    ...(fords ? [{ id: 'fords', name: fords.name, title: 'The Ford Wars', summoner: 'summoner_ruadhan', intro: fords.intro, battles: fords.battles, events: fords.events, outro: fords.outro }] : []),
    { id: 'greys', name: 'Act 4: The Old Front greys', title: 'The Old Front', intro: [
        { art: ['summoner', 'adam'], kicker: 'Act 3 is still being written', title: 'Years later', body: [
          'The Drowning is not told yet: the war dam, and the young Fog born at the Sunken Field. For now the story skips ahead to the Old Front.',
          'Merrith has called your spirit into a new claimed. Adam is still here, with more brass in him than before.' ] },
        { art: ['adam', 'wolf'], kicker: 'Act 4', title: 'The Old Front greys', body: [
          'The trenches of the Old Front are empty of soldiers now. Something else fills them: a grey haze, and shapes in it that remember wolves.',
          'Adam looks at the haze for a long time. "I have seen this before," he says. "Smaller."' ] } ],
      battles: ['alpha', 'elder', 'matriarch', 'boss'].map(id => ({ id, before: [], after: [] })), events: WOLF_EVENTS, outro: [] },
  ];
  const actOf = run => ACTS[run.act];
  const placeOf = run => actOf(run).battles[run.battle];
  /* the stages of a place: its lieutenants (more in later places), then the boss; the drill is one stage */
  const stagesOf = place => { const out = []; for (let i = 1; S.BOSS_INDEX[`${place.id}_${i}`] != null; i++) out.push(`${place.id}_${i}`); return [...out, place.id]; };
  const stageId = run => stagesOf(placeOf(run))[run.step];
  const bossIndex = run => S.BOSS_INDEX[stageId(run)];
  const isBossStage = run => run.step === stagesOf(placeOf(run)).length - 1;

  /* themed packs: which pack cards a run can find, given its choices */
  const PACK_CARDS = Object.entries(ST.packs).flatMap(([pack, p]) => p.cards.map(c => ({ id: c.id, pack, need: c.need || 1 })));
  const packLevel = (run, pack) => run.packs[pack] || 0;
  const openCards = run => PACK_CARDS.filter(c => S.CARDS[c.id] && packLevel(run, c.pack) >= c.need).map(c => c.id);
  /* cards rewards can offer: the starting three, those unlocked by level, and the open pack cards */
  function cardPool(meta, run) {
    const pool = ['militia', 'archers', 'heavies', 'mercy', 'rally', 'banner'];
    if (level(meta.xp) >= 5) pool.push('knives');
    return pool.concat(openCards(run)).filter(id => typeOpen(meta, id));
  }

  function newMeta() { return { xp: 0, claimed: 1, notices: [], grace: 0, blessings: {}, prologueDone: false, runs: 0, best: '' }; }
  /* notices wait here until the player confirms each one */
  const note = (list, art, title, text) => list.push({ art, title, text });
  function flush(meta, run) { (meta.notices = meta.notices || []).push(...(run.notices || []).splice(0)); }
  const maxHpOf = meta => 100 + 8 * blessed(meta, 'thread') + 10 * [5, 7, 10, 12, 15, 18].filter(l => level(meta.xp) >= l).length;
  function newRun(meta, seed) {
    const run = { seed: seed | 0, act: meta.prologueDone ? 1 : 0, battle: 0, step: 0, deck: S.STARTER.slice(), ranks: {}, plus: {}, kws: {}, skills: [],
      hp: maxHpOf(meta), maxHp: maxHpOf(meta), packs: {}, flags: [], stage: 'map', pages: [], then: 'map',
      offers: null, skillOffers: null, note: '', grace: 0, won: 0, xp: 0 };
    if (level(meta.xp) >= 2) run.deck.push('mercy');
    const lv = level(meta.xp);
    if (blessed(meta, 'veterans')) run.ranks.militia = 1;
    [[11, 'militia'], [13, 'archers'], [16, 'heavies']].forEach(([l, id]) => { if (lv >= l) run.ranks[id] = (run.ranks[id] || 0) + 1; });
    const gifts = (lv >= 9) + (lv >= 19), said = [];
    for (let g = 0; g < gifts; g++) { const o = upgradeOffers(meta, run, 1)[0]; if (o) said.push(take(meta, run, o)); }
    if (said.length) run.note = 'Gifts for the road: ' + said.join(' ');
    if (lv >= 20) run.skillStart = true;
    pages(run, [...actOf(run).intro, ...(placeOf(run).before || [])], 'map');
    return run;
  }
  /* show these pages, then go on to `then` */
  function pages(run, list, then) {
    run.pages = (list || []).slice(); run.then = then;
    if (run.pages.length) run.stage = 'story'; else proceed(run, then);
  }
  function turnPage(run) { run.pages.shift(); if (!run.pages.length) proceed(run, run.then); }
  function proceed(run, then) {
    const act = actOf(run);
    if (run.skillStart && then === 'map') { run.skillStart = false; run.skillOffers = skillChoices(run); run.afterSkill = 'map'; run.stage = 'skill'; return; }
    if (then === 'next') { run.battle++; run.step = 0; return pages(run, placeOf(run).before, 'map'); }
    if (then === 'actEnd') return pages(run, act.outro, 'nextAct');
    if (then === 'nextAct') {
      if (run.act + 1 >= ACTS.length) { run.stage = 'done'; return; }
      run.act++; run.battle = 0; run.step = 0;
      return pages(run, [...actOf(run).intro, ...(placeOf(run).before || [])], 'map');
    }
    run.stage = then;
  }
  function rand(run) {
    run.seed = (run.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(run.seed ^ (run.seed >>> 15), 1 | run.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const pickOne = (run, list) => list[Math.floor(rand(run) * list.length)];
  /* choices that come back in battle: flag -> the battle it changes, the foes it adds and what the banner says */
  const CONSEQUENCES = [
    { flag: 'redhook_powder', battle: 'keep', foes: ['brute_h'], text: 'Redhook\'s raiders bring the powder you left on the road, and an extra enforcer.' },
    { flag: 'turncoat', battle: 'leap', foes: ['f_hound', 'f_hound'], text: 'The clans heard you spared the knights. Two more packs of hounds run with Cathal.' },
    { flag: 'clan_silver', battle: 'copper', foes: ['f_gunner', 'f_gunner'], text: 'Varga sold the clans\' enemies more guns with the silver you brought.' },
    { flag: 'marshal_guns', battle: 'trench', foes: ['f_gunner', 'f_knight'], text: 'The Lord-Marshal bought the same guns from Copperhythe.' },
    { flag: 'defied', battle: 'barrows', foes: ['rival', 'rival'], text: 'Two claimed of other gods stand with Father Callow. They have not forgotten Hangman\'s Rise.' },
  ];
  const setup = (meta, run) => {
    const id = stageId(run), hit = CONSEQUENCES.filter(c => c.battle === id && run.flags.includes(c.flag));
    return { boss: bossIndex(run), deck: run.deck.slice(), ranks: { ...run.ranks }, plus: { ...run.plus }, kws: clone(run.kws),
      level: level(meta.xp), skills: run.skills.slice(), hp: run.hp, maxHp: run.maxHp, bonusHp: 0,
      firstPick: (blessed(meta, 'swift') ? 5 : 0) + (level(meta.xp) >= 17 ? 3 : 0), keep: blessed(meta, 'steady') ? 4 : 3,
      extraFoes: hit.flatMap(c => c.foes), extraText: hit.map(c => c.text).join(' ') };
  };
  const clone = o => JSON.parse(JSON.stringify(o));

  /* a card you already have grows stronger instead of joining again; a new one joins the deck */
  function give(run, id, meta) {
    if (meta && !typeOpen(meta, id)) {
      const u = pickOne(run, units(run)); run.ranks[u] = (run.ranks[u] || 0) + 1;
      return `${S.CARDS[id].name} needs ${S.CARDS[id].type}s (level ${TYPE_LEVEL[S.CARDS[id].type]}). For now, ${S.CARDS[u].name} grow stronger instead.`;
    }
    if (run.deck.includes(id) && S.CARDS[id].unit) { run.ranks[id] = (run.ranks[id] || 0) + 1; return `You already have ${S.CARDS[id].name}: they grow stronger instead (strength ${run.ranks[id]}).`; }
    run.deck.push(id);
    return `${S.CARDS[id].name} joins your deck.`;
  }
  /* rewards: pick 1 of 3 (4 with Foresight or at level 10) */
  const units = run => [...new Set(run.deck.filter(id => S.CARDS[id].unit))];
  function upgradeOffers(meta, run, n) {
    const all = [];
    for (const id of units(run)) {
      const c = S.CARDS[id];
      if ((run.plus[id] || 0) < 2 && c.count <= 4) all.push({ kind: 'plus', id });
      if ((run.ranks[id] || 0) < 4) all.push({ kind: 'str', id });
      if (c.bonus && !(run.kws[id] || []).includes(c.bonus) && !S.UNITS[c.unit].kw.includes(c.bonus)) all.push({ kind: 'kw', id, kw: c.bonus });
    }
    /* prefer upgrades for different cards */
    const out = [];
    while (out.length < n && all.length) {
      const fresh = all.filter(o => !out.some(x => x.id === o.id)), from = fresh.length ? fresh : all, o = from[Math.floor(rand(run) * from.length)];
      out.push(o); all.splice(all.indexOf(o), 1);
    }
    return out;
  }
  function makeOffers(meta, run) {
    const n = 3 + (blessed(meta, 'foresight') ? 1 : 0) + (level(meta.xp) >= 8 ? 1 : 0), pool = cardPool(meta, run), out = [];
    const fresh = pool.filter(id => !run.deck.includes(id));
    out.push({ kind: 'card', id: pickOne(run, fresh.length && rand(run) < .7 ? fresh : pool) });
    if (run.hp < run.maxHp * .7) out.push({ kind: 'rest' });
    out.push(...upgradeOffers(meta, run, n - out.length).filter(u => !out.some(x => x.id === u.id)));
    if (out.length < n) out.push(...upgradeOffers(meta, run, n - out.length).filter(u => !out.some(x => x.kind === u.kind && x.id === u.id)));
    while (out.length < n) { const id = pickOne(run, pool); if (!out.some(o => o.kind === 'card' && o.id === id)) out.push({ kind: 'card', id }); else break; }
    return out;
  }
  const restHeal = (meta, run) => Math.round(run.maxHp * ((blessed(meta, 'kind') ? .45 : .3) + (level(meta.xp) >= 14 ? .1 : 0)));
  /* how an offer reads on its button */
  function offerText(meta, run, o) {
    const c = o.id && S.CARDS[o.id];
    if (o.kind === 'card') return run.deck.includes(o.id) && c.unit ? { title: c.name, lines: [`You have it: strength +1 (+12%)`] } : { title: c.name, lines: [`New ${c.type.toLowerCase()} for your deck`] };
    if (o.kind === 'plus') return { title: `${c.short}: +1 soldier`, lines: [`${S.countOf(run, o.id)} → ${S.countOf(run, o.id) + 1} soldiers`] };
    if (o.kind === 'str') return { title: `${c.short}: strength +1`, lines: ['+12% health and damage'] };
    if (o.kind === 'kw') return { title: `${c.short}: + ${S.KEYWORDS[o.kw].name}`, lines: [S.KEYWORDS[o.kw].text] };
    if (o.kind === 'rest') return { title: 'Rest', lines: [`Heal ${Math.min(restHeal(meta, run), run.maxHp - run.hp)} health`] };
    return { title: '?', lines: [] };
  }
  function take(meta, run, o) {
    if (o.kind === 'card') return give(run, o.id, meta);
    if (o.kind === 'plus') { run.plus[o.id] = (run.plus[o.id] || 0) + 1; return `${S.CARDS[o.id].name} bring one more soldier.`; }
    if (o.kind === 'str') { run.ranks[o.id] = (run.ranks[o.id] || 0) + 1; return `${S.CARDS[o.id].name} grow stronger.`; }
    if (o.kind === 'kw') { (run.kws[o.id] = run.kws[o.id] || []).push(o.kw); return `${S.CARDS[o.id].name} gain ${S.KEYWORDS[o.kw].name}.`; }
    if (o.kind === 'rest') { const h = restHeal(meta, run); run.hp = Math.min(run.maxHp, run.hp + h); return 'You rest and heal.'; }
    return '';
  }
  /* Adam's skills: after each boss you choose one of three */
  function skillChoices(run) {
    const open = Object.keys(S.SKILLS).filter(k => !run.skills.includes(k)), out = [];
    while (out.length < 3 && open.length) out.push(open.splice(Math.floor(rand(run) * open.length), 1)[0]);
    return out;
  }

  /* call once when a battle ends */
  function finish(meta, run, battle) {
    run.notices = run.notices || [];
    const won = battle.phase === 'won', boss = isBossStage(run), training = S.BOSSES[battle.cfg.boss].training;
    const gained = training ? 30 : won ? (boss ? 40 + 15 * run.battle + 30 * (run.act - 1) : 15 + 5 * run.battle) : 10;
    /* experience is banked in the run; the Summoner's level only changes when the run ends */
    run.xp = (run.xp || 0) + gained;
    const lines = [`+${gained} experience (${run.xp} this run).`];
    run.hp = Math.max(0, Math.round(battle.summoner.hp));
    if (!won) {
      run.stage = 'lost'; endRun(meta, run); run.report = lines; flush(meta, run); return;
    }
    run.won += boss ? 2 : 1;
    if (training) meta.prologueDone = true;
    run.offers = makeOffers(meta, run);
    run.skillOffers = boss && !training ? (run.flags.includes('silent') ? [] : skillChoices(run)) : null;
    if (boss && run.flags.includes('silent')) { run.flags.splice(run.flags.indexOf('silent'), 1); lines.push('Merrith is silent. Adam learns nothing this time.'); }
    run.report = lines;
    run.stage = 'reward';
    flush(meta, run);
  }
  function takeReward(meta, run, i) {
    run.note = take(meta, run, run.offers[i]); run.offers = null;
    if (run.skillOffers && run.skillOffers.length) { run.stage = 'skill'; return; }
    afterReward(run);
  }
  function takeSkill(run, i) {
    const k = run.skillOffers[i]; run.skills.push(k); run.skillOffers = null;
    run.note = `Adam remembers ${S.SKILLS[k].name}.`;
    if (run.afterSkill) { const to = run.afterSkill; run.afterSkill = null; return proceed(run, to); }
    afterReward(run);
  }
  function afterReward(run) {
    const act = actOf(run), lastPlace = run.battle >= act.battles.length - 1;
    if (!isBossStage(run)) { run.step++; run.stage = 'map'; return; }
    pages(run, placeOf(run).after, lastPlace ? 'actEnd' : act.events[run.battle] ? 'event' : 'next');
  }
  const eventOf = run => actOf(run).events[run.battle];
  /* which card a 'lose' effect takes: decided from the run's seed without using it up, so the choice can name it */
  function lossOf(run, v) {
    if (run.deck.length <= 4) return null;
    if (v !== 'any') return run.deck.includes(v) ? v : null;
    const pool = run.deck.filter((id, i) => i < run.deck.length - 1 && id !== 'mercy');
    return pool.length ? pool[((run.seed >>> 0) * 2654435761 >>> 0) % pool.length] : null;
  }
  /* what a choice does, as short lines for the choice buttons: { good, text } */
  const FLAG_COST = { turncoat: 'Cathal gets two more packs of hounds', clan_silver: 'Varga gets two more gunners', marshal_guns: 'The Lord-Marshal gets guns and a knight', redhook_powder: 'Redhook gets an extra enforcer', defied: 'Two rival claimed join Father Callow', silent: 'Adam learns nothing from your next boss' };
  function outcomes(effect, meta, run) {
    const out = [];
    for (const tag of (effect || '').split(';').filter(Boolean)) {
      const [k, v] = tag.split(':');
      if (k === 'pack') out.push({ good: true, text: `Opens ${ST.packs[v].name} cards (${ST.packs[v].name} rewards can appear)` });
      else if (k === 'card' && S.CARDS[v]) out.push({ good: true, card: v, text: meta && !typeOpen(meta, v) ? `Card: ${S.CARDS[v].name} (needs level ${TYPE_LEVEL[S.CARDS[v].type]}; until then a card grows stronger)` : `Card: ${S.CARDS[v].name}` });
      else if (k === 'deck' && S.CARDS[v]) out.push({ good: true, text: `Card: another ${S.CARDS[v].short}` });
      else if (k === 'skill') out.push({ good: true, text: 'Adam learns a skill' });
      else if (k === 'hp') { const n = parseInt(v, 10); out.push({ good: n > 0, text: n > 0 ? `Heal ${n} health` : `Lose ${-n} health` }); }
      else if (k === 'lose') { const id = run ? lossOf(run, v) : null; out.push(id ? { good: false, text: `Lose: ${S.CARDS[id].name}`, card: id } : { good: false, text: 'Lose a card' }); }
      else if (k === 'flag' && FLAG_COST[v]) out.push({ good: false, text: FLAG_COST[v] });
    }
    return out;
  }
  /* apply a choice's effect tags (see story.js) */
  function apply(run, effect, meta) {
    const said = [];
    for (const tag of (effect || '').split(';').filter(Boolean)) {
      const [k, v] = tag.split(':');
      if (k === 'pack') { run.packs[v] = (run.packs[v] || 0) + 1; said.push(`${ST.packs[v].name} cards can now come as rewards.`); }
      else if (k === 'card' && S.CARDS[v]) said.push(give(run, v, meta));
      else if (k === 'deck' && S.CARDS[v]) { run.deck.push(v); said.push(`Another ${S.CARDS[v].short} card joins your deck.`); }
      else if (k === 'hp') { const n = parseInt(v, 10); run.hp = Math.max(1, Math.min(run.maxHp, run.hp + n)); said.push(n > 0 ? `You heal ${n}.` : `You lose ${-n} health.`); }
      else if (k === 'lose') { const id = lossOf(run, v); if (id) { run.deck.splice(run.deck.indexOf(id), 1); said.push(`${S.CARDS[id].name} leave your deck.`); } }
      else if (k === 'skill') { const ch = skillChoices(run); if (ch.length) { run.skillOffers = ch; said.push('Choose what Adam remembers.'); } }
      else if (k === 'flag') run.flags.push(v);
    }
    return said.filter(Boolean).join(' ');
  }
  function choose(meta, run, i) {
    run.note = apply(run, eventOf(run).choices[i].effect, meta);
    flush(meta, run);
    if (run.skillOffers && run.skillOffers.length) { run.stage = 'skill'; run.afterSkill = 'next'; return; }
    proceed(run, 'next');
  }
  /* a run is over (lost, or the story so far is done): bank experience and Grace, level up */
  function endRun(meta, run) {
    if (run.ended) return; run.ended = true;
    const before = level(meta.xp);
    meta.xp += run.xp || 0;
    run.grace = run.won + 1; meta.grace = (meta.grace || 0) + run.grace; meta.runs = (meta.runs || 0) + 1;
    run.levels = [];
    for (let lv = before + 1; lv <= level(meta.xp); lv++) { run.levels.push(lv); note(meta.notices = meta.notices || [], 'summoner', `Level ${lv}`, LEVEL_REWARDS[lv]); }
  }
  /* between runs: spend Grace on a blessing */
  function bless(meta, id) {
    const b = BLESSINGS.find(x => x.id === id), lv = blessed(meta, id), cost = b && b.cost[lv];
    if (cost == null || (meta.grace || 0) < cost) return false;
    meta.grace -= cost; (meta.blessings = meta.blessings || {})[id] = lv + 1; return true;
  }

  return { endRun, TYPE_LEVEL, outcomes, LEVEL_XP, LEVEL_REWARDS, BLESSINGS, ACTS, level, blessed, newMeta, newRun, setup, finish, takeReward, takeSkill, afterReward, choose, bless,
    turnPage, eventOf, actOf, placeOf, stagesOf, stageId, isBossStage, offerText, openCards, apply, maxHpOf };
})();
if (typeof module !== 'undefined') module.exports = ACT;
