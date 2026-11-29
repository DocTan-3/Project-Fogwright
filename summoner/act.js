/* The run around the battles: acts, story pages, levels, rewards, events and themed packs. No DOM.
   Flow of a run: story pages -> act map -> battle -> reward -> story pages -> event -> ... -> act outro -> next act.
   A loss puts the Summoner's spirit in a new claimed and restarts the current act from how it began. */
const ACT = (() => {
  const S = typeof SIM !== 'undefined' ? SIM : require('./sim.js');
  const ST = typeof STORY !== 'undefined' ? STORY : require('./story.js');
  const LEVEL_XP = [0, 80, 170];
  const level = xp => LEVEL_XP.filter(n => xp >= n).length;

  /* the old Act 1 events, now on the Old Front in Act 3 */
  const WOLF_EVENTS = [
    { title: 'A torn banner', art: ['banner'], text: 'A spirit still stands in the trench, holding what is left of his colours.', choices: [
      { label: 'Call him back', gain: 'The Fallen Bannerman joins your deck.', effect: 'card:banner' },
      { label: 'Let him rest', gain: 'You gain 20 health for this act.', effect: 'hp:+20' } ] },
    { title: 'The bridge at Gunhill', art: ['adam'], text: 'Adam stops at a narrow bridge and looks at it for a long while.', choices: [
      { label: 'Ask what he remembers', gain: 'Adam gains a random skill.', effect: 'skill' },
      { label: 'Cross and arm the Mauls', gain: 'Mauls grow stronger.', effect: 'card:heavies' } ] },
    { title: 'Voices in the mud', art: ['militia'], text: 'Survivors crawl out of the Sunken Field. Some can still hold a spear.', choices: [
      { label: 'Rally them', gain: 'Another Spears card joins your deck.', effect: 'deck:militia' },
      { label: 'Have them fletch arrows', gain: 'Bows grow stronger.', effect: 'card:archers' } ] },
  ];
  const ban = ST.acts[0];
  /* Act 2 (the Ford Wars) is not written yet; the run skips ahead to Act 3 for now */
  const ACTS = [
    { id: 'prologue', name: 'Prologue', title: 'The waystone camp', intro: ST.prologue, battles: [Object.assign({ id: 'drill' }, ST.training)], events: [], outro: [] },
    { id: 'ban', name: ban.name, title: 'The Ban', intro: ban.intro, battles: ban.battles, events: ban.events, outro: ban.outro },
    { id: 'greys', name: 'Act 3: The Old Front greys', title: 'The Old Front', intro: [
        { art: ['summoner', 'adam'], kicker: 'Act 2 is still being written', title: 'Centuries later', body: [
          'The Ford Wars are not told yet. For now the story skips ahead, past a century of war over the fords of the Rede.',
          'Merrith has called your spirit into a new claimed. Adam is still here, with more brass in him than before.' ] },
        { art: ['adam', 'wolf'], kicker: 'Act 3', title: 'The Old Front greys', body: [
          'The trenches of the Old Front are empty of soldiers now. Something else fills them: a grey haze, and shapes in it that remember wolves.',
          'Adam looks at the haze for a long time. "I have seen this before," he says. "Smaller."' ] } ],
      battles: ['alpha', 'elder', 'matriarch', 'boss'].map(id => ({ id, before: [], after: [] })), events: WOLF_EVENTS, outro: [] },
  ];
  const actOf = run => ACTS[run.act];
  const bossIndex = run => S.BOSS_INDEX[actOf(run).battles[run.battle].id];

  /* themed packs: which pack cards a run can find, given its choices */
  const PACK_CARDS = Object.entries(ST.packs).flatMap(([pack, p]) => p.cards.map(c => ({ id: c.id, pack, need: c.need || 1 })));
  const packLevel = (run, pack) => pack === 'wayfolk' ? run.packs.wayfolk || 0 : pack === 'tech' ? run.lean.tech : run.lean.magic;
  const openCards = run => PACK_CARDS.filter(c => S.CARDS[c.id] && packLevel(run, c.pack) >= c.need).map(c => c.id);

  function newMeta() { return { xp: 0, uses: {}, claimed: 1, notices: [] }; }
  /* upgrades wait here until the player confirms each one */
  const note = (list, art, title, text) => list.push({ art, title, text });
  const total = (meta, run, id) => Math.round(((1 + 0.12 * (run.ranks[id] || 0)) * (1 + 0.04 * S.useLevel(meta.uses[id])) - 1) * 100);
  const gainText = id => id === 'mercy' ? 'It now heals beyond full health.' : id === 'rally' ? 'It now lasts longer.' : 'More health and damage.';
  function flush(meta, run) { (meta.notices = meta.notices || []).push(...(run.notices || []).splice(0)); }
  const clone = o => JSON.parse(JSON.stringify(o));
  function newRun(meta, seed) {
    const run = { seed: seed | 0, act: 0, battle: 0, deck: S.STARTER.slice(), ranks: {}, skills: [], bonusHp: 0, packs: {}, lean: { tech: 0, magic: 0 }, flags: [],
      stage: 'map', pages: [], then: 'map', reward: null, note: '' };
    unlock(meta, run);
    beginAct(run, true);
    return run;
  }
  /* remember how the act began, so a loss can restart it */
  function beginAct(run, story) {
    run.battle = 0; run.bonusHp = 0;
    run.start = clone({ deck: run.deck, ranks: run.ranks, skills: run.skills, packs: run.packs, lean: run.lean, flags: run.flags });
    pages(run, story ? [...actOf(run).intro, ...(actOf(run).battles[0].before || [])] : [], 'map');
  }
  /* show these pages, then go on to `then` */
  function pages(run, list, then) {
    run.pages = (list || []).slice(); run.then = then;
    if (run.pages.length) run.stage = 'story'; else proceed(run, then);
  }
  function turnPage(run) { run.pages.shift(); if (!run.pages.length) proceed(run, run.then); }
  function proceed(run, then) {
    const act = actOf(run);
    if (then === 'next') { run.battle++; return pages(run, act.battles[run.battle].before, 'map'); }
    if (then === 'actEnd') return pages(run, act.outro, 'nextAct');
    if (then === 'nextAct') {
      if (run.act + 1 >= ACTS.length) { run.stage = 'done'; return; }
      run.act++; return beginAct(run, true);
    }
    run.stage = then;
  }
  function rand(run) {
    run.seed = (run.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(run.seed ^ (run.seed >>> 15), 1 | run.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /* level 2 puts the first spell in your deck */
  function unlock(meta, run) {
    if (level(meta.xp) >= 2 && !run.deck.includes('mercy')) { run.deck.push('mercy'); return true; }
    return false;
  }
  /* choices that come back in battle: flag -> the battle it changes, the foes it adds and what the banner says */
  const CONSEQUENCES = [
    { flag: 'redhook_powder', battle: 'keep', foes: ['brute_h'], text: 'Redhook\'s raiders bring the powder you left on the road, and an extra enforcer.' },
    { flag: 'defied', battle: 'barrows', foes: ['rival', 'rival'], text: 'Two claimed of other gods stand with Father Callow. They have not forgotten Hangman\'s Rise.' },
  ];
  const setup = (meta, run) => {
    const id = actOf(run).battles[run.battle].id, hit = CONSEQUENCES.filter(c => c.battle === id && run.flags.includes(c.flag));
    return { boss: bossIndex(run), deck: run.deck.slice(), ranks: { ...run.ranks }, uses: { ...meta.uses },
      level: level(meta.xp), skills: run.skills.slice(), bonusHp: run.bonusHp,
      extraFoes: hit.flatMap(c => c.foes), extraText: hit.map(c => c.text).join(' ') };
  };

  /* a new copy of a unit you own empowers it; a card you lack joins the deck */
  function give(run, id) {
    if (run.deck.includes(id)) { run.ranks[id] = (run.ranks[id] || 0) + 1;
      const kw = run.ranks[id] === 2 && S.CARDS[id].bonus ? ` They gain the keyword ${S.KEYWORDS[S.CARDS[id].bonus].name}: ${S.KEYWORDS[S.CARDS[id].bonus].text}` : '';
      note(run.notices = run.notices || [], id, `${S.CARDS[id].name} upgraded`, `A duplicate card empowered them: +${run.ranks[id] * 12}% from duplicates. ${gainText(id)}${kw}`);
      return `${S.CARDS[id].name} grow stronger (+${run.ranks[id] * 12}%).`.replace("Mercy grow ", "Mercy grows ").replace("Cry grow ", "Cry grows ").replace("Bannerman grow ", "Bannerman grows "); }
    run.deck.push(id);
    return `${S.CARDS[id].name} joins your deck.`;
  }
  function learn(run) {
    const open = Object.keys(S.SKILLS).filter(k => !run.skills.includes(k));
    if (!open.length) return '';
    const k = open[Math.floor(rand(run) * open.length)];
    run.skills.push(k);
    note(run.notices = run.notices || [], 'adam', `Adam learned ${S.SKILLS[k].name}`, `${S.SKILLS[k].text}. It lasts for this run.`);
    return `Adam remembers ${S.SKILLS[k].name}: ${S.SKILLS[k].text.toLowerCase()}.`;
  }

  /* call once when a battle ends */
  function finish(meta, run, battle) {
    run.notices = run.notices || [];
    for (const id in battle.played) {
      const was = S.useLevel(meta.uses[id]);
      meta.uses[id] = (meta.uses[id] || 0) + battle.played[id];
      const now = S.useLevel(meta.uses[id]);
      if (now > was) note(run.notices, id, `${S.CARDS[id].name} gained experience`, `Card experience level ${now}. Total bonus now +${total(meta, run, id)}%. ${gainText(id)}`);
    }
    const before = level(meta.xp), won = battle.phase === 'won', training = S.BOSSES[battle.cfg.boss].training;
    const gained = training ? (won ? 40 : 20) : won ? 80 + run.battle * 20 : 25 + Math.round(50 * (1 - battle.boss.hp / battle.boss.max));
    meta.xp += gained;
    const after = level(meta.xp);
    const lines = [`+${gained} experience.`];
    if (after > before) lines.push(after >= 3 && before < 3 ? 'Level 3: Spears and Bows now bring two waves of reinforcements.' : "Level 2: spells unlocked. Merrith's Mercy joins your deck.");
    if (after >= 3 && before < 2) lines.push("Spells unlocked. Merrith's Mercy joins your deck.");
    unlock(meta, run);
    if (after >= 3 && before < 3) for (const id of ['militia', 'archers']) note(run.notices, id, `${S.CARDS[id].name} reinforced`, 'Two extra waves now follow when you play this card.');
    if (!won) { run.stage = 'lost'; run.report = lines; flush(meta, run); return; }
    if (run.flags.includes('silent')) { run.flags.splice(run.flags.indexOf('silent'), 1); lines.push('Merrith is silent. Adam learns nothing this time.'); }
    else lines.push(learn(run));
    const pool = ['militia', 'archers', 'heavies', 'knives', ...openCards(run)];
    if (after >= 2) pool.push('mercy', 'rally');
    const id = pool[Math.floor(rand(run) * pool.length)];
    run.reward = { id, text: give(run, id) };
    run.report = lines.filter(Boolean);
    run.stage = 'reward';
    flush(meta, run);
  }

  function afterReward(run) {
    const act = actOf(run), last = run.battle >= act.battles.length - 1;
    run.reward = null;
    pages(run, act.battles[run.battle].after, last ? 'actEnd' : act.events[run.battle] ? 'event' : 'next');
  }
  const eventOf = run => actOf(run).events[run.battle];
  /* apply a choice's effect tags (see story.js) */
  function apply(run, effect) {
    const said = [];
    for (const tag of (effect || '').split(';').filter(Boolean)) {
      const [k, v] = tag.split(':');
      if (k === 'pack') { run.packs[v] = (run.packs[v] || 0) + 1; said.push(`The ${ST.packs[v].name} pack is open: its cards can now come as rewards.`); }
      else if (k === 'lean') { run.lean[v]++; said.push(`You lean towards ${v} (${v} ${run.lean[v]}).`); }
      else if (k === 'card' && S.CARDS[v]) said.push(give(run, v));
      else if (k === 'deck' && S.CARDS[v]) { run.deck.push(v); said.push(`Another ${S.CARDS[v].short} card joins your deck.`); }
      else if (k === 'hp') { const n = parseInt(v, 10); run.bonusHp += n; said.push(`${n > 0 ? '+' : '\u2212'}${Math.abs(n)} health for this act.`); }
      else if (k === 'lose') {
        const pool = v === 'any' ? run.deck.slice(0, -1) : run.deck.filter(id => id === v), id = pool[Math.floor(rand(run) * pool.length)];
        if (id && run.deck.length > 5) { run.deck.splice(run.deck.indexOf(id), 1); said.push(`${S.CARDS[id].name} leave your deck.`); }
      }
      else if (k === 'skill') said.push(learn(run) || 'Adam has nothing more to remember.');
      else if (k === 'flag') run.flags.push(v);
    }
    return said.filter(Boolean).join(' ');
  }
  /* what a choice does, as short lines for the choice buttons: { good, text } */
  const FLAG_COST = { redhook_powder: 'Redhook gets an extra enforcer', defied: 'Two rival claimed join Father Callow', silent: 'Adam learns nothing from your next win' };
  function outcomes(effect) {
    const out = [];
    for (const tag of (effect || '').split(';').filter(Boolean)) {
      const [k, v] = tag.split(':');
      if (k === 'pack') out.push({ good: true, text: `Opens the ${ST.packs[v].name} pack` });
      else if (k === 'lean') out.push({ good: true, text: `Lean ${v === 'tech' ? 'Tech' : 'Magic'} +1` });
      else if (k === 'card' && S.CARDS[v]) out.push({ good: true, text: `Card: ${S.CARDS[v].name}` });
      else if (k === 'deck' && S.CARDS[v]) out.push({ good: true, text: `Card: another ${S.CARDS[v].short}` });
      else if (k === 'skill') out.push({ good: true, text: 'Adam learns a skill' });
      else if (k === 'hp') { const n = parseInt(v, 10); out.push({ good: n > 0, text: `${n > 0 ? '+' : '\u2212'}${Math.abs(n)} health this act` }); }
      else if (k === 'lose') out.push({ good: false, text: v === 'any' ? 'Lose a random card' : `Lose a ${S.CARDS[v].short} card` });
      else if (k === 'flag' && FLAG_COST[v]) out.push({ good: false, text: FLAG_COST[v] });
    }
    return out;
  }
  function choose(meta, run, i) {
    run.note = apply(run, eventOf(run).choices[i].effect);
    flush(meta, run);
    proceed(run, 'next');
  }
  /* after a loss Merrith picks another claimed: the act restarts as it began, experience stays */
  function nextClaimed(meta, seed) { meta.claimed++; return seed; }
  function restartAct(meta, run) {
    meta.claimed++;
    Object.assign(run, clone(run.start), { bonusHp: 0, reward: null, note: '' });
    unlock(meta, run);
    run.battle = 0; pages(run, [], 'map');
    return run;
  }

  return { outcomes, LEVEL_XP, ACTS, level, newMeta, newRun, setup, finish, afterReward, choose, nextClaimed, restartAct, turnPage, eventOf, actOf, openCards, apply };
})();
if (typeof module !== 'undefined') module.exports = ACT;
